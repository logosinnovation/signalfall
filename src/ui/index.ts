// Shared game UI (pause menu, shop). Wave 3b UI agent owns this folder.
// install(engine) is called once at boot by src/main.ts.
import type { Engine } from '../engine';
import { installPause } from './pause';
import { openShop } from './shop';
import { installBattleDebug } from './battle/debug';
import { trackMusic } from './battle/audio';

export { openShop, type ShopOpts, type ShopStock } from './shop';

let installed = false;

/** Install the global pause menu and the UI debug helpers. */
export function install(engine: Engine): void {
  if (installed) return;
  installed = true;
  installPause(engine);
  trackMusic(engine);
  installBattleDebug(engine);
  const base = (engine.debugNamespaces.ui ?? {}) as Record<string, unknown>;
  engine.registerDebug('ui', {
    ...base,
    /** Open a test shop (optionally with custom stock); returns immediately. */
    shop: (stock?: { id: string; price: number; qty?: number }[], sellRate = 0.5) => {
      engine.run(
        openShop(engine, {
          title: 'Test Market',
          keeper: 'gizmo',
          sellRate,
          stock: stock ?? [
            { id: 'ration', price: 6 }, { id: 'medkit', price: 16 }, { id: 'fuel', price: 12, qty: 3 }, { id: 'biogel', price: 9 },
            { id: 'alloy', price: 8 }, { id: 'lens', price: 13 }, { id: 'logic', price: 18, qty: 1 }, { id: 'hull', price: 6, qty: 4 },
          ],
        }),
        'ui-shop-debug',
      );
      return true;
    },
  });
}
