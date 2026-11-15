// Ship combat content: weapons (with shop costs) and enemy ship classes. Numbers are tuned by
// tools/shipcombat/balance.ts (npx tsx) — rerun it after any change here.

import type { ShipClassDef, ShipClassId, WeaponDef } from '../../contracts/gameplay';
import { SHIP_CLASS_IDS } from '../../contracts/gameplay';
import type { ShipSystemId } from '../../contracts/state';

// ───────────────────────────── Weapons ─────────────────────────────

export const WEAPONS: readonly WeaponDef[] = [
  { id: 'pulse_laser', name: 'Pulse Laser', kind: 'laser', power: 1, charge: 8, shots: 2, damage: 1, cost: 30,
    desc: 'Two quick bolts. The first knocks a shield layer down, the second gets through.' },
  { id: 'burst_laser', name: 'Burst Laser', kind: 'laser', power: 2, charge: 11, shots: 3, damage: 1, cost: 65,
    desc: 'Three bolts in a ripple. Strips shields and still lands a hit.' },
  { id: 'heavy_laser', name: 'Heavy Laser', kind: 'laser', power: 1, charge: 9, shots: 1, damage: 2, cost: 55,
    desc: 'One fat bolt. Two damage if the shields are already down.' },
  { id: 'ion_blast', name: 'Ion Blast', kind: 'ion', power: 1, charge: 8, ionDamage: 1, shots: 1, damage: 0, cost: 40,
    desc: 'No hull damage. Pops a shield layer and scrambles the system it hits for a few seconds.' },
  { id: 'missile_pod', name: 'Missile Pod', kind: 'missile', power: 1, charge: 11, shots: 1, damage: 2, pierce: 99, cost: 60,
    desc: 'Slow, heavy, and flies straight through shields. Dodgeable.' },
  { id: 'beam_cutter', name: 'Beam Cutter', kind: 'beam', power: 2, charge: 13, shots: 1, damage: 2, cost: 70,
    desc: 'A cutting beam that never misses and sweeps two rooms. Each shield layer blunts it by one.' },
  { id: 'flak_burst', name: 'Flak Burst', kind: 'laser', power: 2, charge: 15, shots: 5, damage: 1, cost: 70,
    desc: 'Five scattered slugs. Hard to aim, harder to stop.' },
  { id: 'seeder_lance', name: 'Seeder Lance', kind: 'beam', power: 3, charge: 16, shots: 1, damage: 3, ionDamage: 1, cost: 140,
    desc: 'Old Seeder tech. A humming beam that cuts and scrambles at once.' },
];

/** Presentation and behavior extras the contract's WeaponDef has no fields for. */
export interface WeaponExtra {
  /** Projectile color (hex). */
  color: string;
  /** Flight time of one shot, seconds. */
  flight: number;
  /** Shots land on random rooms around the target (flak). */
  scatter?: boolean;
  /** Rooms a beam sweeps (target + next ones in ROOM_ORDER). */
  sweep?: number;
  /** Audio pitch for the shared ship_* sfx. */
  pitch: number;
}

export const WEAPON_EXTRA: Readonly<Record<string, WeaponExtra>> = {
  pulse_laser: { color: '#ff8a3d', flight: 1.0, pitch: 1 },
  burst_laser: { color: '#ffb85c', flight: 0.95, pitch: 1.15 },
  heavy_laser: { color: '#ff5a5f', flight: 1.15, pitch: 0.8 },
  ion_blast: { color: '#6fe6ff', flight: 1.2, pitch: 1 },
  missile_pod: { color: '#ffe2a8', flight: 1.8, pitch: 1 },
  beam_cutter: { color: '#ff4fd8', flight: 0.35, sweep: 2, pitch: 0.7 },
  flak_burst: { color: '#d6dde9', flight: 1.1, scatter: true, pitch: 1.35 },
  seeder_lance: { color: '#c8f8ff', flight: 0.45, sweep: 2, pitch: 0.55 },
};

const FALLBACK_EXTRA: WeaponExtra = { color: '#ff8a3d', flight: 1, pitch: 1 };

/** Rooms in schematic order (also the beam sweep order). */
export const ROOM_ORDER: readonly ShipSystemId[] = ['engines', 'shields', 'bay', 'weapons', 'sensors'];

export const SYSTEM_LABEL: Readonly<Record<ShipSystemId, string>> = {
  shields: 'Shields', engines: 'Engines', weapons: 'Weapons', sensors: 'Sensors', bay: 'Bay',
};

// ───────────────────────────── Ship classes ─────────────────────────────

