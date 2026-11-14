// The Galactic Cruiser Series 3 as a cozy cutaway. Stern west, bow (Bridge) east. Tall hull walls only on the
// north (far) side and the stern/bow ends; every wall on the camera side of a walkable tile is a low partition,
// so the party is never hidden. North rooms: Quarters, Comms, Fabricator, Robot Healing Bay. South rooms:
// Shuttle Bay, Cargo, Engines, Shields, Weapons. A 3-tile corridor joins them all to the Bridge.

import type { MapDef, PropDef } from '@/engine';
import type { EnvDef } from '@/engine';
import { grid, paint, rows } from '@/game/maputil';

export const W = 36;
export const H = 15;

export interface RoomDef {
  id: string;
  name: string;
  rect: [number, number, number, number];
  /** CORA's first-visit comment. */
  cora: string;
}

export const ROOMS: readonly RoomDef[] = [
  { id: 'quarters', name: 'Quarters', rect: [1, 1, 7, 5], cora: 'Quarters. The bunk is the only place aboard that fully restores you. I did not design that. I approve of it.' },
  { id: 'comms', name: 'Comms', rect: [8, 1, 13, 5], cora: 'Comms. Everything we hear out there ends up here. Mostly static. Sometimes not.' },
  { id: 'fab', name: 'Fabricator', rect: [14, 1, 20, 5], cora: 'Fabricator. Bring components home and your robot does the fiddly bits.' },
  { id: 'bay', name: 'Robot Healing Bay', rect: [21, 1, 27, 5], cora: 'Healing Bay. Biogel and alloy go in. A happier robot comes out.' },
  { id: 'corridor', name: 'Main Corridor', rect: [1, 5.5, 27, 9.5], cora: 'Main corridor. Please do not run. I say that to everyone. Nobody listens.' },
  { id: 'shuttle', name: 'Shuttle Bay', rect: [1, 10, 7, 14], cora: 'Shuttle Bay. The drop pod takes you down to whatever we are orbiting.' },
  { id: 'cargo', name: 'Cargo', rect: [8, 10, 12, 14], cora: 'Cargo. Everything you carry is logged here. I alphabetized it twice.' },
  { id: 'engines', name: 'Engines', rect: [13, 10, 18, 14], cora: 'Engines. Warm, loud, and very honest about it.' },
  { id: 'shields', name: 'Shields', rect: [19, 10, 23, 14], cora: 'Shields. Two bars of power make one layer. I like layers.' },
  { id: 'weapons', name: 'Weapons', rect: [24, 10, 27, 14], cora: 'Weapons. I prefer to call them persuaders.' },
  { id: 'bridge', name: 'Bridge', rect: [28, 1, 35, 14], cora: 'The Bridge. The helm is yours. Please signal before changing lanes.' },
];

export function roomAt(x: number, z: number): RoomDef | null {
  for (const r of ROOMS) if (x >= r.rect[0] && x < r.rect[2] && z >= r.rect[1] && z < r.rect[3]) return r;
  return null;
}

/** Points the scene uses (interactables, NPC posts, dock spots). */
export const P = {
  bunk: { x: 2.6, z: 2.7 },
  sleepAt: { x: 3.4, z: 3.4 },
  galley: { x: 5.0, z: 3.3 },
  comms: { x: 10.5, z: 2.6 },
  fab: { x: 16.6, z: 3.1 },
  fabRobot: { x: 18.6, z: 2.9 },
  bay: { x: 22.7, z: 3.2 },
  cradle: { x: 24.2, z: 2.35 },
  helm: { x: 31.0, z: 7.5 },
  helmStand: { x: 30.3, z: 7.5 },
  sensors: { x: 29.6, z: 3.3 },
  shuttle: { x: 3.7, z: 10.9 },
  podDoor: { x: 4.4, z: 11.6 },
  cargo: { x: 9.9, z: 11.3 },
  engines: { x: 15.4, z: 11.0 },
  shields: { x: 20.9, z: 11.0 },
  weapons: { x: 25.4, z: 11.0 },
  duty: { x: 13.5, z: 6.6 },
  airlock: { x: 1.6, z: 7.5 },
  juno: [{ x: 5.0, z: 3.4 }, { x: 31.8, z: 4.6 }, { x: 14.3, z: 11.8 }],
} as const;

