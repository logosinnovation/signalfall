// Nova Galactica's population: crowd crew in varied suits and work clothes, robots of many forms, chatting pairs,
// workers at their stations, and how they all react to the 18:00 alarm. Lines are short, warm, never gender the
// player. Background one-liners come from NOVA_CROWD (src/data/story); the pair chatter below is new.

import type { Actor, Behavior } from '@/engine';
import type { Outfit } from '@/contracts/art';
import { NOVA_CROWD, type Line } from '@/data/story';
import { crewLook } from './kit';
import type { NovaMode } from './map';

export interface CrowdDef {
  id: string;
  outfit: Outfit;
  color?: string;
  x: number;
  z: number;
  /** wander radius (0 = idle at the spot). */
  r?: number;
  facing?: 'down' | 'up' | 'left' | 'right';
  /** Index into NOVA_CROWD for the talk line (and the display name). */
  line: number;
  /** Seated (mess hall, briefing). */
  sit?: boolean;
  /** Work loop: sparks/scan pulses at a station. */
  work?: 'weld' | 'scan' | 'type' | 'cook';
  /** Where this person shelters when the alarm sounds (outdoor crowd). */
  shelter?: [number, number];
  /** Not present in these modes. */
  skip?: NovaMode[];
  patrol?: [number, number][];
}

export const CROWD: CrowdDef[] = [
  // outdoors: suited crew (helmets on)
  { id: 'c_dock', outfit: 'suit_helmet', color: '#ffb85c', x: 9.0, z: 20.0, r: 2.5, line: 0, shelter: [16.5, 11.2] },
  { id: 'c_tech', outfit: 'suit_helmet', color: '#2fb7d6', x: 20.0, z: 17.6, r: 2.0, line: 1, shelter: [16.5, 11.2] },
  { id: 'c_cargo', outfit: 'suit_helmet', color: '#ff8a3d', x: 33.0, z: 17.8, r: 2.5, line: 2, shelter: [29.5, 20.0] },
  { id: 'c_survey', outfit: 'suit_helmet', color: '#5fb34a', x: 27.0, z: 13.2, line: 8, facing: 'up', shelter: [28.5, 11.2] },
  { id: 'c_veteran', outfit: 'suit_helmet', color: '#d6dde9', x: 25.6, z: 24.2, r: 1.5, line: 7, shelter: [23.5, 26.0] },
  { id: 'c_clerk', outfit: 'suit_helmet', color: '#9c6bff', x: 36.6, z: 16.9, r: 3.0, line: 5, shelter: [39.5, 20.0] },
  { id: 'c_stargaze', outfit: 'suit_helmet', color: '#ffe2a8', x: 42.0, z: 11.8, line: 21, facing: 'up', shelter: [38.5, 11.2] },
  { id: 'c_pilot', outfit: 'suit_helmet', color: '#c2187f', x: 12.6, z: 31.8, r: 2.0, line: 16, shelter: [23.5, 26.0] },
  { id: 'c_cadet', outfit: 'suit_helmet', color: '#ff5a5f', x: 30.0, z: 31.6, r: 3.0, line: 12, shelter: [29.5, 20.0] },
  { id: 'c_guardpost', outfit: 'suit_helmet', color: '#556b2f', x: 38.0, z: 36.0, r: 2.5, line: 11, shelter: [39.5, 20.0] },
  { id: 'c_tourist', outfit: 'suit_helmet', color: '#6fe6ff', x: 15.0, z: 18.6, r: 2.5, line: 20, shelter: [16.5, 11.2] },
  { id: 'c_rumor', outfit: 'suit_helmet', color: '#7f9446', x: 7.8, z: 16.9, r: 1.5, line: 13, shelter: [4.5, 11.2] },
  // chatting pairs outdoors
  { id: 'p_a1', outfit: 'suit_helmet', color: '#ff5a5f', x: 12.4, z: 13.2, facing: 'right', line: 10, shelter: [16.5, 11.2] },
  { id: 'p_a2', outfit: 'suit_helmet', color: '#2fb7d6', x: 13.6, z: 13.2, facing: 'left', line: 9, shelter: [16.5, 11.2] },
  { id: 'p_b1', outfit: 'suit_helmet', color: '#ffe2a8', x: 40.4, z: 33.9, facing: 'right', line: 4, shelter: [39.5, 20.0] },
  { id: 'p_b2', outfit: 'suit_helmet', color: '#7f9446', x: 41.6, z: 33.9, facing: 'left', line: 1, shelter: [39.5, 20.0] },
  // mess hall: diners (seated) and a cook
  { id: 'm_diner1', outfit: 'jumpsuit', color: '#ff8a3d', x: 12.8, z: 5.85, sit: true, line: 3 },
  { id: 'm_diner2', outfit: 'colonist', x: 14.4, z: 5.85, sit: true, line: 14 },
  { id: 'm_diner3', outfit: 'cadet', x: 19.2, z: 7.85, sit: true, line: 19 },
  { id: 'm_diner4', outfit: 'labcoat', x: 12.8, z: 8.25, sit: true, line: 17 },
  { id: 'm_cook', outfit: 'chef', x: 16.4, z: 4.2, work: 'cook', facing: 'up', line: 15 },
  // hydroponics
  { id: 'h_gardener', outfit: 'labcoat', color: '#5fb34a', x: 27.2, z: 7.6, r: 1.2, line: 18 },
  // comms
  { id: 'r_operator', outfit: 'officer', x: 3.0, z: 4.0, work: 'type', facing: 'up', line: 9 },
  // observatory
  { id: 'o_astronomer', outfit: 'labcoat', color: '#9c6bff', x: 41.6, z: 5.6, work: 'type', facing: 'up', line: 21 },
  // arrival hall: fellow arrivals waiting
  { id: 'a_cadet1', outfit: 'cadet', x: 14.8, z: 27.6, r: 1.0, line: 12 },
  { id: 'a_cadet2', outfit: 'cadet', x: 17.6, z: 25.0, r: 1.0, line: 6 },
  // workshop
  { id: 'w_welder', outfit: 'jumpsuit', color: '#ffb85c', x: 32.2, z: 23.6, work: 'weld', facing: 'up', line: 6 },
  // quarters
  { id: 'q_sleeper', outfit: 'casual', x: 41.6, z: 23.4, r: 0.8, line: 4 },
  // hangar (departure + hub)
  { id: 'g_mech1', outfit: 'jumpsuit', color: '#2fb7d6', x: 50.6, z: 36.0, work: 'weld', facing: 'up', line: 10 },
  { id: 'g_mech2', outfit: 'suit', color: '#ff8a3d', x: 60.4, z: 29.6, r: 2.0, line: 2 },
];

