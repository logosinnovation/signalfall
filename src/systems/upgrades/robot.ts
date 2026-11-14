// Robot Healing Bay: repairs, Chassis and Power Cell tiers, and two upgrade tiers per robot ability.
// Upgrade ids live in state.robot.upgrades. robotStats(state) is the pure read model other systems use.

import { ABILITIES, ROBOT_XP_TABLE, type AbilityDef } from '../../contracts/gameplay';
import type { GameState, Role } from '../../contracts/state';
import { canAfford, fail, have, missing, OK, pay, type Cost, type Result } from './common';

// ───────────────────────────── repairs ─────────────────────────────

export interface RepairDef {
  id: 'biogel' | 'alloy';
  name: string;
  item: string;
  /** Integrity restored per item. */
  amount: number;
  desc: string;
}

export const REPAIRS: readonly RepairDef[] = [
  { id: 'biogel', name: 'Biogel Patch', item: 'biogel', amount: 30, desc: 'Self-sealing gel flows into cracks and sets. Best for deep damage.' },
  { id: 'alloy', name: 'Alloy Weld', item: 'alloy', amount: 15, desc: 'Weld a fresh plate over the worst dents. Slower, but alloy is common.' },
];

/** Use one item of a repair kind. */
export function repairRobot(state: GameState, kind: RepairDef['id']): Result {
  const r = REPAIRS.find((x) => x.id === kind);
  if (!r) return fail('Unknown repair.');
  const rb = state.robot;
  if (rb.integrity >= rb.integrityMax) return fail('Integrity is already full.');
  if (have(state, r.item) < 1) return fail(`Need 1 ${r.item === 'biogel' ? 'Biogel' : 'Alloy Plate'}.`);
  pay(state, { scrap: 0, items: { [r.item]: 1 } });
  rb.integrity = Math.min(rb.integrityMax, rb.integrity + r.amount);
  return OK;
}

/** Repair to full with the fewest items (biogel first, then alloy). Returns the items used. */
export function repairPlan(state: GameState): { biogel: number; alloy: number; reaches: number } {
  const rb = state.robot;
  let need = Math.max(0, rb.integrityMax - rb.integrity);
  let biogel = 0, alloy = 0;
  const hb = have(state, 'biogel'), ha = have(state, 'alloy');
  while (need > 0 && biogel < hb) { biogel++; need -= 30; }
  while (need > 0 && alloy < ha) { alloy++; need -= 15; }
  // trim waste: a full biogel may be replaced by alloy when 15 is enough
  if (need < 0 && biogel > 0 && -need >= 15 && alloy < ha) { biogel--; alloy++; need += 15; }
  return { biogel, alloy, reaches: Math.min(rb.integrityMax, rb.integrityMax - Math.max(0, need)) };
}

export function repairFull(state: GameState): Result {
  const rb = state.robot;
  if (rb.integrity >= rb.integrityMax) return fail('Integrity is already full.');
  const p = repairPlan(state);
  if (p.biogel + p.alloy === 0) return fail('Need Biogel or Alloy Plate.');
  pay(state, { scrap: 0, items: { biogel: p.biogel, alloy: p.alloy } });
  rb.integrity = Math.min(rb.integrityMax, rb.integrity + p.biogel * 30 + p.alloy * 15);
  return OK;
}

// ───────────────────────────── upgrades ─────────────────────────────

export type RobotUpgradeKind = 'chassis' | 'cell' | 'ability';

export interface RobotUpgradeDef {
  /** Stored in state.robot.upgrades. chassis_1..3, cell_1..3, ab_<abilityId>_1 / _2. */
  id: string;
  name: string;
  kind: RobotUpgradeKind;
  tier: 1 | 2 | 3;
  /** Ability id for kind 'ability'. */
  ability?: string;
  /** Robot level needed. */
  level: number;
  /** Upgrade id that must be installed first. */
  requires?: string;
  cost: Cost;
  desc: string;
  /** Chassis: +integrityMax. Cell: +energyMax. */
  integrity?: number;
  energy?: number;
  /** Ability tiers: multipliers relative to the base ability (cumulative values, not per tier). */
  cooldownMul?: number;
  energyMul?: number;
  powerMul?: number;
  durationMul?: number;
}

export const CHASSIS: readonly RobotUpgradeDef[] = [
  { id: 'chassis_1', name: 'Chassis Mk I', kind: 'chassis', tier: 1, level: 1, cost: { scrap: 15, items: { alloy: 2 } }, integrity: 15, desc: 'Bolt-on armor plates over the joints.' },
  { id: 'chassis_2', name: 'Chassis Mk II', kind: 'chassis', tier: 2, level: 3, requires: 'chassis_1', cost: { scrap: 30, items: { alloy: 3, servo: 1 } }, integrity: 15, desc: 'A reinforced frame with shock-mounted servos.' },
  { id: 'chassis_3', name: 'Chassis Mk III', kind: 'chassis', tier: 3, level: 6, requires: 'chassis_2', cost: { scrap: 60, items: { alloy: 4, quantum: 1 } }, integrity: 20, desc: 'Quantum-laced plating that spreads every impact.' },
];

