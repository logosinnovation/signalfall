// Stage 3 of generation: landing zone, relay, points of interest, colony, the path network, gate support props,
// decor props, enemies, colonists and zones. Every collidable prop is kept off reserved tiles (paths, corridors,
// clearings), so props never block a route.

import type { CharacterOpts, HairStyle, SkinTone } from '../../contracts/art';
import { ENEMY_IDS, ITEMS, type EnemyId, type GateType } from '../../contracts/gameplay';
import type { Role } from '../../contracts/state';
import type { LightDef, PropDef } from '../../engine/index';
import { prop as propId } from './biomes';
import { D, Grid, Heap, T, coverRects, isWalkT } from './grid';
import { hash01, hashInts } from './rng';
import { type Ctx, type GateBuild, tileCenter } from './terrain';
import type { ColonistSpawn, EnemySpawn, PlanetPoi, PlanetZone, Point, PoiKind } from './types';

export interface Out {
  props: PropDef[];
  lights: LightDef[];
  pois: PlanetPoi[];
  colonists: ColonistSpawn[];
  enemies: EnemySpawn[];
  zones: PlanetZone[];
  gateProps: { kind: string; x: number; z: number }[][];
  path: number[];
  spawn: Point;
  landingTile: number;
  relayTile: number;
  relayInteract: Point;
  regionFlags: { dark?: boolean; storm?: boolean }[];
}

/** Sprites for gate support prop kinds (GateSite.props[].kind). */
export const GATE_PROP_SPRITE: Readonly<Record<string, string>> = {
  build_site: 'prop_build_site',
  pylon: 'prop_pylon',
  vent: 'prop_vent',
  vent_exit: 'prop_vent',
  terminal: 'prop_terminal',
  keycard: 'prop_keycard',
  tracks: 'prop_tracks',
  junction: 'prop_solar',
  storm_pylon: 'prop_storm_pylon',
  door: 'prop_door_sealed',
  lift: 'prop_lift',
  rubble: 'prop_rubble',
};

const CLUE_SPRITE: Readonly<Record<Role, string>> = {
  engineer: 'prop_antenna', scout: 'prop_tent', scientist: 'prop_dish', military: 'prop_crate',
};
const CLUE_LABEL: Readonly<Record<Role, string>> = {
  engineer: 'Inspect the old relay mast', scout: 'Search the survey camp', scientist: 'Scan the strange growth', military: 'Check the weapons stash',
};

export function createOut(ctx: Ctx): Out {
  return {
    props: [], lights: [], pois: [], colonists: [], enemies: [], zones: [],
    gateProps: ctx.world.gates.map(() => []),
    path: [], spawn: { x: 0, z: 0 }, landingTile: -1, relayTile: -1, relayInteract: { x: 0, z: 0 },
    regionFlags: ctx.regions.map(() => ({})),
  };
}

// ───────────────────────────── helpers ─────────────────────────────

function clearance(grid: Grid): Uint8Array {
  return grid.distanceTo((i) => !isWalkT(grid.t[i]!) || grid.blocked[i] === 1, 8);
}

function regionTiles(grid: Grid, r: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < grid.n; i++) if (grid.region[i] === r && grid.t[i] === T.FLOOR) out.push(i);
  return out;
}

function markRect(grid: Grid, c0: number, r0: number, c1: number, r1: number, f: (i: number) => void): void {
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (grid.in(c, r)) f(r * grid.cols + c);
}

/** Add a single-tile prop at tile i. radius > 0 makes it collidable (marks the tile blocked). */
function putProp(ctx: Ctx, out: Out, def: PropDef, i: number, collidable: boolean): void {
  out.props.push(def);
  ctx.grid.occupied[i] = 1;
  if (collidable) ctx.grid.blocked[i] = 1;
}

function bb(sprite: string, x: number, z: number, radius: number, id?: string, y?: number): PropDef {
  const p: PropDef = { type: 'billboard', sprite, x, z, radius };
  if (id) p.id = id;
  if (y) p.y = y;
  if (radius <= 0) p.collide = false;
  return p;
}

/** Tile index nearest to a point. */
const tileOf = (N: number, p: Point): number => Math.floor(p.z) * N + Math.floor(p.x);

/**
 * Choose a spot in `tiles`: needs clearance >= minClear and not reserved/occupied; maximizes distance from `avoid`
 * points plus a little randomness. Returns -1 when nothing fits.
 */
function chooseSpot(ctx: Ctx, tiles: number[], C: Uint8Array, minClear: number, avoid: number[], score?: (i: number) => number, reach?: Int32Array): number {
  const { grid, rng } = ctx;
  const N = ctx.N;
  let best = -1, bestS = -Infinity;
  for (const i of tiles) {
    if (C[i]! < minClear || grid.reserved[i] || grid.occupied[i] || grid.protect[i]) continue;
    if (reach && reach[i]! < 0) continue;
    const c = i % N, r = (i - c) / N;
    let dmin = 30;
    for (const a of avoid) {
      const ac = a % N, ar = (a - ac) / N;
      dmin = Math.min(dmin, Math.hypot(ac - c, ar - r));
    }
    const s = Math.min(dmin, 12) + C[i]! * 0.3 + rng.next() * 2.5 + (score ? score(i) : 0);
    if (s > bestS) { bestS = s; best = i; }
  }
  return best;
}

// ───────────────────────────── landing and relay ─────────────────────────────

export function placeLanding(ctx: Ctx, out: Out): boolean {
  const { grid } = ctx;
  const N = ctx.N;
  const C = clearance(grid);
  const s = ctx.seeds[ctx.regions[0]!.anchor]!;
  let best = -1, bestS = -Infinity;
  const need = regionTiles(grid, 0).some((i) => C[i]! >= 3) ? 3 : 2;
  // Land away from the first gate so the walk to it is a real stretch (matters on one-gate worlds).
  const exit = ctx.gates.length ? grid.bfs([ctx.gates[0]!.useTile]) : null;
  for (const i of regionTiles(grid, 0)) {
    if (C[i]! < need) continue;
    const p = tileCenter(N, i);
    const away = exit && exit[i]! >= 0 ? Math.min(exit[i]!, 24) * 0.22 : 0;
    const s1 = Math.min(C[i]!, 5) + away - Math.hypot(p.x - s.x, p.z - s.z) * 0.08 - (grid.protect[i] ? 0.5 : 0);
    if (s1 > bestS) { bestS = s1; best = i; }
  }
  if (best < 0) return false;
  const pc = best % N, pr = (best - pc) / N;
  // 4×4 pad whose centre is the corner (pc, pr); lamps in the corners.
  markRect(grid, pc - 2, pr - 2, pc + 1, pr + 1, (i) => {
    if (grid.t[i] !== T.FLOOR) return;
    grid.deco[i] = D.PAD;
    grid.reserved[i] = 1;
  });
  for (const [c, r] of [[pc - 2, pr - 2], [pc + 1, pr - 2], [pc - 2, pr + 1], [pc + 1, pr + 1]] as const) {
    const i = r * N + c;
    if (grid.t[i] === T.FLOOR) grid.deco[i] = D.PADLAMP;
  }
  out.spawn = { x: pc, z: pr };
  out.landingTile = pr * N + pc;
  // Beacon just off the pad, on the camera side: the shuttle stands on the pad's north half, so a beacon south or
  // east of the pad (toward the camera) is never hidden behind it. Tiers, best first: the inner ring's south row and
  // east column (south-east corner first), the same sides further out, and only then anywhere else (never seen on
  // the 500 galaxy worlds; tests/planetgen/planets.test.ts asserts it).
  const towardCam = (dc: number, dr: number): boolean => dr >= 2 || (dc >= 2 && dr >= 0);
  const inner: [number, number][] = [], outer: [number, number][] = [], rest: [number, number][] = [];
  for (let dr = -5; dr <= 4; dr++) for (let dc = -5; dc <= 4; dc++) {
    if (dr > -3 && dr < 2 && dc > -3 && dc < 2) continue; // the pad itself
    const isInner = dr >= -3 && dr <= 2 && dc >= -3 && dc <= 2;
    (towardCam(dc, dr) ? (isInner ? inner : outer) : rest).push([dc, dr]);
  }
  const byCorner = (a: [number, number], b: [number, number]): number =>
    Math.hypot(a[0] - 2, a[1] - 2) - Math.hypot(b[0] - 2, b[1] - 2) || b[1] - a[1] || b[0] - a[0];
  const tiers = [[...inner.sort(byCorner), ...outer.sort(byCorner)], rest.sort((a, b) => b[1] - a[1] || b[0] - a[0])].map((t) =>
    t.map(([dc, dr]) => [pc + dc, pr + dr] as [number, number]));
  // First pass wants a solid spot; the second accepts a corridor tile, where the beacon gets no collision so it can
  // never block the way.
  const reachL = grid.bfs([out.landingTile], (i) => (grid.t[i] === T.GATE ? false : undefined));
  let placed = false;
  for (let k = 0; k < tiers.length * 2 && !placed; k++) {
    const ring = tiers[k >> 1]!, pass = k & 1;
    for (const [c, r] of ring) {
      const i = r * N + c;
      if (!grid.in(c, r) || grid.t[i] !== T.FLOOR || grid.deco[i] === D.PAD || grid.deco[i] === D.PADLAMP || grid.occupied[i]) continue;
      if (reachL[i]! < 0 || reachL[i]! > 9) continue;
      const solid = !grid.protect[i] && C[i]! >= 1;
      if (pass === 0 && !solid) continue;
      putProp(ctx, out, bb('prop_beacon', c + 0.5, r + 0.5, solid ? 0.35 : 0, 'beacon'), i, solid);
      out.pois.push({ id: 'beacon', kind: 'beacon', x: c + 0.5, z: r + 0.5, region: 0, sprite: 'prop_beacon', label: 'Landing beacon' });
      out.lights.push({ x: c + 0.5, y: 2, z: r + 0.5, color: '#ffb85c', intensity: 1.4, range: 7 });
      placed = true;
      break;
    }
  }
  return true;
}

