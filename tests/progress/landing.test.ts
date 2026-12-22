// A save made on a planet comes back as it was left: beaten robots stay beaten. A new landing brings fresh ones, but
// never the guards of a charging cradle that was powered down.   node --import tsx tests/progress/landing.test.ts
import { headless } from './headless';
import { done, eq, ok, section } from '../ship/harness';
import { applyChapter, gs, load, save } from '../../src/game';
import { install as installPlanet, type PlanetScene } from '../../src/scenes/planet';
import { layoutFor } from '../../src/scenes/planet/layouts';
import { getGalaxy } from '../../src/systems/galaxy';
import { createCompanion, writeLead } from '../../src/systems/battle';

const g = headless([installPlanet]);
g.engine.fast = true;
const sc = (): PlanetScene => g.world() as PlanetScene;
const units = (): string => sc().units!.live.map((u) => `${u.plan.id}:${u.plan.group}:${u.plan.setup.enemies.map((e) => `${e.uid}/${e.level}`).join('+')}`).join(' ');
const land = (world: number, resume = false): void => {
  g.engine.scenes.warp('planet', resume ? { resume: true } : { world, dev: true });
  g.settle();
};
/** Fight a unit for real (the engagement resolves itself in fast mode). */
function beat(id: string): boolean {
  const m = g.engine.debugNamespaces.mission as { engage(id: string): string | false };
  for (let k = 0; k < 5 && sc().units!.live.some((u) => u.plan.id === id); k++) {
    m.engage(id);
    g.settle();
  }
  return !sc().units!.live.some((u) => u.plan.id === id);
}
function strong(): void {
  applyChapter('planet', 'military');
  writeLead(gs(), createCompanion('military', 50, 'Unit'));
}

const w = getGalaxy().find((x) => {
  if (x.index < 2 || x.index > 498 || x.special) return false;
  const l = layoutFor(x.index, 'military');
  const nest = l.pois.find((p) => p.kind === 'nest');
  return !!nest && l.enemies.filter((e) => e.group === (nest.group ?? nest.id)).length > 0 && new Set(l.enemies.map((e) => e.group)).size >= 3;
})!;

section('save and load on the ground');
strong();
land(w.index);
const landings = sc().mission.landings;
const fresh = units();
const ids = sc().units!.live.map((u) => u.plan.id);
ok(ids.length >= 3, `world ${w.index} has ${ids.length} encounters`);
ok(beat(ids[0]!) && beat(ids[1]!), 'two are beaten');
const left = units();
eq(sc().units!.live.length, ids.length - 2, 'and gone from the map');
ok(save('slot1') && load('slot1'), 'save, load');
land(w.index, true);
eq(units(), left, 'the same robots are left, the beaten ones stay gone');
eq(sc().mission.landings, landings, 'loading is not a landing');
save('slot1');
load('slot1');
land(w.index, true);
eq(units(), left, 'nor on the second load');
ok(beat(ids[2]!) && save('slot1') && load('slot1'), 'beat another after loading, save, load');
land(w.index, true);
ok(!sc().units!.live.some((u) => ids.slice(0, 3).includes(u.plan.id)), 'all three stay gone');

section('landing again');
land(w.index);
eq(sc().mission.landings, landings + 1, 'counts');
eq(sc().units!.live.map((u) => u.plan.id).join(), ids.join(), 'every encounter is back');
ok(units() !== fresh, 'with different robots');

section('a cradle powered down');
const nest = sc().layout.pois.find((p) => p.kind === 'nest')!;
const group = nest.group ?? nest.id;
const guards = sc().units!.live.filter((u) => u.plan.group === group).map((u) => u.plan.id);
ok(guards.length > 0 && guards.every(beat), `its ${guards.length} guards are beaten`);
const it = sc().interactables.get(`poi:${nest.id}`)!;
ok(it.enabled, 'the cradle can be powered down');
sc().use(it);
g.settle();
ok(sc().mission.taken.includes(nest.id), 'it is');
land(w.index);
ok(!sc().units!.live.some((u) => u.plan.group === group), 'no guards around it on the next landing');
ok(sc().units!.live.length > 0, 'the rest of the world has its robots');

section('a save from before this record existed');
delete gs().ext['planet.beaten'];
save('slot1');
load('slot1');
land(w.index, true);
ok(sc().units!.live.length > 0, 'loads, with its robots');
eq(g.errors[0] ?? '', '', 'nothing threw');
done('progress/landing');
