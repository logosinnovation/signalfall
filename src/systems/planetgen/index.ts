// Planet surface generation — public API. Pure and deterministic; runs in the browser and in Node.
// See README.md in this folder.

export { generatePlanet, GATE_PATCH, planetgenDebug } from './generate';
export { validatePlanet, SOLUTION_PROPS, propFootprint } from './validate';
export { registerAuthoredLayout, getAuthoredLayout, hasAuthoredLayout } from './authored';
export { GATE_PROP_SPRITE, gatePropKinds, enemyWeights } from './populate';
export { BIOME_STYLE, PARTICLE_PRESET } from './biomes';
export { mapSize } from './terrain';
export type {
  PlanetLayout, PlanetRegion, PlanetPoi, PoiKind, ColonistSpawn, EnemySpawn, PlanetZone, ZoneKind, PlanetParticle,
  GenerateOptions, AuthoredLayoutFn, ValidationResult, RegionKind, Point,
} from './types';

/** Region index at a world position (-1 for barrier tiles or outside the map). */
export function regionAt(layout: import('./types').PlanetLayout, x: number, z: number): number {
  const c = Math.floor(x), r = Math.floor(z);
  if (c < 0 || r < 0 || c >= layout.cols || r >= layout.rows) return -1;
  return layout.regionGrid[r * layout.cols + c] ?? -1;
}
