// Map layout: world positions (Poisson-disc dart throwing per sector band) and jump lanes.
// All coordinates are rounded to integers on creation and every later comparison uses exact integer math,
// so the topology cannot drift between JS engines. No trigonometry anywhere.

import type { SectorId } from '../../contracts/gameplay';
import { MAP, SECTOR_COUNTS, SECTOR_EDGES, WORLD, WORLD_COUNT, LIGHTHOUSES, radius2, sectorOfPoint } from './constants';
import { Rand, mix } from './rng';

export interface LayoutPoint {
  x: number;
  y: number;
  sector: SectorId;
}

/** Cantor's Deep sits at the far east end of The Quiet. */
const CANTOR_POS = { x: 1118, y: -8 };

/**
 * Where each Lighthouse wants to be (map space). Mireth and Kessler's Drift sit in the Lantern Belt, Pyre and
 * Verdance in the Driftlands, Ashfall in the Far Shoals: spread around the hub, leaning toward the far end.
 */
const LIGHTHOUSE_TARGETS: readonly { x: number; y: number; sector: SectorId }[] = [
  { x: 330, y: -250, sector: 1 }, // Mireth
  { x: 300, y: 250, sector: 1 }, // Kessler's Drift
  { x: 700, y: -200, sector: 2 }, // Pyre
  { x: 640, y: 270, sector: 2 }, // Verdance
  { x: 880, y: 20, sector: 3 }, // Ashfall
];

const BAND_MARGIN = 0.018;
/** Share (of 256) of non-relative-neighbour Gabriel edges that survive as extra loops. */
const LOOP_KEEP = 90;

