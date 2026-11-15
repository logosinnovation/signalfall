// Squad: the named robot (lead, always first) + up to 2 rescued crew robots (state.squad holds their crew ids).
// Robots in the squad leave their duty station (assignStation does the reverse). Renaming any robot. Pure.

import type { GameState, ShipSystemId } from '../../contracts/state';
import { STATION_BONUS } from './crew';
import { fail, OK, type Result } from './common';

/** Crew slots beside the lead. */
export const SQUAD_CREW_MAX = 2;
export const NAME_MAX = 12;

/** Drops unknown ids and duplicates and caps at 2 (applyEngagement and old saves can leave odd lists). */
export function normalizeSquad(state: GameState): string[] {
  const out: string[] = [];
  for (const id of state.squad ?? []) {
    if (out.length >= SQUAD_CREW_MAX) break;
    if (!out.includes(id) && state.ship.crew.some((c) => c.id === id)) out.push(id);
  }
  state.squad = out;
  return out;
}

export function inSquad(state: GameState, crewId: string): boolean {
  return (state.squad ?? []).includes(crewId);
}

/** What the ship loses while this crew robot fights in the squad (null = it was off duty). */
export function dutyCost(state: GameState, crewId: string): { station: ShipSystemId; text: string } | null {
  const c = state.ship.crew.find((x) => x.id === crewId);
  if (!c?.station) return null;
  return { station: c.station, text: STATION_BONUS[c.station].replace(/^Manned:\s*/, 'Loses: ') };
}

/**
 * Put a crew robot in squad slot 0 or 1 (replacing whoever was there). Already in the squad: it moves to that slot
 * (the two swap). Clears its duty station.
 */
export function setSquadSlot(state: GameState, slot: number, crewId: string): Result {
  normalizeSquad(state);
  const c = state.ship.crew.find((x) => x.id === crewId);
  if (!c) return fail('Unknown robot.');
  if (slot < 0 || slot >= SQUAD_CREW_MAX) return fail('No such squad slot.');
  const sq = state.squad;
  const at = sq.indexOf(crewId);
  if (at >= 0) {
    if (at !== slot && sq[slot] !== undefined) [sq[at], sq[slot]] = [sq[slot]!, sq[at]!];
    return OK;
  }
  if (slot < sq.length) sq[slot] = crewId;
  else sq.push(crewId);
  c.station = null;
  return OK;
}

/** Add to the first free slot. */
export function addToSquad(state: GameState, crewId: string): Result {
  normalizeSquad(state);
  if (inSquad(state, crewId)) return fail('Already in the squad.');
  if (state.squad.length >= SQUAD_CREW_MAX) return fail('The squad is full. Clear a slot first.');
  return setSquadSlot(state, state.squad.length, crewId);
}

/** Clear a squad slot (0 or 1). The robot goes back aboard, off duty. */
export function clearSquadSlot(state: GameState, slot: number): Result {
  normalizeSquad(state);
  if (slot < 0 || slot >= state.squad.length) return fail('That slot is empty.');
  state.squad.splice(slot, 1);
  return OK;
}

export function removeFromSquad(state: GameState, crewId: string): Result {
  normalizeSquad(state);
  const i = state.squad.indexOf(crewId);
  return i < 0 ? fail('Not in the squad.') : clearSquadSlot(state, i);
}

/** Swap the two crew slots (the lead always goes first). */
export function swapSquad(state: GameState): Result {
  normalizeSquad(state);
  if (state.squad.length < 2) return fail('Need two robots in the squad to reorder.');
  state.squad.reverse();
  return OK;
}

/** Rename the lead ('lead') or a crew robot. Letters, digits, space, - ' . ; 1..12 chars. */
export function renameRobot(state: GameState, uid: string, name: string): Result {
  const n = name.replace(/[^A-Za-z0-9 '.-]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
  if (!n) return fail('A name needs at least one letter.');
  if (uid === 'lead') {
    state.robot.name = n;
    return OK;
  }
  const c = state.ship.crew.find((x) => x.id === uid);
  if (!c) return fail('Unknown robot.');
  c.name = n;
  return OK;
}
