// Limited goods stay limited: reopening a counter, or saving and loading, shows what is left. A jump restocks.
//   node --import tsx tests/progress/shops.test.ts
import { headless } from './headless';
import { done, eq, ok, section } from '../ship/harness';
import type { Modal } from '../../src/engine';
import { applyChapter, gs, load, save } from '../../src/game';
import { recordArrival } from '../../src/game/ext/space';
import { install as installNova } from '../../src/scenes/nova';

const g = headless([installNova]);
g.engine.fast = true;

const dock = (params: Record<string, unknown> = { hub: true }): void => {
  g.engine.scenes.warp('nova', params);
  g.settle();
};
/** Walk up to Okafor's counter, try to buy `tries` units of a line, leave. Returns the units actually sold. */
function buy(line: string, tries: number): number {
  const s = gs();
  g.world().use(g.world().interactables.get('talk:okafor')!);
  for (let i = 0; i < 400 && g.engine.ui.top()?.id !== 'shop'; i++) {
    if (g.engine.dialogue.open) g.engine.dialogue.advance();
    g.tick();
  }
  const shop: Modal = g.engine.ui.top()!;
  eq(shop.id, 'shop', 'the counter opens');
  const at = shop.options!()!.findIndex((o) => o.startsWith(line));
  const price = Number(/- (\d+) scrap/.exec(shop.options!()![at]!)![1]);
  const before = s.ship.scrap;
  for (let i = 0; i < tries; i++) shop.choose!(at);
  shop.choose!(shop.options!()!.length - 1); // Leave
  g.settle();
  return (before - s.ship.scrap) / price;
}

applyChapter('galaxy', 'engineer');
Object.assign(gs().story, { phase: 2 });
gs().galaxy.current = 0;
gs().galaxy.restored = [1];
gs().ship.scrap = 9000;
gs().ship.hull = 1;
dock();

section('one visit');
eq(buy('Fuel', 3), 3, 'three fuel');
eq(buy('Fuel', 9), 2, 'reopened: only the two that were left of five');
eq(buy('Fuel', 9), 0, 'then none');
eq(buy('Hull repair', 9), 6, 'six hull patches');
eq(buy('Hull repair', 9), 0, 'and no more');
eq(buy('Ration', 12), 12, 'rations were never limited');

section('leaving and coming back');
dock();
eq(buy('Fuel', 9), 0, 'back up to the ship and down again: still sold out');
gs().clock.day++;
dock();
eq(buy('Fuel', 9), 0, 'a night in the bunk does not refill the counter');
ok(save('slot1') && load('slot1'), 'save, load');
dock({ resume: true });
eq(buy('Fuel', 9), 0, 'loading does not refill it');

section('restock');
recordArrival(gs(), 1);
recordArrival(gs(), 0);
dock();
eq(buy('Fuel', 9), 5, 'after a trip out and back the counter is full');
gs().ship.hull = 1;
eq(buy('Hull repair', 2), 2, 'hull patches too');
ok(JSON.stringify(gs().ext['shops.left']).length < 200, 'only the current visit is kept in the save');
delete gs().ext['shops.left'];
eq(buy('Fuel', 1), 1, 'a save without the record opens a full counter');
eq(g.errors[0] ?? '', '', 'nothing threw');
done('progress/shops');
