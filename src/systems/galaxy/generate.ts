// generateGalaxy(seed): the 500 worlds. Deterministic, pure TypeScript (runs in Node and the browser).
// Order of work: positions -> lanes -> biomes -> physical fields -> colony + population -> conflict ->
// gates + storyline (signature-unique) -> fragments -> role clues -> names -> assembly.

import type {
  Biome, ColonyType, ConflictType, GateType, Hazard, SectorId, WorldInfo,
} from '../../contracts/gameplay';
import type { Role } from '../../contracts/state';
import { GALAXY_SEED } from '../../contracts/state';
import {
  LIGHTHOUSES, OUTER_POPULATION, SECTOR_CODES, WORLD, WORLD_COUNT,
} from './constants';
import { buildLanes, layoutPoints } from './layout';
import type { LayoutPoint } from './layout';
import { designationOf, generateWorldNames } from './names';
import { Rand, mix } from './rng';
import { compatibleTemplates, fillStoryline, storylineFor, STORY_TEMPLATES } from './storylines';
import type { StoryTemplate } from './storylines';

// ───────────────────────────── Tables ─────────────────────────────

type W<K extends string> = Record<K, number>;

// prettier-ignore
const BIOME_WEIGHTS: readonly W<Biome>[] = [
  // Near Reach: mostly terran, ocean, barren
  { terran: 32, ocean: 22, barren: 24, desert: 8, jungle: 6, ice: 4, magma: 1, gas: 1, toxic: 1, crystal: 1 },
  // Lantern Belt
  { terran: 14, ocean: 14, barren: 12, desert: 12, jungle: 12, ice: 12, magma: 8, gas: 6, toxic: 5, crystal: 5 },
  // Driftlands
  { terran: 8, ocean: 10, barren: 12, desert: 12, jungle: 10, ice: 12, magma: 12, gas: 10, toxic: 8, crystal: 8 },
  // Far Shoals
  { terran: 4, ocean: 6, barren: 12, desert: 10, jungle: 6, ice: 10, magma: 12, gas: 14, toxic: 14, crystal: 12 },
  // The Quiet: heavy gas, crystal, toxic
  { terran: 1, ocean: 2, barren: 8, desert: 2, jungle: 1, ice: 6, magma: 6, gas: 28, toxic: 22, crystal: 24 },
];

// prettier-ignore
const COLONY_SECTOR_WEIGHTS: readonly W<ColonyType>[] = [
  { terraformed_colony: 40, research_outpost: 15, mining_station: 15, robot_terraforming_site: 20, abandoned: 10 },
  { terraformed_colony: 30, research_outpost: 18, mining_station: 17, robot_terraforming_site: 22, abandoned: 13 },
  { terraformed_colony: 20, research_outpost: 20, mining_station: 20, robot_terraforming_site: 24, abandoned: 16 },
  { terraformed_colony: 14, research_outpost: 20, mining_station: 22, robot_terraforming_site: 26, abandoned: 18 },
  { terraformed_colony: 4, research_outpost: 16, mining_station: 10, robot_terraforming_site: 30, abandoned: 40 },
];

// prettier-ignore
const COLONY_BIOME_FACTOR: Record<ColonyType, W<Biome>> = {
  terraformed_colony: { terran: 1.6, ocean: 1.3, jungle: 1.2, desert: 0.8, ice: 0.6, barren: 0.3, magma: 0.15, gas: 0.3, toxic: 0.4, crystal: 0.3 },
  research_outpost: { terran: 0.7, ocean: 0.8, jungle: 1, desert: 1, ice: 1.5, barren: 1, magma: 1, gas: 1.6, toxic: 1.5, crystal: 1.8 },
  mining_station: { terran: 0.3, ocean: 0.4, jungle: 0.5, desert: 1, ice: 1.4, barren: 1.8, magma: 2, gas: 0.8, toxic: 0.8, crystal: 2 },
  robot_terraforming_site: { terran: 0.6, ocean: 0.9, jungle: 0.9, desert: 1.3, ice: 1.1, barren: 1.6, magma: 1.4, gas: 1.2, toxic: 1.6, crystal: 1 },
  abandoned: { terran: 0.6, ocean: 0.8, jungle: 1, desert: 1.1, ice: 1, barren: 1.2, magma: 1, gas: 1, toxic: 1.2, crystal: 1 },
};

