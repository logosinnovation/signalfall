// The full travel-event catalog, assembled from the themed files. Pure data.

import type { EventDef } from '../../contracts/gameplay';
import { DEFS_A } from './defs_a';
import { DEFS_B } from './defs_b';
import { DEFS_C } from './defs_c';
import { DEFS_D } from './defs_d';
import { DEFS_E } from './defs_e';
import { DEFS_Q } from './defs_q';
import { EXTRAS } from './extras';

/** Every travel event (random and chain-only). */
function withExtras(e: EventDef): EventDef {
  const extra = EXTRAS[e.id];
  if (!extra || extra.length === 0) return e;
  return { ...e, choices: [e.choices[0]!, ...extra, ...e.choices.slice(1)] };
}

export const EVENTS: readonly EventDef[] = [...DEFS_A, ...DEFS_B, ...DEFS_C, ...DEFS_D, ...DEFS_E, ...DEFS_Q].map(withExtras);

const BY_ID: ReadonlyMap<string, EventDef> = new Map(EVENTS.map((e) => [e.id, e]));

/** Look up an event by id. Returns undefined (never throws) when the id is unknown. */
export function getEvent(id: string): EventDef | undefined {
  return BY_ID.get(id);
}

/** Events that can be picked at random (not chain-only). */
export function randomEvents(): EventDef[] {
  return EVENTS.filter((e) => e.weight > 0 && !e.tags.includes('chain'));
}
