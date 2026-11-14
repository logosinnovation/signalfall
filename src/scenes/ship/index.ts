// Scene 'ship': the Galactic Cruiser Series 3 interior (scene.ts), its art (art.ts), map (map.ts), crew and Juno
// (npcs.ts) and station panels (ui/). Upgrade rules live in src/systems/upgrades.
// Debug: window.__game.ship.{ sleep(slot?), descend(), openBay(tab?), openFab(tab?), openComms(tab?), openCrew(),
//   openCargo(), info() }.

import type { Engine, SaveSlot } from '@/engine';
import { installShipArt } from './art';
import { ShipScene } from './scene';

export { ShipScene };

function ship(engine: Engine): ShipScene | null {
  const c = engine.current as unknown;
  return c instanceof ShipScene ? c : null;
}

export function install(engine: Engine): void {
  installShipArt();
  engine.register('ship', (e) => new ShipScene(e));
  const need = (): ShipScene => {
    const sc = ship(engine);
    if (!sc) throw new Error('[ship debug] the ship scene is not active');
    return sc;
  };
  engine.registerDebug('ship', {
    /** Sleep the night now (no prompt). Optional save slot. */
    sleep: (slot: SaveSlot | null = null) => {
      const sc = need();
      sc.cutscene(sc.sleepNight(slot), 'debug_sleep');
      return true;
    },
    /** Descend now (no prompt): world 0 -> nova hub, 499 -> finale, else planet. */
    descend: () => {
      const sc = need();
      sc.cutscene(sc.descend(false), 'debug_descend');
      return true;
    },
    openBay: (tab = 0) => (need().openStation('bay', tab), true),
    openFab: (tab = 0) => (need().openStation('fab', tab), true),
    openComms: (tab = 0) => (need().openStation('comms', tab), true),
    openCrew: () => (need().openStation('crew'), true),
    openCargo: () => (need().openStation('cargo'), true),
    info: () => ship(engine)?.info() ?? { active: false },
  });
}