/** Where each station's crew stand. */
export const STATION_POST: Readonly<Record<string, { x: number; z: number }>> = {
  shields: { x: 21.4, z: 11.9 },
  engines: { x: 16.4, z: 11.9 },
  weapons: { x: 25.2, z: 11.6 },
  sensors: { x: 29.4, z: 4.0 },
  bay: { x: 22.2, z: 3.9 },
};

export interface MapOpts {
  viewSprite: string;
  sky: EnvDef['sky'];
  night?: boolean;
}

export function buildMap(o: MapOpts): MapDef {
  const g = grid(W, H, 'k');
  // ── hull ──
  paint(g, 0, 0, W - 1, 0, '#');
  for (const x of [3, 9, 11, 17, 24]) paint(g, x, 0, x, 0, 'V');
  for (const x of [1, 6, 14, 19, 22, 26]) paint(g, x, 0, x, 0, 'O');
  paint(g, 0, 0, 0, 13, '#');
  paint(g, 0, 6, 0, 8, 'A'); // stern airlock
  paint(g, W - 1, 0, W - 1, 13, 'V');
  paint(g, W - 1, 6, W - 1, 8, '#');
  paint(g, 0, H - 1, W - 1, H - 1, '-');
  // ── north rooms (tall dividers are fine: they only hide the hull wall behind them) ──
  paint(g, 1, 1, 6, 4, 'q');
  paint(g, 7, 1, 7, 4, '#');
  paint(g, 8, 1, 12, 4, 'c');
  paint(g, 13, 1, 13, 4, '#');
  paint(g, 14, 1, 19, 4, 't');
  paint(g, 20, 1, 20, 4, '#');
  paint(g, 21, 1, 26, 4, 'y');
  paint(g, 27, 1, 27, 4, '#');
  // low partition between north rooms and the corridor, with doorways
  paint(g, 1, 5, 27, 5, '_');
  paint(g, 3, 5, 4, 5, 'q');
  paint(g, 10, 5, 11, 5, 'c');
  paint(g, 16, 5, 17, 5, 't');
  paint(g, 23, 5, 24, 5, 'y');
  // ── corridor ──
  paint(g, 1, 6, 27, 8, 'k');
  // ── south rooms (every wall here is on the camera side of something walkable: low) ──
  paint(g, 1, 9, 27, 9, '_');
  paint(g, 3, 9, 4, 9, 'a');
  paint(g, 9, 9, 10, 9, 'g');
  paint(g, 15, 9, 16, 9, 'e');
  paint(g, 20, 9, 21, 9, 'u');
  paint(g, 25, 9, 25, 9, 'p');
  paint(g, 1, 10, 6, 13, 'a');
  paint(g, 2, 11, 5, 13, 'z');
  paint(g, 7, 10, 7, 13, '_');
  paint(g, 8, 10, 11, 13, 'g');
  paint(g, 12, 10, 12, 13, '_');
  paint(g, 13, 10, 17, 13, 'e');
  paint(g, 18, 10, 18, 13, '_');
  paint(g, 19, 10, 22, 13, 'u');
  paint(g, 23, 10, 23, 13, '_');
  paint(g, 24, 10, 26, 13, 'p');
  paint(g, 27, 9, 27, 13, '_');
  // ── bridge (bow) ──
  paint(g, 28, 1, 34, 13, 'b');
  paint(g, 27, 6, 27, 8, 'b');
  paint(g, 30, 6, 33, 8, 'r'); // helm dais rug

  const props: PropDef[] = [
    // quarters
    { type: 'billboard', x: 2.4, z: 1.75, sprite: 'prop_bunk', radius: 0.75 },
    { type: 'billboard', x: 5.3, z: 1.5, sprite: 'ship_galley', radius: 0.6 },
    { type: 'billboard', x: 6.5, z: 4.3, sprite: 'prop_plant_pot', radius: 0.3 },
    { type: 'billboard', x: 1.4, z: 4.2, sprite: 'prop_locker', radius: 0.3 },
    // comms
    { type: 'billboard', x: 10.5, z: 1.15, sprite: 'prop_screen_wall' },
    { type: 'billboard', x: 8.7, z: 1.7, sprite: 'prop_console', radius: 0.35 },
    { type: 'billboard', x: 12.3, z: 1.7, sprite: 'prop_dish', radius: 0.4 },
    { type: 'billboard', x: 10.5, z: 2.1, sprite: 'prop_chair', radius: 0.2 },
    // fabricator
    { type: 'billboard', x: 16.4, z: 1.75, sprite: 'ship_fab_bench', radius: 1.1 },
    { type: 'billboard', x: 14.6, z: 4.2, sprite: 'prop_crate', radius: 0.35 },
    { type: 'billboard', x: 19.3, z: 1.4, sprite: 'prop_console', radius: 0.35 },
    // robot healing bay
    { type: 'billboard', x: 24.2, z: 2.0, sprite: 'ship_cradle' },
    { type: 'billboard', x: 21.5, z: 1.35, sprite: 'prop_locker', radius: 0.3 },
    { type: 'billboard', x: 26.3, z: 1.5, sprite: 'prop_cargo_stack', radius: 0.5 },
    { type: 'billboard', x: 26.4, z: 4.2, sprite: 'prop_crate', radius: 0.35 },
    // corridor
    { type: 'billboard', x: 13.5, z: 6.05, sprite: 'ship_duty_board', radius: 0.3 },
    { type: 'box', x: 0.55, z: 7.5, w: 0.3, d: 2.6, h: 2.2, y: 0, tex: '#2a3044', front: '#6fe6ff', glow: 0.6, cast: false, collide: false },
    // shuttle bay
    { type: 'billboard', x: 3.6, z: 12.6, sprite: 'ship_drop_pod', radius: 1.2 },
    { type: 'billboard', x: 6.4, z: 13.5, sprite: 'prop_barrel', radius: 0.3 },
    // cargo
    { type: 'billboard', x: 9.4, z: 13.2, sprite: 'prop_cargo_stack', radius: 0.7 },
    { type: 'billboard', x: 11.4, z: 12.2, sprite: 'prop_crate', radius: 0.35 },
    { type: 'billboard', x: 11.4, z: 13.4, sprite: 'prop_barrel', radius: 0.3 },
    // engines
    { type: 'billboard', x: 15.4, z: 12.9, sprite: 'ship_engine_core', radius: 0.9 },
    { type: 'billboard', x: 13.5, z: 13.4, sprite: 'prop_vent', radius: 0.3 },
    { type: 'billboard', x: 17.4, z: 13.4, sprite: 'prop_vent', radius: 0.3 },
    // shields
    { type: 'billboard', x: 20.9, z: 12.9, sprite: 'ship_shield_emitter', radius: 0.6 },
    // weapons
    { type: 'billboard', x: 25.4, z: 13.0, sprite: 'ship_weapon_rack', radius: 0.8 },
    // bridge
    { type: 'billboard', x: 31.5, z: 1.15, y: 0.25, sprite: o.viewSprite },
    { type: 'billboard', x: 32.3, z: 7.5, sprite: 'ship_helm', radius: 0.8 },
    { type: 'billboard', x: 29.6, z: 2.6, sprite: 'prop_console', radius: 0.35 },
    { type: 'billboard', x: 33.8, z: 3.2, sprite: 'prop_console', radius: 0.35 },
    { type: 'billboard', x: 33.8, z: 11.6, sprite: 'prop_console', radius: 0.35 },
    { type: 'billboard', x: 29.6, z: 11.8, sprite: 'prop_screen_wall' },
    { type: 'billboard', x: 30.9, z: 7.2, sprite: 'prop_chair', radius: 0.2 },
    { type: 'billboard', x: 28.6, z: 12.9, sprite: 'prop_plant_pot', radius: 0.3 },
  ];

  const night = o.night ? 0.55 : 1;
  return {
    id: 'ship',
    tiles: rows(g),
    legend: {
      '#': { tex: 't_ship_wood', side: 't_ship_wall', h: 2.4, kind: 'wall' },
      V: { tex: 't_ship_wood', side: 't_ship_wall_window', h: 2.4, kind: 'wall' },
      O: { tex: 't_ship_wood', side: 't_ship_wall_lamp', h: 2.4, kind: 'wall' },
      A: { tex: 't_ship_wood', side: 't_phx_wall', h: 2.4, kind: 'wall' },
      _: { tex: 't_ship_wood', side: 't_ship_wall', h: 0.5, kind: 'wall' },
      '-': { tex: 't_ship_wood', side: 't_ship_wall', h: 0.6, kind: 'wall' },
      k: { tex: 't_ship_floor', mat: 'metal' },
      q: { tex: 't_ship_floor_room', mat: 'soft' },
      c: { tex: 't_ship_floor_room_teal', mat: 'hard' },
      t: { tex: 't_ship_floor_room_sage', mat: 'hard' },
      y: { tex: 't_ship_floor_room_plum', mat: 'hard' },
      a: { tex: 't_hangar_floor', mat: 'metal' },
      z: { tex: 't_phx_stripe', mat: 'metal' },
      g: { tex: 't_ship_floor_room', mat: 'hard' },
      e: { tex: 't_hangar_floor', mat: 'metal' },
      u: { tex: 't_ship_floor_room_teal', mat: 'hard' },
      p: { tex: 't_ship_floor_room_plum', mat: 'hard' },
      b: { tex: 't_ship_floor', mat: 'metal' },
      r: { tex: 't_ship_floor_room_teal', mat: 'soft' },
    },
    bounds: { minX: -1, minZ: -1, maxX: W + 1, maxZ: H + 1 },
    spawns: {
      start: { x: 3.7, z: 10.7, facing: 'up' },
      shuttle: { x: 3.7, z: 10.7, facing: 'up' },
      bunk: { x: P.sleepAt.x, z: P.sleepAt.z, facing: 'down' },
      bridge: { x: 30.0, z: 7.5, facing: 'right' },
      airlock: { x: P.airlock.x, z: P.airlock.z, facing: 'right' },
      bay: { x: 22.7, z: 3.6, facing: 'up' },
    },
    regions: [],
    props,
    lights: [
      { x: 3.5, y: 2.2, z: 2.6, color: '#ffb85c', intensity: 3.2 * night, range: 6.5 },
      { x: 10.5, y: 2.2, z: 2.6, color: '#6fe6ff', intensity: 2.4 * night, range: 5.5 },
      { x: 16.6, y: 2.2, z: 2.6, color: '#ffd9a0', intensity: 2.8 * night, range: 6 },
      { x: 24.2, y: 2.0, z: 2.6, color: '#9c6bff', intensity: 2.6 * night, range: 6 },
      { x: 31.5, y: 2.4, z: 6.0, color: '#6fe6ff', intensity: 3.0 * night, range: 9 },
      { x: 15.4, y: 2.0, z: 11.8, color: '#ffb85c', intensity: 2.8 * night, range: 6.5 },
      { x: 21.0, y: 2.0, z: 11.8, color: '#6fe6ff', intensity: 2.2 * night, range: 6 },
      { x: 3.6, y: 2.0, z: 11.8, color: '#ff8a5c', intensity: 2.2 * night, range: 6 },
    ],
    env: {
      sky: o.sky,
      sun: { azimuth: -40, elevation: 50, color: '#ffe0b8', intensity: 1.25 * night },
      ambient: { sky: o.night ? '#7a8ac0' : '#ffd0a0', ground: '#3b2f4f', intensity: 0.8 * night + 0.1 },
      bloom: { strength: 0.95, threshold: 1.0 },
      tiltShift: 0.5,
      grade: { tint: o.night ? '#dfe6ff' : '#fff2e2', saturation: 1.08, contrast: 1.05, vignette: 0.5, grain: 0.02 },
      particles: [{ preset: 'dust', density: 0.22 }],
      camera: { distance: 15, pitch: 52 },
    },
    music: 'ship',
    ambience: 'ship_hum',
  };
}
