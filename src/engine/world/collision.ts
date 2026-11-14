// Collision: tile grid + prop AABBs + fence segments + actor circles, resolved axis-by-axis so movement slides
// along walls. Line of sight, placement tests and A* pathfinding on the tile grid live here too.

import type { CollisionBox, CollisionSeg } from './props';
import type { TileInfo, WorldMap } from './map';

/** walk: ground gates block. hover: low hover over liquids (not gaps). fly: ignores ground gates, walls block. */
export type MoveMode = 'walk' | 'hover' | 'fly';

export interface Body {
  x: number;
  z: number;
  r: number;
  mode: MoveMode;
  /** Current ground height (for step-height checks). */
  ground: number;
  /** Solid bodies push others away. */
  solid: boolean;
}

/** Max height difference an actor can step up or down. */
export const STEP_HEIGHT = 0.55;
/** Props lower than this don't block flying actors. */
const FLY_CLEAR = 1.25;

export class Collision {
  readonly boxes: CollisionBox[] = [];
  readonly segs: CollisionSeg[] = [];
  readonly bodies = new Set<Body>();
  private cellSize = 4;
  private grid = new Map<number, number[]>();

  constructor(readonly map: WorldMap) {}

  addBox(b: CollisionBox): void {
    const i = this.boxes.push(b) - 1;
    const cs = this.cellSize;
    for (let cx = Math.floor(b.minX / cs); cx <= Math.floor(b.maxX / cs); cx++)
      for (let cz = Math.floor(b.minZ / cs); cz <= Math.floor(b.maxZ / cs); cz++) {
        const k = key(cx, cz);
        const arr = this.grid.get(k);
        if (arr) arr.push(i);
        else this.grid.set(k, [i]);
      }
    this.pathCache.clear();
  }

  addSeg(s: CollisionSeg): void {
    this.segs.push(s);
    this.pathCache.clear();
  }

  /** Drop cached pathfinding grids — call after WorldMap.patchCell or any runtime walkability change. */
  invalidatePaths(): void {
    this.pathCache.clear();
  }

  /** Remove a segment added earlier (fences, razor wire). */
  removeSeg(s: CollisionSeg): void {
    const i = this.segs.indexOf(s);
    if (i < 0) return;
    this.segs.splice(i, 1);
    this.pathCache.clear();
  }

  /** Remove a box added earlier (e.g. a door that opened). */
  removeBox(b: CollisionBox): void {
    const i = this.boxes.indexOf(b);
    if (i < 0) return;
    this.boxes[i] = { minX: 1e9, minZ: 1e9, maxX: 1e9, maxZ: 1e9, h: 0 };
    this.pathCache.clear();
  }

  private boxesNear(x: number, z: number, r: number, out: Set<number>): void {
    const cs = this.cellSize;
    for (let cx = Math.floor((x - r) / cs); cx <= Math.floor((x + r) / cs); cx++)
      for (let cz = Math.floor((z - r) / cs); cz <= Math.floor((z + r) / cs); cz++) {
        const arr = this.grid.get(key(cx, cz));
        if (arr) for (const i of arr) out.add(i);
      }
  }

  /** Is this tile impassable for the mode, coming from height `ground`? */
  tileBlocked(t: TileInfo | null, mode: MoveMode, ground: number): boolean {
    if (!t) return true;
    if (mode === 'fly') return t.kind === 'wall' && !t.walk;
    if (mode === 'hover') {
      if (t.kind === 'water' || t.kind === 'acid' || t.kind === 'lava') return false;
      if (t.kind === 'gap') return true;
    }
    if (!t.walk) return true;
    return Math.abs(t.top - ground) > STEP_HEIGHT;
  }

  /** Ground height the body would stand on at (x, z). */
  groundAt(x: number, z: number, mode: MoveMode, current: number): number {
    const t = this.map.tileAt(x, z);
    if (!t) return current;
    if (mode === 'fly') return Math.max(0, t.kind === 'gap' ? 0 : t.top);
    if (mode === 'hover' && (t.kind === 'water' || t.kind === 'lava' || t.kind === 'acid')) return Math.max(t.top, 0);
    return t.top;
  }

