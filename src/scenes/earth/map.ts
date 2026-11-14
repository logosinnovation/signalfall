// Cape Meridian map: the Space Force Academy at golden hour by the sea. West to east: the graduation lawn (raised
// stage in front of the academy hall), the courtyard (fountain, benches, lamp posts), the shuttle field (launch pad
// with The Phoenix). A seaside promenade, a strip of beach and the animated sea run along the camera side.
// Tall walls only on the north (far) side; low hedges elsewhere.

import type { MapDef } from '@/engine';
import { grid, paint, rows } from '@/game/maputil';

export const W = 46, H = 21;

/** Key positions shared by the scene and its cutscenes. */
export const P = {
  stage: { x0: 3, x1: 14, z0: 2, z1: 3 },
  kade: { x: 8.6, z: 2.55 },
  podium: { x: 8.6, z: 3.25 },
  onStage: { x: 10.1, z: 3.05 },
  stepsBottom: { x: 10, z: 5.3 },
  formation: { cols: [4.5, 6, 7.5, 9, 10.5, 12, 13.5], rows: [6.6, 7.9, 9.2] },
  playerSlot: { x: 10.5, z: 6.6 },
  audienceZ: 11.4,
  courtyard: { x: 18.2, z: 8.2 },
  fountain: { x: 23.5, z: 7.2 },
  kadeCourtyard: { x: 24, z: 2.4 },
  field: { x: 32.6, z: 9.6 },
  dana: { x: 34.2, z: 9.4 },
  teo: { x: 35.2, z: 9.8 },
  pip: { x: 34.6, z: 10.6 },
  biscuit: { x: 35.6, z: 10.9 },
  officer: { x: 36.8, z: 7.6 },
  shuttle: { x: 40, z: 5.6 },
  hatch: { x: 39.8, z: 6.7 },
  pad: { x: 36, z: 9 },
} as const;

