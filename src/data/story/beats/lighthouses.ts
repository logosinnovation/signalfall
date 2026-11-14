// The five Lighthouse worlds: arrival, mid and restore beats. Each stands alone (the player restores any three of five)
// and each reveals one piece of the truth, so any three leave the player ready for the triangulation:
//   Mireth     the Hush is a call, and it has a direction (east)
//   Kessler    hushed machines are protecting, not attacking
//   Pyre       something out there sings; the Seeders called it the Choir
//   Verdance   the Choir is alive, and human traffic has been a shout in a quiet room
//   Ashfall    someone is asking us to be quiet: the Warden speaks (first clear words)
// Keepers have no registered speaker id, so they speak as 'crew' with a display-name override.

import { C, L, N, ask } from '../types';
import type { Beat } from '../types';

// ───────────────────────────── Mireth (ocean, sector 1) ─────────────────────────────
const mirethArrival: Beat = [
  C('music', 'planet_terran'),
  N('Mireth. A shelf of pale rock in a turquoise sea. A white tower rises from it, its lamp unlit. The tide is going out.'),
  L('crew', ['Hello, down there! Mind the third step, it is not a step, it is a sea monster.', 'I am Ione. I keep the lamp. Welcome to Mireth Light.'], 'happy', 'Keeper Ione'),
  L('crew', 'The tide takes the stair twice a day. Cross at low water, and the wind will do the rest of the arguing.', 'dry', 'Keeper Ione'),
  L('partner', 'Does she always shout from a tower?', 'dry'),
  L('crew', 'Only when guests are small. Climb up, and bring something dry to eat.', 'happy', 'Keeper Ione'),
];

const mirethMid: Beat = [
  N('Halfway up, the wind off the water tries to take your cap. Robots stand on every landing, motionless, magenta-eyed, facing the same direction.'),
  L('robot', 'Hushed units. Eleven on this stairwell. All facing {c:cyan}east{/c}, within one degree.', 'neutral'),
  L('partner', 'That is not a coincidence. That is a compass.', 'worried'),
  L('crew', 'They turned at the same minute, the night it began. Mid-stride. All of them. East.', 'worried', 'Keeper Ione'),
  L('crew', 'They did not fall. They did not crash. They stopped, and turned, like you do when someone calls your name from behind.', 'worried', 'Keeper Ione'),
];

const mirethRestore: Beat = [
  C('sfx', 'relay_lock'),
  N('The lamp blazes. A long white beam sweeps the sea and, a heartbeat later, the whole tower hums.'),
  L('crew', 'There she is. The lamp is singing again. All the way to the sea and past it.', 'happy', 'Keeper Ione'),
  L('wren', ['Mireth Light, we have you. Mireth, we have you.', 'Your lamp pattern is a perfect match for an old survey code: {c:amber}we are here{/c}.'], 'excited'),
  L('crew', 'My grandmother taught me that pattern. She did not know what it meant. Only that it was important.', 'happy', 'Keeper Ione'),
  L('robot', 'Relay stable. Hush bearing logged: {c:cyan}096 degrees{/c}. Every hushed unit here faced that angle.', 'neutral'),
  L('partner', 'So the Hush is not a failure. It is a direction.', 'worried'),
];

// ───────────────────────────── Kessler's Drift (ice, sector 1) ─────────────────────────────
const kesslerArrival: Beat = [
  C('music', 'planet_cold'),
  N('Kessler\'s Drift. A glacier the color of old milk. A black tower leans out of it like a tooth.'),
  L('crew', 'Boots on! Heaters out! That is the rule. Hob Marrin, tower boss, such as it is.', 'dry', 'Hob Marrin'),
  L('crew', ['The tower creaks all night. We moved the crew underground. Whoever is guarding the stair is not paid.', 'Mind the crevasses. They do not mind you.'], 'dry', 'Hob Marrin'),
  L('partner', 'My nose is a little frozen. Is that a warning sign?', 'dry'),
  L('crew', 'That is the cold saying hello. Say hello back. Politely.', 'dry', 'Hob Marrin'),
];

const kesslerMid: Beat = [
  N('At the foot of the tower, a battered loader robot stands in the snow, arms spread, in front of a stairwell. Magenta eyes. Frost on its shoulders.'),
  L('robot', 'Hushed unit. Blocking the stairwell. It is not attacking. I do not read hostile intent.', 'neutral'),
  L('crew', 'That is Dobbin. He carried us down when the heaters died. Eleven days now he has stood there.', 'sad', 'Hob Marrin'),
  L('crew', 'Nobody told him to. Nobody could have. He just decided no one was coming up those stairs until the cold was over.', 'sad', 'Hob Marrin'),
  L('partner', 'He is protecting you. He has been protecting you this whole time.', 'sad'),
  ask('What do you do?', undefined, [
    ['Stand beside Dobbin.', [N('You stand next to the frozen loader for a minute. It does not move. It is, somehow, grateful.')]],
    ['Tell it the cold is almost over.', [L('robot', 'Message relayed on a quiet band. Dobbin reports: acknowledged. Standing by.', 'happy')]],
  ], 'kessler_dobbin'),
];

