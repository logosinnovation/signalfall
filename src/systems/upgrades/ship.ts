// Fabricator: ship system levels, reactor, hull repair and plating, weapons (buy/install/sell, max 4).
// Numbers match src/systems/shipcombat (2 shield bars = 1 layer, 6% evasion per engine bar, ...).

import type { WeaponDef } from '../../contracts/gameplay';
import { SHIP_SYSTEMS, type GameState, type ShipSystemId } from '../../contracts/state';
import { WEAPONS } from '../shipcombat/data';
import { canAfford, fail, missing, OK, pay, type Cost, type Result } from './common';

// ───────────────────────────── systems ─────────────────────────────

export const SYSTEM_MAX: Readonly<Record<ShipSystemId, number>> = { shields: 8, engines: 8, weapons: 8, sensors: 4, bay: 4 };
export const REACTOR_MAX = 20;

export const SYSTEM_NAME: Readonly<Record<ShipSystemId, string>> = {
  shields: 'Shields', engines: 'Engines', weapons: 'Weapons', sensors: 'Sensors', bay: 'Bay',
};

/** What each system is for (one line). */
export const SYSTEM_DESC: Readonly<Record<ShipSystemId, string>> = {
  shields: 'Every 2 powered bars raise one shield layer. Each layer stops one laser or ion shot.',
  engines: 'Each powered bar adds 6% evasion and charges the jump drive faster.',
  weapons: 'Bars feed your weapons in slot order. Each weapon needs its own power to charge.',
  sensors: 'Powered sensors see inside enemy ships and cut their evasion. Range also charts dark worlds.',
  bay: 'Heals crew inside it. At 2 or more bars, repair drones mend damaged systems.',
};

/** Main component per system (what a component does depends on the component: see ITEMS). */
export const SYSTEM_COMPONENTS: Readonly<Record<ShipSystemId, [string, string]>> = {
  shields: ['capacitor', 'alloy'],
  engines: ['servo', 'coolant'],
  weapons: ['coolant', 'capacitor'],
  sensors: ['lens', 'antenna'],
  bay: ['biogel', 'logic'],
};

/** Cost of raising a system from `level` to `level + 1`. */
export function systemCost(id: ShipSystemId, level: number): Cost {
  const [a, b] = SYSTEM_COMPONENTS[id];
  const items: Record<string, number> = { [a]: Math.max(1, Math.ceil(level / 2)) };
  if (level >= 3) items[b] = (items[b] ?? 0) + 1 + (level >= 5 ? 1 : 0);
  if (level >= 6 || (id !== 'shields' && id !== 'engines' && id !== 'weapons' && level >= 3)) items.quantum = (items.quantum ?? 0) + 1;
  return { scrap: 20 + 15 * level, items };
}

/** Player-facing summary of a system at a level: "1 layer", "12% evasion", ... */
export function systemEffect(id: ShipSystemId, level: number): string {
  switch (id) {
    case 'shields': return `${Math.floor(level / 2)} layer${Math.floor(level / 2) === 1 ? '' : 's'} at full power`;
    case 'engines': return `${Math.min(50, level * 6)}% evasion at full power`;
    case 'weapons': return `${level} weapon bar${level === 1 ? '' : 's'}`;
    case 'sensors': return level >= 2 ? `enemy interiors + ${level * 3}% enemy evasion cut` : `${level * 3}% enemy evasion cut`;
    case 'bay': return `${level * 6} crew hp/s${level >= 2 ? ', repair drones' : ''}`;
  }
}

export function systemStatus(state: GameState, id: ShipSystemId): 'max' | 'available' | 'unaffordable' {
  const lv = state.ship.systems[id]?.level ?? 0;
  if (lv >= SYSTEM_MAX[id]) return 'max';
  return canAfford(state, systemCost(id, lv)) ? 'available' : 'unaffordable';
}

function reactorUsed(state: GameState): number {
  return SHIP_SYSTEMS.reduce((n, k) => n + (state.ship.systems[k]?.power ?? 0), 0);
}

