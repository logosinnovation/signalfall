// Seeded randomness for art generation. Never use Math.random() in src/art:
// every sprite and texture must be identical on every run and every machine.

/** Integer hash of a string (FNV-1a, 32-bit). Handy for seeding from ids. */
export function hashStr(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Integer hash of a 2D lattice point + seed, as uint32. */
export function hash2i(x: number, y: number, seed = 0): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 982451653)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Hash of a 2D lattice point + seed in [0, 1). Stateless and deterministic. */
export function hash2(x: number, y: number, seed = 0): number {
  return hash2i(x, y, seed) / 4294967296;
}

/** Small, fast, seeded PRNG (mulberry32). */
export class RNG {
  private s: number;
  constructor(seed: number | string = 1) {
    this.s = (typeof seed === 'string' ? hashStr(seed) : seed | 0) >>> 0;
    if (this.s === 0) this.s = 0x9e3779b9;
  }
  /** Float in [0, 1). */
  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** Integer in [lo, hi] inclusive. */
  int(lo: number, hi: number): number {
    return lo + Math.floor(this.next() * (hi - lo + 1));
  }
  /** Float in [lo, hi). */
  range(lo: number, hi: number): number {
    return lo + this.next() * (hi - lo);
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)] as T;
  }
  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      const t = arr[i] as T;
      arr[i] = arr[j] as T;
      arr[j] = t;
    }
    return arr;
  }
  /** A child RNG with an independent stream (stable for a given parent state + salt). */
  fork(salt: number | string = 0): RNG {
    const s = typeof salt === 'string' ? hashStr(salt) : salt;
    return new RNG((Math.imul(this.int(0, 0x7fffffff), 31) ^ s) >>> 0);
  }
}
