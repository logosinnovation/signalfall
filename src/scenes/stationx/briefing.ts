// The Station X briefing, staged: lights dim, the projector comes on and shows the network, then the broken
// Halcyon fragment (sx_0a, recorded to the ship's comms log) through static, the kinds of outer worlds cycling on the
// screen, Halcyon as the first mission, the partner assignment and Juno Reyes bursting in late with their robot
// (juno_meet_<partner role>, trimmed of its hangar staging), then "Dismissed": lights up, stand, "Get to your ship".

import { camZoom, flash, say, sfx, shake, tween, walkTo, type Co } from '@/engine';
import { ROLE_LABEL } from '@/contracts/state';
import { getBeat, getComm, junoMeetBeat, type Beat } from '@/data/story';
import { emitChange, gs, log, partnerRole, setFlag, setObjective, sfxSafe, spawnPartner } from '@/game';
import { recordComm } from '@/game/ext/ship';
import { playBeat } from '../nova/kit';
import type { WorldKind } from '../nova/worlds';
import { SEAT, SX } from './map';
import type { StationXScene } from './index';

const ENTRANCE: Record<string, string> = {
  engineer: 'Not late! Here! Technically here. There was a robot, and I was under it, and then there was a door.',
  scout: 'Present! Sorry! My robot took the scenic route. Through the vents. Twice.',
  scientist: 'Sorry, sorry. A moss sample needed me. It is fine now. Well. It is not fine. But I am here.',
  military: 'Made it! The hangar door was stuck. It is not stuck anymore. It is also not much of a door anymore.',
};

function textOf(n: Beat[number]): string {
  if (!('t' in n)) return '';
  return Array.isArray(n.t) ? n.t.join(' ') : n.t;
}
const find = (b: Beat, s: string): number => b.findIndex((n) => textOf(n).includes(s));

/** Juno's meet beat without the hangar staging: from their first "Juno Reyes" line, narration dropped. */
function junoIntro(): Beat {
  const b = junoMeetBeat(partnerRole());
  const k = Math.max(0, b.findIndex((n) => 's' in n && n.s === 'juno' && textOf(n).includes('Juno Reyes')));
  return b.slice(k).filter((n) => !('s' in n && n.s === null) && !('cue' in n && n.cue === 'music'));
}

export function* briefing(sc: StationXScene): Co {
  const fast = sc.engine.fast;
  const s = gs();
  // lights down, projector up
  sfxSafe('ui_open');
  yield* tween(fast ? 0 : 1.4, (t) => {
    sc.dir.master = 1 - 0.72 * t;
    sc.beamOn = t;
  });
  sc.slideKind = 'network';
  sc.slideT = 0;
  yield* camZoom(1.2, fast ? 0 : 1.2);
  const beat = getBeat('stationx_briefing_full');
  const kOuter = find(beat, 'not all alike');
  const kFirst = find(beat, 'First mission');
  const kAlone = find(beat, 'not go alone');
  if (kOuter < 0 || kFirst < kOuter || kAlone < kFirst) {
    yield* playBeat(sc, beat);
  } else {
    yield* playBeat(sc, beat.slice(0, kOuter));
    // the fragment: the screen drops to static
    sc.slideKind = 'static';
    sc.slideT = 0;
    yield* sfx('static_burst');
    yield* flash('#ff4fd8', 0.12);
    yield* say('strand', 'This came in at fourteen hundred. It is the clearest thing we have. Listen.');
    const c = getComm('sx_0a');
    yield* say('comms', c ? c.pages.slice(0, 3) : '...this is Halc--n relay... *static* ...anyone... do you read...');
    recordComm('sx_0a');
    yield* sfx('static_burst');
    // the kinds of outer worlds, cycling on the screen
    const kinds: WorldKind[] = ['earthlike', 'ocean', 'ice', 'magma', 'gas', 'robot'];
    let ki = 0;
    sc.slideKind = kinds[0]!;
    const cycle = sc.run((function* () {
      for (;;) {
        yield fast ? 0.05 : 2.6;
        ki = (ki + 1) % kinds.length;
        sc.slideKind = kinds[ki]!;
        sc.slideT = 0;
        sfxSafe('ui_move', { volume: 0.4 });
      }
    })(), 'slides');
    yield* playBeat(sc, beat.slice(kOuter, kFirst));
    cycle.cancel();
    sc.slideKind = 'halcyon';
    sc.slideT = 0;
    sfxSafe('scan');
    yield* playBeat(sc, beat.slice(kFirst, kAlone + 1));
    yield* playBeat(sc, getBeat('stationx_partner_assign'));
    yield* juno(sc);
    yield* playBeat(sc, beat.slice(kAlone + 1));
  }
  // dismissed: lights up, stand
  sc.slideKind = null;
  yield* tween(fast ? 0 : 1.0, (t) => {
    sc.dir.master = 0.28 + 0.72 * t;
    sc.beamOn = 1 - t;
  });
  yield* camZoom(1, fast ? 0 : 0.8);
  s.partner.assigned = true;
  setFlag('briefed');
  log('story', 'Station X briefing: the outer worlds have gone silent. First mission: Halcyon. Partner: Juno Reyes.');
  emitChange();
  const p = sc.player!;
  p.play(null);
  sc.teleportPlayer(SEAT.x, SEAT.z + 1.1, 'down');
  if (sc.follower) sc.follower.paused = false;
  sc.partnerPaused = false;
  sc.snapParty();
  yield* playBeat(sc, getBeat('stationx_send_off'));
  setObjective('Get to your ship: the {c:cyan}service lift{/c} to Hangar Nine', { scene: 'stationx', x: SX.lift.x, z: SX.lift.z });
}

function* juno(sc: StationXScene): Co {
  const fast = sc.engine.fast;
  const s = gs();
  const pr = partnerRole();
  s.partner.role = pr;
  s.partner.assigned = true;
  sc.partner = spawnPartner(sc);
  const j = sc.actor('juno');
  const r = sc.actor('partner_robot');
  sc.partnerPaused = true;
  j?.place(SX.junoDoor.x, SX.junoDoor.z);
  r?.place(SX.junoDoor.x + 0.9, SX.junoDoor.z + 0.2);
  // the lift doors bang open
  sfxSafe('door_open');
  yield* shake(0.12, 0.35);
  sfxSafe(`robot_beep_${pr ?? 'engineer'}` as 'robot_beep_engineer');
  for (const a of sc.actors) if (a.id.startsWith('att')) a.face('right');
  if (j) yield* say('juno', ENTRANCE[pr ?? 'engineer']!);
  if (j) yield* walkTo(j, SEAT.x + 1.1, SEAT.z + 0.9, { timeout: fast ? 0 : 4 });
  if (r) yield* walkTo(r, SEAT.x + 3.1, SEAT.z + 0.9, { timeout: fast ? 0 : 2 });
  if (j && Math.hypot(j.x - SEAT.x, j.z - SEAT.z) > 3) j.place(SEAT.x + 1.1, SEAT.z + 0.9);
  if (r && Math.hypot(r.x - SEAT.x, r.z - SEAT.z) > 4) r.place(SEAT.x + 3.1, SEAT.z + 0.9);
  j?.face(sc.player!);
  for (const a of sc.actors) if (a.id.startsWith('att')) a.face('down');
  yield* say('strand', `Specialist Reyes. ${pr ? ROLE_LABEL[pr] : 'Specialist'}. Your partner. Introduce yourself. Briefly.`);
  yield* playBeat(sc, junoIntro());
}
