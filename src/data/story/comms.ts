// Broken transmissions: Station X, the ship's Comms console, and planets. Dread through gaps. ASCII only ("--" = cut off).
// Each fragment is tied to a story stage and, for planets, to a world or a sector. They escalate the mystery:
//   stage 0  before Halcyon is restored (the outer worlds are just silent)
//   stage 1  Free Navigation (the Hush has a direction; machines guard)
//   stage 2  one or more Lighthouses restored (something sings)
//   stage 3  triangulated / inside The Quiet (someone asks us to be quiet)
//   stage 4  Cantor's Deep (the Warden)

import type { SectorId } from '../../contracts/gameplay';
import { paginate } from './types';

export type CommSource = 'station_x' | 'console' | 'planet';
export type CommStage = 0 | 1 | 2 | 3 | 4;

export interface CommFragment {
  id: string;
  source: CommSource;
  stage: CommStage;
  /** A world index (1 Halcyon, 2..6 the Lighthouses, 499 Cantor's Deep) the fragment is about, or null for any world in `sector`. Every fragment has a worldIndex or a sector. */
  worldIndex?: number | null;
  sector?: SectorId;
  /** One or two pages. Pages play as separate dialogue pages (speaker 'comms'). */
  pages: string[];
}

const RAW_COMMS: readonly CommFragment[] = [
  // ───────────── Station X (stages 0-3) ─────────────
  { id: 'sx_0a', source: 'station_x', stage: 0, worldIndex: 1, pages: ['...this is Halc--n relay... *static* ...anyone... do you read...', '...the robots have all gone--'] },
  { id: 'sx_0b', source: 'station_x', stage: 0, sector: 0, pages: ['...Nova... Nova Galactica... I count eleven days since... *kkh* ...tell my mother we are--'] },
  { id: 'sx_0c', source: 'station_x', stage: 0, sector: 1, pages: ['...the lamps are on but nobody... *static* ...walking in a line... all of them... toward the east--'] },
  { id: 'sx_1a', source: 'station_x', stage: 1, worldIndex: 1, pages: ['...relay back... we are back... *static* ...thank you... thank you...', '...but the machines on the ridge... still facing the--'] },
  { id: 'sx_1b', source: 'station_x', stage: 1, sector: 1, pages: ['...Command, this is Outpost Marsh... robots are not attacking... they are standing in front of the children...', '...please do not shoot them...'] },
  { id: 'sx_2a', source: 'station_x', stage: 2, sector: 2, pages: ['...do you hear it? Under the static... three notes... *kkh* ...rising... then a rest...', '...all night it goes... like singing...'] },
  { id: 'sx_2b', source: 'station_x', stage: 2, sector: 3, pages: ['...we are not alone out here... *static* ...do not transmit above Band Seven... do not shout--'] },
  { id: 'sx_3a', source: 'station_x', stage: 3, sector: 4, pages: ['...Station X... Station X... we have the bearing... *static* ...it ends in the Quiet... *kkh* ...it is asking for--', '...quiet... please... only quiet...'] },

  // ───────────── Ship Comms console (stages 0-4, by sector) ─────────────
  { id: 'cc_0a', source: 'console', stage: 0, sector: 0, pages: ['...any ship... any ship in the Near Reach... *static* ...our beacon is on... nobody is...', '...we keep saying hello... nobody says it back...'] },
  { id: 'cc_0b', source: 'console', stage: 0, sector: 0, pages: ['...this is the Lantern Run freighter... *kkh* ...we saw a ship with no lights... just sitting... listening--'] },
  { id: 'cc_1a', source: 'console', stage: 1, sector: 1, pages: ['...Belt Control... *static* ...every robot on the ring dock turned at once... same direction... I counted four hundred--'] },
  { id: 'cc_1b', source: 'console', stage: 1, sector: 1, pages: ['...Specialist... if you hear this... the machines are not broken... they are... *static* ...waiting for something to finish--'] },
  { id: 'cc_1c', source: 'console', stage: 1, sector: 2, pages: ['...Driftlands relay... *kkh* ...our tower used to hum... now it hums back... something is humming back--'] },
  { id: 'cc_2a', source: 'console', stage: 2, sector: 2, pages: ['...I recorded it... three notes... *static* ...rising... the same three every night... I think it is a question...', '...I think it wants an answer...'] },
  { id: 'cc_2b', source: 'console', stage: 2, sector: 3, pages: ['...Far Shoals... *kkh* ...my kid says the sky is singing... I said do not be silly... *static* ...I hear it now too--'] },
  { id: 'cc_2c', source: 'console', stage: 2, sector: 3, pages: ['...nobody comes this far... *static* ...we turned our radios off to hear it better... it is... it is so beautiful...'] },
  { id: 'cc_3a', source: 'console', stage: 3, sector: 4, pages: ['...Quiet lane... *kkh* ...the pickets are not hostile... they are protecting something... something under--'] },
  { id: 'cc_3b', source: 'console', stage: 3, sector: 4, pages: ['...whoever is listening... *static* ...we built a lattice to keep them safe... we did not know how else to--'] },
  { id: 'cc_3c', source: 'console', stage: 3, sector: 4, pages: ['...small ones... *kkh* ...too loud... *static* ...you are very loud... we are sorry... we only wished to--'] },
  { id: 'cc_4a', source: 'console', stage: 4, sector: 4, pages: ['...Specialist {player}... *static* ...we hear you... *kkh* ...you carry... voices... bring them... gently--'] },

  // ───────────── Planets (tied to a world or a sector) ─────────────
  { id: 'pl_halcyon_a', source: 'planet', stage: 0, worldIndex: 1, pages: ['...Halcyon relay... this is Halc--n relay... *static* ...harvest is fine... the machines... stopped--', '...they are looking at the sky...'] },
  { id: 'pl_halcyon_b', source: 'planet', stage: 0, worldIndex: 1, pages: ['...I made soup... nobody came... *static* ...Tamsin says the robots are only sleeping... *kkh* ...I hope Tamsin is right--'] },
  { id: 'pl_mireth', source: 'planet', stage: 1, worldIndex: 2, pages: ['...Mireth Light... the lamp is dark... *static* ...I am trimming it anyway... in case somebody... is looking--'] },
  { id: 'pl_kessler', source: 'planet', stage: 1, worldIndex: 3, pages: ['...Kessler... boots on... heaters out... *kkh* ...the loader carried us down... it will not let anyone up the stairs--'] },
  { id: 'pl_pyre', source: 'planet', stage: 2, worldIndex: 4, pages: ['...Pyre... the foundry is beating... *static* ...three strikes, a rest... I think it is answering a... a--'] },
  { id: 'pl_verdance', source: 'planet', stage: 2, worldIndex: 5, pages: ['...Verdance... the birds all stopped... *kkh* ...now they are singing in... in time... with a, a thing that is not here--'] },
  { id: 'pl_ashfall', source: 'planet', stage: 3, worldIndex: 6, pages: ['...Ashfall Light... *static* ...from here you can see where the signal ends... and then a new one begins... on the other side--'] },
  { id: 'pl_nr', source: 'planet', stage: 0, sector: 0, worldIndex: null, pages: ['...colony beacon... *static* ...we are fine... we are fine... the robots just... stopped... we are fine--'] },
  { id: 'pl_lb', source: 'planet', stage: 1, sector: 1, worldIndex: null, pages: ['...Lantern Belt outpost... *kkh* ...all machines are looking one way... we tried shouting at them... *static* ...they do not mind--'] },
  { id: 'pl_dl', source: 'planet', stage: 2, sector: 2, worldIndex: null, pages: ['...Driftland survey post... *static* ...found an old probe... it blinked at us... green... *kkh* ...it said: please be quiet--'] },
  { id: 'pl_fs', source: 'planet', stage: 3, sector: 3, worldIndex: null, pages: ['...the sky has a chord in it... *static* ...a huge, slow chord... the kids hum along... *kkh* ...it is... it is not unkind--'] },
  { id: 'pl_q', source: 'planet', stage: 3, sector: 4, worldIndex: null, pages: ['...nothing here... *static* ...no, wait... there is... a breath... *kkh* ...someone is breathing... very far away--'] },
  { id: 'pl_cantor_a', source: 'planet', stage: 4, worldIndex: 499, pages: ['...we are the Warden... *static* ...we are the Warden... *kkh* ...small ones... we hear you...', '...please... do not shout...'] },
  { id: 'pl_cantor_b', source: 'planet', stage: 4, worldIndex: 499, pages: ['...the song is old... *static* ...older than your... *kkh* ...we are not angry... we are only... afraid--'] },
];

