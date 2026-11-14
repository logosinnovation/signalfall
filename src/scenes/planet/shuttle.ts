// The landing shuttle: a small pixel-art lander drawn in code (cream hull and teal livery like the Galactic Cruiser
// Series 3), extruded into a real 3D prop that casts a shadow. It drops in on its thrusters with dust (landing) and
// lifts off again (departure). Deterministic pixel art; cosmetic particles only.

import type * as THREE from 'three';
import type { PixelImage } from '../../contracts/art';
import type { Co, EmitterHandle, WorldScene } from '../../engine';
import { tween, ease } from '../../engine';

const W = 52, H = 30;

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

let cached: PixelImage | null = null;

/** Side view facing right, anchored bottom-centre when extruded. */
export function shuttleImage(): PixelImage {
  if (cached) return cached;
  const data = new Uint8ClampedArray(W * H * 4);
  const grid: (string | null)[] = new Array(W * H).fill(null);
  const set = (x: number, y: number, c: string): void => {
    if (x >= 0 && y >= 0 && x < W && y < H) grid[y * W + x] = c;
  };
  const hull = ['#f2ead6', '#e0d4b8', '#c7b896', '#9c8d6c'];
  const teal = ['#3fb8b0', '#2a8f8f', '#1d6266'];
  // hull body: a rounded wedge from x 6..47, y 7..22
  for (let x = 6; x <= 47; x++) {
    const t = (x - 6) / 41;
    const top = Math.round(12 - 5 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5) + (t > 0.82 ? (t - 0.82) * 30 : 0));
    const bot = Math.round(22 - (t > 0.86 ? (t - 0.86) * 28 : 0));
    for (let y = top; y <= bot; y++) {
      const shade = y - top < 2 ? 0 : y > bot - 3 ? 2 : 1;
      set(x, y, hull[shade]!);
    }
  }
  // teal livery stripe + pinstripe
  for (let x = 8; x <= 44; x++) {
    set(x, 16, teal[0]!);
    set(x, 17, teal[1]!);
    set(x, 18, teal[2]!);
  }
  for (let x = 10; x <= 42; x++) set(x, 19, '#d9b25a');
  // cockpit glass (front, upper)
  for (let x = 36; x <= 44; x++)
    for (let y = 9; y <= 13; y++) {
      if (y - 9 > (44 - x) * 0.9 + 3) continue;
      set(x, y, y <= 10 ? '#c8f8ff' : '#2fb7d6');
    }
  // portholes (amber)
  for (const px of [14, 20, 26, 32]) {
    set(px, 13, '#ffe2a8');
    set(px + 1, 13, '#ffb85c');
    set(px, 14, '#ffb85c');
    set(px + 1, 14, '#d9822b');
  }
  // dorsal fin + antenna
  for (let y = 3; y <= 9; y++) for (let x = 9; x <= 9 + (y - 3); x++) set(x, y, y < 5 ? hull[1]! : hull[2]!);
  set(20, 4, '#5b6378');
  set(20, 5, '#5b6378');
  set(20, 6, '#5b6378');
  set(20, 3, '#ff5a5f');
  // engine nacelle at the back
  for (let x = 0; x <= 7; x++)
    for (let y = 14; y <= 21; y++) set(x, y, y === 14 || y === 21 ? '#3a3f55' : x < 2 ? '#1b2448' : '#5b6378');
  for (let y = 16; y <= 19; y++) set(0, y, '#6fe6ff');
  // landing legs + skids
  for (const lx of [12, 38]) {
    for (let y = 23; y <= 27; y++) set(lx, y, '#5b6378');
    for (let x = lx - 3; x <= lx + 3; x++) set(x, 28, '#3a3f55');
  }
  // belly lamps
  set(24, 23, '#ffb85c');
  set(25, 23, '#ffb85c');
  // outline only below and at the sides (an extruded prop takes its top surface from each column's top pixel,
  // so the top edge keeps the lit hull colour)
  const filled = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H && grid[y * W + x] !== null;
  const out: (string | null)[] = grid.slice();
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (filled(x, y) || !filled(x, y - 1)) continue;
      if (y > 0 && grid[(y - 1) * W + x] && !['#3a3f55', '#5b6378'].includes(grid[(y - 1) * W + x]!)) out[y * W + x] = '#6b5a3c';
    }
  for (let i = 0; i < W * H; i++) {
    const c = out[i];
    if (!c) continue;
    const [r, g, b] = hex(c);
    data[i * 4] = r;
    data[i * 4 + 1] = g;
    data[i * 4 + 2] = b;
    data[i * 4 + 3] = 255;
  }
  cached = { w: W, h: H, data };
  return cached;
}

/** A landed (or landing) shuttle in a scene. */
export class Shuttle {
  readonly obj: THREE.Object3D;
  private thrusters: EmitterHandle[] = [];

  constructor(private scene: WorldScene, readonly x: number, readonly z: number, y = 0) {
    // the extruded image is centred on x and stands on the ground at its bottom row
    this.obj = scene.addProp({ type: 'extrude', image: shuttleImage(), x, z, y: 0, depth: 14, radius: 0, collide: false });
    this.obj.position.y = y;
  }

  get y(): number {
    return this.obj.position.y;
  }

  private startThrusters(): void {
    this.stopThrusters();
    const p = this.scene.particles;
    const o = this.obj;
    this.thrusters.push(
      p.emitter('embers', { rate: 40, at: () => ({ x: this.x - 1.2, y: o.position.y + 0.1, z: this.z }), radius: 0.25 }),
      p.emitter('embers', { rate: 40, at: () => ({ x: this.x + 1.0, y: o.position.y + 0.1, z: this.z }), radius: 0.25 }),
      p.emitter('smoke', { rate: 14, at: () => ({ x: this.x, y: Math.max(0.1, o.position.y - 0.2), z: this.z }), radius: 0.9 }),
    );
  }

  private stopThrusters(): void {
    for (const t of this.thrusters) t.stop();
    this.thrusters = [];
  }

  /** Descend from altitude to the pad with thrusters, ending in a dust ring and a thud. */
  *land(sec = 2.4): Co {
    const sc = this.scene;
    const y0 = Math.max(4, this.obj.position.y);
    this.startThrusters();
    sc.audio.sfx('thrusters', { volume: 0.8 });
    yield* tween(sec, (t) => {
      this.obj.position.y = y0 * (1 - t);
    }, ease.out);
    this.obj.position.y = 0;
    this.stopThrusters();
    sc.audio.sfx('landing', { volume: 0.9 });
    sc.camera.shake(0.18, 0.4);
    sc.particles.burst('puff', this.x, 0.2, this.z, 26, { radius: 2.2, speed: 2.4 });
    sc.particles.burst('dust', this.x, 0.3, this.z, 30, { radius: 2.6 });
  }

  /** Lift off and climb out of sight. */
  *liftOff(sec = 1.8): Co {
    const sc = this.scene;
    this.startThrusters();
    sc.audio.sfx('takeoff', { volume: 0.9 });
    sc.particles.burst('puff', this.x, 0.2, this.z, 22, { radius: 2, speed: 2 });
    sc.camera.shake(0.12, 0.6);
    yield* tween(sec, (t) => {
      this.obj.position.y = 12 * t * t;
    }, ease.in);
    this.stopThrusters();
  }

  dispose(): void {
    this.stopThrusters();
  }
}