/** [min, spread, robotFractionLow, robotFractionHigh] for population generation. */
const POP_SHAPE: Record<ColonyType, [number, number, number, number]> = {
  terraformed_colony: [90, 1110, 0.08, 0.2],
  research_outpost: [20, 270, 0.1, 0.25],
  mining_station: [40, 390, 0.25, 0.45],
  robot_terraforming_site: [30, 320, 1, 1],
  abandoned: [3, 77, 1, 1],
};

// prettier-ignore
const GRAVITY: Record<Biome, [number, number]> = {
  terran: [0.8, 1.2], ocean: [0.7, 1.1], ice: [0.5, 1.0], magma: [1.0, 1.8], gas: [1.2, 2.0],
  desert: [0.6, 1.1], jungle: [0.7, 1.1], barren: [0.2, 0.9], toxic: [0.8, 1.3], crystal: [0.4, 1.0],
};
// prettier-ignore
const TEMPERATURE: Record<Biome, [number, number]> = {
  terran: [6, 30], ocean: [12, 32], ice: [-95, -12], magma: [90, 400], gas: [-120, 20],
  desert: [30, 66], jungle: [24, 42], barren: [-140, 90], toxic: [18, 62], crystal: [-60, 40],
};
type Atmo = WorldInfo['atmosphere'];
// prettier-ignore
const ATMOSPHERE: Record<Biome, W<Atmo>> = {
  terran: { breathable: 85, thin: 15, none: 0, toxic: 0 },
  ocean: { breathable: 80, thin: 20, none: 0, toxic: 0 },
  ice: { breathable: 25, thin: 60, none: 15, toxic: 0 },
  magma: { breathable: 0, thin: 35, none: 15, toxic: 50 },
  gas: { breathable: 0, thin: 30, none: 0, toxic: 70 },
  desert: { breathable: 40, thin: 50, none: 10, toxic: 0 },
  jungle: { breathable: 70, thin: 10, none: 0, toxic: 20 },
  barren: { breathable: 0, thin: 35, none: 65, toxic: 0 },
  toxic: { breathable: 0, thin: 0, none: 0, toxic: 100 },
  crystal: { breathable: 20, thin: 50, none: 30, toxic: 0 },
};
const ATMOS: readonly Atmo[] = ['breathable', 'thin', 'none', 'toxic'];

// prettier-ignore
const GATE_WEIGHTS: Record<Biome, W<GateType>> = {
  ocean: { water: 6, storm: 2, rubble: 1, door: 1, power: 1, chasm: 0, hazard: 0, dark: 0 },
  ice: { water: 3, chasm: 4, rubble: 2, storm: 1, door: 1, power: 1, dark: 1, hazard: 0 },
  magma: { hazard: 6, chasm: 2, rubble: 2, power: 1, door: 1, storm: 0, water: 0, dark: 0 },
  gas: { chasm: 5, storm: 5, power: 1, door: 1, water: 0, rubble: 0, hazard: 0, dark: 0 },
  toxic: { hazard: 5, dark: 4, water: 1, rubble: 1, door: 1, power: 1, chasm: 0, storm: 0 },
  crystal: { dark: 5, rubble: 4, chasm: 1, door: 1, power: 1, water: 0, hazard: 0, storm: 0 },
  jungle: { rubble: 4, water: 4, dark: 1, door: 1, chasm: 1, storm: 1, hazard: 0, power: 0 },
  desert: { storm: 4, rubble: 4, chasm: 1, door: 1, power: 1, water: 0, hazard: 0, dark: 0 },
  barren: { chasm: 3, door: 4, power: 4, rubble: 2, dark: 1, water: 0, hazard: 0, storm: 0 },
  terran: { chasm: 2, water: 2, rubble: 2, door: 2, power: 2, storm: 1, dark: 1, hazard: 0.5 },
};

