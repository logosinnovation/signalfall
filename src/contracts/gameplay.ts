// GAMEPLAY CONTRACT — owned by the integrator. Data model shared by galaxy, planet generation, combat,
// abilities, ship combat, events, upgrades and UI. Single source of truth for the gate table (GDD 5.4).

import type { Role, ShipSystemId } from './state';

// ───────────────────────────── Items ─────────────────────────────
export type ItemKind = 'component' | 'good' | 'consumable' | 'key';

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  /** Icon id (art), e.g. 'i_servo'. */
  icon: string;
  desc: string;
  /** Trade value in scrap. */
  value: number;
  rarity: 1 | 2 | 3;
}

export const ITEMS: readonly ItemDef[] = [
  { id: 'servo', name: 'Servo', kind: 'component', icon: 'i_servo', desc: 'Precision actuator. Robot mobility and ship engines.', value: 8, rarity: 1 },
  { id: 'capacitor', name: 'Capacitor', kind: 'component', icon: 'i_capacitor', desc: 'Stores a burst of power. Energy cells and weapons.', value: 8, rarity: 1 },
  { id: 'alloy', name: 'Alloy Plate', kind: 'component', icon: 'i_alloy', desc: 'Armor plating. Robot chassis and ship hull.', value: 6, rarity: 1 },
  { id: 'lens', name: 'Optic Lens', kind: 'component', icon: 'i_lens', desc: 'Ground crystal optics. Sensors and scanners.', value: 10, rarity: 2 },
  { id: 'coolant', name: 'Coolant Cell', kind: 'component', icon: 'i_coolant', desc: 'Keeps hot systems from melting. Weapons and suits.', value: 9, rarity: 1 },
  { id: 'logic', name: 'Logic Core', kind: 'component', icon: 'i_logic', desc: 'A thinking chip. Ability upgrades and reboots.', value: 14, rarity: 2 },
  { id: 'antenna', name: 'Antenna Array', kind: 'component', icon: 'i_antenna', desc: 'Signal hardware. Relays, sensors, comms.', value: 12, rarity: 2 },
  { id: 'biogel', name: 'Biogel', kind: 'component', icon: 'i_biogel', desc: 'Self-sealing repair gel. Restores robot integrity.', value: 7, rarity: 1 },
  { id: 'quantum', name: 'Quantum Coil', kind: 'component', icon: 'i_quantum', desc: 'Rare. Reactor and top-tier upgrades.', value: 40, rarity: 3 },
  { id: 'ration', name: 'Ration', kind: 'consumable', icon: 'i_ration', desc: 'Restores 15 health.', value: 5, rarity: 1 },
  { id: 'medkit', name: 'Medkit', kind: 'consumable', icon: 'i_medkit', desc: 'Restores 35 health.', value: 15, rarity: 2 },
  { id: 'reset_chip', name: 'Reset Chip', kind: 'consumable', icon: 'i_reset_chip', desc: 'Engagement item. Clears a Shorted or Jammed robot.', value: 9, rarity: 1 },
  { id: 'sample', name: 'Sample', kind: 'good', icon: 'i_sample', desc: 'Biological or mineral sample. Research and trade.', value: 6, rarity: 1 },
  { id: 'datashard', name: 'Data Shard', kind: 'good', icon: 'i_datashard', desc: 'Recovered logs. Lore, and Command pays for them.', value: 12, rarity: 2 },
  { id: 'fuel_cell', name: 'Fuel Cell', kind: 'good', icon: 'i_fuel', desc: 'One jump of fuel. Added to the ship on pickup.', value: 10, rarity: 1 },
  { id: 'choir_fragment', name: 'Choir Fragment', kind: 'key', icon: 'i_fragment', desc: 'A crystal that hums in radio. Something is singing.', value: 0, rarity: 3 },
  { id: 'radio_half', name: "Pip's Radio", kind: 'key', icon: 'i_relay', desc: 'One half of an old pair of handheld radios. "Call me when you get there."', value: 0, rarity: 3 },
  { id: 'keycard', name: 'Keycard', kind: 'key', icon: 'i_lock', desc: 'Opens a locked door on this world.', value: 0, rarity: 1 },
];

// ───────────────────────────── Worlds ─────────────────────────────
export type Biome = 'terran' | 'ocean' | 'ice' | 'magma' | 'gas' | 'desert' | 'jungle' | 'barren' | 'toxic' | 'crystal';
export const BIOMES: readonly Biome[] = ['terran', 'ocean', 'ice', 'magma', 'gas', 'desert', 'jungle', 'barren', 'toxic', 'crystal'];

