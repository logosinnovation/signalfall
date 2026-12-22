// Loot rolls and writing a finished battle back into the GameState. Only the shipcombat scene calls
// applyBattle(); listeners of 'shipcombat:end' must NOT add the loot again (it is already in the state).

import type { GameState, CrewMember, ShipSystemId } from '../../contracts/state';
import { SHIP_SYSTEMS } from '../../contracts/state';
import { ITEMS } from '../../contracts/gameplay';
import { STATION_CAP } from '../upgrades/crew';
import { normalizeSquad } from '../upgrades/squad';
import { RESCUE_NAMES, RESCUE_SPRITES, shipClass } from './data';
import { SimRng, hashStr } from './rng';
import { type Battle, type BattleResult, type ShipSim, TUNE } from './sim';

export interface Loot {
  scrap: number;
  fuel: number;
  items: Record<string, number>;
  /** A rescued hushed robot that joins the ship's crew, or null. */
  crew: CrewMember | null;
}

export const NO_LOOT: Loot = { scrap: 0, fuel: 0, items: {}, crew: null };

const BONUS_POOL = ['servo', 'capacitor', 'alloy', 'coolant', 'biogel', 'lens', 'antenna', 'logic'];

function itemExists(id: string): boolean {
  return ITEMS.some((i) => i.id === id);
}

/**
 * Roll the loot for beating `enemy` (deterministic per seed). `escaped` = the enemy got away (half scrap, nothing else).
 * `takenNames` avoids duplicate names for rescued crew.
 */
export function rollLoot(enemy: string, seed: number, escaped = false, takenNames: readonly string[] = []): Loot {
  const def = shipClass(enemy);
  const rng = new SimRng((seed ^ hashStr(enemy) ^ 0x10075) >>> 0);
  const rw = def.reward;
  const scrap = rng.int(rw.scrap[0], rw.scrap[1]);
  const fuel = rng.int(rw.fuel[0], rw.fuel[1]);
  if (escaped) return { scrap: Math.floor(scrap / 2), fuel: 0, items: {}, crew: null };
  const items: Record<string, number> = {};
  for (const [id, n] of Object.entries(rw.items ?? {})) {
    if (!itemExists(id)) {
      console.warn(`[shipcombat] reward item "${id}" is not in ITEMS (skipped)`);
      continue;
    }
    items[id] = (items[id] ?? 0) + n;
  }
  if (rng.chance(0.4)) {
    const id = rng.pick(BONUS_POOL);
    if (itemExists(id)) items[id] = (items[id] ?? 0) + 1;
  }
  let crew: CrewMember | null = null;
  if ((rw.crewChance ?? 0) > 0 && rng.chance(rw.crewChance ?? 0)) {
    const free = RESCUE_NAMES.filter((n) => !takenNames.includes(n));
    const name = free.length ? rng.pick(free) : `${rng.pick(RESCUE_NAMES)}-${rng.int(2, 9)}`;
    crew = {
      id: `crew_${(seed >>> 0).toString(36)}_${name.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
      name, sprite: rng.pick(RESCUE_SPRITES), station: null, skill: 1, hp: 100,
    };
  }
  return { scrap, fuel, items, crew };
}

/**
 * Write the crew's duty stations back after a fight. A room in a fight is not a duty station: squad robots and
 * off-duty robots stand in one too (sim.ts playerCrew), and stay in the squad / off duty. A robot on duty that was
 * ordered to another room keeps that room as its station, unless that would put more than STATION_CAP there.
 */
function keepStations(state: GameState, ps: ShipSim): void {
  const crew = state.ship.crew;
  const squad = normalizeSquad(state);
  const full = (c: CrewMember) => crew.filter((o) => o !== c && o.station === c.station).length >= STATION_CAP;
  // older saves can hold squad robots on duty and crowded stations (fights used to write both)
  for (const c of [...crew].reverse()) if (c.station && (squad.includes(c.id) || full(c))) c.station = null;
  const moved = new Map<CrewMember, ShipSystemId>();
  for (const c of crew) {
    const room = ps.crew.find((x) => x.id === c.id)?.home;
    if (!c.station || !room || room === c.station) continue;
    moved.set(c, c.station);
    c.station = room;
  }
  // too many in one place: robots that moved there go back, until every station holds
  for (let c = [...moved.keys()].find(full); c; c = [...moved.keys()].find(full)) {
    c.station = moved.get(c)!;
    moved.delete(c);
  }
}

/** Time passing aboard mends wounded crew, at the passive rate they recover at during a fight (TUNE.regen per second). */
export function healCrew(state: GameState, minutes: number): void {
  for (const c of state.ship.crew) c.hp = Math.min(100, Math.round((c.hp ?? 100) + TUNE.regen * 60 * Math.max(0, minutes)));
}

/**
 * Write the battle outcome into the state and return the loot that was granted.
 * - win / flee: hull, power split, crew stations (keepStations) and crew hp persist; system damage is patched after
 *   the fight. Wounds mend with the time that passes aboard (healCrew).
 * - win: loot is added (scrap, fuel, items, rescued crew).
 * - lose: the state is left untouched (the game reloads the last autosave).
 */
export function applyBattle(state: GameState, b: Battle, enemy: string, seed: number): Loot {
  const result: BattleResult | null = b.result;
  if (result !== 'win' && result !== 'flee') return NO_LOOT;
  const ps = b.player;
  state.ship.hull = Math.max(1, Math.min(state.ship.hullMax, Math.round(ps.hull)));
  for (const k of SHIP_SYSTEMS) {
    const sys = state.ship.systems[k];
    if (!sys) continue;
    const want = ps.rooms[k].wantPower ?? ps.rooms[k].power;
    sys.power = Math.max(0, Math.min(sys.level, want));
    sys.damage = 0;
  }
  keepStations(state, ps);
  for (const c of state.ship.crew) {
    const sc = ps.crew.find((x) => x.id === c.id);
    if (sc) c.hp = Math.max(1, Math.round(sc.hp));
  }
  if (result !== 'win') return NO_LOOT;
  const loot = rollLoot(enemy, seed, b.escaped, state.ship.crew.map((c) => c.name));
  state.ship.scrap += loot.scrap;
  state.ship.fuel += loot.fuel;
  for (const [id, n] of Object.entries(loot.items)) {
    if (id === 'fuel_cell') state.ship.fuel += n;
    else state.inventory[id] = (state.inventory[id] ?? 0) + n;
  }
  if (loot.crew) {
    state.ship.crew.push(loot.crew);
    state.stats.robotsRebooted += 1;
  }
  return loot;
}
