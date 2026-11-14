// Combat data: enemy definitions (one per ENEMY_IDS entry), Multi-Tool tuning, ability slot layouts per role,
// suit mods and hazard rates. Pure data — imports contracts only (safe to load in Node tools/tests).

import { ABILITIES, ENEMY_IDS, type AbilityDef, type EnemyDef, type EnemyId, type Hazard } from '../../contracts/gameplay';
import type { Role } from '../../contracts/state';

/** AI archetype keys (one per enemy id; distinct behaviour each). */
export type EnemyAI = EnemyId;

/** EnemyDef plus the tuning the combat AI needs. */
export interface CombatEnemyDef extends EnemyDef {
  id: EnemyId;
  ai: EnemyAI;
  /** Hushed machine look (grey tint, magenta glow, static flicker). */
  hushed: boolean;
  /** Collision radius. */
  radius: number;
  /** Hover height (flying units). */
  hover: number;
  /** Notices targets within this range (needs line of sight). */
  aggroRange: number;
  /** Gives up and walks home when this far from home. */
  leash: number;
  /** Attack reach / preferred firing range. */
  range: number;
  /** Seconds between attacks. */
  cooldown: number;
  /** Wind-up (telegraph) before an attack, seconds. */
  windup: number;
  /** Projectile speed for ranged units (units/s). */
  shotSpeed: number;
  /** Regenerating shield points (seeder). */
  shield: number;
  /** 0..1 resistance to knockback. */
  heft: number;
  /** Extra scrap dropped when disabled (raiders, nodes). */
  scrap: number;
  /** Typical group size when spawned with spawnGroup. */
  pack: number;
}

const E = (d: CombatEnemyDef): CombatEnemyDef => d;

