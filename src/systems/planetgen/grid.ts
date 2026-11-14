// Working grid for generation: terrain class, cosmetic layer, region ownership, reservations and prop blocking.

export const T = {
  FLOOR: 0,
  CLIFF: 1,
  WATER: 2,
  LAVA: 3,
  ACID: 4,
  GAP: 5,
  /** Hazard tile that blocks (hazard-gate material on non-lava/acid biomes). */
  HAZB: 6,
  /** Walkable hazard floor (hazard zones). */
  HAZF: 7,
  GATE: 8,
} as const;
export type TerrainT = (typeof T)[keyof typeof T];

/** Cosmetic overlay on walkable floor. */
export const D = {
  NONE: 0,
  ALT: 1,
  PATH: 2,
  DECO: 3,
  PAD: 4,
  PADLAMP: 5,
  RELAY: 6,
  COLONY: 7,
  WALKWAY: 8,
} as const;

export const isWalkT = (t: number): boolean => t === T.FLOOR || t === T.HAZF;
export const isLiquidT = (t: number): boolean => t === T.WATER || t === T.LAVA || t === T.ACID;

export class Grid {
  readonly n: number;
  readonly t: Uint8Array;
  readonly deco: Uint8Array;
  readonly h: Uint8Array;
  readonly region: Int16Array;
  /** Gate index for GATE cells, else -1. */
  readonly gate: Int8Array;
  /** Tiles kept free of collidable props (paths, corridors, clearings). */
  readonly reserved: Uint8Array;
  /** Tiles never modified by interior obstacles (corridors, seeds). */
  readonly protect: Uint8Array;
  /** Tiles covered by a collidable prop. */
  readonly blocked: Uint8Array;
  /** Tiles that already hold any prop (decor spacing). */
  readonly occupied: Uint8Array;

  constructor(readonly cols: number, readonly rows: number) {
    this.n = cols * rows;
    this.t = new Uint8Array(this.n);
    this.deco = new Uint8Array(this.n);
    this.h = new Uint8Array(this.n);
    this.region = new Int16Array(this.n).fill(-1);
    this.gate = new Int8Array(this.n).fill(-1);
    this.reserved = new Uint8Array(this.n);
    this.protect = new Uint8Array(this.n);
    this.blocked = new Uint8Array(this.n);
    this.occupied = new Uint8Array(this.n);
  }
  in(c: number, r: number): boolean {
    return c >= 0 && r >= 0 && c < this.cols && r < this.rows;
  }
  i(c: number, r: number): number {
    return r * this.cols + c;
  }
  get(c: number, r: number): number {
    return this.in(c, r) ? this.t[this.i(c, r)]! : T.CLIFF;
  }
  walk(c: number, r: number): boolean {
    return this.in(c, r) && isWalkT(this.t[this.i(c, r)]!);
  }
  set(c: number, r: number, t: number): void {
    if (this.in(c, r)) this.t[this.i(c, r)] = t;
  }

  /**
   * 4-connected BFS over walkable tiles from (c, r). `pass(i)` can open extra tiles (gates) or close tiles (props).
   * Returns the distance array (-1 = unreached).
   */
  bfs(starts: number[], pass?: (i: number) => boolean | undefined): Int32Array {
    const n = this.n, cols = this.cols, t = this.t;
    const dist = new Int32Array(n).fill(-1);
    const q = new Int32Array(n);
    let qh = 0, qt = 0;
    const ok = (i: number): boolean => {
      const p = pass ? pass(i) : undefined;
      return p ?? isWalkT(t[i]!);
    };
    for (const s of starts) {
      if (s >= 0 && s < n && dist[s] === -1 && ok(s)) {
        dist[s] = 0;
        q[qt++] = s;
      }
    }
    while (qh < qt) {
      const i = q[qh++]!;
      const c = i % cols;
      const d = dist[i]! + 1;
      let j = i - 1;
      if (c > 0 && dist[j] === -1 && ok(j)) { dist[j] = d; q[qt++] = j; }
      j = i + 1;
      if (c < cols - 1 && dist[j] === -1 && ok(j)) { dist[j] = d; q[qt++] = j; }
      j = i - cols;
      if (j >= 0 && dist[j] === -1 && ok(j)) { dist[j] = d; q[qt++] = j; }
      j = i + cols;
      if (j < n && dist[j] === -1 && ok(j)) { dist[j] = d; q[qt++] = j; }
    }
    return dist;
  }

