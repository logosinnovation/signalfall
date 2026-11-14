// Stage 1-2 of generation: the macro region graph and the terrain field.
//
// The map is split into a coarse g×g macro grid. The critical chain (landing → … → relay, one region per gate + 1)
// is a self-avoiding walk on that grid, side regions hang off it, spare cells either enlarge a neighbouring region
// or become wild barrier (cliff massif, lake, void). Every macro cell gets a jittered seed; tiles belong to the
// nearest seed under a domain warp (organic Voronoi). Tiles close to a seed of a DIFFERENT region become barrier,
// so regions only meet where a neck is carved: a gate on chain edges, an open pass on side edges.

import type { Biome, GateType, WorldInfo } from '../../contracts/gameplay';
import { BIOME_STYLE, type BiomeStyle } from './biomes';
import { D, Grid, T, isWalkT } from './grid';
import { Noise2, Rng, hashInts } from './rng';
import type { Point, RegionKind } from './types';

export interface RegionPlan {
  index: number;
  kind: RegionKind;
  parent: number;
  /** Gate index on the edge into this region (-1 = open). */
  gate: number;
  stage: number;
  cells: number[];
  /** Macro cell whose seed is the region's anchor (first cell). */
  anchor: number;
}

export interface EdgePlan {
  a: number; // parent region
  b: number; // child region
  ca: number; // macro cell on the parent side
  cb: number; // macro cell on the child side
  gate: number;
}

export interface GateBuild {
  index: number;
  type: GateType;
  edge: EdgePlan;
  axis: 'x' | 'z';
  /** Ascending axis range of the band and its perpendicular centre line. */
  lo: number;
  hi: number;
  m: number;
  /** +1 when the child region lies at higher axis coordinates. */
  dir: number;
  cells: number[];
  use: Point;
  far: Point;
  useTile: number;
  farTile: number;
  /** Barrier material of the edge (for flank props). */
  material: number;
}

export interface Ctx {
  world: WorldInfo;
  biome: Biome;
  style: BiomeStyle;
  rng: Rng;
  noise: Noise2;
  noiseB: Noise2;
  seed: number;
  /** Plainer, safer recipe for late attempts. */
  plain: boolean;
  N: number;
  g: number;
  cell: number;
  border: number;
  grid: Grid;
  regions: RegionPlan[];
  edges: EdgePlan[];
  /** Region per macro cell (-1 = wild). */
  cellRegion: Int16Array;
  /** Wild cell material. */
  cellFill: Uint8Array;
  seeds: Point[];
  /** Region of the nearest seed per tile (-1 wild), kept for barrier tiles too. */
  own: Int16Array;
  gates: GateBuild[];
  /** Corridor tiles of every neck (reserved for movement). */
  corridor: Uint8Array;
}

export function mapSize(difficulty: number): number {
  const d = Math.max(1, Math.min(5, Math.round(difficulty)));
  return 48 + (d - 1) * 6;
}

/** Number of side regions for a world. */
export function sideCount(world: WorldInfo): number {
  const populated = world.population.humans > 0 && world.colonyType !== 'abandoned';
  return Math.max(2, Math.min(6, 1 + Math.floor(world.difficulty / 2) + (world.hasFragment ? 1 : 0) + (populated ? 1 : 0)));
}

export function createCtx(world: WorldInfo, seed: number, plain: boolean): Ctx {
  const biome: Biome = BIOME_STYLE[world.biome] ? world.biome : 'terran';
  const style = BIOME_STYLE[biome];
  const N = mapSize(world.difficulty);
  const chainLen = Math.max(2, world.gates.length + 1);
  // Macro grid: enough cells for every region plus room to grow, cells between ~11 and ~16 tiles.
  const regionsWanted = chainLen + sideCount(world);
  let g = Math.max(4, Math.ceil(Math.sqrt(regionsWanted * 1.8)), Math.ceil((N - 4) / 16));
  g = Math.min(g, Math.floor((N - 4) / 10));
  while (g * g < chainLen + 4 && g < 9) g++;
  const border = 2;
  const cell = (N - border * 2) / g;
  const rng = new Rng(seed);
  return {
    world, biome, style, rng, seed, plain, N, g, cell, border,
    noise: new Noise2(hashInts(seed, 11)),
    noiseB: new Noise2(hashInts(seed, 23)),
    grid: new Grid(N, N),
    regions: [], edges: [],
    cellRegion: new Int16Array(g * g).fill(-1),
    cellFill: new Uint8Array(g * g),
    seeds: [],
    own: new Int16Array(N * N).fill(-1),
    gates: [],
    corridor: new Uint8Array(N * N),
  };
}

