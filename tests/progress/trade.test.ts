// Limited goods away from Okafor's counter: a trader met on a jump and a colony market. Armor Weave in travel events.
//   node --import tsx tests/progress/trade.test.ts
import { headless } from './headless';
import { done, eq, ok, section } from '../ship/harness';
import type { Modal } from '../../src/engine';
import { EVENTS } from '../../src/data/events';
import { applyChapter, gs } from '../../src/game';
import { install as installPlanet } from '../../src/scenes/planet';
import { install as installTravel } from '../../src/scenes/travel';
import { getGalaxy } from '../../src/systems/galaxy';

const g = headless([installPlanet, installTravel, (e) => e.register('ship', () => ({ id: 'ship', enter() {}, exit() {}, update() {} }))]);
g.engine.fast = true;
const top = (): Modal | null => g.engine.ui.top();
/** Tick, dismissing dialogue and results, until a modal with this id is up. */
function until(id: string): Modal {
  for (let i = 0; i < 3000 && top()?.id !== id; i++) {
    if (g.engine.dialogue.open) g.engine.dialogue.advance();
    g.tick();
  }
  eq(top()?.id, id, `${id} opens`);
  return top()!;
}
/** Try to buy `tries` of a line in the open shop, then leave. Returns the units sold. */
function buy(line: string, tries: number): number {
  const shop = until('shop');
  const opts = shop.options!()!;
  const at = opts.findIndex((o) => o.startsWith(line));
  const before = gs().ship.scrap;
  for (let i = 0; i < tries; i++) shop.choose!(at);
  const sold = (before - gs().ship.scrap) / Number(/- (\d+) scrap/.exec(opts[at]!)![1]);
  shop.choose!(opts.length - 1);
  for (let i = 0; i < 60 && top()?.id === 'shop'; i++) g.tick();
  return sold;
}
function free(): void {
  applyChapter('galaxy', 'engineer');
  Object.assign(gs().story, { phase: 2 });
  Object.assign(gs().galaxy, { navLocked: false, assigned: null, current: 1 });
  gs().ship.scrap = 9000;
}
const meet = (event: string): Modal => {
  g.engine.scenes.warp('travel', { from: 1, to: getGalaxy()[1]!.lanes[0]!, event });
  return until('travel_event');
};

section('a trader on the lane');
free();
{
  const ev = EVENTS.find((e) => e.tags.includes('merchant'))!;
  const browse = (m: Modal): void => void m.choose!(m.options!()!.findIndex((o) => o.includes('[Trade]')));
  browse(meet(ev.id));
  ok(buy('Fuel', 9) > 0, 'sells fuel');
  browse(until('travel_event'));
  eq(buy('Fuel', 9), 0, 'browsing the hold again finds none left');
  gs().stats.jumps++;
  browse(meet(ev.id));
  ok(buy('Fuel', 9) > 0, 'the next trader has some');
}

section('a colony market');
free();
{
  const w = getGalaxy().find((x) => x.index > 1 && !x.special && x.population.humans > 0)!;
  gs().galaxy.restored = [w.index];
  const trade = (): number => {
    g.engine.scenes.warp('planet', { world: w.index, dev: true });
    g.settle();
    g.world().use(g.world().interactables.get('market')!);
    const n = buy('Fuel', 9);
    g.settle();
    return n;
  };
  ok(trade() > 0, 'sells fuel');
  eq(trade(), 0, 'landing again without a jump finds none left');
}

section('Armor Weave in an event');
for (const mods of [[], ['armor']]) {
  free();
  gs().player.suit.mods = mods;
  gs().player.health = 60;
  const ev = EVENTS.find((e) => e.id === 'q_listening_dark') ?? EVENTS[0]!;
  const i = ev.choices.findIndex((c) => (c.outcome?.health ?? 0) < 0);
  const harm = -ev.choices[i]!.outcome!.health!;
  meet(ev.id).choose!(i);
  until('travel_result');
  eq(60 - gs().player.health, mods.length ? Math.round(harm * 0.8) : harm, mods.length ? 'takes 20% less' : `an event that costs ${harm} health`);
}
eq(g.errors[0] ?? '', '', 'nothing threw');
done('progress/trade');
