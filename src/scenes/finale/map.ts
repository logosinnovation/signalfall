// Cantor's Deep, authored: floating Seeder platforms over the violet-peach cloud sea, walked south -> north.
//   Landing pad (rows 60-69) -> walkway -> Outer Lattice (rows 34-51, warden nodes) -> gate one (rows 31-33)
//   -> the Spillway (rows 24-30) -> gate two (rows 21-23, your partner's crossing) -> the Core (rows 4-20).
// The far (north) edge of the core carries the tall walls; everything else drops into the clouds.

import type { MapDef, PropDef, TileSpec } from '../../engine';
import type { GateSite, GateType } from '../../contracts/gameplay';

export const W = 36;
export const H = 72;
export const CX = 18; // the spine of the map (walkways are cols 16-19)

export const SPOTS = {
  landing: { x: 18, z: 66.5 },
  pad: { x: 18, z: 64.2 },
  beacon: { x: 22.5, z: 66.5 },
  lattice: { x: 18, z: 43 },
  spill: { x: 18, z: 27.5 },
  core: { x: 18, z: 16.5 },
  dais: { x: 18, z: 11.2 },
  warden: { x: 18, z: 5.6 },
  jammer: { x: 18, z: 11.2 },
} as const;

/** Enemy placements for act one (id, x, z, group). */
export const LATTICE_ENEMIES: readonly { id: string; x: number; z: number; group: string }[] = [
  { id: 'warden_node', x: 9.5, z: 40.5, group: 'west' },
  { id: 'swarmling', x: 11.5, z: 43.5, group: 'west' },
  { id: 'swarmling', x: 12.5, z: 42.5, group: 'west' },
  { id: 'warden_node', x: 26.5, z: 44.5, group: 'east' },
  { id: 'seeder', x: 24.5, z: 41.5, group: 'east' },
  { id: 'crawler', x: 23.5, z: 46.5, group: 'east' },
  { id: 'warden_node', x: 18.5, z: 36.5, group: 'north' },
  { id: 'seeder', x: 14.5, z: 37.5, group: 'north' },
  { id: 'drone', x: 21.5, z: 38.5, group: 'north' },
];

type Grid = string[][];
function fill(g: Grid, c0: number, r0: number, c1: number, r1: number, ch: string): void {
  for (let r = Math.max(0, r0); r <= Math.min(H - 1, r1); r++) for (let c = Math.max(0, c0); c <= Math.min(W - 1, c1); c++) g[r]![c] = ch;
}

const GATE_CH: Record<GateType, string> = { chasm: 'C', water: 'W', hazard: 'X', rubble: 'R', door: 'D', power: 'G', dark: 'K', storm: 'S' };

function gateSite(id: string, type: GateType, r0: number, r1: number, leadsTo: number): GateSite {
  const cells: GateSite['cells'] = [];
  const rows = type === 'door' ? [Math.round((r0 + r1) / 2)] : Array.from({ length: r1 - r0 + 1 }, (_, i) => r0 + i);
  for (const row of rows) for (let col = 16; col <= 19; col++) cells.push({ col, row });
  const use = { x: CX, z: r1 + 1.6 };
  const far = { x: CX, z: r0 - 1.4 };
  const props: GateSite['props'] = [];
  switch (type) {
    case 'chasm': props.push({ kind: 'build_site', x: CX, z: r1 + 1.3 }, { kind: 'pylon', x: 20.6, z: r1 + 1.6 }); break;
    case 'power': props.push({ kind: 'junction', x: 14.6, z: r1 + 1.6 }); break;
    case 'door': props.push({ kind: 'door', x: CX, z: rows[0]! + 0.5 }, { kind: 'terminal', x: 14.7, z: r1 + 1.5 }, { kind: 'keycard', x: 24.5, z: r1 + 4.5 }, { kind: 'tracks', x: 21.5, z: r1 + 3.2 }, { kind: 'tracks', x: 23.2, z: r1 + 4 }); break;
    case 'rubble': props.push({ kind: 'vent', x: 14.8, z: r1 + 1.4 }, { kind: 'vent_exit', x: 14.8, z: r0 - 1.2 }, { kind: 'rubble', x: CX, z: (r0 + r1) / 2 + 0.5 }); break;
    case 'hazard': case 'water': case 'storm': props.push({ kind: 'build_site', x: CX, z: r1 + 1.3 }, { kind: 'storm_pylon', x: 20.6, z: r1 + 1.6 }); break;
    default: break;
  }
  return {
    id, type, cells, use, far, axis: 'z', props, leadsTo,
    patch: type === 'dark' || type === 'storm' ? { kind: 'floor', walk: true } : { kind: 'floor', walk: true, top: 0, mat: 'metal' },
  };
}

