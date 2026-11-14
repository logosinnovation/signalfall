// SIGNALFALL art module: extra (final pieces: Biscuit, Delta Centauri, Choir lattice, Station X and ceremony props).
// Register inside install() only. Previews: npx tsx tools/art/preview.ts --filter <id> --out <name>.

import { defineSprite } from '../lib/registry';
import { biscuitSheet } from './biscuit';
import { deltaSheet } from './delta';
import { bloomSheet, latticeSheet } from './choir';
import { banner, checkpoint, floodlight, projectorScreen, searchlight, stage } from './station';
import { confetti, mortarboard } from './ceremony';

/** Register this folder's art with the lazy registries. Called once by src/art/index.ts. */
export function install(): void {
  defineSprite('npc_biscuit', biscuitSheet);
  defineSprite('sky_delta_centauri', deltaSheet);
  defineSprite('prop_choir_lattice', latticeSheet);
  defineSprite('prop_choir_bloom', bloomSheet);
  defineSprite('prop_projector_screen', projectorScreen);
  defineSprite('prop_stage', stage);
  defineSprite('prop_banner_spaceforce', banner);
  defineSprite('prop_floodlight', floodlight);
  defineSprite('prop_searchlight', searchlight);
  defineSprite('prop_checkpoint', checkpoint);
  defineSprite('prop_mortarboard', mortarboard);
  defineSprite('prop_confetti', confetti);
}
