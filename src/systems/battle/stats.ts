// Stats, levels and XP. Formulas from docs/BATTLES.md "Rules".
import { MAX_LEVEL, type RobotUnit, type Stats } from '../../contracts/battle';
import { ROBOT_XP_TABLE } from '../../contracts/gameplay';
import { species } from './data';

// ── XP (cumulative). Levels 1..10 match ROBOT_XP_TABLE (the field game's table); 11..50 extend it. ──
const XP_TABLE: number[] = (() => {
  const t: number[] = [0, 0];
  for (let l = 2; l <= MAX_LEVEL; l++) {
    const known = ROBOT_XP_TABLE[l];
    t[l] = l <= 10 && known !== undefined ? known : t[l - 1]! + 500 + (l - 10) * 90;
  }
  return t;
})();

/** Total XP needed to be at `level` (level 1 = 0). */
export function xpForLevel(level: number): number {
  const l = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  return XP_TABLE[l]!;
}

/** Level reached with `xp` total XP. */
export function levelForXp(xp: number): number {
  let l = 1;
  while (l < MAX_LEVEL && xp >= XP_TABLE[l + 1]!) l++;
  return l;
}

// ── upgrades (ids shared with src/systems/upgrades: chassis_1..3, cell_1..3; power_1..3 accepted as an alias) ──
const CHASSIS_PCT: Record<string, number> = { chassis_1: 0.1, chassis_2: 0.1, chassis_3: 0.15 };
const CELL_ENERGY: Record<string, number> = { cell_1: 15, cell_2: 15, cell_3: 20, power_1: 15, power_2: 15, power_3: 20 };
const MOD_STATS = ['attack', 'defense', 'tech', 'shielding', 'speed'] as const;

export const BASE_ENERGY = 100;

/** Max energy: 100 plus power cell upgrades. */
export function energyMaxOf(unit: RobotUnit): number {
  let e = BASE_ENERGY;
  for (const u of unit.upgrades ?? []) e += CELL_ENERGY[u] ?? 0;
  return e;
}

function calcStat(base: number, quirk: number, level: number): number {
  return Math.floor(((2 * base + quirk) * level) / 100) + 5;
}

/** Full stats of a unit (integrity = max integrity), including level, quirks and installed upgrades. */
export function statsOf(unit: RobotUnit): Stats {
  const sp = species(unit.species);
  const b = sp.baseStats;
  const q = unit.quirks ?? {};
  const L = Math.max(1, Math.min(MAX_LEVEL, unit.level));
  let integrity = Math.floor(((2 * b.integrity + (q.integrity ?? 0)) * L) / 100) + L + 10;
  let chassis = 0;
  for (const u of unit.upgrades ?? []) chassis += CHASSIS_PCT[u] ?? 0;
  integrity = Math.round(integrity * (1 + chassis));
  const s: Stats = {
    integrity,
    attack: calcStat(b.attack, q.attack ?? 0, L),
    defense: calcStat(b.defense, q.defense ?? 0, L),
    tech: calcStat(b.tech, q.tech ?? 0, L),
    shielding: calcStat(b.shielding, q.shielding ?? 0, L),
    speed: calcStat(b.speed, q.speed ?? 0, L),
  };
  // Stat modules: 'mod_<stat>' +10% each.
  for (const k of MOD_STATS) {
    const n = (unit.upgrades ?? []).filter((u) => u === `mod_${k}`).length;
    if (n) s[k] = Math.round(s[k] * (1 + 0.1 * n));
  }
  return s;
}

/** XP a defeated enemy gives (before sharing). */
export function xpYieldOf(enemy: RobotUnit, kindMul = 1): number {
  const sp = species(enemy.species);
  return Math.max(1, Math.floor(((sp.xpYield * enemy.level) / 2.5) * kindMul));
}