// prettier-ignore
const CONFLICT_BIOME: Record<ConflictType, { base: number } & Partial<W<Biome>>> = {
  hushed_machines: { base: 3 },
  storm_season: { base: 1, ocean: 3, gas: 4, desert: 3, terran: 2, ice: 2, jungle: 1.5 },
  wildlife: { base: 0.5, jungle: 4, terran: 3, ocean: 2, desert: 1.5, toxic: 2, magma: 0.1, gas: 1, crystal: 1, ice: 1.5 },
  raiders: { base: 1, terran: 0.7, desert: 2, barren: 2, ice: 2, crystal: 2 },
  reactor_failure: { base: 1.5, magma: 3, ice: 2, barren: 2 },
  food_shortage: { base: 1.2, terran: 2, jungle: 2, desert: 2, ice: 1.5 },
  quake: { base: 0.4, magma: 4, crystal: 3, ice: 2, barren: 2, desert: 1.5, gas: 0.1 },
  flooding: { base: 0.1, ocean: 4, jungle: 3, terran: 2, toxic: 2, ice: 1.5 },
  sickness: { base: 0.6, jungle: 3, toxic: 3, terran: 1.5, ocean: 1.5, crystal: 1.5, ice: 1.5 },
  lost_contact: { base: 2 },
};
const CONFLICTS: readonly ConflictType[] = [
  'hushed_machines', 'storm_season', 'wildlife', 'raiders', 'reactor_failure',
  'food_shortage', 'quake', 'flooding', 'sickness', 'lost_contact',
];
const COLONIES: readonly ColonyType[] = [
  'terraformed_colony', 'research_outpost', 'mining_station', 'robot_terraforming_site', 'abandoned',
];

const FRAGMENT_QUOTA: readonly number[] = [5, 13, 16, 15, 11];
const FRAGMENT_BIOME_WEIGHT: W<Biome> = {
  crystal: 4, gas: 2, ice: 1.5, toxic: 1.2, terran: 1, ocean: 1, desert: 1, jungle: 1, barren: 1, magma: 1,
};

// ───────────────────────────── Fixed worlds ─────────────────────────────

interface Special {
  name: string;
  designation?: string;
  special: NonNullable<WorldInfo['special']>;
  biome: Biome;
  colony: ColonyType;
  conflict: ConflictType;
  story: string;
  gates: GateType[];
  difficulty?: 1 | 2 | 3 | 4 | 5;
  /** Fixed physical fields (otherwise generated for the biome). */
  physical?: { gravity: number; atmosphere: Atmo; temperatureC: number; hazard: Hazard };
  /** Fixed population (otherwise generated and counted in the 100,000). */
  pop?: { humans: number; robots: number };
}

