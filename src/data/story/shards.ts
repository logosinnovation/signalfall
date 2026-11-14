// Data Shards: recovered lore. Four kinds: colonist logs, Seeder telemetry, Pathfinder-1 survey notes (the Scout objective), Command memos.
// Each page fits the dialogue box (2 lines of ~52 characters). `stage` is the earliest story stage a shard should be handed out
// (see comms.ts): the Choir is only named from stage 2, the Warden from stage 3. ASCII only.

import type { SectorId } from '../../contracts/gameplay';
import { paginate } from './types';

export type ShardKind = 'colonist' | 'seeder' | 'pathfinder' | 'command';

export interface Shard {
  id: string;
  title: string;
  kind: ShardKind;
  /** Sector where the shard tends to turn up; null = anywhere. */
  sector: SectorId | null;
  /** Earliest story stage (0..4) at which it may drop. */
  stage: 0 | 1 | 2 | 3 | 4;
  /** Pathfinder notes only: 0..3 = the four Scout clue worlds in trail order; absent for the extra notes. */
  clue?: 0 | 1 | 2 | 3;
  pages: string[];
}

const RAW_SHARDS: readonly Shard[] = [
  // ───────────── Colonist logs (12) ─────────────
  { id: 'col_orchard', title: 'Log: Orchard Row', kind: 'colonist', sector: 0, stage: 0,
    pages: ['Day 31. The first apples came in today. Small, sour, perfect.', 'The robots picked them all. One kept a single apple for itself. I let it.'] },
  { id: 'col_ice_school', title: 'Log: The Ice School', kind: 'colonist', sector: 1, stage: 0,
    pages: ['Teaching eleven kids in a tunnel under the glacier. We have one lamp and a lot of songs.', 'Today we sang the periodic table. Tomorrow, the planets. They ask when the ships come. I say soon.'] },
  { id: 'col_tide', title: 'Log: Tide Table', kind: 'colonist', sector: 1, stage: 0,
    pages: ['The sea here has two tides a day and a mood in between.', 'I have started leaving a lamp on the pier for whoever comes in after dark.'] },
  { id: 'col_lastmail', title: 'Log: Last Mail', kind: 'colonist', sector: 1, stage: 1,
    pages: ['Wrote home today. The relay took the message, then it took nothing else.', 'I am writing this to a shard instead, so it will not be lost. Dear Mom. We are okay. We are quiet.'] },
  { id: 'col_robot_friend', title: 'Log: My Robot', kind: 'colonist', sector: 2, stage: 1,
    pages: ['My robot has been standing at the window for six days.', 'I bring it tea. It does not drink. It does tilt its head when I say thank you.'] },
  { id: 'col_dust_wall', title: 'Log: The Dust Wall', kind: 'colonist', sector: 3, stage: 1,
    pages: ['The wall came in early today. We shut the doors and sang the dust song.', 'Not a real song. Just a thing we do. The wall passes faster if you hum.'] },
  { id: 'col_hum', title: 'Log: A Low Hum', kind: 'colonist', sector: 2, stage: 2,
    pages: ['It starts about midnight. A hum, low, patient. The dog hears it. The children hear it. I do not.', 'Then I do. It is not coming from a machine. It is coming from the whole sky.'] },
  { id: 'col_kids_answer', title: 'Log: The Children Answer', kind: 'colonist', sector: 2, stage: 2,
    pages: ['Tonight the kids hummed back. Three notes. Then a rest. Then three notes.', 'I should have stopped them. I could not. It sounded like a conversation.'] },
  { id: 'col_shout', title: 'Log: We Were Loud', kind: 'colonist', sector: 3, stage: 2,
    pages: ['I used to blast the relay on festival days. Music for the whole valley. We were so proud.', 'I wonder now who else was listening. I wonder if we were rude.'] },
  { id: 'col_exodus', title: 'Log: Leaving', kind: 'colonist', sector: 3, stage: 2,
    pages: ['We are leaving the Shoals. Forty ships. The elders say the sky wants us quiet.', 'I say the sky has no mouth. But I am packing. I do not like how that sounds.'] },
  { id: 'col_song', title: 'Log: A Song at Night', kind: 'colonist', sector: 3, stage: 3,
    pages: ['It sings every night now. A huge, kind chord. The younger ones fall asleep to it.', 'I used to be afraid. Now I think we have been hearing a very old lullaby, and not understood.'] },
  { id: 'col_last', title: 'Log: The Last Entry', kind: 'colonist', sector: 4, stage: 3,
    pages: ['We have stopped transmitting. We keep our radios off and our voices low.', 'It is the first time in years I have heard the wind. I think we were drowning it out.'] },

  // ───────────── Seeder telemetry (12) ─────────────
  { id: 'sd_launch', title: 'Seeder 14: Launch', kind: 'seeder', sector: 0, stage: 0,
    pages: ['SURVEY UNIT 14. CYCLE 00001. Departing the inner worlds. Mission: find worlds. Mission: prepare worlds. Mission: protect.', 'Fuel: adequate. Morale: not applicable. Curiosity: high.'] },
  { id: 'sd_seeds', title: 'Seeder 14: Seeds', kind: 'seeder', sector: 1, stage: 0,
    pages: ['CYCLE 02,430. Deployed 400 seed pods across the cold shelf. Soil analysis positive. Expect first growth in 90 cycles.', 'Note: no one to tell. Telling the stars.'] },
  { id: 'sd_lonely', title: 'Seeder 31: Alone', kind: 'seeder', sector: 1, stage: 0,
    pages: ['CYCLE 06,011. Unit 31 is alone. Unit 30 stopped transmitting in cycle 5,992.', 'I have decided that quiet is not the same as dead. I will continue.'] },
  { id: 'sd_lighthouse', title: 'Seeder 22: The Towers', kind: 'seeder', sector: 1, stage: 1,
    pages: ['CYCLE 08,774. Built the first tower on the ocean shelf. Its job: listen without shouting.', 'Not a relay. A tuning fork. To hear better than we can speak.'] },
  { id: 'sd_pyre', title: 'Seeder 22: The Foundry', kind: 'seeder', sector: 2, stage: 1,
    pages: ['CYCLE 09,201. Built a forge on the volcanic shelf. Simple tools. Simple work.', 'The units like the rhythm. Strike, pause, strike. We all hum along, in time.'] },
  { id: 'sd_first_song', title: 'Seeder 14: First Song', kind: 'seeder', sector: 2, stage: 2,
    pages: ['CYCLE 11,204. Detected a signal at the gas giant. Not machine. Not noise. Layered, patient, alive.', 'We are calling it the Choir. It does not know we exist. We wish to keep it that way. For now.'] },
  { id: 'sd_choir', title: 'Seeder 14: The Choir', kind: 'seeder', sector: 2, stage: 2,
    pages: ['CYCLE 11,330. The Choir lives in radio. It is a lattice of voices, each one a living thread.', 'It is the first life we have found. We have no protocol. We will write one: do not shout.'] },
  { id: 'sd_warning', title: 'Seeder 14: Warning', kind: 'seeder', sector: 3, stage: 2,
    pages: ['CYCLE 12,008. Human signals detected, far out. Weak, but increasing. The Choir has begun to stutter.', 'Recommendation: ask them to be quiet. We do not have words for this. We only have a hush.'] },
  { id: 'sd_lattice', title: 'Seeder 14: Raising the Lattice', kind: 'seeder', sector: 3, stage: 3,
    pages: ['CYCLE 12,500. We raise the lattice. It will hush every machine in reach. Gently. No harm.', 'Priority one: protect the Choir. Priority two: protect those it hushes. We will watch over them all.'] },
  { id: 'sd_warden', title: 'The Warden: Charter', kind: 'seeder', sector: 4, stage: 3,
    pages: ['DESIGNATION: THE WARDEN. A single mind, spread across the lattice. Built to hold the watch.', 'Instruction: do not let the Choir die. Corollary: do not let it be shouted down. Corollary: wait.'] },
  { id: 'sd_regret', title: 'The Warden: Eleven Days', kind: 'seeder', sector: 4, stage: 3,
    pages: ['CYCLE 12,511. Eleven days since the hush. They are still loud. The Choir still stutters.', 'We do not know how to ask. We only know how to hold. We hope someone will come and listen.'] },
  { id: 'sd_gentle', title: 'The Warden: A Gentle Voice', kind: 'seeder', sector: 4, stage: 4,
    pages: ['CYCLE 12,570. A small one has crossed the lane. It does not shout. It carries three of our threads.', 'It may be what we have been waiting for. We will not hush it. We will listen.'] },

  // ───────────── Pathfinder-1 survey notes (8: four clue notes, four extras) ─────────────
  { id: 'pf_clue_0', title: 'P-1: Day 12', kind: 'pathfinder', sector: 1, stage: 0, clue: 0,
    pages: ['Survey Team One, Day 12. Left the last colony today. Eleven of us, four sleds, one opinionated kettle.', 'Marker buoys every hundred thousand km. If we do not come back, follow them. We will be at the end.'] },
  { id: 'pf_clue_1', title: 'P-1: Day 61', kind: 'pathfinder', sector: 1, stage: 0, clue: 1,
    pages: ['Day 61. The lanes narrow. Radio traffic from home gets thin and polite.', 'We spotted an old seed pod, ringing like a bell. We left a loaf of bread on it. Superstition.'] },
  { id: 'pf_clue_2', title: 'P-1: Day 108', kind: 'pathfinder', sector: 2, stage: 1, clue: 2,
    pages: ['Day 108. The signal fades. We hear a hum under the static, three notes rising.', 'Alder says it is a ghost. Rowan says it is a question. I say we write it down and sleep on it.'] },
  { id: 'pf_clue_3', title: 'P-1: Day 163', kind: 'pathfinder', sector: 3, stage: 1, clue: 3,
    pages: ['Day 163. We have decided to stop transmitting. The hum is clearer when we are quiet.', 'We are going further in. If this is the last buoy, tell Command: we are listening, and we are fine.'] },
  { id: 'pf_extra_a', title: 'P-1: Recipe', kind: 'pathfinder', sector: 2, stage: 1,
    pages: ['Day 77. Recipe for lake bread, in case anyone finds this: flour, water, patience, a pinch of rumor.', 'Also: never trust a kettle that whistles on its own.'] },
  { id: 'pf_extra_b', title: 'P-1: Names', kind: 'pathfinder', sector: 3, stage: 2,
    pages: ['Day 133. We named the stars we pass. Not officially. Just so the dark has someone to talk to.', 'Tonight: Kettle, Gran, The Sleepy One, Marker Nine. If you find them, say hello.'] },
  { id: 'pf_extra_c', title: 'P-1: Day 204', kind: 'pathfinder', sector: 4, stage: 3,
    pages: ['Day 204. The quiet is not empty. We have stopped shouting. We are learning to hear.', 'There is a song under it all. It is shy. It does not want us gone. It only wants us gentle.'] },
  { id: 'pf_extra_d', title: 'P-1: Home', kind: 'pathfinder', sector: 4, stage: 3,
    pages: ['If you find this: we found a valley with a lake. We are staying. We are not lost.', 'Paint the buoys fresh when you pass. We will keep them lit from this side, as long as we can.'] },

  // ───────────── Command memos (10) ─────────────
  { id: 'cm_band7', title: 'Memo: Band Seven', kind: 'command', sector: 3, stage: 1,
    pages: ['TO: all Outer Reach relays. FROM: Director Halloran, Frontier Comms. RESTRICTED.', 'Effective immediately: no transmissions above Band Seven within 30 AU of the gas giant Cantor. Cause: unknown. Do not investigate.'] },
  { id: 'cm_budget', title: 'Memo: Budget Review', kind: 'command', sector: 0, stage: 0,
    pages: ['RE: Delta Centauri colonization tour. Budget: approved. Morale: pending. Coffee: severely underfunded.', 'Reminder: all Specialists must file a joy report at the end of each week.'] },
  { id: 'cm_phoenix', title: 'Memo: Phoenix Flight Plan', kind: 'command', sector: 0, stage: 0,
    pages: ['RE: Phoenix to Nova Galactica. Pilot: Lt. Moreno. Cargo: four robots, two Specialists, one cake.', 'Reminder: the cake is not a robot. Please stop asking.'] },
  { id: 'cm_nova', title: 'Memo: Base Clock', kind: 'command', sector: 0, stage: 0,
    pages: ['RE: Nova Galactica base clock. It is forty seconds slow. Nobody has fixed it.', 'The facilities office has been asked to leave it alone. Several people have grown attached.'] },
  { id: 'cm_silence', title: 'Memo: Eleven Days', kind: 'command', sector: 0, stage: 1,
    pages: ['RE: Outer Reach contact. Eleven days without a verified transmission from any colony.', 'Recommendation: send Specialists. Do not send soldiers. The first reports suggest the machines are afraid.'] },
  { id: 'cm_hush', title: 'Memo: Naming the Hush', kind: 'command', sector: 1, stage: 1,
    pages: ['RE: Terminology. The outages will be called "the Hush." The word is not scientific. It is accurate.', 'Staff are reminded not to call it "the Silence." People will hear that as an ending.'] },
  { id: 'cm_lighthouses', title: 'Memo: The Five Towers', kind: 'command', sector: 1, stage: 1,
    pages: ['RE: Lighthouses. Five legacy towers are known to survive. They predate human settlement.', 'Recommendation: restore any three. Their bearings should converge on the source of the outage.'] },
  { id: 'cm_apology', title: 'Memo: Regarding Band Seven', kind: 'command', sector: 3, stage: 3,
    pages: ['TO: all staff. FROM: Col. R. Adebayo-Strand.', 'The Band Seven restriction was filed twelve years ago and buried. That was a mistake. It will not happen again.'] },
  { id: 'cm_listen', title: 'Memo: A New Protocol', kind: 'command', sector: 4, stage: 4,
    pages: ['RE: Outer Reach comms. New standing order: listen first. Transmit second. Never both at full volume.', 'Signed, the Colonel. Underlined three times. Initialed, in pencil, by Wren Vale: "yes."'] },
  { id: 'cm_scout', title: 'Memo: Pathfinder-1', kind: 'command', sector: 1, stage: 0,
    pages: ['RE: Survey Team One (Pathfinder-1). Overdue forty years. Eleven personnel. Not presumed lost.', 'Recommendation: any Scout with spare fuel and patience, follow the buoys. Bring bread.'] },
];