export const CELLS: readonly RobotUpgradeDef[] = [
  { id: 'cell_1', name: 'Power Cell Mk I', kind: 'cell', tier: 1, level: 1, cost: { scrap: 15, items: { capacitor: 2 } }, energy: 15, desc: 'A second capacitor bank under the shell.' },
  { id: 'cell_2', name: 'Power Cell Mk II', kind: 'cell', tier: 2, level: 4, requires: 'cell_1', cost: { scrap: 30, items: { capacitor: 3, coolant: 1 } }, energy: 15, desc: 'Liquid-cooled cells that hold a deeper charge.' },
  { id: 'cell_3', name: 'Power Cell Mk III', kind: 'cell', tier: 3, level: 7, requires: 'cell_2', cost: { scrap: 60, items: { capacitor: 3, quantum: 1 } }, energy: 20, desc: 'A quantum coil core. It hums when it is happy.' },
];

/** The component each robot role's ability upgrades use (besides Logic Cores). */
export const ROLE_COMPONENT: Readonly<Record<Role, string>> = {
  engineer: 'servo',
  scout: 'antenna',
  scientist: 'lens',
  military: 'coolant',
};

/** Tier II effect per ability (the combat owner implements these; numbers in README). */
export const ABILITY_MASTERY: Readonly<Record<string, string>> = {
  construct: 'Builds cost 1 less scrap and appear twice as fast.',
  repair: 'Also restores 10 of your own robot\'s integrity.',
  turret: 'The turret stays up 50% longer and hits 25% harder.',
  fortify: 'The shield wall lasts 50% longer.',
  tether: 'The line holds 50% longer and the zip is faster.',
  recon: 'Recon flies 50% farther and reveals for longer.',
  dart: 'Dart Strike hits 25% harder and can chain once.',
  decoy: 'The hologram lasts 50% longer.',
  weather: 'Weather covers a 50% wider area.',
  ration_synth: 'Synthesized food heals 25% more.',
  stasis: 'Stasis lasts 50% longer.',
  experiment: 'Bio-batteries also give your robot 10 energy.',
  bloom: 'Bloom heals 25% more and lasts 50% longer.',
  cannon: 'Cannon shots hit 25% harder and splash.',
  demolish: 'Demolish also staggers nearby enemies.',
  shield_bubble: 'The bubble lasts 50% longer.',
  barrage: 'Barrage drops 25% more shells.',
};

export function robotAbilities(role: Role | null): AbilityDef[] {
  if (!role) return [];
  return ABILITIES.filter((a) => a.owner === 'robot' && a.role === role);
}

function abilityTiers(a: AbilityDef): RobotUpgradeDef[] {
  const comp = ROLE_COMPONENT[a.role];
  const l1 = Math.max(2, a.unlockLevel);
  const l2 = Math.min(10, Math.max(5, a.unlockLevel + 3));
  return [
    {
      id: `ab_${a.id}_1`, name: `${a.name} I: Tuned`, kind: 'ability', tier: 1, ability: a.id, level: l1,
      cost: { scrap: 20, items: { logic: 1, [comp]: 1 } },
      cooldownMul: 0.8, energyMul: 0.85, powerMul: 1, durationMul: 1,
      desc: 'Recalibrated routines: 20% faster cooldown and 15% less energy.',
    },
    {
      id: `ab_${a.id}_2`, name: `${a.name} II: Mastered`, kind: 'ability', tier: 2, ability: a.id, level: l2, requires: `ab_${a.id}_1`,
      cost: { scrap: 45, items: { logic: 2, [comp]: 2 } },
      cooldownMul: 0.65, energyMul: 0.75, powerMul: 1.25, durationMul: 1.5,
      desc: ABILITY_MASTERY[a.id] ?? 'A stronger version of the ability.',
    },
  ];
}

/** Every robot upgrade available to a robot role (chassis, cells, ability tiers). */
export function robotUpgrades(role: Role | null): RobotUpgradeDef[] {
  return [...CHASSIS, ...CELLS, ...robotAbilities(role).flatMap(abilityTiers)];
}

/** Look up any robot upgrade id (all roles). */
export function robotUpgradeDef(id: string): RobotUpgradeDef | undefined {
  const all: RobotUpgradeDef[] = [...CHASSIS, ...CELLS, ...ABILITIES.filter((a) => a.owner === 'robot').flatMap(abilityTiers)];
  return all.find((u) => u.id === id);
}

export type UpgradeStatus = 'owned' | 'available' | 'locked_level' | 'locked_prev' | 'unaffordable';

export function robotUpgradeStatus(state: GameState, u: RobotUpgradeDef): UpgradeStatus {
  if (state.robot.upgrades.includes(u.id)) return 'owned';
  if (u.requires && !state.robot.upgrades.includes(u.requires)) return 'locked_prev';
  if (state.robot.level < u.level) return 'locked_level';
  if (!canAfford(state, u.cost)) return 'unaffordable';
  return 'available';
}

