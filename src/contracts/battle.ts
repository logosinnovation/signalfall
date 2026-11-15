// BATTLE CONTRACT — owned by the integrator. Shapes shared by the battle engine (src/systems/battle), the engagement
// overlay (src/ui/battle), art (species sprites), planets, ship, boarding, finale and tests. Design: docs/BATTLES.md.

import type { Biome, SectorId } from './gameplay';
import type { MusicId } from './audio';
import type { Role, ShipSystemId } from './state';

// ───────────────────────────── types ─────────────────────────────
export const BATTLE_TYPES = ['kinetic', 'thermal', 'cryo', 'ion', 'signal'] as const;
export type BattleType = (typeof BATTLE_TYPES)[number];

/** Attacker type → defender types it hits ×2. The reverse direction is ×0.5. Everything else ×1. (docs/BATTLES.md) */
export const TYPE_STRONG: Readonly<Record<BattleType, readonly BattleType[]>> = {
  thermal: ['cryo', 'kinetic'],
  cryo: ['ion', 'signal'],
  kinetic: ['signal', 'cryo'],
  ion: ['kinetic', 'thermal'],
  signal: ['ion', 'thermal'],
};

export type StatusId = 'overheat' | 'frozen' | 'shorted' | 'jammed' | 'corroded';
export type StatKey = 'attack' | 'defense' | 'tech' | 'shielding' | 'speed';

export interface Stats {
  integrity: number;
  attack: number;
  defense: number;
  tech: number;
  shielding: number;
  speed: number;
}

// ───────────────────────────── moves ─────────────────────────────
export type MoveCategory = 'physical' | 'tech' | 'status';

export type MoveEffect =
  | { kind: 'status'; status: StatusId; chance: number; target: 'foe' | 'self' }
  | { kind: 'stat'; stat: StatKey | 'accuracy' | 'evasion'; stages: number; target: 'foe' | 'self'; chance?: number }
  | { kind: 'heal'; pct: number; target: 'self' }
  | { kind: 'drain'; pct: number }
  | { kind: 'recoil'; pct: number }
  | { kind: 'multi'; min: number; max: number }
  | { kind: 'shield'; turns: number }
  | { kind: 'charge' }
  | { kind: 'energy'; amount: number; target: 'self' | 'foe' }
  | { kind: 'crit_up' }
  | { kind: 'cleanse' }
  | { kind: 'never_miss' };

export interface MoveDef {
  id: string;
  name: string;
  type: BattleType;
  category: MoveCategory;
  /** 0 for status moves. */
  power: number;
  /** 1..100; 101 = never misses. */
  accuracy: number;
  /** Energy cost (0 for the always-available basic move). */
  cost: number;
  priority?: number;
  effects?: MoveEffect[];
  desc: string;
  /** Unique to one species line (mutations, guardians, companions). */
  signature?: boolean;
  /** Animation preset for the overlay, e.g. 'kinetic_hit', 'thermal_burst', 'cryo_shards', 'ion_arc', 'signal_wave', 'heal', 'shield', 'buff', 'debuff'. */
  fx: string;
}

export interface TraitDef {
  id: string;
  name: string;
  desc: string;
}

// ───────────────────────────── species ─────────────────────────────
export type SpeciesOrigin = 'companion' | 'hushed' | 'mutant' | 'wildlife' | 'alien' | 'raider' | 'guardian' | 'warden';

/** How the art system composes a species' look from an existing base sprite (no hand-drawn sprite per species). */
export interface SpriteRecipe {
  /** Existing sprite id, e.g. 'enemy_crawler', 'robot_engineer'. */
  base: string;
  /** Hue shift in degrees, saturation/brightness multipliers (palette mutation). */
  hue?: number;
  sat?: number;
  bright?: number;
  /** Mutation part overlay ids (drawn by src/art/battle), e.g. 'crystal_spikes', 'vent_stacks', 'ion_coils'. */
  parts?: string[];
  /** Pixel scale relative to the base sprite (1 = same). */
  scale?: number;
  /** Hushed look (drained palette, magenta optics); rebooted units render restored. */
  hushed?: boolean;
}

export interface SpeciesDef {
  id: string;
  /** Signal Index number, 1..N (stable across builds: generated from a fixed seed). */
  index: number;
  name: string;
  /** Base chassis id ('crawler', 'drone', … or 'companion_engineer' …). */
  base: string;
  /** 0 = base form; 1..4 = mutation tier (rises with sector). */
  tier: 0 | 1 | 2 | 3 | 4;
  types: [BattleType] | [BattleType, BattleType];
  baseStats: Stats;
  traits: string[];
  learnset: { level: number; move: string }[];
  sprite: SpriteRecipe;
  rebootable: boolean;
  origin: SpeciesOrigin;
  biomes: Biome[] | 'any';
  sectors: SectorId[];
  /** Signal Index lore line. */
  lore: string;
  salvage: Record<string, number>;
  /** XP base yield. */
  xpYield: number;
  /** 1..255, higher = easier to reboot. */
  rebootRate: number;
}

