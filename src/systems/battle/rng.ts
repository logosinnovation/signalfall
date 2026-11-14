// Seeded RNG for engagements. The state is a single uint32 kept inside the (JSON) BattleState, so a saved
// battle resumes identically. mulberry32. Never Math.random.

export interface RngHolder {
  rng: number;
}

export function hashSeed(...parts: (number | string)[]): number {
  let h = 0x811c9dc5;
  for (const p of parts) {
    const s = String(p);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    h ^= 0x7c;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Next float in [0, 1); advances holder.rng. */
export function rnd(h: RngHolder): number {
  h.rng = (h.rng + 0x6d2b79f5) >>> 0;
  let t = h.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function rint(h: RngHolder, min: number, max: number): number {
  return min + Math.floor(rnd(h) * (max - min + 1));
}

export function chance(h: RngHolder, p: number): boolean {
  return rnd(h) < p;
}

export function pick<T>(h: RngHolder, arr: readonly T[]): T {
  return arr[Math.floor(rnd(h) * arr.length)]!;
}

/** A standalone generator (for data generation, encounters, units). */
export function makeRng(seed: number): RngHolder {
  return { rng: seed >>> 0 };
}
