// Finale cutscenes and interactions: landing, act transitions, the partner's crossing, the Warden at the core,
// the choice, the beacon home, the drag-back when downed, Ask [H] and the post-game revisit.

import {
  all, banner, camFollow, camPan, camZoom, choose, fadeIn, fadeOut, flash, say, sfx, shake, tween, ease, walkTo, type Actor, type Co,
} from '../../engine';
import type { Role } from '../../contracts/state';
import { cantorFragmentsBeat, finaleChoiceBeat, gateContext, getBeat, getHint, pickBanter } from '../../data/story';
import { gs, log, setFlag } from '../../game';
import { SPOTS } from './map';
import { finaleStage, setFinaleStage } from './state';
import {
  BEACON_LINES, CANCEL_LINES, CORE_APPROACH, DOWNED_LINES, GATE_ONE_NUDGE, GATE_TWO_NUDGE, LATTICE_CLEAR, PARTNER_GATE, WARDEN_COLOR,
  playFinaleBeat, revisitLines, wardenThroughRobot,
} from './lines';
import type { FinaleScene } from './scene';

const robotRole = (): Role => gs().robot.role ?? gs().player.role ?? 'engineer';
const T = (sc: FinaleScene, s: number): number => (sc.engine.fast ? 0.01 : s);

function party(sc: FinaleScene): Actor[] {
  return [sc.player, sc.robot, sc.juno, sc.partnerBot].filter((a): a is Actor => !!a);
}

// ───────────────────────────── act (a): landing ─────────────────────────────
export function* landing(sc: FinaleScene): Co {
  const sh = sc.shuttle!;
  for (const a of party(sc)) a.hide();
  sh.obj.position.y = 10;
  sc.camera.lookAt(sh.x, sh.z + 1, true);
  yield* fadeIn(T(sc, 1.2));
  sc.fx?.strike(8, 58, true);
  yield* sh.land(T(sc, 2.6));
  yield T(sc, 0.3);
  sfx('door_open');
  for (const a of party(sc)) {
    a.show();
    sc.particles.burst('puff', a.x, 0.3, a.z, 6, { radius: 0.4 });
  }
  sc.snapParty();
  yield* walkTo(sc.player!, SPOTS.landing.x, SPOTS.landing.z - 1.2, { timeout: T(sc, 1.5) });
  yield* banner("Cantor's Deep", 'TQ-499 • Gas giant • The Quiet', { wait: false });
  // camera moment: the descent ahead, the lattice, the eye
  yield* camPan(SPOTS.lattice.x, SPOTS.lattice.z, T(sc, 2.2));
  sc.fx?.strike(30, 40, true);
  yield* camPan(SPOTS.core.x, SPOTS.core.z - 2, T(sc, 2.4));
  yield* camZoom(0.8, T(sc, 1));
  yield* playFinaleBeat(getBeat('cantor_arrival'), {
    cue: (name) => (name === 'sfx' ? true : undefined),
    onLine: (l) => {
      if (l.name?.startsWith('Warden')) {
        sc.warden?.play('speak', { then: 'auto' });
        sc.camera.shake(0.05, 0.3);
      }
    },
  });
  yield* camZoom(1, T(sc, 0.6));
  yield* camPan(SPOTS.lattice.x, SPOTS.lattice.z + 3, T(sc, 1.4));
  yield* playFinaleBeat(cantorFragmentsBeat(gs().story.choirFragments));
  yield* camFollow(sc.player!, T(sc, 1));
  log('story', "Landed on Cantor's Deep, the source of the Hush.");
  sc.setActObjective();
}

export function* resumeEntry(sc: FinaleScene): Co {
  yield* fadeIn(T(sc, 0.6));
  yield* banner("Cantor's Deep", finaleStage() >= 3 ? 'The core' : 'The outer lattice', { wait: false });
  sc.setActObjective();
}

export function* coreEntry(sc: FinaleScene): Co {
  yield* fadeIn(T(sc, 0.4));
  if (finaleStage() === 3) yield* wardenScene(sc);
}

export function* latticeCleared(sc: FinaleScene): Co {
  yield T(sc, 0.6);
  sfx('relay_tune');
  yield* sc.fx!.swell(1.15, T(sc, 1.6));
  yield* say('robot', LATTICE_CLEAR[robotRole()]);
  yield* say('partner', 'The song got louder. Like it noticed us. Okay. Onward. Carefully.');
  const g = sc.layout.gates[0];
  yield* camPan(g.use.x, g.use.z - 1, T(sc, 1.1));
  yield* say('robot', GATE_ONE_NUDGE);
  yield* camFollow(sc.player!, T(sc, 0.8));
  sc.setActObjective();
}