/** Every field enemy. Typed as Record<EnemyId, ...> so a missing id is a compile error. */
export const ENEMY_DEFS: Readonly<Record<EnemyId, CombatEnemyDef>> = {
  crawler: E({
    id: 'crawler', ai: 'crawler', name: 'Hushed Crawler', sprite: 'enemy_crawler', hp: 30, speed: 2.4, damage: 8,
    behavior: 'melee', flying: false, rebootable: true, salvage: { servo: 1, alloy: 1 }, xp: 12, minDifficulty: 1,
    hushed: true, radius: 0.32, hover: 0, aggroRange: 6.5, leash: 13, range: 2.4, cooldown: 1.3, windup: 0.45,
    shotSpeed: 0, shield: 0, heft: 0.1, scrap: 1, pack: 3,
  }),
  drone: E({
    id: 'drone', ai: 'drone', name: 'Hushed Survey Drone', sprite: 'enemy_drone', hp: 22, speed: 3.0, damage: 6,
    behavior: 'ranged', flying: true, rebootable: true, salvage: { capacitor: 1, lens: 1 }, xp: 14, minDifficulty: 1,
    hushed: true, radius: 0.3, hover: 0.9, aggroRange: 8, leash: 15, range: 5.2, cooldown: 1.5, windup: 0.35,
    shotSpeed: 7.5, shield: 0, heft: 0, scrap: 1, pack: 2,
  }),
  sentinel: E({
    id: 'sentinel', ai: 'sentinel', name: 'Hushed Sentinel', sprite: 'enemy_sentinel', hp: 60, speed: 0, damage: 5,
    behavior: 'turret', flying: false, rebootable: true, salvage: { lens: 1, logic: 1 }, xp: 18, minDifficulty: 2,
    hushed: true, radius: 0.45, hover: 0, aggroRange: 8.5, leash: 99, range: 8.5, cooldown: 0.22, windup: 0.6,
    shotSpeed: 9, shield: 0, heft: 1, scrap: 2, pack: 1,
  }),
  brute: E({
    id: 'brute', ai: 'brute', name: 'Hushed Loader', sprite: 'enemy_brute', hp: 120, speed: 1.25, damage: 16,
    behavior: 'brute', flying: false, rebootable: true, salvage: { alloy: 2, servo: 1, coolant: 1 }, xp: 35, minDifficulty: 2,
    hushed: true, radius: 0.55, hover: 0, aggroRange: 7, leash: 12, range: 2.6, cooldown: 2.6, windup: 0.95,
    shotSpeed: 0, shield: 0, heft: 0.85, scrap: 3, pack: 1,
  }),
  swarmling: E({
    id: 'swarmling', ai: 'swarmling', name: 'Hushed Swarmling', sprite: 'enemy_swarmling', hp: 8, speed: 4.0, damage: 3,
    behavior: 'swarm', flying: false, rebootable: true, salvage: { capacitor: 1 }, xp: 4, minDifficulty: 1,
    hushed: true, radius: 0.2, hover: 0, aggroRange: 7, leash: 14, range: 0.6, cooldown: 0.8, windup: 0.12,
    shotSpeed: 0, shield: 0, heft: 0, scrap: 0, pack: 5,
  }),
  seeder: E({
    id: 'seeder', ai: 'seeder', name: 'Seeder Surveyor', sprite: 'enemy_seeder', hp: 90, speed: 1.5, damage: 9,
    behavior: 'ranged', flying: false, rebootable: true, salvage: { logic: 1, antenna: 1, quantum: 1 }, xp: 60, minDifficulty: 4,
    hushed: true, radius: 0.5, hover: 0.25, aggroRange: 8, leash: 14, range: 6, cooldown: 2.1, windup: 0.6,
    shotSpeed: 6.5, shield: 60, heft: 0.7, scrap: 4, pack: 1,
  }),
  warden_node: E({
    id: 'warden_node', ai: 'warden_node', name: 'Warden Node', sprite: 'enemy_warden_node', hp: 200, speed: 0, damage: 6,
    behavior: 'boss', flying: false, rebootable: false, salvage: { antenna: 2, logic: 1, quantum: 1 }, xp: 80, minDifficulty: 5,
    hushed: true, radius: 0.7, hover: 0, aggroRange: 9, leash: 99, range: 9, cooldown: 5.5, windup: 1.0,
    shotSpeed: 5, shield: 0, heft: 1, scrap: 8, pack: 1,
  }),
  raider: E({
    id: 'raider', ai: 'raider', name: 'Raider', sprite: 'enemy_raider', hp: 40, speed: 2.7, damage: 7,
    behavior: 'ranged', flying: false, rebootable: false, salvage: { coolant: 1, datashard: 1 }, xp: 16, minDifficulty: 1,
    hushed: false, radius: 0.3, hover: 0, aggroRange: 8, leash: 16, range: 6, cooldown: 2.2, windup: 0.4,
    shotSpeed: 10, shield: 0, heft: 0.2, scrap: 4, pack: 2,
  }),
  grazer: E({
    id: 'grazer', ai: 'grazer', name: 'Grazer', sprite: 'enemy_grazer', hp: 24, speed: 2.2, damage: 0,
    behavior: 'wildlife', flying: false, rebootable: false, salvage: { sample: 1 }, xp: 2, minDifficulty: 1,
    hushed: false, radius: 0.4, hover: 0, aggroRange: 3, leash: 10, range: 0, cooldown: 0, windup: 0,
    shotSpeed: 0, shield: 0, heft: 0.3, scrap: 0, pack: 3,
  }),
  stalker: E({
    id: 'stalker', ai: 'stalker', name: 'Stalker', sprite: 'enemy_stalker', hp: 50, speed: 2.1, damage: 12,
    behavior: 'wildlife', flying: false, rebootable: false, salvage: { sample: 1 }, xp: 15, minDifficulty: 2,
    hushed: false, radius: 0.4, hover: 0, aggroRange: 5, leash: 7, range: 4.5, cooldown: 2.4, windup: 0.6,
    shotSpeed: 0, shield: 0, heft: 0.4, scrap: 0, pack: 1,
  }),
  glider: E({
    id: 'glider', ai: 'glider', name: 'Glider', sprite: 'enemy_glider', hp: 20, speed: 3.2, damage: 6,
    behavior: 'wildlife', flying: true, rebootable: false, salvage: { sample: 1 }, xp: 10, minDifficulty: 1,
    hushed: false, radius: 0.35, hover: 1.4, aggroRange: 6.5, leash: 12, range: 5, cooldown: 3, windup: 0.5,
    shotSpeed: 0, shield: 0, heft: 0, scrap: 0, pack: 2,
  }),
};

