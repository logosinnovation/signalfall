// Planet generation tests.  npx tsx tests/planetgen/planets.test.ts [--galaxy] [--quick]
//   Synthetic worlds: every biome × every gate type × difficulty 1..5 × several seeds, plus edge cases
//   (no gates, repeated gates, long chains, every hazard/conflict/colony type/role clue).
//   Checks: validatePlanet passes, deterministic output, timing (p95 under 60 ms per planet after warm-up),
//   gate/legend/prop invariants. --galaxy also validates every world from src/systems/galaxy (if it exists).
// Exits non-zero on any failure.

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  BIOMES, ENEMY_IDS, GATE_TYPES, MISSION_PROPS, type Biome, type ColonyType, type ConflictType, type GateType, type Hazard, type WorldInfo,
} from '../../src/contracts/gameplay';
import { ROLES, type Role } from '../../src/contracts/state';
import { generatePlanet, registerAuthoredLayout, validatePlanet, type PlanetLayout } from '../../src/systems/planetgen/index';

const argv = process.argv.slice(2);
const QUICK = argv.includes('--quick');
const GALAXY = argv.includes('--galaxy');
const SEEDS = QUICK ? [1] : [1, 2, 3];

let failures = 0;
const fail = (msg: string): void => {
  failures++;
  if (failures <= 60) console.log('  FAIL ' + msg);
};

const HAZARDS: Hazard[] = ['none', 'heat', 'cold', 'toxic', 'radiation'];
const CONFLICTS: ConflictType[] = ['hushed_machines', 'storm_season', 'wildlife', 'raiders', 'reactor_failure', 'food_shortage', 'quake', 'flooding', 'sickness', 'lost_contact'];
const COLONIES: ColonyType[] = ['terraformed_colony', 'research_outpost', 'mining_station', 'robot_terraforming_site', 'abandoned'];

function mix(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x27d4eb2d);
  return (h ^ (h >>> 13)) >>> 0;
}

let worldCounter = 2;
function makeWorld(biome: Biome, gates: GateType[], difficulty: 1 | 2 | 3 | 4 | 5, seed: number, over: Partial<WorldInfo> = {}): WorldInfo {
  const k = worldCounter++;
  const h = mix(k, seed);
  const colonyType = COLONIES[h % COLONIES.length]!;
  const humans = colonyType === 'abandoned' || colonyType === 'robot_terraforming_site' ? 0 : 20 + (h % 900);
  return {
    index: 2 + (k % 490), name: `Test-${k}`, designation: `TS-${k}`, sector: Math.min(4, difficulty - 1) as 0 | 1 | 2 | 3 | 4,
    x: 0, y: 0, biome, gravity: 1, atmosphere: 'thin', temperatureC: 10,
    hazard: HAZARDS[(h >>> 3) % HAZARDS.length]!,
    population: { humans, robots: colonyType === 'abandoned' ? 0 : 5 + (h % 40) },
    colonyType,
    conflict: CONFLICTS[(h >>> 7) % CONFLICTS.length]!,
    storyline: { id: `story_${k % 45}`, title: 'Test Story', hook: 'A hook.' },
    gates, difficulty, lanes: [], lighthouse: false,
    hasFragment: ((h >>> 11) & 3) === 0,
    roleClue: ((h >>> 13) & 1) ? ROLES[(h >>> 14) % 4]! as Role : null,
    special: null,
    seed: mix(h, 77),
    ...over,
  };
}

function gateList(focal: GateType, difficulty: number, seed: number): GateType[] {
  const n = 1 + Math.floor(difficulty / 2) + (seed % 2);
  const out: GateType[] = [];
  for (let k = 0; k < n; k++) out.push(GATE_TYPES[mix(seed * 31 + k, difficulty + focal.length) % GATE_TYPES.length]!);
  out[seed % n] = focal;
  return out;
}

interface Stat { ms: number; cpu: number; attempts: number }
const stats: Stat[] = [];

/** Beacons that ended up off the camera side of the pad (north/west: the shuttle could hide them). */
let beaconOffSide = 0;
let beaconCount = 0;

/**
 * Integration invariants shared by the sweep and --galaxy: the landing beacon sits south or east of the pad (toward
 * the camera, so the shuttle on the pad's north half never hides it), and a dark/storm zone is `ambient` exactly when
 * no gate leads into it.
 */