  /** Move a body by (dx, dz) with sliding. Returns true if anything blocked the motion. */
  move(b: Body, dx: number, dz: number): boolean {
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(dist / (b.r * 0.8)));
    let hit = false;
    for (let s = 0; s < steps; s++) {
      b.x += dx / steps;
      hit = this.resolve(b) || hit;
      b.z += dz / steps;
      hit = this.resolve(b) || hit;
    }
    b.ground = this.groundAt(b.x, b.z, b.mode, b.ground);
    return hit;
  }

  /** Push the body out of everything it overlaps. */
  resolve(b: Body): boolean {
    let hit = false;
    const m = this.map;
    const c0 = m.colOf(b.x - b.r), c1 = m.colOf(b.x + b.r);
    const r0 = m.rowOf(b.z - b.r), r1 = m.rowOf(b.z + b.r);
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        if (!this.tileBlocked(m.cell(c, r), b.mode, b.ground)) continue;
        const x0 = m.ox + c, z0 = m.oz + r;
        if (pushOutBox(b, x0, z0, x0 + 1, z0 + 1)) hit = true;
      }
    const near = new Set<number>();
    this.boxesNear(b.x, b.z, b.r, near);
    for (const i of near) {
      const bx = this.boxes[i];
      if (b.mode === 'fly' && bx.h < FLY_CLEAR) continue;
      if (pushOutBox(b, bx.minX, bx.minZ, bx.maxX, bx.maxZ)) hit = true;
    }
    for (const s of this.segs) {
      if (b.mode === 'fly' && s.h < FLY_CLEAR) continue;
      if (pushOutSeg(b, s)) hit = true;
    }
    for (const o of this.bodies) {
      if (o === b || !o.solid) continue;
      const dx = b.x - o.x, dz = b.z - o.z;
      const rr = b.r + o.r;
      const d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2) || 1e-4;
      const push = rr - d;
      b.x += (dx / d) * push;
      b.z += (dz / d) * push;
      hit = true;
    }
    return hit;
  }

  /** Would a circle of radius r at (x, z) overlap anything static? */
  blockedAt(x: number, z: number, r: number, mode: MoveMode = 'walk', ground = 0): boolean {
    const probe: Body = { x, z, r, mode, ground, solid: false };
    const m = this.map;
    for (let row = m.rowOf(z - r); row <= m.rowOf(z + r); row++)
      for (let c = m.colOf(x - r); c <= m.colOf(x + r); c++) {
        if (!this.tileBlocked(m.cell(c, row), mode, ground)) continue;
        if (circleBoxOverlap(probe, m.ox + c, m.oz + row, m.ox + c + 1, m.oz + row + 1)) return true;
      }
    const near = new Set<number>();
    this.boxesNear(x, z, r, near);
    for (const i of near) {
      const bx = this.boxes[i];
      if (mode === 'fly' && bx.h < FLY_CLEAR) continue;
      if (circleBoxOverlap(probe, bx.minX, bx.minZ, bx.maxX, bx.maxZ)) return true;
    }
    for (const s of this.segs) {
      if (mode === 'fly' && s.h < FLY_CLEAR) continue;
      if (segDist(x, z, s) < r + s.r) return true;
    }
    return false;
  }

  /** Line of sight between two points (walls and tall props block; low props and liquids don't). */
  los(ax: number, az: number, bx: number, bz: number): boolean {
    const d = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(d / 0.2));
    const g0 = this.map.heightAt(ax, az);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      const tile = this.map.tileAt(x, z);
      if (!tile) return false;
      if (tile.top > g0 + 1.2) return false;
      const near = new Set<number>();
      this.boxesNear(x, z, 0, near);
      for (const k of near) {
        const b = this.boxes[k];
        if (b.h > 1.2 && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ) return false;
      }
    }
    return true;
  }

  /** Can a circle travel in a straight line from a to b? (used for path smoothing and the follower) */
  clearLine(ax: number, az: number, bx: number, bz: number, r: number, mode: MoveMode, ground: number): boolean {
    const d = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(d / 0.25));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (this.blockedAt(ax + (bx - ax) * t, az + (bz - az) * t, r, mode, ground)) return false;
    }
    return true;
  }

  // ---------- A* ----------
  private pathCache = new Map<string, Uint8Array>();

  /** Static passability grid for a mode + radius (cached). 1 = blocked. */
  private passGrid(mode: MoveMode, r: number): Uint8Array {
    const k = `${mode}:${r.toFixed(2)}`;
    let g = this.pathCache.get(k);
    if (g) return g;
    const m = this.map;
    g = new Uint8Array(m.cols * m.rows);
    for (let row = 0; row < m.rows; row++)
      for (let c = 0; c < m.cols; c++) {
        const t = m.cell(c, row)!;
        const blocked = this.tileBlocked(t, mode, t.top) || this.propBlocks(m.ox + c + 0.5, m.oz + row + 0.5, r * 0.9, mode);
        g[row * m.cols + c] = blocked ? 1 : 0;
      }
    this.pathCache.set(k, g);
    return g;
  }

  private propBlocks(x: number, z: number, r: number, mode: MoveMode): boolean {
    const near = new Set<number>();
    this.boxesNear(x, z, r, near);
    const probe: Body = { x, z, r, mode, ground: 0, solid: false };
    for (const i of near) {
      const b = this.boxes[i];
      if (mode === 'fly' && b.h < FLY_CLEAR) continue;
      if (circleBoxOverlap(probe, b.minX, b.minZ, b.maxX, b.maxZ)) return true;
    }
    for (const s of this.segs) {
      if (mode === 'fly' && s.h < FLY_CLEAR) continue;
      if (segDist(x, z, s) < r + s.r) return true;
    }
    return false;
  }

  /**
   * A* from (ax, az) to (bx, bz) on the tile grid (8-way, no corner cutting, step-height aware).
   * Returns smoothed world waypoints (excluding the start), or null if unreachable.
   */
  findPath(ax: number, az: number, bx: number, bz: number, opts: { mode?: MoveMode; r?: number; maxNodes?: number } = {}): { x: number; z: number }[] | null {
    const mode = opts.mode ?? 'walk';
    const r = opts.r ?? 0.3;
    const m = this.map;
    const W = m.cols, H = m.rows;
    const grid = this.passGrid(mode, r);
    const sc = m.colOf(ax), sr = m.rowOf(az);
    let gc = m.colOf(bx), gr = m.rowOf(bz);
    if (sc < 0 || sr < 0 || sc >= W || sr >= H) return null;
    if (gc < 0 || gr < 0 || gc >= W || gr >= H) return null;
    if (grid[gr * W + gc]) {
      // goal blocked: use the nearest open neighbour
      let best = -1, bd = Infinity;
      for (let dr = -2; dr <= 2; dr++)
        for (let dc = -2; dc <= 2; dc++) {
          const c = gc + dc, rr = gr + dr;
          if (c < 0 || rr < 0 || c >= W || rr >= H || grid[rr * W + c]) continue;
          const d = dc * dc + dr * dr;
          if (d < bd) (bd = d), (best = rr * W + c);
        }
      if (best < 0) return null;
      gc = best % W;
      gr = Math.floor(best / W);
    }
    const start = sr * W + sc, goal = gr * W + gc;
    const gScore = new Float32Array(W * H).fill(Infinity);
    const came = new Int32Array(W * H).fill(-1);
    const closed = new Uint8Array(W * H);
    const heap = new MinHeap();
    gScore[start] = 0;
    heap.push(start, 0);
    const hfn = (i: number) => {
      const dx = Math.abs((i % W) - gc), dz = Math.abs(Math.floor(i / W) - gr);
      return dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz);
    };
    let found = false;
    let expanded = 0;
    const maxNodes = opts.maxNodes ?? 8000;
    while (heap.size) {
      const cur = heap.pop();
      if (cur === goal) {
        found = true;
        break;
      }
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (++expanded > maxNodes) break;
      const cc = cur % W, cr = Math.floor(cur / W);
      const curTop = m.cell(cc, cr)!.top;
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          if (!dc && !dr) continue;
          const nc = cc + dc, nr = cr + dr;
          if (nc < 0 || nr < 0 || nc >= W || nr >= H) continue;
          const ni = nr * W + nc;
          if (grid[ni] || closed[ni]) continue;
          if (dc && dr && (grid[cr * W + nc] || grid[nr * W + cc])) continue;
          if (mode !== 'fly' && Math.abs(m.cell(nc, nr)!.top - curTop) > STEP_HEIGHT) continue;
          const g = gScore[cur] + (dc && dr ? Math.SQRT2 : 1);
          if (g < gScore[ni]) {
            gScore[ni] = g;
            came[ni] = cur;
            heap.push(ni, g + hfn(ni));
          }
        }
    }
    if (!found) return null;
    const cells: number[] = [];
    for (let i = goal; i !== -1 && i !== start; i = came[i]) cells.push(i);
    cells.reverse();
    const pts = cells.map((i) => m.center(i % W, Math.floor(i / W)));
    // final point: the exact goal when it is open, else the substituted cell
    if (pts.length && m.colOf(bx) === gc && m.rowOf(bz) === gr) pts[pts.length - 1] = { x: bx, z: bz };
    if (!pts.length) return [{ x: bx, z: bz }];
    // string-pull
    const out: { x: number; z: number }[] = [];
    let from = { x: ax, z: az };
    let i = 0;
    const g0 = m.heightAt(ax, az);
    while (i < pts.length) {
      let j = pts.length - 1;
      while (j > i && !this.clearLine(from.x, from.z, pts[j].x, pts[j].z, r, mode, g0)) j--;
      out.push(pts[j]);
      from = pts[j];
      i = j + 1;
    }
    return out;
  }
}

