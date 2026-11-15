// Crew stations: rescued robots (state.ship.crew) staff ship systems. Ship combat starts each crew member in
// their `station` room (sim.ts playerCrew) where they man it (faster weapons / shields, more evasion) and repair.

import { SHIP_SYSTEMS, type CrewMember, type GameState, type ShipSystemId } from '../../contracts/state';
import { fail, OK, type Result } from './common';

/** Rescued crew per station (the fixed party also stands somewhere: you Weapons, robot Shields, Juno Engines, their robot Sensors). */
export const STATION_CAP = 2;

/** Order the roster cycles through (null = off duty: helps wherever the fight needs). */
export const STATION_CYCLE: readonly (ShipSystemId | null)[] = [null, 'shields', 'engines', 'weapons', 'sensors', 'bay'];

export const STATION_BONUS: Readonly<Record<ShipSystemId, string>> = {
  shields: 'Manned: shield layers recharge faster.',
  engines: 'Manned: +5% evasion.',
  weapons: 'Manned: weapons charge faster.',
  sensors: 'Manned: sharper aim, the enemy evades 3% less.',
  bay: 'Manned: wounded crew heal 30% faster, and repair drones start at 1 bar.',
};

export function stationCount(state: GameState, st: ShipSystemId, except?: string): number {
  return state.ship.crew.filter((c) => c.station === st && c.id !== except).length;
}

export function assignStation(state: GameState, crewId: string, station: ShipSystemId | null): Result {
  const c = state.ship.crew.find((m) => m.id === crewId);
  if (!c) return fail('Unknown crew member.');
  if (station && !SHIP_SYSTEMS.includes(station)) return fail('Unknown station.');
  if (station && stationCount(state, station, crewId) >= STATION_CAP) return fail(`That station already has ${STATION_CAP} crew.`);
  c.station = station;
  // a robot on duty leaves the squad (squad robots leave their stations: squad.ts)
  if (station && state.squad?.includes(crewId)) state.squad = state.squad.filter((id) => id !== crewId);
  return OK;
}

/** Next station with room in the cycle after the current one. */
export function nextStation(state: GameState, c: CrewMember): ShipSystemId | null {
  const i = STATION_CYCLE.indexOf(c.station);
  for (let k = 1; k <= STATION_CYCLE.length; k++) {
    const st = STATION_CYCLE[(i + k) % STATION_CYCLE.length]!;
    if (st === null || stationCount(state, st, c.id) < STATION_CAP) return st;
  }
  return null;
}

export function cycleStation(state: GameState, crewId: string): Result {
  const c = state.ship.crew.find((m) => m.id === crewId);
  if (!c) return fail('Unknown crew member.');
  return assignStation(state, crewId, nextStation(state, c));
}

/** Skill 1..3 as a word. */
export function skillWord(skill: number): string {
  return skill >= 3 ? 'Expert' : skill >= 2 ? 'Able' : 'Rookie';
}