export type Hazard = 'none' | 'heat' | 'cold' | 'toxic' | 'radiation';

export type ConflictType =
  | 'hushed_machines' | 'storm_season' | 'wildlife' | 'raiders' | 'reactor_failure'
  | 'food_shortage' | 'quake' | 'flooding' | 'sickness' | 'lost_contact';

export type ColonyType = 'terraformed_colony' | 'research_outpost' | 'mining_station' | 'robot_terraforming_site' | 'abandoned';

export type SectorId = 0 | 1 | 2 | 3 | 4;
export const SECTOR_NAMES: readonly string[] = ['Near Reach', 'Lantern Belt', 'Driftlands', 'Far Shoals', 'The Quiet'];

export interface WorldInfo {
  index: number;            // 0..499 (0 = Nova Galactica, 1 = Halcyon, 499 = Cantor's Deep)
  name: string;
  designation: string;      // catalog code, e.g. "LB-217"
  sector: SectorId;
  x: number;                // galaxy map coordinates (map space)
  y: number;
  biome: Biome;
  gravity: number;          // in g, 0.2..2.0
  atmosphere: 'breathable' | 'thin' | 'none' | 'toxic';
  temperatureC: number;
  hazard: Hazard;
  population: { humans: number; robots: number };
  colonyType: ColonyType;
  conflict: ConflictType;
  storyline: { id: string; title: string; hook: string };
  /** Gates on the critical path from landing zone to relay, in order. */
  gates: GateType[];
  difficulty: 1 | 2 | 3 | 4 | 5;
  /** Indices of worlds connected by jump lanes. */
  lanes: number[];
  lighthouse: boolean;
  hasFragment: boolean;
  /** Role whose personal objective has a clue/target here. */
  roleClue: Role | null;
  special: null | 'nova' | 'halcyon' | 'lighthouse' | 'cantor';
  seed: number;
}

// ───────────────────────────── Gates ─────────────────────────────
export type GateType = 'chasm' | 'water' | 'rubble' | 'door' | 'hazard' | 'dark' | 'power' | 'storm';
export const GATE_TYPES: readonly GateType[] = ['chasm', 'water', 'rubble', 'door', 'hazard', 'dark', 'power', 'storm'];

/**
 * Who can solve each gate and with which ability id (see ABILITIES). GDD 5.4.
 * Invariant (tested): every gate has a solution in {engineer, scout} AND in {scientist, military},
 * so every player role together with its complementary partner (PARTNER_ROLE) can pass every gate.
 * Partner Assist applies the partner role's solution (player skill or robot ability). Every solving ability
 * referenced here must have unlockLevel 1, except where another level-1 solution exists for the same pair.
 */
export const GATE_SOLUTIONS: Readonly<Record<GateType, Partial<Record<Role, string>>>> = {
  chasm: { engineer: 'construct', scout: 'tether', scientist: 'experiment', military: 'demolish' },
  water: { engineer: 'construct', scout: 'tether', scientist: 'weather' },
  rubble: { engineer: 'dismantle', scout: 'vent_route', scientist: 'experiment', military: 'demolish' },
  door: { engineer: 'hack', scout: 'track', military: 'breach' },
  hazard: { engineer: 'construct', scientist: 'weather' },
  dark: { scout: 'recon', scientist: 'scanner_light' },
  power: { engineer: 'patch', scientist: 'experiment' },
  storm: { engineer: 'construct', scientist: 'weather', military: 'shield_bubble' },
};

export const GATE_LABEL: Readonly<Record<GateType, string>> = {
  chasm: 'Chasm', water: 'Deep water', rubble: 'Rubble wall', door: 'Locked door',
  hazard: 'Hazard floor', dark: 'Dark zone', power: 'Power offline', storm: 'Storm front',
};

// ───────────────────────────── Abilities ─────────────────────────────
export interface AbilityDef {
  id: string;
  name: string;
  owner: 'player' | 'robot';
  role: Role;
  /** Robot level needed (player skills: 1). */
  unlockLevel: number;
  /** Robot energy cost (player skills: 0). */
  energy: number;
  /** Seconds. */
  cooldown: number;
  desc: string;
  icon: string;
  /** Gate types this ability can open (when used at a gate). */
  solves: GateType[];
  kind: 'utility' | 'attack' | 'defense' | 'support' | 'passive';
}