// ───────────────────────────── units (instances) ─────────────────────────────
/** One robot: your named robot (lead), a rescued crew robot, or an enemy. JSON-serializable. */
export interface RobotUnit {
  uid: string;
  species: string;
  nickname?: string;
  level: number;
  xp: number;
  /** Current integrity (HP). Max comes from species + level + upgrades. */
  integrity: number;
  energy: number;
  /** Known moves (max 4). */
  moves: string[];
  status?: StatusId | null;
  /** Installed upgrade ids (chassis, power cell, stat modules…). */
  upgrades: string[];
  /** Small seeded stat variation so two of a species differ. */
  quirks?: Partial<Record<keyof Stats, number>>;
  /** Crew duty station on the ship (rescued robots). */
  station?: ShipSystemId | null;
  /** World index where this robot was rebooted. */
  rebootedOn?: number;
}

// ───────────────────────────── engagements ─────────────────────────────
export type EngagementKind = 'wild' | 'guardian' | 'lighthouse' | 'warden' | 'raider' | 'boarding' | 'training' | 'tutorial';

export interface EngagementSetup {
  kind: EngagementKind;
  /** Enemy side, 1..3 units (fought one at a time). */
  enemies: RobotUnit[];
  /** Backdrop id: a Biome, or 'ship', 'nova', 'cantor', 'sim'. */
  backdrop: string;
  canWithdraw: boolean;
  canReboot: boolean;
  /** Raider crews: the scavenger who commands them (paper-doll opts or sprite id) and their name. */
  commander?: { name: string; sprite: string };
  music?: MusicId;
  seed: number;
  intro?: string;
  /** Extra rewards on a win (scrap/items), on top of salvage/XP. */
  rewards?: { scrap?: number; items?: Record<string, number> };
  /** Tutorial hints on (Halcyon). */
  tutorial?: boolean;
  /** The player struck first with a field ability: the enemy lead starts weakened and/or with a status. The engagement
   * screen stages a "First strike!" beat (set by the planet's withFirstStrike; do not detect it from the intro text). */
  firstStrike?: boolean;
}

export type EngagementOutcome = 'win' | 'lose' | 'withdrew';

export interface EngagementResult {
  outcome: EngagementOutcome;
  /** XP given per squad uid (already applied to the state by the overlay). */
  xp: Record<string, number>;
  /** Robots rebooted this engagement (already added to state.ship.crew). */
  rebooted: RobotUnit[];
  /** Components salvaged (already added to inventory). */
  salvaged: Record<string, number>;
  turns: number;
  /** Species ids seen this engagement (already added to the Signal Index). */
  seen: string[];
}

/** Role → the Command available in engagements (docs/BATTLES.md). */
export const ROLE_COMMAND: Readonly<Record<Role, { id: string; name: string; desc: string }>> = {
  engineer: { id: 'field_repair', name: 'Field Repair', desc: 'Repair your active robot by 35% of its integrity.' },
  scout: { id: 'scan', name: 'Scan', desc: 'Reveal the enemy’s moves and weakness; your squad’s accuracy +1.' },
  scientist: { id: 'expose', name: 'Expose', desc: 'Enemy Shielding −2 and its weakness is revealed.' },
  military: { id: 'overcharge', name: 'Overcharge', desc: 'Your next attack hits ×1.6 and ignores shields.' },
};

/** Sector → [min, max] enemy level band (docs/BATTLES.md "Gating"). */
export const SECTOR_LEVELS: Readonly<Record<SectorId, readonly [number, number]>> = {
  0: [2, 9],
  1: [8, 17],
  2: [15, 26],
  3: [24, 36],
  4: [34, 48],
};

export const MAX_LEVEL = 50;
/** Words the presentation must never use (originality; enforced by tests/battle/originality.test.ts). */
export const BANNED_TERMS: readonly string[] = [
  'pokémon', 'pokemon', 'pokédex', 'pokedex', 'poké', 'trainer', 'gym leader', 'gym', 'badge', 'fainted', 'super effective',
  'not very effective', 'wild pokemon', 'appeared!', ' tm ', ' hm ', 'catch', 'caught',
];