// ───────────────────────────── macro plan ─────────────────────────────

function cellNeighbors(ctx: Ctx, c: number): number[] {
  const g = ctx.g;
  const x = c % g, y = (c - x) / g;
  const out: number[] = [];
  if (x > 0) out.push(c - 1);
  if (x < g - 1) out.push(c + 1);
  if (y > 0) out.push(c - g);
  if (y < g - 1) out.push(c + g);
  return out;
}

/** Self-avoiding walk of `len` cells (randomized DFS with backtracking). */
function walkChain(ctx: Ctx, len: number): number[] | null {
  const g = ctx.g, rng = ctx.rng;
  const starts: number[] = [];
  for (let c = 0; c < g * g; c++) {
    const x = c % g, y = (c - x) / g;
    if (x === 0 || y === 0 || x === g - 1 || y === g - 1) starts.push(c);
  }
  rng.shuffle(starts);
  const used = new Uint8Array(g * g);
  const path: number[] = [];
  let budget = 4000;
  const dfs = (c: number): boolean => {
    if (--budget < 0) return false;
    path.push(c);
    used[c] = 1;
    if (path.length === len) return true;
    const nb = rng.shuffle(cellNeighbors(ctx, c).filter((n) => !used[n]));
    // Prefer continuing straight-ish occasionally for long sweeping routes.
    for (const n of nb) if (dfs(n)) return true;
    path.pop();
    used[c] = 0;
    return false;
  };
  for (const s of starts.slice(0, 6)) {
    path.length = 0;
    used.fill(0);
    if (dfs(s)) return path.slice();
  }
  return null;
}