export function placeRelay(ctx: Ctx, out: Out): boolean {
  const { grid } = ctx;
  const N = ctx.N;
  const relayIdx = ctx.regions.findIndex((r) => r.kind === 'relay');
  const C = clearance(grid);
  const entry = ctx.gates.length ? ctx.gates[ctx.gates.length - 1]!.farTile : -1;
  const fromEntry = entry >= 0 ? grid.bfs([entry]) : null;
  let best = -1, bestS = -Infinity;
  for (const i of regionTiles(grid, relayIdx)) {
    if (C[i]! < 3 || grid.occupied[i]) continue;
    const c = i % N, r = (i - c) / N;
    if (!grid.walk(c, r + 2)) continue;
    const de = fromEntry ? Math.min(fromEntry[i]! < 0 ? 0 : fromEntry[i]!, 40) : 0;
    const sc = de * 0.6 + Math.min(C[i]!, 5) + ctx.rng.next() - (grid.protect[i] ? 1 : 0);
    if (sc > bestS) { bestS = sc; best = i; }
  }
  if (best < 0) return false;
  const rc = best % N, rr = (best - rc) / N;
  markRect(grid, rc - 1, rr - 1, rc + 1, rr + 2, (i) => {
    if (grid.t[i] !== T.FLOOR) return;
    grid.deco[i] = D.RELAY;
    grid.reserved[i] = 1;
  });
  out.relayTile = best;
  out.relayInteract = { x: rc + 0.5, z: rr + 1.7 };
  // Tower: collision box 0.9 × 0.9 inside its own tile.
  out.props.push(bb('prop_relay_tower', rc + 0.5, rr + 0.5, 0.45, 'relay'));
  grid.blocked[best] = 1;
  grid.occupied[best] = 1;
  out.pois.push({ id: 'relay', kind: 'relay', x: rc + 0.5, z: rr + 0.5, region: relayIdx, sprite: 'prop_relay_tower', label: 'Restore the relay' });
  out.lights.push({ x: rc + 0.5, y: 4, z: rr + 0.5, color: '#6fe6ff', intensity: 2, range: 9 });
  return true;
}

// ───────────────────────────── points of interest ─────────────────────────────

function loot(ctx: Ctx, kind: 'cache' | 'wreck'): Record<string, number> {
  const { rng } = ctx;
  const d = ctx.world.difficulty;
  const out: Record<string, number> = { scrap: rng.int(4, 9) + d * rng.int(1, 3) };
  const pool = ITEMS.filter((it) =>
    kind === 'wreck' ? it.kind === 'component' && it.rarity <= (d >= 4 ? 3 : 2) : (it.kind === 'component' || it.kind === 'consumable' || it.id === 'fuel_cell' || it.id === 'datashard') && (it.rarity < 3 || d >= 4));
  const n = rng.int(1, kind === 'wreck' ? 3 : 2);
  for (let k = 0; k < n; k++) {
    const it = rng.weighted(pool, (x) => (x.rarity === 1 ? 6 : x.rarity === 2 ? 3 : 0.6));
    if (it) out[it.id] = (out[it.id] ?? 0) + 1;
  }
  return out;
}

interface PoiReq {
  kind: PoiKind;
  /** Preferred stage relation: 'early' (stage <= 1), 'deep' (max stage), 'any'. */
  where: 'early' | 'deep' | 'any';
  side: boolean;
  role?: Role;
}