function dist2(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

/** Diamond pseudo-angle in [0, 4): monotone in the true angle, no trig. */
function pseudoAngle(x: number, y: number): number {
  const d = Math.abs(x) + Math.abs(y);
  if (d === 0) return 0;
  const p = x / d;
  return y < 0 ? 3 + p : 1 - p;
}

/** Sample the points of every sector band, then assign fixed indices. Returns 500 points indexed by world. */
export function layoutPoints(seed: number): LayoutPoint[] {
  const rng = new Rand(mix(seed, 0xa11ce));
  const placed: LayoutPoint[] = [];
  const CELL = 48;
  const grid = new Map<number, number[]>();
  const key = (cx: number, cy: number): number => (cx + 100) * 1000 + (cy + 100);
  const add = (p: LayoutPoint): void => {
    const k = key(Math.floor(p.x / CELL), Math.floor(p.y / CELL));
    const bucket = grid.get(k);
    if (bucket) bucket.push(placed.length);
    else grid.set(k, [placed.length]);
    placed.push(p);
  };
  const tooClose = (x: number, y: number, dmin2: number): boolean => {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    const reach = Math.ceil(Math.sqrt(dmin2) / CELL);
    for (let gx = cx - reach; gx <= cx + reach; gx++) {
      for (let gy = cy - reach; gy <= cy + reach; gy++) {
        const bucket = grid.get(key(gx, gy));
        if (!bucket) continue;
        for (const i of bucket) {
          const q = placed[i]!;
          const dx = q.x - x;
          const dy = q.y - y;
          if (dx * dx + dy * dy < dmin2) return true;
        }
      }
    }
    return false;
  };

  add({ x: 0, y: 0, sector: 0 }); // Nova Galactica
  add({ x: CANTOR_POS.x, y: CANTOR_POS.y, sector: 4 }); // Cantor's Deep

  for (let s = 0; s < 5; s++) {
    const inner = s === 0 ? 0 : SECTOR_EDGES[s - 1]! + BAND_MARGIN;
    const outer = s === 4 ? 0.965 : SECTOR_EDGES[s]! - BAND_MARGIN;
    const inner2 = inner * inner;
    const outer2 = outer * outer;
    let have = 0;
    for (const p of placed) if (p.sector === s) have++;
    const need = SECTOR_COUNTS[s]! - have;
    const area = 3.14159 * MAP.rx * MAP.ry * (outer2 - inner2);
    let dmin = 1.1 * Math.sqrt(area / SECTOR_COUNTS[s]!);
    const bx = Math.floor(MAP.rx * outer);
    const by = Math.floor(MAP.ry * outer);
    let got = 0;
    let fails = 0;
    let guard = 0;
    while (got < need && guard++ < 4_000_000) {
      const x = Math.round(rng.range(-bx, bx));
      const y = Math.round(rng.range(-by, by));
      const r2 = radius2(x, y);
      if (r2 < inner2 || r2 >= outer2 || sectorOfPoint(x, y) !== s) continue;
      if (tooClose(x, y, dmin * dmin)) {
        if (++fails > 1500) {
          dmin *= 0.97;
          fails = 0;
        }
        continue;
      }
      fails = 0;
      add({ x, y, sector: s as SectorId });
      got++;
    }
  }

  // Assign fixed indices. placed[0] = Nova, placed[1] = Cantor's Deep.
  const out: (LayoutPoint | null)[] = new Array(WORLD_COUNT).fill(null);
  const used = new Set<number>([0, 1]);
  out[WORLD.NOVA] = placed[0]!;
  out[WORLD.CANTOR] = placed[1]!;

  // Halcyon: the nearest world to Nova Galactica.
  let best = -1;
  let bestD = Infinity;
  for (let i = 2; i < placed.length; i++) {
    const d = dist2(placed[i]!, placed[0]!);
    if (d < bestD || (d === bestD && i < best)) {
      bestD = d;
      best = i;
    }
  }
  out[WORLD.HALCYON] = placed[best]!;
  used.add(best);

  // Lighthouses: nearest unused world of the wanted sector to each target.
  LIGHTHOUSES.forEach((idx, k) => {
    const t = LIGHTHOUSE_TARGETS[k]!;
    let pick = -1;
    let pd = Infinity;
    for (let i = 2; i < placed.length; i++) {
      if (used.has(i) || placed[i]!.sector !== t.sector) continue;
      const d = dist2(placed[i]!, t);
      if (d < pd) {
        pd = d;
        pick = i;
      }
    }
    out[idx] = placed[pick]!;
    used.add(pick);
  });

  // Everyone else: sector-major, then clockwise around the hub.
  const rest: { p: LayoutPoint; a: number; i: number }[] = [];
  for (let i = 2; i < placed.length; i++) {
    if (used.has(i)) continue;
    rest.push({ p: placed[i]!, a: pseudoAngle(placed[i]!.x, placed[i]!.y), i });
  }
  rest.sort((u, v) => u.p.sector - v.p.sector || u.a - v.a || u.i - v.i);
  let next = LIGHTHOUSES[LIGHTHOUSES.length - 1]! + 1;
  for (const r of rest) out[next++] = r.p;
  return out as LayoutPoint[];
}

// ───────────────────────────── Lanes ─────────────────────────────

function segmentsCross(a: LayoutPoint, b: LayoutPoint, c: LayoutPoint, d: LayoutPoint): boolean {
  const o = (p: LayoutPoint, q: LayoutPoint, r: LayoutPoint): number => {
    const v = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    return v > 0 ? 1 : v < 0 ? -1 : 0;
  };
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

/** Kruskal minimum spanning tree over the given node ids (ties broken by id). */
function mst(points: LayoutPoint[], ids: number[]): [number, number][] {
  const pairs: { d: number; a: number; b: number }[] = [];
  for (let i = 0; i < ids.length; i++)
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i]!;
      const b = ids[j]!;
      const d = dist2(points[a]!, points[b]!);
      if (d <= 260 * 260) pairs.push({ d, a, b });
    }
  pairs.sort((p, q) => p.d - q.d || p.a - q.a || p.b - q.b);
  const parent = new Map<number, number>();
  for (const id of ids) parent.set(id, id);
  const find = (x: number): number => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    let c = x;
    while (parent.get(c) !== r) {
      const nx = parent.get(c)!;
      parent.set(c, r);
      c = nx;
    }
    return r;
  };
  const edges: [number, number][] = [];
  for (const p of pairs) {
    const ra = find(p.a);
    const rb = find(p.b);
    if (ra === rb) continue;
    parent.set(ra, rb);
    edges.push([p.a, p.b]);
  }
  return edges;
}

/**
 * Build the lane graph. Gabriel graph (a relative-neighbourhood cousin that gives a pleasant web) with long
 * edges dropped, plus a spanning tree of sectors 0-3 and a spanning tree of The Quiet so each region is
 * connected on its own, a handful of uncharted boundary lanes, degree limits 2..6, and Cantor's Deep lanes
 * only inside The Quiet. Returns sorted adjacency lists.
 */
