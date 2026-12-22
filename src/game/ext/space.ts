// Space-layer helpers shared by the galaxy map, travel and anyone else who needs them (planet, ship, comms).
// Pure functions over the GameState plus the galaxy system. No engine, DOM or three imports; nothing runs at import.

import type { Biome, ColonyType, ConflictType, GateType, Hazard, SectorId, WorldInfo } from '../../contracts/gameplay';
import { ABILITIES, GATE_SOLUTIONS, SECTOR_NAMES, SUIT_MODS } from '../../contracts/gameplay';
import { PARTNER_ROLE, type GameState, type Role } from '../../contracts/state';
import {
  getGalaxy, getWorld, isUncharted, jumpOptions, quietOpen, WORLD, jumpFuelCost,
} from '../../systems/galaxy';

// ───────────────────────────── palettes and labels ─────────────────────────────

/** Biome colours for map icons: [light, base, dark]. */
export const BIOME_PALETTE: Readonly<Record<Biome, readonly [string, string, string]>> = {
  terran: ['#9be07a', '#4f9e45', '#245a3a'],
  ocean: ['#7fe0ff', '#2f8fd6', '#173a7a'],
  ice: ['#f2fbff', '#a9dcf0', '#5a8fb5'],
  magma: ['#ffd27a', '#e0541e', '#4a1414'],
  gas: ['#f5d9a8', '#c9925a', '#6b4430'],
  desert: ['#ffe2a8', '#d9a35a', '#7a5230'],
  jungle: ['#b8f07a', '#3fae4f', '#1c4f2e'],
  barren: ['#d6d0c8', '#8f8a86', '#45424a'],
  toxic: ['#e8ff7a', '#9cc23a', '#3f5a1e'],
  crystal: ['#ffd0ff', '#b07aff', '#4a2a8f'],
};

export const BIOME_LABEL: Readonly<Record<Biome, string>> = {
  terran: 'Terran', ocean: 'Ocean', ice: 'Ice', magma: 'Magma', gas: 'Gas giant', desert: 'Desert', jungle: 'Jungle',
  barren: 'Barren', toxic: 'Toxic swamp', crystal: 'Crystal',
};

export const COLONY_LABEL: Readonly<Record<ColonyType, string>> = {
  terraformed_colony: 'Terraformed colony', research_outpost: 'Research outpost', mining_station: 'Mining station',
  robot_terraforming_site: 'Robot terraforming site', abandoned: 'Abandoned',
};

export const CONFLICT_LABEL: Readonly<Record<ConflictType, string>> = {
  hushed_machines: 'Hushed machines', storm_season: 'Storm season', wildlife: 'Wildlife', raiders: 'Raiders',
  reactor_failure: 'Reactor failure', food_shortage: 'Food shortage', quake: 'Quakes', flooding: 'Flooding',
  sickness: 'Sickness', lost_contact: 'Lost contact',
};

export const HAZARD_LABEL: Readonly<Record<Hazard, string>> = {
  none: 'None', heat: 'Extreme heat', cold: 'Deep cold', toxic: 'Toxic air', radiation: 'Radiation',
};

/** Per-sector map tint (nebula wash) and accent. */
export const SECTOR_TINT: readonly { wash: string; accent: string }[] = [
  { wash: '#2a6f9e', accent: '#6fe6ff' },
  { wash: '#8a5a2a', accent: '#ffb85c' },
  { wash: '#2f7a5a', accent: '#a6e07a' },
  { wash: '#3b4fa0', accent: '#9cb4ff' },
  { wash: '#5a1f6b', accent: '#ff4fd8' },
];

export function sectorName(s: SectorId | number): string {
  return SECTOR_NAMES[s] ?? 'Unknown space';
}

// ───────────────────────────── status ─────────────────────────────

export type WorldStatus = 'restored' | 'visited' | 'scanned' | 'dark';

export function worldStatus(state: GameState, i: number): WorldStatus {
  const g = state.galaxy;
  if (g.restored.includes(i)) return 'restored';
  if (g.visited.includes(i)) return 'visited';
  if (g.scanned.includes(i)) return 'scanned';
  return 'dark';
}