/** Ability ids referenced by GATE_SOLUTIONS must exist here. Numbers are starting values; tune in systems. */
export const ABILITIES: readonly AbilityDef[] = [
  // Engineer robot
  { id: 'construct', name: 'Construct', owner: 'robot', role: 'engineer', unlockLevel: 1, energy: 25, cooldown: 2, desc: 'Build a bridge, pontoon, platform or windbreak at a build site. Costs 3 scrap.', icon: 'i_ab_construct', solves: ['chasm', 'water', 'hazard', 'storm'], kind: 'utility' },
  { id: 'repair', name: 'Repair', owner: 'robot', role: 'engineer', unlockLevel: 1, energy: 15, cooldown: 6, desc: "Fix machinery; patches the partner robot's integrity.", icon: 'i_ab_repair', solves: [], kind: 'support' },
  { id: 'turret', name: 'Turret', owner: 'robot', role: 'engineer', unlockLevel: 3, energy: 35, cooldown: 18, desc: 'Deploy a sentry turret for 15 s.', icon: 'i_ab_turret', solves: [], kind: 'attack' },
  { id: 'fortify', name: 'Fortify', owner: 'robot', role: 'engineer', unlockLevel: 6, energy: 40, cooldown: 25, desc: 'Raise a shield wall that blocks shots and storm winds.', icon: 'i_ab_fortify', solves: ['storm'], kind: 'defense' },
  // Scout robot
  { id: 'tether', name: 'Tether', owner: 'robot', role: 'scout', unlockLevel: 1, energy: 20, cooldown: 2, desc: 'Fly across a gap or water and anchor a line to zip over.', icon: 'i_ab_tether', solves: ['chasm', 'water'], kind: 'utility' },
  { id: 'recon', name: 'Recon', owner: 'robot', role: 'scout', unlockLevel: 1, energy: 20, cooldown: 10, desc: 'Fly ahead beyond line of sight; reveals the map and enemies.', icon: 'i_ab_recon', solves: ['dark'], kind: 'utility' },
  { id: 'dart', name: 'Dart Strike', owner: 'robot', role: 'scout', unlockLevel: 3, energy: 20, cooldown: 6, desc: 'A fast diving strike.', icon: 'i_ab_dart', solves: [], kind: 'attack' },
  { id: 'decoy', name: 'Decoy', owner: 'robot', role: 'scout', unlockLevel: 6, energy: 30, cooldown: 20, desc: 'Projects a hologram enemies chase for 6 s.', icon: 'i_ab_decoy', solves: [], kind: 'defense' },
  // Scientist robot
  { id: 'weather', name: 'Weather', owner: 'robot', role: 'scientist', unlockLevel: 1, energy: 30, cooldown: 3, desc: 'Cool lava to rock, freeze water to ice, calm a storm, rain out fires.', icon: 'i_ab_weather', solves: ['water', 'hazard', 'storm'], kind: 'utility' },
  { id: 'ration_synth', name: 'Ration Synth', owner: 'robot', role: 'scientist', unlockLevel: 1, energy: 35, cooldown: 45, desc: 'Synthesize a Ration from local biomass.', icon: 'i_ab_ration', solves: [], kind: 'support' },
  { id: 'stasis', name: 'Stasis Field', owner: 'robot', role: 'scientist', unlockLevel: 3, energy: 30, cooldown: 16, desc: 'Slows enemies in an area for 5 s.', icon: 'i_ab_stasis', solves: [], kind: 'defense' },
  { id: 'experiment', name: 'Experiment', owner: 'robot', role: 'scientist', unlockLevel: 1, energy: 35, cooldown: 4, desc: 'Bio-foam bridge, rubble catalyst, or a bio-battery for dead machinery.', icon: 'i_ab_experiment', solves: ['chasm', 'rubble', 'power'], kind: 'utility' },
  { id: 'bloom', name: 'Bloom', owner: 'robot', role: 'scientist', unlockLevel: 6, energy: 45, cooldown: 30, desc: 'A healing spore field: party regains health over 8 s.', icon: 'i_ab_bloom', solves: [], kind: 'support' },
  // Military robot
  { id: 'cannon', name: 'Cannon', owner: 'robot', role: 'military', unlockLevel: 1, energy: 20, cooldown: 3, desc: 'Heavy shoulder-cannon shot.', icon: 'i_ab_cannon', solves: [], kind: 'attack' },
  { id: 'demolish', name: 'Demolish', owner: 'robot', role: 'military', unlockLevel: 1, energy: 30, cooldown: 3, desc: 'Blast rubble and walls; topple pylons into bridges.', icon: 'i_ab_demolish', solves: ['rubble', 'chasm'], kind: 'utility' },
  { id: 'shield_bubble', name: 'Shield Bubble', owner: 'robot', role: 'military', unlockLevel: 3, energy: 35, cooldown: 20, desc: 'A dome that blocks shots and storm winds for 6 s.', icon: 'i_ab_shield', solves: ['storm'], kind: 'defense' },
  { id: 'barrage', name: 'Barrage', owner: 'robot', role: 'military', unlockLevel: 6, energy: 45, cooldown: 24, desc: 'A spread of shells over an area.', icon: 'i_ab_barrage', solves: [], kind: 'attack' },
  // Player skills
  { id: 'patch', name: 'Patch', owner: 'player', role: 'engineer', unlockLevel: 1, energy: 0, cooldown: 4, desc: 'Repair machinery and restore power.', icon: 'i_ab_patch', solves: ['power'], kind: 'utility' },
  { id: 'barricade', name: 'Barricade', owner: 'player', role: 'engineer', unlockLevel: 1, energy: 0, cooldown: 14, desc: 'Deploy temporary cover.', icon: 'i_ab_barricade', solves: [], kind: 'defense' },
  { id: 'hack', name: 'Hack', owner: 'player', role: 'engineer', unlockLevel: 1, energy: 0, cooldown: 1, desc: 'Passive: open locked doors and terminals.', icon: 'i_ab_hack', solves: ['door'], kind: 'passive' },
  { id: 'dismantle', name: 'Dismantle', owner: 'player', role: 'engineer', unlockLevel: 1, energy: 0, cooldown: 1, desc: 'Take a rubble wall apart, piece by piece (slow).', icon: 'i_ab_dismantle', solves: ['rubble'], kind: 'utility' },
  { id: 'pulse_scan', name: 'Pulse Scan', owner: 'player', role: 'scout', unlockLevel: 1, energy: 0, cooldown: 8, desc: 'Reveal secrets and enemies nearby.', icon: 'i_ab_scan', solves: [], kind: 'utility' },
  { id: 'cloak', name: 'Cloak', owner: 'player', role: 'scout', unlockLevel: 1, energy: 0, cooldown: 16, desc: 'Unseen for 3 s.', icon: 'i_ab_cloak', solves: [], kind: 'defense' },
  { id: 'track', name: 'Track', owner: 'player', role: 'scout', unlockLevel: 1, energy: 0, cooldown: 1, desc: 'Passive: follow tracks to hidden keycards and routes.', icon: 'i_ab_track', solves: ['door'], kind: 'passive' },
  { id: 'vent_route', name: 'Vent Route', owner: 'player', role: 'scout', unlockLevel: 1, energy: 0, cooldown: 1, desc: 'Squeeze through a service vent around rubble.', icon: 'i_ab_vent', solves: ['rubble'], kind: 'utility' },
  { id: 'analyze', name: 'Analyze', owner: 'player', role: 'scientist', unlockLevel: 1, energy: 0, cooldown: 6, desc: 'Scan enemies (weak points), samples and fragments.', icon: 'i_ab_analyze', solves: [], kind: 'utility' },
  { id: 'synthesize', name: 'Synthesize', owner: 'player', role: 'scientist', unlockLevel: 1, energy: 0, cooldown: 20, desc: 'Turn 2 Samples into a Medkit.', icon: 'i_ab_synth', solves: [], kind: 'support' },
  { id: 'scanner_light', name: 'Scanner Light', owner: 'player', role: 'scientist', unlockLevel: 1, energy: 0, cooldown: 1, desc: 'Passive: your scanner lights dark zones.', icon: 'i_ab_light', solves: ['dark'], kind: 'passive' },
  { id: 'overcharge', name: 'Overcharge', owner: 'player', role: 'military', unlockLevel: 1, energy: 0, cooldown: 8, desc: 'A heavy Multi-Tool blast.', icon: 'i_ab_overcharge', solves: [], kind: 'attack' },
  { id: 'breach', name: 'Breach Charge', owner: 'player', role: 'military', unlockLevel: 1, energy: 0, cooldown: 12, desc: 'Explosive that opens doors and rubble and hurts enemies.', icon: 'i_ab_breach', solves: ['door', 'rubble'], kind: 'utility' },
];