const SPECIALS: Readonly<Record<number, Special>> = {
  [WORLD.NOVA]: {
    name: 'Nova Galactica', designation: 'NG-000', special: 'nova', biome: 'barren', colony: 'research_outpost',
    conflict: 'lost_contact', story: 'nova_hub', gates: ['door'], difficulty: 1,
    physical: { gravity: 0.2, atmosphere: 'none', temperatureC: -23, hazard: 'none' },
    pop: { humans: 1800, robots: 420 },
  },
  [WORLD.HALCYON]: {
    name: 'Halcyon', designation: 'NR-001', special: 'halcyon', biome: 'terran', colony: 'terraformed_colony',
    conflict: 'hushed_machines', story: 'halcyon_brandt', gates: ['chasm'], difficulty: 1,
    physical: { gravity: 0.95, atmosphere: 'breathable', temperatureC: 17, hazard: 'none' },
    pop: { humans: 2012, robots: 304 },
  },
  [LIGHTHOUSES[0]!]: {
    name: 'Mireth', designation: 'LH-002', special: 'lighthouse', biome: 'ocean', colony: 'research_outpost',
    conflict: 'flooding', story: 'lh_mireth', gates: ['water', 'storm'],
  },
  [LIGHTHOUSES[1]!]: {
    name: "Kessler's Drift", designation: 'LH-003', special: 'lighthouse', biome: 'ice', colony: 'mining_station',
    conflict: 'lost_contact', story: 'lh_kessler', gates: ['chasm', 'rubble'],
  },
  [LIGHTHOUSES[2]!]: {
    name: 'Pyre', designation: 'LH-004', special: 'lighthouse', biome: 'magma', colony: 'research_outpost',
    conflict: 'reactor_failure', story: 'lh_pyre', gates: ['hazard', 'chasm', 'power'],
  },
  [LIGHTHOUSES[3]!]: {
    name: 'Verdance', designation: 'LH-005', special: 'lighthouse', biome: 'jungle', colony: 'terraformed_colony',
    conflict: 'wildlife', story: 'lh_verdance', gates: ['water', 'rubble', 'dark'],
  },
  [LIGHTHOUSES[4]!]: {
    name: 'Ashfall', designation: 'LH-006', special: 'lighthouse', biome: 'desert', colony: 'mining_station',
    conflict: 'storm_season', story: 'lh_ashfall', gates: ['storm', 'rubble', 'door'],
  },
  [WORLD.CANTOR]: {
    name: "Cantor's Deep", designation: 'TQ-499', special: 'cantor', biome: 'gas', colony: 'abandoned',
    conflict: 'hushed_machines', story: 'cantor_deep', gates: ['storm', 'chasm', 'power'], difficulty: 5,
    physical: { gravity: 1.9, atmosphere: 'toxic', temperatureC: -62, hazard: 'toxic' },
    pop: { humans: 0, robots: 260 },
  },
};

// ───────────────────────────── Helpers ─────────────────────────────

