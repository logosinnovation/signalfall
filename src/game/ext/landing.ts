// What the party has done to a world's encounter units since it touched down. Units are fresh on every landing and
// their ids repeat for the same landing, so a save made on the ground needs the ids of the beaten ones to bring back
// only the rest. One record is enough: the next landing, here or elsewhere, replaces it.

import type { GameState } from '../../contracts/state';

const KEY = 'planet.beaten';

interface Beaten {
  world: number;
  landing: number;
  units: string[];
}

function record(state: GameState, world: number, landing: number): Beaten | null {
  const r = state.ext[KEY] as Beaten | undefined;
  return r && r.world === world && r.landing === landing && Array.isArray(r.units) ? r : null;
}

/** Ids of the encounter units already beaten on this landing. */
export function beatenUnits(state: GameState, world: number, landing: number): readonly string[] {
  return record(state, world, landing)?.units ?? [];
}

export function markBeaten(state: GameState, world: number, landing: number, unit: string): void {
  let r = record(state, world, landing);
  if (!r) state.ext[KEY] = r = { world, landing, units: [] };
  if (!r.units.includes(unit)) r.units.push(unit);
}