export function planRegions(ctx: Ctx): boolean {
  const { world, rng, g } = ctx;
  const chainLen = Math.max(2, world.gates.length + 1);
  // Several candidate chains; keep the one whose ends are farthest apart (a real journey), with a little noise.
  let best: number[] | null = null;
  let bestScore = -1;
  for (let k = 0; k < 10; k++) {
    const ch = walkChain(ctx, chainLen);
    if (!ch) continue;
    const a = ch[0]!, b = ch[ch.length - 1]!;
    const dx = Math.abs((a % g) - (b % g)), dy = Math.abs(Math.floor(a / g) - Math.floor(b / g));
    const rowsUsed = new Set(ch.map((c) => Math.floor(c / g))).size, colsUsed = new Set(ch.map((c) => c % g)).size;
    const score = dx + dy + (rowsUsed + colsUsed) * 0.6 + rng.next() * 1.5;
    if (score > bestScore) { bestScore = score; best = ch; }
  }
  if (!best) return false;

  const regions: RegionPlan[] = [];
  const edges: EdgePlan[] = [];
  const cellRegion = ctx.cellRegion;
  best.forEach((c, i) => {
    const kind: RegionKind = i === 0 ? 'landing' : i === chainLen - 1 ? 'relay' : 'path';
    const gate = i === 0 ? -1 : i - 1 < world.gates.length ? i - 1 : -1;
    regions.push({ index: i, kind, parent: i - 1, gate, stage: i === 0 ? 0 : i - 1 < world.gates.length ? i : i - 1, cells: [c], anchor: c });
    cellRegion[c] = i;
    if (i > 0) edges.push({ a: i - 1, b: i, ca: best![i - 1]!, cb: c, gate });
  });
  // Stage: number of gates passed. Chain region i sits behind gates 0..i-1 (if they exist).
  for (const r of regions) r.stage = Math.min(r.index, world.gates.length);

  // Side regions.
  const wanted = sideCount(world);
  for (let s = 0; s < wanted; s++) {
    const cands: { cell: number; parent: number; w: number }[] = [];
    for (let c = 0; c < g * g; c++) {
      if (cellRegion[c] !== -1) continue;
      for (const n of cellNeighbors(ctx, c)) {
        const r = cellRegion[n]!;
        if (r < 0) continue;
        const pr = regions[r]!;
        const w = pr.kind === 'side' ? 0.6 : pr.kind === 'landing' ? 0.8 : pr.kind === 'relay' ? 1.2 : 2;
        cands.push({ cell: c, parent: r, w });
      }
    }
    const pick = rng.weighted(cands, (x) => x.w);
    if (!pick) break;
    const idx = regions.length;
    const parent = regions[pick.parent]!;
    regions.push({ index: idx, kind: 'side', parent: pick.parent, gate: -1, stage: parent.stage, cells: [pick.cell], anchor: pick.cell });
    cellRegion[pick.cell] = idx;
    const pc = cellNeighbors(ctx, pick.cell).filter((n) => cellRegion[n] === pick.parent);
    edges.push({ a: pick.parent, b: idx, ca: rng.pick(pc), cb: pick.cell, gate: -1 });
  }

  // Spare cells: a few become wild barrier (massif, lake, void); the rest enlarge a neighbouring region so the
  // whole map is used. Smallest neighbour first keeps region sizes balanced.
  const cap = (r: RegionPlan): number => (r.kind === 'path' ? 4 : r.kind === 'side' ? 3 : r.kind === 'relay' ? 3 : 2);
  const spare = rng.shuffle(Array.from({ length: g * g }, (_, i) => i).filter((c) => cellRegion[c] === -1));
  const wildN = Math.round(g * g * (ctx.plain ? 0.08 : rng.range(0.1, 0.18)));
  const wild = new Set(spare.slice(0, wildN));
  for (let changed = true; changed;) {
    changed = false;
    for (const c of spare) {
      if (cellRegion[c] !== -1 || wild.has(c)) continue;
      const nb = cellNeighbors(ctx, c).map((n) => cellRegion[n]!).filter((r) => r >= 0 && regions[r]!.cells.length < cap(regions[r]!));
      if (nb.length === 0) continue;
      // Grow the journey first: path/relay regions before side regions, then the smallest.
      const pri = (r: number): number => (regions[r]!.kind === 'side' ? 2 : regions[r]!.kind === 'landing' ? 1 : 0);
      nb.sort((x, y) => pri(x) - pri(y) || regions[x]!.cells.length - regions[y]!.cells.length || x - y);
      const r = rng.chance(0.8) ? nb[0]! : rng.pick(nb);
      regions[r]!.cells.push(c);
      cellRegion[c] = r;
      changed = true;
    }
  }
  // Anything still unassigned (caps reached) joins its smallest neighbour unless it was chosen as wild.
  for (let changed = true; changed;) {
    changed = false;
    for (const c of spare) {
      if (cellRegion[c] !== -1 || wild.has(c)) continue;
      const nb = cellNeighbors(ctx, c).map((n) => cellRegion[n]!).filter((r) => r >= 0 && regions[r]!.kind !== 'landing');
      if (nb.length === 0) continue;
      nb.sort((x, y) => regions[x]!.cells.length - regions[y]!.cells.length || x - y);
      regions[nb[0]!]!.cells.push(c);
      cellRegion[c] = nb[0]!;
      changed = true;
    }
  }
  const st = ctx.style;
  const wildMat = (): number => {
    const k = rng.weighted(['cliff', 'liquid', 'gap'] as const, (x) => st.wild[x]) ?? 'cliff';
    return k === 'gap' ? T.GAP : k === 'liquid' ? liquidT(ctx.style) : T.CLIFF;
  };
  for (let c = 0; c < g * g; c++) if (cellRegion[c] === -1) ctx.cellFill[c] = wildMat();

  ctx.regions = regions;
  ctx.edges = edges;
  return true;
}

