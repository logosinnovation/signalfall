// Name generation: themed syllable names for worlds, people, robots and local places. Pure, seeded, ASCII only.
// Every world name is unique (also by first word); names are screened against a block list of real places,
// brands, cast names and rude fragments.

import type { Biome, SectorId } from '../../contracts/gameplay';
import { Rand } from './rng';

export type NameTheme = 'liquid' | 'hard' | 'crisp' | 'mythic' | 'sour' | 'warm';

interface ThemeDef {
  onsets: string[];
  vowels: string[];
  codas: string[];
  endings: string[];
}

// prettier-ignore
const THEMES: Record<NameTheme, ThemeDef> = {
  liquid: {
    onsets: ['', 'l', 'm', 'n', 'v', 's', 'r', 'w', 'sh', 'th', 'f', 'h', 'ly', 'ny'],
    vowels: ['a', 'e', 'i', 'o', 'u', 'a', 'e', 'i', 'o', 'ae', 'ia', 'oa', 'ee'],
    codas: ['', '', '', 'l', 'n', 'r', 's', 'm', 'nd', 'th'],
    endings: ['a', 'is', 'ora', 'el', 'ine', 'une', 'ia', 'eth', 'ar', 'ys'],
  },
  hard: {
    onsets: ['k', 'g', 't', 'd', 'b', 'v', 'z', 'kr', 'gr', 'dr', 'br', 'tr', 'sk', 'st', 'th', 'kh'],
    vowels: ['a', 'o', 'u', 'e', 'i'],
    codas: ['rk', 'th', 'x', 'n', 'rn', 'sk', 'ld', 'rd', 'k', 'g', 'z', 'm', 'lt'],
    endings: ['ax', 'orn', 'uk', 'ek', 'ar', 'on', 'ask', 'urn', 'ith', 'ok'],
  },
  crisp: {
    onsets: ['s', 'sk', 'f', 'n', 'v', 'th', 'ch', 'sn', 'fl', 'sl', 'l', 'r'],
    vowels: ['i', 'e', 'ie', 'y', 'a', 'ei', 'i'],
    codas: ['', 'l', 'n', 's', 'k', 't', 'v', 'nt', 'ft'],
    endings: ['ik', 'ell', 'ev', 'is', 'ia', 'in', 'el', 'ant', 'iel', 'ys'],
  },
  mythic: {
    onsets: ['', 'c', 'th', 'l', 'ph', 'm', 'n', 's', 'z', 'h', 'ch'],
    vowels: ['a', 'a', 'o', 'e', 'u', 'i', 'io', 'ae', 'ea', 'ia'],
    codas: ['', '', 's', 'n', 'l', 'th', 'x', 'r'],
    endings: ['ion', 'ara', 'ys', 'eon', 'oria', 'uma', 'ex', 'aris', 'ora', 'ath'],
  },
  sour: {
    onsets: ['gl', 'z', 'v', 'm', 'sl', 'gh', 'b', 'j', 'sn', 'gr', 'zh', 'kl'],
    vowels: ['u', 'o', 'a', 'e', 'oo', 'ee'],
    codas: ['', 'm', 'b', 'zz', 'sk', 'n', 'g', 'p', 'rp'],
    endings: ['ub', 'oom', 'ax', 'ob', 'ula', 'ep', 'ogg', 'ime', 'ule', 'orp'],
  },
  warm: {
    onsets: ['h', 'm', 'br', 't', 'd', 'c', 'p', 'b', 'r', 'w', 'j', 'cl', 'pr', 'fr'],
    vowels: ['a', 'o', 'e', 'i', 'u', 'ee', 'oa', 'ai'],
    codas: ['n', 'r', 'l', 'd', '', 'm', 's', 't', 'ck', 'sh'],
    endings: ['ton', 'by', 'ley', 'ford', 'wick', 'vale', 'mere', 'ham', 'stead', 'den'],
  },
};