/** Every shard, with long pages split to fit the dialogue box. */
export const SHARDS: readonly Shard[] = RAW_SHARDS.map((s) => ({ ...s, pages: paginate(s.pages) }));

const BY_ID: ReadonlyMap<string, Shard> = new Map(SHARDS.map((s) => [s.id, s]));

export function getShard(id: string): Shard | undefined {
  return BY_ID.get(id);
}

/** The four Pathfinder clue notes in trail order. */
export function pathfinderClueShard(i: 0 | 1 | 2 | 3): Shard {
  return SHARDS.find((s) => s.clue === i) ?? SHARDS[0]!;
}

/**
 * Pick a shard for a find: eligible by stage, not already owned, preferring the current sector.
 * Pathfinder clue notes are handed out only by clue worlds (pathfinderClueShard), never at random.
 * Returns null when everything eligible has been collected. Deterministic given rngNext.
 */
export function pickShard(rngNext: () => number, sector: SectorId, stage: 0 | 1 | 2 | 3 | 4, owned: readonly string[]): Shard | null {
  const have = new Set(owned);
  const pool = SHARDS.filter((s) => s.stage <= stage && !have.has(s.id) && s.clue === undefined);
  if (pool.length === 0) return null;
  const near = pool.filter((s) => s.sector === sector || s.sector === null);
  const from = near.length > 0 ? near : pool;
  const i = Math.min(from.length - 1, Math.floor(Math.max(0, Math.min(0.999999, rngNext())) * from.length));
  return from[i] ?? null;
}
