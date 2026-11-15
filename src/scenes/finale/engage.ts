// Finale engagements on the outer lattice: touch a pack -> openEngagement (auto when engine.fast). Win: the pack
// leaves, its warden node goes quiet. Withdraw: the pack ignores you for a few seconds. Lose: Signal lost (bunk);
// beaten groups stay beaten, so descending again picks up where you were.

import { say, type Co } from '../../engine';
import type { EngagementOutcome, EngagementResult, EngagementSetup } from '../../contracts/battle';
import { gs, log, signalLost } from '../../game';
import { openEngagement } from '../../ui/battle';
import { afterOutcome } from '../planet/encounters';
import type { EncounterUnit } from '../planet/units';
import { latticeQuiet } from './lattice';
import { CANTOR } from './state';
import type { FinaleScene } from './scene';

export type ForcedOutcome = 'win' | 'withdrew' | 'lose';

/** One engagement; never throws (a failure counts as a withdraw). `force` skips the screen (debug/tests). */
export function* runFinaleEngagement(sc: FinaleScene, setup: EngagementSetup, force?: ForcedOutcome): Co<EngagementResult> {
  const none = (outcome: EngagementOutcome): EngagementResult => ({ outcome, xp: {}, rebooted: [], salvaged: {}, turns: 0, seen: [] });
  if (force) return none(force);
  try {
    return yield* openEngagement(sc.engine, setup, { worldIndex: CANTOR, auto: sc.engine.fast || sc.autoEngage });
  } catch (e) {
    console.warn('[finale] engagement failed', e);
    return none(setup.canWithdraw ? 'withdrew' : 'lose');
  }
}

export function* engageLattice(sc: FinaleScene, u: EncounterUnit, force?: ForcedOutcome): Co<EngagementOutcome | null> {
  const lat = sc.lattice, units = lat?.units;
  if (!lat || !units || u.st.gone || sc.leaving) return null;
  const fast = sc.engine.fast, p = sc.player;
  for (const a of u.actors) {
    if (p) a.face(p);
    a.flash('#ff4fd8', 0.25);
  }
  sc.particles.burst('glitch', u.actors[0]!.x, 1.0, u.actors[0]!.z, 10, { radius: 0.4 });
  if (!fast) yield 0.35;
  const res = yield* runFinaleEngagement(sc, u.plan.setup, force);
  u.st = afterOutcome(u.st, res.outcome, units.time);
  units.graceUntil = units.time + 1.5;
  if (res.outcome === 'lose') {
    yield* signalLost(sc.engine, 'finale');
    return 'lose';
  }
  if (res.outcome === 'withdrew') {
    sc.ui.toast('Withdrawn. The pack loses interest for a few seconds.', 'i_alert', 3.5);
    return 'withdrew';
  }
  // win: rebooted robots beam up, the rest leave a glint; the pack's node goes quiet
  for (const a of u.actors) sc.particles.burst('sparkles', a.x, 0.5, a.z, 12, { radius: 0.4, color: res.rebooted.length ? '#6fe6ff' : '#ffb85c' });
  if (!fast) yield 0.5;
  units.remove(u);
  lat.silence(u.plan.group);
  gs().stats.enemiesDisabled++;
  for (const r of res.rebooted) {
    const c = gs().ship.crew.find((x) => x.id === r.uid);
    sc.ui.toast(`${c?.name ?? 'A rebooted robot'} beams up to the ship: it joins the crew`, 'i_crew', 4);
  }
  log('mission', `Cantor's Deep: the ${u.plan.group} warden node went quiet.`);
  if (!fast && !latticeQuiet()) yield* say('robot', 'One node down. The song is a little clearer here.');
  return 'win';
}