  /** Chebyshev distance from every tile to the nearest tile matching `src` (two-pass chamfer), capped at max. */
  distanceTo(src: (i: number) => boolean, max = 64): Uint8Array {
    const { cols, rows, n } = this;
    const cap = Math.min(254, max);
    const d = new Uint8Array(n);
    for (let i = 0; i < n; i++) d[i] = src(i) ? 0 : cap;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        let v = d[i]!;
        if (v === 0) continue;
        if (c > 0 && d[i - 1]! + 1 < v) v = d[i - 1]! + 1;
        if (r > 0) {
          const u = i - cols;
          if (d[u]! + 1 < v) v = d[u]! + 1;
          if (c > 0 && d[u - 1]! + 1 < v) v = d[u - 1]! + 1;
          if (c < cols - 1 && d[u + 1]! + 1 < v) v = d[u + 1]! + 1;
        }
        d[i] = v;
      }
    }
    for (let r = rows - 1; r >= 0; r--) {
      for (let c = cols - 1; c >= 0; c--) {
        const i = r * cols + c;
        let v = d[i]!;
        if (v === 0) continue;
        if (c < cols - 1 && d[i + 1]! + 1 < v) v = d[i + 1]! + 1;
        if (r < rows - 1) {
          const u = i + cols;
          if (d[u]! + 1 < v) v = d[u]! + 1;
          if (c > 0 && d[u - 1]! + 1 < v) v = d[u - 1]! + 1;
          if (c < cols - 1 && d[u + 1]! + 1 < v) v = d[u + 1]! + 1;
        }
        d[i] = v;
      }
    }
    return d;
  }
}

/** Binary min-heap keyed by float priority (A-star and Dijkstra). */
export class Heap {
  private items: number[] = [];
  private pri: number[] = [];
  get size(): number {
    return this.items.length;
  }
  push(item: number, p: number): void {
    const it = this.items, pr = this.pri;
    it.push(item);
    pr.push(p);
    let i = it.length - 1;
    while (i > 0) {
      const par = (i - 1) >> 1;
      if (pr[par]! <= pr[i]!) break;
      [it[i], it[par]] = [it[par]!, it[i]!];
      [pr[i], pr[par]] = [pr[par]!, pr[i]!];
      i = par;
    }
  }
  pop(): number {
    const it = this.items, pr = this.pri;
    const top = it[0]!;
    const lastI = it.pop()!, lastP = pr.pop()!;
    if (it.length > 0) {
      it[0] = lastI;
      pr[0] = lastP;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < it.length && pr[l]! < pr[m]!) m = l;
        if (r < it.length && pr[r]! < pr[m]!) m = r;
        if (m === i) break;
        [it[i], it[m]] = [it[m]!, it[i]!];
        [pr[i], pr[m]] = [pr[m]!, pr[i]!];
        i = m;
      }
    }
    return top;
  }
}

/** Greedy rectangle cover of a tile set: returns [c0, r0, c1, r1) rects (exclusive max). */
export function coverRects(cols: number, rows: number, inSet: (c: number, r: number) => boolean): [number, number, number, number][] {
  const used = new Uint8Array(cols * rows);
  const out: [number, number, number, number][] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (used[r * cols + c] || !inSet(c, r)) continue;
      let w = 0;
      while (c + w < cols && !used[r * cols + c + w] && inSet(c + w, r)) w++;
      let h = 1;
      for (;;) {
        const rr = r + h;
        if (rr >= rows) break;
        let ok = true;
        for (let k = 0; k < w; k++) if (used[rr * cols + c + k] || !inSet(c + k, rr)) { ok = false; break; }
        if (!ok) break;
        h++;
      }
      for (let rr = r; rr < r + h; rr++) for (let k = 0; k < w; k++) used[rr * cols + c + k] = 1;
      out.push([c, r, c + w, r + h]);
    }
  }
  return out;
}
