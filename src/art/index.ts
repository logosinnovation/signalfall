// SIGNALFALL art entry point.
//   import { art } from '@/art';           // ArtLibrary (contract in src/contracts/art.ts)
//   import { ramp, PAL, ... } from '@/art'; // the pure toolkit (re-exported from ./lib)
// No side effects at import time: every content module's install() runs once,
// lazily, on the first call to any `art` method.

import type { ArtLibrary } from '../contracts/art';
import { createArtLibrary } from './lib/registry';
import { install as installCharacters } from './characters/index';
import { install as installPortraits } from './portraits/index';
import { install as installRobots } from './robots/index';
import { install as installIcons } from './icons/index';
import { install as installLogo } from './logo/index';
import { install as installEnv } from './env/index';
import { install as installProps } from './props/index';
import { install as installSky } from './sky/index';
import { install as installBiomes } from './biomes/index';
import { install as installEnemies } from './enemies/index';
import { install as installShips } from './ships/index';
import { install as installFx } from './fx/index';
import { install as installExtra } from './extra/index';
import { install as installBattle } from './battle/index';

export * from './lib/index';

const INSTALLERS: readonly (() => void)[] = [
  installEnv, installRobots, installCharacters, installPortraits,
  installIcons, installLogo, installProps, installSky,
  installBiomes, installEnemies, installShips, installFx, installExtra, installBattle,
];

let installed = false;

/** Run every content install() exactly once. Safe to call repeatedly. */
export function installArt(): void {
  if (installed) return;
  installed = true;
  for (const f of INSTALLERS) {
    try {
      f();
    } catch (e) {
      console.error('[art] install failed:', e);
    }
  }
}

/** The game's ArtLibrary. Generates lazily and caches. */
export const art: ArtLibrary = createArtLibrary(installArt);
