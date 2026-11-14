// GAME STATE CONTRACT — owned by the integrator. Plain JSON-serializable data only (no classes, no Maps).
// Feature agents may store extra data under story.flags or the `ext` bag; ask the integrator to promote fields.

import type { HairStyle, SkinTone } from './art';
import type { StatusId } from './battle';

/** v2 (2026-11-14): turn-based engagements — battle fields on robot and crew, squad, Signal Index (docs/BATTLES.md). */
export const SAVE_VERSION = 2;

export type Role = 'engineer' | 'scout' | 'scientist' | 'military';
export const ROLES: readonly Role[] = ['engineer', 'scout', 'scientist', 'military'];
/** Partner is always the complementary role (GDD 4.4). */
export const PARTNER_ROLE: Readonly<Record<Role, Role>> = {
  engineer: 'scout',
  scout: 'engineer',
  scientist: 'military',
  military: 'scientist',
};
export const ROLE_LABEL: Readonly<Record<Role, string>> = {
  engineer: 'Engineer',
  scout: 'Scout',
  scientist: 'Scientist',
  military: 'Military Contractor',
};
export const ROLE_COLOR: Readonly<Record<Role, string>> = {
  engineer: '#ff8a3d',
  scout: '#9c6bff',
  scientist: '#6fe6ff',
  military: '#7f9446',
};

export type ShipSystemId = 'shields' | 'engines' | 'weapons' | 'sensors' | 'bay';
export const SHIP_SYSTEMS: readonly ShipSystemId[] = ['shields', 'engines', 'weapons', 'sensors', 'bay'];

export type PlayerOutfit = 'casual' | 'cadet' | 'dress_uniform' | 'jumpsuit' | 'suit';

export interface Appearance {
  skin: SkinTone;
  hairStyle: HairStyle;
  hairColor: string;
}

export interface CrewMember {
  id: string;
  name: string;
  /** Sprite id of the rescued robot. */
  sprite: string;
  station: ShipSystemId | null;
  /** 1..3 — manning bonus strength. */
  skill: number;
  hp: number;
  // ── v2 battle fields (a crew robot is a full RobotUnit, see src/contracts/battle.ts; uid = id) ──
  species?: string;
  level?: number;
  xp?: number;
  integrity?: number;
  energy?: number;
  moves?: string[];
  status?: StatusId | null;
  upgrades?: string[];
  quirks?: Record<string, number>;
  rebootedOn?: number;
}

export interface LogEntry {
  day: number;
  kind: 'story' | 'mission' | 'comm' | 'note';
  text: string;
}