function pickWeighted<K extends string>(rng: Rand, table: Record<K, number>): K {
  const keys = Object.keys(table) as K[];
  return rng.weighted(keys, (k) => table[k]);
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function dist2(a: LayoutPoint, b: LayoutPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function gateCount(rng: Rand, difficulty: number): number {
  const r = rng.next();
  switch (difficulty) {
    case 1: return r < 0.85 ? 1 : 2;
    case 2: return r < 0.55 ? 1 : 2;
    case 3: return r < 0.15 ? 1 : r < 0.8 ? 2 : 3;
    case 4: return r < 0.5 ? 2 : 3;
    default: return r < 0.3 ? 2 : 3;
  }
}

/** Draw `count` distinct gate types suited to the biome, in the order the player meets them. */
function rollGates(rng: Rand, biome: Biome, difficulty: number, loose: boolean): GateType[] {
  const count = gateCount(rng, difficulty);
  const base = GATE_WEIGHTS[biome];
  const types = Object.keys(base) as GateType[];
  const out: GateType[] = [];
  while (out.length < count) {
    const t = rng.weighted(types, (g) => {
      if (out.includes(g)) return 0;
      let w = base[g];
      if (loose) w = w > 0 ? w : 0.25;
      if (difficulty >= 4 && (g === 'door' || g === 'power')) w *= 1.5;
      return w;
    });
    if (out.includes(t)) break;
    out.push(t);
  }
  return out;
}

/** Population totals must come out exact: largest-remainder apportionment of `total` over `raw`. */
function apportion(raw: readonly number[], total: number): number[] {
  const sum = raw.reduce((a, b) => a + b, 0);
  const quota = raw.map((r) => (r * total) / sum);
  const out = quota.map((q) => Math.floor(q));
  let left = total - out.reduce((a, b) => a + b, 0);
  const order = quota.map((q, i) => ({ i, f: q - Math.floor(q) })).sort((a, b) => b.f - a.f || a.i - b.i);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) out[order[k]!.i]!++;
  return out;
}

// ───────────────────────────── The generator ─────────────────────────────

interface Draft {
  index: number;
  pt: LayoutPoint;
  seed: number;
  rng: Rand;
  biome: Biome;
  physical: NonNullable<Special['physical']>;
  colony: ColonyType;
  rawPop: number;
  robotFrac: number;
  humans: number;
  robots: number;
  conflict: ConflictType;
  difficulty: 1 | 2 | 3 | 4 | 5;
  gates: GateType[];
  story: string;
  hasFragment: boolean;
  roleClue: Role | null;
  name: string;
}

export function generateGalaxy(seed: number = GALAXY_SEED): WorldInfo[] {
  const points = layoutPoints(seed);
  const lanes = buildLanes(points);
  const master = new Rand(mix(seed, 0x6a1a));

  // Region seeds give neighbouring worlds matching biomes (so the map has continents of ice, swamp, ...).
  const regionIds: number[] = [];
  const pool = Array.from({ length: WORLD_COUNT - 7 }, (_, i) => i + 7);
  master.shuffle(pool);
  for (let i = 0; i < 34; i++) regionIds.push(pool[i]!);
  const regionBiome = regionIds.map((id) => pickWeighted(master, BIOME_WEIGHTS[points[id]!.sector]));

  const drafts: Draft[] = [];
  for (let i = 0; i < WORLD_COUNT; i++) {
    const pt = points[i]!;
    const wseed = mix(seed, i + 1);
    const rng = new Rand(mix(wseed, 0x77));
    const sp = SPECIALS[i];
    const sector = pt.sector;

    // Biome
    let biome: Biome;
    if (sp) biome = sp.biome;
    else {
      let nearest = 0;
      let nd = Infinity;
      regionIds.forEach((id, k) => {
        const d = dist2(pt, points[id]!);
        if (d < nd) {
          nd = d;
          nearest = k;
        }
      });
      biome = rng.chance(0.6) ? regionBiome[nearest]! : pickWeighted(rng, BIOME_WEIGHTS[sector]);
    }

    // Physical fields
    let physical = sp?.physical;
    if (!physical) {
      const [g0, g1] = GRAVITY[biome];
      const [t0, t1] = TEMPERATURE[biome];
      const atmosphere = pickWeighted(rng, ATMOSPHERE[biome]);
      let hazard: Hazard = 'none';
      if (biome === 'magma') hazard = 'heat';
      else if (biome === 'ice') hazard = 'cold';
      else if (biome === 'toxic') hazard = 'toxic';
      else if (biome === 'desert' && rng.chance(0.3)) hazard = 'radiation';
      else if (biome === 'barren' && rng.chance(0.35)) hazard = 'radiation';
      else if (biome === 'crystal' && rng.chance(0.25)) hazard = 'radiation';
      else if (atmosphere === 'toxic') hazard = 'toxic';
      physical = { gravity: round2(rng.range(g0, g1)), atmosphere, temperatureC: Math.round(rng.range(t0, t1)), hazard };
    }

    // Colony type
    let colony: ColonyType;
    if (sp) colony = sp.colony;
    else {
      colony = rng.weighted(COLONIES, (c) => COLONY_SECTOR_WEIGHTS[sector]![c] * COLONY_BIOME_FACTOR[c][biome]);
    }
    const [lo, spread, rf0, rf1] = POP_SHAPE[colony];
    const u = rng.next();
    let rawPop = lo + spread * u * u;
    if (colony === 'terraformed_colony' && (biome === 'terran' || biome === 'ocean' || biome === 'jungle') && rng.chance(0.05)) rawPop *= 2.2;
    const robotFrac = rf0 + (rf1 - rf0) * rng.next();

    const difficulty: Draft['difficulty'] = sp
      ? (sp.difficulty ?? ((sector + 1) as Draft['difficulty']))
      : (Math.max(1, Math.min(5, sector + 1 + (rng.chance(0.24) ? (rng.chance(0.5) ? 1 : -1) : 0))) as Draft['difficulty']);

    drafts.push({
      index: i, pt, seed: wseed, rng, biome, physical, colony, rawPop, robotFrac,
      humans: 0, robots: 0, conflict: sp?.conflict ?? 'hushed_machines', difficulty,
      gates: sp?.gates ?? [], story: sp?.story ?? '', hasFragment: false, roleClue: null, name: sp?.name ?? '',
    });
  }

  // Population: fixed worlds keep their numbers; the rest share the remainder so the outer total is exactly 100,000.
  let fixedOuter = 0;
  const free: Draft[] = [];
  for (const d of drafts) {
    const sp = SPECIALS[d.index];
    if (sp?.pop) {
      d.humans = sp.pop.humans;
      d.robots = sp.pop.robots;
      if (d.index !== WORLD.NOVA) fixedOuter += d.humans + d.robots;
    } else free.push(d);
  }
  const totals = apportion(free.map((d) => d.rawPop), OUTER_POPULATION - fixedOuter);
  free.forEach((d, k) => {
    const t = totals[k]!;
    const humanColony = d.colony === 'terraformed_colony' || d.colony === 'research_outpost' || d.colony === 'mining_station';
    if (humanColony) {
      d.humans = Math.max(3, Math.round(t * (1 - d.robotFrac)));
      d.robots = t - d.humans;
      if (d.robots < 0) {
        d.humans = t;
        d.robots = 0;
      }
    } else {
      d.humans = 0;
      d.robots = t;
    }
  });

  // Conflict, gates and storyline. Signature (biome, conflict, colony, storyline, gates) is unique per world.
  const seen = new Set<string>();
  const templateUse = new Map<string, number>();
  const sigOf = (d: Draft): string => `${d.biome}|${d.conflict}|${d.colony}|${d.story}|${d.gates.join('.')}`;
  for (const d of drafts) {
    const sp = SPECIALS[d.index];
    if (sp) {
      seen.add(sigOf(d));
      continue;
    }
    const rng = d.rng;
    const sector = d.pt.sector;
    let done = false;
    for (let attempt = 0; attempt < 120 && !done; attempt++) {
      const loose = attempt > 60;
      const gates = rollGates(rng, d.biome, d.difficulty, loose);
      const feasible = CONFLICTS.filter((c) => compatibleTemplates(d.biome, c, d.colony, d.humans, gates).length > 0);
      if (feasible.length === 0) continue;
      const conflict = rng.weighted(feasible, (c) => {
        const tab = CONFLICT_BIOME[c];
        let w = loose ? 1 : (tab[d.biome] ?? tab.base);
        if (c === 'hushed_machines' && d.humans === 0) w += 2;
        if (c === 'lost_contact' && (d.colony === 'abandoned' || d.colony === 'research_outpost')) w *= 2;
        if (c === 'raiders' && d.humans > 0) w *= 1.3 + sector * 0.15;
        return w;
      });
      const options = compatibleTemplates(d.biome, conflict, d.colony, d.humans, gates);
      const tpl: StoryTemplate = rng.weighted(options, (t) => 1 / (1 + (templateUse.get(t.id) ?? 0)));
      d.conflict = conflict;
      d.story = tpl.id;
      d.gates = gates;
      if (seen.has(sigOf(d))) continue;
      seen.add(sigOf(d));
      templateUse.set(tpl.id, (templateUse.get(tpl.id) ?? 0) + 1);
      done = true;
    }
    if (!done) {
      // Practically unreachable (the tests would flag it): keep going with the last roll.
      console.warn(`[galaxy] could not find a unique storyline signature for world ${d.index}`);
      seen.add(sigOf(d));
    }
  }

  // Choir Fragments: per-sector quotas, crystal-heavy. None on the fixed worlds.
  const frag = new Rand(mix(seed, 0xf7a6));
  for (let s = 0; s < 5; s++) {
    const cand = drafts.filter((d) => d.pt.sector === s && !SPECIALS[d.index]);
    for (let n = 0; n < FRAGMENT_QUOTA[s]! && cand.length > 0; n++) {
      const pick = frag.weighted(cand, (d) => FRAGMENT_BIOME_WEIGHT[d.biome]);
      pick.hasFragment = true;
      cand.splice(cand.indexOf(pick), 1);
    }
  }

  // Role clues (one role per world, none in The Quiet): Scout 4 Pathfinder-1 clues, others get target worlds.
  const clue = new Rand(mix(seed, 0xc1e5));
  const assign = (role: Role, perSector: readonly number[], eligible: (d: Draft) => boolean, weight: (d: Draft) => number): void => {
    for (let s = 0; s < perSector.length; s++) {
      for (let n = 0; n < perSector[s]!; n++) {
        const cand = drafts.filter((d) => d.pt.sector === s && !SPECIALS[d.index] && d.roleClue === null && eligible(d));
        if (cand.length === 0) continue;
        clue.weighted(cand, weight).roleClue = role;
      }
    }
  };
  assign('scout', [0, 1, 1, 2], () => true, (d) => (d.colony === 'abandoned' || d.colony === 'research_outpost' ? 3 : 1));
  assign('military', [1, 3, 3, 3], (d) => d.humans > 0 && (d.conflict === 'raiders' || d.conflict === 'wildlife' || d.conflict === 'hushed_machines'), () => 1);
  assign('scientist', [0, 2, 3, 3], (d) => d.conflict === 'hushed_machines' || d.conflict === 'lost_contact' || d.hasFragment, (d) => (d.hasFragment ? 2 : 1));
  assign('engineer', [1, 3, 2, 2], (d) => d.colony === 'terraformed_colony' || d.colony === 'mining_station' || d.conflict === 'reactor_failure', (d) => (d.conflict === 'reactor_failure' ? 3 : 1));

  // Names (specials fixed) and assembly.
  const fixed = new Map<number, string>();
  for (const k of Object.keys(SPECIALS)) fixed.set(Number(k), SPECIALS[Number(k)]!.name);
  const names = generateWorldNames(
    new Rand(mix(seed, 0x4a3e)),
    drafts.map((d) => ({ biome: d.biome, sector: d.pt.sector })),
    fixed,
  );

  return drafts.map((d): WorldInfo => {
    const sp = SPECIALS[d.index];
    const name = names[d.index]!;
    const partial = { name, seed: d.seed, biome: d.biome, population: { humans: d.humans, robots: d.robots } };
    const story = sp ? storylineFor(d.story, partial) : fillStoryline(STORY_TEMPLATES.find((t) => t.id === d.story)!, partial);
    return {
      index: d.index,
      name,
      designation: sp?.designation ?? designationOf(SECTOR_CODES[d.pt.sector]!, d.index),
      sector: d.pt.sector,
      x: d.pt.x,
      y: d.pt.y,
      biome: d.biome,
      gravity: d.physical.gravity,
      atmosphere: d.physical.atmosphere,
      temperatureC: d.physical.temperatureC,
      hazard: d.physical.hazard,
      population: { humans: d.humans, robots: d.robots },
      colonyType: d.colony,
      conflict: d.conflict,
      storyline: { id: story.id, title: story.title, hook: story.hook },
      gates: d.gates.slice(),
      difficulty: d.difficulty,
      lanes: lanes[d.index]!.slice(),
      lighthouse: sp?.special === 'lighthouse',
      hasFragment: d.hasFragment,
      roleClue: d.roleClue,
      special: sp?.special ?? null,
      seed: d.seed,
    };
  });
}