export function liquidT(style: BiomeStyle): number {
  return style.liquid === 'lava' ? T.LAVA : style.liquid === 'acid' ? T.ACID : T.WATER;
}

export function barrierT(style: BiomeStyle): number {
  return style.barrier === 'gap' ? T.GAP : style.barrier === 'liquid' ? liquidT(style) : T.CLIFF;
}

/** Barrier material of a gated edge. */
export function gateEdgeT(ctx: Ctx, type: GateType): number {
  const st = ctx.style;
  switch (type) {
    case 'chasm': return T.GAP;
    case 'water': return T.WATER;
    case 'hazard': return st.hazardGate === 'lava' ? T.LAVA : st.hazardGate === 'acid' ? T.ACID : T.HAZB;
    case 'power': return st.barrier === 'gap' ? T.GAP : barrierT(st);
    default: return barrierT(st);
  }
}

// ───────────────────────────── terrain field ─────────────────────────────

export function buildField(ctx: Ctx): void {
  const { grid, g, cell, border, noise, noiseB, rng, style } = ctx;
  const N = ctx.N;
  // Seeds.
  const jit = ctx.plain ? 0.08 : 0.2;
  for (let c = 0; c < g * g; c++) {
    const x = c % g, y = (c - x) / g;
    ctx.seeds.push({
      x: border + (x + 0.5 + rng.range(-jit, jit)) * cell,
      z: border + (y + 0.5 + rng.range(-jit, jit)) * cell,
    });
  }
  // Edge materials between region pairs.
  const pairMat = new Map<number, number>();
  const pairKey = (a: number, b: number): number => (a < b ? a * 1024 + b : b * 1024 + a);
  const base = barrierT(style);
  const nR = ctx.regions.length;
  for (let a = 0; a < nR; a++) for (let b = a + 1; b < nR; b++) {
    let m = base;
    if (base === T.CLIFF && !ctx.plain && rng.chance(style.riverChance)) m = liquidT(style);
    pairMat.set(pairKey(a, b), m);
  }
  for (const e of ctx.edges) {
    if (e.gate >= 0) pairMat.set(pairKey(e.a, e.b), gateEdgeT(ctx, ctx.world.gates[e.gate]!));
  }
  const warpA = ctx.plain ? 0.6 : cell * 0.28;
  const wf = ctx.plain ? 0.05 : 0.075;
  const seeds = ctx.seeds;
  const cr = ctx.cellRegion;
  const dists = new Float64Array(9);
  const near = new Int32Array(9);
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const i = r * N + c;
      const px = c + 0.5, pz = r + 0.5;
      const qx = px + (noise.fbm(px * wf, pz * wf, 3) - 0.5) * 2 * warpA;
      const qz = pz + (noiseB.fbm(px * wf + 40, pz * wf - 13, 3) - 0.5) * 2 * warpA;
      // Nearest seed among the 3×3 macro cells around the warped point (farther seeds cannot win or matter).
      const gx = Math.max(0, Math.min(g - 1, Math.floor((qx - border) / cell)));
      const gy = Math.max(0, Math.min(g - 1, Math.floor((qz - border) / cell)));
      let own = 0, best = Infinity, nn = 0;
      for (let yy = Math.max(0, gy - 1); yy <= Math.min(g - 1, gy + 1); yy++) {
        for (let xx = Math.max(0, gx - 1); xx <= Math.min(g - 1, gx + 1); xx++) {
          const s = yy * g + xx;
          const dx = qx - seeds[s]!.x, dz = qz - seeds[s]!.z;
          const d = Math.sqrt(dx * dx + dz * dz);
          near[nn] = s;
          dists[nn++] = d;
          if (d < best) { best = d; own = s; }
        }
      }
      const R = cr[own]!;
      ctx.own[i] = R;
      // Map border.
      const edgeD = Math.min(c, r, N - 1 - c, N - 1 - r);
      const borderTh = ctx.plain ? 1.5 : 1.0 + noiseB.fbm(px * 0.09 + 3, pz * 0.09 + 8, 2) * 4.2;
      if (edgeD < borderTh) { grid.t[i] = base === T.CLIFF ? T.CLIFF : base; continue; }
      if (R < 0) { grid.t[i] = ctx.cellFill[own]!; continue; }
      // Barrier near seeds of other regions.
      let mat = -1, bestRatio = 1;
      const nz = noise.value(px * 0.17 + 7, pz * 0.17 - 3);
      for (let k = 0; k < nn; k++) {
        const s = near[k]!;
        const Rs = cr[s]!;
        if (Rs === R) continue;
        const m = dists[k]! - best;
        const sm = Rs < 0 ? ctx.cellFill[s]! : pairMat.get(pairKey(R, Rs)) ?? base;
        const th = ctx.plain ? 3.2 : sm === T.CLIFF ? 2.6 + nz * 1.8 : 2.3 + nz * 1.4;
        const ratio = m / th;
        if (ratio < bestRatio) { bestRatio = ratio; mat = sm; }
      }
      if (mat >= 0) grid.t[i] = mat;
      else { grid.t[i] = T.FLOOR; grid.region[i] = R; }
    }
  }
}

