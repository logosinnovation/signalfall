// Travel and lookup helpers over the generated galaxy. All functions are pure; the galaxy for a seed is
// generated lazily on first use and cached (nothing runs at import time).

import type { SectorId, WorldInfo } from '../../contracts/gameplay';
import type { GameState, Role } from '../../contracts/state';
import { GALAXY_SEED } from '../../contracts/state';
import { LIGHTHOUSES, LIGHTHOUSES_NEEDED, WORLD } from './constants';
import { generateGalaxy } from './generate';
import { storylineFor } from './storylines';
import type { Storyline } from './storylines';

const cache = new Map<number, readonly WorldInfo[]>();

/** The (cached) galaxy for a seed. Treat the result as read-only. */
export function getGalaxy(seed: number = GALAXY_SEED): readonly WorldInfo[] {
  let g = cache.get(seed);
  if (!g) {
    g = generateGalaxy(seed);
    cache.set(seed, g);
  }
  return g;
}

/** One world by index (undefined when out of range; never throws). */
export function getWorld(index: number, seed: number = GALAXY_SEED): WorldInfo | undefined {
  return getGalaxy(seed)[index];
}

export function sectorOf(index: number, seed: number = GALAXY_SEED): SectorId {
  return getGalaxy(seed)[index]?.sector ?? 4;
}

/** Jump lanes of a world (a copy; empty for an unknown index). */
export function neighbors(index: number, seed: number = GALAXY_SEED): number[] {
  return (getGalaxy(seed)[index]?.lanes ?? []).slice();
}

/** A lane is uncharted when it crosses into The Quiet (sector 4) from an outer-reach sector. */
export function isUncharted(a: number, b: number, seed: number = GALAXY_SEED): boolean {
  const g = getGalaxy(seed);
  const sa = g[a]?.sector;
  const sb = g[b]?.sector;
  if (sa === undefined || sb === undefined) return false;
  return (sa === 4) !== (sb === 4);
}

type NavState = Pick<GameState, 'galaxy' | 'story'>;

/** True once enough Lighthouses are restored for the uncharted lanes into The Quiet to open. */
export function quietOpen(state: NavState): boolean {
  return state.story.lighthousesRestored.length >= LIGHTHOUSES_NEEDED;
}

/**
 * Worlds the ship can jump to right now along lanes from its current world.
 * - Phase 1 (`navLocked`): Command allows only the assigned world.
 * - Lanes into The Quiet are skipped until 3 Lighthouses are restored.
 */
export function reachableNow(state: NavState): number[] {
  const { current, navLocked, assigned, seed } = state.galaxy;
  if (navLocked) return assigned !== null && assigned !== current ? [assigned] : [];
  const open = quietOpen(state);
  return neighbors(current, seed).filter((n) => open || !isUncharted(current, n, seed));
}

/**
 * Relay jumps: worlds with a restored relay (plus Nova Galactica, always on the network) connect to each other.
 * Available from any of those worlds, costs `jumpFuelCost`, ignores lanes, locked in Phase 1.
 */
export function relayJumpTargets(state: NavState): number[] {
  const { current, navLocked, restored } = state.galaxy;
  if (navLocked) return [];
  const net = new Set<number>([WORLD.NOVA, ...restored]);
  if (!net.has(current)) return [];
  return [...net].filter((i) => i !== current).sort((a, b) => a - b);
}

export interface JumpOption {
  index: number;
  kind: 'lane' | 'relay' | 'command';
}

/** Every legal jump from here, lane jumps first, relay jumps after (a world reachable both ways is a lane jump). */
export function jumpOptions(state: NavState): JumpOption[] {
  if (state.galaxy.navLocked) return reachableNow(state).map((index) => ({ index, kind: 'command' as const }));
  const lanes = reachableNow(state);
  const out: JumpOption[] = lanes.map((index) => ({ index, kind: 'lane' as const }));
  for (const index of relayJumpTargets(state)) if (!lanes.includes(index)) out.push({ index, kind: 'relay' });
  return out;
}

export interface PathOptions {
  /** Refuse lanes into The Quiet (the charted map before the Lighthouses are restored). Default false. */
  chartedOnly?: boolean;
}

/** Fewest-jumps path from a to b, both ends included, or null when there is none. Each jump costs jumpFuelCost. */
export function shortestPath(a: number, b: number, opts: PathOptions = {}, seed: number = GALAXY_SEED): number[] | null {
  const g = getGalaxy(seed);
  if (!g[a] || !g[b]) return null;
  if (a === b) return [a];
  const prev = new Map<number, number>([[a, -1]]);
  const queue = [a];
  for (let head = 0; head < queue.length; head++) {
    const u = queue[head]!;
    for (const v of g[u]!.lanes) {
      if (prev.has(v)) continue;
      if (opts.chartedOnly && isUncharted(u, v, seed)) continue;
      prev.set(v, u);
      if (v === b) {
        const path = [b];
        for (let c = u; c !== -1; c = prev.get(c)!) path.push(c);
        return path.reverse();
      }
      queue.push(v);
    }
  }
  return null;
}

export interface CriticalPath {
  /** Every world visited, Nova Galactica first, Cantor's Deep last. */
  path: number[];
  /** Number of jumps (path.length - 1). */
  jumps: number;
  /** The three Lighthouses of the cheapest route, in visiting order. */
  lighthouses: number[];
}

/**
 * The story's critical path: Nova Galactica -> Halcyon -> the three Lighthouses that make the cheapest route
 * (fewest total jumps, ties broken by lowest index order) -> Cantor's Deep.
 */
export function criticalPath(seed: number = GALAXY_SEED): CriticalPath {
  let best: CriticalPath | null = null;
  const lh = LIGHTHOUSES;
  for (const a of lh) {
    for (const b of lh) {
      for (const c of lh) {
        if (a === b || b === c || a === c) continue;
        const stops = [WORLD.NOVA, WORLD.HALCYON, a, b, c, WORLD.CANTOR];
        const path: number[] = [WORLD.NOVA];
        let ok = true;
        for (let i = 1; i < stops.length && ok; i++) {
          const leg = shortestPath(stops[i - 1]!, stops[i]!, {}, seed);
          if (!leg) ok = false;
          else path.push(...leg.slice(1));
        }
        if (!ok) continue;
        if (!best || path.length - 1 < best.jumps) best = { path, jumps: path.length - 1, lighthouses: [a, b, c] };
      }
    }
  }
  return best ?? { path: [], jumps: 0, lighthouses: [] };
}

/** Pathfinder-1 clue worlds for the Scout, in the order the trail leads outward. */
export function pathfinderClues(seed: number = GALAXY_SEED): number[] {
  return getGalaxy(seed)
    .filter((w) => w.roleClue === 'scout')
    .sort((p, q) => p.sector - q.sector || p.index - q.index)
    .map((w) => w.index);
}

/** Worlds that carry a clue or target for a role's personal objective. */
export function roleTargets(role: Role, seed: number = GALAXY_SEED): number[] {
  return getGalaxy(seed).filter((w) => w.roleClue === role).map((w) => w.index);
}

/** Full storyline (title, hook, speaker and the three colonist lines) of a world. Pure function of the world. */
export function getStoryline(world: WorldInfo): Storyline {
  return storylineFor(world.storyline.id, world);
}