function integrationChecks(L: PlanetLayout, label: string, strictBeacon: boolean): void {
  const b = L.pois.find((p) => p.kind === 'beacon');
  if (b) {
    beaconCount++;
    const towardCam = b.z >= L.landing.z + 2.5 || (b.x >= L.landing.x + 2.5 && b.z >= L.landing.z + 0.5);
    if (!towardCam) {
      beaconOffSide++;
      if (strictBeacon) fail(`${label}: beacon at (${b.x}, ${b.z}) is not south/east of the pad (${L.landing.x}, ${L.landing.z})`);
    }
  }
  for (const z of L.zones) {
    if (z.kind === 'hazard') {
      if (z.ambient) fail(`${label}: hazard zone ${z.id} marked ambient`);
      continue;
    }
    const gated = L.gates.some((g) => g.leadsTo === z.region && g.type === z.kind);
    if (!!z.ambient === gated) fail(`${label}: ${z.kind} zone ${z.id} ambient=${!!z.ambient} but gated=${gated}`);
    const flagged = (L.map.regions ?? []).filter((r) => r.id.startsWith(`${z.id}#`));
    if (flagged.some((r) => !!r.flags?.ambient !== !!z.ambient)) fail(`${label}: ${z.id} map region ambient flag mismatch`);
  }
}

function check(world: WorldInfo, label: string, deterministic: boolean): PlanetLayout {
  // Best of two timed runs: filters scheduler spikes from other processes on a shared machine.
  let L!: PlanetLayout;
  let ms = Infinity, cpuMs = Infinity;
  for (let k = 0; k < 2; k++) {
    const t0 = performance.now();
    const c0 = process.cpuUsage();
    L = generatePlanet(world);
    const cu = process.cpuUsage(c0);
    ms = Math.min(ms, performance.now() - t0);
    cpuMs = Math.min(cpuMs, (cu.user + cu.system) / 1000);
  }
  stats.push({ ms, cpu: cpuMs, attempts: L.attempts });
  const v = validatePlanet(L);
  if (!v.ok || !L.valid) fail(`${label}: ${v.errors.slice(0, 4).join(' | ')}`);
  // Structural invariants.
  if (L.gates.length !== world.gates.length) fail(`${label}: ${L.gates.length} gates for ${world.gates.length}`);
  L.gates.forEach((g, i) => { if (g.type !== world.gates[i]) fail(`${label}: gate ${i} type ${g.type} != ${world.gates[i]}`); });
  const N = 48 + (world.difficulty - 1) * 6;
  if (L.cols !== N || L.rows !== N) fail(`${label}: size ${L.cols} for difficulty ${world.difficulty}`);
  if (L.map.music !== L.music) fail(`${label}: music mismatch`);
  if (world.hasFragment && !L.pois.some((p) => p.kind === 'fragment')) fail(`${label}: missing fragment`);
  if (world.roleClue && !L.pois.some((p) => p.kind === 'clue' && p.role === world.roleClue)) fail(`${label}: missing role clue`);
  if (!L.pois.some((p) => p.kind === 'nest')) fail(`${label}: no nest`);
  if (!L.pois.some((p) => p.kind === 'cache')) fail(`${label}: no cache`);
  if (!L.pois.some((p) => p.kind === 'wreck')) fail(`${label}: no wreck`);
  if (world.hazard !== 'none' && !L.zones.some((z) => z.kind === 'hazard' && z.hazard === world.hazard)) fail(`${label}: no ${world.hazard} hazard zone`);
  for (const g of L.gates) {
    if ((g.type === 'dark' || g.type === 'storm') && !L.zones.some((z) => z.kind === g.type && z.region === g.leadsTo)) fail(`${label}: ${g.id} ${g.type} without a zone behind it`);
    if (g.type === 'door' && !(g.props.some((p) => p.kind === 'keycard') && g.props.some((p) => p.kind === 'tracks'))) fail(`${label}: ${g.id} door without keycard trail`);
  }
  for (const p of L.map.props ?? []) if ((p.type === 'billboard' || p.type === 'extrude') && ['prop_door_sealed', 'prop_rubble', 'prop_lift', 'prop_pylon'].includes(p.sprite ?? '')) fail(`${label}: dynamic gate prop ${p.sprite} baked into map.props`);
  if (!L.map.props?.some((p) => p.type === 'billboard' && p.sprite === 'prop_beacon')) fail(`${label}: no beacon`);
  if (!L.map.props?.some((p) => p.type === 'billboard' && p.sprite === 'prop_relay_tower')) fail(`${label}: no relay tower`);
  const populated = world.population.humans + world.population.robots > 0 && world.colonyType !== 'abandoned';
  if (populated && !L.map.props?.some((p) => p.type === 'building')) fail(`${label}: populated but no colony buildings`);
  if (world.population.humans > 0 && L.colonists.length === 0) fail(`${label}: humans but no colonists`);
  for (const c of L.colonists) if (!c.lineKey.startsWith(world.storyline.id + '.')) fail(`${label}: bad line key ${c.lineKey}`);
  if (L.enemies.length === 0) fail(`${label}: no enemies`);
  for (const e of L.enemies) if (!(ENEMY_IDS as readonly string[]).includes(e.id)) fail(`${label}: enemy ${e.id}`);
  if (world.conflict === 'raiders' && !L.enemies.some((e) => e.id === 'raider')) fail(`${label}: raiders conflict without raiders`);
  for (const p of L.map.props ?? []) {
    if (p.type !== 'billboard' && p.type !== 'extrude') continue;
    const s = p.sprite ?? '';
    if (s.startsWith('prop_') && !s.startsWith('prop_' + L.biome + '_') && !(MISSION_PROPS as readonly string[]).includes(s) && !KNOWN_PROPS.has(s)) fail(`${label}: unexpected prop id ${s}`);
  }
  if ((L.map.lights?.length ?? 0) > 8) fail(`${label}: too many lights`);
  integrationChecks(L, label, false);
  if (deterministic) {
    const again = generatePlanet(world);
    if (JSON.stringify(again) !== JSON.stringify(L)) fail(`${label}: not deterministic`);
  }
  return L;
}