// ───────────────────────────── necks and gates ─────────────────────────────

const BAND: Readonly<Record<GateType, number>> = { chasm: 2, water: 3, hazard: 3, rubble: 2, door: 1, power: 1, dark: 2, storm: 2 };

export function carveNecks(ctx: Ctx): boolean {
  const { grid, world } = ctx;
  const N = ctx.N;
  const g = ctx.g;
  for (const e of ctx.edges) {
    const sa = ctx.seeds[e.ca]!, sb = ctx.seeds[e.cb]!;
    const axis: 'x' | 'z' = Math.abs((e.ca % g) - (e.cb % g)) === 1 ? 'x' : 'z';
    const A = axis === 'x' ? sa.x : sa.z, B = axis === 'x' ? sb.x : sb.z;
    const pA = axis === 'x' ? sa.z : sa.x, pB = axis === 'x' ? sb.z : sb.x;
    const m = Math.max(3, Math.min(N - 4, Math.floor((pA + pB) / 2)));
    const a0 = Math.floor(Math.min(A, B)), a1 = Math.floor(Math.max(A, B));
    const dir = B > A ? 1 : -1;
    const tile = (a: number, p: number): number => (axis === 'x' ? p * N + a : a * N + p);
    // Barrier run along the crossing.
    let n0 = -1, n1 = -1;
    const wasBarrier = new Map<number, number>();
    for (let a = a0; a <= a1; a++) {
      let bar = false;
      for (let p = m - 1; p <= m + 1; p++) {
        const i = tile(a, p);
        if (!isWalkT(grid.t[i]!)) { bar = true; wasBarrier.set(i, grid.t[i]!); }
      }
      if (bar) { if (n0 < 0) n0 = a; n1 = a; }
    }
    if (n0 < 0) return false; // regions touch without a barrier: reject this attempt
    const mid = (n0 + n1) / 2;
    // Carve the crossing (width 3) and the two perpendicular legs to the seeds.
    const carve = (i: number, region: number): void => {
      const prev = grid.t[i]!;
      if (prev === T.GATE) return; // never reopen an earlier gate band
      if (!isWalkT(prev)) {
        grid.t[i] = T.FLOOR;
        if (ctx.style.barrier === 'gap') grid.deco[i] = D.WALKWAY;
        else if (prev !== T.CLIFF) grid.deco[i] = D.PATH;
      }
      if (grid.region[i] < 0) grid.region[i] = region;
      grid.protect[i] = 1;
      ctx.corridor[i] = 1;
    };
    const crossing = new Map<number, number>();
    for (let a = a0; a <= a1; a++) {
      const sideA = dir > 0 ? a < mid : a > mid;
      for (let p = m - 1; p <= m + 1; p++) {
        const i = tile(a, p);
        carve(i, sideA ? e.a : e.b);
        grid.region[i] = sideA ? e.a : e.b;
        crossing.set(i, sideA ? e.a : e.b);
      }
    }
    const leg = (aAt: number, pFrom: number, region: number): void => {
      const aa = Math.floor(aAt);
      const p0 = Math.min(Math.floor(pFrom), m), p1 = Math.max(Math.floor(pFrom), m);
      for (let p = p0; p <= p1; p++) for (let a = aa - 1; a <= aa + 1; a++) {
        if (a < 1 || a > N - 2 || p < 1 || p > N - 2) continue;
        carve(tile(a, p), region);
      }
    };
    leg(A, pA, e.a);
    leg(B, pB, e.b);

    // Seal the crossing: a carved tile may only touch floor of its own side (gated) or of the two joined regions
    // (open pass). Diagonal boundaries otherwise leak around the band.
    const sealMat = e.gate >= 0 ? gateEdgeT(ctx, world.gates[e.gate]!) : barrierT(ctx.style);
    const seal = (): void => {
      for (const [i, label] of crossing) {
        if (grid.t[i] === T.GATE) continue;
        const c = i % N, r = (i - c) / N;
        const nbs = [c > 0 ? i - 1 : -1, c < N - 1 ? i + 1 : -1, r > 0 ? i - N : -1, r < N - 1 ? i + N : -1];
        for (const j of nbs) {
          if (j < 0 || crossing.has(j) || !isWalkT(grid.t[j]!)) continue;
          const rj = grid.region[j]!;
          const ok = e.gate >= 0 ? rj === label : rj === e.a || rj === e.b;
          if (ok || rj < 0 || grid.protect[j]) continue;
          grid.t[j] = sealMat;
          grid.region[j] = -1;
          grid.deco[j] = D.NONE;
        }
      }
    };
    if (e.gate < 0) { seal(); continue; }
    const type = world.gates[e.gate]!;
    const t = BAND[type];
    const c = Math.round(mid);
    const lo = c - Math.floor((t - 1) / 2);
    const hi = lo + t - 1;
    const cells: number[] = [];
    for (let a = lo; a <= hi; a++) for (let p = m - 1; p <= m + 1; p++) {
      const i = tile(a, p);
      grid.t[i] = T.GATE;
      grid.gate[i] = e.gate;
      grid.region[i] = -1;
      grid.deco[i] = D.NONE;
      cells.push(i);
    }
    // Relabel the crossing by side of the band before sealing.
    for (const [i] of crossing) {
      if (grid.t[i] === T.GATE) continue;
      const c = i % N, r = (i - c) / N;
      const a = axis === 'x' ? c : r;
      const lab = (dir > 0 ? a < lo : a > hi) ? e.a : e.b;
      crossing.set(i, lab);
      grid.region[i] = lab;
    }
    seal();
    const material = gateEdgeT(ctx, type);
    // Liquid and void gates read better when the band is a little wider than the path (no sharp corridor walls).
    if (material !== T.CLIFF && !ctx.plain) {
      for (let a = lo; a <= hi; a++) for (const p of [m - 2, m + 2]) {
        const i = tile(a, p);
        if (!isWalkT(grid.t[i]!) && grid.t[i] !== T.GATE) grid.t[i] = material;
      }
    }
    const useA = dir > 0 ? lo - 1 : hi + 1;
    const farA = dir > 0 ? hi + 1 : lo - 1;
    const useTile = tile(useA, m), farTile = tile(farA, m);
    const pt = (a: number): Point => (axis === 'x' ? { x: a + 0.5, z: m + 0.5 } : { x: m + 0.5, z: a + 0.5 });
    ctx.gates.push({
      index: e.gate, type, edge: e, axis, lo, hi, m, dir, cells,
      use: pt(useA), far: pt(farA), useTile, farTile, material,
    });
  }
  ctx.gates.sort((x, y) => x.index - y.index);
  return true;
}

