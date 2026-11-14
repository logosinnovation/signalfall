// Galaxy tests.   npx tsx tests/galaxy/galaxy.test.ts      (exit code 1 on any failure)
import { ABILITIES, GATE_SOLUTIONS, GATE_TYPES, BIOMES } from '../../src/contracts/gameplay';
import type { Biome, GateType, WorldInfo } from '../../src/contracts/gameplay';
import { GALAXY_SEED, PARTNER_ROLE, ROLES, newGameState } from '../../src/contracts/state';
import type { GameState } from '../../src/contracts/state';
import {
  LIGHTHOUSES, OUTER_POPULATION, WORLD, MAP, generateGalaxy, getGalaxy, getStoryline, isUncharted, jumpFuelCost,
  neighbors, reachableNow, relayJumpTargets, sectorOf, shortestPath, criticalPath, pathfinderClues, roleTargets,
  STORY_TEMPLATES, compatibleTemplates, jumpOptions,
} from '../../src/systems/galaxy';

let failures = 0;
let checks = 0;
let group = '';
function section(name: string): void {
  group = name;
}
function ok(cond: boolean, msg: string): void {
  checks++;
  if (!cond) {
    failures++;
    console.error(`FAIL [${group}] ${msg}`);
  }
}
function eq<T>(a: T, b: T, msg: string): void {
  ok(a === b, `${msg} (got ${String(a)}, expected ${String(b)})`);
}

// ───────────────────────────── helpers ─────────────────────────────
function bfs(g: readonly WorldInfo[], from: number, allow: (i: number) => boolean = () => true): Set<number> {
  const seen = new Set<number>([from]);
  const q = [from];
  for (let h = 0; h < q.length; h++) {
    for (const v of g[q[h]!]!.lanes) {
      if (seen.has(v) || !allow(v)) continue;
      seen.add(v);
      q.push(v);
    }
  }
  return seen;
}

function signature(w: WorldInfo): string {
  return [
    w.biome, w.conflict, w.colonyType, w.storyline.id, w.gates.join('.'), w.population.humans, w.population.robots,
    w.gravity, w.temperatureC, w.atmosphere, w.hazard, w.difficulty, w.hasFragment ? 1 : 0, w.roleClue ?? '-',
  ].join('|');
}