const BIOME_THEME: Record<Biome, NameTheme> = {
  terran: 'warm', ocean: 'liquid', ice: 'crisp', magma: 'hard', gas: 'mythic',
  desert: 'hard', jungle: 'liquid', barren: 'hard', toxic: 'sour', crystal: 'crisp',
};
const SECTOR_THEME: readonly NameTheme[] = ['warm', 'liquid', 'hard', 'mythic', 'crisp'];

const BIOME_NOUNS: Record<Biome, string[]> = {
  terran: ['Reach', 'Landing', 'Rest', 'Crossing', 'Haven'],
  ocean: ['Shoal', 'Mere', 'Deep', 'Landing', 'Reef'],
  ice: ['Rest', 'Hold', 'Drift', 'Shelf', 'Fall'],
  magma: ['Hold', 'Forge', 'Furnace', 'Ridge', 'Cinder'],
  gas: ['Deep', 'Drift', 'Reach', 'Veil', 'Crown'],
  desert: ['Rest', 'Crossing', 'Dunes', 'Well', 'Pass'],
  jungle: ['Hollow', 'Haven', 'Canopy', 'Bloom', 'Glade'],
  barren: ['Outpost', 'Anchor', 'Flats', 'Hold', 'Watch'],
  toxic: ['Mire', 'Fen', 'Bog', 'Hollow', 'Sump'],
  crystal: ['Spire', 'Choir', 'Shard', 'Hollow', 'Facet'],
};
const PREFIXES = ['Old', 'New', 'Port', 'High', 'Fort', 'Low', 'Little'];

/** Whole base-word block list (lowercase): real places, bodies, brands, cast and fixed-world names. */
const BLOCK_WORDS = new Set([
  'earth', 'mars', 'venus', 'luna', 'sol', 'terra', 'gaia', 'atlas', 'titan', 'io', 'europa', 'ganymede', 'callisto', 'triton',
  'charon', 'ceres', 'pluto', 'vega', 'sirius', 'rigel', 'altair', 'polaris', 'deneb', 'orion', 'paris', 'london', 'rome', 'tokyo',
  'berlin', 'cairo', 'lima', 'oslo', 'kyoto', 'dallas', 'boston', 'miami', 'denver', 'vienna', 'madrid', 'athens', 'sparta', 'troy',
  'mali', 'peru', 'chad', 'cuba', 'iran', 'iraq', 'syria', 'kenya', 'india', 'china', 'nike', 'apple', 'sony', 'tesla', 'ford', 'dell',
  'audi', 'fiat', 'ikea', 'visa', 'nokia', 'honda', 'lexus', 'mazda', 'pepsi', 'coke', 'oreo', 'lego', 'zara', 'uber', 'lyft', 'asus',
  'acer', 'xbox', 'sega', 'juno', 'pip', 'castell', 'kade', 'bram', 'okafor', 'brandt', 'tamsin', 'wren', 'cora', 'dana', 'teo',
  'biscuit', 'halcyon', 'mireth', 'kessler', 'pyre', 'verdance', 'ashfall', 'cantor', 'nova', 'warden', 'choir', 'seeder', 'hush',
  'phoenix', 'galactica', 'moon', 'mono', 'zelda', 'mario', 'sonic', 'kirby', 'pikachu', 'kestrel', 'federation', 'hyrule', 'tatooine',
  'naboo', 'endor', 'hoth', 'arrakis', 'gallifrey', 'vulcan', 'romulus', 'klingon', 'dune', 'solaris', 'pandora', 'krypton',
]);
const BLOCK_SUBSTR = ['fuk', 'fck', 'cum', 'sex', 'nig', 'rape', 'tit', 'cock', 'dick', 'cunt', 'shit', 'piss', 'fag', 'gay', 'kkk', 'nazi',
  'anus', 'butt', 'poop', 'fart', 'damn', 'hell', 'slut', 'whor', 'porn', 'ass', 'ngr', 'jew', 'kill', 'dead', 'doom'];

let mythicOpen = false;