export interface BotDef {
  id: string;
  sprite: string;
  x: number;
  z: number;
  patrol?: [number, number][];
  r?: number;
  speed?: number;
  /** Robot chirps when talked to. */
  line: string;
  name: string;
}

export const BOTS: BotDef[] = [
  { id: 'b_cleaner_hall', sprite: 'npc_bot_cleaner', x: 16.0, z: 24.0, r: 2.5, speed: 0.9, name: 'Scrubber', line: 'Floor: eighty-two percent clean. Boots: zero percent clean. Please wipe.' },
  { id: 'b_cleaner_pad', sprite: 'npc_bot_cleaner', x: 5.0, z: 33.4, patrol: [[2.6, 33.4], [8.8, 33.4], [8.8, 23.0], [2.6, 23.0]], speed: 1.0, name: 'Duster', line: 'Moon dust detected. Moon dust detected. Moon dust de-- it never ends.' },
  { id: 'b_cargo', sprite: 'npc_bot_cargo', x: 6.0, z: 16.6, patrol: [[6.0, 16.6], [43.0, 16.6]], speed: 1.6, name: 'Hauler', line: 'Beep. Crate number four hundred and nine. I love this one.' },
  { id: 'b_cargo_hangar', sprite: 'npc_bot_cargo', x: 50.0, z: 38.0, patrol: [[49.0, 38.0], [62.0, 38.0]], speed: 1.2, name: 'Lifter', line: 'Loading the Cruiser. Snacks first. Captain\'s orders. I am the captain.' },
  { id: 'b_android', sprite: 'npc_bot_android', x: 18.0, z: 6.6, patrol: [[13.0, 6.8], [20.6, 6.8], [20.6, 9.0], [13.0, 9.0]], speed: 1.2, name: 'Waiter Unit', line: 'Table for one and a robot? Right this way. The robot may not eat the menu.' },
  { id: 'b_spider', sprite: 'npc_bot_spider', x: 31.6, z: 14.0, r: 2.0, speed: 0.8, name: 'Crawler', line: 'Cable splice in progress. Please do not trip on my legs. All six of them.' },
  { id: 'b_medic', sprite: 'npc_bot_medic', x: 39.0, z: 26.4, r: 1.6, speed: 0.9, name: 'Medic Unit', line: 'Vitals scan: seventy percent. You should rest soon. I can tell.' },
  { id: 'b_courier', sprite: 'npc_bot_courier', x: 23.6, z: 14.0, patrol: [[23.6, 12.2], [23.6, 20.0], [36.0, 20.0], [36.0, 12.2]], speed: 2.0, name: 'Courier', line: 'Parcel for the mess hall. It is garlic. Lots of garlic.' },
  { id: 'b_drone_sx', sprite: 'npc_drone_security', x: 52.0, z: 19.4, patrol: [[48.6, 19.4], [62.0, 19.4], [62.0, 14.4], [48.6, 14.4]], speed: 1.4, name: 'Sentry', line: 'Restricted zone. Smile for the camera. Thank you. That was a good one.' },
  { id: 'b_spider_hangar', sprite: 'npc_bot_spider', x: 58.0, z: 36.6, r: 1.6, speed: 0.7, name: 'Crawler', line: 'Hull scan: zero cracks. Two scratches. One sticker. I did not put it there.' },
];