export function placePois(ctx: Ctx, out: Out): void {
  const { world, rng, grid } = ctx;
  const N = ctx.N;
  const d = world.difficulty;
  const reqs: PoiReq[] = [];
  const populated = world.population.humans + world.population.robots > 0 && world.colonyType !== 'abandoned';
  if (populated) reqs.push({ kind: 'colony', where: 'early', side: true });
  if (world.hasFragment) reqs.push({ kind: 'fragment', where: 'deep', side: true });
  if (world.roleClue) reqs.push({ kind: 'clue', where: 'any', side: true, role: world.roleClue });
  const nests = 1 + Math.floor((d - 1) / 2);
  for (let k = 0; k < nests; k++) reqs.push({ kind: 'nest', where: k === 0 ? 'any' : 'deep', side: k % 2 === 0 });
  const caches = 1 + Math.floor(d / 2);
  for (let k = 0; k < caches; k++) reqs.push({ kind: 'cache', where: 'any', side: true });
  const wrecks = 1 + (d >= 3 ? 1 : 0);
  for (let k = 0; k < wrecks; k++) reqs.push({ kind: 'wreck', where: 'any', side: k === 0 });
  if (world.population.humans > 0) reqs.push({ kind: 'colonist', where: 'any', side: false });

  const maxStage = Math.max(...ctx.regions.map((r) => r.stage));
  const tilesOf = new Map<number, number[]>();
  for (const r of ctx.regions) tilesOf.set(r.index, regionTiles(grid, r.index));
  const load = new Int32Array(ctx.regions.length);
  const placedTiles: number[] = [out.landingTile, out.relayTile];
  let colonyRegion = -1;
  const counters: Record<string, number> = {};
  const spawnTile = tileOf(N, out.spawn);
  const reachNow = (): Int32Array => grid.bfs([spawnTile], (i) => (grid.t[i] === T.GATE ? true : grid.blocked[i] ? false : undefined));
  let C = clearance(grid);
  let reach = reachNow();
  let dirtyC = false;
  for (const q of reqs) {
    // Candidate regions (never the landing zone for hostile or loot POIs; the relay region only for nests).
    const cands = ctx.regions.filter((r) => {
      if (r.kind === 'landing') return q.kind === 'colony' || q.kind === 'colonist';
      if (r.kind === 'relay') return q.kind === 'nest' || q.kind === 'wreck';
      if (q.kind === 'nest' && r.index === colonyRegion) return false;
      return true;
    });
    const weight = (r: (typeof cands)[number]): number => {
      let w = 1 / (1 + load[r.index]! * 1.5);
      if (q.side) w *= r.kind === 'side' ? 3 : 1;
      if (q.where === 'early') w *= r.stage <= 1 ? 3 : 0.3;
      if (q.where === 'deep') w *= r.stage >= maxStage - 1 ? 3 : 0.6;
      if (q.kind === 'colony') w *= Math.min(3, tilesOf.get(r.index)!.length / 60);
      return w;
    };
    // Weighted order without replacement: try the preferred region first, fall back to the others.
    const order: (typeof cands)[number][] = [];
    const pool = cands.slice();
    while (pool.length) {
      const r = rng.weighted(pool, weight) ?? pool[0]!;
      order.push(r);
      pool.splice(pool.indexOf(r), 1);
    }
    let pick: (typeof cands)[number] | null = null;
    let spot = -1;
    let colonyPlan: [number, number][] = [];
    for (const r of order) {
      if (dirtyC) { C = clearance(grid); reach = reachNow(); dirtyC = false; }
      const tiles = tilesOf.get(r.index)!;
      if (q.kind === 'colony') {
        // Try a few plazas in this region until buildings fit.
        const tried: number[] = [...placedTiles];
        for (let k = 0; k < 4; k++) {
          let s0 = chooseSpot(ctx, tiles, C, 4, tried, undefined, reach);
          if (s0 < 0) s0 = chooseSpot(ctx, tiles, C, 3, tried, undefined, reach);
          if (s0 < 0) break;
          tried.push(s0);
          const plan = planBuildings(ctx, out, s0);
          if (plan.length) { spot = s0; colonyPlan = plan; break; }
        }
      } else {
        spot = chooseSpot(ctx, tiles, C, 2, placedTiles, undefined, reach);
        if (spot < 0) spot = chooseSpot(ctx, tiles, C, 1, placedTiles, undefined, reach);
      }
      if (spot >= 0) { pick = r; break; }
    }
    if (!pick || spot < 0) continue;
    load[pick.index]!++;
    placedTiles.push(spot);
    dirtyC = true;
    const p = tileCenter(N, spot);
    const n = (counters[q.kind] = (counters[q.kind] ?? -1) + 1);
    const id = `${q.kind}_${n}`;
    switch (q.kind) {
      case 'cache':
        putProp(ctx, out, bb('prop_cache', p.x, p.z, 0.35, id), spot, true);
        out.pois.push({ id, kind: 'cache', x: p.x, z: p.z, region: pick.index, sprite: 'prop_cache', loot: loot(ctx, 'cache'), label: 'Open the supply cache' });
        break;
      case 'wreck':
        putProp(ctx, out, { type: 'extrude', sprite: 'prop_wreck', x: p.x, z: p.z, depth: 3, radius: 0.4, id }, spot, true);
        out.pois.push({ id, kind: 'wreck', x: p.x, z: p.z, region: pick.index, sprite: 'prop_wreck', loot: loot(ctx, 'wreck'), label: 'Salvage the wreck' });
        scatter(ctx, out, spot, 'debris', 3, 3);
        break;
      case 'fragment':
        putProp(ctx, out, { type: 'extrude', sprite: 'prop_crystal', x: p.x, z: p.z, depth: 3, radius: 0.35, id }, spot, true);
        out.pois.push({ id, kind: 'fragment', x: p.x, z: p.z, region: pick.index, sprite: 'prop_crystal', label: 'Listen to the crystal' });
        out.lights.push({ x: p.x, y: 1.5, z: p.z, color: '#9c6bff', intensity: 1.3, range: 6 });
        break;
      case 'nest': {
        const group = `nest_${n}`;
        putProp(ctx, out, bb('prop_nest', p.x, p.z, 0.4, id), spot, true);
        out.pois.push({ id, kind: 'nest', x: p.x, z: p.z, region: pick.index, sprite: 'prop_nest', group, label: 'Hushed nest' });
        scatter(ctx, out, spot, 'debris', 2, 2);
        break;
      }
      case 'clue': {
        const role = q.role!;
        putProp(ctx, out, bb(CLUE_SPRITE[role], p.x, p.z, 0.4, id), spot, true);
        out.pois.push({ id, kind: 'clue', x: p.x, z: p.z, region: pick.index, sprite: CLUE_SPRITE[role], role, label: CLUE_LABEL[role] });
        break;
      }
      case 'colony':
        colonyRegion = pick.index;
        buildColony(ctx, out, spot, pick.index, colonyPlan);
        dirtyC = true;
        break;
      case 'colonist': {
        // A lone colonist camped away from the settlement: tent + person.
        putProp(ctx, out, bb('prop_tent', p.x, p.z, 0.4, id), spot, true);
        out.pois.push({ id, kind: 'colonist', x: p.x, z: p.z, region: pick.index, sprite: 'prop_tent', label: 'Talk' });
        const free = neighborsFree(ctx, spot);
        if (free >= 0) addColonist(ctx, out, free, pick.index, { type: 'idle', facing: 'down' });
        break;
      }
      default:
        break;
    }
  }
}

function neighborsFree(ctx: Ctx, i: number): number {
  const N = ctx.N, g = ctx.grid;
  for (const j of [i + N, i + 1, i - 1, i - N, i + N + 1, i + N - 1]) {
    if (j >= 0 && j < g.n && g.t[j] === T.FLOOR && !g.occupied[j] && !g.blocked[j]) return j;
  }
  return -1;
}

const SKINS: SkinTone[] = [0, 1, 2, 3];
const HAIRS: HairStyle[] = ['short', 'buzz', 'curly', 'long', 'bun', 'ponytail', 'braids', 'afro', 'bald', 'mohawk'];
const HAIR_COLORS = ['#2b1d16', '#4a2f1e', '#7a4a26', '#c08a4a', '#e2c27a', '#9a9aa8', '#d8d8de', '#6b1f1f', '#1d1d2b'];
const OUTFIT_COLORS = ['#556b2f', '#c4531e', '#2fb7d6', '#8a4b12', '#7a849c', '#6a3fb5', '#2f7d3a', '#c42a3c', '#d9822b'];

function addColonist(ctx: Ctx, out: Out, i: number, region: number, behavior: ColonistSpawn['behavior']): void {
  const n = out.colonists.length;
  const h = (k: number): number => hash01(n, k, ctx.seed);
  const pickA = <X>(arr: readonly X[], k: number): X => arr[Math.floor(h(k) * arr.length)]!;
  const character: CharacterOpts = {
    skin: pickA(SKINS, 1),
    hairStyle: pickA(HAIRS, 2),
    hairColor: pickA(HAIR_COLORS, 3),
    outfit: 'colonist',
    outfitColor: pickA(OUTFIT_COLORS, 4),
    build: pickA(['average', 'tall', 'broad', 'small'] as const, 5),
    accessory: pickA(['none', 'none', 'glasses', 'beard', 'cap', 'headset'] as const, 6),
  };
  const p = tileCenter(ctx.N, i);
  const sid = ctx.world.storyline.id;
  out.colonists.push({
    id: `colonist_${n}`, x: p.x, z: p.z, region, character,
    lineKey: n === 0 ? `${sid}.worried` : n === 1 ? `${sid}.hint` : `${sid}.colonist.${n}`,
    behavior,
  });
  ctx.grid.occupied[i] = 1;
}

/**
 * Building slots (3×2 tiles, door to the south) around a plaza centre, nearest first. A slot is kept only if every
 * key point (gate approaches, relay, POIs, the plaza) stays reachable from the spawn with it in place. Leaves the
 * grid unchanged.
 */