export function buildMap(): MapDef {
  const g = grid(W, H, 'g');
  // north strip under the academy hall, and the field's far hedge
  paint(g, 0, 0, 31, 1, 'p');
  paint(g, 32, 0, 45, 0, 'h');
  // graduation lawn: polished plaza, a raised stage with steps
  paint(g, 1, 2, 15, 12, 'p');
  paint(g, P.stage.x0, P.stage.z0, P.stage.x1 - 1, P.stage.z1, 'S');
  paint(g, 9, 4, 10, 4, 'T');
  // courtyard
  paint(g, 17, 2, 30, 12, 'p');
  paint(g, 17, 2, 18, 3, 'f');
  paint(g, 29, 2, 30, 3, 'f');
  paint(g, 22, 10, 25, 12, '-');
  // low hedges: lawn | courtyard divider with a wide path gap, west and east edges
  paint(g, 16, 2, 16, 5, 'b');
  paint(g, 16, 10, 16, 12, 'b');
  paint(g, 16, 6, 16, 9, '-');
  paint(g, 0, 2, 0, 12, 'h');
  paint(g, 45, 1, 45, 12, 'h');
  paint(g, 31, 2, 31, 6, 'b');
  paint(g, 31, 7, 31, 12, '-');
  // shuttle field: grass apron, launch pad, lane stripe, the shuttle's footprint
  paint(g, 32, 1, 44, 12, 'g');
  paint(g, 34, 2, 44, 11, 'L');
  paint(g, 34, 8, 44, 8, '=');
  paint(g, 37, 5, 43, 5, 'X');
  paint(g, 32, 8, 33, 12, '-');
  // promenade, lawn, beach, sea
  paint(g, 0, 13, 45, 13, '-');
  paint(g, 0, 14, 45, 15, 'g');
  paint(g, 3, 14, 6, 14, 'f');
  paint(g, 19, 15, 22, 15, 'f');
  paint(g, 33, 14, 36, 14, 'f');
  paint(g, 0, 16, 45, 16, 's');
  paint(g, 0, 17, 45, 20, '~');

  const props: MapDef['props'] = [
    // the academy hall (north, tall) with warm windows and the courtyard door
    {
      type: 'building', x: 16, z: -0.25, w: 32, d: 2.7, h: 3.6, wall: 't_earth_wall_white', roof: 't_earth_roof', base: '#c3c0ce',
      door: { side: 's', at: 8, w: 1.4, h: 2, color: '#26346a', light: '#ffd9a0' },
      windows: { color: '#ffcf8a', glow: 1.4, spacing: 2.2, width: 0.7, h: 0.9, y: 1.7, sides: ['s'] },
    },
    // cornice gold band
    { type: 'box', x: 16, z: 1.12, w: 32, d: 0.06, h: 0.08, y: 3.1, color: '#d9a43a', cast: false, collide: false },
    // stage skirt trim and backdrop banner (the banner sprite replaces the backdrop when it exists)
    { type: 'box', x: 8.5, z: 3.98, w: 11, d: 0.04, h: 0.06, y: 0.44, color: '#d9a43a', cast: false, collide: false },
    // launch control (field, north) and its tower
    { type: 'building', x: 39.5, z: -0.6, w: 9, d: 1.8, h: 2.4, wall: 't_earth_wall_white', roof: '#5b6378', windows: { color: '#6fe6ff', glow: 1.6, strip: true, h: 0.3, y: 1.5, sides: ['s'] } },
    { type: 'cylinder', x: 33.6, z: 0.4, r: 0.55, h: 4.2, tex: 't_earth_wall_white', top: '#5b6378', cap: 'cone' },
    // courtyard fountain
    { type: 'cylinder', x: P.fountain.x, z: P.fountain.z, r: 1.5, h: 0.45, tex: '#d6dde9', top: 't_earth_sea', cap: 'flat' },
    { type: 'cylinder', x: P.fountain.x, z: P.fountain.z, r: 0.35, h: 1.2, tex: '#c3c0ce', top: '#d9a43a', cap: 'flat', collide: false },
    // lamp posts (lawn, courtyard, field gate)
    { type: 'billboard', x: 1.8, z: 3, sprite: 'prop_lamp_post', radius: 0.2 },
    { type: 'billboard', x: 15.2, z: 3, sprite: 'prop_lamp_post', radius: 0.2 },
    { type: 'billboard', x: 17.6, z: 4.6, sprite: 'prop_lamp_post', radius: 0.2 },
    { type: 'billboard', x: 29.4, z: 4.6, sprite: 'prop_lamp_post', radius: 0.2 },
    { type: 'billboard', x: 17.6, z: 11.6, sprite: 'prop_lamp_post', radius: 0.2 },
    { type: 'billboard', x: 29.4, z: 11.6, sprite: 'prop_lamp_post', radius: 0.2 },
    { type: 'billboard', x: 31.5, z: 12.6, sprite: 'prop_lamp_post', radius: 0.2 },
    { type: 'lamp', x: 17.6, z: 11.2, h: 2.2, color: '#ffc27a', intensity: 1.8, range: 5 },
    { type: 'lamp', x: 29.4, z: 11.2, h: 2.2, color: '#ffc27a', intensity: 1.8, range: 5 },
    { type: 'lamp', x: 35, z: 3, h: 1.4, color: '#ffb85c', intensity: 2.2, range: 5 },
    { type: 'lamp', x: 44, z: 9.5, h: 1.4, color: '#ffb85c', intensity: 2.2, range: 5 },
    // benches around the fountain
    { type: 'billboard', x: 19.6, z: 4.4, sprite: 'prop_bench', radius: 0.5 },
    { type: 'billboard', x: 27.4, z: 4.4, sprite: 'prop_bench', radius: 0.5 },
    { type: 'billboard', x: 19.6, z: 10.4, sprite: 'prop_bench', radius: 0.5 },
    { type: 'billboard', x: 27.4, z: 10.4, sprite: 'prop_bench', radius: 0.5 },
    { type: 'billboard', x: 21, z: 2.6, sprite: 'prop_plant_pot', radius: 0.3 },
    { type: 'billboard', x: 27, z: 2.6, sprite: 'prop_plant_pot', radius: 0.3 },
    // field: cargo by the pad, a signpost at the gate
    { type: 'billboard', x: 43.6, z: 2.6, sprite: 'prop_cargo_stack', radius: 0.8 },
    { type: 'billboard', x: 34.6, z: 2.8, sprite: 'prop_crate', radius: 0.4 },
    { type: 'billboard', x: 35.3, z: 2.5, sprite: 'prop_barrel', radius: 0.35 },
    { type: 'billboard', x: 32.6, z: 7.4, sprite: 'prop_sign_post', radius: 0.25 },
    { type: 'billboard', x: 44.2, z: 11.5, sprite: 'prop_antenna', radius: 0.3 },
    // seaside: palms and round trees along the promenade, bushes and flowers
    { type: 'extrude', x: 2.2, z: 14.8, sprite: 'prop_tree_palm', depth: 2, radius: 0.4 },
    { type: 'extrude', x: 9.5, z: 15.2, sprite: 'prop_tree_palm', depth: 2, radius: 0.4 },
    { type: 'extrude', x: 16.5, z: 14.7, sprite: 'prop_tree_round', depth: 3, radius: 0.5 },
    { type: 'extrude', x: 25.8, z: 15.1, sprite: 'prop_tree_palm', depth: 2, radius: 0.4 },
    { type: 'extrude', x: 31.2, z: 14.8, sprite: 'prop_tree_round', depth: 3, radius: 0.5 },
    { type: 'extrude', x: 39, z: 15.2, sprite: 'prop_tree_palm', depth: 2, radius: 0.4 },
    { type: 'extrude', x: 44.4, z: 14.7, sprite: 'prop_tree_palm', depth: 2, radius: 0.4 },
    { type: 'billboard', x: 12.6, z: 14.6, sprite: 'prop_bush', radius: 0.3 },
    { type: 'billboard', x: 21.6, z: 14.5, sprite: 'prop_bush_berries', radius: 0.3 },
    { type: 'billboard', x: 36.8, z: 14.6, sprite: 'prop_bush', radius: 0.3 },
    { type: 'billboard', x: 5, z: 15.3, sprite: 'prop_flowers' },
    { type: 'billboard', x: 28.4, z: 15.4, sprite: 'prop_flowers' },
    { type: 'billboard', x: 6.5, z: 16.4, sprite: 'prop_rock_small', radius: 0.2 },
    { type: 'billboard', x: 34, z: 16.5, sprite: 'prop_rock_big', radius: 0.6 },
    // trees at the hall corners and the courtyard edges (shade, depth)
    { type: 'extrude', x: 17.4, z: 13.6, sprite: 'prop_bush', depth: 2 },
    { type: 'extrude', x: 30.6, z: 1.6, sprite: 'prop_tree_round', depth: 3, radius: 0.5 },
  ];

  return {
    id: 'earth',
    tiles: rows(g),
    legend: {
      h: { tex: 't_earth_hedge', side: 't_earth_hedge', h: 1, kind: 'wall' },
      b: { tex: 't_earth_hedge', side: 't_earth_hedge', h: 0.6, kind: 'wall', walk: false },
      g: { tex: 't_earth_grass', mat: 'soft' },
      f: { tex: 't_earth_grass_flowers', mat: 'soft' },
      p: { tex: 't_earth_plaza', mat: 'hard' },
      S: { tex: 't_ship_wood', side: '#26346a', h: 0.5, kind: 'floor', walk: true, mat: 'hard' },
      T: { tex: 't_earth_plaza', side: '#c3c0ce', h: 0.25, kind: 'floor', walk: true, mat: 'hard' },
      '-': { tex: 't_earth_path', mat: 'hard' },
      L: { tex: 't_earth_launchpad', mat: 'hard' },
      '=': { tex: 't_earth_launchpad_stripe', mat: 'hard' },
      X: { tex: 't_earth_launchpad', mat: 'hard', walk: false },
      s: { tex: 't_earth_sand', mat: 'sand' },
      '~': { tex: 't_earth_sea', kind: 'water' },
    },
    bounds: { minX: 0, minZ: -2.5, maxX: W, maxZ: H - 1 },
    spawns: {
      start: { x: P.playerSlot.x, z: P.playerSlot.z, facing: 'up' },
      courtyard: { x: P.courtyard.x, z: P.courtyard.z, facing: 'right' },
      field: { x: P.field.x, z: P.field.z, facing: 'right' },
      pad: { x: P.pad.x, z: P.pad.z, facing: 'up' },
    },
    props,
    lights: [{ x: 8.6, y: 2.6, z: 4.4, color: '#ffd9a0', intensity: 2.6, range: 7 }],
    env: {
      sky: {
        top: '#33417e', mid: '#d9825c', bottom: '#ffd79c', stars: 0,
        bodies: [{ kind: 'sun', x: 0.1, y: 0.2, size: 0.18, color: '#ffcf86' }, { kind: 'moon', tex: 'sky_moon', x: 0.86, y: 0.1, size: 0.035 }],
      },
      sun: { azimuth: -72, elevation: 14, color: '#ffbd70', intensity: 3.3 },
      ambient: { sky: '#ffd3a0', ground: '#4a3b5a', intensity: 0.82 },
      fog: { color: '#f2b47e', near: 34, far: 70 },
      bloom: { strength: 0.85, radius: 0.5, threshold: 1.02 },
      tiltShift: 0.6,
      grade: { tint: '#fff0dc', saturation: 1.1, contrast: 1.07, vignette: 0.42, lift: '#1a1030', grain: 0.015 },
      particles: [{ preset: 'dust', density: 0.45 }],
      camera: { distance: 15, pitch: 48 },
    },
    music: 'earth',
    ambience: 'ocean',
    seed: 1207,
  };
}
