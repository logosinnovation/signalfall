// Loot rolls and writing a finished battle back into the GameState. Only the shipcombat scene calls
// applyBattle(); listeners of 'shipcombat:end' must NOT add the loot again (it is already in the state).

import type { GameState, CrewMember, ShipSystemId } from '../../contracts/state';
import { SHIP_SYSTEMS } from '../../contracts/state';
import { ITEMS } from '../../contracts/gameplay';
import { RESCUE_NAMES, RESCUE_SPRITES, shipClass } from './data';
import { SimRng, hashStr } from './rng';
import type { Battle, BattleResult } from './sim';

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
 * Write the battle outcome into the state and return the loot that was granted.
 * - win / flee: hull, power split, crew stations and crew hp persist; system damage is patched after the fight.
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
  for (const c of state.ship.crew) {
    const sc = ps.crew.find((x) => x.id === c.id);
    if (!sc) continue;
    c.station = sc.home as ShipSystemId;
    c.hp = Math.max(1, Math.round(sc.hp));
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
