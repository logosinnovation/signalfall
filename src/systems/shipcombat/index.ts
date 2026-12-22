// Ship combat system: data, the pure simulation core, AI, loot, and headless simulate() for balance tests.
// No DOM / three imports here (Node-safe). The scene lives in src/scenes/shipcombat.

import type { GameState } from '../../contracts/state';
import { autopilot, runAi } from './ai';
import { type Battle, type BattleResult, createBattle, flee, step } from './sim';

export * from './data';
export * from './sim';
export * from './breach';
export { PERSONALITY, runAi, autopilot, crewOrders } from './ai';
export type { Personality } from './ai';
export { rollLoot, applyBattle, healCrew, NO_LOOT } from './rewards';
export type { Loot } from './rewards';
export { SimRng, hashStr } from './rng';

export const SIM_DT = 1 / 60;

export interface SimulateOptions {
  /** Simulated-seconds cap (default 300). A fight still running at the cap reports 'timeout'. */
  maxTime?: number;
  /** Let the autopilot jump away when the drive is charged and hull is below this fraction (default 0 = never). */
  fleeBelow?: number;
  /** Step size (default 1/60, the game's tick). */
  dt?: number;
}

export interface SimulateReport {
  result: BattleResult | 'timeout';
  /** The enemy escaped (raiders). */
  escaped: boolean;
  time: number;
  playerHull: number;
  playerHullMax: number;
  enemyHull: number;
  enemyHullMax: number;
  shotsFired: number;
}

function cloneState(s: GameState): GameState {
  return JSON.parse(JSON.stringify(s)) as GameState;
}

/**
 * Run a whole fight headless with the player's ship on autopilot (shields first, then weapons; crew repair).
 * Never mutates `state`. Deterministic for a given (enemy, state, seed).
 */
export function simulate(enemy: string, state: GameState, seed: number, opts: SimulateOptions = {}): SimulateReport {
  const st = cloneState(state);
  const b: Battle = createBattle(st, enemy, seed);
  const dt = opts.dt ?? SIM_DT;
  const cap = opts.maxTime ?? 300;
  let shots = 0;
  while (!b.result && b.t < cap) {
    autopilot(b, dt);
    step(b, dt, runAi);
    for (const e of b.events) if (e.type === 'fire' && e.side === 'player') shots++;
    b.events.length = 0;
    if (opts.fleeBelow && b.player.hull / b.player.hullMax < opts.fleeBelow) flee(b);
  }
  return {
    result: b.result ?? 'timeout', escaped: b.escaped, time: b.t,
    playerHull: b.player.hull, playerHullMax: b.player.hullMax, enemyHull: b.enemy.hull, enemyHullMax: b.enemy.hullMax, shotsFired: shots,
  };
}
