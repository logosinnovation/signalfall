// Nova Galactica map: a 66x42 lunar compound. Row 0 is north (far). Buildings are cutaway tile rooms (kit.ts):
// tall walls on the north and sides, a low wall + lifting facade on the camera (south) side, roofs that lift away
// while the player is inside. Station X sits east behind razor wire; Hangar Nine south-east.
//
// Autoplay anchors kept (src/game/debug.ts): mess hall interior (16.5, 7.2), open ground (16.5, 14), Okafor's
// counter (20.3, 23.8) inside the Arrival Hall, open ground (42.5, 18.2) west of the Station X gate.

import type { MapDef, PropDef } from '@/engine';
import { grid, paint, rows } from '@/game/maputil';
import { paintBuilding, type BuildingSpec, type BuiltBuilding, type LightSource } from './kit';

export const W = 66;
export const H = 42;

export type NovaMode = 'prologue' | 'departure' | 'hub';

/** Named places used by the scene (world units). */
export const P = {
  okafor: { x: 21.0, z: 23.2 },
  okaforHub: { x: 18.6, z: 23.2 },
  airlockIn: { x: 21.2, z: 25.9 },
  airlockOut: { x: 24.4, z: 25.9 },
  hallJetway: { x: 13.6, z: 25.9 },
  phoenix: { x: 5.6, z: 27.2 },
  pod: { x: 5.8, z: 30.2 },
  padSpawn: { x: 8.2, z: 31.2 },
  wren: { x: 5.2, z: 4.6 },
  lin: { x: 19.6, z: 4.4 },
  sato: { x: 28.6, z: 6.6 },
  telescope: { x: 39.0, z: 4.6 },
  gizmo: { x: 31.4, z: 24.0 },
  quarters: { x: 40.0, z: 25.0 },
  sxDoor: { x: 55.5, z: 12.9 },
  sxGate: { x: 45.4, z: 17.0 },
  guardGate: { x: 44.6, z: 15.2 },
  hangarDoor: { x: 46.5, z: 32.5 },
  cruiser: { x: 56.5, z: 33.4 },
  ramp: { x: 55.6, z: 35.0 },
  towers: [
    { x: 47.6, z: 3.4 },
    { x: 63.2, z: 3.4 },
    { x: 63.2, z: 21.8 },
    { x: 48.4, z: 21.8 },
  ],
} as const;

/** Building footprints (wall rectangles, inclusive tile coords). */
export const BUILDINGS: BuildingSpec[] = [
  {
    id: 'comms', label: 'Comms Tower', sub: 'Signals & relay watch', x0: 1, z0: 2, x1: 9, z1: 10, h: 2.6,
    wall: '#', low: '_', floor: 'f', doors: [{ side: 's', at: 4, id: 'comms_s' }], facade: 't_hab_wall_lit', accent: '#6fe6ff', atmosphere: true,
  },
  {
    id: 'mess', label: 'Mess Hall', sub: 'Chef Lin\'s kitchen', x0: 11, z0: 2, x1: 22, z1: 10, h: 2.6,
    wall: '#', low: '_', floor: 'k', doors: [{ side: 's', at: 16, id: 'mess_s' }], facade: 't_hab_wall_lit', accent: '#ffb35c', atmosphere: true,
  },
  {
    id: 'hydro', label: 'Hydroponics Dome', sub: 'Dr. Sato\'s garden', x0: 24, z0: 2, x1: 33, z1: 10, h: 2.6,
    wall: '#', low: '_', floor: 'l', doors: [{ side: 's', at: 28, id: 'hydro_s' }], facade: 't_hab_wall_lit', accent: '#7dff9a', atmosphere: true,
  },
  {
    id: 'obs', label: 'Observatory', sub: 'Eyes on the outer worlds', x0: 35, z0: 2, x1: 43, z1: 10, h: 2.6,
    wall: '#', low: '_', floor: 'r', doors: [{ side: 's', at: 38, id: 'obs_s' }], facade: 't_hab_wall_lit', accent: '#9c6bff', atmosphere: true,
  },
  {
    id: 'hall', label: 'Arrival Hall', sub: 'Quartermaster • Suit lockers', x0: 12, z0: 21, x1: 22, z1: 30, h: 2.6,
    wall: '#', low: '_', floor: 'i',
    doors: [{ side: 'e', at: 25, id: 'airlock', locked: true }, { side: 'w', at: 25, id: 'jetway', locked: true }],
    facade: 't_hab_wall_lit', accent: '#e8f4ff', atmosphere: true,
  },
  {
    id: 'workshop', label: 'Robotics Workshop', sub: 'Gizmo Haddad • Repairs', x0: 25, z0: 21, x1: 34, z1: 29, h: 2.6,
    wall: '#', low: '_', floor: 'f', doors: [{ side: 'n', at: 29, id: 'workshop_n' }], facade: 't_hab_wall_lit', accent: '#ff8a3d', atmosphere: true,
  },
  {
    id: 'quarters', label: 'Crew Quarters', sub: 'Bunks • Lockers • Quiet', x0: 36, z0: 21, x1: 43, z1: 29, h: 2.6,
    wall: '#', low: '_', floor: 'r', doors: [{ side: 'n', at: 39, id: 'quarters_n' }], facade: 't_hab_wall_lit', accent: '#ffe2a8', atmosphere: true,
  },
  {
    id: 'hangar', label: 'Hangar Nine', sub: 'Galactic Cruiser Series 3', x0: 46, z0: 26, x1: 64, z1: 40, h: 3.4,
    wall: 'H', low: '_', floor: 'h', doors: [{ side: 'w', at: 31, w: 3, id: 'hangar_w', locked: true }], facade: 't_hab_wall', accent: '#ffb35c', atmosphere: true,
  },
];