const KNOWN_PROPS = new Set([
  'prop_relay_tower', 'prop_crystal', 'prop_pylon', 'prop_vent', 'prop_tree_round', 'prop_tree_palm', 'prop_rock_big', 'prop_rock_small',
  'prop_rock_big_moon', 'prop_rock_small_moon', 'prop_bush', 'prop_bush_berries', 'prop_flowers', 'prop_antenna', 'prop_dish',
  'prop_crate', 'prop_cargo_stack',
]);

// ───────────────────────── synthetic sweep ─────────────────────────
console.log('planetgen tests');
// Warm-up (JIT) so the timing reflects steady state.
for (let k = 0; k < 6; k++) generatePlanet(makeWorld(BIOMES[k % BIOMES.length]!, ['chasm', 'door'], 3, 99 + k));
stats.length = 0;

let count = 0;
for (const biome of BIOMES) {
  for (const gt of GATE_TYPES) {
    for (let d = 1 as 1 | 2 | 3 | 4 | 5; d <= 5; d = (d + 1) as 1 | 2 | 3 | 4 | 5) {
      for (const s of SEEDS) {
        const w = makeWorld(biome, gateList(gt, d, s), d, s);
        check(w, `${biome}/${gt}/d${d}/s${s} gates=[${w.gates.join(',')}]`, count % 9 === 0);
        count++;
      }
    }
  }
}
console.log(`  sweep: ${count} planets`);

// ───────────────────────── edge cases ─────────────────────────
const edge: [string, WorldInfo][] = [];
for (const biome of BIOMES) {
  edge.push([`${biome} no gates`, makeWorld(biome, [], 1, 5)]);
  edge.push([`${biome} repeated doors`, makeWorld(biome, ['door', 'door', 'door'], 3, 6)]);
  edge.push([`${biome} long chain`, makeWorld(biome, ['chasm', 'rubble', 'water', 'door', 'storm'], 5, 7)]);
  edge.push([`${biome} six gates`, makeWorld(biome, ['dark', 'power', 'hazard', 'chasm', 'storm', 'rubble'], 4, 8)]);
  edge.push([`${biome} d1 long`, makeWorld(biome, ['water', 'hazard', 'power', 'dark'], 1, 9)]);
}
for (const h of HAZARDS) for (const c of CONFLICTS) edge.push([`hazard ${h} / ${c}`, makeWorld(BIOMES[(h.length + c.length) % 10]!, ['rubble', 'door'], 3, 10, { hazard: h, conflict: c })]);
for (const col of COLONIES) for (const humans of [0, 30, 2500]) {
  edge.push([`colony ${col} humans ${humans}`, makeWorld('terran', ['chasm'], 2, 11, { colonyType: col, population: { humans, robots: humans ? 10 : 30 } })]);
}
for (const r of [...ROLES, null]) for (const frag of [true, false]) edge.push([`clue ${r} fragment ${frag}`, makeWorld('crystal', ['dark', 'door'], 4, 12, { roleClue: r, hasFragment: frag })]);
for (const [label, w] of edge) check(w, label, true);
console.log(`  edge cases: ${edge.length} planets`);

// Unknown biome falls back without throwing.
{
  const w = makeWorld('terran', ['chasm'], 2, 13);
  const bad = { ...w, biome: 'nonsense' as Biome };
  const warn = console.warn;
  console.warn = () => {};
  const L = generatePlanet(bad);
  console.warn = warn;
  if (!validatePlanet(L).ok) fail('unknown biome fallback is invalid');
}