function pronounceable(w: string): boolean {
  if (w.length < 4 || w.length > 9) return false;
  if (/(.)\1\1/.test(w)) return false;
  if (/[aeiouy]{3}/.test(w)) return false;
  const groups = w.match(/[aeiouy]+/g) ?? [];
  if (groups.filter((g) => g.length > 1).length > 1) return false;
  if (groups.some((g) => g.length === 2 && g[0] === g[1] && g !== 'ee' && g !== 'oo')) return false;
  if (!/^[^aeiouy]/.test(w) && !mythicOpen) return false;
  if (/[^aeiouy]{4}/.test(w)) return false;
  if (!/[aeiouy]/.test(w)) return false;
  if (BLOCK_WORDS.has(w)) return false;
  for (const b of BLOCK_SUBSTR) if (w.includes(b)) return false;
  return true;
}

function syllable(rng: Rand, t: ThemeDef, withCoda: boolean): string {
  const coda = withCoda && rng.chance(0.6) ? rng.pick(t.codas) : '';
  return rng.pick(t.onsets) + rng.pick(t.vowels) + coda;
}

/** One themed syllable word (lowercase). Never returns a blocked word. */
export function syllableWord(rng: Rand, theme: NameTheme): string {
  const t = THEMES[theme];
  mythicOpen = theme === 'mythic';
  for (let tries = 0; tries < 80; tries++) {
    const r = rng.next();
    let w: string;
    if (r < 0.34) w = syllable(rng, t, true) + rng.pick(t.endings);
    else if (r < 0.72) w = syllable(rng, t, false) + syllable(rng, t, rng.chance(0.5));
    else w = syllable(rng, t, false) + syllable(rng, t, false) + rng.pick(t.endings);
    if (pronounceable(w)) return w;
  }
  return 'vessa';
}

function cap(w: string): string {
  return w.charAt(0).toUpperCase() + w.slice(1);
}

export interface WorldNameInput {
  biome: Biome;
  sector: SectorId;
}