// ───────────────────────────── interior obstacles and cleanup ─────────────────────────────

export function addObstacles(ctx: Ctx): void {
  if (ctx.plain) return;
  const { grid, rng, style, noise } = ctx;
  const N = ctx.N;
  const clear = grid.distanceTo((i) => !isWalkT(grid.t[i]!), 8);
  const prot = grid.distanceTo((i) => grid.protect[i] === 1, 4);
  for (const reg of ctx.regions) {
    const tiles: number[] = [];
    for (let i = 0; i < grid.n; i++) if (grid.region[i] === reg.index && isWalkT(grid.t[i]!)) tiles.push(i);
    const area = tiles.length;
    if (area < 50) continue;
    const blobs: { kind: number; n: number }[] = [
      { kind: T.CLIFF, n: Math.round((area / 100) * style.outcrops * rng.range(0.6, 1.4)) },
      { kind: style.barrier === 'gap' ? T.CLIFF : liquidT(style), n: Math.round((area / 100) * style.ponds * rng.range(0.5, 1.5)) },
    ];
    for (const b of blobs) {
      for (let k = 0; k < b.n; k++) {
        const cand = tiles.filter((i) => clear[i]! >= 3 && prot[i]! >= 3 && isWalkT(grid.t[i]!));
        if (cand.length === 0) break;
        const ci = rng.pick(cand);
        const cc = ci % N, rr = (ci - cc) / N;
        const rad = b.kind === T.CLIFF ? rng.range(1.0, 2.2) : rng.range(1.2, 2.6);
        const R = Math.ceil(rad) + 1;
        for (let dr = -R; dr <= R; dr++) for (let dc = -R; dc <= R; dc++) {
          const c2 = cc + dc, r2 = rr + dr;
          if (!grid.in(c2, r2)) continue;
          const j = r2 * N + c2;
          if (prot[j]! < 2 || !isWalkT(grid.t[j]!)) continue;
          const d = Math.sqrt(dc * dc + dr * dr) + (noise.value(c2 * 0.6, r2 * 0.6) - 0.5) * 1.2;
          if (d <= rad) { grid.t[j] = b.kind; grid.region[j] = -1; grid.deco[j] = D.NONE; }
        }
      }
    }
  }
}