/** Every fragment, with long pages split to fit the dialogue box. */
export const COMMS: readonly CommFragment[] = RAW_COMMS.map((c) => ({ ...c, pages: paginate(c.pages) }));

const BY_ID: ReadonlyMap<string, CommFragment> = new Map(COMMS.map((c) => [c.id, c]));

export function getComm(id: string): CommFragment | undefined {
  return BY_ID.get(id);
}

/** Story stage for comms, from plain state numbers (call with the state's counts; pure). */
export function commStage(opts: { halcyonRestored: boolean; lighthouses: number; inQuiet: boolean; atCantor: boolean }): CommStage {
  if (opts.atCantor) return 4;
  if (opts.inQuiet || opts.lighthouses >= 3) return 3;
  if (opts.lighthouses >= 1) return 2;
  return opts.halcyonRestored ? 1 : 0;
}

export interface CommQuery {
  source: CommSource;
  stage: CommStage;
  /** Planets and the console may pass the current sector and world for flavor. */
  sector?: SectorId;
  worldIndex?: number;
  /** Fragment ids already heard (avoid repeats until everything eligible has been heard). */
  heard?: readonly string[];
}

/**
 * Choose a fragment: same source, never ahead of the story stage; world match first, then sector match, then any.
 * Prefers fragments not yet heard and the highest eligible stage. Deterministic given rngNext.
 * Always returns a fragment (falls back to the earliest of that source), never throws.
 */
export function pickComm(q: CommQuery, rngNext: () => number): CommFragment {
  const heard = new Set(q.heard ?? []);
  const eligible = COMMS.filter((c) => c.source === q.source && c.stage <= q.stage);
  const pool0 = eligible.length ? eligible : COMMS.filter((c) => c.source === q.source);
  const rank = (c: CommFragment): number => {
    let r = c.stage * 2;
    if (q.worldIndex !== undefined && c.worldIndex === q.worldIndex) r += 100;
    else if (q.sector !== undefined && c.sector === q.sector) r += 20;
    if (heard.has(c.id)) r -= 1000;
    return r;
  };
  let best = -Infinity;
  for (const c of pool0) best = Math.max(best, rank(c));
  const top = pool0.filter((c) => rank(c) >= best - 3);
  const i = Math.min(top.length - 1, Math.floor(Math.max(0, Math.min(0.999999, rngNext())) * top.length));
  return top[i] ?? COMMS[0]!;
}
