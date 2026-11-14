// The Phoenix: Moreno and Castell, the four role explanations, lock-in reactions, robot naming, the landing call.

import { C, L, N, ask } from '../types';
import type { Beat, ByRole } from '../types';

/** The facts for the confirm card (Robot / Ability / Tradeoff / Objective) and the suggested robot names. */
export interface RoleCard {
  role: string;
  robot: string;
  look: string;
  ability: string;
  tradeoff: string;
  objective: string;
  /** One line shown on the skill brief panel after naming (each entry <= 50 characters). */
  brief: string[];
  defaultName: string;
}

/**
 * Personal objectives by story time. Before Station X nobody has heard of the Hush, so the early titles are neutral;
 * after the briefing the game layer should switch to `late` (the names the epilogues use).
 */
export const ROLE_OBJECTIVES: ByRole<{ early: { title: string; text: string }; late: { title: string; text: string } }> = {
  engineer: {
    early: { title: 'Build the Lattice', text: 'Bring 6 colony relays to full strength.' },
    late: { title: 'Rebuild the Lattice', text: 'Restore 6 relays to full strength.' },
  },
  scout: {
    early: { title: 'Find Pathfinder-1', text: 'Track the lost first survey team. Clues on 4 worlds.' },
    late: { title: 'Find Pathfinder-1', text: 'Track the lost first survey team. Clues on 4 worlds.' },
  },
  scientist: {
    early: { title: 'Understand the Unknown', text: 'Scan 5 odd samples and fragments.' },
    late: { title: 'Understand the Hush', text: 'Scan 5 Choir Fragments or Hush samples.' },
  },
  military: {
    early: { title: 'Secure the Frontier', text: 'Protect 5 colonies by clearing the threats.' },
    late: { title: 'Secure the Frontier', text: 'Protect 5 colonies by clearing the threats.' },
  },
};

export const ROLE_CARDS: ByRole<RoleCard> = {
  engineer: {
    role: 'Engineer', robot: 'Orange treads bot, wrench arm', look: 'orange',
    ability: 'Construct bridges, platforms and windbreaks',
    tradeoff: 'Slow and ground-only. Building costs scrap.',
    objective: 'Build the Lattice: bring 6 colony relays to full strength',
    brief: ['You: Patch, Barricade, Hack doors', 'Robot: Construct, Repair, Heavy Lift', 'Press H to Ask your robot for a hint.'],
    defaultName: 'Rivet',
  },
  scout: {
    role: 'Scout', robot: 'Violet winged jet, twin thrusters', look: 'violet',
    ability: 'Fly ahead, tether gaps, reveal the map',
    tradeoff: 'Fragile. Flight battery drains; must land to recharge.',
    objective: 'Find Pathfinder-1: track the lost first survey team',
    brief: ['You: Pulse Scan, Cloak, see tracks', 'Robot: Tether, Recon, Mark', 'Press H to Ask your robot for a hint.'],
    defaultName: 'Swift',
  },
  scientist: {
    role: 'Scientist', robot: 'White and cyan hover drone, scanner lens', look: 'white and cyan',
    ability: 'Weather, Experiment, Ration Synth',
    tradeoff: 'No weapon, low hover only, storms shut it down.',
    objective: 'Understand the Unknown: scan 5 odd samples and fragments',
    brief: ['You: Analyze, Synthesize, hazard armor', 'Robot: Weather, Experiment, Ration Synth', 'Press H to Ask your robot for a hint.'],
    defaultName: 'Petri',
  },
  military: {
    role: 'Military Contractor', robot: 'Olive armored mech, shoulder cannon', look: 'olive',
    ability: 'Cannon, Demolish, shield and barrage later',
    tradeoff: 'Heavy and loud. Burns energy. Breaks thin ice.',
    objective: 'Secure the Frontier: protect 5 colonies',
    brief: ['You: Overcharge, Breach Charge, disarm', 'Robot: Cannon, Demolish, Intimidate', 'Press H to Ask your robot for a hint.'],
    defaultName: 'Bastion',
  },
};

