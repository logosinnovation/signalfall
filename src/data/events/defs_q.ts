// Travel events, part Q: The Quiet (sector 4). Tense approach events; the dread builds and the signal thins.
// Choir and Warden may be named here. Combat is hard: pickets, Seeder sentinels, and once, the Warden's ark.

import type { EventDef } from '../../contracts/gameplay';
import { ENG, MIL, SCI, SCO, ch, ev, fuel, link, o, sys } from './dsl';

export const DEFS_Q: EventDef[] = [
  ev('q_threshold', 'The Threshold',
    'Your radio does not crackle. It does not hiss. It just stops, like a held breath. The silence has weight. It presses on the glass.',
    [4], 10, ['quiet'], [
      ch('Push on.', o('You push on. The silence follows, politely, like a guest who knows the way.', { next: 'q_dead_air' })),
      ch('Rig a hand-crank loop radio.', o('A short-range loop, hand-cranked, copper and wire. Your crew can talk to each other again. That is enough.', { health: 5, scrap: 10, flag: 'quiet_loop' }), ENG),
      ch('Fly by sight alone.', o('No instruments. You steer by the stars. It is the cleanest flying of your life.', { fuel: 1, scrap: 10 }), SCO),
      ch('Measure the quiet.', o('The silence is not an absence. It is a pressure: a wide, even band laid over everything, like a hand over a mouth.', { items: { datashard: 2 }, flag: 'quiet_measured' }), SCI),
      ch('Signal the squad by hand.', o('Old tricks, old discipline. Your ship holds formation with its own robot by flashes alone.', { scrap: 15, health: 3 }), MIL),
    ]),
  link('q_dead_air', 'Dead Air',
    'Deeper in, your own footsteps in the corridor sound loud. The air tastes of metal. Nothing on any dial is awake except the clock.',
    [4], ['quiet'], [
      ch('Keep going.', o('The lane narrows. Ahead, a faint, patient light. You keep your eyes on it.', { next: 'q_listening_dark' })),
      ch('Run slow, no thrust noise.', o('You coast on momentum, engines cold. The lane forgives you.', { fuel: 1, next: 'q_listening_dark' }), SCO),
      ch('Patch the dead sensors.', o('A shadow of a signal returns: a kilometer of range, no more. Enough to avoid a collision.', { scrap: 10, next: 'q_listening_dark' }), ENG),
      ch('Read the quiet\'s pattern.', o('Under the nothing there is a steady note, one long exhale. It is not a jammer. It is a warning.', { items: { datashard: 1 }, next: 'q_listening_dark' }), SCI),
    ]),
  link('q_listening_dark', 'The Listening Dark',
    'Hushed ships float in the dark, hundreds of them, still as buoys. All faced the same way. When you pass, none of them turns.',
    [4], ['quiet'], [
      ch('Slip through in silence.', o('You pass between them like a thought. The back of your neck feels very cold.', { scrap: 10, health: -3 })),
      ch('Sweep for a route.', o('A narrow, quiet channel. You pick your way through without brushing a hull.', { scrap: 20 }), SCO),
      ch('Fire a warning shot.', o('A single flash. Every ship turns at once. Then they open fire.', { combat: 'hushed_picket' }), MIL),
      ch('Hum to them, low.', o('One by one, the nearest ships tip, as if bowing. A path opens. You do not look back.', { health: 6, items: { datashard: 1 } }), SCI),
    ]),
  ev('q_hush_pickets', 'The Wall',
    'A wall of pickets spans the lane, hull to hull. Their eyes glow magenta. They are not hailing. They are waiting.',
    [4], 8, ['quiet', 'patrol'], [
      ch('Fight through.', o('You breach the wall. It closes behind you.', { combat: 'hushed_picket' })),
      ch('Turn back and find another lane.', o('The long way round. The quiet feels no shorter.', { fuel: -2 }), fuel(2)),
      ch('Find the seam.', o('A gap the width of a ship. You slip through, scraping paint.', { hull: -1, scrap: 20 }), SCO),
      ch('Overcharge and ram a gap.', o('You come out the other side of the wall with a smoking bow and a very silent crew.', { hull: -4, scrap: 25, items: { alloy: 2 } }), sys('weapons', 3)),
    ]),
  ev('q_echo_of_you', 'Your Own Voice',
    'On a channel you did not open, your own voice, from three days ago, reading your ship\'s name and role to the dark.',
    [4], 7, ['quiet', 'hush'], [
      ch('Listen to the end.', o('It reads out your orders, your fuel, your crew. A very patient inventory. At the end it says: "Thank you."', { health: -5, items: { datashard: 1 } })),
      ch('Jam the transmission.', o('A hard, loud jam. The voice breaks into birdsong, then nothing. You feel ashamed, without knowing why.', { items: { datashard: 1 }, health: -3 }), ENG),
      ch('Trace its source.', o('It is not coming from outside. It is coming back from a point far out and it is faint, like a face reflecting in a pond.', { items: { datashard: 2, antenna: 1 }, flag: 'echo_back' }), SCI),
      ch('Go dark and drift.', o('You stop transmitting. The voice fades out, confused, like a child.', { fuel: -1, health: 3 }), { role: 'scout', fuel: 1 }),
    ]),
  ev('q_empty_lane', 'The Empty Lane',
    'The lane is clean. No debris, no traffic, no stars on the near side. The whole lane feels freshly swept, as if by a patient broom.',
    [4], 8, ['quiet'], [
      ch('Fly the middle.', o('Nothing. Nothing at all. It is the worst thing you have ever flown.', { health: -3, scrap: 5 })),
      ch('Hug the wall.', o('A thin edge of debris and old stars. The safest lane in the sector.', { fuel: -1 }), fuel(1)),
      ch('Map the sweep.', o('The lane was swept by something very careful and very large. Its path points straight at the heart of the Quiet.', { items: { datashard: 2 }, flag: 'quiet_swept' }), SCO),
      ch('Sample the clean space.', o('Even the dust is gone. The vacuum is the cleanest anyone has measured. It is almost beautiful.', { items: { datashard: 1, sample: 2 } }), SCI),
    ]),
  ev('q_seeder_gate', 'The Seeder Gate',
    'A tall Seeder ring hangs across the lane, a slow sentinel at its hub. In perfect Common, softly: "You are loud. Please turn back."',
    [4], 7, ['quiet', 'relic'], [
      ch('Turn back.', o('The ring shrinks behind you. You lose fuel, but you keep your voice.', { fuel: -2 }), fuel(2)),
      ch('Explain yourself, gently.', o('You say who you are and what you want, quietly. The ring thinks about it for a long time. Then it dims and lets you pass.', { health: 4, items: { datashard: 1 } })),
      ch('Fight the sentinel.', o('It does not want to fight. That is not the same as it not being able to.', { combat: 'seeder_sentinel' })),
      ch('Decode its request.', o('Beneath the Common, a second message in an older tongue: "We are keeping them safe." A name follows, in a script you can almost read.', { items: { datashard: 3 }, flag: 'gate_decoded' }), SCI),
      ch('Hack the ring\'s hinges.', o('The ring opens like an eye. A quiet moment, then you are through, a little too easily.', { scrap: 15, items: { logic: 1 }, hull: -1 }), ENG),
    ]),
  ev('q_last_buoy', 'P-1, Again',
    'A battered human marker buoy, painted with a faded P-1. The last in a trail. Beyond it nothing marks the lane. The paint is still tacky.',
    [4], 6, ['quiet', 'once'], [
      ch('Salute and move on.', o('You salute the lost. The buoy\'s light blinks green once, as if returning it.', { health: 6 })),
      ch('Read the buoy\'s last log.', o('"Day 204. The quiet is not empty. We have stopped shouting. We are learning to hear. Do not shout." The log ends.', { items: { datashard: 2 }, flag: 'p1_last_log' }), SCO),
      ch('Rewire the buoy to broadcast.', o('You give the buoy a voice. It speaks one word, softly, into the dark: "Here." Something in the dark murmurs back.', { items: { datashard: 1, antenna: 1 }, health: 5 }), ENG),
      ch('Scan the paint.', o('The paint is less than a day old. Somebody has been repainting the marker for decades. Somebody patient.', { items: { datashard: 2, sample: 1 }, flag: 'p1_last_log' }), SCI),
    ]),
  ev('q_the_listeners', 'The Listeners',
    'Hundreds of ships hold still in a ring, antennas inward. Not hostile. They are listening to something at the center of the ring. Something very low.',
    [4], 7, ['quiet'], [
      ch('Join the ring.', o('You hold still. Minutes pass. Under your seat, you feel a very low chord, like a breath through a great pipe. You do not want to leave.', { health: 8, items: { datashard: 1 } })),
      ch('Break the ring.', o('You smash through with hard thrust. The ring scatters. A wave of static pours over you. A crew member cries out.', { hull: -3, scrap: 15, combat: 'hushed_picket' }), MIL),
      ch('Read the ring\'s focus.', o('Every antenna points to the center. At the center: nothing. And then, if you tune just so, a very low voice.', { items: { datashard: 3 }, flag: 'listeners_focus' }), SCI),
      ch('Slip behind a listener.', o('You hang behind one of the ships, a shadow on a shadow. You hear what it hears for ten seconds. You will remember it for longer.', { items: { datashard: 2, lens: 1 }, health: -2 }), SCO),
    ]),
  ev('q_ark_shadow', 'The Ark\'s Shadow',
    'A shadow longer than a city slides across the lane. A single great ship, old and bright with magenta. It does not look like anything built by people.',
    [4], 4, ['quiet', 'once', 'noflag:warden_ark_defeated'], [
      ch('Hide in its shadow.', o('You hold silent while it passes, a mountain of slow metal. When it is gone, the quiet feels a size smaller.', { scrap: 20, health: -3, items: { datashard: 1 } })),
      ch('Run.', o('You burn for the edge. The ark never turns. You feel you were let go.', { fuel: -2, hull: -2 }), fuel(2)),
      ch('Hail it.', o('The ark turns and opens a mouth of light. It was not built to talk. It was built to guard.', { combat: 'warden_ark' })),
      ch('Scan the ark\'s hull markings.', o('Ancient Seeder script, polished smooth by dust. A single word, often repeated: "Protect." Not "destroy." Protect.', { items: { datashard: 3 }, flag: 'ark_markings' }), SCI),
    ]),
];
