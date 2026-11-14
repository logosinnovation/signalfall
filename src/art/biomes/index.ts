// SIGNALFALL art module: biomes. Stub created by the integrator for Wave 3 — the owning art agent fills it.
// Rules: register inside install() only (no import-time side effects). See src/art/ART_GUIDE.md.

import { installSetA } from './setA/index';
import { installSetB } from './setB/index';

/** Register this folder's art with the lazy registries. Called once by src/art/index.ts. */
export function install(): void {
  installSetA();
  installSetB();
  // filled by the biomes art agent
}