export function buildLanes(points: LayoutPoint[]): number[][] {
  const n = points.length;
  const cantor = WORLD.CANTOR;
  const edgeKey = (a: number, b: number): number => (a < b ? a * 1000 + b : b * 1000 + a);
  const edges = new Map<number, [number, number]>();
  const keep = new Set<number>();
  const addEdge = (a: number, b: number, pin = false): void => {
    if (a === b) return;
    const k = edgeKey(a, b);
    if (!edges.has(k)) edges.set(k, a < b ? [a, b] : [b, a]);
    if (pin) keep.add(k);
  };
  const maxLen = (a: number, b: number): number => (points[a]!.sector === 4 || points[b]!.sector === 4 ? 215 : 165);
  const forbidden = (a: number, b: number): boolean =>
    (a === cantor && points[b]!.sector !== 4) || (b === cantor && points[a]!.sector !== 4);

  // Gabriel edges.
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dij = dist2(points[i]!, points[j]!);
      const lim = maxLen(i, j);
      if (dij > lim * lim || forbidden(i, j)) continue;
      let ok = true;
      for (let k = 0; k < n && ok; k++) {
        if (k === i || k === j) continue;
        if (dist2(points[i]!, points[k]!) + dist2(points[j]!, points[k]!) < dij) ok = false;
      }
      if (!ok) continue;
      // Relative-neighbourhood edges always stay; the other Gabriel edges thin out to keep the web airy.
      let rel = true;
      for (let k = 0; k < n && rel; k++) {
        if (k === i || k === j) continue;
        if (Math.max(dist2(points[i]!, points[k]!), dist2(points[j]!, points[k]!)) < dij) rel = false;
      }
      if (rel || (mix(i * 977 + j, 0x1a4e) & 0xff) < LOOP_KEEP) addEdge(i, j);
    }
  }
  // Spanning trees keep each region connected on its own.
  const inner: number[] = [];
  const quiet: number[] = [];
  for (let i = 0; i < n; i++) (points[i]!.sector === 4 ? quiet : inner).push(i);
  for (const [a, b] of mst(points, inner)) addEdge(a, b, true);
  for (const [a, b] of mst(points, quiet)) addEdge(a, b, true);
  // The very first lane is always Nova - Halcyon.
  addEdge(WORLD.NOVA, WORLD.HALCYON, true);

  // At least six uncharted boundary lanes.
  const crossing = (): [number, number][] =>
    [...edges.values()].filter(([a, b]) => (points[a]!.sector === 4) !== (points[b]!.sector === 4));
  if (crossing().length < 6) {
    const cand: { d: number; a: number; b: number }[] = [];
    for (const a of inner) {
      for (const b of quiet) {
        if (forbidden(a, b)) continue;
        const d = dist2(points[a]!, points[b]!);
        if (d <= 200 * 200 && !edges.has(edgeKey(a, b))) cand.push({ d, a, b });
      }
    }
    cand.sort((p, q) => p.d - q.d || p.a - q.a || p.b - q.b);
    for (const c of cand) {
      if (crossing().length >= 6) break;
      addEdge(c.a, c.b, true);
    }
  }
  for (const [a, b] of crossing().slice(0, 6)) keep.add(edgeKey(a, b));

  const adj: Set<number>[] = Array.from({ length: n }, () => new Set<number>());
  for (const [a, b] of edges.values()) {
    adj[a]!.add(b);
    adj[b]!.add(a);
  }

  // Degree cap 6: drop the longest unpinned edges of crowded worlds.
  for (let i = 0; i < n; i++) {
    while (adj[i]!.size > 6) {
      let worst = -1;
      let worstD = -1;
      for (const j of adj[i]!) {
        const k = edgeKey(i, j);
        if (keep.has(k) || adj[j]!.size <= 2) continue;
        const d = dist2(points[i]!, points[j]!);
        if (d > worstD || (d === worstD && j > worst)) {
          worstD = d;
          worst = j;
        }
      }
      if (worst < 0) break;
      edges.delete(edgeKey(i, worst));
      adj[i]!.delete(worst);
      adj[worst]!.delete(i);
    }
  }

  // Degree floor 2: connect lonely worlds to their nearest non-crossing neighbours.
  for (let i = 0; i < n; i++) {
    if (adj[i]!.size >= 2) continue;
    const cand: { d: number; j: number }[] = [];
    for (let j = 0; j < n; j++) {
      if (j === i || adj[i]!.has(j) || forbidden(i, j) || adj[j]!.size >= 6) continue;
      cand.push({ d: dist2(points[i]!, points[j]!), j });
    }
    cand.sort((p, q) => p.d - q.d || p.j - q.j);
    for (const c of cand) {
      if (adj[i]!.size >= 2) break;
      let crosses = false;
      for (const [a, b] of edges.values()) {
        if (a === i || b === i || a === c.j || b === c.j) continue;
        if (segmentsCross(points[i]!, points[c.j]!, points[a]!, points[b]!)) {
          crosses = true;
          break;
        }
      }
      if (crosses) continue;
      addEdge(i, c.j);
      adj[i]!.add(c.j);
      adj[c.j]!.add(i);
    }
  }
  return adj.map((s) => [...s].sort((a, b) => a - b));
}