/** Checks every seed must pass (structure, population, graph, names, gates, signatures). */
function structural(g: readonly WorldInfo[], label: string): void {
  section(`structure ${label}`);
  eq(g.length, 500, 'world count');
  g.forEach((w, i) => eq(w.index, i, `index of position ${i}`));

  // names
  const names = new Set<string>();
  const firsts = new Set<string>();
  const designations = new Set<string>();
  for (const w of g) {
    ok(/^[A-Za-z' ]+$/.test(w.name), `name ASCII letters only: ${w.name}`);
    ok(w.name.length >= 4 && w.name.length <= 24, `name length: ${w.name}`);
    ok(!names.has(w.name.toLowerCase()), `duplicate name ${w.name}`);
    names.add(w.name.toLowerCase());
    const f = w.name.split(' ')[0]!.toLowerCase().replace(/'s$/, '');
    if (!['old', 'new', 'port', 'high', 'fort', 'low', 'little'].includes(f)) {
      ok(!firsts.has(f), `duplicate first word ${f}`);
      firsts.add(f);
    }
    ok(/^[A-Z]{1,4}-\d{2,3}$/.test(w.designation), `designation shape ${w.designation}`);
    ok(!designations.has(w.designation), `duplicate designation ${w.designation}`);
    designations.add(w.designation);
  }

  // signatures
  const sigs = new Set<string>();
  const coarse = new Set<string>();
  for (const w of g) {
    const s = signature(w);
    ok(!sigs.has(s), `duplicate signature at ${w.index}`);
    sigs.add(s);
    const c = `${w.biome}|${w.conflict}|${w.colonyType}|${w.storyline.id}|${w.gates.join('.')}`;
    ok(!coarse.has(c), `duplicate coarse signature at ${w.index}: ${c}`);
    coarse.add(c);
  }

  // population
  let sum = 0;
  for (const w of g) {
    ok(w.population.humans >= 0 && w.population.robots >= 0, `negative population at ${w.index}`);
    ok(Number.isInteger(w.population.humans) && Number.isInteger(w.population.robots), `fractional population at ${w.index}`);
    if (w.index !== WORLD.NOVA) sum += w.population.humans + w.population.robots;
    if (w.colonyType === 'robot_terraforming_site' || w.colonyType === 'abandoned') eq(w.population.humans, 0, `robot-only ${w.index} has humans`);
    else if (w.index !== WORLD.NOVA) ok(w.population.humans >= 3, `colony ${w.index} lacks colonists`);
    ok(w.population.humans + w.population.robots <= 5000, `world ${w.index} is too big`);
  }
  eq(sum, OUTER_POPULATION, 'outer population sum');

  // graph
  for (const w of g) {
    ok(w.lanes.length >= 2 && w.lanes.length <= 6, `lane count ${w.lanes.length} at ${w.index}`);
    ok(!w.lanes.includes(w.index), `self lane at ${w.index}`);
    ok(new Set(w.lanes).size === w.lanes.length, `duplicate lanes at ${w.index}`);
    for (const n of w.lanes) ok(g[n]!.lanes.includes(w.index), `lane ${w.index}-${n} not symmetric`);
  }
  eq(bfs(g, 0).size, 500, 'graph connected');
  const noQuiet = bfs(g, 0, (i) => g[i]!.sector !== 4);
  eq(noQuiet.size, g.filter((w) => w.sector !== 4).length, 'sectors 0-3 connected without entering The Quiet');
  ok(!noQuiet.has(WORLD.CANTOR), "Cantor's Deep unreachable without The Quiet");
  const quietNodes = g.filter((w) => w.sector === 4);
  const quietStart = quietNodes[0]!.index;
  eq(bfs(g, quietStart, (i) => g[i]!.sector === 4).size, quietNodes.length, 'The Quiet connected inside itself');
  for (const n of g[WORLD.CANTOR]!.lanes) eq(g[n]!.sector, 4, `Cantor neighbour ${n} is in The Quiet`);
  let crossing = 0;
  for (const w of g) for (const n of w.lanes) if (n > w.index && (w.sector === 4) !== (g[n]!.sector === 4)) crossing++;
  ok(crossing >= 6, `uncharted boundary lanes (${crossing})`);

  // specials
  const nova = g[0]!, hal = g[1]!, cantor = g[499]!;
  eq(nova.special, 'nova', 'nova special');
  eq(nova.biome, 'barren', 'nova biome');
  eq(nova.sector, 0, 'nova sector');
  eq(nova.x, 0, 'nova x');
  eq(nova.y, 0, 'nova y');
  eq(hal.special, 'halcyon', 'halcyon special');
  eq(hal.biome, 'terran', 'halcyon biome');
  eq(hal.sector, 0, 'halcyon sector');
  ok(hal.population.humans >= 1900 && hal.population.humans <= 2200, 'halcyon has about 2,000 colonists');
  ok(nova.lanes.includes(1), 'Nova - Halcyon lane');
  let nearest = Infinity;
  for (const w of g) if (w.index > 0) nearest = Math.min(nearest, w.x * w.x + w.y * w.y);
  eq(hal.x * hal.x + hal.y * hal.y, nearest, 'Halcyon is the nearest world to Nova');
  eq(hal.hazard, 'none', 'Halcyon has no hazard');
  ok(hal.gates.length === 1, 'Halcyon has one easy gate');
  eq(cantor.special, 'cantor', 'cantor special');
  eq(cantor.biome, 'gas', 'cantor biome');
  eq(cantor.sector, 4, 'cantor sector');
  ok(cantor.x > 1000, "Cantor's Deep sits at the far end");
  const lhBiome: Biome[] = ['ocean', 'ice', 'magma', 'jungle', 'desert'];
  const lhSector = [1, 1, 2, 2, 3];
  LIGHTHOUSES.forEach((idx, k) => {
    const w = g[idx]!;
    eq(w.special, 'lighthouse', `lighthouse ${idx} special`);
    eq(w.lighthouse, true, `lighthouse ${idx} flag`);
    eq(w.biome, lhBiome[k]!, `lighthouse ${idx} biome`);
    eq(w.sector, lhSector[k]!, `lighthouse ${idx} sector`);
    ok(noQuiet.has(idx), `lighthouse ${idx} reachable without The Quiet`);
  });
  eq(g.filter((w) => w.lighthouse).length, 5, 'exactly five lighthouses');
  eq(g.filter((w) => w.special !== null).length, 8, 'exactly eight special worlds');
  const sectorCounts = [0, 0, 0, 0, 0];
  for (const w of g) sectorCounts[w.sector]!++;
  ok(sectorCounts.every((c) => c >= 30), `every sector populated (${sectorCounts.join(',')})`);
  for (const w of g) {
    ok(Number.isInteger(w.x) && Number.isInteger(w.y), `integer coordinates at ${w.index}`);
    ok(Math.abs(w.x) <= MAP.rx && Math.abs(w.y) <= MAP.ry, `inside the map at ${w.index}`);
  }

  // fields
  for (const w of g) {
    ok(w.gravity >= 0.2 && w.gravity <= 2.0, `gravity range at ${w.index}`);
    ok(w.difficulty >= 1 && w.difficulty <= 5, `difficulty range at ${w.index}`);
    ok(Math.abs(w.difficulty - (w.sector + 1)) <= 1, `difficulty tracks sector at ${w.index}`);
    if (w.biome === 'magma') eq(w.hazard, 'heat', `magma hazard ${w.index}`);
    if (w.biome === 'ice') eq(w.hazard, 'cold', `ice hazard ${w.index}`);
    if (w.biome === 'toxic') eq(w.hazard, 'toxic', `toxic hazard ${w.index}`);
    if (w.biome === 'terran' || w.biome === 'ocean') eq(w.hazard, 'none', `${w.biome} hazard ${w.index}`);
    ok(BIOMES.includes(w.biome), `biome valid ${w.index}`);
    ok(w.lighthouse === (w.special === 'lighthouse'), `lighthouse flag ${w.index}`);
  }

  // gates + invariant (every role together with its partner passes every gate, at robot level 1)
  for (const w of g) {
    ok(w.gates.length >= 1 && w.gates.length <= 3, `gate count at ${w.index}`);
    ok(new Set(w.gates).size === w.gates.length, `gates distinct at ${w.index}`);
    for (const gate of w.gates) {
      ok(GATE_TYPES.includes(gate), `gate type valid ${gate}`);
      for (const role of ROLES) {
        const partner = PARTNER_ROLE[role];
        // At least one of the pair must have a level-1 ability that solves the gate.
        const level1 = [role, partner].filter((r) => {
          const ab = ABILITIES.find((x) => x.id === GATE_SOLUTIONS[gate][r]);
          return !!ab && ab.unlockLevel === 1 && ab.solves.includes(gate);
        });
        ok(level1.length > 0, `world ${w.index} gate ${gate}: ${role}+${partner} have no level-1 solution`);
      }
    }
  }

  // storylines
  const titles = new Set<string>();
  const hooks = new Set<string>();
  const bundles = new Set<string>();
  for (const w of g) {
    const st = getStoryline(w);
    eq(st.id, w.storyline.id, `storyline id ${w.index}`);
    eq(st.title, w.storyline.title, `storyline title ${w.index}`);
    eq(st.hook, w.storyline.hook, `storyline hook ${w.index}`);
    const all = [st.title, st.hook, st.lines.worried, st.lines.hint, st.lines.thanks];
    for (const t of all) {
      ok(!/[{}]|\[missing/.test(t), `unfilled text at ${w.index}: ${t}`);
      ok(/^[\x20-\x7e]+$/.test(t), `ASCII text at ${w.index}: ${t}`);
    }
    for (const t of [st.lines.worried, st.lines.hint, st.lines.thanks]) ok(t.length <= 140, `line too long at ${w.index} (${t.length})`);
    ok(!titles.has(st.title), `duplicate storyline title ${st.title}`);
    ok(!hooks.has(st.hook), `duplicate storyline hook ${st.hook}`);
    titles.add(st.title);
    hooks.add(st.hook);
    const bundle = all.join('~');
    ok(!bundles.has(bundle), `duplicate storyline text at ${w.index}`);
    bundles.add(bundle);
    if (!w.special) {
      const compat = compatibleTemplates(w.biome, w.conflict, w.colonyType, w.population.humans, w.gates);
      ok(compat.some((t) => t.id === w.storyline.id), `storyline ${w.storyline.id} incompatible with world ${w.index}`);
    }
  }
}

// ───────────────────────────── main galaxy ─────────────────────────────
const g = getGalaxy();
structural(g, 'main seed');

section('determinism');
const again = generateGalaxy(GALAXY_SEED);
eq(JSON.stringify(again), JSON.stringify(g), 'two generations are identical');
ok(JSON.stringify(generateGalaxy(GALAXY_SEED + 1)) !== JSON.stringify(g), 'a different seed gives a different galaxy');

section('critical path');
const cp = criticalPath();
ok(cp.jumps >= 15 && cp.jumps <= 30, `critical path length ${cp.jumps} in 15..30`);
eq(cp.path[0], WORLD.NOVA, 'path starts at Nova');
eq(cp.path[1], WORLD.HALCYON, 'path goes through Halcyon first');
eq(cp.path[cp.path.length - 1], WORLD.CANTOR, "path ends at Cantor's Deep");
eq(cp.lighthouses.length, 3, 'three lighthouses on the path');
for (let i = 1; i < cp.path.length; i++) ok(g[cp.path[i - 1]!]!.lanes.includes(cp.path[i]!), `path step ${i} is a lane`);
const charted = shortestPath(WORLD.NOVA, WORLD.CANTOR, { chartedOnly: true });
eq(charted, null, 'Cantor cannot be reached on charted lanes only');
ok((shortestPath(WORLD.NOVA, WORLD.CANTOR)?.length ?? 0) > 1, 'Cantor reachable once the Quiet opens');
const toHal = shortestPath(0, 1);
eq(toHal?.join(), '0,1', 'Nova to Halcyon is one jump');

section('fragments');
const fragWorlds = g.filter((w) => w.hasFragment);
ok(fragWorlds.length >= 50 && fragWorlds.length <= 70, `about 12% have fragments (${fragWorlds.length})`);
ok(fragWorlds.filter((w) => w.sector <= 2).length >= 8, 'at least 8 fragments in sectors 0-2');
ok(fragWorlds.filter((w) => w.sector <= 2 && w.index !== WORLD.NOVA).every((w) => bfs(g, 0, (i) => g[i]!.sector !== 4).has(w.index)), 'sector 0-2 fragments reachable without The Quiet');
ok(!g[WORLD.NOVA]!.hasFragment && !g[WORLD.CANTOR]!.hasFragment, 'no fragment on Nova or Cantor');

section('role clues');
const scoutClues = pathfinderClues();
eq(scoutClues.length, 4, 'four Pathfinder-1 clue worlds');
ok(scoutClues.every((i) => g[i]!.sector <= 3), 'scout clues are outside The Quiet');
ok(scoutClues.every((i, k) => k === 0 || g[scoutClues[k - 1]!]!.sector <= g[i]!.sector), 'scout trail leads outward');
for (const r of ROLES) ok(roleTargets(r).length >= (r === 'scout' ? 4 : 6), `${r} has target worlds (${roleTargets(r).length})`);
ok(g.every((w) => w.roleClue === null || w.sector <= 3), 'no role clues in The Quiet');

section('biome mix');
const mix = (s: number, set: readonly Biome[]): number => {
  const ws = g.filter((w) => w.sector === s);
  return ws.filter((w) => set.includes(w.biome)).length / ws.length;
};
ok(mix(0, ['terran', 'ocean', 'barren']) >= 0.55, `Near Reach mostly terran/ocean/barren (${mix(0, ['terran', 'ocean', 'barren']).toFixed(2)})`);
ok(mix(4, ['gas', 'crystal', 'toxic']) >= 0.6, `The Quiet heavy gas/crystal/toxic (${mix(4, ['gas', 'crystal', 'toxic']).toFixed(2)})`);
for (const b of BIOMES) ok(g.some((w) => w.biome === b), `biome ${b} appears`);
const robotOnly = g.filter((w) => w.population.humans === 0 && w.index !== WORLD.CANTOR).length;
ok(robotOnly >= 60, `many robot-only sites (${robotOnly})`);
const suited: Record<Biome, GateType[]> = {
  ocean: ['water', 'storm', 'rubble', 'door', 'power'], ice: ['water', 'chasm', 'rubble', 'storm', 'door', 'power', 'dark'],
  magma: ['hazard', 'chasm', 'rubble', 'power', 'door'], gas: ['chasm', 'storm', 'power', 'door'],
  toxic: ['hazard', 'dark', 'water', 'rubble', 'door', 'power'], crystal: ['dark', 'rubble', 'chasm', 'door', 'power'],
  jungle: ['rubble', 'water', 'dark', 'door', 'chasm', 'storm'], desert: ['storm', 'rubble', 'chasm', 'door', 'power'],
  barren: ['chasm', 'door', 'power', 'rubble', 'dark'], terran: [...GATE_TYPES],
};
const unsuited = g.filter((w) => w.gates.some((t) => !suited[w.biome].includes(t))).length;
ok(unsuited <= 5, `gates suit the biome (${unsuited} exceptions)`);

section('travel helpers');
eq(jumpFuelCost, 1, 'jump costs one fuel');
eq(sectorOf(499), 4, 'sectorOf Cantor');
eq(sectorOf(0), 0, 'sectorOf Nova');
eq(neighbors(0).join(), g[0]!.lanes.join(), 'neighbors(0)');
const st: GameState = newGameState();
eq(reachableNow(st).join(), '1', 'Phase 1: only the assigned world is reachable');
st.galaxy.current = 1;
eq(reachableNow(st).length, 0, 'Phase 1 at the assigned world: nowhere to go');
st.galaxy.navLocked = false;
st.galaxy.assigned = null;
st.galaxy.current = 0;
eq(reachableNow(st).join(), neighbors(0).join(), 'free navigation: all lanes from Nova');
// Stand on a world on the edge of The Quiet.
const edge = g.find((w) => w.sector === 3 && w.lanes.some((n) => g[n]!.sector === 4))!;
st.galaxy.current = edge.index;
const closed = reachableNow(st);
ok(closed.every((n) => g[n]!.sector !== 4) && closed.length < edge.lanes.length, 'uncharted lanes hidden before 3 lighthouses');
st.story.lighthousesRestored = [2, 3];
eq(reachableNow(st).length, closed.length, 'two lighthouses are not enough');
st.story.lighthousesRestored = [2, 3, 4];
eq(reachableNow(st).length, edge.lanes.length, 'three lighthouses open the uncharted lanes');
eq(relayJumpTargets(st).length, 0, 'no relay jumps from an unrestored world');
st.galaxy.restored = [1, 2, edge.index];
st.galaxy.current = 2;
eq(relayJumpTargets(st).join(), [0, 1, edge.index].sort((a, b) => a - b).join(), 'restored worlds (and Nova) connect');
st.galaxy.navLocked = true;
eq(relayJumpTargets(st).length, 0, 'no relay jumps in Phase 1');
st.galaxy.navLocked = false;
ok(jumpOptions(st).some((o) => o.kind === 'relay'), 'jumpOptions lists relay jumps');
eq(isUncharted(1, 0), false, 'Nova-Halcyon is charted');
const q = g[WORLD.CANTOR]!.lanes[0]!;
eq(isUncharted(WORLD.CANTOR, q), false, 'lanes inside The Quiet are charted once inside');
eq(reachableNow({ ...st, galaxy: { ...st.galaxy, current: 9999 } }).length, 0, 'unknown world: no jumps, no throw');

section('storyline library');
ok(STORY_TEMPLATES.length >= 40, `at least 40 templates (${STORY_TEMPLATES.length})`);
const tplIds = new Set(STORY_TEMPLATES.map((t) => t.id));
eq(tplIds.size, STORY_TEMPLATES.length, 'template ids unique');
for (const t of STORY_TEMPLATES) {
  for (const f of [t.title, t.hook, t.worried, t.hint, t.thanks]) ok(/^[\x20-\x7e]+$/.test(f), `ASCII in template ${t.id}`);
  ok(t.title.includes('{world}'), `template ${t.id} title names the world`);
  ok(!/\bhe\b|\bshe\b|\bhis\b|\bhers\b/i.test([t.hook, t.worried, t.hint, t.thanks].join(' ')), `template ${t.id} is not gendered`);
}
const conflicts = new Set(STORY_TEMPLATES.flatMap((t) => t.conflicts));
eq(conflicts.size, 10, 'all ten conflicts have templates');
const used = new Set(g.map((w) => w.storyline.id));
ok(used.size >= 40, `at least 40 distinct storylines in use (${used.size})`);
const unknown = getStoryline({ ...g[7]!, storyline: { id: 'nope', title: '', hook: '' } });
ok(unknown.title.includes('missing'), 'unknown storyline id degrades to a placeholder');

// ───────────────────────────── other seeds: structure must hold everywhere ─────────────────────────────
for (const seed of [1, 987654321]) {
  const alt = generateGalaxy(seed);
  structural(alt, `seed ${seed}`);
}

console.log(`${checks} checks, ${failures} failures`);
if (failures > 0) process.exit(1);