const kesslerRestore: Beat = [
  C('sfx', 'relay_lock'),
  N('Heat floods the tower. Ice cracks, then runs. A long, bright ping rings across the glacier.'),
  L('crew', 'Heaters on! Boots off, everybody. Tonight we sleep like kings.', 'happy', 'Hob Marrin'),
  L('wren', 'Kessler\'s Drift, we hear you. Welcome back to the network.', 'excited'),
  L('crew', 'My grandfather logged a survey team coming through here once, long before the colony. P-1, he called them. Never came back the way they went.', 'neutral', 'Hob Marrin'),
  L('robot', 'Bearing logged: {c:cyan}097 degrees{/c}. Dobbin is standing down. He asks if the stairs may go back to being stairs.', 'happy'),
  L('partner', 'The hushed ones are not attacking. They are guarding. They are guarding against something we cannot see.', 'worried'),
];

// ───────────────────────────── Pyre (magma, sector 2) ─────────────────────────────
const pyreArrival: Beat = [
  C('music', 'planet_hot'),
  N('Pyre. A shelf of black rock, a foundry glowing red at its base, a thin white tower standing over a lake of lava.'),
  L('crew', 'The floor is warm. Then it is hot. Then it is orange. I am Dessa Orrin. Welcome to Pyre.', 'dry', 'Dessa Orrin'),
  L('crew', 'We are running out of floor. Be quick, and do not stand still on the hot plates.', 'worried', 'Dessa Orrin'),
  L('partner', 'I did not bring marshmallows. I am very upset about it.', 'dry'),
  L('crew', 'Cool the lava or bridge it. And watch the power lines. They spark when they are bored.', 'dry', 'Dessa Orrin'),
];

const pyreMid: Beat = [
  N('In the foundry, a dozen robots stand at their anvils. They are not working. They strike once, together, then stop. Then again.'),
  L('robot', 'They are beating a rhythm. Strike, pause, strike. Three beats, a rest, three beats.', 'neutral'),
  L('crew', 'It started the first night. They never miss a beat. I swear it is a reply.', 'worried', 'Dessa Orrin'),
  L('partner', 'A reply to what?', 'worried'),
  L('crew', 'That is what I keep asking. There is a log in the tower, from the first survey machines that ever stood here. I could not read it.', 'neutral', 'Dessa Orrin'),
  L('robot', 'Retrieving log. Language: Seeder survey code. Translating. Fragment one reads: {c:magenta}the Choir answers in three{/c}.', 'neutral'),
];

const pyreRestore: Beat = [
  C('sfx', 'relay_lock'),
  N('The foundry steadies. The lava lake glows soft orange instead of angry red. The tower blazes white.'),
  L('crew', 'Foundry is steady. Tower is shining. I have never been so happy to be warm.', 'happy', 'Dessa Orrin'),
  L('robot', ['Telemetry from the old survey machines, restored in full.', 'They found something here, long before us. They called it {c:magenta}the Choir{/c}.'], 'neutral'),
  L('partner', 'The Choir. What is a Choir?', 'worried'),
  L('robot', 'A living lattice of voices, spread across radio. It sings. The survey machines wrote: do not shout over it.', 'neutral'),
  L('wren', 'Pyre, I am hearing a chord. A real one. Three notes, rising, then a rest. Oh, Specialist. It is beautiful.', 'excited'),
  L('crew', 'So that is what they were answering. All this time. I would have joined in.', 'sad', 'Dessa Orrin'),
];

// ───────────────────────────── Verdance (jungle, sector 2) ─────────────────────────────
const verdanceArrival: Beat = [
  C('music', 'planet_terran'),
  N('Verdance. A jungle so thick the tower looks like a vine itself. Birds scream in every color you have a name for.'),
  L('crew', 'Up here! I am Bix Calloway. Do not step on the red ones. They are friendly. They bite.', 'excited', 'Bix Calloway'),
  L('crew', ['The vines took the lower stair and the animals took the vines. Go up, not through.', 'Clear what blocks the roots and the animals will let you pass.'], 'happy', 'Bix Calloway'),
  L('partner', 'There is a lizard staring at me. It looks like it knows my secrets.', 'worried'),
  L('crew', 'It does. He sells them to the parrots. Climb!', 'happy', 'Bix Calloway'),
];

