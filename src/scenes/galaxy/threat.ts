// Threat bands for the galaxy map: each world's engagement level band and Guardian level against the squad's level.
// Pure (no engine): read-only use of src/systems/battle; galaxy generation is untouched.

import type { WorldInfo } from '../../contracts/gameplay';
import type { GameState } from '../../contracts/state';
import { guardianFor, LIGHTHOUSE_GUARDIAN_LEVEL, squadUnits, worldBand } from '../../systems/battle';

export type ThreatTag = 'comfortable' | 'risky' | 'deadly';

export const THREAT_COLOR: Readonly<Record<ThreatTag, string>> = { comfortable: '#a6e07a', risky: '#ffb85c', deadly: '#ff5a5f' };
export const THREAT_LABEL: Readonly<Record<ThreatTag, string>> = { comfortable: 'COMFORTABLE', risky: 'RISKY', deadly: 'DEADLY' };

export interface WorldThreat {
  band: [number, number];
  /** Relay Guardian level (the Warden at Cantor). */
  guardian: number;
  /** Lighthouse Guardian level, if this world has one. */
  lighthouse: number | null;
}

/**
 * The tag for a squad level against a band: at or above the top = comfortable; within 2 levels under the bottom
 * up to the top = risky; further under = deadly.
 */
export function threatTag(squadLevel: number, band: readonly [number, number]): ThreatTag {
  if (squadLevel >= band[1]) return 'comfortable';
  if (squadLevel >= band[0] - 2) return 'risky';
  return 'deadly';
}

/** Tag for the world's Guardian alone (bosses need the squad at their level, deadly 4+ under). */
export function guardianTag(squadLevel: number, guardian: number): ThreatTag {
  if (squadLevel >= guardian) return 'comfortable';
  return squadLevel >= guardian - 3 ? 'risky' : 'deadly';
}

/** The squad's level for threat checks: the average of the squad (lead + crew in state.squad). */
export function squadLevel(state: GameState): number {
  try {
    const u = squadUnits(state);
    return Math.max(1, Math.round(u.reduce((a, x) => a + x.level, 0) / Math.max(1, u.length)));
  } catch {
    return Math.max(1, state.robot.level || 1);
  }
}

const cache = new Map<string, WorldThreat>();

/** Band, Guardian and Lighthouse levels of a world (cached per world and seed). */
export function worldThreat(w: WorldInfo): WorldThreat {
  const key = `${w.index}:${w.seed}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let guardian = worldBand(w)[1] + 2;
  try {
    guardian = Math.max(...guardianFor(w).enemies.map((e) => e.level));
  } catch {
    /* keep the rule of thumb */
  }
  const out: WorldThreat = { band: worldBand(w), guardian, lighthouse: LIGHTHOUSE_GUARDIAN_LEVEL[w.index] ?? null };
  cache.set(key, out);
  return out;
}