const intro: Beat = [
  C('music', 'phoenix'),
  N('The Phoenix lifts through a blue-gold sky. Earth falls away behind you.'),
  L('moreno', ['This is your pilot, Lt. Moreno, speaking from the front seat.', 'Seat belts are optional. Opinions are mandatory.'], 'dry'),
  L('moreno', 'We have a quick climb, a long glide and one very good view. Enjoy it. I did the math.', 'happy'),
  L('castell', ['Specialist {player}? Imani Castell, Robotics Corps.', 'Come back to the cargo bay. I have four friends I would like you to meet.'], 'happy'),
  C('sfx', 'door_open'),
  N('The cargo bay is warm with amber lamps. Four robots stand on charging pads, each in its own pool of light. Earth, huge and blue, fills the window behind them.'),
  L('castell', ['One of these will be your partner for as long as you want one.', 'Choose a role. The robot comes with it.'], 'neutral'),
  L('castell', 'Walk up to each one. Ask them anything. Do not worry, they are polite.', 'happy'),
];

const castell: ByRole<Beat> = {
  engineer: [
    L('castell', 'The Engineer. Orange, boxy, and very stubborn. Rolls on treads, carries a wrench arm.', 'happy'),
    L('castell', ['Engineers build and fix. You hack doors, patch dead machines and throw up cover.', 'Your robot builds bridges, platforms and windbreaks.']),
    L('castell', 'The catch: it is slow, it cannot cross gaps on its own, and every build costs scrap.', 'dry'),
    L('castell', ['Your personal objective: {c:orange}Build the Lattice{/c}.', 'Bring six colony relays to full strength. Leave the network stronger than you found it.']),
  ],
  scout: [
    L('castell', 'The Scout. Violet, winged, and the only one that flies. Twin thrusters, no patience.', 'happy'),
    L('castell', ['Scouts move fast and see far. You scan for secrets and follow tracks nobody else notices.', 'Your robot flies a tether over gaps and scouts ahead.']),
    L('castell', 'The catch: it is fragile, its battery drains in flight, and it carries nothing heavy.', 'dry'),
    L('castell', ['Your personal objective: {c:violet}Find Pathfinder-1{/c}.', 'A survey team went out first and never came back. Somebody ought to find them.']),
  ],
  scientist: [
    L('castell', 'The Scientist. White and cyan, hovering, with a lens like a very curious eye.', 'happy'),
    L('castell', ['Scientists analyze and synthesize. You scan creatures and samples, and brew Medkits from goods.', 'Your robot shapes weather and runs experiments.']),
    L('castell', 'The catch: no weapon, only a low hover, and electrical storms shut it down.', 'dry'),
    L('castell', ['Your personal objective: {c:cyan}Understand the Unknown{/c}.', 'Scan five odd samples and fragments. Find out what is really out there.']),
  ],
  military: [
    L('castell', 'The Military model. Olive, armored, shoulder cannon, and the biggest footprint here.', 'happy'),
    L('castell', ['Contractors hit hard and open doors that do not want opening.', 'Your robot carries a cannon and demolishes rubble and walls.']),
    L('castell', 'The catch: heavy, loud, hungry for energy, and it will break thin ice if it walks on it.', 'dry'),
    L('castell', ['Your personal objective: {c:green}Secure the Frontier{/c}.', 'Protect five colonies by clearing the threats that stalk them.']),
  ],
};

const lockIn: ByRole<Beat> = {
  engineer: [
    C('jingle', 'role_locked'),
    L('castell', 'Engineer. Of course. The robots always pick the ones who read the manual.', 'happy'),
    L('castell', 'Right. Your robot needs a name. It will answer to it for the rest of its life.'),
  ],
  scout: [
    C('jingle', 'role_locked'),
    L('castell', 'Scout. Good choice. Stay in front, but not too far in front.', 'happy'),
    L('castell', 'Right. Your robot needs a name. Pick one that sounds good when you are shouting it.'),
  ],
  scientist: [
    C('jingle', 'role_locked'),
    L('castell', 'Scientist. Excellent. Somebody has to ask why, and I like the ones who do.', 'happy'),
    L('castell', 'Right. Your robot needs a name. It is listening, and it is very hard to impress.'),
  ],
  military: [
    C('jingle', 'role_locked'),
    L('castell', 'Contractor. Right. Try not to break the pretty things. The robot will break the rest.', 'dry'),
    L('castell', 'Right. Your robot needs a name. Make it a good one. It will be repeated under fire.'),
  ],
};

