// UI icons (16x16): defineIcon('i_<name>', ...). Owned by the robots/icons/logo art agent.
// Rules: register inside install() only (no import-time side effects); see src/art/ART_GUIDE.md.

import { defineIcon } from '../lib/registry';
import { ICONS } from './icons';
import { installAbilityIcons } from './abilities';

/** Register this folder's art with the lazy registries. Called once by src/art/index.ts. */
export function install(): void {
  installAbilityIcons();
  for (const id of Object.keys(ICONS)) {
    const f = ICONS[id]!;
    defineIcon(id, () => ({ id, image: f() }));
  }
}
