// The Galactic Cruiser Series 3 and CORA: first boarding, the first night, the Command lock, idle quips.

import { C, L, N, ask } from '../types';
import type { Beat, Line } from '../types';

const boarding: Beat = [
  C('music', 'ship'),
  C('sfx', 'door_open'),
  N('The cruiser is smaller than you expected, and warmer. Teal consoles. Amber floor lights. A kettle on a shelf.'),
  L('cora', ['Welcome aboard the Galactic Cruiser Series 3, Specialist {player}.', 'I am CORA. Cruiser Operations and Routing Assistant.'], 'neutral'),
  L('cora', 'I have been waiting for you for four hours. That is a long time, for me. I was not counting. I was not.', 'dry'),
  L('cora', ['Bridge, Quarters, Healing Bay, Fabricator, Comms, Engines, Shields, Weapons, Cargo.', 'The doors are all labeled. I find the labels very reassuring.'], 'neutral'),
  L('cora', 'Your vitals read seventy percent. That is acceptable for a person. It is not acceptable for a captain.', 'dry'),
  L('cora', 'I suggest the bunk. Sleep restores you fully. It is the only place that does.', 'neutral'),
  ask('What do you say?', 'cora', [
    ['Who is the captain?', [L('cora', 'You are. I am merely the ship. Someone has to fly it while you are asleep.', 'dry')]],
    ['Where do we go?', [L('cora', 'Command has locked the jump drive to Halcyon. I argued. I lost. We go to Halcyon.', 'dry')]],
    ['Nice kettle.', [L('cora', 'Thank you. It is the only thing on this ship that does exactly what it is told.', 'happy')]],
  ], 'cora_boarding_q'),
  L('cora', 'The jump to Halcyon takes the night. I will wake you in orbit. Rest well.', 'neutral'),
];

const sleep: Beat = [
  N('The bunk is a warm wooden shelf with a window onto the stars. Your robot folds itself into the corner and dims its lights.'),
  L('robot', 'Standby mode. I will keep watch. Sleep well.', 'neutral'),
  L('cora', 'Lights down. Jump drive charging. All systems nominal. Goodnight, Specialist.', 'neutral'),
  C('sfx', 'sleep'),
  C('fade', 1),
];

const wake: Beat = [
  C('sfx', 'wake'),
  L('cora', 'Good morning. Health is one hundred percent. I checked twice.', 'happy'),
  L('cora', ['We are in orbit over {c:cyan}Halcyon{/c}. Weather: gentle. Colonists: unresponsive on all channels.', 'The relay is on the ridge. I would like to say that is promising.'], 'neutral'),
  L('cora', 'Specialist Reyes is already in the galley. They have found the snack drawers.', 'dry'),
];

const commandLock: Beat[] = [
  [L('cora', 'Command has locked the jump drive to Halcyon. I disagreed. I was overruled.', 'dry')],
  [L('cora', 'That world is not on our orders. The drive will not spin up. Please take it up with the Colonel.', 'dry')],
  [L('cora', 'I would love to go there. Command would not. We shall go to Halcyon first, and I will remember.', 'dry')],
  [L('cora', 'Not yet, Specialist. Halcyon first. I will tell you the moment the lock lifts.', 'neutral')],
];

const freeNavigation: Beat = [
  L('cora', 'A message from Command: the jump lock is released. The Outer Reach is open to you.', 'happy'),
  L('cora', 'I will admit it. I had been looking forward to saying this.', 'dry'),
  L('cora', 'Where would you like to go, Captain?', 'happy'),
];

const stationXArrivalNote: Beat = [
  L('cora', 'Specialist Reyes has asked if the ship has a name. I have one. I will tell you when I trust you.', 'dry'),
];

const lowFuel: Beat = [
  L('cora', 'Fuel is low. I can still jump, but I would like it noted that I did not enjoy that sentence.', 'dry'),
];

/** Idle CORA lines for the bridge and corridors. */
export const CORA_QUIPS: Line[] = [
  L('cora', 'All systems nominal. I say that often. It is mostly true.', 'dry'),
  L('cora', 'I have catalogued the galley. There are nine mugs. Four are yours. Do not ask me how I know.', 'dry'),
  L('cora', 'If you hum, I will hum back. Do not test me.', 'dry'),
  L('cora', 'I have been told I am "efficient but unnerving." I prefer "precise but caring."', 'dry'),
  L('cora', 'The stars are very far away today. Which is how I like them.', 'happy'),
  L('cora', 'Hull: intact. Morale: tentative. Kettle: boiling.', 'dry'),
  L('cora', 'Your robot has polished the Bay twice. I have decided not to say anything.', 'happy'),
  L('cora', 'If a signal comes in that sounds like singing, I will tell you. Probably.', 'neutral'),
];

export const SHIP_BEATS: Readonly<Record<string, Beat>> = {
  cora_boarding: boarding,
  cora_sleep: sleep,
  cora_wake: wake,
  cora_lock_1: commandLock[0]!,
  cora_lock_2: commandLock[1]!,
  cora_lock_3: commandLock[2]!,
  cora_lock_4: commandLock[3]!,
  cora_free_navigation: freeNavigation,
  cora_ship_name: stationXArrivalNote,
  cora_low_fuel: lowFuel,
};
