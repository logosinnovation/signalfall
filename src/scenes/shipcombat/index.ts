// Ship combat scene entry point. src/main.ts (integrator) calls install(engine) once at boot.
//   engine.goto('shipcombat', { state, enemy: 'raider_corvette', seed, returnTo: { scene: 'ship', params } });
//   engine.events.on('shipcombat:end', ({ result, loot }) => ...);   // loot is already in the state
// See src/systems/shipcombat/README.md for the full API.

import type { Engine } from '@/engine';
import { ShipCombatScene } from './scene';

export { ShipCombatScene, TUTORIAL_FLAG } from './scene';
export type { ShipCombatParams, ShipCombatEnd } from './scene';

/** Register the 'shipcombat' scene with the engine. */
export function install(engine: Engine): void {
  engine.register('shipcombat', (e) => new ShipCombatScene(e));
}