/** Robot level → XP needed to reach it (index = level). Max level 10. */
export const ROBOT_XP_TABLE: readonly number[] = [0, 0, 60, 150, 280, 450, 670, 950, 1300, 1720, 2220];

// ───────────────────────────── Enemies ─────────────────────────────
export interface EnemyDef {
  id: string;
  name: string;
  sprite: string;
  hp: number;
  speed: number;           // units/s
  damage: number;          // per hit, health points
  behavior: 'melee' | 'ranged' | 'turret' | 'brute' | 'swarm' | 'wildlife' | 'boss';
  flying: boolean;
  rebootable: boolean;     // hushed machines can be rebooted (rescued) or salvaged
  salvage: Record<string, number>;
  xp: number;
  minDifficulty: number;
}

// ───────────────────────────── Ship combat ─────────────────────────────
export type WeaponKind = 'laser' | 'missile' | 'ion' | 'beam';
export interface WeaponDef {
  id: string;
  name: string;
  kind: WeaponKind;
  power: number;           // reactor bars needed while armed
  charge: number;          // seconds to charge
  shots: number;
  damage: number;          // hull damage per shot that lands
  ionDamage?: number;      // shield/system disruption
  pierce?: number;         // shield layers ignored (missiles: all)
  cost: number;            // scrap
  desc: string;
}
export interface ShipClassDef {
  id: string;
  name: string;
  sprite: string;
  hull: number;
  reactor: number;
  systems: Partial<Record<ShipSystemId, number>>;  // system levels
  weapons: string[];
  crew: number;
  reward: { scrap: [number, number]; fuel: [number, number]; items?: Record<string, number>; crewChance?: number };
  faction: 'hushed' | 'raider' | 'seeder' | 'warden';
}

