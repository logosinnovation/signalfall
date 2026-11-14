// generatePlanet: WorldInfo → PlanetLayout (pure, deterministic, Node-safe). See README.md.

import type { GateSite, GateType, WorldInfo } from '../../contracts/gameplay';
import type { EnvDef, MapDef, RegionDef, TileSpec } from '../../engine/index';
import { getAuthoredLayout } from './authored';
import { BIOME_STYLE, PARTICLE_PRESET, conflictAudio, liquidTex, tex } from './biomes';
import { D, T, isWalkT } from './grid';
import {
  buildPaths, createOut, paintGround, placeDecor, placeEnemies, placeGateProps, placeLanding, placePois, placeRelay,
  placeZones, reserveSpurs, type Out,
} from './populate';
import { hashInts } from './rng';
import {
  type Ctx, addObstacles, buildField, carveNecks, cliffHeights, createCtx, fillPockets, planRegions, tileCenter,
} from './terrain';
import type { GenerateOptions, PlanetLayout, PlanetRegion } from './types';
import { validatePlanet } from './validate';

/** Tile patch applied to a gate's cells when it is solved. */
export const GATE_PATCH: Readonly<Record<GateType, GateSite['patch']>> = {
  chasm: { kind: 'floor', walk: true, top: 0, mat: 'metal' },
  water: { kind: 'floor', walk: true, top: 0, mat: 'metal' },
  hazard: { kind: 'floor', walk: true, top: 0, mat: 'hard' },
  rubble: { kind: 'floor', walk: true, top: 0, mat: 'hard' },
  door: { kind: 'floor', walk: true, top: 0, mat: 'metal' },
  power: { kind: 'floor', walk: true, top: 0, mat: 'metal' },
  dark: { kind: 'floor', walk: true },
  storm: { kind: 'floor', walk: true },
};

/** Legend characters for gate cells. */
const GATE_CHAR: Readonly<Record<GateType, string>> = {
  chasm: 'C', water: 'W', hazard: 'H', rubble: 'R', door: 'D', power: 'E', dark: 'K', storm: 'S',
};

/** Diagnostics: the stage at which the most recent rejected attempt stopped (tools and tests read it). */
export const planetgenDebug = { lastFailure: '' };

function attemptOnce(world: WorldInfo, seed: number, plain: boolean): PlanetLayout | null {
  const fail = (stage: string): null => { planetgenDebug.lastFailure = stage; return null; };
  const ctx = createCtx(world, seed, plain);
  if (!planRegions(ctx)) return fail('planRegions');
  buildField(ctx);
  if (!carveNecks(ctx)) return fail('carveNecks');
  addObstacles(ctx);
  if (!fillPockets(ctx)) return fail('fillPockets');
  const out = createOut(ctx);
  if (!placeLanding(ctx, out)) return fail('placeLanding');
  if (!placeRelay(ctx, out)) return fail('placeRelay');
  placePois(ctx, out);
  const populated = world.population.humans + world.population.robots > 0 && world.colonyType !== 'abandoned';
  if (populated && !out.props.some((p) => p.type === 'building')) return fail('colony');
  if (world.hasFragment && !out.pois.some((p) => p.kind === 'fragment')) return fail('fragment');
  if (!buildPaths(ctx, out)) return fail('buildPaths');
  // Spur routes to every point of interest, NPC and gate approach.
  const N = ctx.N;
  const targets: number[] = [];
  const draw = new Set<number>();
  for (const p of out.pois) {
    const t = Math.floor(p.z) * N + Math.floor(p.x);
    targets.push(t);
    if (p.kind === 'colony') draw.add(t);
  }
  for (const c of out.colonists) targets.push(Math.floor(c.z) * N + Math.floor(c.x));
  reserveSpurs(ctx, out, targets, draw);
  placeGateProps(ctx, out);
  paintGround(ctx);
  placeZones(ctx, out);
  cliffHeights(ctx);
  placeDecor(ctx, out);
  placeEnemies(ctx, out);
  if (world.hazard !== 'none' && !out.zones.some((z) => z.kind === 'hazard')) return fail('hazard zone');
  if (!out.pois.some((p) => p.kind === 'wreck')) return fail('wreck');
  if (!out.pois.some((p) => p.kind === 'nest') || !out.pois.some((p) => p.kind === 'cache')) return fail('nest/cache');
  return assemble(ctx, out);
}