/** Raise a system level. A free reactor bar goes straight into it, so the upgrade works without a power screen. */
export function upgradeSystem(state: GameState, id: ShipSystemId): Result {
  const sys = state.ship.systems[id];
  if (!sys) return fail('Unknown system.');
  if (sys.level >= SYSTEM_MAX[id]) return fail(`${SYSTEM_NAME[id]} is at maximum level.`);
  const cost = systemCost(id, sys.level);
  if (!canAfford(state, cost)) return fail(`Need ${missing(state, cost)[0]}.`);
  pay(state, cost);
  sys.level++;
  sys.damage = 0;
  if (reactorUsed(state) < state.ship.reactor && sys.power < sys.level) sys.power++;
  return OK;
}

export function reactorCost(reactor: number): Cost {
  const items: Record<string, number> = { capacitor: 1 + Math.floor(Math.max(0, reactor - 8) / 4) };
  if (reactor >= 12 && reactor % 3 === 0) items.quantum = 1;
  return { scrap: 25 + 5 * Math.max(0, reactor - 8), items };
}

export function upgradeReactor(state: GameState): Result {
  if (state.ship.reactor >= REACTOR_MAX) return fail('The reactor is at maximum output.');
  const cost = reactorCost(state.ship.reactor);
  if (!canAfford(state, cost)) return fail(`Need ${missing(state, cost)[0]}.`);
  pay(state, cost);
  state.ship.reactor++;
  return OK;
}

// ───────────────────────────── hull ─────────────────────────────

/** Scrap per hull point for a scrap patch. */
export const HULL_SCRAP_PER_POINT = 2;
/** Hull points restored by one Alloy Plate. */
export const HULL_PER_ALLOY = 5;

export function repairHullScrap(state: GameState, points = 5): Result {
  const s = state.ship;
  const need = Math.min(points, s.hullMax - s.hull);
  if (need <= 0) return fail('The hull is intact.');
  const can = Math.min(need, Math.floor(s.scrap / HULL_SCRAP_PER_POINT));
  if (can <= 0) return fail(`Need ${HULL_SCRAP_PER_POINT} scrap per hull point.`);
  s.scrap -= can * HULL_SCRAP_PER_POINT;
  s.hull += can;
  return OK;
}

export function repairHullAlloy(state: GameState): Result {
  const s = state.ship;
  if (s.hull >= s.hullMax) return fail('The hull is intact.');
  if ((state.inventory.alloy ?? 0) < 1) return fail('Need 1 Alloy Plate.');
  pay(state, { scrap: 0, items: { alloy: 1 } });
  s.hull = Math.min(s.hullMax, s.hull + HULL_PER_ALLOY);
  return OK;
}

export interface PlatingDef {
  id: string;
  name: string;
  hull: number;
  cost: Cost;
}
/** Hull plating tiers (ids stored in state.ship.mods). */
export const PLATING: readonly PlatingDef[] = [
  { id: 'plating_1', name: 'Hull Plating I', hull: 5, cost: { scrap: 30, items: { alloy: 3 } } },
  { id: 'plating_2', name: 'Hull Plating II', hull: 5, cost: { scrap: 50, items: { alloy: 4, servo: 1 } } },
  { id: 'plating_3', name: 'Hull Plating III', hull: 8, cost: { scrap: 80, items: { alloy: 5, quantum: 1 } } },
];

export function nextPlating(state: GameState): PlatingDef | null {
  return PLATING.find((p) => !state.ship.mods.includes(p.id)) ?? null;
}

export function buyPlating(state: GameState): Result {
  const p = nextPlating(state);
  if (!p) return fail('All plating installed.');
  if (!canAfford(state, p.cost)) return fail(`Need ${missing(state, p.cost)[0]}.`);
  pay(state, p.cost);
  state.ship.mods.push(p.id);
  state.ship.hullMax += p.hull;
  state.ship.hull += p.hull;
  return OK;
}

