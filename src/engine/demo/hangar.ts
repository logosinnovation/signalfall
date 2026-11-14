// Demo scene 2: a small warm-lit hangar interior (cutaway: no south wall). Return pads go back to the plaza
// with an iris or a pixel-dissolve transition.

import type { Co } from '../core/script';
import { banner, say } from '../cutscene';
import type { Engine } from '../engine';
import type { MapDef } from '../world/map';
import { WorldScene } from '../world/worldscene';
import { demoState, PLAYER_SUIT } from './state';

const HANGAR: MapDef = {
  id: 'demo_hangar',
  tiles: [
    '################',
    '#ffffffffffffff#',
    '#ffffffffffffff#',
    '#ffffffffffffff#',
    '#ffffffffffffff#',
    '#ffffffffffffff#',
    '#ffffffffffffff#',
    '#ffffffffffffff#',
    'ffffffffffffffff',
  ],
  legend: {
    '#': { tex: 'demo_roof', side: 'demo_wall_in', h: 2.5, kind: 'wall' },
    f: { tex: 'demo_hangar_floor', side: 'demo_wall_in', mat: 'metal' },
  },
  spawns: { start: { x: 8, z: 7, facing: 'up' } },
  props: [
    { type: 'box', x: 3, z: 2.4, w: 1.6, d: 1.2, h: 1, tex: 'demo_crate_tex' },
    { type: 'box', x: 3.2, z: 2.4, w: 1, d: 0.8, h: 0.7, y: 1, tex: 'demo_crate_tex' },
    { type: 'box', x: 4.8, z: 2.2, w: 1, d: 1, h: 1, tex: 'demo_crate_tex' },
    { type: 'box', x: 12.5, z: 2.6, w: 2.2, d: 1.4, h: 0.9, tex: 'demo_panel', top: 'demo_path' },
    { type: 'cylinder', x: 9, z: 3.2, r: 0.9, h: 1.2, tex: 'demo_panel', cap: 'cone', top: '#ff8a3d' },
    { type: 'lamp', x: 2, z: 5, color: '#ffb85c', h: 2 },
    { type: 'lamp', x: 14, z: 5, color: '#ffb85c', h: 2 },
    { type: 'box', x: 5, z: 7.6, w: 1, d: 1, h: 0.06, tex: 'demo_path_glow', collide: false, cast: false },
    { type: 'box', x: 11, z: 7.6, w: 1, d: 1, h: 0.06, tex: 'demo_path_glow', collide: false, cast: false },
  ],
  env: {
    sky: { top: '#0b0e1f', mid: '#0b0e1f', bottom: '#141a33', stars: 0 },
    sun: { azimuth: -30, elevation: 55, color: '#ffd9a8', intensity: 1.6 },
    ambient: { sky: '#ffcf9a', ground: '#3b2f4f', intensity: 0.9 },
    bloom: { strength: 0.9, threshold: 1.0 },
    tiltShift: 0.5,
    grade: { tint: '#fff1e0', saturation: 1.08, vignette: 0.5 },
    particles: [{ preset: 'dust', density: 0.3 }],
    camera: { distance: 14, pitch: 52 },
  },
  music: 'ship',
  ambience: 'ship_hum',
};

export class HangarScene extends WorldScene {
  constructor(engine: Engine) {
    super(engine, 'demo_hangar');
  }

  protected override setup(): void {
    demoState.hangarVisits++;
    this.loadMap(HANGAR);
    this.spawnPlayer({ sprite: { character: PLAYER_SUIT } });
    this.spawnRobot({ sprite: 'demo_drone', name: 'Pixel' });
    this.addNpc({
      id: 'mechanic', sprite: 'demo_treadbot', x: 11, z: 4.5, behavior: { type: 'wander', radius: 1.5 }, name: 'Mech-7',
      talk: () => say({ name: 'Mech-7', voice: 'robot', pitch: 1.2, color: '#ff8a3d' }, ['Bay pressurized. Visitor count: ' + demoState.hangarVisits + '.', 'Please do not lick the shuttle.']),
    });
    this.addInteractable({ id: 'pad_iris', x: 5, z: 7.6, label: 'Return (iris)', radius: 0.9, handler: () => this.back('iris') });
    this.addInteractable({ id: 'pad_dissolve', x: 11, z: 7.6, label: 'Return (dissolve)', radius: 0.9, handler: () => this.back('dissolve') });
    this.run(this.arrive());
  }

  private *arrive(): Co {
    yield 0.2;
    yield* banner('Hangar 2', 'Pressurized');
  }

  private *back(kind: 'iris' | 'dissolve'): Co {
    this.engine.goto('demo_plaza', { from: 'hangar' }, kind);
    yield 1;
  }
}