/** True when the world's details may be shown (scanned, visited or restored). */
export function isKnown(state: GameState, i: number): boolean {
  return worldStatus(state, i) !== 'dark';
}

/** Hidden under The Quiet's mist (sector 4 before the Lighthouses chart it). */
export function inMist(state: GameState, w: WorldInfo): boolean {
  return w.sector === 4 && !quietOpen(state);
}

// ───────────────────────────── sensors and scanning ─────────────────────────────

/** Lanes the ship's Sensors reach (sensor level, at least 1). */
export function sensorRange(state: GameState): number {
  return Math.max(1, Math.min(4, state.ship.systems.sensors?.level ?? 1));
}

/**
 * Scan worlds within sensor range of the current world and every neighbour of a restored world (plus Nova).
 * Lanes into The Quiet are not followed until it is charted. Returns the newly scanned indices (state is updated).
 */
export function scanAround(state: GameState): number[] {
  const g = getGalaxy(state.galaxy.seed);
  const open = quietOpen(state);
  const known = new Set(state.galaxy.scanned);
  const fresh: number[] = [];
  const add = (i: number): void => {
    if (!known.has(i) && g[i]) {
      known.add(i);
      fresh.push(i);
    }
  };
  const range = sensorRange(state);
  const start = state.galaxy.current;
  add(start);
  const dist = new Map<number, number>([[start, 0]]);
  const queue = [start];
  for (let h = 0; h < queue.length; h++) {
    const u = queue[h]!;
    const d = dist.get(u)!;
    if (d >= range) continue;
    for (const v of g[u]?.lanes ?? []) {
      if (dist.has(v)) continue;
      if (!open && isUncharted(u, v, state.galaxy.seed)) continue;
      dist.set(v, d + 1);
      add(v);
      queue.push(v);
    }
  }
  for (const r of [WORLD.NOVA, ...state.galaxy.restored]) {
    add(r);
    for (const v of g[r]?.lanes ?? []) if (open || !isUncharted(r, v, state.galaxy.seed)) add(v);
  }
  for (const v of state.galaxy.visited) add(v);
  if (fresh.length) state.galaxy.scanned.push(...fresh);
  return fresh;
}

// ───────────────────────────── jumps ─────────────────────────────

export type JumpKind = 'lane' | 'relay' | 'command';

/** Map of every legal jump target right now to its kind. */
export function jumpTargets(state: GameState): Map<number, JumpKind> {
  const m = new Map<number, JumpKind>();
  for (const o of jumpOptions(state)) m.set(o.index, o.kind);
  return m;
}

export function jumpCost(): number {
  return jumpFuelCost;
}

/**
 * Fewest-jump route from the current world by every jump the ship can make: lanes (charted ones only until The Quiet
 * opens) and relay jumps between restored worlds. Both cost one fuel. Null when there is none.
 */
export function routeTo(state: GameState, to: number): number[] | null {
  const { current, navLocked, restored, seed } = state.galaxy;
  const g = getGalaxy(seed);
  if (!g[current] || !g[to]) return null;
  const open = quietOpen(state);
  const network = navLocked ? [] : [WORLD.NOVA as number, ...restored]; // as in relayJumpTargets
  let relayed = false;
  const prev = new Map<number, number>([[current, -1]]);
  const queue = [current];
  for (let h = 0; h < queue.length && !prev.has(to); h++) {
    const u = queue[h]!;
    const next = g[u]!.lanes.filter((v) => open || !isUncharted(u, v, seed));
    // the first networked world reached puts every other one a jump away; later ones add nothing
    if (!relayed && network.includes(u)) {
      relayed = true;
      next.push(...network);
    }
    for (const v of next) {
      if (prev.has(v)) continue;
      prev.set(v, u);
      queue.push(v);
    }
  }
  if (!prev.has(to)) return null;
  const path: number[] = [];
  for (let w = to; w !== -1; w = prev.get(w)!) path.push(w);
  return path.reverse();
}

/** Hours a jump takes (cosmetic clock advance): lane jumps 4-7 h by distance, relay jumps 2 h. */
export function jumpHours(from: number, to: number, relay: boolean): number {
  if (relay) return 2;
  const a = getWorld(from), b = getWorld(to);
  if (!a || !b) return 5;
  const d = Math.hypot(a.x - b.x, a.y - b.y);
  return Math.max(4, Math.min(7, Math.round(3 + d / 60)));
}