function planBuildings(ctx: Ctx, out: Out, center: number): [number, number][] {
  const { grid, rng, world } = ctx;
  const N = ctx.N;
  const cc = center % N, cr = (center - cc) / N;
  const want = world.population.humans > 0 ? rng.int(2, 4) : rng.int(1, 3);
  const keys: number[] = [out.relayTile + N, ...ctx.gates.map((g) => g.useTile), ...ctx.gates.map((g) => g.farTile)];
  for (const p of out.pois) keys.push(tileOf(N, p));
  const spawnTile = tileOf(N, out.spawn);
  const slots: [number, number][] = [];
  for (let dr = -6; dr <= 5; dr++) for (let dc = -7; dc <= 5; dc++) if (Math.abs(dc + 1) + Math.abs(dr) >= 3) slots.push([dc, dr]);
  slots.sort((a, b) => Math.hypot(a[0] + 1, a[1] * 1.3) - Math.hypot(b[0] + 1, b[1] * 1.3) + (hash01(a[0], a[1], ctx.seed) - hash01(b[0], b[1], ctx.seed)) * 1.5);
  const taken: [number, number][] = [];
  let checks = 0;
  const setBlock = (c0: number, r0: number, v: number): void => {
    for (let r = r0; r <= r0 + 1; r++) for (let c = c0; c <= c0 + 2; c++) grid.blocked[r * N + c] = v;
  };
  for (const [dc, dr] of slots) {
    if (taken.length >= want) break;
    const c0 = cc + dc, r0 = cr + dr;
    if (taken.some(([tc, tr]) => c0 < tc + 4 && tc < c0 + 4 && r0 < tr + 3 && tr < r0 + 3)) continue;
    let ok = true;
    for (let r = r0; r <= r0 + 2 && ok; r++) for (let c = c0; c <= c0 + 2 && ok; c++) {
      const i = r * N + c;
      if (!grid.in(c, r) || grid.t[i] !== T.FLOOR || grid.reserved[i] || grid.occupied[i] || grid.blocked[i] || grid.protect[i] || grid.deco[i] === D.PAD) ok = false;
    }
    if (!ok || (r0 <= cr && cr <= r0 + 2 && c0 <= cc && cc <= c0 + 2)) continue;
    if (++checks > 14) break;
    setBlock(c0, r0, 1);
    const reach = grid.bfs([spawnTile], (i) => (grid.t[i] === T.GATE ? true : grid.blocked[i] ? false : undefined));
    const keysOk = reach[center]! >= 0 && keys.every((k) => k < 0 || k >= grid.n || [k, k + 1, k - 1, k + N, k - N].some((j) => j >= 0 && j < grid.n && reach[j]! >= 0));
    if (!keysOk) { setBlock(c0, r0, 0); continue; }
    taken.push([c0, r0]);
  }
  for (const [c0, r0] of taken) setBlock(c0, r0, 0);
  return taken;
}

function buildColony(ctx: Ctx, out: Out, center: number, region: number, plan: [number, number][]): void {
  const { grid, rng, world } = ctx;
  const N = ctx.N;
  const cc = center % N, cr = (center - cc) / N;
  const p = tileCenter(N, center);
  out.pois.push({ id: 'colony', kind: 'colony', x: p.x, z: p.z, region, sprite: 'prop_hab_small', label: world.storyline.title || 'Colony' });
  // Colony paving.
  for (let r = cr - 4; r <= cr + 4; r++) for (let c = cc - 5; c <= cc + 5; c++) {
    if (!grid.in(c, r)) continue;
    const i = r * N + c;
    const dd = Math.hypot((c - cc) / 5.2, (r - cr) / 4.2) + (hash01(c, r, ctx.seed) - 0.5) * 0.25;
    if (dd <= 1 && grid.t[i] === T.FLOOR && grid.deco[i] !== D.PAD && grid.deco[i] !== D.RELAY) grid.deco[i] = D.COLONY;
  }
  const lit = world.colonyType !== 'abandoned';
  plan.forEach(([c0, r0], built) => {
    const h = rng.chance(0.4) ? 3 : 2;
    out.props.push({
      type: 'building', id: `colony_bldg_${built}`, x: c0 + 1.5, z: r0 + 1, w: 3, d: 2, h,
      wall: 't_colony_wall', roof: 't_hab_roof', base: '#5b6378',
      door: { side: 's', at: 0.5, w: 1, h: 1.4, color: '#3a4256', light: lit ? '#ffb85c' : undefined },
      windows: { color: lit ? '#ffd27a' : '#2a3040', glow: lit ? 1.4 : 0, sides: ['s', 'e', 'w'], width: 0.4, spacing: 1.2 },
      roofDetail: true,
    });
    for (let r = r0; r <= r0 + 1; r++) for (let c = c0; c <= c0 + 2; c++) {
      const i = r * N + c;
      grid.occupied[i] = 1;
      grid.blocked[i] = 1;
      if (grid.deco[i] === D.COLONY) grid.deco[i] = D.NONE;
    }
    // Keep the doorstep free.
    for (let c = c0; c <= c0 + 2; c++) grid.reserved[(r0 + 2) * N + c] = 1;
  });
  const C = clearance(grid);
  // Small colony props.
  const small = world.population.humans > 0 ? ['prop_hab_small', 'prop_tent', 'prop_solar', 'prop_crate'] : ['prop_solar', 'prop_solar', 'prop_cargo_stack'];
  let placedSmall = 0;
  for (let k = 0; k < 24 && placedSmall < 3; k++) {
    const c = cc + rng.int(-5, 5), r = cr + rng.int(-4, 4);
    const i = r * N + c;
    if (!grid.in(c, r) || grid.t[i] !== T.FLOOR || grid.reserved[i] || grid.occupied[i] || grid.protect[i] || C[i]! < 2) continue;
    putProp(ctx, out, bb(rng.pick(small), c + 0.5, r + 0.5, 0.4, `colony_prop_${placedSmall}`), i, true);
    placedSmall++;
  }
  out.lights.push({ x: p.x, y: 2.5, z: p.z, color: '#ffb85c', intensity: lit ? 1.5 : 0.6, range: 9 });
  // Colonists around the plaza.
  if (world.population.humans > 0) {
    const n = Math.max(1, Math.min(5, 1 + Math.round(Math.log2(Math.max(1, world.population.humans) / 20))));
    const reach = grid.bfs([tileOf(N, out.spawn)], (i) => (grid.t[i] === T.GATE ? true : grid.blocked[i] ? false : undefined));
    let made = 0;
    for (let k = 0; k < 60 && made < n; k++) {
      const c = cc + rng.int(-4, 4), r = cr + rng.int(-3, 3);
      const i = r * N + c;
      if (!grid.in(c, r) || grid.t[i] !== T.FLOOR || grid.occupied[i] || grid.blocked[i] || grid.protect[i] || reach[i]! < 0) continue;
      addColonist(ctx, out, i, region, made === 0 ? { type: 'idle', facing: 'down' } : { type: 'wander', radius: 2.5 });
      made++;
    }
  }
}

/** Scatter non-colliding decor props of a role around tile i. */
function scatter(ctx: Ctx, out: Out, i: number, role: string, n: number, radius: number): void {
  const { grid, rng } = ctx;
  const N = ctx.N;
  const c0 = i % N, r0 = (i - c0) / N;
  for (let k = 0, made = 0; k < n * 6 && made < n; k++) {
    const c = c0 + rng.int(-radius, radius), r = r0 + rng.int(-radius, radius);
    const j = r * N + c;
    if (!grid.in(c, r) || grid.t[j] !== T.FLOOR || grid.occupied[j]) continue;
    out.props.push(bb(propId(ctx.biome, role), c + 0.5 + rng.range(-0.25, 0.25), r + 0.5 + rng.range(-0.25, 0.25), 0));
    grid.occupied[j] = 1;
    made++;
  }
}

// ───────────────────────────── path network ─────────────────────────────

