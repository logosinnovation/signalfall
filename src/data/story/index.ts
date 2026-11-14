// Narrative data: authored beats, comm fragments, data shards, robot hints, partner banter, credits.
// Pure data and pure helpers. No side effects at import time. See README.md for the beat format.

import { L } from './types';
import type { Beat } from './types';
import { EARTH_BEATS, EARTH_CROWD } from './beats/earth';
import { PHOENIX_BEATS, ROLE_CARDS, ROLE_OBJECTIVES } from './beats/phoenix';
import { NOVA_BEATS, NOVA_CROWD } from './beats/nova';
import { STATIONX_BEATS } from './beats/stationx';
import { JUNO_BEATS } from './beats/juno';
import { CORA_QUIPS, SHIP_BEATS } from './beats/ship';
import { HALCYON_BEATS, HALCYON_COLONISTS } from './beats/halcyon';
import { LIGHTHOUSE_BEATS } from './beats/lighthouses';
import { FINALE_BEATS } from './beats/finale';
import { EPILOGUE_BEATS } from './beats/epilogues';

export * from './types';
export { EARTH_CROWD, NOVA_CROWD, HALCYON_COLONISTS, CORA_QUIPS, ROLE_CARDS, ROLE_OBJECTIVES };
export type { RoleCard } from './beats/phoenix';
export { COMMS, commStage, getComm, pickComm } from './comms';
export type { CommFragment, CommQuery, CommSource, CommStage } from './comms';
export { SHARDS, getShard, pathfinderClueShard, pickShard } from './shards';
export type { Shard, ShardKind } from './shards';
export { HINTS, HINT_CONTEXTS, gateContext, getHint } from './hints';
export type { HintContext } from './hints';
export { BANTER, banterFor, pickBanter } from './banter';
export type { BanterContext, BanterLine } from './banter';
export { CREDITS, CREDITS_TITLE, creditsText } from './credits';
export type { CreditsSection } from './credits';

/** Every authored beat by id. */
export const BEATS: Readonly<Record<string, Beat>> = {
  ...EARTH_BEATS,
  ...PHOENIX_BEATS,
  ...NOVA_BEATS,
  ...STATIONX_BEATS,
  ...JUNO_BEATS,
  ...SHIP_BEATS,
  ...HALCYON_BEATS,
  ...LIGHTHOUSE_BEATS,
  ...FINALE_BEATS,
  ...EPILOGUE_BEATS,
};

const warned = new Set<string>();

/** Look up a beat. A missing id never throws: it returns a one-line "[missing: id]" beat and warns once. */
export function getBeat(id: string): Beat {
  const b = BEATS[id];
  if (b) return b;
  if (!warned.has(id)) {
    warned.add(id);
    console.warn(`[story] missing beat "${id}"`);
  }
  return [L(null, `[missing: ${id}]`)];
}

/** Beat id for a role-keyed family, e.g. roleBeat('phoenix_role', 'scout') -> getBeat('phoenix_role_scout'). */
export function roleBeat(prefix: string, role: string | null): Beat {
  return getBeat(`${prefix}_${role ?? 'engineer'}`);
}

/** Lighthouse beat ids by world name: lighthouseBeat('mireth', 'restore'). */
export const LIGHTHOUSE_IDS = ['mireth', 'kessler', 'pyre', 'verdance', 'ashfall'] as const;
export type LighthouseId = (typeof LIGHTHOUSE_IDS)[number];
export type LighthouseStage = 'arrival' | 'mid' | 'restore';
export function lighthouseBeat(world: LighthouseId, stage: LighthouseStage): Beat {
  return getBeat(`lh_${world}_${stage}`);
}

/** Epilogue beat: done = state.story.roleObjective.done. */
export function epilogueBeat(role: string | null, done: boolean): Beat {
  return getBeat(`epilogue_${role ?? 'engineer'}_${done ? 'done' : 'notdone'}`);
}

/** Pip's final radio message for the chosen ending. */
export function pipFinalBeat(ending: 'silence' | 'share'): Beat {
  return getBeat(ending === 'share' ? 'pip_final_share' : 'pip_final_silence');
}

/** The finale choice beat: the Share option is only live with 3 Choir Fragments. */
export function finaleChoiceBeat(choirFragments: number): Beat {
  return getBeat(choirFragments >= 3 ? 'finale_choice' : 'finale_choice_locked');
}

/** What the robot says about its Choir Fragments on arrival at Cantor's Deep. */
export function cantorFragmentsBeat(choirFragments: number): Beat {
  return getBeat(choirFragments >= 3 ? 'cantor_fragments_enough' : choirFragments >= 1 ? 'cantor_fragments_some' : 'cantor_fragments_none');
}

/** Command-lock line for the galaxy map in Phase 1 (n picks a variant). */
export function commandLockBeat(n = 0): Beat {
  return getBeat(`cora_lock_${(((n % 4) + 4) % 4) + 1}`);
}

/** Juno's first meeting, keyed by JUNO's role (complement of the player's). */
export function junoMeetBeat(junoRole: string | null): Beat {
  return getBeat(`juno_meet_${junoRole ?? 'engineer'}`);
}
