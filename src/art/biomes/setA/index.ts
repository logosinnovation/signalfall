// Biome set A: ocean, ice, magma, gas, desert. Registers inside installSetA() only (no import-time side effects).

import type { SpriteSheet, TextureDef } from '../../../contracts/art';
import { defineSprite, defineTexture } from '../../lib/registry';
import { installOcean } from './ocean';
import { installIce } from './ice';
import { installMagma } from './magma';
import { installGas } from './gas';
import { installDesert } from './desert';

export function installSetA(): void {
  const t = (id: string, f: () => TextureDef): void => defineTexture(id, f);
  const s = (id: string, f: () => SpriteSheet): void => defineSprite(id, f);
  installOcean(t, s);
  installIce(t, s);
  installMagma(t, s);
  installGas(t, s);
  installDesert(t, s);
}