/** A* (8-connected, no corner cutting) over walkable, unblocked tiles; gate cells passable when `gates`. */
function astar(ctx: Ctx, from: number, to: number, C: Uint8Array, gates: boolean): number[] | null {
  const { grid, noise } = ctx;
  const N = ctx.N;
  const pass = (i: number): boolean => (grid.t[i] === T.GATE ? gates : isWalkT(grid.t[i]!) && !grid.blocked[i]) || i === to || i === from;
  const g = new Float64Array(grid.n).fill(Infinity);
  const came = new Int32Array(grid.n).fill(-1);
  const closed = new Uint8Array(grid.n);
  const heap = new Heap();
  const tc = to % N, tr = (to - tc) / N;
  const hcost = (i: number): number => {
    const c = i % N, r = (i - c) / N;
    const dx = Math.abs(c - tc), dz = Math.abs(r - tr);
    return Math.max(dx, dz) + 0.414 * Math.min(dx, dz);
  };
  g[from] = 0;
  heap.push(from, hcost(from));
  while (heap.size) {
    const i = heap.pop();
    if (closed[i]) continue;
    closed[i] = 1;
    if (i === to) break;
    const c = i % N, r = (i - c) / N;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dc && !dr) continue;
      const c2 = c + dc, r2 = r + dr;
      if (!grid.in(c2, r2)) continue;
      const j = r2 * N + c2;
      if (closed[j] || !pass(j)) continue;
      if (dc && dr && (!pass(r * N + c2) || !pass(r2 * N + c))) continue;
      const step = (dc && dr ? 1.414 : 1) * (1 + 1.6 / (C[j]! + 0.4) + noise.value(c2 * 0.35, r2 * 0.35) * 0.5);
      const ng = g[i]! + step;
      if (ng < g[j]!) {
        g[j] = ng;
        came[j] = i;
        heap.push(j, ng + hcost(j));
      }
    }
  }
  if (came[to] === -1 && to !== from) return null;
  const path: number[] = [];
  for (let i = to; i !== -1; i = came[i]!) { path.push(i); if (i === from) break; }
  return path.reverse();
}

function reserveAround(grid: Grid, path: number[], radius: number): void {
  const N = grid.cols;
  for (const i of path) {
    const c = i % N, r = (i - c) / N;
    for (let dr = -radius; dr <= radius; dr++) for (let dc = -radius; dc <= radius; dc++) {
      if (grid.in(c + dc, r + dr)) grid.reserved[(r + dr) * N + c + dc] = 1;
    }
  }
}

export function buildPaths(ctx: Ctx, out: Out): boolean {
  const { grid, noiseB } = ctx;
  const N = ctx.N;
  const C = clearance(grid);
  const start = tileOf(N, { x: out.spawn.x, z: out.spawn.z });
  const goal = tileOf(N, out.relayInteract);
  const legs: [number, number][] = [];
  let cur = start;
  for (const gt of ctx.gates) {
    legs.push([cur, gt.useTile]);
    cur = gt.farTile;
  }
  legs.push([cur, goal]);
  const main: number[] = [];
  for (let k = 0; k < legs.length; k++) {
    const [a, b] = legs[k]!;
    const seg = astar(ctx, a, b, C, false);
    if (!seg) return false;
    if (main.length && main[main.length - 1] === seg[0]) seg.shift();
    main.push(...seg);
    if (k < ctx.gates.length) {
      // Straight across the gate band.
      const gt = ctx.gates[k]!;
      const step = gt.axis === 'x' ? gt.dir : gt.dir * N;
      for (let i = gt.useTile + step; i !== gt.farTile; i += step) main.push(i);
    }
  }
  out.path = main;
  reserveAround(grid, main, 1);
  // Draw the trail: centre line plus a noisy second lane.
  for (const i of main) {
    if (grid.t[i] !== T.FLOOR) continue;
    if (grid.deco[i] === D.NONE || grid.deco[i] === D.ALT || grid.deco[i] === D.DECO) grid.deco[i] = D.PATH;
    const c = i % N, r = (i - c) / N;
    const side = noiseB.value(c * 0.3, r * 0.3) > 0.5 ? 1 : N;
    const j = i + side;
    if (j < grid.n && grid.t[j] === T.FLOOR && (grid.deco[j] === D.NONE || grid.deco[j] === D.ALT) && noiseB.value(c * 0.7 + 9, r * 0.7) > 0.35) grid.deco[j] = D.PATH;
  }
  return true;
}

/** Multi-source Dijkstra from the main path; reserves spur routes to every target. */
export function reserveSpurs(ctx: Ctx, out: Out, targets: number[], draw: Set<number>): void {
  const { grid } = ctx;
  const N = ctx.N;
  const dist = new Float64Array(grid.n).fill(Infinity);
  const came = new Int32Array(grid.n).fill(-1);
  const heap = new Heap();
  for (const i of out.path) { dist[i] = 0; heap.push(i, 0); }
  const C = clearance(grid);
  const pass = (i: number): boolean => grid.t[i] === T.GATE || (isWalkT(grid.t[i]!) && !grid.blocked[i]);
  while (heap.size) {
    const i = heap.pop();
    const c = i % N, r = (i - c) / N;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const c2 = c + dc, r2 = r + dr;
      if (!grid.in(c2, r2)) continue;
      const j = r2 * N + c2;
      if (!pass(j)) continue;
      const nd = dist[i]! + 1 + 1.2 / (C[j]! + 0.4);
      if (nd < dist[j]!) { dist[j] = nd; came[j] = i; heap.push(j, nd); }
    }
  }
  for (const t of targets) {
    // Start from the best free neighbour if the target tile itself is blocked by its prop.
    let s = t;
    if (!pass(t)) {
      let bd = Infinity;
      for (const j of [t + 1, t - 1, t + N, t - N]) if (j >= 0 && j < grid.n && dist[j]! < bd) { bd = dist[j]!; s = j; }
    }
    const route: number[] = [];
    for (let i = s; i !== -1 && dist[i]! > 0; i = came[i]!) route.push(i);
    reserveAround(grid, route, 1);
    if (draw.has(t)) for (const i of route) if (grid.t[i] === T.FLOOR && (grid.deco[i] === D.NONE || grid.deco[i] === D.ALT || grid.deco[i] === D.DECO)) grid.deco[i] = D.PATH;
  }
}

// ───────────────────────────── gate support props ─────────────────────────────

/** Support prop kinds a gate offers (union over every solution in GATE_SOLUTIONS for its type). */
export function gatePropKinds(type: GateType, gapBiome: boolean): string[] {
  switch (type) {
    case 'chasm': return ['build_site', 'pylon'];
    case 'water': return ['build_site'];
    case 'hazard': return ['build_site'];
    case 'rubble': return ['rubble', 'vent', 'vent_exit'];
    case 'door': return ['door', 'terminal', 'keycard', 'tracks'];
    case 'power': return gapBiome ? ['lift', 'junction'] : ['door', 'junction'];
    case 'dark': return [];
    case 'storm': return ['build_site', 'storm_pylon'];
  }
}

