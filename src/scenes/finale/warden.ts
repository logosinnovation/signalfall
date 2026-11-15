// The Warden engagement (wardenSetup: 3 phases, kind 'warden', music 'warden', no withdraw). The build-up plays at
// the core; the checkpoint is the core itself: finale stage 3 persists, so after Signal lost the next descent lands
// at the core and the (short) build-up starts again. Win -> state.ext['finale.wardenBeaten'] and the beat + choice.

import { all, camPan, camZoom, ease, flash, say, sfx, shake, tween, walkTo, type Co } from '../../engine';
import type { Role } from '../../contracts/state';
import { gs, log, signalLost } from '../../game';
import { restoreUnit, unitFromCrew, unitFromLead, wardenSetup, writeCrew, writeLead } from '../../systems/battle';
import { hashSeed } from '../../systems/battle/rng';
import { runFinaleEngagement, type ForcedOutcome } from './engage';
import { CORE_APPROACH, WARDEN_COLOR } from './lines';
import { SPOTS } from './map';
import {
  WARDEN_AFTER, WARDEN_INTRO, WARDEN_INTRO_RETRY, WARDEN_RECHARGE, WARDEN_RETRY, WARDEN_RISE_PARTNER, WARDEN_RISE_ROBOT, WARDEN_ROLE_ANGLE,
} from './wardenlines';
import type { FinaleScene } from './scene';

const K_TRIES = 'finale.wardenTries';
const K_BEATEN = 'finale.wardenBeaten';

export function wardenTries(): number {
  const v = gs().ext[K_TRIES];
  return typeof v === 'number' ? v : 0;
}
export function wardenBeaten(): boolean {
  return gs().ext[K_BEATEN] === true;
}
export function resetWarden(): void {
  delete gs().ext[K_TRIES];
  delete gs().ext[K_BEATEN];
}

const T = (sc: FinaleScene, s: number): number => (sc.engine.fast ? 0.01 : s);
const robotRole = (): Role => gs().robot.role ?? gs().player.role ?? 'engineer';

/** The core's carrier floods the squad: every squad robot at full integrity and energy. */
export function rechargeSquad(): void {
  const s = gs();
  const lead = unitFromLead(s);
  restoreUnit(lead);
  writeLead(s, lead);
  for (const id of s.squad) {
    const c = s.ship.crew.find((x) => x.id === id);
    if (!c) continue;
    const u = unitFromCrew(c);
    restoreUnit(u);
    writeCrew(c, u);
  }
}

/** The eye rises out of the clouds behind the dais (skipped when it is already up). */
export function* riseEye(sc: FinaleScene, sec: number): Co {
  const w = sc.warden!;
  if (sc.eyeRisen) return;
  sc.eyeRisen = true;
  const h0 = w.hover;
  w.hover = h0 - 5;
  w.show();
  sfx('jump_charge', { volume: 0.7 });
  sc.fx?.strike(14, 2, true);
  yield* all(shake(0.12, T(sc, sec)), tween(T(sc, sec + 0.4), (t) => { w.hover = h0 - 5 + 5 * t; }, ease.out));
}

function* buildUp(sc: FinaleScene): Co {
  const r = sc.robot!, j = sc.juno, w = sc.warden!;
  yield* say('robot', CORE_APPROACH[robotRole()]);
  yield* walkTo(sc.player!, SPOTS.core.x, SPOTS.core.z - 2.5, { timeout: T(sc, 2) });
  try {
    sc.audio.setIntensity(1);
  } catch {
    /* audio optional */
  }
  yield* camPan(SPOTS.dais.x, SPOTS.dais.z - 2.7, T(sc, 1.6));
  sc.run(sc.fx!.swell(1.25, T(sc, 2.4)), 'swell');
  sc.fx?.strike(8, 6, true);
  yield T(sc, 0.4);
  sc.fx?.strike(28, 6, true);
  yield* riseEye(sc, 2);
  yield* camZoom(1.35, T(sc, 1));
  w.play('speak', { then: 'auto' });
  r.flash(WARDEN_COLOR, 0.3);
  sc.particles.burst('glitch', r.x, r.y + 0.6, r.z, 10, { radius: 0.4 });
  r.face(w);
  if (j) j.face(w);
  yield* say('robot', WARDEN_RISE_ROBOT[robotRole()]);
  yield* say('partner', WARDEN_RISE_PARTNER);
  yield* say('player', WARDEN_ROLE_ANGLE[sc.role]);
  sfx('static_burst', { volume: 0.7 });
  yield* all(shake(0.2, T(sc, 0.8)), camZoom(1.7, T(sc, 0.8)));
}

function* retryBuildUp(sc: FinaleScene): Co {
  yield* walkTo(sc.player!, SPOTS.core.x, SPOTS.core.z - 2.5, { timeout: T(sc, 1.5) });
  yield* camPan(SPOTS.dais.x, SPOTS.dais.z - 2.7, T(sc, 1));
  yield* riseEye(sc, 1);
  yield* camZoom(1.35, T(sc, 0.6));
  for (const [s, t] of WARDEN_RETRY) yield* say(s, t);
  sfx('static_burst', { volume: 0.6 });
  yield* all(shake(0.16, T(sc, 0.6)), camZoom(1.7, T(sc, 0.6)));
}

/** Build-up + the engagement. True = won; false = Signal lost (the game is already on its way to the bunk). */
export function* confrontWarden(sc: FinaleScene, force?: ForcedOutcome): Co<boolean> {
  if (wardenBeaten()) return true;
  const n = wardenTries();
  if (n > 0) yield* retryBuildUp(sc);
  else yield* buildUp(sc);
  gs().ext[K_TRIES] = n + 1;
  rechargeSquad();
  sc.ui.toast(WARDEN_RECHARGE, 'i_relay', 4);
  yield* flash('#ff4fd8', T(sc, 0.3));
  const base = wardenSetup(hashSeed('cantor-warden', gs().player.role ?? 'x'));
  // never a dead state: every failed try leaves the shell cracked (-10% integrity per try, at most -30%)
  const crack = Math.max(0.7, 1 - 0.1 * n);
  const enemies = crack < 1 ? base.enemies.map((u) => ({ ...u, integrity: Math.max(1, Math.round(u.integrity * crack)) })) : base.enemies;
  if (crack < 1) sc.ui.toast(`The Warden's shell is still cracked from last time: ${Math.round((1 - crack) * 100)}% integrity lost`, 'i_alert', 4);
  const setup = { ...base, enemies, seed: hashSeed(base.seed, 'try', n), intro: n > 0 ? WARDEN_INTRO_RETRY : WARDEN_INTRO };
  const res = yield* runFinaleEngagement(sc, setup, force);
  try {
    sc.audio.setIntensity(0);
  } catch {
    /* audio optional */
  }
  if (res.outcome !== 'win') {
    log('mission', "Cantor's Deep: the Warden's shell held. CORA pulled us out.");
    yield* signalLost(sc.engine, 'finale');
    return false;
  }
  gs().ext[K_BEATEN] = true;
  log('mission', "Cantor's Deep: the Warden's shell went still. Its mind woke underneath.");
  const w = sc.warden!;
  w.flash('#ffffff', 0.6);
  sc.particles.burst('sparkles', w.x, w.y + 2, w.z, 30, { radius: 1.2, color: '#6fe6ff' });
  yield* all(shake(0.1, T(sc, 0.8)), camZoom(1.4, T(sc, 0.8)));
  for (const [s, t] of WARDEN_AFTER) yield* say(s, t);
  return true;
}