export interface ArrivalReport {
  firstVisit: boolean;
  scanned: number[];
}

/** Record an arrival: current world, visited list, jump and world counters, sensor sweep. */
export function recordArrival(state: GameState, to: number): ArrivalReport {
  const g = state.galaxy;
  g.current = to;
  const firstVisit = !g.visited.includes(to);
  if (firstVisit) {
    g.visited.push(to);
    state.stats.worldsVisited++;
  }
  state.stats.jumps++;
  const scanned = scanAround(state);
  return { firstVisit, scanned };
}

// ───────────────────────────── gates, hazards, lattice ─────────────────────────────

export interface GateAnswer {
  gate: GateType;
  /** Ability id the player (or their robot) uses, when unlocked. */
  self: string | null;
  /** Ability id the partner team uses (Partner Assist), when assigned and unlocked. */
  partner: string | null;
  /** A solution exists but needs a higher robot level. */
  lockedLevel: number | null;
}

function unlocked(abilityId: string | undefined, level: number): boolean {
  if (!abilityId) return false;
  const a = ABILITIES.find((x) => x.id === abilityId);
  return !!a && (a.owner === 'player' || a.unlockLevel <= level);
}

/** Who can open a gate type for this crew (robot level gates robot abilities; the partner is assumed to match it). */
export function gateAnswer(state: GameState, gate: GateType): GateAnswer {
  const role = state.player.role;
  const level = state.robot.level;
  const sol = GATE_SOLUTIONS[gate];
  const mine = role ? sol[role] : undefined;
  const pRole: Role | null = state.partner.assigned ? state.partner.role ?? (role ? PARTNER_ROLE[role] : null) : null;
  const theirs = pRole ? sol[pRole] : undefined;
  const self = unlocked(mine, level) ? mine! : null;
  const partner = unlocked(theirs, level) ? theirs! : null;
  let lockedLevel: number | null = null;
  if (!self && !partner) {
    for (const id of [mine, theirs]) {
      const a = id ? ABILITIES.find((x) => x.id === id) : undefined;
      if (a && (lockedLevel === null || a.unlockLevel < lockedLevel)) lockedLevel = a.unlockLevel;
    }
  }
  return { gate, self, partner, lockedLevel };
}

/** Suit mod id that neutralizes a hazard, or null. */
export function suitModFor(h: Hazard): string | null {
  return SUIT_MODS.find((m) => m.hazard === h)?.id ?? null;
}

export function suitHandles(state: GameState, h: Hazard): boolean {
  if (h === 'none') return true;
  const id = suitModFor(h);
  return !!id && state.player.suit.mods.includes(id);
}

/**
 * The Lattice: a minimum spanning tree (by map distance) over Nova Galactica and every restored world.
 * Returns index pairs to draw as light lines.
 */
export function latticeEdges(state: GameState): [number, number][] {
  const g = getGalaxy(state.galaxy.seed);
  const nodes = [...new Set([WORLD.NOVA, ...state.galaxy.restored])].filter((i) => !!g[i]);
  if (nodes.length < 2) return [];
  const inTree = new Set<number>([nodes[0]!]);
  const out: [number, number][] = [];
  while (inTree.size < nodes.length) {
    let best: [number, number] | null = null;
    let bd = Infinity;
    for (const a of inTree) {
      for (const b of nodes) {
        if (inTree.has(b)) continue;
        const d = (g[a]!.x - g[b]!.x) ** 2 + (g[a]!.y - g[b]!.y) ** 2;
        if (d < bd) {
          bd = d;
          best = [a, b];
        }
      }
    }
    if (!best) break;
    inTree.add(best[1]);
    out.push(best);
  }
  return out;
}

/** Ext keys this module and the space scenes use. */
export const SPACE_EXT = {
  quietCharted: 'space.quietCharted',
  quietEntered: 'space.quietEntered',
  freeNav: 'space.freeNavSeen',
  lockCount: 'space.lockCount',
} as const;