export function placeGateProps(ctx: Ctx, out: Out): void {
  const { grid, rng } = ctx;
  const N = ctx.N;
  const gapBiome = ctx.style.barrier === 'gap';
  for (const gt of ctx.gates) {
    const list = out.gateProps[gt.index]!;
    const kinds = gatePropKinds(gt.type, gapBiome);
    const aTile = (a: number, p: number): number => (gt.axis === 'x' ? p * N + a : a * N + p);
    const P = (a: number, p: number): Point => (gt.axis === 'x' ? { x: a + 0.5, z: p + 0.5 } : { x: p + 0.5, z: a + 0.5 });
    const bandMid = (gt.lo + gt.hi) / 2;
    const useA = gt.dir > 0 ? gt.lo - 1 : gt.hi + 1;
    const farA = gt.dir > 0 ? gt.hi + 1 : gt.lo - 1;
    const id = (k: string, n = 0): string => `gate_${gt.index}_${k}${n ? '_' + n : ''}`;
    const fromUse = grid.bfs([gt.useTile], (i) => (grid.blocked[i] ? false : undefined));
    const fromFar = grid.bfs([gt.farTile], (i) => (grid.blocked[i] ? false : undefined));
    /** Free floor near (a, p) on one side of the band, preferring off-path tiles. */
    const nearFloor = (aFrom: number, side: number, maxR: number, avoidReserved: boolean): number => {
      const reachSide = side === gt.dir ? fromUse : fromFar;
      let best = -1, bd = Infinity;
      for (let da = 0; da <= maxR; da++) for (let dp = -maxR; dp <= maxR; dp++) {
        const a = aFrom - side * da;
        const p = gt.m + dp;
        if (!grid.in(gt.axis === 'x' ? a : p, gt.axis === 'x' ? p : a)) continue;
        const i = aTile(a, p);
        if (grid.t[i] !== T.FLOOR || grid.occupied[i] || grid.blocked[i] || grid.gate[i] >= 0) continue;
        if (reachSide[i]! < 0 || reachSide[i]! > maxR * 2 + 2) continue;
        if (avoidReserved && grid.reserved[i]) continue;
        if (Math.abs(dp) <= 1 && avoidReserved) continue;
        const dd = da + Math.abs(dp) * 0.7;
        if (dd < bd) { bd = dd; best = i; }
      }
      return best;
    };
    /** Wall tile flanking the corridor near axis position a (for vents and terminals set into the rock). */
    const flank = (a: number): Point | null => {
      for (const sgn of rng.chance(0.5) ? [1, -1] : [-1, 1]) {
        const p = gt.m + sgn * 2;
        const i = aTile(a, p);
        if (grid.t[i] === T.CLIFF) {
          const q = P(a, p);
          // Stand against the wall face, on the corridor side.
          return gt.axis === 'x' ? { x: q.x, z: q.z - sgn * 0.6 } : { x: q.x - sgn * 0.6, z: q.z };
        }
      }
      return null;
    };
    const side = gt.dir; // +1: near side is lower axis coordinate
    for (const kind of kinds) {
      const sprite = GATE_PROP_SPRITE[kind]!;
      switch (kind) {
        case 'build_site': {
          list.push({ kind, x: gt.use.x, z: gt.use.z });
          break;
        }
        case 'door': {
          const ctr = gt.axis === 'x' ? { x: bandMid + 0.5, z: gt.m + 0.5 } : { x: gt.m + 0.5, z: bandMid + 0.5 };
          list.push({ kind, x: ctr.x, z: ctr.z });
          break;
        }
        case 'lift': {
          list.push({ kind, x: gt.use.x, z: gt.use.z });
          break;
        }
        case 'rubble': {
          // One chunk per band cell; the scene spawns them (dynamic props) and removes them when cleared.
          for (const i of gt.cells) { const q = tileCenter(N, i); list.push({ kind, x: q.x, z: q.z }); }
          break;
        }
        case 'vent':
        case 'vent_exit': {
          const a = kind === 'vent' ? useA - side : farA + side;
          const wall = flank(a);
          let q: Point | null = wall;
          if (!q) {
            const t = nearFloor(kind === 'vent' ? useA : farA + side * 2, kind === 'vent' ? side : -side, 4, true);
            if (t >= 0) { q = tileCenter(N, t); grid.occupied[t] = 1; }
          }
          if (!q) q = kind === 'vent' ? gt.use : gt.far;
          list.push({ kind, x: q.x, z: q.z });
          out.props.push(bb(sprite, q.x, q.z, 0, id(kind)));
          break;
        }
        case 'terminal': {
          const wall = flank(useA);
          let q: Point;
          if (wall) q = wall;
          else {
            const t = nearFloor(useA, side, 4, true);
            if (t >= 0) { q = tileCenter(N, t); grid.occupied[t] = 1; grid.blocked[t] = 1; }
            else q = gt.use;
          }
          list.push({ kind, x: q.x, z: q.z });
          const coll = !wall && (q.x !== gt.use.x || q.z !== gt.use.z);
          out.props.push(bb(sprite, q.x, q.z, coll ? 0.3 : 0, id(kind)));
          break;
        }
        case 'pylon':
        case 'junction':
        case 'storm_pylon': {
          const t = nearFloor(useA, side, 5, true);
          let q: Point;
          let coll = false;
          if (t >= 0) { q = tileCenter(N, t); grid.occupied[t] = 1; grid.blocked[t] = 1; coll = true; }
          else q = flank(useA) ?? gt.use;
          list.push({ kind, x: q.x, z: q.z });
          // The pylon topples (Demolish), so the scene spawns it as a dynamic prop; its tile stays reserved here.
          if (kind !== 'pylon') out.props.push(bb(sprite, q.x, q.z, coll ? 0.35 : 0, id(kind)));
          break;
        }
        case 'keycard':
        case 'tracks':
          break; // placed together below
        default:
          break;
      }
    }
    if (kinds.includes('keycard')) placeKeycard(ctx, out, gt, list);
  }
}

/** Keycard somewhere already reachable before this door (prefer its own region, far from the door). */
function placeKeycard(ctx: Ctx, out: Out, gt: GateBuild, list: { kind: string; x: number; z: number }[]): void {
  const { grid, rng } = ctx;
  const N = ctx.N;
  const stage = gt.index;
  const regionOk = new Set(ctx.regions.filter((r) => r.stage === stage && r.kind !== 'relay').map((r) => r.index));
  // Distances from the door's near side, gates closed (so only reachable tiles count).
  const dist = grid.bfs([gt.useTile], (i) => (grid.blocked[i] ? false : undefined));
  let best = -1, bs = -Infinity;
  for (let i = 0; i < grid.n; i++) {
    if (dist[i]! < 0 || grid.t[i] !== T.FLOOR || grid.occupied[i] || grid.deco[i] === D.PAD) continue;
    if (!regionOk.has(grid.region[i]!)) continue;
    const s = Math.min(dist[i]!, 22) + rng.next() * 6 - (grid.reserved[i] ? 2 : 0);
    if (s > bs) { bs = s; best = i; }
  }
  if (best < 0) best = gt.useTile;
  const kp = tileCenter(N, best);
  list.push({ kind: 'keycard', x: kp.x, z: kp.z });
  grid.occupied[best] = 1;
  // Footprint trail from the keycard back toward the door (every other tile).
  const C = clearance(grid);
  const trail = astar(ctx, best, gt.useTile, C, false) ?? [];
  for (let k = 1; k < trail.length - 1 && k < 60; k += 2) {
    const p = tileCenter(N, trail[k]!);
    list.push({ kind: 'tracks', x: p.x, z: p.z });
  }
  if (trail.length < 3) list.push({ kind: 'tracks', x: gt.use.x, z: gt.use.z });
}

// ───────────────────────────── decor props ─────────────────────────────