export const SHIP_CLASSES: readonly ShipClassDef[] = [
  {
    id: 'hushed_drone', name: 'Hushed Survey Drone', sprite: 'ship_hushed_drone', faction: 'hushed',
    hull: 15, reactor: 5,
    systems: { shields: 2, engines: 1, weapons: 2 },
    weapons: ['pulse_laser'], crew: 0,
    reward: { scrap: [12, 20], fuel: [0, 1], items: { capacitor: 1 }, crewChance: 0.35 },
  },
  {
    id: 'hushed_picket', name: 'Hushed Picket', sprite: 'ship_hushed_picket', faction: 'hushed',
    hull: 16, reactor: 7,
    systems: { shields: 2, engines: 2, weapons: 3, sensors: 1 },
    weapons: ['ion_blast', 'pulse_laser'], crew: 0,
    reward: { scrap: [16, 26], fuel: [1, 2], items: { antenna: 1 }, crewChance: 0.35 },
  },
  {
    id: 'raider_corvette', name: 'Raider Corvette', sprite: 'ship_raider_corvette', faction: 'raider',
    hull: 12, reactor: 7,
    systems: { shields: 2, engines: 2, weapons: 2, sensors: 1, bay: 1 },
    weapons: ['heavy_laser', 'missile_pod'], crew: 3,
    reward: { scrap: [22, 34], fuel: [1, 3], items: { coolant: 1 }, crewChance: 0.15 },
  },
  {
    id: 'raider_gunship', name: 'Raider Gunship', sprite: 'ship_raider_gunship', faction: 'raider',
    hull: 20, reactor: 10,
    systems: { shields: 4, engines: 2, weapons: 3, sensors: 1, bay: 1 },
    weapons: ['burst_laser', 'missile_pod'], crew: 4,
    reward: { scrap: [35, 50], fuel: [2, 3], items: { servo: 1, alloy: 1 }, crewChance: 0.15 },
  },
  {
    id: 'seeder_sentinel', name: 'Seeder Sentinel', sprite: 'ship_seeder_sentinel', faction: 'seeder',
    hull: 18, reactor: 12,
    systems: { shields: 4, engines: 2, weapons: 5, sensors: 2 },
    weapons: ['seeder_lance', 'ion_blast', 'pulse_laser'], crew: 0,
    reward: { scrap: [40, 60], fuel: [1, 2], items: { logic: 1, lens: 1 }, crewChance: 0.4 },
  },
  {
    id: 'warden_ark', name: 'The Warden Ark', sprite: 'ship_warden_ark', faction: 'warden',
    hull: 45, reactor: 19,
    systems: { shields: 8, engines: 3, weapons: 7, sensors: 2, bay: 2 },
    weapons: ['seeder_lance', 'burst_laser', 'missile_pod', 'ion_blast'], crew: 0,
    reward: { scrap: [80, 100], fuel: [3, 3], items: { quantum: 1 }, crewChance: 0 },
  },
];

/** Battle-only traits per faction (AI personality lives in ai.ts). */
export interface FactionTraits {
  /** Weapon charge multiplier. */
  chargeMul: number;
  /** Automated hulls repair themselves (systems per second) when they have no crew. */
  selfRepair: number;
  /** Tries to escape below this hull fraction (0 = never). */
  fleeBelow: number;
  /** Jams the player's jump drive (no fleeing). */
  jamsFlee: boolean;
  label: string;
  color: string;
}

export const FACTION: Readonly<Record<ShipClassDef['faction'], FactionTraits>> = {
  hushed: { chargeMul: 0.9, selfRepair: 0.12, fleeBelow: 0, jamsFlee: false, label: 'Hushed', color: '#ff4fd8' },
  raider: { chargeMul: 1, selfRepair: 0, fleeBelow: 0.25, jamsFlee: false, label: 'Raiders', color: '#ff5a5f' },
  seeder: { chargeMul: 1, selfRepair: 0.09, fleeBelow: 0, jamsFlee: false, label: 'Seeder', color: '#6fe6ff' },
  warden: { chargeMul: 1, selfRepair: 0.1, fleeBelow: 0, jamsFlee: true, label: 'The Warden', color: '#c8f8ff' },
};

/** Rescued hushed robots: original names and existing robot sprites. */
export const RESCUE_NAMES: readonly string[] = [
  'Tinker', 'Moth', 'Quill', 'Sprocket', 'Lumen', 'Pico', 'Burr', 'Fennel', 'Wick', 'Ember', 'Dot', 'Hollis',
];
export const RESCUE_SPRITES: readonly string[] = [
  'npc_bot_cleaner', 'npc_bot_cargo', 'npc_bot_courier', 'npc_bot_spider', 'npc_bot_medic', 'npc_drone_security',
];

// ───────────────────────────── Lookups (never throw) ─────────────────────────────

const warned = new Set<string>();
function warnOnce(key: string, msg: string): void {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(msg);
}

const FALLBACK_WEAPON: WeaponDef = WEAPONS[0];

export function weaponDef(id: string): WeaponDef {
  const w = WEAPONS.find((x) => x.id === id);
  if (!w) {
    warnOnce(`weapon:${id}`, `[shipcombat] unknown weapon "${id}" (using pulse_laser)`);
    return { ...FALLBACK_WEAPON, id, name: id };
  }
  return w;
}

export function weaponExtra(id: string): WeaponExtra {
  return WEAPON_EXTRA[id] ?? FALLBACK_EXTRA;
}

export function shipClass(id: string): ShipClassDef {
  const c = SHIP_CLASSES.find((x) => x.id === id);
  if (!c) {
    warnOnce(`class:${id}`, `[shipcombat] unknown ship class "${id}" (using hushed_drone)`);
    return { ...SHIP_CLASSES[0], id, name: id };
  }
  return c;
}

export function isShipClassId(id: string): id is ShipClassId {
  return (SHIP_CLASS_IDS as readonly string[]).includes(id);
}

// ───────────────────────────── Boarding ─────────────────────────────

/** Who comes through a breach (matches systems/battle BoardingSource). */
export type BoarderSource = 'raider' | 'seeder' | 'alien';

/**
 * Boarding-capable ship classes (ShipClassDef has no field for it, so it lives here). These hulls carry breaching
 * pods: when your shields stay down they can put boarders aboard (see breach.ts). Hushed drones/pickets and the
 * Warden Ark never board.
 */
export const BOARDING: Readonly<Partial<Record<ShipClassId, BoarderSource>>> = {
  raider_corvette: 'raider',
  raider_gunship: 'raider',
  seeder_sentinel: 'seeder',
};

/** The boarder source for a ship class, or null when it cannot board. */
export function boardingSource(id: string): BoarderSource | null {
  return isShipClassId(id) ? BOARDING[id] ?? null : null;
}
