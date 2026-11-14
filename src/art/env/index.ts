// Environment textures: defineTexture('t_<area>_<name>', ...).
// Owned by the env art agent. Reference samples (quality bar) live in ./moon.ts.
// Rules: register inside install() only (no import-time side effects); see src/art/ART_GUIDE.md.

import { defineTexture } from '../lib/registry';
import { installMoon } from './moon';
import { installEarth } from './earth';
import { installPhx } from './phx';
import { installNova } from './nova';
import { installShip } from './ship';
import { installTerran } from './terran';
import { installGeneric } from './generic';

/** Register this folder's art with the lazy registries. Called once by src/art/index.ts. */
export function install(): void {
  installMoon(defineTexture);
  installEarth(defineTexture);
  installPhx(defineTexture);
  installNova(defineTexture);
  installShip(defineTexture);
  installTerran(defineTexture);
  installGeneric(defineTexture);
}