export function placeDecor(ctx: Ctx, out: Out): void {
  const { grid, rng, style, noise, biome } = ctx;
  const N = ctx.N;
  const C = clearance(grid);
  const wallD = grid.distanceTo((i) => !isWalkT(grid.t[i]!) && grid.t[i] !== T.GATE, 4);
  const free: number[] = [];
  for (let i = 0; i < grid.n; i++) {
    if (grid.t[i] !== T.FLOOR || grid.region[i]! < 0) continue;
    const dk = grid.deco[i];
    if (dk === D.PAD || dk === D.PADLAMP || dk === D.RELAY || dk === D.COLONY || dk === D.WALKWAY || dk === D.PATH) continue;
    free.push(i);
  }
  const area = free.length;
  const grove = (i: number): number => {
    const c = i % N, r = (i - c) / N;
    return noise.fbm(c * 0.11 + 100, r * 0.11 - 50, 2);
  };
  const pickSprite = (role: 'big' | 'small' | 'plant' | 'cluster' | 'debris' | 'light'): string => {
    const ex = (style.extras as Record<string, string[] | undefined>)[role];
    if (ex && ex.length && rng.chance(0.35)) return rng.pick(ex);
    return propId(biome, role);
  };
  const nearCollider = (i: number, r: number): boolean => {
    const c = i % N, rr = (i - c) / N;
    for (let dr = -r; dr <= r; dr++) for (let dc = -r; dc <= r; dc++) {
      if (!grid.in(c + dc, rr + dr)) continue;
      if (grid.blocked[(rr + dr) * N + c + dc]) return true;
    }
    return false;
  };
  // Big props (trees, boulders, crystal spires): hug walls and gather in groves.
  {
    const target = Math.round((area / 100) * style.props.big);
    const cands = free.filter((i) => !grid.reserved[i] && !grid.occupied[i])
      .map((i) => ({ i, s: grove(i) * 1.6 + (wallD[i] === 1 ? 0.55 : wallD[i] === 2 ? 0.2 : 0) + rng.next() * 0.5 }))
      .sort((a, b) => b.s - a.s);
    let made = 0;
    for (const { i } of cands) {
      if (made >= target) break;
      if (grid.occupied[i] || nearCollider(i, 1)) continue;
      const p = tileCenter(N, i);
      out.props.push({ type: 'extrude', sprite: pickSprite('big'), x: p.x + rng.range(-0.08, 0.08), z: p.z + rng.range(-0.08, 0.08), depth: 4, radius: 0.4 });
      grid.occupied[i] = 1;
      grid.blocked[i] = 1;
      made++;
    }
  }
  // Small props (rocks, shrubs): collidable, scattered.
  {
    const target = Math.round((area / 100) * style.props.small);
    const cands = rng.shuffle(free.filter((i) => !grid.reserved[i] && !grid.occupied[i]));
    let made = 0;
    for (const i of cands) {
      if (made >= target) break;
      if (grid.occupied[i] || nearCollider(i, 0) || hash01(i, 3, ctx.seed) > 0.5 + grove(i) * 0.4) continue;
      const p = tileCenter(N, i);
      out.props.push(bb(pickSprite('small'), p.x + rng.range(-0.15, 0.15), p.z + rng.range(-0.15, 0.15), 0.3));
      grid.occupied[i] = 1;
      grid.blocked[i] = 1;
      made++;
    }
  }
  // Plants and clusters: no collision; may sit beside paths but never on the trail.
  for (const role of ['plant', 'cluster'] as const) {
    const target = Math.round((area / 100) * style.props[role]);
    const cands = free.filter((i) => !grid.occupied[i])
      .map((i) => ({ i, s: (role === 'plant' ? grove(i) * 1.4 : (wallD[i] === 1 ? 0.8 : 0)) + rng.next() }))
      .sort((a, b) => b.s - a.s);
    let made = 0;
    for (const { i } of cands) {
      if (made >= target) break;
      if (grid.occupied[i]) continue;
      const p = tileCenter(N, i);
      out.props.push(bb(pickSprite(role), p.x + rng.range(-0.3, 0.3), p.z + rng.range(-0.3, 0.3), 0));
      grid.occupied[i] = 1;
      made++;
    }
  }
  // Light posts along the main trail and around the landing pad (emissive sprites, no point light).
  {
    let since = 6;
    for (const i of out.path) {
      if (++since < 13) continue;
      const c = i % N, r = (i - c) / N;
      for (const j of [i + 2, i - 2, i + 2 * N, i - 2 * N]) {
        if (j < 0 || j >= grid.n) continue;
        const c2 = j % N, r2 = (j - c2) / N;
        if (Math.abs(c2 - c) > 2 || Math.abs(r2 - r) > 2) continue;
        if (grid.t[j] !== T.FLOOR || grid.occupied[j] || grid.deco[j] === D.PATH || grid.gate[j] >= 0) continue;
        const p = tileCenter(N, j);
        out.props.push(bb(pickSprite('light'), p.x, p.z, 0));
        grid.occupied[j] = 1;
        since = 0;
        break;
      }
    }
  }
  // Props on cliff tops (trees on plateaus read beautifully in the tilted view).
  {
    const near = grid.distanceTo((i) => isWalkT(grid.t[i]!), 4);
    const tops: number[] = [];
    for (let i = 0; i < grid.n; i++) if (grid.t[i] === T.CLIFF && near[i]! <= 3 && near[i]! >= 1) tops.push(i);
    const target = Math.round((tops.length / 100) * style.cliffTop);
    let made = 0;
    for (const i of rng.shuffle(tops)) {
      if (made >= target) break;
      if (grid.occupied[i]) continue;
      const p = tileCenter(N, i);
      const big = rng.chance(0.55);
      const def: PropDef = big
        ? { type: 'extrude', sprite: pickSprite('big'), x: p.x, z: p.z, depth: 4, y: grid.h[i]!, collide: false }
        : bb(pickSprite(rng.chance(0.5) ? 'plant' : 'small'), p.x, p.z, 0, undefined, grid.h[i]!);
      out.props.push(def);
      grid.occupied[i] = 1;
      made++;
    }
  }
  // Debris near gates.
  for (const gt of ctx.gates) scatter(ctx, out, gt.useTile, 'debris', 2, 3);
}

// ───────────────────────────── enemies ─────────────────────────────

const MIN_D: Readonly<Record<EnemyId, number>> = {
  crawler: 1, drone: 1, sentinel: 2, brute: 3, swarmling: 2, seeder: 5, warden_node: 99, raider: 1, grazer: 1, stalker: 1, glider: 2,
};
const WILD: readonly EnemyId[] = ['grazer', 'stalker', 'glider'];

export function enemyWeights(ctx: Ctx): Partial<Record<EnemyId, number>> {
  const { world, style } = ctx;
  const d = world.difficulty;
  let w: Partial<Record<EnemyId, number>>;
  switch (world.conflict) {
    case 'hushed_machines': w = { crawler: 4, drone: 3, swarmling: 2, sentinel: 2, brute: 1.5 }; break;
    case 'raiders': w = { raider: 6, crawler: 1, drone: 1 }; break;
    case 'wildlife': w = { grazer: 3, stalker: 3, glider: 2, crawler: 1 }; break;
    case 'storm_season': w = { drone: 3, crawler: 2, glider: 1.5, sentinel: 1 }; break;
    default: w = { crawler: 3, drone: 2, swarmling: 1, sentinel: 1, brute: 1, grazer: 0.6, stalker: 0.6 }; break;
  }
  if (!style.living) { for (const k of ['grazer', 'stalker'] as const) delete w[k]; if (ctx.biome !== 'gas') delete w.glider; }
  if (d >= 5 && world.sector >= 3) w.seeder = 1;
  for (const k of Object.keys(w) as EnemyId[]) if (MIN_D[k] > d || !ENEMY_IDS.includes(k)) delete w[k];
  return w;
}