export interface GameState {
  version: number;
  playtimeSec: number;
  player: {
    name: string;
    appearance: Appearance;
    role: Role | null;
    /** 0..100. Starts at 70; the first night aboard ship restores 100. */
    health: number;
    outfit: PlayerOutfit;
    /** Helmet currently on (only meaningful when outfit === 'suit'). */
    helmet: boolean;
    suit: { issued: boolean; color: string; mods: string[] };
    skillRanks: Record<string, number>;
  };
  robot: {
    name: string;
    role: Role | null;
    level: number;
    xp: number;
    integrity: number;
    integrityMax: number;
    energy: number;
    energyMax: number;
    upgrades: string[];
    // ── v2 battle fields: the named robot is the squad lead (uid 'lead') ──
    /** Species id, e.g. 'companion_engineer' (set when the role is chosen). */
    species?: string;
    /** Known moves (max 4). */
    moves?: string[];
    status?: StatusId | null;
    quirks?: Record<string, number>;
  };
  partner: {
    assigned: boolean;
    name: string;
    role: Role | null;
    robotName: string;
  };
  ship: {
    name: string;
    hull: number;
    hullMax: number;
    fuel: number;
    scrap: number;
    reactor: number;
    systems: Record<ShipSystemId, { level: number; power: number; damage: number }>;
    weapons: string[];
    mods: string[];
    crew: CrewMember[];
  };
  /** item id -> count (components, goods, consumables, key items). */
  inventory: Record<string, number>;
  story: {
    /** 0 prologue, 1 Under Orders, 2 Free Navigation, 3 The Source. */
    phase: 0 | 1 | 2 | 3;
    chapter: string;
    flags: Record<string, boolean | number | string>;
    objective: string | null;
    objectiveTarget: { scene: string; x: number; z: number } | null;
    log: LogEntry[];
    ending: null | 'silence' | 'share';
    roleObjective: { progress: number; goal: number; done: boolean };
    choirFragments: number;
    lighthousesRestored: number[];
  };
  galaxy: {
    seed: number;
    /** Index of the world the ship is at (0 = Nova Galactica). */
    current: number;
    visited: number[];
    restored: number[];
    scanned: number[];
    /** Phase 1: jump drive locked to assigned world. */
    navLocked: boolean;
    assigned: number | null;
  };
  location: { scene: string; spawn?: string; x?: number; z?: number; worldIndex?: number };
  /** Base/ship clock. minutes = minutes since midnight. */
  clock: { day: number; minutes: number };
  stats: {
    enemiesDisabled: number;
    robotsRebooted: number;
    robotsSalvaged: number;
    jumps: number;
    worldsVisited: number;
    relaysRestored: number;
    evacuations: number;
  };
  /** Active squad: up to 2 crew ids that fight beside the named robot (the lead). */
  squad: string[];
  /** Signal Index: species ids seen in engagements and rebooted into the crew. */
  index: { seen: string[]; rebooted: string[] };
  /** Free-form extension bag for feature modules (namespaced keys, JSON only). */
  ext: Record<string, unknown>;
}

export const GALAXY_SEED = 0x51a1fa11;

export function newGameState(): GameState {
  return {
    version: SAVE_VERSION,
    playtimeSec: 0,
    player: {
      name: 'Avery',
      appearance: { skin: 1, hairStyle: 'short', hairColor: '#3b2a20' },
      role: null,
      health: 70,
      outfit: 'casual',
      helmet: false,
      suit: { issued: false, color: '#ff8a3d', mods: [] },
      skillRanks: {},
    },
    robot: {
      name: '',
      role: null,
      level: 1,
      xp: 0,
      integrity: 100,
      integrityMax: 100,
      energy: 100,
      energyMax: 100,
      upgrades: [],
      species: '',
      moves: [],
      status: null,
    },
    partner: { assigned: false, name: 'Juno Reyes', role: null, robotName: '' },
    ship: {
      name: 'Galactic Cruiser Series 3',
      hull: 30,
      hullMax: 30,
      fuel: 8,
      scrap: 40,
      reactor: 8,
      systems: {
        shields: { level: 2, power: 2, damage: 0 },
        engines: { level: 2, power: 2, damage: 0 },
        weapons: { level: 2, power: 2, damage: 0 },
        sensors: { level: 1, power: 1, damage: 0 },
        bay: { level: 1, power: 1, damage: 0 },
      },
      weapons: ['pulse_laser'],
      mods: [],
      crew: [],
    },
    inventory: {},
    story: {
      phase: 0,
      chapter: 'earth',
      flags: {},
      objective: null,
      objectiveTarget: null,
      log: [],
      ending: null,
      roleObjective: { progress: 0, goal: 5, done: false },
      choirFragments: 0,
      lighthousesRestored: [],
    },
    galaxy: {
      seed: GALAXY_SEED,
      current: 0,
      visited: [0],
      restored: [],
      scanned: [0, 1],
      navLocked: true,
      assigned: 1,
    },
    location: { scene: 'title' },
    clock: { day: 1, minutes: 14 * 60 },
    stats: {
      enemiesDisabled: 0,
      robotsRebooted: 0,
      robotsSalvaged: 0,
      jumps: 0,
      worldsVisited: 0,
      relaysRestored: 0,
      evacuations: 0,
    },
    squad: [],
    index: { seen: [], rebooted: [] },
    ext: {},
  };
}