export interface FinaleLayout {
  map: MapDef;
  gates: [GateSite, GateSite];
  /** Choir art ids resolved against the art library (fallbacks while new art is missing). */
  art: { lattice: string; bloom: string; crystal: string };
}

export function buildFinaleMap(own: GateType, assist: GateType, art: FinaleLayout['art']): FinaleLayout {
  const g: Grid = Array.from({ length: H }, () => Array.from({ length: W }, () => ' '));
  // landing platform + walkway
  fill(g, 11, 60, 25, 69, '.');
  fill(g, 15, 62, 21, 66, 'p');
  fill(g, 11, 69, 25, 69, ',');
  fill(g, 16, 52, 19, 59, ':');
  // outer lattice
  fill(g, 5, 34, 30, 51, '.');
  fill(g, 4, 38, 4, 47, '.');
  fill(g, 31, 37, 31, 46, '.');
  fill(g, 13, 40, 22, 47, ',');
  fill(g, 6, 35, 9, 36, '#');
  fill(g, 27, 49, 29, 50, '#');
  fill(g, 7, 46, 8, 46, '#');
  fill(g, 25, 36, 26, 36, '#');
  // gate one crossing + the Spillway + gate two crossing
  fill(g, 16, 31, 19, 33, ':');
  fill(g, 9, 24, 26, 30, '.');
  fill(g, 13, 25, 22, 29, ',');
  fill(g, 16, 21, 19, 23, ':');
  // the core
  fill(g, 6, 4, 29, 20, '.');
  fill(g, 10, 6, 25, 16, ',');
  fill(g, 15, 9, 20, 13, '!');
  fill(g, 6, 3, 12, 3, '^');
  fill(g, 23, 3, 29, 3, '^');
  fill(g, 5, 5, 5, 18, '.');
  fill(g, 30, 5, 30, 18, '.');
  fill(g, 6, 4, 9, 4, '^');
  fill(g, 26, 4, 29, 4, '^');
  // the void north of the dais: the Warden rises out of the clouds there
  fill(g, 14, 3, 21, 5, ' ');
  fill(g, 13, 3, 13, 4, ' ');
  fill(g, 22, 3, 22, 4, ' ');

  const gates: [GateSite, GateSite] = [gateSite('cantor_gate_1', own, 31, 33, 2), gateSite('cantor_gate_2', assist, 21, 23, 3)];
  for (const gt of gates) for (const c of gt.cells) g[c.row]![c.col] = GATE_CH[gt.type];

  const legend: Record<string, TileSpec> = {
    '.': { tex: 't_gas_ground', mat: 'metal' },
    ',': { tex: 't_gas_ground_alt', mat: 'metal' },
    ':': { tex: 't_gas_path', mat: 'metal' },
    '!': { tex: 't_gas_hazard', mat: 'metal', glow: 0.35 },
    p: { tex: 't_moon_pad', mat: 'metal' },
    '#': { tex: 't_gas_cliff_top', side: 't_gas_cliff', h: 1 },
    '^': { tex: 't_gas_cliff_top', side: 't_gas_cliff', h: 3 },
    C: { tex: 't_chasm', kind: 'gap' },
    G: { tex: 't_chasm', kind: 'gap' },
    W: { tex: 't_gas_liquid', kind: 'water' },
    X: { tex: 't_gas_hazard', kind: 'hazard', walk: false },
    R: { tex: 't_rubble', kind: 'floor', walk: false, mat: 'hard' },
    D: { tex: 't_gas_path', kind: 'floor', walk: false, mat: 'metal' },
    K: { tex: 't_gas_ground_alt', kind: 'floor', walk: false, mat: 'metal' },
    S: { tex: 't_gas_ground', kind: 'floor', walk: false, mat: 'metal' },
  };

  const props: PropDef[] = [];
  const bb = (sprite: string, x: number, z: number, collide = true): void => {
    props.push({ type: 'billboard', x, z, sprite, collide } as PropDef);
  };
  // landing: lamps, tanks, the beacon mast
  for (const [x, z] of [[12, 61], [24, 61], [12, 68], [24, 68]] as const) bb('prop_gas_light', x + 0.5, z + 0.5);
  bb('prop_gas_cluster', 13, 64.5);
  bb('prop_gas_small', 23.5, 62.5);
  bb('prop_gas_plant', 24.6, 65);
  bb('prop_beacon', SPOTS.beacon.x, SPOTS.beacon.z - 0.6, false);
  // walkway lamps
  for (const z of [53.5, 57.5]) {
    bb('prop_gas_light', 15.4, z, false);
    bb('prop_gas_light', 20.6, z, false);
  }
  // outer lattice: Seeder spires on the far side, crystals, wreckage
  for (const [x, z] of [[6.5, 34.8], [29.5, 35.2], [12.5, 34.6], [23.5, 34.6]] as const) bb('prop_gas_big', x, z);
  for (const [x, z] of [[7.5, 49.5], [28.5, 39.5], [15.5, 49.2], [20.6, 35.6], [5.5, 43.5]] as const) bb(art.crystal, x, z);
  bb('prop_gas_debris', 10.5, 48.8);
  bb('prop_gas_debris', 26.5, 47.5);
  bb('prop_crystal_cluster', 22.5, 49.5);
  // the Spillway
  bb('prop_gas_big', 10.5, 24.6);
  bb('prop_gas_big', 25.5, 24.6);
  bb(art.crystal, 11.5, 29.4);
  bb(art.crystal, 24.5, 29.2);
  bb('prop_crystal_cluster', 13.4, 27.5);
  // the core: crystal ring round the dais, spires on the far wall
  for (const [x, z] of [[11.5, 9.5], [24.5, 9.5], [9.5, 14.5], [26.5, 14.5], [12.5, 18.5], [23.5, 18.5]] as const) bb(art.crystal, x, z);
  for (const [x, z] of [[7.5, 5], [28.5, 5]] as const) bb('prop_gas_big', x, z);
  for (const [x, z] of [[8, 19], [28, 19]] as const) bb('prop_gas_light', x + 0.5, z + 0.5);
  props.push({ type: 'cylinder', x: SPOTS.dais.x, z: SPOTS.dais.z, r: 2.2, h: 0.25, tex: 't_gas_ground_alt', cap: 'flat' } as PropDef);

  // the cloud sea itself: an animated deck of cloud far below the platforms
  props.push({ type: 'box', x: W / 2, z: H / 2 - 4, w: W + 60, d: H + 60, h: 0.1, y: -2.9, tex: 't_gas_liquid', collide: false, cast: false } as PropDef);

  const lights = [
    { x: 18, y: 3, z: 64, color: '#ffb89a', intensity: 3, range: 10 },
    { x: 18, y: 3.5, z: 42, color: '#d2b8ff', intensity: 2.6, range: 13 },
  ];

  const map: MapDef = {
    id: 'cantor',
    tiles: g.map((r) => r.join('')),
    legend,
    props,
    lights,
    spawns: { landing: { x: SPOTS.landing.x, z: SPOTS.landing.z, facing: 'up' }, core: { x: SPOTS.core.x, z: SPOTS.core.z, facing: 'up' } },
    bounds: { minX: -4, minZ: -6, maxX: W + 4, maxZ: H + 2 },
    voidColor: '#8e6290',
    seed: 499,
    music: 'finale',
    ambience: 'crystal_hum',
    env: {
      sky: { top: '#1a0f33', mid: '#6a3f78', bottom: '#f2a98a', stars: 160, bodies: [{ kind: 'moon', x: 0.18, y: 0.12, size: 0.07 }, { kind: 'moon', x: 0.84, y: 0.2, size: 0.04 }], nebula: { color: '#ff7ac8', color2: '#6fe6ff', strength: 0.45, seed: 499 } },
      sun: { azimuth: -40, elevation: 26, color: '#ffc9a0', intensity: 1.6, shadows: true },
      ambient: { sky: '#a98ad8', ground: '#5a3050', intensity: 0.85 },
      fog: { color: '#93698f', near: 28, far: 75 },
      bloom: { strength: 0.85, radius: 0.5, threshold: 1.05 },
      tiltShift: 0.55,
      grade: { exposure: 1.05, contrast: 1.06, saturation: 1.12, tint: '#ffe6f0', vignette: 0.32, grain: 0.04 },
      particles: [{ preset: 'clouds', density: 1.4 }, { preset: 'sparkles', density: 0.5 }],
      camera: { distance: 17, pitch: 50, fov: 32, lead: 0.25 },
      voidColor: '#8e6290',
    },
  };
  return { map, gates, art };
}
