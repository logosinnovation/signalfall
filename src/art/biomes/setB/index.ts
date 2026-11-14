// Biome set B: jungle, barren, toxic, crystal, terran, plus the shared mission props.
// Register inside installSetB() only (no import-time side effects).

import { defineSprite, defineTexture } from '../../lib/registry';
import { installJungle } from './jungle';
import { installBarren } from './barren';
import { installToxic } from './toxic';
import { installCrystal } from './crystal';
import { installTerran } from './terran';
import { installMission } from './mission';

export function installSetB(): void {
  installJungle(defineTexture, defineSprite);
  installBarren(defineTexture, defineSprite);
  installToxic(defineTexture, defineSprite);
  installCrystal(defineTexture, defineSprite);
  installTerran(defineTexture, defineSprite);
  installMission(defineSprite);
}
