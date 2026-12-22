// Executing one move: energy, accuracy, multi-hit damage, secondary effects, recoil/drain, statuses.
import type { MoveDef } from '../../contracts/battle';
import { move } from './data';
import { computeDamage, hitChance, noEffectOn, targetsFoe } from './damage';
import { applyStage, applyStatus, cureStatus, heal, hurt } from './effects';
import { capName, hasTrait, ref } from './fighter';
import { chance, rint } from './rng';
import type { BattleState, Fighter, TurnEvent } from './types';

export interface PerformOpts {
  /** No energy cost (Partner Assist). */
  free?: boolean;
  /** Who is credited in the text (Assist: Juno's robot). */
  label?: string;
  /** The user is not on the field (Assist): no recoil, drain or self effects. */
  virtual?: boolean;
  /** Max damage per hit (Assist). */
  damageCap?: number;
}

function statusChanceMul(user: Fighter): number {
  return hasTrait(user, 'analyst') ? 1.3 : 1;
}

/** `user` uses `moveId` against `target`. Mutates both; returns nothing (events pushed to ev). */
export function performMove(s: BattleState, user: Fighter, target: Fighter, moveId: string, ev: TurnEvent[], opts: PerformOpts = {}): void {
  const mv = move(moveId);
  // a charged move is paid for when the charge starts; the turn it fires is free
  const firing = user.charging === mv.id;
  const cost = opts.free || firing ? 0 : Math.min(mv.cost, user.unit.energy);
  user.unit.energy -= cost;
  if (mv.effects?.some((e) => e.kind === 'charge') && !firing) {
    user.charging = mv.id;
    ev.push({ t: 'energy', target: ref(user), amount: -cost, energy: user.unit.energy, max: user.maxEnergy, text: '' });
    ev.push({ t: 'text', text: `${capName(user)} is charging ${mv.name}...` });
    return;
  }
  user.charging = null;
  const who = opts.label ?? capName(user);
  ev.push({ t: 'move', by: ref(user), target: ref(target), move: mv.id, name: mv.name, type: mv.type, fx: mv.fx, cost, text: `${who} used ${mv.name}!` });
  if (targetsFoe(mv) && !opts.virtual && target.unit.integrity > 0 && !chance(s, hitChance(user, target, mv))) {
    ev.push({ t: 'miss', by: ref(user), target: ref(target), text: `${capName(target)} avoided it.` });
    return;
  }
  if (target.unit.integrity > 0 && noEffectOn(target, mv)) {
    ev.push({ t: 'text', text: 'No effect.' });
    return;
  }
  let dealt = 0;
  if (mv.category !== 'status' && target.unit.integrity > 0) dealt = strike(s, user, target, mv, ev, opts.damageCap);
  if (user.overcharged && mv.category !== 'status') user.overcharged = false;
  secondary(s, user, target, mv, dealt, ev, !!opts.virtual);
}

function strike(s: BattleState, user: Fighter, target: Fighter, mv: MoveDef, ev: TurnEvent[], cap = Infinity): number {
  const multi = mv.effects?.find((e) => e.kind === 'multi');
  let hits = 1;
  if (multi && multi.kind === 'multi') hits = rint(s, multi.min, multi.max) + (hasTrait(user, 'swarm_mind') ? 1 : 0);
  let total = 0;
  let landed = 0;
  for (let i = 0; i < hits && target.unit.integrity > 0; i++) {
    const roll = computeDamage(s, user, target, mv);
    total += hurt(target, Math.min(cap, roll.amount), ev, { eff: roll.effectiveness, direct: roll.direct });
    landed++;
    if (mv.type === 'thermal' && target.unit.status === 'frozen') cureStatus(target, ev, 'thawed out');
    if (mv.category === 'physical' && hasTrait(target, 'static_skin') && !user.unit.status && chance(s, 0.2)) {
      applyStatus(s, user, 'shorted', ev, true);
    } else if (mv.category === 'physical' && hasTrait(target, 'caustic_hide') && !user.unit.status && chance(s, 0.2)) {
      applyStatus(s, user, 'corroded', ev, true);
    }
  }
  if (hits > 1) ev.push({ t: 'text', text: `Hit ${landed} time${landed === 1 ? '' : 's'}.` });
  return total;
}

function secondary(s: BattleState, user: Fighter, target: Fighter, mv: MoveDef, dealt: number, ev: TurnEvent[], virtual: boolean): void {
  for (const e of mv.effects ?? []) {
    if (virtual && (e.kind === 'recoil' || e.kind === 'drain' || ('target' in e && e.target === 'self') || e.kind === 'shield')) continue;
    switch (e.kind) {
      case 'status': {
        const t = e.target === 'self' ? user : target;
        const p = Math.min(100, e.chance * (e.target === 'foe' ? statusChanceMul(user) : 1));
        if (t.unit.integrity > 0 && chance(s, p / 100)) applyStatus(s, t, e.status, ev, mv.category !== 'status');
        else if (mv.category === 'status' && t.unit.status) ev.push({ t: 'text', text: 'No effect.' });
        break;
      }
      case 'stat': {
        const t = e.target === 'self' ? user : target;
        if (t.unit.integrity > 0 && chance(s, (e.chance ?? 100) / 100)) applyStage(t, e.stat, e.stages, ev, e.target === 'foe');
        break;
      }
      case 'heal':
        heal(user, (user.maxIntegrity * e.pct * (hasTrait(user, 'resourceful') ? 1.25 : 1)) / 100, ev);
        break;
      case 'drain':
        if (dealt > 0) heal(user, (dealt * e.pct) / 100, ev, `${capName(user)} drew power from the hit.`);
        break;
      case 'recoil':
        if (dealt > 0 && user.unit.integrity > 0) hurt(user, Math.max(1, (dealt * e.pct) / 100), ev, { eff: 1, direct: false, text: `${capName(user)} took recoil.` });
        break;
      case 'shield':
        user.shieldTurns = Math.max(user.shieldTurns, e.turns);
        ev.push({ t: 'stat', target: ref(user), stat: 'shield', stages: e.turns, now: user.shieldTurns, text: `${capName(user)} is shielded.` });
        break;
      case 'energy': {
        const t = e.target === 'self' ? user : target;
        const before = t.unit.energy;
        t.unit.energy = Math.max(0, Math.min(t.maxEnergy, t.unit.energy + e.amount));
        ev.push({ t: 'energy', target: ref(t), amount: t.unit.energy - before, energy: t.unit.energy, max: t.maxEnergy, text: '' });
        break;
      }
      case 'crit_up':
        if (mv.category === 'status') user.critUp = true;
        break;
      case 'cleanse':
        cureStatus(user, ev);
        break;
      default:
        break;
    }
  }
}
