// Departure mode (after the Station X briefing): the service lift from Station X opens into Hangar Nine, the
// Galactic Cruiser Series 3 is revealed (camera pan, floodlights), Juno and the robots walk up the ramp, and the
// party boards (ship { boarding: true }). Arriving any other way (Continue), the ramp is an interactable.

import { all, camFollow, camPan, camZoom, fadeOut, say, shake, walkTo, type Co } from '@/engine';
import { gs, log, setObjective, sfxSafe } from '@/game';
import { P } from './map';
import type { NovaScene } from './index';

const fastS = (sc: NovaScene, s: number): number => (sc.engine.fast ? 0 : s);

export function setupDeparture(sc: NovaScene): void {
  sc.addProp({ type: 'billboard', id: 'cruiser', x: P.cruiser.x, z: P.cruiser.z, sprite: 'prop_cruiser', radius: 1.0 });
  // the boarding ramp: a sloped box to the hatch, lit by floodlights
  sc.addProp({ type: 'box', id: 'ramp', x: P.ramp.x, z: P.ramp.z - 0.6, w: 1.4, d: 1.8, h: 0.25, top: 't_warning_stripe', sides: '#5b6378', collide: false });
  sc.dir.add({ x: P.cruiser.x - 2, y: 3.2, z: P.cruiser.z + 2.5, color: '#ffe8c8', intensity: 5, range: 10, tag: 'hangar', bias: 3 });
  sc.addInteractable({ id: 'board_cruiser', x: P.ramp.x, z: P.ramp.z, radius: 1.6, label: 'Board the Galactic Cruiser', handler: () => board(sc) });
  setObjective('Get to your ship: {c:cyan}Hangar Nine{/c}', { scene: 'nova', x: P.ramp.x, z: P.ramp.z });
}

/** Coming up the service lift from Station X: the reveal and the boarding run on their own. */
export function* departureArrive(sc: NovaScene): Co {
  const fromLift = (sc.params.spawn ?? 'hangar') === 'hangar' && !sc.params.resume;
  sc.ui.banner('Hangar Nine', 'Galactic Cruiser Series 3', 2.6);
  if (!fromLift) return;
  sfxSafe('thrusters', { volume: 0.3 });
  yield fastS(sc, 0.8);
  yield* board(sc);
}

export function* board(sc: NovaScene): Co {
  const p = sc.player!;
  const j = sc.actor('juno');
  sfxSafe('door_open');
  sc.camera.follow = null;
  sc.particles.burst('smoke', p.x, 0.3, p.z, 10, { radius: 0.8 });
  // the reveal: pan across the Cruiser under the floodlights
  yield* all(camPan(P.cruiser.x, P.cruiser.z, fastS(sc, 2.2)), camZoom(1.15, fastS(sc, 2.2)));
  sfxSafe('thrusters', { volume: 0.4 });
  if (j) yield* say('juno', 'There she is. Galactic Cruiser Series 3. Tell me you are not grinning. I am grinning.');
  yield* say('robot', 'Hull: pristine. Engines: warm. Snack drawers: unknown. I am optimistic.');
  sc.partnerPaused = true;
  if (sc.follower) sc.follower.paused = true;
  const r = sc.robot;
  // everyone up the ramp
  yield* all(
    walkTo(p, P.ramp.x, P.ramp.z, { timeout: fastS(sc, 5) }),
    ...(r ? [walkTo(r, P.ramp.x + 0.9, P.ramp.z + 0.3, { timeout: fastS(sc, 5) })] : []),
    ...(j ? [walkTo(j, P.ramp.x - 0.9, P.ramp.z + 0.3, { timeout: fastS(sc, 5) })] : []),
  );
  yield* camPan(P.ramp.x, P.ramp.z - 1, fastS(sc, 0.8));
  sfxSafe('airlock_cycle');
  for (const a of [p, r, j, sc.actor('partner_robot')]) a?.hide();
  sc.particles.burst('sparkles', P.ramp.x, 1, P.ramp.z - 1, 18, { radius: 0.8 });
  yield* shake(0.08, 0.4);
  gs().clock.minutes = Math.max(gs().clock.minutes, 19 * 60);
  log('story', 'Boarded the Galactic Cruiser Series 3 in Hangar Nine with Juno.');
  yield* fadeOut(fastS(sc, 0.8));
  sc.engine.goto('ship', { boarding: true }, 'fade');
  yield 1;
  void camFollow;
}
