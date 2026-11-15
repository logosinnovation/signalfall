// Battle art: species composition, mutation parts, battle icons and engagement backdrops. See README.md.
import { installIcons } from './icons';

export { composeSpecies, clearSpeciesCache, recipeKey } from './compose';
export { PARTS, PART_IDS } from './parts';
export { backdrop, BACKDROP_IDS, clearBackdropCache, horizonY } from './backdrop';
export { BATTLE_ICON_IDS } from './icons';

let done = false;
/** Register the battle icons (i_type_*, i_status_*) with the art registry. Idempotent; call from src/art/index.ts install. */
export function installBattleArt(): void {
  if (done) return;
  done = true;
  installIcons();
}
/** Alias so this folder also matches the `install()` convention of the other art folders. */
export const install = installBattleArt;
export { battleFx, BATTLE_FX_IDS } from './fx';
export type { BattleFx } from './fx';
