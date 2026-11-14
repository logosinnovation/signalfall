// Station X: the gate, the briefing (full and tight), the partner assignment, the walk to the ship.

import { C, L, N, ask } from '../types';
import type { Beat } from '../types';

const gate: Beat = [
  C('music', 'stationx'),
  N('Station X squats at the edge of the base. Razor wire. Watchtowers. Sodium floodlights turning the dust orange.'),
  L('guard', 'Specialist {player}. Badge. Helmet on until the airlock. The Colonel is waiting.', 'dry'),
  L('guard', 'Do not take it personally. Everybody who comes in here looks like this when they leave.', 'worried'),
  C('sfx', 'airlock_cycle'),
];

const sit: Beat = [
  N('A plain room. A long table. A wall of dark screens. Someone has set out a single chair.'),
  L('strand', 'Sit.', 'neutral'),
  N('You sit. The Colonel does not. Colonel Ruth Adebayo-Strand stands with her hands behind her back and looks at you for a long moment.'),
];

const briefingFull: Beat = [
  C('music', 'stationx'),
  L('strand', ['Specialist {player}. I will be quick, and I will be honest.', 'The Delta Centauri tour is cancelled.'], 'neutral'),
  L('strand', 'Eleven days ago, every outer world went quiet. All of them. At once.', 'neutral'),
  L('strand', ['About one hundred thousand citizens and robots live and work out there.', 'We have lost contact with every one of them.'], 'worried'),
  ask('What do you ask?', 'strand', [
    ['Are they alive?', [
      L('strand', ['We do not know. Some fragments get through. Cut in and out.', 'People saying their names. A relay repeating its own call sign. Then nothing.'], 'worried'),
    ]],
    ['What caused it?', [
      L('strand', ['We do not know that either. Command is calling it {c:magenta}the Hush{/c}.', 'The word is not scientific. Nobody could think of a better one.'], 'dry'),
    ]],
    ['Why us?', [
      L('strand', ['Because you are here, and you are trained, and I have run out of other people.', 'That is not an insult. That is the whole job.'], 'dry'),
    ]],
  ], 'strand_q1'),
  L('strand', ['The outer worlds are not all alike. Terraformed colonies. Robot-only terraforming sites.', 'Earth-like valleys, ocean worlds, ice, magma, gas giants with floating platforms.']),
  L('strand', 'What they have in common is a relay: one tower that keeps the world on the network.', 'neutral'),
  L('strand', 'Every relay is silent. We think each one can be restored by hand. That is where you come in.', 'neutral'),
  ask('What do you ask?', 'strand', [
    ['What is the danger?', [
      L('strand', ['Machines. Hushed ones. Robots that stopped answering and started guarding.', 'They are not evil. They are confused. They are also very strong.'], 'worried'),
    ]],
    ['What do I do about them?', [
      L('strand', ['Stop them without breaking them. Reboot them if you can. Salvage if you cannot.', 'Your robot is built for exactly this. You are, too.'], 'neutral'),
    ]],
  ], 'strand_q2'),
  L('strand', ['First mission: {c:cyan}Halcyon{/c}. The closest world. About two thousand colonists.', 'Reach the relay. Restore the signal. Report.']),
  L('strand', 'You will not go alone. Your partner is already assigned. Meet them at the hangar.', 'neutral'),
  L('strand', 'Your ship, the Galactic Cruiser Series 3, is on Pad Nine. Go there first.', 'neutral'),
  L('strand', ['One more thing, Specialist.', 'Whatever you hear out there, in the static, remember: they are people. Be kind.'], 'proud'),
  L('strand', 'Dismissed.', 'neutral'),
];

const briefingTight: Beat = [
  L('strand', ['Specialist {player}. Sit.', 'The Delta Centauri tour is cancelled. Every outer world has gone silent.'], 'neutral'),
  L('strand', 'About one hundred thousand citizens and robots. Only broken fragments get through.', 'worried'),
  L('strand', 'Command calls it the {c:magenta}Hush{/c}. Machines out there are guarding, not answering.', 'neutral'),
  L('strand', 'First mission: {c:cyan}Halcyon{/c}. Restore the relay. Reboot what you can. Report.', 'neutral'),
  L('strand', 'You have a partner. Your ship is on Pad Nine. Go. Be kind.', 'neutral'),
];

const partnerAssign: Beat = [
  L('strand', ['Your partner is Juno Reyes. Reckless, cheerful, and, annoyingly, very good.', 'Complementary skills. Their robot covers what yours cannot.'], 'dry'),
  L('strand', 'They will be waiting by the ship. If they are not, they are probably late. Do not be late.', 'dry'),
];

const sendOff: Beat = [
  L('guard', 'Hangar Nine is through the south door, left at the lifts. Follow the orange lights.', 'dry'),
  L('guard', 'Good luck, Specialist. Fix the sky for us.', 'proud'),
  C('sfx', 'door_open'),
];

const strandLeaving: Beat = [
  L('strand', 'Specialist. If you are still on base, that is not a hangar. Go.', 'dry'),
];

export const STATIONX_BEATS: Readonly<Record<string, Beat>> = {
  stationx_gate: gate,
  stationx_sit: sit,
  stationx_briefing_full: briefingFull,
  stationx_briefing_tight: briefingTight,
  stationx_partner_assign: partnerAssign,
  stationx_send_off: sendOff,
  stationx_strand_nudge: strandLeaving,
};
