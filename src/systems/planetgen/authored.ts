// Registry of hand-authored planet layouts (Halcyon, the lighthouses, Cantor's Deep...). A registered function
// replaces procedural generation for that world index. No side effects at import time.

import type { AuthoredLayoutFn } from './types';

const AUTHORED = new Map<number, AuthoredLayoutFn>();

/**
 * Register a hand-authored layout for a world index. generatePlanet(world) calls it (with the same options) instead
 * of generating. Re-registering replaces the previous function; pass null to remove it.
 */
export function registerAuthoredLayout(index: number, fn: AuthoredLayoutFn | null): void {
  if (fn) AUTHORED.set(index, fn);
  else AUTHORED.delete(index);
}

export function getAuthoredLayout(index: number): AuthoredLayoutFn | undefined {
  return AUTHORED.get(index);
}

export function hasAuthoredLayout(index: number): boolean {
  return AUTHORED.has(index);
}
