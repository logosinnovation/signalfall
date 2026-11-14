// Sky bodies and backdrops: defineSprite('sky_<name>', ...) (Earth, ringed planets, nebulae).
// Owned by the sky art agent. Rules: register inside install() only (no import-time side effects).

import { defineSprite } from '../lib/registry';
import { installSky } from './sky';

/** Register this folder's art with the lazy registries. Called once by src/art/index.ts. */
export function install(): void {
  installSky(defineSprite);
}
