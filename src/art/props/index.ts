// Props and fx sprites: defineSprite('prop_<name>' | 'fx_<name>', ...).
// Owned by the props art agent. Rules: register inside install() only (no import-time side effects).

import { defineSprite } from '../lib/registry';
import { installNature } from './nature';
import { installStructures } from './structures';
import { installInterior } from './interior';
import { installVehicles } from './vehicles';

/** Register this folder's art with the lazy registries. Called once by src/art/index.ts. */
export function install(): void {
  installNature(defineSprite);
  installStructures(defineSprite);
  installInterior(defineSprite);
  installVehicles(defineSprite);
}
