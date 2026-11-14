// The named people of Nova (prologue + departure): Wren and the first broken fragments, Chef Lin, Dr. Sato, Gizmo
// (who reacts to your robot), the checkpoint guard, the arrivals board, the Observatory telescope, the quarters
// bunk (wait until called), and the walk into Station X. The hub versions live in depart.ts.

import { fadeIn, fadeOut, say, sfx, type Co } from '@/engine';
import { getBeat, pickComm } from '@/data/story';
import { gs, isFlag, log, setObjective, sfxSafe } from '@/game';
import { recordComm, heardComms } from '@/game/ext/ship';
import { playBeat } from './kit';
import { lookThroughTelescope, type TelescopeView } from './worlds';
import { hubGizmo, hubLin, hubSato, hubWren } from './hub';
import { ALARM_MINUTES } from './alarm';
import type { NovaScene } from './index';

const GIZMO_ROBOT: Record<string, [string, string]> = {
  engineer: ['Treads, two manipulators and a welder I can feel from here. Somebody built you with love.', 'And correct torque. Thank you for noticing.'],
  scout: ['A flyer! Look at those rotor housings. Do not hover over my solder, please. Please.', 'I will hover over it very respectfully.'],
  scientist: ['A sensor drone with a sample bay. Oh, I would open you up so gently.', 'Opening requests go through my Specialist. And a form.'],
  military: ['Armored! Shield emitters, a cannon, and the politest posture I have ever seen.', 'Courtesy is the first layer of armor.'],
};

export function* talkWren(sc: NovaScene): Co {
  if (sc.mode === 'hub') return yield* hubWren(sc);
  if (sc.once('nova_wren_met')) {
    yield* playBeat(sc, getBeat('nova_wren_first'));
    recordComm('sx_0a');
    return;
  }
  yield* playBeat(sc, getBeat('nova_wren_repeat'));
  // another fragment cuts in
  const c = pickComm({ source: 'station_x', stage: 0, heard: heardComms() }, () => sc.engine.rng.next());
  yield* sfx('static_burst');
  yield* say('comms', c.pages.slice(0, 2));
  recordComm(c.id);
  yield* say('wren', 'There. Again. You heard it too. I am writing that down.');
}

export function* talkLin(sc: NovaScene): Co {
  if (sc.mode === 'hub') return yield* hubLin(sc);
  if (sc.once('nova_lin_met')) {
    yield* playBeat(sc, getBeat('nova_lin'));
    return;
  }
  yield* say('lin', isFlag('alarm') ? 'Go! The noodles will wait. I will not, but they will.' : 'Back already? Eat slower. The Moon is not going anywhere.');
}

export function* talkSato(sc: NovaScene): Co {
  if (sc.mode === 'hub') return yield* hubSato(sc);
  if (sc.once('nova_sato_met')) return yield* playBeat(sc, getBeat('nova_sato'));
  yield* say('sato', 'Still leaning east. I put a ruler beside them. They leaned at the ruler, too.');
}

export function* talkGizmo(sc: NovaScene): Co {
  if (sc.mode === 'hub') return yield* hubGizmo(sc);
  const role = gs().player.role ?? 'engineer';
  if (sc.once('nova_gizmo_met')) {
    yield* playBeat(sc, getBeat('nova_gizmo'));
    const [g, r] = GIZMO_ROBOT[role]!;
    sc.robot?.face(sc.actor('gizmo')!);
    sfxSafe(`robot_beep_${role}` as 'robot_beep_engineer');
    yield* say('gizmo', g);
    yield* say('robot', r);
    return;
  }
  yield* say('gizmo', 'Your unit is still the best-looking thing in this workshop. Present company included.');
}

export function* talkGuard(sc: NovaScene): Co {
  if (sc.mode === 'departure') return yield* say('guard', 'Briefing is done, Specialist. Hangar Nine is south. Orange lights. Go fly.');
  if (isFlag('alarm')) return yield* say('guard', 'Through the gate, Specialist. The door with the red light. Go.');
  yield* say('guard', ['Station X is restricted. Wire, towers, the works.', 'If they want you in there, you will hear about it. Everyone will.']);
}

export function* hallScreen(sc: NovaScene): Co {
  sfxSafe('ui_open');
  const s = gs();
  if (sc.mode === 'hub') {
    yield* say(null, [`RELAYS ONLINE: ${s.stats.relaysRestored}. OUTER WORLDS RESPONDING: ${s.galaxy.restored.length}.`, 'DEPARTURES: Galactic Cruiser Series 3 on orbit duty. Status: {c:green}ACTIVE{/c}.']);
    return;
  }
  yield* say(null, ['ARRIVALS: The Phoenix, from Cape Meridian. On time.', `DEPARTURES: Delta Centauri, colonization tour. Tomorrow 09:00. Status: {c:amber}HOLD{/c}.`]);
}

const VIEWS: TelescopeView[] = [
  { kind: 'earth', title: 'Earth', text: 'Home. Four hundred thousand kilometers and one very long goodbye away.' },
  { kind: 'halcyon', title: 'Halcyon', text: 'The closest colony. Green valleys, two thousand people. Harvest week, by the look of it.' },
  { kind: 'ocean', title: 'A water world', text: 'Floating towns ride the swells. Somebody down there paints their roofs yellow.' },
  { kind: 'ice', title: 'An ice world', text: 'Research domes under the frost. The lamps make a little ring of gold.' },
  { kind: 'magma', title: 'A magma world', text: 'A robot-only forge site. The furnaces still glow, all on their own.' },
  { kind: 'gas', title: 'A gas giant', text: 'Platforms hang in the cloud bands. One of them blinks hello at the Moon every night.' },
  { kind: 'robot', title: 'A terraforming site', text: 'No people here, only robots building air. Their beacons blink in a slow line.' },
];

export function* telescope(sc: NovaScene): Co {
  sfxSafe('door_open', { volume: 0.4 });
  if (sc.engine.fast) return;
  yield* lookThroughTelescope(sc.ui, VIEWS, sc.engine.art);
  if (sc.once('nova_telescope')) yield* say('robot', 'So many worlds. I would like to visit every one. Twice.');
}

export function* restBunk(sc: NovaScene): Co {
  const s = gs();
  const target = ALARM_MINUTES - 5;
  if (s.clock.minutes >= target) return yield* say('robot', 'No time for a nap. Something is about to happen. I can feel it in my capacitors.');
  sfxSafe('sleep');
  yield* fadeOut(sc.engine.fast ? 0 : 0.8);
  s.clock.minutes = target;
  log('story', 'Rested in the crew quarters until early evening.');
  yield* fadeIn(sc.engine.fast ? 0 : 0.8);
  yield* say('robot', 'Seventeen fifty-five. You snored once. I will not tell anyone.');
}

export function* enterStationX(sc: NovaScene): Co {
  if (sc.mode === 'departure') return yield* say('guard', 'The briefing is over, Specialist. Hangar Nine. South side.');
  if (!isFlag('alarm')) return yield* say('guard', 'Restricted area. Come back when you are called.');
  if (sc.once('nova_sx_gate')) yield* playBeat(sc, getBeat('stationx_gate'));
  setObjective(null);
  sfxSafe('door_open');
  sc.engine.goto('stationx', {}, 'fade');
  yield 1;
}
