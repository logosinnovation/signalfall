// Fighter helpers: wrapping units, effective stats with stages and statuses, refs and text names.
import type { RobotUnit, StatKey } from '../../contracts/battle';
import { species } from './data';
import { energyMaxOf, statsOf } from './stats';
import type { BattleState, Fighter, Ref, Side, StageKey } from './types';

export function freshStages(): Record<StageKey, number> {
  return { attack: 0, defense: 0, tech: 0, shielding: 0, speed: 0, accuracy: 0, evasion: 0 };
}

export function makeFighter(unit: RobotUnit, side: Side): Fighter {
  const maxIntegrity = statsOf(unit).integrity;
  const maxEnergy = energyMaxOf(unit);
  unit.integrity = Math.max(0, Math.min(maxIntegrity, unit.integrity));
  unit.energy = Math.max(0, Math.min(maxEnergy, unit.energy));
  const f: Fighter = {
    unit, side, maxIntegrity, maxEnergy, stages: freshStages(), statusTurns: 0, shieldTurns: 0,
    charging: null, critUp: false, overcharged: false, fought: false,
  };
  const tr = species(unit.species).traits;
  if (tr.includes('skyborne')) f.stages.evasion = 1;
  if (tr.includes('overclocked')) f.stages.speed = 1;
  return f;
}

export function stageMul(n: number): number {
  return n >= 0 ? (2 + n) / 2 : 2 / (2 - n);
}
export function accStageMul(n: number): number {
  return n >= 0 ? (3 + n) / 3 : 3 / (3 - n);
}

export function hasTrait(f: Fighter, id: string): boolean {
  return species(f.unit.species).traits.includes(id);
}

/** Effective stat including stages and status modifiers. */
export function effStat(f: Fighter, k: StatKey): number {
  let v = statsOf(f.unit)[k] * stageMul(f.stages[k]);
  if (k === 'attack' && f.unit.status === 'overheat') v *= 0.75;
  if (k === 'speed' && f.unit.status === 'shorted') v *= 0.5;
  return Math.max(1, v);
}

export function alive(f: Fighter | undefined): boolean {
  return !!f && f.unit.integrity > 0;
}

export function activeP(s: BattleState): Fighter {
  return s.player[s.pa]!;
}
export function activeE(s: BattleState): Fighter {
  return s.enemy[s.ea]!;
}
export function foeOf(s: BattleState, f: Fighter): Fighter {
  return f.side === 'player' ? activeE(s) : activeP(s);
}

export function ref(f: Fighter): Ref {
  return { side: f.side, uid: f.unit.uid };
}

/** Display name: "your Bolt" / "the hushed Crawler". */
export function nameOf(f: Fighter): string {
  const sp = species(f.unit.species);
  if (f.side === 'player') return f.unit.nickname || sp.name;
  const pre = sp.origin === 'hushed' ? 'the hushed ' : 'the ';
  return pre + (f.unit.nickname || sp.name);
}

export function capName(f: Fighter): string {
  const n = nameOf(f);
  return n.charAt(0).toUpperCase() + n.slice(1);
}

export const STAT_LABEL: Readonly<Record<StageKey, string>> = {
  attack: 'Attack', defense: 'Defense', tech: 'Tech', shielding: 'Shielding', speed: 'Speed',
  accuracy: 'Accuracy', evasion: 'Evasion',
};

export const STATUS_LABEL: Readonly<Record<string, string>> = {
  overheat: 'Overheated', frozen: 'Frozen', shorted: 'Shorted', jammed: 'Jammed', corroded: 'Corroded',
};