/** All enemy defs in ENEMY_IDS order. */
export function enemyDefList(): CombatEnemyDef[] {
  return ENEMY_IDS.map((id) => ENEMY_DEFS[id]);
}

/** Enemy def by id (warns once and falls back to the crawler for unknown ids; never throws). */
const warnedIds = new Set<string>();
export function enemyDef(id: string): CombatEnemyDef {
  const d = (ENEMY_DEFS as Record<string, CombatEnemyDef | undefined>)[id];
  if (d) return d;
  if (!warnedIds.has(id)) {
    warnedIds.add(id);
    console.warn(`[combat] unknown enemy id "${id}"; using crawler`);
  }
  return ENEMY_DEFS.crawler;
}

// ───────────────────────────── Multi-Tool ─────────────────────────────
export const TOOL = {
  damage: 10,
  /** Seconds between shots while fire is held. */
  interval: 0.17,
  heatPerShot: 0.085,
  /** Heat cooled per second after `coolDelay` without firing. */
  coolRate: 0.55,
  coolDelay: 0.3,
  /** While overheated: locked until heat falls below this. */
  overheatRelease: 0.3,
  overheatCoolRate: 0.65,
  boltSpeed: 15,
  boltRange: 9,
  knockback: 2.6,
  /** Military Contractor multiplier. */
  militaryMul: 1.25,
  /** Analyzed (weak point) multiplier. */
  analyzedMul: 1.25,
};

export const ENERGY_REGEN = 3.2; // robot energy per second
export const ASSIST_COOLDOWN = 45;
export const PLAYER_HIT_IFRAMES = 0.55;

// ───────────────────────────── Slots ─────────────────────────────
/**
 * Robot abilities on keys 1-4 per robot role. Ordered by unlock level. The Scientist robot has five robot
 * abilities: Ration Synth is not on a key — the robot casts it on its own out of combat (see README).
 */
export const ROBOT_SLOTS: Readonly<Record<Role, readonly [string, string, string, string]>> = {
  engineer: ['construct', 'repair', 'turret', 'fortify'],
  scout: ['tether', 'recon', 'dart', 'decoy'],
  scientist: ['weather', 'experiment', 'stasis', 'bloom'],
  military: ['cannon', 'demolish', 'shield_bubble', 'barrage'],
};

/** Player skills on Q (skillA) and F (skillB) per role (GDD 4.2). */
export const PLAYER_SKILLS: Readonly<Record<Role, readonly [string, string]>> = {
  engineer: ['patch', 'barricade'],
  scout: ['pulse_scan', 'cloak'],
  scientist: ['analyze', 'synthesize'],
  military: ['overcharge', 'breach'],
};

/** Gate-only player abilities and passives per role (used at gates through interact). */
export const PLAYER_GATE_SKILLS: Readonly<Record<Role, readonly string[]>> = {
  engineer: ['hack', 'dismantle', 'patch'],
  scout: ['track', 'vent_route'],
  scientist: ['scanner_light'],
  military: ['breach'],
};

/** What Partner Assist does in a fight, by the partner's role (at a gate it applies the gate solution). */
export const ASSIST_COMBAT: Readonly<Record<Role, string>> = {
  engineer: 'turret',
  scout: 'dart',
  scientist: 'stasis',
  military: 'barrage',
};

export function ability(id: string): AbilityDef | undefined {
  return ABILITIES.find((a) => a.id === id);
}

// ───────────────────────────── Suit and hazards ─────────────────────────────
/** Suit mod id that protects against each hazard (state.player.suit.mods). */
export const HAZARD_MOD: Readonly<Record<Exclude<Hazard, 'none'>, string>> = {
  heat: 'thermal',
  cold: 'insulation',
  toxic: 'rebreather',
  radiation: 'radshield',
};
/** Suit mod that cuts incoming damage by 20% (GDD 5.7 Armor Weave). */
export const ARMOR_MOD = 'armor';
export const ARMOR_MUL = 0.8;
/** Health drained per second inside an unprotected hazard zone. */
export const HAZARD_DRAIN: Readonly<Record<Exclude<Hazard, 'none'>, number>> = {
  heat: 2.4,
  cold: 1.8,
  toxic: 2.0,
  radiation: 2.8,
};
/** Scientist passive: hazard drain −50%. */
export const SCIENTIST_HAZARD_MUL = 0.5;
