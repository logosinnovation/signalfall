// The acceptance run on a page that holds saves:   npx tsx tests/saves/autoplay.test.ts
// __game.autoplay.runAll() (docs/FLOW.md) plays the spine for all four roles in one page, so every role after the first
// meets the title's question about the autosave the one before it left. Real scenes on the headless engine.

import { headless } from '../progress/headless';
import { ROLES } from '../../src/contracts/state';
import { installDebugHook } from '../../src/engine/core/debug';
import { memoryStorage, SaveStore } from '../../src/engine/core/save';
import { keptSaves, slotInfo } from '../../src/game';
import { install as installTitle } from '../../src/scenes/title';
import { install as installNewGame } from '../../src/scenes/newgame';
import { install as installEarth } from '../../src/scenes/earth';
import { install as installPhoenix } from '../../src/scenes/phoenix';
import { install as installNova } from '../../src/scenes/nova';
import { install as installStationX } from '../../src/scenes/stationx';
import { install as installShip } from '../../src/scenes/ship';
import { install as installGalaxy } from '../../src/scenes/galaxy';
import { install as installPlanet } from '../../src/scenes/planet';
import { install as installTravel } from '../../src/scenes/travel';
import { install as installUI } from '../../src/ui';

let failures = 0;
let passes = 0;
function ok(cond: boolean, label: string): void {
  if (cond) passes++;
  else {
    failures++;
    console.log(`FAIL ${label}`);
  }
}
console.warn = () => undefined; // refused writes warn on purpose

const { engine, errors } = headless([
  installTitle, installNewGame, installEarth, installPhoenix, installNova, installStationX, installShip, installGalaxy, installPlanet, installTravel, installUI,
]);
(globalThis as { window?: unknown }).window ??= globalThis; // the driver finds the hook there
installDebugHook(engine);
interface Run { role: string; ok: boolean; failures: string[]; steps: number | string[] }
const autoplay = engine.debugNamespaces.autoplay as { run(role: string): Run; runAll(): Run[] };

const runs = autoplay.runAll();
ok(runs.map((r) => r.role).join() === ROLES.join(), 'all four roles are played');
for (const r of runs) ok(r.ok, `${r.role}: ${r.failures.slice(0, 3).join('; ')}`);
ok(slotInfo('autosave').file?.state.player.role === ROLES.at(-1), 'the last role is in the autosave');
ok(keptSaves().map((k) => k.file?.state.player.role).join() === [...ROLES].reverse().slice(1).join(), 'and the ones before it are kept');

// storage with no room for a copy: the title asks a second time
const full = memoryStorage();
full.setItem('signalfall.save.autosave', slotInfo('autosave').raw!);
full.setItem = () => {
  throw new Error('QuotaExceededError');
};
(engine as unknown as { save: SaveStore }).save = new SaveStore(full);
const last = autoplay.run('engineer');
ok(last.ok, `full storage: ${last.failures.slice(0, 3).join('; ')}`);
ok(errors.length === 0, `no errors: ${errors[0] ?? ''}`);

console.log(`${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
