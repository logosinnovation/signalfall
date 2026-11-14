// Shared cost helpers for every upgrade (pure: no engine, DOM or three; runs in Node).
// A Cost is scrap plus component items. Purchases mutate the GameState passed in and never throw.

import { ITEMS } from '../../contracts/gameplay';
import type { GameState } from '../../contracts/state';

export interface Cost {
  scrap: number;
  items: Record<string, number>;
}

/** Result of a purchase attempt. `reason` is player-facing (short, no markup). */
export interface Result {
  ok: boolean;
  reason?: string;
}

export const OK: Result = { ok: true };
export const fail = (reason: string): Result => ({ ok: false, reason });

export function itemName(id: string): string {
  return ITEMS.find((i) => i.id === id)?.name ?? id;
}
export function itemIcon(id: string): string {
  return ITEMS.find((i) => i.id === id)?.icon ?? 'i_scrap';
}

export function have(state: GameState, id: string): number {
  return state.inventory[id] ?? 0;
}

/** What is still missing for a cost (empty = affordable). */
export function missing(state: GameState, cost: Cost): string[] {
  const out: string[] = [];
  if (state.ship.scrap < cost.scrap) out.push(`${cost.scrap - state.ship.scrap} more scrap`);
  for (const [id, n] of Object.entries(cost.items)) {
    if (n <= 0) continue;
    const h = have(state, id);
    if (h < n) out.push(`${n - h} more ${itemName(id)}`);
  }
  return out;
}

export function canAfford(state: GameState, cost: Cost): boolean {
  return missing(state, cost).length === 0;
}

/** Take the cost from the state. Call only after canAfford. */
export function pay(state: GameState, cost: Cost): void {
  state.ship.scrap = Math.max(0, state.ship.scrap - cost.scrap);
  for (const [id, n] of Object.entries(cost.items)) {
    if (n <= 0) continue;
    const left = have(state, id) - n;
    if (left <= 0) delete state.inventory[id];
    else state.inventory[id] = left;
  }
}

/** Try to pay; returns a failed Result naming the first missing thing. */
export function tryPay(state: GameState, cost: Cost): Result {
  const m = missing(state, cost);
  if (m.length) return fail(`Need ${m[0]}.`);
  pay(state, cost);
  return OK;
}

/** Drop zero entries (for display). */
export function costItems(cost: Cost): [string, number][] {
  return Object.entries(cost.items).filter(([, n]) => n > 0);
}

export function costText(cost: Cost): string {
  const parts: string[] = [];
  if (cost.scrap > 0) parts.push(`${cost.scrap} scrap`);
  for (const [id, n] of costItems(cost)) parts.push(`${n} ${itemName(id)}`);
  return parts.length ? parts.join(', ') : 'free';
}

export function ext<T>(state: GameState, key: string, fallback: T): T {
  const v = state.ext[key];
  return v === undefined ? fallback : (v as T);
}