const naming: ByRole<Beat> = {
  engineer: [
    L('robot', 'Chassis powered. Treads ready. Awaiting name.', 'neutral'),
    L('castell', 'Suggested names are on the keypad. Or choose your own. It will not mind.'),
  ],
  scout: [
    L('robot', 'Thrusters warm! Wings extended! Awaiting a name!', 'excited'),
    L('castell', 'Suggested names are on the keypad. Or choose your own. It will not stop fidgeting either way.'),
  ],
  scientist: [
    L('robot', 'Lens calibrated. Curiosity at one hundred percent. What is my name?', 'happy'),
    L('castell', 'Suggested names are on the keypad. Or choose your own. It will ask why, so have a reason.'),
  ],
  military: [
    L('robot', 'Systems nominal. Cannon safed. Awaiting designation.', 'dry'),
    L('castell', 'Suggested names are on the keypad. Or choose your own. It will salute either way.'),
  ],
};

const named: ByRole<Beat> = {
  engineer: [
    L('robot', '{robot}. Registered.{p} I like it. It sounds like something that gets things done.', 'happy'),
    L('castell', 'Good. Treat it like a teammate. It will return the favor with interest.'),
  ],
  scout: [
    L('robot', '{robot}! Registered! Ooh, that sounds fast.', 'excited'),
    L('castell', 'It is all yours. Try not to let it out of the cargo bay before landing.', 'dry'),
  ],
  scientist: [
    L('robot', '{robot}. Registered. I note that I enjoy being called that. Fascinating.', 'happy'),
    L('castell', 'You see? Curiosity. I could listen to it all day, and sometimes I do.'),
  ],
  military: [
    L('robot', '{robot}. Registered. Pleased to serve.{p} Specialist, I have your back.', 'proud'),
    L('castell', 'It means that. They are very dry, but they mean it.'),
  ],
};

const banter: Beat = [
  C('music', 'phoenix'),
  L('moreno', 'Phoenix to the cargo bay: if anything on your side rolls, please let it roll toward the back.', 'dry'),
  L('castell', 'Ana. They are robots. They do not roll without being told.', 'dry'),
  L('moreno', 'Famous last words. I had a mop once that wandered off to the galley and ate a pie.', 'happy'),
  L('moreno', 'Sorry. Specialist {player}, our landing window opens in about two minutes.', 'happy'),
  L('moreno', ['I flew the moon run for six years. Landing never stops being a little bit magic.', 'Do you want the small window or the big window?'], 'happy'),
  ask('Window?', 'moreno', [
    ['The big window.', [L('moreno', 'Spoken like someone who is going to love this job.', 'happy')]],
    ['The small window. Gently.', [L('moreno', 'Smooth as milk. I will even hum.', 'happy')]],
  ], 'phoenix_window'),
];

const landing: Beat = [
  L('moreno', ['Nova Galactica Control, this is Phoenix, on final.', 'Two Specialists, one crate of very smug robots, no complaints.'], 'happy'),
  C('sfx', 'landing'),
  L('moreno', 'Touchdown, Nova Galactica.{p} Everybody still has all their teeth?', 'happy'),
  L('castell', 'Good luck out there, {player}. Come back with stories.', 'proud'),
  L('moreno', 'And bring me a postcard. Any moon will do. I am not picky.', 'dry'),
];

/** Short reactions when the player walks past the robot pads without choosing (idle nudges). */
const nudge: Beat = [
  L('castell', 'Take your time. The pads are warm and the view is not going anywhere.', 'happy'),
  L('castell', 'Remember: the role sets your own skills. The robot comes with it.'),
  L('moreno', 'Back there, whenever you are ready. Earth is only getting smaller.', 'dry'),
];

export const PHOENIX_BEATS: Readonly<Record<string, Beat>> = {
  phoenix_intro: intro,
  phoenix_role_engineer: castell.engineer,
  phoenix_role_scout: castell.scout,
  phoenix_role_scientist: castell.scientist,
  phoenix_role_military: castell.military,
  phoenix_lock_engineer: lockIn.engineer,
  phoenix_lock_scout: lockIn.scout,
  phoenix_lock_scientist: lockIn.scientist,
  phoenix_lock_military: lockIn.military,
  phoenix_naming_engineer: naming.engineer,
  phoenix_naming_scout: naming.scout,
  phoenix_naming_scientist: naming.scientist,
  phoenix_naming_military: naming.military,
  phoenix_named_engineer: named.engineer,
  phoenix_named_scout: named.scout,
  phoenix_named_scientist: named.scientist,
  phoenix_named_military: named.military,
  phoenix_banter: banter,
  phoenix_landing: landing,
  phoenix_nudge: nudge,
};