export function buyRobotUpgrade(state: GameState, id: string): Result {
  const u = robotUpgradeDef(id);
  if (!u) return fail('Unknown upgrade.');
  if (u.kind === 'ability' && !robotAbilities(state.robot.role).some((a) => a.id === u.ability)) return fail('Not for this robot.');
  const st = robotUpgradeStatus(state, u);
  if (st === 'owned') return fail('Already installed.');
  if (st === 'locked_prev') return fail(`Install ${robotUpgradeDef(u.requires!)?.name ?? 'the previous tier'} first.`);
  if (st === 'locked_level') return fail(`Needs robot level ${u.level}.`);
  if (st === 'unaffordable') return fail(`Need ${missing(state, u.cost)[0]}.`);
  pay(state, u.cost);
  state.robot.upgrades.push(u.id);
  if (u.integrity) {
    state.robot.integrityMax += u.integrity;
    state.robot.integrity += u.integrity;
  }
  if (u.energy) {
    state.robot.energyMax += u.energy;
    state.robot.energy += u.energy;
  }
  return OK;
}

// ───────────────────────────── read model ─────────────────────────────

export interface AbilityStat {
  id: string;
  name: string;
  icon: string;
  unlockLevel: number;
  unlocked: boolean;
  /** 0 = base, 1 = Tuned, 2 = Mastered. */
  tier: 0 | 1 | 2;
  baseCooldown: number;
  baseEnergy: number;
  /** Effective values after upgrades (cooldown in seconds, energy rounded). */
  cooldown: number;
  energy: number;
  cooldownMul: number;
  energyMul: number;
  /** Damage / heal / strength multiplier. */
  powerMul: number;
  /** Effect duration / range multiplier. */
  durationMul: number;
  /** Tier II text, when mastered. */
  mastery: string | null;
}

export interface RobotStats {
  level: number;
  xp: number;
  /** Total XP at which the next level is reached (null at max level). */
  xpNext: number | null;
  /** Total XP at which the current level was reached. */
  xpLevel: number;
  integrity: number;
  integrityMax: number;
  energy: number;
  energyMax: number;
  /** Installed tiers 0..3. */
  chassis: number;
  cell: number;
  bonusIntegrity: number;
  bonusEnergy: number;
  /** Integrity 0 = standby (abilities offline). */
  standby: boolean;
  abilities: AbilityStat[];
}

export function abilityStat(state: GameState, a: AbilityDef): AbilityStat {
  const ups = state.robot.upgrades;
  const tier: 0 | 1 | 2 = ups.includes(`ab_${a.id}_2`) ? 2 : ups.includes(`ab_${a.id}_1`) ? 1 : 0;
  const t = tier === 0 ? null : abilityTiers(a)[tier - 1]!;
  const cooldownMul = t?.cooldownMul ?? 1, energyMul = t?.energyMul ?? 1;
  return {
    id: a.id, name: a.name, icon: a.icon, unlockLevel: a.unlockLevel, unlocked: state.robot.level >= a.unlockLevel, tier,
    baseCooldown: a.cooldown, baseEnergy: a.energy,
    cooldown: Math.round(a.cooldown * cooldownMul * 10) / 10, energy: Math.round(a.energy * energyMul),
    cooldownMul, energyMul, powerMul: t?.powerMul ?? 1, durationMul: t?.durationMul ?? 1,
    mastery: tier === 2 ? ABILITY_MASTERY[a.id] ?? null : null,
  };
}

/** Pure robot read model: levels, bars, installed tiers and effective ability numbers. Never throws. */
export function robotStats(state: GameState): RobotStats {
  const r = state.robot;
  const ups = r.upgrades ?? [];
  const tierOf = (list: readonly RobotUpgradeDef[]) => list.filter((u) => ups.includes(u.id)).length;
  const sum = (list: readonly RobotUpgradeDef[], k: 'integrity' | 'energy') => list.filter((u) => ups.includes(u.id)).reduce((n, u) => n + (u[k] ?? 0), 0);
  const level = Math.max(1, Math.min(10, r.level | 0));
  return {
    level,
    xp: r.xp,
    xpNext: level >= 10 ? null : ROBOT_XP_TABLE[level + 1] ?? null,
    xpLevel: ROBOT_XP_TABLE[level] ?? 0,
    integrity: r.integrity,
    integrityMax: r.integrityMax,
    energy: r.energy,
    energyMax: r.energyMax,
    chassis: tierOf(CHASSIS),
    cell: tierOf(CELLS),
    bonusIntegrity: sum(CHASSIS, 'integrity'),
    bonusEnergy: sum(CELLS, 'energy'),
    standby: r.integrity <= 0,
    abilities: robotAbilities(r.role).map((a) => abilityStat(state, a)),
  };
}
