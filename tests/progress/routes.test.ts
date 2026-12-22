// Route advice on the star map counts every jump the ship can make, relay jumps included.
//   node --import tsx tests/progress/routes.test.ts
import { done, eq, ok, section } from '../ship/harness';
import { newGameState, type GameState } from '../../src/contracts/state';
import { jumpTargets, routeTo } from '../../src/game/ext/space';
import { panelAction } from '../../src/scenes/galaxy/panel';
import { getGalaxy, jumpOptions, LIGHTHOUSES, WORLD } from '../../src/systems/galaxy';

function at(current: number, restored: number[] = [], lighthouses: number[] = []): GameState {
  const s = newGameState();
  s.galaxy.navLocked = false;
  s.galaxy.assigned = null;
  s.galaxy.current = current;
  s.galaxy.restored = [...new Set([...restored, ...lighthouses])];
  s.story.phase = 2;
  s.story.lighthousesRestored = lighthouses;
  return s;
}

/** Fewest jumps to every world, found by making every legal jump the game itself offers. */
function truth(s: GameState): Map<number, number> {
  const dist = new Map([[s.galaxy.current, 0]]);
  const queue = [s.galaxy.current];
  for (const u of queue) {
    const here = { ...s, galaxy: { ...s.galaxy, current: u } };
    for (const o of jumpOptions(here)) if (!dist.has(o.index)) {
      dist.set(o.index, dist.get(u)! + 1);
      queue.push(o.index);
    }
  }
  return dist;
}

const N = getGalaxy().length;
const far = [...getGalaxy()].filter((w) => w.sector === 3 && !w.special);
const cases: [string, GameState][] = [
  ['no relay restored', at(1)],
  ['Nova, one far relay', at(WORLD.NOVA, [1, far[0]!.index])],
  ['beside a relay, off the network', at(getGalaxy()[far[5]!.index]!.lanes[0]!, [1, far[5]!.index, far[40]!.index])],
  ['three Lighthouses, The Quiet open', at(1, [1, 60, 130], [...LIGHTHOUSES].slice(0, 3))],
];
for (const [name, s] of cases) {
  section(name);
  const want = truth(s);
  let wrong = 0, illegal = 0;
  for (let i = 0; i < N; i++) {
    const r = routeTo(s, i);
    if ((r ? r.length - 1 : undefined) !== want.get(i)) wrong++;
    r?.slice(1).forEach((to, k) => {
      if (!jumpOptions({ ...s, galaxy: { ...s.galaxy, current: r[k]! } }).some((o) => o.index === to)) illegal++;
    });
  }
  eq(wrong, 0, `all ${N} worlds: advice is the fewest jumps`);
  eq(illegal, 0, 'every hop is a jump the ship can make');
}

section('what the map says');
{
  // a far world next to a restored one: relay there, then one lane
  const relay = far.find((w) => w.lanes.some((v) => getGalaxy()[v]!.sector === 3 && !getGalaxy()[v]!.lanes.includes(WORLD.NOVA)))!;
  const goal = relay.lanes.find((v) => getGalaxy()[v]!.sector === 3)!;
  const s = at(WORLD.NOVA, [1, relay.index]);
  const a = panelAction(s, goal, jumpTargets(s));
  eq(a.label, 'ROUTE: 2 JUMPS', 'relay jump, then one lane');
  const before = at(WORLD.NOVA, [1]);
  ok(panelAction(before, goal, jumpTargets(before)).jumps! > 2, 'farther while that relay is dark');
}
{
  const s = at(WORLD.NOVA, [], []);
  eq(routeTo(s, WORLD.CANTOR), null, 'no route into The Quiet before it is charted');
  s.galaxy.navLocked = true;
  s.galaxy.restored = [far[0]!.index];
  ok(routeTo(s, far[0]!.index)!.length > 2, 'no relay jumps while Command holds the drive');
}
done('progress/routes');
