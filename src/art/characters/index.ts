// Paper-doll characters (player, family, crew, colonists) and named NPC sprites.
// Owned by the characters art agent.
//   setCharacterGenerator(opts => SpriteSheet)  backs art.character(opts)
//   defineSprite('npc_<name>', ...)              named NPCs (paper-doll presets, see presets.ts)
// Rules: register inside install() only (no import-time side effects); see src/art/ART_GUIDE.md.

import { defineSprite, setCharacterGenerator } from '../lib/registry';
import { DOLL_PROOF_OPTS, dollSheet } from './doll';
import { NAMED_CHARACTERS } from './presets';

export { NAMED_CHARACTERS, type NamedCharacter } from './presets';
export { dollSheet, renderPose } from './doll';

/** Register this folder's art with the lazy registries. Called once by src/art/index.ts. */
export function install(): void {
  setCharacterGenerator((opts) => dollSheet(opts));
  defineSprite('npc_doll_proof', () => dollSheet(DOLL_PROOF_OPTS, 'npc_doll_proof'));
  for (const [name, opts] of Object.entries(NAMED_CHARACTERS)) {
    defineSprite('npc_' + name, () => dollSheet(opts, 'npc_' + name));
  }
}