// ───────────────────────────── weapons ─────────────────────────────

export const MAX_WEAPONS = 4;
/** Fraction of the scrap cost refunded on selling. */
export const SELL_RATE = 0.5;

/** Components a weapon is fabricated from (scrap is WeaponDef.cost). */
export const WEAPON_COMPONENTS: Readonly<Record<string, Record<string, number>>> = {
  pulse_laser: { capacitor: 1 },
  burst_laser: { capacitor: 2 },
  heavy_laser: { capacitor: 1, coolant: 1 },
  ion_blast: { antenna: 1, capacitor: 1 },
  missile_pod: { alloy: 1, servo: 1 },
  beam_cutter: { lens: 1, coolant: 1 },
  flak_burst: { alloy: 2 },
  seeder_lance: { quantum: 1, lens: 1 },
};

/** Story stage a weapon blueprint unlocks at: 0 from the start, 1 Free Navigation, 2 a Lighthouse restored, 3 triangulated. */
export const WEAPON_STAGE: Readonly<Record<string, number>> = {
  pulse_laser: 0, heavy_laser: 0, ion_blast: 0, burst_laser: 1, missile_pod: 1, beam_cutter: 2, flak_burst: 2, seeder_lance: 3,
};

export function blueprintStage(state: GameState): number {
  if (state.story.phase >= 3) return 3;
  if ((state.story.lighthousesRestored?.length ?? 0) >= 1) return 2;
  return state.story.phase >= 2 ? 1 : 0;
}

export function weaponCost(w: WeaponDef): Cost {
  return { scrap: w.cost, items: { ...(WEAPON_COMPONENTS[w.id] ?? {}) } };
}

export function weaponBlueprints(state: GameState): { def: WeaponDef; unlocked: boolean; stage: number }[] {
  const st = blueprintStage(state);
  return WEAPONS.map((def) => ({ def, stage: WEAPON_STAGE[def.id] ?? 0, unlocked: (WEAPON_STAGE[def.id] ?? 0) <= st }));
}

export function weaponPowerUsed(ids: readonly string[]): number {
  return ids.reduce((n, id) => n + (WEAPONS.find((w) => w.id === id)?.power ?? 1), 0);
}

export function buyWeapon(state: GameState, id: string): Result {
  const w = WEAPONS.find((x) => x.id === id);
  if (!w) return fail('Unknown weapon.');
  const bp = weaponBlueprints(state).find((b) => b.def.id === id);
  if (!bp?.unlocked) return fail('Blueprint not recovered yet.');
  if (state.ship.weapons.length >= MAX_WEAPONS) return fail(`All ${MAX_WEAPONS} hardpoints are full. Sell one first.`);
  const cost = weaponCost(w);
  if (!canAfford(state, cost)) return fail(`Need ${missing(state, cost)[0]}.`);
  pay(state, cost);
  state.ship.weapons.push(id);
  return OK;
}

export function sellValue(id: string): number {
  return Math.floor((WEAPONS.find((w) => w.id === id)?.cost ?? 0) * SELL_RATE);
}

/** Sell the weapon in hardpoint `slot`. The last weapon cannot be sold (the ship must be able to fight). */
export function sellWeapon(state: GameState, slot: number): Result {
  const ws = state.ship.weapons;
  if (slot < 0 || slot >= ws.length) return fail('Empty hardpoint.');
  if (ws.length <= 1) return fail('Keep at least one weapon installed.');
  const [id] = ws.splice(slot, 1);
  state.ship.scrap += sellValue(id!);
  return OK;
}

/** Move a weapon one hardpoint up (weapons get power in slot order). */
export function promoteWeapon(state: GameState, slot: number): Result {
  const ws = state.ship.weapons;
  if (slot <= 0 || slot >= ws.length) return fail('Already first.');
  [ws[slot - 1], ws[slot]] = [ws[slot]!, ws[slot - 1]!];
  return OK;
}