function key(cx: number, cz: number): number {
  return (cx + 4096) * 8192 + (cz + 4096);
}

function circleBoxOverlap(b: { x: number; z: number; r: number }, x0: number, z0: number, x1: number, z1: number): boolean {
  const cx = Math.max(x0, Math.min(b.x, x1)), cz = Math.max(z0, Math.min(b.z, z1));
  const dx = b.x - cx, dz = b.z - cz;
  return dx * dx + dz * dz < b.r * b.r - 1e-9;
}

function pushOutBox(b: Body, x0: number, z0: number, x1: number, z1: number): boolean {
  const cx = Math.max(x0, Math.min(b.x, x1)), cz = Math.max(z0, Math.min(b.z, z1));
  let dx = b.x - cx, dz = b.z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= b.r * b.r) return false;
  if (d2 > 1e-10) {
    const d = Math.sqrt(d2);
    const push = b.r - d;
    b.x += (dx / d) * push;
    b.z += (dz / d) * push;
    return true;
  }
  // center inside the box: exit along the shallowest axis
  const l = b.x - x0, r = x1 - b.x, t = b.z - z0, bo = z1 - b.z;
  const mn = Math.min(l, r, t, bo);
  if (mn === l) b.x = x0 - b.r;
  else if (mn === r) b.x = x1 + b.r;
  else if (mn === t) b.z = z0 - b.r;
  else b.z = z1 + b.r;
  dx = dz = 0;
  return true;
}