// ───────────────────────────── act (b): the crossings ─────────────────────────────
export function* partnerGateIntro(sc: FinaleScene): Co {
  const g = sc.layout.gates[1];
  yield* camPan(g.use.x, g.use.z - 1.5, T(sc, 0.9));
  yield* say('partner', PARTNER_GATE[sc.partnerRole]);
  yield* say('robot', GATE_TWO_NUDGE);
  yield* camFollow(sc.player!, T(sc, 0.7));
  sc.setActObjective();
}

export function* afterGate(sc: FinaleScene, id: string, assist: boolean): Co {
  yield { until: () => !sc.inCutscene };
  if (id === sc.layout.gates[0].id) {
    setFinaleStage(2);
    const b = pickBanter(sc.partnerRole, 'gate', 499);
    sc.ui.toast(`${(gs().partner.name || 'Juno').split(' ')[0]}: "${b.t.replace(/\{[^}]*\}/g, '').trim()}"`, `i_role_${sc.partnerRole}`, 4);
  } else {
    setFinaleStage(3);
    if (assist) sc.ui.toast('Partner Assist: the way to the core is open', `i_role_${sc.partnerRole}`);
    sc.fx?.strike(18, 14, true);
    sc.run(sc.fx!.swell(1.2, T(sc, 2)), 'swell');
    sfx('relay_lock');
  }
  sc.setActObjective();
}

// ───────────────────────────── act (c): the Warden ─────────────────────────────
export function* wardenScene(sc: FinaleScene): Co {
  if (sc.wardenBusy) return;
  sc.wardenBusy = true;
  const w = sc.warden!, r = sc.robot!;
  let possessed = false;
  try {
    sc.combat?.clearEnemies();
    yield* say('robot', CORE_APPROACH[robotRole()]);
    yield* walkTo(sc.player!, SPOTS.core.x, SPOTS.core.z - 2.5, { timeout: T(sc, 2) });
    yield* camPan(SPOTS.dais.x, SPOTS.dais.z - 2.7, T(sc, 1.6));
    // the eye rises out of the clouds
    const h0 = w.hover;
    w.hover = h0 - 5;
    w.show();
    sfx('jump_charge', { volume: 0.7 });
    sc.fx?.strike(14, 2, true);
    yield* all(shake(0.12, T(sc, 2)), tween(T(sc, 2.4), (t) => { w.hover = h0 - 5 + 5 * t; }, ease.out));
    yield* camZoom(1.4, T(sc, 1.2));
    yield* playFinaleBeat(getBeat('finale_warden'), {
      possessed: () => possessed,
      cue: (name) => {
        if (name !== 'robot_possessed') return;
        possessed = true;
        r.glowTint(WARDEN_COLOR, 1);
        r.flash(WARDEN_COLOR, 0.5);
        sc.particles.burst('glitch', r.x, r.y + 0.6, r.z, 16, { radius: 0.4 });
        sfx('static_burst', { volume: 0.6 });
        return shake(0.1, 0.5);
      },
      onLine: (l) => speakAnim(sc, l.s, possessed),
    });
    setFinaleStage(4);
    setFlag('finale_warden_heard');
    sc.setActObjective();
    yield* choice(sc, () => possessed);
  } finally {
    r.glowTint('#ffffff', 0);
    sc.wardenBusy = false;
  }
}

function speakAnim(sc: FinaleScene, s: string | null, possessed: boolean): void {
  if (s === 'warden') {
    sc.warden?.play('speak', { then: 'auto' });
    if (possessed && sc.robot) {
      sc.robot.play('ability', { then: 'auto' });
      sc.robot.flash(WARDEN_COLOR, 0.25);
      sc.particles.burst('sparkles', sc.robot.x, sc.robot.y + 0.8, sc.robot.z, 6, { radius: 0.3, color: WARDEN_COLOR });
    }
  }
}

/** The choice (finaleChoiceBeat). 'ending' cues hand off to the ending scene; 'cancel' returns to the field. */
export function* choice(sc: FinaleScene, possessed: () => boolean = () => true): Co {
  const n = gs().story.choirFragments;
  sc.pending = null;
  yield* playFinaleBeat(finaleChoiceBeat(n), {
    possessed,
    cue: (name, arg) => {
      if (name !== 'ending') return;
      sc.pending = arg === 'silence' || arg === 'share' ? arg : null;
      return true;
    },
    onLine: (l) => speakAnim(sc, l.s, possessed()),
  });
  if (sc.pending) {
    yield* finish(sc, sc.pending);
    return;
  }
  sc.ui.toast(`Choir Fragments: ${n} of 3`, 'i_fragment');
  for (const [s, t] of CANCEL_LINES) yield* say(s, t);
  yield* camZoom(1, T(sc, 0.6));
  yield* camFollow(sc.player!, T(sc, 0.8));
  sc.setActObjective();
}

