// Tiny seeded RNG for the ship combat simulation (mulberry32, same family as the engine's RNG).
// Kept local so the simulation runs in Node (balance tests) without pulling in the engine barrel (three, DOM).

export class SimRng {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0 || 1;
  }
  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
  /** Weighted pick over [item, weight] pairs (weights <= 0 are skipped). */
  weighted<T>(items: readonly (readonly [T, number])[]): T | null {
    let total = 0;
    for (const [, w] of items) if (w > 0) total += w;
    if (total <= 0) return null;
    let r = this.next() * total;
    for (const [it, w] of items) {
      if (w <= 0) continue;
      r -= w;
      if (r < 0) return it;
    }
    return items[items.length - 1][0];
  }
}

/** FNV-1a string hash (stable seeds from ids). */
export function hashStr(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