function segDist(x: number, z: number, s: CollisionSeg): number {
  const vx = s.bx - s.ax, vz = s.bz - s.az;
  const l2 = vx * vx + vz * vz || 1e-9;
  const t = Math.max(0, Math.min(1, ((x - s.ax) * vx + (z - s.az) * vz) / l2));
  return Math.hypot(x - (s.ax + vx * t), z - (s.az + vz * t));
}

function pushOutSeg(b: Body, s: CollisionSeg): boolean {
  const vx = s.bx - s.ax, vz = s.bz - s.az;
  const l2 = vx * vx + vz * vz || 1e-9;
  const t = Math.max(0, Math.min(1, ((b.x - s.ax) * vx + (b.z - s.az) * vz) / l2));
  const px = s.ax + vx * t, pz = s.az + vz * t;
  const dx = b.x - px, dz = b.z - pz;
  const d = Math.hypot(dx, dz);
  const rr = b.r + s.r;
  if (d >= rr) return false;
  if (d < 1e-6) {
    b.x += (-vz / Math.sqrt(l2)) * rr;
    b.z += (vx / Math.sqrt(l2)) * rr;
    return true;
  }
  b.x += (dx / d) * (rr - d);
  b.z += (dz / d) * (rr - d);
  return true;
}

class MinHeap {
  private ids: number[] = [];
  private pri: number[] = [];
  get size(): number {
    return this.ids.length;
  }
  push(id: number, p: number): void {
    const ids = this.ids, pri = this.pri;
    let i = ids.length;
    ids.push(id);
    pri.push(p);
    while (i > 0) {
      const par = (i - 1) >> 1;
      if (pri[par] <= p) break;
      ids[i] = ids[par];
      pri[i] = pri[par];
      i = par;
    }
    ids[i] = id;
    pri[i] = p;
  }
  pop(): number {
    const ids = this.ids, pri = this.pri;
    const top = ids[0];
    const lastId = ids.pop()!, lastP = pri.pop()!;
    if (ids.length) {
      let i = 0;
      const n = ids.length;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        let mp = lastP;
        if (l < n && pri[l] < mp) (m = l), (mp = pri[l]);
        if (r < n && pri[r] < mp) m = r;
        if (m === i) break;
        ids[i] = ids[m];
        pri[i] = pri[m];
        i = m;
      }
      ids[i] = lastId;
      pri[i] = lastP;
    }
    return top;
  }
}