/** Leave for the ending scene (the ending scene writes the final state and the post-game save). */
export function* finish(sc: FinaleScene, kind: 'silence' | 'share'): Co {
  sc.leaving = true;
  log('story', kind === 'share' ? 'At the core of Cantor\'s Deep, we chose to Share the Sky.' : 'At the core of Cantor\'s Deep, we chose to Silence the Lattice.');
  yield* flash(kind === 'share' ? '#9ff4ff' : '#ffffff', T(sc, 0.4));
  sc.engine.goto('ending', { ending: kind }, 'fade');
  yield 1;
}

export function* talkWarden(sc: FinaleScene): Co {
  if (sc.revisit) {
    for (const [s, t] of revisitLines(gs().story.ending)) yield* say(s === 'warden' ? 'warden' : s, t);
    return;
  }
  const st = finaleStage();
  if (st === 3) return yield* wardenScene(sc);
  if (st < 3) {
    yield* say('robot', 'Not yet. The core is still sealed. I can hear it from here, though.');
    return;
  }
  sc.robot?.glowTint(WARDEN_COLOR, 1);
  try {
    yield* camPan(SPOTS.dais.x, SPOTS.dais.z - 2.7, T(sc, 1));
    yield* camZoom(1.4, T(sc, 0.8));
    yield* say(wardenThroughRobot(), '...small one. You are still here. We are still listening.');
    yield* choice(sc);
  } finally {
    sc.robot?.glowTint('#ffffff', 0);
  }
}

// ───────────────────────────── utility ─────────────────────────────
export function* beacon(sc: FinaleScene): Co {
  if (sc.leaving) return;
  const i = yield* choose(sc.revisit ? BEACON_LINES.revisit : BEACON_LINES.prompt, ['Lift off', 'Stay']);
  if (i !== 0) return;
  sc.leaving = true;
  yield* walkTo(sc.player!, sc.shuttle!.x, sc.shuttle!.z + 1.4, { timeout: T(sc, 2) });
  for (const a of party(sc)) a.hide();
  sfx('door_close');
  yield T(sc, 0.2);
  yield* sc.shuttle!.liftOff(T(sc, 1.8));
  log('mission', "Lifted off from Cantor's Deep.");
  sc.engine.goto('ship', { returned: 499 }, 'fade');
  yield 1;
}

export function* downed(sc: FinaleScene): Co {
  const p = sc.player!;
  sc.ui.flash('#ff5a5f', 0.4);
  p.play('ko', { then: 'hold' });
  yield T(sc, 0.6);
  yield* say('robot', DOWNED_LINES[robotRole()]);
  yield* fadeOut(T(sc, 0.8));
  const st = finaleStage();
  const at = st >= 3 ? SPOTS.core : st >= 2 ? SPOTS.spill : st >= 1 ? { x: 18, z: 49 } : SPOTS.landing;
  sc.combat?.revive(60);
  gs().player.health = Math.max(gs().player.health, 60);
  gs().stats.evacuations++;
  sc.teleportPlayer(at.x, at.z, 'up');
  sc.snapParty();
  p.play(null);
  yield* fadeIn(T(sc, 0.8));
  yield* say('partner', 'You scared me. Do not do that again. Okay. Again, but carefully.');
}

export function* ask(sc: FinaleScene): Co {
  const st = finaleStage();
  const role = robotRole();
  sc.robot?.play('ability', { then: 'auto' });
  sfx(`robot_beep_${role}` as 'robot_beep_engineer');
  const p = sc.player!;
  const near = sc.layout.gates.find((g) => Math.hypot(g.use.x - p.x, g.use.z - p.z) < 6 && !(g.id in (gs().ext['finale.gates'] as object ?? {})));
  let line: string;
  if (near) line = getHint(role, gateContext(near.type), sc.askN);
  else if (sc.combat?.aggro) line = getHint(role, 'combat', sc.askN);
  else if (gs().player.health < 35) line = getHint(role, 'low_health', sc.askN);
  else if (st < 1) line = 'The towers with the magenta prisms are jamming nodes. Take them down and the lattice goes quiet.';
  else if (st < 2) line = GATE_ONE_NUDGE;
  else if (st < 3) line = GATE_TWO_NUDGE;
  else if (st < 4) line = 'The core is north. The voice is north. Everything is north.';
  else line = 'The Warden is waiting at the dais. Or we can go home and come back with more of the song.';
  sc.askN++;
  yield* say('robot', line);
}

export function* revisitEntry(sc: FinaleScene): Co {
  yield* fadeIn(T(sc, 0.8));
  yield* banner("Cantor's Deep", gs().story.ending === 'share' ? 'The sky is singing' : 'The quiet after', { wait: false });
  sc.setActObjective();
}