export interface NovaMap {
  def: MapDef;
  built: BuiltBuilding[];
  /** Interior light sources for the LightDirector (tag 'room' dims with the master). */
  lights: LightSource[];
  /** Locked door cells by door id. */
  doors: Map<string, { col: number; row: number }[]>;
  /** Gate cells of the Station X checkpoint (blocked until the alarm). */
  gate: { col: number; row: number }[];
}

export interface MapOpts {
  mode: NovaMode;
  deltaCentauri: boolean;
  hasSprite: (id: string) => boolean;
}

export function buildNovaMap(o: MapOpts): NovaMap {
  const g = grid(W, H, '.');
  const props: PropDef[] = [];
  const lights: LightSource[] = [];

  // ── ground ──
  // dark regolith patches and craters (decor)
  for (const [x0, z0, x1, z1] of [[3, 13, 6, 14], [33, 13, 35, 14], [12, 33, 16, 35], [37, 33, 40, 36], [2, 38, 6, 40], [26, 37, 29, 39]] as const) paint(g, x0, z0, x1, z1, 'd');
  for (const [x, z] of [[8, 14], [35, 31], [20, 37], [41, 38], [30, 33], [2, 18], [44, 40]] as const) g[z][x] = 'x';
  // landing pad (south-west)
  paint(g, 1, 21, 10, 36, 'Q');
  paint(g, 2, 22, 9, 35, 'P');
  paint(g, 3, 23, 8, 34, 'Q');
  for (let z = 22; z <= 35; z += 13) paint(g, 2, z, 9, z, 'R');
  // jetway grating from the pad to the hall's west door
  paint(g, 10, 25, 11, 26, 'm');
  // main east-west road and the spurs to every door
  paint(g, 3, 16, 45, 17, '=');
  paint(g, 4, 11, 5, 15, '=');
  paint(g, 16, 11, 17, 15, '=');
  paint(g, 28, 11, 29, 15, '=');
  paint(g, 38, 11, 39, 15, '=');
  paint(g, 29, 18, 30, 20, '=');
  paint(g, 39, 18, 40, 20, '=');
  paint(g, 23, 18, 24, 26, '=');
  paint(g, 23, 25, 23, 26, '=');
  // south service road to the hangar
  paint(g, 23, 31, 45, 32, '=');
  paint(g, 44, 18, 45, 33, '=');
  // Station X compound (concrete yard, east)
  paint(g, 46, 2, 64, 22, 'c');
  paint(g, 46, 16, 54, 17, '=');
  paint(g, 54, 13, 57, 17, '=');
  // corridor between the wire and Hangar Nine
  paint(g, 46, 23, 64, 25, 'd');

  // ── buildings ──
  const built: BuiltBuilding[] = [];
  const doors = new Map<string, { col: number; row: number }[]>();
  for (const b of BUILDINGS) {
    const bb = paintBuilding(g, b, props);
    built.push(bb);
    for (const [k, v] of bb.doorCells) doors.set(k, v);
    // interior face of the north wall (the one the camera sees when the roof lifts)
    for (let x = b.x0 + 1; x < b.x1; x++) if (g[b.z0][x] === b.wall) g[b.z0][x] = b.wall === 'H' ? 'J' : 'N';
  }
  // domes replace the flat roofs of Hydroponics and the Observatory (they still lift away)
  replaceRoof(props, 'hydro', { type: 'dome', id: 'hydro_roof', x: 29, z: 6.5, r: 5.6, hScale: 0.5, tex: 't_dome_glass', ring: '#7dff9a', collide: false });
  replaceRoof(props, 'obs', { type: 'dome', id: 'obs_roof', x: 39, z: 6.5, r: 4.9, hScale: 0.62, tex: 't_hab_roof', ring: '#9c6bff', collide: false });

  // hydroponics planters (raised soil beds)
  for (const [x0, z0, x1, z1] of [[25, 4, 26, 8], [31, 4, 32, 8], [27, 3, 30, 3]] as const) paint(g, x0, z0, x1, z1, 'o');
  // quarters bunk alcoves (low partitions on the camera side)
  paint(g, 37, 27, 38, 27, 'p');
  paint(g, 41, 27, 42, 27, 'p');

  // checkpoint gate cells (west side of the compound)
  const gate = [{ col: 46, row: 16 }, { col: 46, row: 17 }];

  // ── props ──
  const P_ = props;
  const bb = (x: number, z: number, sprite: string, radius = 0, extra: Partial<PropDef> = {}) => P_.push({ type: 'billboard', x, z, sprite, radius, ...extra } as PropDef);

  // comms tower: a tall mast behind the comms room, dish on top, blinking beacon
  P_.push({ type: 'cylinder', x: 5, z: 1.1, r: 0.55, h: 7.5, tex: 't_hab_wall', cap: 'cone', beacon: '#ff5a5f' });
  P_.push({ type: 'billboard', x: 5, z: 1.25, y: 5.2, sprite: 'prop_dish', radius: 0 });
  P_.push({ type: 'extrude', x: 8.6, z: 1.0, sprite: 'prop_antenna', depth: 2, radius: 0 });
  // comms interior
  bb(3, 3.2, 'prop_console', 0.35);
  bb(4.4, 3.2, 'prop_console', 0.35);
  bb(7.4, 3.2, 'prop_terminal', 0.35);
  bb(8.2, 6.0, 'prop_screen_wall');
  bb(2.4, 8.6, 'prop_crate', 0.35);
  bb(7.8, 8.6, 'prop_chair', 0.2);
  // mess hall interior: tables, chairs, the kitchen line
  for (const [x, z] of [[13.6, 5.6], [13.6, 8.0], [20.0, 7.6]] as const) {
    bb(x, z, 'prop_table', 0.6);
    bb(x - 0.8, z + 0.25, 'prop_chair', 0.15);
    bb(x + 0.8, z + 0.25, 'prop_chair', 0.15);
  }
  P_.push({ type: 'box', x: 17.5, z: 3.45, w: 4.6, d: 0.7, h: 0.95, top: '#c9cfdd', sides: '#8a93a8', front: 't_hab_wall', collide: true });
  bb(15.5, 3.3, 'prop_console', 0);
  bb(21.0, 3.4, 'prop_locker', 0.3);
  bb(12.4, 3.4, 'prop_plant_pot', 0.25);
  // hydroponics: plants on every bed
  for (const [x, z] of [[25.5, 4.6], [25.5, 6.6], [25.5, 8.3], [31.5, 4.6], [31.5, 6.6], [31.5, 8.3], [27.6, 3.4], [29.6, 3.4]] as const) bb(x, z, 'prop_hydro_plants', 0);
  bb(30.4, 8.8, 'prop_plant_pot', 0.25);
  bb(26.8, 9.0, 'prop_crate', 0.3);
  // observatory: the telescope (cylinder barrel on a pedestal) and star charts
  P_.push({ type: 'cylinder', x: P.telescope.x, z: P.telescope.z - 0.9, r: 0.45, h: 0.9, tex: '#5b6378', cap: 'flat' });
  P_.push({ type: 'cylinder', id: 'telescope_barrel', x: P.telescope.x, z: P.telescope.z - 1.0, y: 0.9, r: 0.3, h: 1.8, tex: '#d6dde9', top: '#2a2f45', cap: 'flat', collide: false });
  bb(36.4, 3.3, 'prop_screen_wall');
  bb(42.0, 3.4, 'prop_console', 0.3);
  bb(36.6, 8.6, 'prop_bench', 0.4);
  // arrival hall: suit lockers, the quartermaster's cage, arrivals board, benches
  for (const x of [13.4, 14.2, 15.0, 15.8]) bb(x, 22.3, 'prop_locker', 0.3);
  bb(17.6, 22.2, 'prop_screen_wall');
  P_.push({ type: 'box', x: 19.9, z: 22.4, w: 2.6, d: 0.6, h: 1.0, top: '#7f9446', sides: '#556b2f', front: 't_warning_stripe', collide: true });
  bb(19.0, 22.25, 'prop_crate', 0);
  bb(21.4, 22.3, 'prop_locker', 0.3);
  bb(15.0, 28.4, 'prop_bench', 0.45);
  bb(18.0, 28.4, 'prop_bench', 0.45);
  bb(13.4, 28.6, 'prop_plant_pot', 0.25);
  bb(21.4, 28.6, 'prop_plant_pot', 0.25);
  P_.push({ type: 'sign', x: 21.5, z: 27.3, tex: 't_warning_stripe', w: 0.9, h: 0.3 });
  // workshop: benches, robot carcasses, parts
  bb(26.4, 22.4, 'prop_console', 0.3);
  bb(27.8, 22.4, 'prop_terminal', 0.3);
  P_.push({ type: 'box', x: 32.2, z: 22.5, w: 2.4, d: 0.7, h: 0.9, top: '#9aa3b8', sides: '#5b6378', front: '#3a3f52', collide: true });
  bb(26.6, 27.4, 'prop_crate', 0.35);
  bb(27.4, 27.6, 'prop_barrel', 0.3);
  bb(33.3, 27.6, 'prop_cargo_stack', 0.6);
  bb(29.6, 26.8, 'prop_rubble', 0);
  // quarters: bunks and lockers
  for (const x of [37.4, 39.4, 41.6]) bb(x, 22.4, 'prop_bunk', 0.6);
  bb(42.6, 24.6, 'prop_locker', 0.3);
  bb(36.8, 25.2, 'prop_plant_pot', 0.25);
  bb(38.0, 27.25, 'prop_crate', 0);
  // hangar: crates, fuel barrels, the lift, a service console
  bb(48.2, 27.6, 'prop_cargo_stack', 0.6);
  bb(49.4, 27.4, 'prop_crate', 0.35);
  bb(62.6, 27.6, 'prop_barrel', 0.3);
  bb(63.2, 28.2, 'prop_barrel', 0.3);
  bb(47.8, 38.4, 'prop_lift', 0.6);
  bb(62.2, 38.2, 'prop_console', 0.3);
  for (let x = 48; x <= 63; x += 3) P_.push({ type: 'sign', x, z: 30.0, tex: 't_warning_stripe', w: 0.8, h: 0.12 });

  // pad: the jetway rails and pad lights
  P_.push({ type: 'box', x: 11, z: 24.85, w: 2, d: 0.12, h: 0.4, color: '#5b6378', collide: true });
  P_.push({ type: 'box', x: 11, z: 27.15, w: 2, d: 0.12, h: 0.4, color: '#5b6378', collide: true });
  for (const [x, z] of [[1.4, 21.4], [9.6, 21.4], [1.4, 35.6], [9.6, 35.6]] as const) P_.push({ type: 'lamp', x, z, h: 0.6, color: '#6fe6ff', light: false });

  // outdoor compound life: rovers, cargo, antennas, solar field, rocks, lamps
  bb(19.5, 13.2, 'prop_rover', 1.0);
  bb(41.4, 13.4, 'prop_rover', 1.0);
  bb(10.6, 18.8, 'prop_cargo_stack', 0.8);
  bb(11.8, 19.2, 'prop_crate', 0.4);
  bb(33.6, 19.0, 'prop_cargo_stack', 0.8);
  bb(34.8, 19.4, 'prop_barrel', 0.3);
  bb(22.0, 19.4, 'prop_crate', 0.4);
  bb(7.0, 19.0, 'prop_pylon', 0.3);
  bb(26.0, 33.6, 'prop_crate', 0.4);
  bb(27.0, 34.2, 'prop_crate', 0.4);
  bb(36.0, 34.0, 'prop_rover', 1.0);
  for (const x of [14, 16.5, 19, 21.5]) bb(x, 38.2, 'prop_solar', 0.8);
  P_.push({ type: 'extrude', x: 31.0, z: 37.6, sprite: 'prop_antenna', depth: 2, radius: 0.3 });
  P_.push({ type: 'extrude', x: 33.5, z: 38.6, sprite: 'prop_antenna', depth: 2, radius: 0.3 });
  bb(30.0, 39.6, 'prop_dish', 0.6);
  for (const [x, z, s] of [[1.6, 15.2, 'prop_rock_big_moon'], [43.5, 37.2, 'prop_rock_big_moon'], [24.6, 40.0, 'prop_rock_big_moon'], [10.5, 39.5, 'prop_rock_small_moon'], [34.4, 15.0, 'prop_rock_small_moon'], [8.8, 12.4, 'prop_rock_small_moon'], [44.4, 10.0, 'prop_rock_big_moon'], [44.0, 4.0, 'prop_rock_small_moon']] as const)
    bb(x, z, s, s.endsWith('big_moon') ? 0.8 : 0.3);
  // street lamps along the road (lights via the LightDirector)
  const lampSpots: [number, number][] = [[6.5, 15.4], [14.5, 15.4], [22.5, 15.4], [30.5, 15.4], [38.5, 15.4], [10.5, 18.4], [26.5, 18.4], [36.5, 18.4], [43.4, 19.4], [25.2, 30.6], [36.0, 30.6], [43.4, 30.6]];
  for (const [x, z] of lampSpots) {
    P_.push({ type: 'billboard', x, z, sprite: 'prop_streetlight_moon', radius: 0.2 });
    lights.push({ x, y: 2.6, z: z + 0.3, color: '#ffd7a0', intensity: 3.2, range: 7, tag: 'street' });
  }
  // flag by the hall
  bb(23.4, 21.2, 'prop_flag_spaceforce', 0.2);
  bb(24.8, 27.2, 'prop_sign_post', 0.15);

  // ── Station X compound ──
  const razor = { type: 'fence' as const, h: 1.4, razor: true, spacing: 1.6 };
  P_.push({ ...razor, points: [[46, 15.4], [46, 1.6], [64.6, 1.6], [64.6, 23.2], [46, 23.2], [46, 18.6]] });
  // inner wire coils along the front
  for (let x = 47; x <= 63; x += 2) P_.push({ type: 'extrude', x, z: 23.0, sprite: 'prop_razorwire', depth: 1, collide: false });
  for (let z = 3; z <= 14; z += 2) P_.push({ type: 'extrude', x: 45.85, z, sprite: 'prop_razorwire', depth: 1, rot: Math.PI / 2, collide: false });
  for (let z = 19.5; z <= 22; z += 2) P_.push({ type: 'extrude', x: 45.85, z, sprite: 'prop_razorwire', depth: 1, rot: Math.PI / 2, collide: false });
  for (const t of P.towers) P_.push({ type: 'billboard', x: t.x, z: t.z, sprite: 'prop_watchtower', radius: 0.8 });
  // the bunker itself (entered through its own scene)
  P_.push({
    type: 'building', x: 55.5, z: 8.5, w: 9, d: 7, h: 3.2, wall: 't_stationx_wall', roof: '#3a3d48', base: '#2a2c34',
    door: { side: 's', at: 0, w: 1.6, tex: 't_metal_door', light: '#ff5a5f' },
    windows: { tex: 't_stationx_wall_lamp', glow: 1.6, spacing: 2.6, sides: ['s', 'w', 'e'] }, roofDetail: true,
  });
  P_.push({ type: 'sign', x: 53.2, z: 12.6, tex: 't_warning_stripe', w: 1.0, h: 0.35 });
  P_.push({ type: 'sign', x: 57.8, z: 12.6, tex: 't_warning_stripe', w: 1.0, h: 0.35 });
  bb(50.2, 13.4, 'prop_barrel', 0.3);
  bb(50.9, 13.9, 'prop_barrel', 0.3);
  bb(60.6, 15.6, 'prop_crate', 0.4);
  bb(61.4, 16.2, 'prop_crate', 0.4);
  bb(58.8, 19.8, 'prop_rover', 1.0);
  // floodlights on masts (sodium): sprite when drawn, else a lamp
  const flood: [number, number][] = [[51.0, 15.2], [60.0, 15.2], [50.4, 4.0], [61.0, 4.0]];
  for (const [x, z] of flood) {
    if (o.hasSprite('prop_floodlight')) bb(x, z, 'prop_floodlight', 0.25);
    else P_.push({ type: 'lamp', x, z, h: 3.4, color: '#ffa040', light: false });
    lights.push({ x, y: 3.2, z: z + 0.5, color: '#ffa040', intensity: 4.2, range: 9, tag: 'sodium' });
  }
  // the checkpoint booth (sprite when drawn, else a box booth with a lit window)
  if (o.hasSprite('prop_checkpoint')) bb(44.4, 18.9, 'prop_checkpoint', 0.7);
  else {
    P_.push({ type: 'box', x: 44.3, z: 19.0, w: 1.5, d: 1.3, h: 2.2, sides: 't_stationx_wall', front: 't_stationx_wall_lamp', top: '#3a3d48', glow: 1.2 });
    P_.push({ type: 'box', x: 44.3, z: 19.0, w: 1.7, d: 1.5, h: 0.14, y: 2.2, color: '#2a2c34', collide: false });
  }
  P_.push({ type: 'sign', x: 43.0, z: 14.4, tex: 't_warning_stripe', w: 1.2, h: 0.4 });

  // ── the hangar door apron ──
  P_.push({ type: 'sign', x: 45.2, z: 30.3, tex: 't_warning_stripe', w: 1.0, h: 0.35 });

  // ── interior lights (LightDirector) ──
  const room = (x: number, z: number, color: string, intensity: number, range: number): void => {
    lights.push({ x, y: 2.2, z, color, intensity, range, tag: 'room', bias: 2 });
  };
  room(5, 6.4, '#6fe6ff', 3.4, 7);
  room(14.5, 6.5, '#ffd9a0', 3.6, 7);
  room(19.5, 5.5, '#ffb35c', 3.0, 6);
  room(26.5, 6.5, '#ffd0f4', 3.0, 6.5);
  room(31.0, 6.5, '#d8ffd8', 3.0, 6.5);
  room(39.0, 6.5, '#9c8bff', 3.0, 7);
  room(15.5, 25.5, '#e8f4ff', 3.8, 7.5);
  room(20.0, 24.0, '#f2f6ff', 2.6, 5);
  room(29.5, 25.0, '#ffb070', 3.6, 7.5);
  room(39.5, 25.0, '#ffe2a8', 3.0, 6.5);
  room(51.0, 31.0, '#ffe8c8', 4.2, 9);
  room(60.0, 31.0, '#ffe8c8', 4.2, 9);
  room(55.5, 37.0, '#ffb35c', 3.6, 9);

  // ── sky ──
  const bodies: NonNullable<NonNullable<MapDef['env']>['sky']>['bodies'] = [{ kind: 'earth', tex: 'sky_earth', x: 0.78, y: 0.2, size: 0.5, parallax: 0.003 }];
  if (o.deltaCentauri) bodies.push({ kind: 'moon', tex: 'sky_delta_centauri', x: 0.3, y: 0.1, size: 0.16, parallax: 0.006 });

  const def: MapDef = {
    id: 'nova',
    tiles: rows(g),
    legend: {
      '.': { tex: 't_moon_regolith', mat: 'soft' },
      d: { tex: 't_moon_regolith_dark', mat: 'soft' },
      x: { tex: 't_moon_crater', mat: 'soft' },
      P: { tex: 't_moon_pad', mat: 'metal' },
      Q: { tex: 't_moon_pad_plain', mat: 'metal' },
      R: { tex: 't_moon_pad_line', mat: 'metal' },
      m: { tex: 't_moon_metal', mat: 'metal' },
      '=': { tex: 't_moon_path', mat: 'hard' },
      c: { tex: 't_concrete', mat: 'hard' },
      '#': { tex: 't_hab_roof', side: 't_hab_wall_lit', h: 2.6, kind: 'wall' },
      N: { tex: 't_hab_roof', side: 't_int_wall', h: 2.6, kind: 'wall' },
      H: { tex: 't_hab_roof', side: 't_hab_wall', h: 3.4, kind: 'wall' },
      J: { tex: 't_hab_roof', side: 't_hab_wall_lit', h: 3.4, kind: 'wall' },
      _: { tex: 't_hab_roof', side: 't_hab_wall', h: 0.5, kind: 'wall' },
      p: { tex: '#c9cfdd', side: 't_int_wall', h: 0.5, kind: 'wall' },
      '%': { tex: 't_metal_floor', mat: 'metal', walk: false },
      i: { tex: 't_int_floor_lab', mat: 'hard' },
      k: { tex: 't_int_floor_tile', mat: 'hard' },
      l: { tex: 't_int_floor_lab', mat: 'hard' },
      o: { tex: 't_int_soil', side: '#6b4a2e', h: 0.35, kind: 'wall' },
      r: { tex: 't_int_floor_carpet', mat: 'soft' },
      f: { tex: 't_metal_floor', mat: 'metal' },
      h: { tex: 't_hangar_floor', mat: 'hard' },
    },
    bounds: { minX: -1, minZ: -4, maxX: W + 1, maxZ: H + 1 },
    spawns: {
      start: { x: P.hallJetway.x, z: P.hallJetway.z, facing: 'right' },
      airlock: { x: P.airlockOut.x, z: P.airlockOut.z, facing: 'right' },
      pad: { x: P.padSpawn.x, z: P.padSpawn.z, facing: 'right' },
      plaza: { x: 24, z: 16.5, facing: 'down' },
      stationx: { x: 55.5, z: 14.2, facing: 'down' },
      hangar: { x: 48.8, z: 37.0, facing: 'right' },
    },
    regions: built.filter((b) => b.spec.atmosphere).map((b) => ({ id: b.spec.id, rect: [b.spec.x0 + 1, b.spec.z0 + 1, b.spec.x1, b.spec.z1] as [number, number, number, number], flags: { atmosphere: true } })),
    props,
    lights: [],
    env: {
      sky: { top: '#010208', mid: '#03040c', bottom: '#0b0e1f', stars: 420, bodies },
      sun: { azimuth: -45, elevation: 24, color: '#f4f1ff', intensity: 3.0 },
      ambient: { sky: '#8a90b8', ground: '#2a2440', intensity: 0.7 },
      bloom: { strength: 0.95, radius: 0.5, threshold: 1.05 },
      tiltShift: 0.6,
      grade: { contrast: 1.08, saturation: 1.04, tint: '#f2f3ff', vignette: 0.45, grain: 0.025 },
      particles: [{ preset: 'dust', density: 0.5 }],
      camera: { distance: 16, pitch: 50 },
    },
    music: 'nova',
    ambience: 'base_hum',
  };
  if (o.mode === 'departure') {
    def.env!.sun = { azimuth: -60, elevation: 14, color: '#ffd2a8', intensity: 2.4 };
    def.env!.ambient = { sky: '#7a6f9a', ground: '#2a2030', intensity: 0.62 };
    def.env!.grade = { contrast: 1.1, saturation: 1.0, tint: '#ffe8d8', vignette: 0.5, grain: 0.03 };
  }
  return { def, built, lights, doors, gate };
}

function replaceRoof(props: PropDef[], buildingId: string, dome: PropDef): void {
  const i = props.findIndex((p) => (p as { id?: string }).id === `${buildingId}_roof`);
  if (i >= 0) props[i] = dome;
  else props.push(dome);
}