const verdanceMid: Beat = [
  N('Under the canopy, every bird has gone silent. Not afraid. Attentive. A thousand small heads tilt toward the tower.'),
  L('crew', 'This is the strange part. The birds stopped the night the robots did. Not scared. Listening.', 'worried', 'Bix Calloway'),
  L('crew', 'Then on the eighth day, they started again. Not their old songs. New ones. Three notes, rising.', 'worried', 'Bix Calloway'),
  L('robot', 'Analysis: the birds are matching a frequency from the east. They are answering the same call the robots answer.', 'neutral'),
  L('partner', 'Birds and robots both. That is not a malfunction. That is a conversation.', 'worried'),
];

const verdanceRestore: Beat = [
  C('sfx', 'relay_lock'),
  N('The pylon rings like a great struck bell. A hundred thousand wings lift from the canopy at once, and settle.'),
  L('crew', 'The pylon is ringing! The whole canopy is listening. I would swear on it.', 'excited', 'Bix Calloway'),
  L('robot', ['The tower is a tuning fork. It was built by the survey machines, long before the colony.', 'Its purpose: to listen to {c:magenta}the Choir{/c}, a living voice in the sky, without shouting over it.'], 'neutral'),
  L('robot', 'Human relays broadcast too loud. Across the sector, we have been shouting in a quiet room.', 'sad'),
  L('partner', 'So the Hush is somebody saying: please, lower your voice.', 'sad'),
  L('crew', 'Oh. Oh no. Well. We are very loud. I can see why they would be annoyed.', 'sad', 'Bix Calloway'),
];

// ───────────────────────────── Ashfall (desert, sector 3) ─────────────────────────────
const ashfallArrival: Beat = [
  C('music', 'planet_hot'),
  N('Ashfall. A plain of gray ash under a copper sky. A wall of dust crawls toward the tower and stops, as though thinking it over.'),
  L('crew', 'You are the first ship I have seen in a month. Sable Quint. Ashfall Light.', 'neutral', 'Sable Quint'),
  L('crew', 'From here you can see where the signal ends. That is a hard thing to look at every day.', 'sad', 'Sable Quint'),
  L('crew', ['The ash wall moves by the hour. Cross when it thins.', 'The tower door is sealed from the inside, and I cannot open it from here. That part is yours to solve.'], 'neutral', 'Sable Quint'),
  L('partner', 'It feels like the end of the map.', 'worried'),
  L('crew', 'It is. Past this tower, it is The Quiet. Beyond that, the places no one comes back from.', 'worried', 'Sable Quint'),
];

const ashfallMid: Beat = [
  N('Inside the tower\'s sealed door, a console glows. A single old memo is open, its header stamped RESTRICTED.'),
  L('crew', 'I found that memo in the sealed vault. Twelve years old. A Command director.', 'neutral', 'Sable Quint'),
  L('robot', ['Memo summary: do not transmit above Band Seven near the gas giant Cantor.', 'Cause: unknown. Instruction: do not investigate.'], 'neutral'),
  L('partner', 'Command knew. Somebody at Command knew, and filed it, and went to lunch.', 'angry'),
  L('crew', 'Maybe. Or maybe they were scared. People hide what scares them. I have been known to.', 'sad', 'Sable Quint'),
];

const ashfallRestore: Beat = [
  C('sfx', 'relay_lock'),
  N('The beacon blazes. A beam of pure white strikes out across the ash and pierces the dust wall, then the dark beyond.'),
  L('crew', 'Now the signal reaches the dark. Point it where you must. We will light the way.', 'proud', 'Sable Quint'),
  C('sfx', 'static_burst'),
  L('warden', ['...too loud...{p} all of you... too loud...', '...small ones... we only wished to keep them... safe...'], 'static'),
  L('partner', 'That was not a person. That was not Command. Who is that?', 'scared'),
  L('robot', 'Source: beyond The Quiet. Bearing consistent with the other Lighthouses. The voice is not hostile. It is tired.', 'neutral'),
  L('wren', 'Ashfall, I heard it too. Nova Galactica just stopped talking. Everyone stopped talking. Specialist, what was that?', 'scared'),
];

export const LIGHTHOUSE_BEATS: Readonly<Record<string, Beat>> = {
  lh_mireth_arrival: mirethArrival,
  lh_mireth_mid: mirethMid,
  lh_mireth_restore: mirethRestore,
  lh_kessler_arrival: kesslerArrival,
  lh_kessler_mid: kesslerMid,
  lh_kessler_restore: kesslerRestore,
  lh_pyre_arrival: pyreArrival,
  lh_pyre_mid: pyreMid,
  lh_pyre_restore: pyreRestore,
  lh_verdance_arrival: verdanceArrival,
  lh_verdance_mid: verdanceMid,
  lh_verdance_restore: verdanceRestore,
  lh_ashfall_arrival: ashfallArrival,
  lh_ashfall_mid: ashfallMid,
  lh_ashfall_restore: ashfallRestore,
};