// Seed variation: different opts.seed gives a different map.
{
  const w = makeWorld('jungle', ['chasm', 'door'], 3, 14);
  const a = generatePlanet(w), b = generatePlanet(w, { seed: 1 });
  if (a.map.tiles.join('') === b.map.tiles.join('')) fail('opts.seed does not vary the layout');
}

// Authored layout registry.
{
  const w = makeWorld('ice', ['water'], 2, 15, { index: 1 });
  const base = generatePlanet(w);
  let called = 0;
  registerAuthoredLayout(1, (world) => { called++; return { ...generatePlanet(world, { authored: false }), name: 'Authored!' }; });
  const L = generatePlanet(w);
  if (called !== 1 || !L.authored || L.name !== 'Authored!') fail('authored layout not used');
  registerAuthoredLayout(1, null);
  const L2 = generatePlanet(w);
  if (L2.authored || JSON.stringify(L2.map) !== JSON.stringify(base.map)) fail('authored layout not removed');
}

// ───────────────────────── timing ─────────────────────────
// Wall time is noisy while other agents share the machine: each planet is timed twice (best run kept); the gate uses
// this process's CPU time (process.cpuUsage) and reports wall time alongside.
const sorted = (k: 'ms' | 'cpu'): number[] => stats.map((s) => s[k]).sort((a, b) => a - b);
const pct = (arr: number[], p: number): number => arr[Math.min(arr.length - 1, Math.floor(arr.length * p))]!;
const wall = sorted('ms'), cpu = sorted('cpu');
console.log(`  beacon: ${beaconCount - beaconOffSide}/${beaconCount} south/east of the pad`);
if (beaconOffSide / Math.max(1, beaconCount) > 0.005) fail(`beacon off the camera side on ${beaconOffSide} synthetic planets (> 0.5%)`);
const retried = stats.filter((s) => s.attempts > 1).length;
const plain = stats.filter((s) => s.attempts > 6).length;
console.log(`  wall time over ${wall.length}: median ${pct(wall, 0.5).toFixed(1)} ms, p95 ${pct(wall, 0.95).toFixed(1)} ms, max ${wall[wall.length - 1]!.toFixed(1)} ms`);
console.log(`  cpu time: median ${pct(cpu, 0.5).toFixed(1)} ms, p95 ${pct(cpu, 0.95).toFixed(1)} ms, max ${cpu[cpu.length - 1]!.toFixed(1)} ms`);
console.log(`  retries: ${retried} layouts needed >1 attempt (${((retried / stats.length) * 100).toFixed(1)}%), ${plain} used the plain recipe`);
if (pct(cpu, 0.95) > 60) fail(`p95 generation time ${pct(cpu, 0.95).toFixed(1)} ms > 60 ms`);
if (plain / stats.length > 0.01) fail(`plain-recipe fallback rate ${((plain / stats.length) * 100).toFixed(1)}% > 1%`);

// ───────────────────────── galaxy (optional) ─────────────────────────
if (GALAXY) {
  const dir = resolve(import.meta.dirname, '../../src/systems/galaxy');
  const file = ['index.ts', 'galaxy.ts', 'generate.ts'].map((f) => resolve(dir, f)).find((f) => existsSync(f));
  if (!file) {
    console.log('  --galaxy: src/systems/galaxy has no index/galaxy/generate module yet; skipped');
  } else {
    const mod = (await import(pathToFileURL(file).href)) as Record<string, unknown>;
    const gen = mod['generateGalaxy'];
    if (typeof gen !== 'function') {
      console.log(`  --galaxy: ${file} does not export generateGalaxy; skipped`);
    } else {
      const res = (gen as (...a: unknown[]) => unknown)();
      const worlds = (Array.isArray(res) ? res : (res as { worlds?: unknown }).worlds) as WorldInfo[] | undefined;
      if (!Array.isArray(worlds)) fail('--galaxy: generateGalaxy() returned no world list');
      else {
        const t0 = performance.now();
        let bad = 0;
        for (const w of worlds) {
          const L = generatePlanet(w);
          const v = validatePlanet(L);
          if (!v.ok || !L.valid) { bad++; fail(`galaxy world ${w.index} ${w.name} (${w.biome}, [${w.gates.join(',')}]): ${v.errors.slice(0, 3).join(' | ')}`); }
          integrationChecks(L, `galaxy world ${w.index}`, true);
        }
        console.log(`  --galaxy: ${worlds.length} worlds, ${bad} invalid, ${((performance.now() - t0) / worlds.length).toFixed(1)} ms avg`);
      }
    }
  }
}

if (failures) {
  console.log(`planetgen: ${failures} failure(s)`);
  process.exit(1);
}
console.log('planetgen: all passed');