export function placeEnemies(ctx: Ctx, out: Out): void {
  const { grid, rng, world } = ctx;
  const N = ctx.N;
  const d = world.difficulty;
  const weights = enemyWeights(ctx);
  const ids = Object.keys(weights) as EnemyId[];
  const hostile = ids.filter((k) => k !== 'grazer');
  const pickId = (pool: readonly EnemyId[]): EnemyId => rng.weighted(pool, (k) => weights[k] ?? 0) ?? 'crawler';
  const cap = 4 + 4 * d;
  const spawnTile = tileOf(N, out.spawn);
  const fromSpawn = grid.bfs([spawnTile], (i) => (grid.t[i] === T.GATE ? true : undefined));
  const okTile = (i: number): boolean =>
    i >= 0 && i < grid.n && grid.t[i] === T.FLOOR && !grid.blocked[i] && grid.region[i]! > 0 && ctx.regions[grid.region[i]!]?.kind !== 'landing' &&
    (fromSpawn[i]! < 0 || fromSpawn[i]! > 10) && grid.deco[i] !== D.PAD && !taken.has(i) &&
    Math.hypot((i % N) + 0.5 - out.spawn.x, Math.floor(i / N) + 0.5 - out.spawn.z) > 9;
  const taken = new Set<number>();
  const add = (id: EnemyId, i: number, group: string, patrol?: Point[]): boolean => {
    if (out.enemies.length >= cap || !okTile(i)) return false;
    const p = tileCenter(N, i);
    taken.add(i);
    out.enemies.push(patrol ? { id, x: p.x, z: p.z, group, patrol } : { id, x: p.x, z: p.z, group });
    return true;
  };
  const around = (center: number, r: number, n: number, group: string, pool: readonly EnemyId[]): void => {
    const c0 = center % N, r0 = (center - c0) / N;
    let made = 0;
    for (let k = 0; k < n * 12 && made < n; k++) {
      const c = c0 + rng.int(-r, r), rr = r0 + rng.int(-r, r);
      if (!grid.in(c, rr)) continue;
      const id = pickId(pool);
      if (add(id, rr * N + c, group)) made++;
    }
  };
  // Nest groups.
  for (const poi of out.pois.filter((p) => p.kind === 'nest')) {
    const size = Math.min(6, 2 + Math.floor(d / 2) + rng.int(0, 1));
    const pool = hostile.filter((k) => k !== 'raider' && !WILD.includes(k));
    around(tileOf(N, poi), 3, size, poi.group!, pool.length ? pool : hostile);
  }
  // Relay guards.
  const raidersOnly = world.conflict === 'raiders' && hostile.includes('raider') ? (['raider'] as EnemyId[]) : null;
  const relayPool = raidersOnly ?? hostile.filter((k) => !WILD.includes(k));
  around(out.relayTile, 5, 1 + Math.floor(d / 2), 'relay', relayPool.length ? relayPool : hostile);
  // Gate guards on the far side.
  for (const gt of ctx.gates) {
    if (d < 2 || !rng.chance(0.55)) continue;
    const pool = hostile.includes('sentinel') ? (['sentinel'] as EnemyId[]) : hostile;
    const step = gt.axis === 'x' ? gt.dir : gt.dir * N;
    around(gt.farTile + step * 3, 2, 1, `guard_${gt.index}`, pool);
  }
  // Patrols along the trail in each region past the landing zone.
  const byRegion = new Map<number, number[]>();
  for (const i of out.path) {
    const r = grid.region[i]!;
    if (r <= 0) continue;
    (byRegion.get(r) ?? byRegion.set(r, []).get(r)!).push(i);
  }
  let pn = 0;
  for (const [r, tiles] of byRegion) {
    if (ctx.regions[r]!.kind === 'landing' || tiles.length < 8) continue;
    const size = 1 + Math.floor((d - 1) / 2);
    const pts = [tiles[Math.floor(tiles.length * 0.2)]!, tiles[Math.floor(tiles.length * 0.5)]!, tiles[Math.floor(tiles.length * 0.8)]!];
    const patrol = pts.map((i) => tileCenter(N, i));
    const group = `patrol_${pn++}`;
    let made = 0;
    for (const i of pts) {
      if (made >= size) break;
      for (const j of [i, i + 1, i - 1, i + N, i - N]) if (add(pickId(raidersOnly ?? hostile), j, group, patrol)) { made++; break; }
    }
  }
  // Grazing herds in side regions.
  if (weights.grazer) {
    let hn = 0;
    for (const reg of ctx.regions.filter((r) => r.kind === 'side')) {
      if (!rng.chance(0.5)) continue;
      const tiles = regionTiles(grid, reg.index);
      if (!tiles.length) continue;
      around(rng.pick(tiles), 3, rng.int(2, 3), `herd_${hn++}`, ['grazer']);
    }
  }
}

// ───────────────────────────── zones ─────────────────────────────

function zoneRects(grid: Grid, inSet: (i: number) => boolean): [number, number, number, number][] {
  return coverRects(grid.cols, grid.rows, (c, r) => inSet(r * grid.cols + c));
}

export function placeZones(ctx: Ctx, out: Out): void {
  const { grid, rng, world, noise } = ctx;
  const N = ctx.N;
  let zn = 0;
  // `ambient`: a mood patch with no gate in front of it (nothing the player solves lifts it; the relay does).
  const regionZone = (kind: 'dark' | 'storm', r: number, ambient: boolean): void => {
    const rects = zoneRects(grid, (i) => grid.region[i] === r && isWalkT(grid.t[i]!));
    if (!rects.length) return;
    out.zones.push(ambient ? { id: `${kind}_${zn++}`, kind, region: r, rects, ambient: true } : { id: `${kind}_${zn++}`, kind, region: r, rects });
    out.regionFlags[r]![kind] = true;
  };
  for (const gt of ctx.gates) {
    if (gt.type === 'dark') regionZone('dark', gt.edge.b, false);
    if (gt.type === 'storm') regionZone('storm', gt.edge.b, false);
  }
  const sides = ctx.regions.filter((r) => r.kind === 'side' && r.stage > 0);
  if (world.conflict === 'storm_season') for (const s of rng.shuffle(sides.slice()).slice(0, 2)) if (!out.regionFlags[s.index]!.storm) regionZone('storm', s.index, true);
  if (!world.gates.includes('dark') && sides.length && rng.chance(0.35)) {
    const s = rng.pick(sides);
    if (!out.regionFlags[s.index]!.dark) regionZone('dark', s.index, true);
  }
  // Hazard patches (walkable hazard floor) away from the landing zone and the relay.
  if (world.hazard !== 'none') {
    const relayP = tileCenter(N, out.relayTile);
    const n = 2 + (world.difficulty >= 3 ? 1 : 0);
    const C = clearance(grid);
    for (let k = 0; k < n; k++) {
      const cands: number[] = [];
      for (let i = 0; i < grid.n; i++) {
        if (grid.t[i] !== T.FLOOR || grid.region[i]! < 0) continue;
        const reg = ctx.regions[grid.region[i]!]!;
        if (reg.kind === 'landing') continue;
        const p = tileCenter(N, i);
        if (Math.hypot(p.x - relayP.x, p.z - relayP.z) < 9) continue;
        if (C[i]! < 2 || grid.deco[i] === D.PATH || grid.deco[i] === D.COLONY) continue;
        cands.push(i);
      }
      if (!cands.length) break;
      const ci = rng.pick(cands);
      const c0 = ci % N, r0 = (ci - c0) / N;
      const rad = rng.range(1.8, 3.2);
      const cells: number[] = [];
      for (let r = r0 - 4; r <= r0 + 4; r++) for (let c = c0 - 4; c <= c0 + 4; c++) {
        if (!grid.in(c, r)) continue;
        const i = r * N + c;
        if (grid.t[i] !== T.FLOOR || grid.region[i] !== grid.region[ci]) continue;
        const dk = grid.deco[i];
        if (dk === D.PATH || dk === D.PAD || dk === D.PADLAMP || dk === D.RELAY || dk === D.COLONY || dk === D.WALKWAY) continue;
        const p = tileCenter(N, i);
        if (Math.hypot(p.x - relayP.x, p.z - relayP.z) < 7) continue;
        const dd = Math.hypot(c - c0, r - r0) + (noise.value(c * 0.7, r * 0.7) - 0.5) * 1.6;
        if (dd <= rad) cells.push(i);
      }
      if (cells.length < 4) continue;
      const set = new Set(cells);
      for (const i of cells) { grid.t[i] = T.HAZF; grid.deco[i] = D.NONE; }
      out.zones.push({ id: `hazard_${zn++}`, kind: 'hazard', hazard: world.hazard, region: grid.region[ci]!, rects: zoneRects(grid, (i) => set.has(i)) });
    }
  }
}

/** Ground variety and deco tiles (cosmetic only). */
export function paintGround(ctx: Ctx): void {
  const { grid, noise, style } = ctx;
  const N = ctx.N;
  for (let i = 0; i < grid.n; i++) {
    if (grid.t[i] !== T.FLOOR || grid.deco[i] !== D.NONE) continue;
    const c = i % N, r = (i - c) / N;
    const n1 = noise.fbm(c * 0.09 + 31, r * 0.09 + 77, 3);
    if (n1 > style.altThreshold) grid.deco[i] = D.ALT;
    else if (hash01(c, r, hashInts(ctx.seed, 5)) < style.decoDensity * (0.4 + noise.value(c * 0.2, r * 0.2) * 1.4)) grid.deco[i] = D.DECO;
  }
}
