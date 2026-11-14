// Station X briefing room: tall concrete walls north and on the sides, a low wall on the camera (south) side with the
// yard entrance and the service lift to Hangar Nine. Rows of chairs (everyone sits facing the camera), the Colonel's
// lectern and the projector screen at the front (south-west), the projector on the back wall throwing its beam.

import type { MapDef, PropDef } from '@/engine';
import { grid, paint, rows } from '@/game/maputil';
import type { LightSource } from '../nova/kit';

export const W = 21;
export const H = 15;

export const SEAT = { x: 10.5, z: 6.4 };
export const CHAIRS: [number, number][] = [];
for (const z of [4.6, 6.4, 8.2]) for (const x of [6.5, 8.5, 10.5, 12.5, 14.5, 16.5]) CHAIRS.push([x, z]);

export const SX = {
  door: { x: 10.5, z: 13.4 },
  lift: { x: 17.0, z: 13.2 },
  strand: { x: 6.2, z: 10.9 },
  screen: { x: 3.4, z: 12.3 },
  projector: { x: 10.5, y: 2.9, z: 1.9 },
  guardDoor: { x: 13.0, z: 12.8 },
  guardLift: { x: 18.6, z: 12.0 },
  junoDoor: { x: 17.0, z: 12.6 },
};

export function buildStationXMap(): { def: MapDef; lights: LightSource[] } {
  const g = grid(W, H, 'c');
  paint(g, 0, 0, W - 1, 1, '#');
  paint(g, 0, 0, 0, H - 1, '#');
  paint(g, W - 1, 0, W - 1, H - 1, '#');
  paint(g, 1, H - 1, W - 2, H - 1, '_');
  paint(g, 9, H - 1, 11, H - 1, 'e'); // yard entrance (sealed behind you)
  paint(g, 16, H - 1, 17, H - 1, 'L'); // service lift doors
  paint(g, 2, 3, W - 3, 9, 'r'); // carpet under the seating
  paint(g, 1, 10, 8, 13, 's'); // stage strip at the front
  const props: PropDef[] = [];
  const bb = (x: number, z: number, sprite: string, radius = 0): void => void props.push({ type: 'billboard', x, z, sprite, radius });
  for (const [x, z] of CHAIRS) bb(x, z - 0.14, 'prop_chair', 0);
  bb(SX.screen.x, SX.screen.z, 'prop_projector_screen', 0.6);
  bb(SX.strand.x + 1.0, SX.strand.z + 0.4, 'prop_podium', 0.35);
  for (const x of [3, 5, 15.5, 17.5]) bb(x, 2.2, 'prop_console', 0.3);
  bb(10.5, 2.1, 'prop_screen_wall');
  bb(1.7, 5, 'prop_locker', 0.35);
  bb(1.7, 6, 'prop_locker', 0.35);
  bb(19.2, 5.5, 'prop_flag_spaceforce', 0.2);
  bb(19.2, 8.5, 'prop_banner_spaceforce', 0.2);
  bb(1.8, 8.6, 'prop_plant_pot', 0.25);
  // the projector on the back wall
  props.push({ type: 'box', x: SX.projector.x, z: SX.projector.z, y: 2.6, w: 0.8, d: 0.6, h: 0.45, color: '#2a2c34', front: '#6fe6ff', glow: 1.2, collide: false });
  // the service lift frame and the entrance doors (low camera-side walls stay readable)
  props.push({ type: 'box', id: 'lift_door', x: 17, z: 14.5, w: 2, d: 0.3, h: 0.5, front: 't_metal_door', sides: '#5b6378', top: '#ffb35c', glow: 0.6, collide: false });
  props.push({ type: 'sign', x: 17, z: 14.2, tex: 't_warning_stripe', w: 1.6, h: 0.2 });
  const lights: LightSource[] = [
    { x: 6, y: 2.6, z: 5, color: '#ffd9a8', intensity: 3.2, range: 8, tag: 'room' },
    { x: 15, y: 2.6, z: 5, color: '#ffd9a8', intensity: 3.2, range: 8, tag: 'room' },
    { x: 10.5, y: 2.6, z: 11, color: '#ffb35c', intensity: 3.0, range: 8, tag: 'room' },
    { x: 17, y: 2.0, z: 13.4, color: '#ffb35c', intensity: 2.4, range: 4, tag: 'lift' },
    { x: SX.screen.x, y: 1.6, z: SX.screen.z - 0.8, color: '#6fe6ff', intensity: 0.6, range: 6, tag: 'screen' },
    { x: 10.5, y: 2.6, z: 2.6, color: '#ff5a5f', intensity: 1.2, range: 5, tag: 'red' },
  ];
  const def: MapDef = {
    id: 'stationx',
    tiles: rows(g),
    legend: {
      '#': { tex: 't_concrete', side: 't_stationx_wall', h: 3, kind: 'wall' },
      _: { tex: 't_concrete', side: 't_stationx_wall', h: 0.5, kind: 'wall' },
      e: { tex: 't_metal_floor', side: 't_metal_door', h: 0.5, kind: 'wall' },
      L: { tex: 't_hangar_floor_line', mat: 'metal', walk: false },
      c: { tex: 't_concrete', mat: 'hard' },
      r: { tex: 't_int_floor_carpet', mat: 'soft' },
      s: { tex: 't_metal_floor', mat: 'metal' },
    },
    bounds: { minX: -1, minZ: -2, maxX: W + 1, maxZ: H + 1 },
    spawns: { start: { x: SX.door.x, z: SX.door.z - 0.4, facing: 'up' }, hangar: { x: SX.lift.x, z: SX.lift.z - 0.6, facing: 'down' } },
    props,
    lights: [],
    env: {
      sky: { top: '#05060b', mid: '#05060b', bottom: '#0b0e1f', stars: 0 },
      sun: { azimuth: -40, elevation: 55, color: '#ffc58a', intensity: 0.9 },
      ambient: { sky: '#ffb070', ground: '#2a1f2a', intensity: 0.7 },
      bloom: { strength: 0.95, threshold: 1.0, radius: 0.5 },
      tiltShift: 0.5,
      grade: { tint: '#fff0e0', contrast: 1.14, saturation: 0.98, vignette: 0.6, grain: 0.035 },
      particles: [{ preset: 'dust', density: 0.3 }],
      camera: { distance: 14, pitch: 52 },
    },
    music: 'stationx',
    ambience: 'base_hum',
  };
  return { def, lights };
}
