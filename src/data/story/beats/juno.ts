// Meeting Juno Reyes at Hangar Nine. Keyed by JUNO's role (the complement of the player's role). Juno is written as "they".
// Juno's robot is named by the game layer ({partner_robot} speaker); these lines never hard-code it.

import { C, L, N, ask } from '../types';
import type { Beat, ByRole } from '../types';

const meet: ByRole<Beat> = {
  // Juno is the Engineer (the player is the Scout). Robot: orange treads bot.
  engineer: [
    C('music', 'stationx'),
    N('A sleepy hangar. Cargo lights. Somebody in an orange jacket is lying under a robot with only their boots showing.'),
    L('juno', 'Do not step on my legs. I am under here on purpose.', 'dry'),
    C('sfx', 'robot_beep_engineer'),
    L('partner_robot', 'Warning: pilot is lying under the chassis. This is a normal Tuesday.', 'dry'),
    N('Juno slides out, hair full of grease, grin brighter than the floodlights.'),
    L('juno', ['Juno Reyes. Engineer. This is my robot. We fix things. Then we break different things.', 'You must be the Specialist the Colonel keeps calling "decent."'], 'happy'),
    L('juno', 'A Scout! Finally. I have been waiting for someone who can find things before I trip over them.', 'excited'),
    ask('How do you answer?', 'juno', [
      ['Nice to meet you, Juno.', [L('juno', 'Oh, good. Polite. I was afraid you would be good at jokes. Competition.', 'dry')]],
      ['Do not trip over the robot.', [L('juno', 'That is a deep and personal wound. I trip over everything. It is a gift.', 'happy')]],
    ], 'juno_meet_a'),
    L('juno', ['Here is how this works. You fly and track. I build and patch.', 'When you get stuck, I give you a hand. That is Partner Assist.'], 'happy'),
    L('juno', 'Do not worry, I carry a spare wrench. In case things get tense.', 'dry'),
    L('juno', 'Right, to the ship. I call the front seat. Kidding. There is no front seat. Yet.', 'happy'),
  ],
  // Juno is the Scout (the player is the Engineer). Robot: violet winged jet.
  scout: [
    C('music', 'stationx'),
    N('A hangar full of crates and echoes. Something violet zips between the rafters and drops, with a squeal, onto a cargo net.'),
    C('sfx', 'robot_beep_scout'),
    L('partner_robot', 'Landing achieved! Mostly! Apologies to the net!', 'excited'),
    L('juno', 'Perfect landing. Zero casualties. The net might disagree.', 'happy'),
    N('Juno hops down, whistling, one arm already out for a handshake.'),
    L('juno', ['Juno Reyes. Scout. I do the flying part so you do not have to.', 'You are the Engineer! Thank the stars. I broke my last bridge.'], 'excited'),
    ask('How do you answer?', 'juno', [
      ['Which bridge?', [L('juno', 'The big one. Over the big gap. It was not my fault. It was mostly not my fault.', 'happy')]],
      ['Nice to meet you, Juno.', [L('juno', 'Nice to meet you! Short answer, long handshake. I like you already.', 'happy')]],
    ], 'juno_meet_b'),
    L('juno', ['You build, I scout. If a gap is in the way, we figure it out together.', 'If you get stuck, I assist. Partner Assist. Fancy name, simple idea.'], 'happy'),
    L('juno', 'Come on. The ship is waiting. I have already named my cabin. Do not ask what I named it.', 'dry'),
  ],
  // Juno is the Scientist (the player is the Military Contractor). Robot: white and cyan hover drone.
  scientist: [
    C('music', 'stationx'),
    N('A corner of the hangar has been turned into a tiny lab. Test tubes in a rack. A kettle. A very focused person in a white coat.'),
    L('juno', 'Shh. Do not breathe on the sample. It is a flavor of moss and it is very shy.', 'whisper'),
    C('sfx', 'robot_beep_scientist'),
    L('partner_robot', 'Sample is not shy. Sample is dead. Mildly offended, but dead.', 'dry'),
    L('juno', ['Okay, okay. Juno Reyes. Scientist. This is my robot. We ask questions, then more questions.', 'You are the Contractor! Great. I need someone who will hit things for me.'], 'happy'),
    ask('How do you answer?', 'juno', [
      ['I can do that.', [L('juno', 'Delightful. Please hit only the ones that deserve it. Mostly it will be a gate.', 'happy')]],
      ['Nice to meet you, Juno.', [L('juno', 'Nice to meet you. Please do not sniff the tubes. They are not for sniffing.', 'dry')]],
    ], 'juno_meet_c'),
    L('juno', ['You break it, I figure out why it broke. When you get stuck, I assist.', 'That is Partner Assist: my robot, on a short leash and a long cooldown.'], 'happy'),
    L('juno', 'Bring your tools. I will bring snacks, a lens, and a very good attitude.', 'happy'),
  ],
  // Juno is the Military Contractor (the player is the Scientist). Robot: olive armored mech.
  military: [
    C('music', 'stationx'),
    N('Hangar Nine rumbles. A big olive robot is bench-pressing a crate. Beside it, a person is spotting with total cheerfulness.'),
    C('sfx', 'robot_beep_military'),
    L('partner_robot', 'Crate at seventy percent. Specialist is not lifting. Specialist is merely cheering.', 'dry'),
    L('juno', 'I am supervising. Supervising is a sport. Juno Reyes! Military Contractor!', 'excited'),
    L('juno', ['You are the Scientist! I have so many questions about why things explode.', 'Spoiler: I only ever ask because I am about to make one.'], 'happy'),
    ask('How do you answer?', 'juno', [
      ['I can answer some.', [L('juno', 'Some is fine. Some is a start. Please keep the answers short, I have a short fuse.', 'happy')]],
      ['Nice to meet you, Juno.', [L('juno', 'Nice to meet you! I would shake hands but my robot is on my arm. Not literally. Mostly.', 'happy')]],
    ], 'juno_meet_d'),
    L('juno', ['You think, I hit things. When you get stuck, I assist.', 'That is Partner Assist: my robot, solving problems at a very loud volume.'], 'happy'),
    L('juno', 'Let us get on the ship. I will carry the bags. And your robot. If it asks nicely.', 'dry'),
  ],
};

/** Juno steps on the ship: the first moment aboard with the partner. */
const shipArrival: Beat = [
  L('juno', 'Okay. This is the nicest ship I have ever been on. Please tell me it has a snack drawer.', 'happy'),
  L('cora', 'It has seven snack drawers, Specialist Reyes. Two of them contain actual snacks.', 'dry'),
  L('juno', 'I love her. I mean it. Can we keep her?', 'excited'),
  L('cora', 'I am not owned. I am merely employed. Please wipe your boots.', 'dry'),
];

export const JUNO_BEATS: Readonly<Record<string, Beat>> = {
  juno_meet_engineer: meet.engineer,
  juno_meet_scout: meet.scout,
  juno_meet_scientist: meet.scientist,
  juno_meet_military: meet.military,
  juno_ship_arrival: shipArrival,
};
