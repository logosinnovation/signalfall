// Boarding breaches (docs/BATTLES.md "Boarding"). Pure and Node-safe: the scene ticks it next to step(), the
// headless check (breachcheck.ts) ticks it next to simulate-style loops. It owns its own RNG so the ship-combat
// simulation (and its balance numbers) never changes because of it.
//
// Rules: only boarding-capable hulls (data.ts BOARDING) breach, only while your shields are at 0 layers.
// A "window" opens when the shields have stayed down for TUNE.arm seconds; each window gets ONE roll. A hit starts a
// warning (pods launched); if your shields come back during the warning the pods bounce off (repelled). Otherwise the
// boarders land: the scene pauses the fight and runs the engagement. After a breach (or a repelled try) the next one
// needs the shields back up first AND a cooldown, so two breaches never follow each other. At most one per fight in
// the early sectors, two from sector 2 on.

import { type BoarderSource, boardingSource } from './data';
import { SimRng, hashStr } from './rng';
import type { Battle } from './sim';
import { SECTOR_LEVELS } from '../../contracts/battle';
import type { SectorId } from '../../contracts/gameplay';

export const BREACH_TUNE = {
  /** Shields must stay at 0 this long (s) before a window opens. Longer than one layer's recharge. */
  arm: 2.5,
  /** Chance per window. */
  chance: 0.22,
  /** Warning beat (s) between "pods launched" and boarders aboard. */
  warn: 3,
  /** Seconds after a breach before another window can open. */
  cooldown: 60,
  /** Seconds after a repelled try. */
  cooldownRepelled: 25,
  /** No breach in the opening seconds of a fight. */
  minTime: 10,
  maxEarly: 1,
  maxLate: 2,
  /** Sector from which maxLate applies. */
  lateSector: 2,
} as const;

export type BreachPhase = 'idle' | 'warning' | 'aboard';
export type BreachSignal = 'warn' | 'repelled' | 'breach' | null;

export interface BreachState {
  source: BoarderSource | null;
  rng: SimRng;
  phase: BreachPhase;
  /** Seconds the shields have been at 0 in this window. */
  down: number;
  /** This window already rolled. */
  rolled: boolean;
  warnT: number;
  cooldown: number;
  /** Breaches that landed this fight. */
  count: number;
  max: number;
  /** After a breach or repelled try, the shields must come back up before a new window. */
  needShieldsUp: boolean;
  /** Fight time of each landed breach (checks). */
  log: { t: number; shields: number }[];
}

export function createBreach(enemyId: string, seed: number, sector: number): BreachState {
  return {
    source: boardingSource(enemyId),
    rng: new SimRng((hashStr('breach') ^ Math.imul(seed >>> 0, 0x9e3779b1)) >>> 0),
    phase: 'idle', down: 0, rolled: false, warnT: 0, cooldown: 0, count: 0,
    max: sector >= BREACH_TUNE.lateSector ? BREACH_TUNE.maxLate : BREACH_TUNE.maxEarly,
    needShieldsUp: false, log: [],
  };
}

/** The fight is in a state where boarders could come aboard (ignores windows and rolls). */
export function breachOpen(br: BreachState, b: Battle): boolean {
  return !!br.source && !b.result && b.enemy.hull > 0 && !b.enemy.escaping && b.player.shields <= 0 && br.count < br.max;
}

/** Advance one tick. Returns what happened this tick (the caller presents it). */
export function tickBreach(br: BreachState, b: Battle, dt: number): BreachSignal {
  if (!br.source || br.phase === 'aboard' || b.result) return null;
  if (br.cooldown > 0) br.cooldown = Math.max(0, br.cooldown - dt);
  if (b.player.shields > 0) {
    br.down = 0;
    br.rolled = false;
    br.needShieldsUp = false;
    if (br.phase === 'warning') {
      br.phase = 'idle';
      br.cooldown = Math.max(br.cooldown, BREACH_TUNE.cooldownRepelled);
      br.needShieldsUp = true;
      return 'repelled';
    }
    return null;
  }
  if (br.phase === 'warning') {
    br.warnT -= dt;
    if (br.warnT > 0) return null;
    if (!breachOpen(br, b)) {
      br.phase = 'idle';
      return null;
    }
    br.phase = 'aboard';
    br.count++;
    br.log.push({ t: b.t, shields: b.player.shields });
    return 'breach';
  }
  if (!breachOpen(br, b) || br.needShieldsUp || br.cooldown > 0 || b.t < BREACH_TUNE.minTime) return null;
  br.down += dt;
  if (br.down < BREACH_TUNE.arm || br.rolled) return null;
  br.rolled = true;
  if (!br.rng.chance(BREACH_TUNE.chance)) return null;
  br.phase = 'warning';
  br.warnT = BREACH_TUNE.warn;
  return 'warn';
}

/** Debug: start the warning now (still needs a capable enemy; lands only if the shields stay down). */
export function forceBreach(br: BreachState, b: Battle): boolean {
  if (!br.source || br.phase !== 'idle' || b.result || br.count >= br.max) return false;
  br.phase = 'warning';
  br.warnT = BREACH_TUNE.warn;
  br.needShieldsUp = false;
  return true;
}

/** The engagement aboard is over (won): the fight resumes; the next breach needs shields up + the cooldown. */
export function endBreach(br: BreachState): void {
  br.phase = 'idle';
  br.down = 0;
  br.rolled = false;
  br.needShieldsUp = true;
  br.cooldown = BREACH_TUNE.cooldown;
}

/** Boarder level for a sector: the lower half of its SECTOR_LEVELS band, seeded. */
export function boardingLevel(sector: number, seed: number): number {
  const band = SECTOR_LEVELS[(Math.max(0, Math.min(4, sector | 0)) as SectorId)];
  const [lo, hi] = band;
  const r = new SimRng((hashStr('board-level') ^ (seed >>> 0)) >>> 0);
  return lo + r.int(0, Math.max(0, Math.floor((hi - lo) / 2)));
}

/** A little salvage from the boarders' gear after a won fight aboard (scrap, by sector). */
export function boardingSalvage(sector: number, seed: number): number {
  const r = new SimRng((hashStr('board-salvage') ^ (seed >>> 0)) >>> 0);
  return 6 + Math.max(0, sector | 0) * 4 + r.int(0, 6);
}
