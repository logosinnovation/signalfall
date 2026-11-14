// Planet missions (scene id 'planet', params { world }): the core gameplay loop. See scene.ts for the overview.
// install(engine) registers the scene, the authored layouts (Halcyon + the five Lighthouses) and the debug
// namespace window.__game.mission (debug.ts).

import type { Engine } from '../../engine';
import { registerLayouts } from './layouts';
import { PlanetScene } from './scene';
import { installMissionDebug } from './debug';

export { PlanetScene } from './scene';
export type { PlanetParams } from './scene';

export function install(engine: Engine): void {
  registerLayouts();
  engine.register('planet', (e) => new PlanetScene(e));
  installMissionDebug(engine);
}