function assemble(ctx: Ctx, out: Out): PlanetLayout {
  const { world, grid, biome, style } = ctx;
  const N = ctx.N;
  const gapBiome = style.barrier === 'gap';
  const liquidChar = (t: number): string => (t === T.WATER ? '~' : t === T.LAVA ? 'l' : 'a');
  const used = new Set<string>();
  const rows: string[] = [];
  for (let r = 0; r < N; r++) {
    let line = '';
    for (let c = 0; c < N; c++) {
      const i = r * N + c;
      const t = grid.t[i]!;
      let ch: string;
      switch (t) {
        case T.FLOOR: {
          const dk = grid.deco[i];
          ch = dk === D.ALT ? ',' : dk === D.PATH ? ':' : dk === D.DECO ? '*' : dk === D.PAD ? 'p' : dk === D.PADLAMP ? 'o'
            : dk === D.RELAY ? 'r' : dk === D.COLONY ? 'c' : dk === D.WALKWAY ? 'b' : '.';
          break;
        }
        case T.CLIFF: ch = grid.h[i]! >= 2 ? '^' : '#'; break;
        case T.WATER: case T.LAVA: case T.ACID: ch = liquidChar(t); break;
        case T.GAP: ch = ' '; break;
        case T.HAZB: ch = 'x'; break;
        case T.HAZF: ch = '!'; break;
        case T.GATE: {
          const type = world.gates[grid.gate[i]!]!;
          ch = type === 'power' && gapBiome ? 'G' : GATE_CHAR[type];
          break;
        }
        default: ch = '.';
      }
      used.add(ch);
      line += ch;
    }
    rows.push(line);
  }
  const gm = style.groundMat;
  const all: Record<string, TileSpec> = {
    '.': { tex: tex(biome, 'ground'), mat: gm },
    ',': { tex: tex(biome, 'ground_alt'), mat: gm },
    ':': { tex: tex(biome, 'path'), mat: style.pathMat },
    '*': { tex: tex(biome, 'deco'), mat: gm },
    '#': { tex: tex(biome, 'cliff_top'), side: tex(biome, 'cliff'), h: 1 },
    '^': { tex: tex(biome, 'cliff_top'), side: tex(biome, 'cliff'), h: 2 },
    '~': { tex: liquidTex(biome, 'water'), kind: 'water' },
    l: { tex: liquidTex(biome, 'lava'), kind: 'lava' },
    a: { tex: liquidTex(biome, 'acid'), kind: 'acid' },
    x: { tex: tex(biome, 'hazard'), kind: 'hazard', walk: false },
    '!': { tex: tex(biome, 'hazard'), kind: 'hazard', mat: gm },
    p: { tex: 't_moon_pad_plain', mat: 'metal' },
    o: { tex: 't_moon_pad', mat: 'metal' },
    r: { tex: 't_relay_base', mat: 'metal' },
    c: { tex: 't_colony_floor', mat: 'hard' },
    b: { tex: 't_moon_metal', mat: 'metal' },
    C: { tex: 't_chasm', kind: 'gap' },
    G: { tex: 't_chasm', kind: 'gap' },
    W: { tex: liquidTex(biome, 'water'), kind: 'water' },
    H: style.hazardGate === 'lava' ? { tex: liquidTex(biome, 'lava'), kind: 'lava' }
      : style.hazardGate === 'acid' ? { tex: liquidTex(biome, 'acid'), kind: 'acid' }
      : { tex: tex(biome, 'hazard'), kind: 'hazard', walk: false },
    R: { tex: 't_rubble', kind: 'floor', walk: false, mat: 'hard' },
    D: { tex: tex(biome, 'path'), kind: 'floor', walk: false, mat: 'metal' },
    E: { tex: tex(biome, 'path'), kind: 'floor', walk: false, mat: 'metal' },
    K: { tex: tex(biome, 'ground_alt'), kind: 'floor', walk: false, mat: gm },
    S: { tex: tex(biome, 'ground'), kind: 'floor', walk: false, mat: gm },
  };
  const legend: Record<string, TileSpec> = {};
  for (const ch of used) if (ch !== ' ' && all[ch]) legend[ch] = all[ch]!;

  // Regions.
  const area = new Int32Array(ctx.regions.length);
  for (let i = 0; i < grid.n; i++) if (grid.region[i]! >= 0 && isWalkT(grid.t[i]!)) area[grid.region[i]!]!++;
  const regions: PlanetRegion[] = ctx.regions.map((r) => {
    const s = ctx.seeds[r.anchor]!;
    let best = -1, bd = Infinity;
    for (let i = 0; i < grid.n; i++) {
      if (grid.region[i] !== r.index || !isWalkT(grid.t[i]!) || grid.blocked[i]) continue;
      const p = tileCenter(N, i);
      const d = (p.x - s.x) ** 2 + (p.z - s.z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    const gateIn = r.gate;
    return {
      index: r.index, kind: r.kind, parent: r.parent, gateIn, stage: r.stage,
      center: best >= 0 ? tileCenter(N, best) : { x: s.x, z: s.z },
      area: area[r.index]!, flags: { ...out.regionFlags[r.index] },
    };
  });

  const gates: GateSite[] = ctx.gates.map((g) => ({
    id: `gate_${g.index}`,
    type: g.type,
    cells: g.cells.map((i) => ({ col: i % N, row: Math.floor(i / N) })),
    patch: { ...GATE_PATCH[g.type] },
    use: g.use,
    far: g.far,
    axis: g.axis,
    props: out.gateProps[g.index]!,
    leadsTo: g.edge.b,
  }));

  // Environment.
  const ca = conflictAudio(world.conflict);
  const particles = ca.particles ? [...new Set([...style.particles, ...ca.particles])] : style.particles.slice();
  const env: EnvDef = {
    ...style.env,
    sky: { ...style.env.sky, bodies: style.env.sky?.bodies?.map((b) => ({ ...b, seed: hashInts(ctx.seed, 3) & 0xffff })) },
    particles: particles.map((p) => ({ preset: PARTICLE_PRESET[p], density: p === 'rain' || p === 'snow' ? 1.4 : 1 })),
  };
  const pad = gapBiome ? 8 : 1;
  const bounds = { minX: -pad, minZ: -pad, maxX: N + pad, maxZ: N + pad };
  const mapRegions: RegionDef[] = [];
  for (const z of out.zones) {
    z.rects.forEach((rc, k) => {
      const flags: Record<string, boolean | number | string> = { zone: z.kind, [z.kind]: z.kind === 'hazard' ? (z.hazard ?? 'none') : true };
      if (z.ambient) flags.ambient = true;
      mapRegions.push({ id: `${z.id}#${k}`, rect: rc, flags });
    });
  }
  const relayP = tileCenter(N, out.relayTile);
  const map: MapDef = {
    id: `planet_${world.index}`,
    tiles: rows,
    legend,
    props: out.props,
    spawns: {
      start: { x: out.spawn.x, z: out.spawn.z, facing: 'down' },
      landing: { x: out.spawn.x, z: out.spawn.z, facing: 'down' },
      relay: { x: out.relayInteract.x, z: out.relayInteract.z, facing: 'up' },
    },
    lights: out.lights.slice(0, 8),
    regions: mapRegions,
    env,
    bounds,
    edge: 'void',
    music: style.music,
    ambience: ca.ambience ?? style.ambience,
    seed: ctx.seed & 0x7fffffff,
  };
  const relayRegion = regions.find((r) => r.kind === 'relay')!.index;
  return {
    worldIndex: world.index,
    name: world.name,
    biome,
    seed: ctx.seed,
    cols: N,
    rows: N,
    map,
    regions,
    regionGrid: Array.from(grid.region, (r, i) => (isWalkT(grid.t[i]!) ? r : -1)),
    gates,
    pois: out.pois,
    colonists: out.colonists,
    enemies: out.enemies,
    zones: out.zones,
    path: out.path.map((i) => tileCenter(N, i)),
    spawn: { ...out.spawn },
    landing: { x: out.spawn.x, z: out.spawn.z, radius: 6, region: 0 },
    relay: { x: relayP.x, z: relayP.z, interact: { ...out.relayInteract }, region: relayRegion },
    bounds,
    env,
    music: style.music,
    ambience: ca.ambience ?? style.ambience,
    hazard: world.hazard,
    particles,
    authored: false,
    attempts: 1,
    valid: true,
  };
}

/**
 * Generate the surface layout for a world. Deterministic for (world, opts.seed). Uses an authored layout when one is
 * registered for world.index (registerAuthoredLayout). Retries with derived seeds until validatePlanet passes;
 * later attempts use a plainer recipe. Never throws.
 */
export function generatePlanet(world: WorldInfo, opts: GenerateOptions = {}): PlanetLayout {
  if (opts.authored !== false) {
    const fn = getAuthoredLayout(world.index);
    if (fn) {
      try {
        const l = fn(world, opts);
        l.authored = true;
        return l;
      } catch (e) {
        console.warn(`[planetgen] authored layout for world ${world.index} failed; generating instead`, e);
      }
    }
  }
  const safeWorld: WorldInfo = BIOME_STYLE[world.biome] ? world : { ...world, biome: 'terran' };
  if (safeWorld !== world) console.warn(`[planetgen] unknown biome "${world.biome}" on world ${world.index}; using terran`);
  const max = Math.max(1, opts.maxAttempts ?? 10);
  const doValidate = opts.validate !== false;
  let last: PlanetLayout | null = null;
  let lastErrors: string[] = [];
  for (let k = 0; k < max; k++) {
    const seed = hashInts(world.seed | 0, opts.seed ?? 0, k);
    const plain = k >= Math.ceil(max * 0.6);
    let layout: PlanetLayout | null = null;
    try {
      layout = attemptOnce(safeWorld, seed, plain);
    } catch (e) {
      console.warn(`[planetgen] attempt ${k} for world ${world.index} threw`, e);
      layout = null;
    }
    if (!layout) continue;
    layout.attempts = k + 1;
    if (!doValidate) return layout;
    const v = validatePlanet(layout);
    if (v.ok) return layout;
    planetgenDebug.lastFailure = 'validate: ' + v.errors[0];
    last = layout;
    lastErrors = v.errors;
  }
  if (last) {
    console.warn(`[planetgen] world ${world.index}: no valid layout after ${max} attempts: ${lastErrors.slice(0, 3).join('; ')}`);
    last.valid = false;
    last.attempts = max;
    return last;
  }
  console.warn(`[planetgen] world ${world.index}: generation failed; returning a minimal layout`);
  return minimalLayout(safeWorld);
}

/** Last-resort layout: a single open field with the relay at the far end (never expected in practice). */
function minimalLayout(world: WorldInfo): PlanetLayout {
  const N = 24;
  const style = BIOME_STYLE[world.biome];
  const rows: string[] = [];
  for (let r = 0; r < N; r++) rows.push(Array.from({ length: N }, (_, c) => (c === 0 || r === 0 || c === N - 1 || r === N - 1 ? '#' : '.')).join(''));
  const map: MapDef = {
    id: `planet_${world.index}`, tiles: rows,
    legend: { '.': { tex: tex(world.biome, 'ground'), mat: style.groundMat }, '#': { tex: tex(world.biome, 'cliff_top'), side: tex(world.biome, 'cliff'), h: 1 } },
    props: [{ type: 'billboard', sprite: 'prop_relay_tower', x: 12, z: 4, radius: 0.6, id: 'relay' }, { type: 'billboard', sprite: 'prop_beacon', x: 14, z: 19, radius: 0.35, id: 'beacon' }],
    spawns: { start: { x: 12, z: 19, facing: 'up' }, landing: { x: 12, z: 19 }, relay: { x: 12, z: 5.7, facing: 'up' } },
    env: style.env, music: style.music, ambience: style.ambience, edge: 'void',
  };
  return {
    worldIndex: world.index, name: world.name, biome: world.biome, seed: world.seed, cols: N, rows: N, map,
    regions: [{ index: 0, kind: 'landing', parent: -1, gateIn: -1, stage: 0, center: { x: 12, z: 12 }, area: 22 * 22, flags: {} }],
    regionGrid: rows.flatMap((row) => [...row].map((ch) => (ch === '.' ? 0 : -1))),
    gates: [], pois: [], colonists: [], enemies: [], zones: [],
    path: [{ x: 12, z: 19 }, { x: 12, z: 5.7 }], spawn: { x: 12, z: 19 }, landing: { x: 12, z: 19, radius: 6, region: 0 },
    relay: { x: 12, z: 4, interact: { x: 12, z: 5.7 }, region: 0 }, bounds: { minX: 0, minZ: 0, maxX: N, maxZ: N },
    env: style.env, music: style.music, ambience: style.ambience, hazard: world.hazard, particles: style.particles.slice(),
    authored: false, attempts: 0, valid: false,
  };
}