/** Fill every walkable tile not connected to the landing anchor (gates counted as open) with barrier. */
export function fillPockets(ctx: Ctx): boolean {
  const { grid } = ctx;
  const land = ctx.regions[0]!;
  const s = ctx.seeds[land.anchor]!;
  let start = -1;
  // nearest walkable landing tile to the anchor seed
  let bd = Infinity;
  for (let i = 0; i < grid.n; i++) {
    if (grid.region[i] !== 0 || !isWalkT(grid.t[i]!)) continue;
    const c = i % ctx.N, r = (i - c) / ctx.N;
    const d = (c + 0.5 - s.x) ** 2 + (r + 0.5 - s.z) ** 2;
    if (d < bd) { bd = d; start = i; }
  }
  if (start < 0) return false;
  const dist = grid.bfs([start], (i) => (grid.t[i] === T.GATE ? true : undefined));
  const fill = barrierT(ctx.style);
  for (let i = 0; i < grid.n; i++) {
    if (isWalkT(grid.t[i]!) && dist[i]! < 0) {
      grid.t[i] = fill === T.GAP ? T.GAP : fill;
      grid.region[i] = -1;
      grid.deco[i] = D.NONE;
    }
  }
  // Every region must keep some floor.
  const count = new Int32Array(ctx.regions.length);
  for (let i = 0; i < grid.n; i++) if (grid.region[i]! >= 0 && isWalkT(grid.t[i]!)) count[grid.region[i]!]!++;
  for (let r = 0; r < ctx.regions.length; r++) if (count[r]! < 12) return false;
  return true;
}

/** Cliff heights: h1 at the rim, h2 inside large masses. */
export function cliffHeights(ctx: Ctx): void {
  const { grid, noiseB } = ctx;
  const N = ctx.N;
  const d = grid.distanceTo((i) => grid.t[i] !== T.CLIFF, 4);
  for (let i = 0; i < grid.n; i++) {
    if (grid.t[i] !== T.CLIFF) continue;
    const c = i % N, r = (i - c) / N;
    grid.h[i] = d[i]! >= 2 && noiseB.value(c * 0.23 + 5, r * 0.23) > 0.28 ? 2 : 1;
  }
}

export function tileCenter(N: number, i: number): Point {
  const c = i % N;
  return { x: c + 0.5, z: (i - c) / N + 0.5 };
}
