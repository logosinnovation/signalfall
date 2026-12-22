// The keys of a ship fight against what the screen says, and a crew rail that reaches everyone.
//   npx tsx tests/shipcombat/controls.test.ts
import { newGameState, type CrewMember } from '../../src/contracts/state';
import { hitTest, type HudModel } from '../../src/scenes/shipcombat/hud';
import { done, eq, ok, section } from './harness';
import { rig, robot } from './rig';

const r = rig();

function start(crew: CrewMember[] = [], weapons = ['pulse_laser']) {
  const s = newGameState();
  s.story.flags.shipcombat_tutorial = true;
  s.ship.crew = crew;
  s.ship.weapons = weapons;
  r.engine.scenes.warp('shipcombat', { state: s, enemy: 'raider_corvette', seed: 3, returnTo: { scene: 'ship' } });
  return r.fight();
}
const hint = () => r.draw().find((t) => t.includes('ROOM') && t.includes('CANCEL')) ?? '';

section('confirm key');
const buttons: [string, () => void][] = [['KeyE', () => r.key('KeyE')], ['Space', () => r.key('Space')], ['Enter', () => r.key('Enter')], ['gamepad A', () => r.pad(0)]];
for (const [name, press] of buttons) {
  const f = start();
  ok(f.paused, `${name}: a fight starts paused`);
  r.key('Digit1');
  eq(f.selWeapon, 0, `${name}: weapon 1 picked`);
  r.key('ArrowRight');
  press();
  eq(f.b.player.weapons[0]!.target, 'bay', `${name}: aims at the highlighted room`);
  ok(f.paused, `${name}: and leaves the fight paused`);
  press();
  ok(!f.paused, `${name}: with nothing picked it starts the fight`);
  r.key('KeyF');
  eq(f.selCrew, 'player', `${name}: crew picked`);
  r.key('ArrowRight');
  press();
  eq(f.b.player.crew[0]!.dest, 'sensors', `${name}: sends crew to the highlighted room`);
  ok(!f.paused, `${name}: and the fight goes on`);
}

section('what the screen says');
{
  const f = start([robot(0)]);
  r.tick(10);
  eq(hint(), '', 'no hint with nothing picked');
  ok(r.draw().includes('Space to begin'), 'Space begins the fight');
  r.key('Digit1');
  ok(/\[E \/ SPACE\] AIM 1 AT SHIELDS/.test(hint()), `keyboard hint names the confirm key and the room (${hint()})`);
  ok(!r.draw().includes('Space to begin'), 'and Space no longer claims to begin the fight');
  r.key('KeyX');
  eq(hint(), '', 'cancel removes it');
  eq(f.b.player.weapons[0]!.target, null, 'and aims nowhere');
  for (let i = 0; i < 3; i++) r.key('KeyF');
  ok(hint().includes('SEND UNIT 0 TO'), `crew hint names who goes where (${hint()})`);
  r.key('KeyX');
  r.pad(6);
  ok(hint().includes('[A] AIM 1'), `gamepad hint names its button (${hint()})`);
}

section('mouse');
{
  const f = start();
  r.draw();
  const mid = (q: { x: number; y: number; w: number; h: number }) => [q.x + q.w / 2, q.y + q.h / 2] as const;
  r.click(...mid(f.layout.cards[0]!));
  eq(f.selWeapon, 0, 'a click picks the weapon');
  r.key('Space');
  ok(!f.paused && f.b.player.weapons[0]!.target === null, 'Space still pauses and resumes while the mouse picks a room');
  r.click(...mid(f.layout.rooms.enemy.engines));
  eq(f.b.player.weapons[0]!.target, 'engines', 'a click on a room aims there');
  r.click(...mid(f.layout.cards[0]!));
  r.key('ArrowLeft');
  ok(hint().includes('AT ENGINES'), 'arrow keys take over at the current target');
}

section('crew rail');
for (const [w, weapons] of [[640, 1], [640, 4], [315, 4], [840, 2]] as const)
  for (const n of [0, 5, 8, 9, 16, 30, 60]) {
    r.size.w = w;
    const f = start(Array.from({ length: n }, (_, i) => robot(i)), Array(weapons).fill('pulse_laser') as string[]);
    r.draw();
    const L = f.layout;
    const at = `${w} px, ${weapons} weapons, ${n} robots`;
    eq(L.crew.length, n + 2, `${at}: everyone is on the rail`);
    const model = { b: f.b } as unknown as HudModel;
    const lost = L.crew.filter(({ id, r: q }) => {
      const hit = hitTest(L, model, q.x + q.w / 2, q.y + q.h / 2);
      return q.y + q.h > r.size.h || q.h < 4 || hit?.kind !== 'crew' || hit.id !== id;
    });
    eq(lost.length, 0, `${at}: everyone can be clicked, first lost ${lost[0]?.id}`);
  }

eq(r.errors.join(), '', 'no errors on the way');
done('controls');