/** Generate unique names for all worlds in index order. `fixed` holds pre-assigned names (specials). */
export function generateWorldNames(
  rng: Rand,
  inputs: readonly WorldNameInput[],
  fixed: ReadonlyMap<number, string>,
): string[] {
  const names: string[] = new Array(inputs.length).fill('');
  const firstWords = new Set<string>();
  const taken = new Set<string>();
  for (const [i, n] of fixed) {
    names[i] = n;
    taken.add(n.toLowerCase());
    firstWords.add(n.split(' ')[0]!.toLowerCase().replace(/'s$/, ''));
  }
  for (let i = 0; i < inputs.length; i++) {
    if (names[i]) continue;
    const inp = inputs[i]!;
    for (let attempt = 0; attempt < 500; attempt++) {
      const theme = rng.chance(0.72) ? BIOME_THEME[inp.biome] : SECTOR_THEME[inp.sector]!;
      const base = syllableWord(rng, theme);
      if (firstWords.has(base)) continue;
      const shape = rng.next();
      let name: string;
      if (shape < 0.62) name = cap(base);
      else if (shape < 0.8) name = `${cap(base)} ${rng.pick(BIOME_NOUNS[inp.biome])}`;
      else if (shape < 0.9) name = `${rng.pick(PREFIXES)} ${cap(base)}`;
      else name = `${cap(base)}'s ${rng.pick(BIOME_NOUNS[inp.biome])}`;
      if (taken.has(name.toLowerCase())) continue;
      firstWords.add(base);
      taken.add(name.toLowerCase());
      names[i] = name;
      break;
    }
    if (!names[i]) {
      // Practically unreachable; keep the contract (never throw, always unique).
      names[i] = `${cap(syllableWord(rng, 'warm'))} ${i}`;
    }
  }
  return names;
}

// ───────────────────────────── People, robots, places ─────────────────────────────

// prettier-ignore
const FIRST_NAMES = [
  'Ada', 'Beck', 'Cai', 'Dara', 'Eli', 'Faye', 'Gus', 'Hana', 'Ivo', 'Jun', 'Kit', 'Lena', 'Mara', 'Nico', 'Odessa', 'Perrin',
  'Quill', 'Rosa', 'Sunil', 'Tove', 'Uma', 'Vik', 'Wynn', 'Xavi', 'Yara', 'Zed', 'Alma', 'Bo', 'Cleo', 'Dov', 'Esme', 'Finn',
  'Greta', 'Hugo', 'Imre', 'Jada', 'Kofi', 'Lior', 'Mina', 'Noor', 'Otto', 'Petra', 'Remy', 'Sade', 'Tomas', 'Una', 'Viola',
  'Wes', 'Ximena', 'Yusra', 'Zora', 'Arlo', 'Bea', 'Cormac', 'Delia', 'Emeka', 'Farah', 'Gil', 'Hattie', 'Isidro', 'Joss',
  'Kalani', 'Linus', 'Marta', 'Nadia', 'Osei', 'Pia', 'Rafi', 'Soledad', 'Teodor', 'Ulla', 'Vesna', 'Wilf', 'Yoon', 'Zainab',
];
const SURNAME_ENDINGS = ['son', 'ford', 'er', 'ek', 'ova', 'ini', 'ley', 'man', 'by', 'ton', 'sen', 'dottir', 'wick', 'ado'];
const ROBOT_CLASSES = ['Hauler', 'Gantry', 'Tally', 'Spool', 'Riveter', 'Weld', 'Loom', 'Sower', 'Tender', 'Pump', 'Scribe', 'Mule', 'Arc', 'Lamp'];
const PLACE_NOUNS = ['Landing', 'Works', 'Yard', 'Terrace', 'Row', 'Crossing', 'Cut', 'Hollow', 'Rise', 'Station', 'Mill', 'Gate'];
const BIOME_PLACE_NOUNS: Record<Biome, string[]> = {
  terran: ['Meadow', 'Orchard', 'Ford', 'Green'],
  ocean: ['Pier', 'Lagoon', 'Breakwater', 'Reef'],
  ice: ['Shelf', 'Crevasse', 'Cairn', 'Floe'],
  magma: ['Vent', 'Slag Field', 'Caldera', 'Cinder Row'],
  gas: ['Deck', 'Platform', 'Gantry', 'Tether'],
  desert: ['Well', 'Dune Road', 'Wadi', 'Caravan Stop'],
  jungle: ['Canopy Walk', 'Clearing', 'Root Bridge', 'Glade'],
  barren: ['Flats', 'Quarry', 'Pad', 'Crater'],
  toxic: ['Boardwalk', 'Sump', 'Causeway', 'Fen Gate'],
  crystal: ['Spire', 'Cavern', 'Facet Hall', 'Shard Row'],
};

export function personName(rng: Rand): string {
  const first = rng.pick(FIRST_NAMES);
  let sur = cap(syllableWord(rng, 'warm'));
  if (sur.length < 5) sur += rng.pick(SURNAME_ENDINGS);
  return `${first} ${sur}`;
}

export function firstName(rng: Rand): string {
  return rng.pick(FIRST_NAMES);
}

export function robotCallsign(rng: Rand): string {
  return `${rng.pick(ROBOT_CLASSES)}-${rng.int(2, 98)}`;
}

export function placeName(rng: Rand, biome: Biome): string {
  const noun = rng.chance(0.5) ? rng.pick(BIOME_PLACE_NOUNS[biome]) : rng.pick(PLACE_NOUNS);
  return `${cap(syllableWord(rng, BIOME_THEME[biome]))} ${noun}`;
}

/** Catalog designation: sector code + scattered 3-digit number, unique per index (37 is coprime to 1000). */
export function designationOf(code: string, index: number): string {
  const n = (index * 37 + 101) % 1000;
  return `${code}-${String(n).padStart(3, '0')}`;
}
