// Damage formula (docs/BATTLES.md): ((2L/5+2)·P·A/D)/50 + 2, × type, × 1.25 same-type, × 1.5 Direct hit, × 0.85–1.
import type { MoveDef } from '../../contracts/battle';
import { move, species } from './data';
import { effStat, hasTrait } from './fighter';
import { chance, rnd, type RngHolder } from './rng';
import { statsOf } from './stats';
import { netEffectiveness } from './traits';
import type { Fighter } from './types';

export const CRIT_BASE = 1 / 16;

export interface DamageRoll {
  amount: number;
  /** Type chart times the defender's softening traits (0 = immune). */
  effectiveness: number;
  direct: boolean;
}

export interface DamageOpts {
  /** Roll randomness (crit + spread). false = expected value (AI). */
  random?: boolean;
  /** Override power (multi-hit uses the per-hit power). */
  power?: number;
}

/** Crit chance for an attacker using a move. */
export function critChance(att: Fighter, mv: MoveDef): number {
  let c = CRIT_BASE;
  if (hasTrait(att, 'keen_optics')) c *= 2;
  if (att.critUp) c *= 2;
  if (mv.effects?.some((e) => e.kind === 'crit_up')) c *= 2;
  return Math.min(0.5, c);
}

export function computeDamage(h: RngHolder, att: Fighter, def: Fighter, mv: MoveDef, opts: DamageOpts = {}): DamageRoll {
  const random = opts.random !== false;
  const defSp = species(def.unit.species);
  const eff = netEffectiveness(mv.type, defSp.types, defSp.traits);
  if (eff === 0 || mv.category === 'status') return { amount: 0, effectiveness: eff, direct: false };
  const physical = mv.category === 'physical';
  const A = effStat(att, physical ? 'attack' : 'tech');
  let D = effStat(def, physical ? 'defense' : 'shielding');
  if (att.overcharged && !physical && def.stages.shielding > 0) D = statsOf(def.unit).shielding; // ignores shield buffs
  const L = att.unit.level;
  const P = opts.power ?? mv.power;
  let dmg = (((2 * L) / 5 + 2) * P * (A / D)) / 50 + 2;
  dmg *= eff;
  if (species(att.unit.species).types.includes(mv.type)) dmg *= 1.25;
  const cc = critChance(att, mv);
  const direct = random ? chance(h, cc) : false;
  dmg *= direct ? 1.5 : random ? 1 : 1 + 0.5 * cc;
  dmg *= random ? 0.85 + rnd(h) * 0.15 : 0.925;
  if (att.overcharged) dmg *= 1.6;
  else if (def.shieldTurns > 0) dmg *= 0.5;
  if (physical && (hasTrait(def, 'plated') || hasTrait(def, 'heavy_frame'))) dmg *= 0.85;
  if (mv.type === 'signal' && hasTrait(att, 'choir_link')) dmg *= 1.2;
  if (hasTrait(att, 'predator') && def.unit.integrity < def.maxIntegrity / 2) dmg *= 1.2;
  dmg *= guardianCoreMul(att, def);
  return { amount: Math.max(1, Math.floor(dmg)), effectiveness: eff, direct };
}

/** Expected total damage of a move (multi-hit averaged, accuracy applied) — used by the AI and the greedy policy. */
export function expectedDamage(att: Fighter, def: Fighter, mv: MoveDef): number {
  if (mv.category === 'status' || mv.power <= 0) return 0;
  const h = { rng: 0 };
  const one = computeDamage(h, att, def, mv, { random: false }).amount;
  if (one <= 0) return 0;
  const multi = mv.effects?.find((e) => e.kind === 'multi');
  let hits = multi && multi.kind === 'multi' ? (multi.min + multi.max) / 2 : 1;
  if (multi && hasTrait(att, 'swarm_mind')) hits += 1;
  return one * hits * hitChance(att, def, mv);
}

export function hitChance(att: Fighter, def: Fighter, mv: MoveDef): number {
  if (mv.accuracy >= 101 || mv.effects?.some((e) => e.kind === 'never_miss')) return 1;
  const st = Math.max(-6, Math.min(6, att.stages.accuracy - def.stages.evasion));
  const m = st >= 0 ? (3 + st) / 3 : 3 / (3 - st);
  return Math.max(0, Math.min(1, (mv.accuracy / 100) * m));
}

/** The move acts on the opponent (every attack, and status moves with an effect on the foe). */
export function targetsFoe(mv: MoveDef): boolean {
  return mv.category !== 'status' || (mv.effects ?? []).some((e) => 'target' in e && e.target === 'foe');
}

/** "No effect.": the defender is immune to this move's type, so nothing the move does to it (or because of it) happens. */
export function noEffectOn(def: Fighter, mv: MoveDef): boolean {
  const sp = species(def.unit.species);
  return targetsFoe(mv) && netEffectiveness(mv.type, sp.types, sp.traits) === 0;
}

/** `f` knows an attack that can damage `foe` (energy comes back every turn, so only what it could never pay for is out). */
export function canHurt(f: Fighter, foe: Fighter): boolean {
  return f.unit.moves.some((id) => {
    const mv = move(id);
    return mv.category !== 'status' && mv.cost <= f.maxEnergy && !noEffectOn(foe, mv);
  });
}

/** Guardian core (upgrade 'guardian_core'): overwhelms robots more than 2 levels below it, and shrugs off their hits. */
export function guardianCoreMul(att: Fighter, def: Fighter): number {
  // The Warden's core is harsher and keyed to the Warden's full level (every phase): a squad short of it is crushed.
  if (att.unit.upgrades?.includes('warden_core')) {
    const gap = wardenGap(def.unit.level);
    if (gap > 0) return 1 + WC.att * gap + WC.att2 * Math.max(0, gap - 2) ** 2;
  }
  if (def.unit.upgrades?.includes('warden_core')) {
    const gap = wardenGap(att.unit.level);
    if (gap > 0) return Math.max(0.35, 1 - WC.def * gap - WC.def2 * Math.max(0, gap - 2) ** 2);
  }
  if (att.unit.upgrades?.includes('guardian_core')) {
    const gap = att.unit.level - def.unit.level - 2;
    if (gap > 0) return 1 + 0.06 * gap;
  }
  if (def.unit.upgrades?.includes('guardian_core')) {
    const gap = def.unit.level - att.unit.level - 2;
    if (gap > 0) return Math.max(0.6, 1 - 0.04 * gap);
  }
  return 1;
}

/** The Warden core's reference level (WARDEN_LEVEL) and its slack: robots at 47+ feel nothing, each level below hurts. */
export const WARDEN_CORE_LEVEL = 50;
const WC = { slack: 2, att: 0.2, att2: 0.05, def: 0.08, def2: 0.03 };
function wardenGap(level: number): number {
  return WARDEN_CORE_LEVEL - WC.slack - level;
}
