// Fights inside a jump: beating the Ark opens the way wherever it happens, and the wounded mend on the way.
//   npx tsx tests/shipcombat/travel.test.ts
import { newGameState, type GameState } from '../../src/contracts/state';
import { getEvent } from '../../src/data/events';
import { isEligible } from '../../src/data/events/resolve';
import { gs } from '../../src/game/game';
import { getGalaxy, WORLD } from '../../src/systems/galaxy';
import type { TravelResume } from '../../src/scenes/travel';
import { done, eq, ok, section } from './harness';
import { rig, robot, useState } from './rig';

const r = rig();
const FLAG = 'warden_ark_defeated';
const ARK = getEvent('q_ark_shadow')!;
const HAIL = 2;
const worlds = getGalaxy(newGameState().galaxy.seed);
const quiet = worlds.findIndex((w, i) => w.sector === 4 && i !== WORLD.CANTOR);

const visited: { id: string }[] = [];
for (const id of ['ship', 'galaxy']) r.engine.scenes.register(id, () => ({ id, enter: () => void visited.push({ id }), exit: () => undefined, update: () => undefined }));

/** Run ticks, closing whatever panel opens (`choice` answers events), until `until` holds. */
function play(until: () => boolean, choice = 0): boolean {
  for (let i = 0; i < 2000 && !until(); i++) {
    r.modal()?.choose(r.modal()!.id === 'travel_event' ? choice : 0);
    r.tick();
  }
  return until();
}
const inScene = (id: string) => () => r.engine.scenes.id === id;
function jump(to: number, event: string | boolean): void {
  r.engine.scenes.warp('travel', { from: gs().galaxy.current, to, event, force: true });
}
const finish = (result: 'win' | 'lose') => (r.engine.scenes.current as unknown as { forceFinish(x: string): boolean }).forceFinish(result);

section('the Ark in a travel event');
{
  const s = useState(gs());
  jump(quiet, ARK.id);
  ok(play(inScene('shipcombat'), HAIL), 'hailing the Ark starts the fight');
  eq(r.fight().b.enemy.classId, 'warden_ark', 'against the Ark');
  ok(!s.story.flags[FLAG], 'the way is closed until it falls');
  finish('win');
  ok(play(inScene('ship')), 'the jump carries on to the ship');
  eq(s.story.flags[FLAG], true, 'beating it opens the way, as the end panel says');
  eq(s.story.log.filter((l) => l.text.includes('Warden Ark fell')).length, 1, 'and is logged once');
  eq(s.galaxy.current, quiet, 'arrived at the destination');
  jump(WORLD.CANTOR, false);
  ok(play(() => inScene('ship')() || inScene('shipcombat')()) && inScene('ship')(), "the next jump reaches Cantor's Deep without a second Ark");
  eq(s.galaxy.current, WORLD.CANTOR, "at Cantor's Deep");
}

section('losing to it');
{
  const s = useState(gs());
  jump(quiet, ARK.id);
  play(inScene('shipcombat'), HAIL);
  finish('lose');
  ok(play(() => inScene('galaxy')() || inScene('ship')()), 'back to the last safe point');
  ok(!s.story.flags[FLAG], 'the way stays closed');
}

section("the Ark at Cantor's Deep");
{
  const s = useState(gs());
  jump(WORLD.CANTOR, false);
  ok(play(inScene('shipcombat')), 'the first jump forces the fight');
  finish('win');
  ok(play(inScene('ship')), 'then arrives');
  eq(s.story.flags[FLAG], true, 'the way is open');
  ok(!isEligible(ARK, 4, s), 'and the beaten Ark does not cross the lanes again');
  ok(isEligible(ARK, 4, newGameState()), 'it does while it still stands');
}

section('any other fight');
{
  const s = useState(gs());
  jump(quiet, 'q_hush_pickets');
  play(inScene('shipcombat'), 0);
  const resume: TravelResume = (r.engine.scenes.current as unknown as { params: { returnTo: { params: { resume: TravelResume } } } }).params.returnTo.params.resume;
  eq(resume.enemy, 'hushed_picket', 'pickets');
  finish('win');
  ok(play(inScene('ship')), 'arrives');
  ok(!s.story.flags[FLAG], 'does not open the way');
}

section('wounded crew');
{
  const s: GameState = useState(gs(), [robot(0, 'bay', 1), robot(1, null, 40), robot(2, 'engines')]);
  jump(quiet, 'q_hush_pickets');
  play(inScene('shipcombat'), 0);
  const crew = r.fight().b.player.crew;
  eq(crew.find((c) => c.id === 'c0')!.hp, 100, 'the hours of a jump mend old wounds before the next fight');
  crew.find((c) => c.id === 'c1')!.hp = 12;
  finish('win');
  play(inScene('ship'));
  eq(s.ship.crew.map((c) => c.hp).join(), '100,12,100', 'wounds from this fight are kept on arrival');
  jump(quiet === s.galaxy.current ? worlds.findIndex((w, i) => w.sector === 4 && i !== quiet && i !== WORLD.CANTOR) : quiet, false);
  play(inScene('ship'));
  eq(s.ship.crew.map((c) => c.hp).join(), '100,100,100', 'and mended by the next jump');
}

eq(r.errors.join(), '', 'no errors on the way');
done('travel');
