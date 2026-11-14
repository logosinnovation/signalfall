// Fixed facts about the galaxy: indices, map geometry, sector bands, population total.

import type { SectorId } from '../../contracts/gameplay';

/** Fixed world indices. */
export const WORLD = { NOVA: 0, HALCYON: 1, CANTOR: 499 } as const;
/** Lighthouse worlds (the five handmade relay towers). Restoring any 3 opens The Quiet. */
export const LIGHTHOUSES: readonly number[] = [2, 3, 4, 5, 6];
export const LIGHTHOUSES_NEEDED = 3;

export const WORLD_COUNT = 500;
/** Citizens and robots across the 499 outer worlds (everything except Nova Galactica). */
export const OUTER_POPULATION = 100_000;

/** Fuel burned per jump along a lane (also per relay jump). */
export const jumpFuelCost = 1;

/**
 * Map space. Nova Galactica sits at the origin; the galaxy is an ellipse around it, the five sectors are
 * concentric elliptical bands (y grows downward on screen, as in canvas space).
 */
export const MAP = {
  width: 2400,
  height: 1400,
  /** Half extents of the outer ellipse. */
  rx: 1200,
  ry: 700,
  minX: -1200,
  maxX: 1200,
  minY: -700,
  maxY: 700,
} as const;

/** Outer edge of each sector band as a fraction of the ellipse (normalized radius). */
export const SECTOR_EDGES: readonly number[] = [0.26, 0.5, 0.7, 0.86, 1];
/** Worlds per sector (sums to 500; Nova counts in sector 0, Cantor's Deep in sector 4). */
export const SECTOR_COUNTS: readonly number[] = [40, 100, 130, 130, 100];

/** Normalized squared radius of a map point (1 = on the outer ellipse). */
export function radius2(x: number, y: number): number {
  const nx = x / MAP.rx;
  const ny = y / MAP.ry;
  return nx * nx + ny * ny;
}

/** Which sector band a map point lies in (points beyond the ellipse count as The Quiet). */
export function sectorOfPoint(x: number, y: number): SectorId {
  const r2 = radius2(x, y);
  for (let s = 0; s < 4; s++) {
    const e = SECTOR_EDGES[s]!;
    if (r2 < e * e) return s as SectorId;
  }
  return 4;
}

export const SECTOR_CODES: readonly string[] = ['NR', 'LB', 'DL', 'FS', 'TQ'];