/** Who chats with whom (they face each other and trade CHATTER lines). */
export const PAIRS: [string, string][] = [['p_a1', 'p_a2'], ['p_b1', 'p_b2'], ['m_diner1', 'm_diner2'], ['g_mech2', 'g_mech1']];

/** Little two-line exchanges overheard around the base. */
export const CHATTER: [string, string][] = [
  ['Did you see the Delta Centauri up there?', 'Every night. Still feels like a dream.'],
  ['Shift lead wants the rover back by six.', 'The rover wants a nap. So do I.'],
  ['Halcyon mail is late again.', 'Maybe they are just busy. Harvest week.'],
  ['My helmet fogs up when I laugh.', 'Then stop telling me jokes.'],
  ['Is it true the new Specialists got robots?', 'Look behind you. Wave. It waves back.'],
  ['Chef Lin made dumplings.', 'Then why are we still standing out here?'],
  ['The relay board blinked red twice today.', 'Wren says it is nothing. Wren looked worried.'],
  ['One more crate and I am done.', 'You said that four crates ago.'],
];

export const ALARM_BARKS = ['Station X? Now?', 'That is not a drill tone.', 'Inside! Everyone inside!', 'What is happening?', 'Keep the lanes clear!', 'Go, Specialist. Go.', 'My sister is on Halcyon...', 'Lights! Look at the lights!'];
export const DEPARTURE_BARKS = ['Good luck out there.', 'Bring them home.', 'Hangar Nine is that way.', 'Fly safe, Specialist.', 'We will keep the lights on.'];
export const HUB_BARKS = ['Welcome back, Specialist!', 'Any news from out there?', 'Heard a relay came back. Was that you?', 'Chef Lin saved you a plate.', 'Back in one piece. Nice.'];

/** Robot remarks on the player's own robot (Gizmo's workshop and the crowd bots). */
export const BOT_GREETINGS = ['Beep! A new model!', 'Greetings, colleague.', 'Nice chassis.', 'Ooh. Field unit.'];

export function crowdLine(i: number): Line {
  return NOVA_CROWD[((i % NOVA_CROWD.length) + NOVA_CROWD.length) % NOVA_CROWD.length];
}

export function crowdSprite(def: CrowdDef, index: number): { character: ReturnType<typeof crewLook> } {
  return { character: crewLook(index + 3, def.outfit, def.color) };
}

export function wanderOf(def: CrowdDef): Behavior {
  if (def.patrol) return { type: 'patrol', points: def.patrol, pause: 1.5 };
  if (def.r && def.r > 0) return { type: 'wander', radius: def.r, pause: [1.5, 4.5] };
  return { type: 'idle', facing: def.facing ?? 'down' };
}

/** Deterministic picker over a list (no Math.random). */
export class Deck<T> {
  private i: number;
  constructor(private list: readonly T[], seed = 0) {
    this.i = seed;
  }
  next(): T {
    const v = this.list[this.i % this.list.length];
    this.i += 7;
    return v;
  }
}

export function dist(a: Actor | { x: number; z: number }, b: Actor | { x: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
