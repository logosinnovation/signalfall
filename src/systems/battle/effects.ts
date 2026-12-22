// Status and stat-stage application, healing and damage bookkeeping (each emits TurnEvents).
import type { StatusId } from '../../contracts/battle';
import { species } from './data';
import { STAT_LABEL, STATUS_LABEL, capName, hasTrait, ref } from './fighter';
import type { BattleState, Fighter, StageKey, TurnEvent } from './types';

/** This species can never have this status (its type or a trait rules it out). */
export function statusImmune(speciesId: string, st: StatusId): boolean {
  const sp = species(speciesId);
  const types = sp.types as readonly string[];
  const has = (...ids: string[]): boolean => ids.some((id) => sp.traits.includes(id));
  if (st === 'overheat') return types.includes('thermal') || has('heat_sink', 'void_adapted');
  if (st === 'frozen') return types.includes('cryo') || has('frost_hull', 'beacon_core');
  if (st === 'shorted') return has('grounded', 'beacon_core');
  return false;
}

export function canHaveStatus(f: Fighter, st: StatusId): boolean {
  return f.unit.integrity > 0 && !f.unit.status && !statusImmune(f.unit.species, st);
}

export function applyStatus(s: BattleState, f: Fighter, st: StatusId, ev: TurnEvent[], quiet = false): boolean {
  if (!canHaveStatus(f, st)) {
    if (!quiet) ev.push({ t: 'text', text: 'No effect.' });
    return false;
  }
  f.unit.status = st;
  f.statusTurns = 0;
  ev.push({ t: 'status', target: ref(f), status: st, text: `${capName(f)} is ${STATUS_LABEL[st]}!` });
  return true;
}

export function cureStatus(f: Fighter, ev: TurnEvent[], why = 'recovered'): void {
  if (!f.unit.status) return;
  f.unit.status = null;
  f.statusTurns = 0;
  ev.push({ t: 'status', target: ref(f), status: null, text: `${capName(f)} ${why}.` });
}

export function applyStage(f: Fighter, stat: StageKey, stages: number, ev: TurnEvent[], fromFoe: boolean): void {
  if (f.unit.integrity <= 0) return;
  if (fromFoe && stages < 0 && hasTrait(f, 'ancient_core')) {
    ev.push({ t: 'text', text: `${capName(f)}'s ancient core shrugs it off.` });
    return;
  }
  const before = f.stages[stat];
  const now = Math.max(-6, Math.min(6, before + stages));
  if (now === before) {
    ev.push({ t: 'text', text: `${capName(f)}'s ${STAT_LABEL[stat]} won't go ${stages > 0 ? 'higher' : 'lower'}.` });
    return;
  }
  f.stages[stat] = now;
  const word = stages >= 2 ? 'rose sharply' : stages > 0 ? 'rose' : stages <= -2 ? 'fell sharply' : 'fell';
  ev.push({ t: 'stat', target: ref(f), stat, stages: now - before, now, text: `${capName(f)}'s ${STAT_LABEL[stat]} ${word}.` });
}

export function heal(f: Fighter, amount: number, ev: TurnEvent[], text?: string): number {
  if (f.unit.integrity <= 0) return 0;
  const a = Math.max(0, Math.min(f.maxIntegrity - f.unit.integrity, Math.round(amount)));
  if (a <= 0) {
    ev.push({ t: 'text', text: `${capName(f)} is already at full integrity.` });
    return 0;
  }
  f.unit.integrity += a;
  ev.push({ t: 'heal', target: ref(f), amount: a, integrity: f.unit.integrity, max: f.maxIntegrity, text: text ?? `${capName(f)} repaired ${a} integrity.` });
  return a;
}

/** Subtracts integrity; emits damage and powered_down. Sturdy keeps 1 from full. */
export function hurt(f: Fighter, amount: number, ev: TurnEvent[], meta: { eff: number; direct: boolean; text?: string }): number {
  let a = Math.max(0, Math.round(amount));
  if (a >= f.unit.integrity && f.unit.integrity === f.maxIntegrity && f.maxIntegrity > 1 && hasTrait(f, 'sturdy')) {
    a = f.unit.integrity - 1;
    ev.push({ t: 'text', text: `${capName(f)} braced and held on!` });
  }
  a = Math.min(a, f.unit.integrity);
  f.unit.integrity -= a;
  let text = meta.text ?? '';
  if (!meta.text) {
    if (meta.direct) text = 'Direct hit! ';
    if (meta.eff > 1) text += 'Overload!';
    else if (meta.eff > 0 && meta.eff < 1) text += 'Dampened.';
    text = text.trim();
  }
  ev.push({ t: 'damage', target: ref(f), amount: a, effectiveness: meta.eff, direct: meta.direct, integrity: f.unit.integrity, max: f.maxIntegrity, text });
  if (f.unit.integrity <= 0) powerDown(f, ev);
  return a;
}

export function powerDown(f: Fighter, ev: TurnEvent[]): void {
  f.unit.integrity = 0;
  f.unit.status = null;
  f.charging = null;
  f.shieldTurns = 0;
  ev.push({ t: 'powered_down', target: ref(f), text: `${capName(f)} powered down.` });
}