// ───────────────────────────── Travel events ─────────────────────────────
export interface EventRequirement {
  role?: Role;
  item?: string;
  itemCount?: number;
  crew?: number;
  system?: { id: ShipSystemId; level: number };
  scrap?: number;
  fuel?: number;
}
export interface EventOutcome {
  text: string;
  scrap?: number;
  fuel?: number;
  hull?: number;
  health?: number;
  items?: Record<string, number>;
  crew?: number;
  /** Ship class id to fight. */
  combat?: string;
  flag?: string;
  /** Next event id (chains). */
  next?: string;
}
export interface EventChoice {
  text: string;
  /** Shown as a role/crew/item-gated option, e.g. "[Engineer]". Hidden or disabled when unmet. */
  require?: EventRequirement;
  outcome?: EventOutcome;
  /** Weighted random outcomes (seeded). */
  random?: { weight: number; outcome: EventOutcome }[];
}
export interface EventDef {
  id: string;
  title: string;
  text: string;
  choices: EventChoice[];
  weight: number;
  sectors: SectorId[];
  tags: string[];
}

// ───────────────────────────── Wave 3 shared ids and shapes ─────────────────────────────
// These let agents that work in parallel agree: planet generation places them, combat defines their
// behavior, art draws them (sprite id = 'enemy_' + id), ship combat defines classes (sprite 'ship_' + id).

/** Field enemies. Hushed machines are rebootable; raiders and wildlife are not. */
export const ENEMY_IDS = [
  'crawler',     // hushed maintenance crawler — melee lunge
  'drone',       // hushed survey drone — ranged, flying, kites
  'sentinel',    // hushed security turret — stationary sweep
  'brute',       // hushed heavy loader mech — slow, shockwave
  'swarmling',   // hushed micro-bots — small fast groups
  'seeder',      // ancient Seeder survey machine — late game, shielded
  'warden_node', // jammer node in Cantor's Deep — stationary, spawns swarmlings
  'raider',      // human scavenger with a rifle — not rebootable
  'grazer',      // wildlife, passive, flees
  'stalker',     // wildlife, territorial, charges when close
  'glider',      // wildlife, flying, swoops
] as const;
export type EnemyId = (typeof ENEMY_IDS)[number];

/** Ship classes for ship combat (sprite id = 'ship_' + id; the player's ship is 'ship_player'). */
export const SHIP_CLASS_IDS = [
  'hushed_drone', 'hushed_picket', 'raider_corvette', 'raider_gunship', 'seeder_sentinel', 'warden_ark',
] as const;
export type ShipClassId = (typeof SHIP_CLASS_IDS)[number];

/**
 * A gate placed on a planet map by planet generation and solved in play (combat/abilities provide the effects,
 * the planet scene glues them). All coordinates are world units; cells are map grid coordinates.
 */
export interface GateSite {
  id: string;
  type: GateType;
  /** Cells that block passage until solved. */
  cells: { col: number; row: number }[];
  /** Tile patch applied to `cells` when solved (WorldScene.patchTiles). mat is an engine FootMat. */
  patch: { kind?: 'floor' | 'wall' | 'water' | 'lava' | 'acid' | 'gap' | 'hazard'; walk?: boolean; top?: number; mat?: string };
  /** Where the solver stands / interacts (near side, in the region before the gate). */
  use: { x: number; z: number };
  /** Far-side landing point (tether anchor, zip-line end, post-gate spawn). */
  far: { x: number; z: number };
  /** Crossing direction: 'x' = east-west, 'z' = north-south. */
  axis: 'x' | 'z';
  /** Supporting props the solutions need (pylon to topple, vent, terminal, keycard spot...). */
  props: { kind: string; x: number; z: number }[];
  /** Index of the region this gate opens into. */
  leadsTo: number;
}

/**
 * Biome art naming scheme (art-biomes agent draws them; planet generation uses them):
 *   textures  't_' + biome + '_' + role   for role in BIOME_TEX_ROLES
 *   props     'prop_' + biome + '_' + role for role in BIOME_PROP_ROLES
 * Every Biome in BIOMES gets the full set (terran included; it may alias existing t_terran_* art).
 */
export const BIOME_TEX_ROLES = ['ground', 'ground_alt', 'path', 'cliff', 'cliff_top', 'liquid', 'hazard', 'deco'] as const;
export const BIOME_PROP_ROLES = ['big', 'small', 'plant', 'cluster', 'debris', 'light'] as const;

/** Shared mission props (sprites), drawn by the art-biomes agent, placed by planet generation. */
export const MISSION_PROPS = [
  'prop_build_site',   // Construct marker (glowing hex outline)
  'prop_rubble',       // rubble wall chunk (extrude-friendly)
  'prop_cache',        // supply cache with a glow
  'prop_beacon',       // landing-zone beacon
  'prop_terminal',     // hackable terminal
  'prop_door_sealed',  // sealed blast door (for door/power gates)
  'prop_lift',         // dead lift platform (power gate)
  'prop_storm_pylon',  // weather station (storm gates)
  'prop_hab_small',    // colony habitat module
  'prop_tent',         // colonist shelter
  'prop_solar',        // solar panel array
  'prop_keycard',      // keycard pickup
  'prop_tracks',       // footprint trail decal (Scout tracking)
  'prop_nest',         // hushed charging cradle (enemy nest)
  'prop_wreck',        // crashed drone wreck (salvage)
] as const;

// ───────────────────────────── Suit mods (GDD 5.7) ─────────────────────────────
// Ids stored in state.player.suit.mods. Combat reads them for hazard drain and damage reduction;
// the ship's Fabricator installs them. Costs are starting values (tune in the upgrades system).
export interface SuitModDef {
  id: 'thermal' | 'insulation' | 'rebreather' | 'radshield' | 'armor';
  name: string;
  /** Hazard this mod neutralizes (null = general protection). */
  hazard: Hazard | null;
  desc: string;
  cost: { scrap: number; items: Record<string, number> };
}
export const SUIT_MODS: readonly SuitModDef[] = [
  { id: 'thermal', name: 'Thermal Lining', hazard: 'heat', desc: 'Heat no longer drains your health.', cost: { scrap: 30, items: { coolant: 2 } } },
  { id: 'insulation', name: 'Insulation', hazard: 'cold', desc: 'Cold no longer drains your health.', cost: { scrap: 30, items: { alloy: 2 } } },
  { id: 'rebreather', name: 'Rebreather', hazard: 'toxic', desc: 'Toxic air no longer drains your health.', cost: { scrap: 35, items: { biogel: 2, lens: 1 } } },
  { id: 'radshield', name: 'Rad Shield', hazard: 'radiation', desc: 'Radiation no longer drains your health.', cost: { scrap: 40, items: { alloy: 2, capacitor: 1 } } },
  { id: 'armor', name: 'Armor Weave', hazard: null, desc: 'Take 20% less damage.', cost: { scrap: 60, items: { alloy: 3, servo: 1 } } },
];

/** Negative numbers in an EventOutcome (scrap, fuel, hull, health, items, crew) are costs. */
export type EventCostNote = never;
