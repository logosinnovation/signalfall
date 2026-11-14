// Pixel-square particles (sizes in texels at 16 px per unit, so they match sprite pixels). One pooled system for
// normal-blended particles and one for additive glow (sparks, embers, sparkles bloom). Simulation is cosmetic
// (fxRandom) but advances in fixed ticks so step(n) moves it too.

import * as THREE from 'three';
import { fxRandom } from '../core/rng';

export type ParticlePreset =
  | 'dust' | 'puff' | 'sparks' | 'smoke' | 'snow' | 'embers' | 'rain' | 'sparkles' | 'glitch'
  | 'sand' | 'spores' | 'ash' | 'clouds';

interface PresetDef {
  additive: boolean;
  life: [number, number];
  speed: [number, number];
  /** Initial velocity direction bias (x, y, z) added to a random spread. */
  dir: [number, number, number];
  spread: number;
  gravity: number;
  drag: number;
  /** Size in texels (1 texel = 1/16 unit). */
  size: [number, number];
  grow: number;
  colors: string[];
  alpha: number;
  fadeIn: number;
  /** Brightness multiplier (>1 blooms). */
  gain: number;
  flicker: boolean;
  /** Ambient: spawn rate per second inside the box around the focus. */
  ambientRate: number;
  /** Ambient spawn height range. */
  ambientY: [number, number];
}

const P: Record<ParticlePreset, PresetDef> = {
  dust: { additive: false, life: [3, 6], speed: [0.05, 0.25], dir: [0.15, 0.05, -0.05], spread: 1, gravity: 0, drag: 0.2, size: [1, 1], grow: 0, colors: ['#c3c0ce', '#a5a2b3', '#d6dde9'], alpha: 0.55, fadeIn: 0.8, gain: 1.2, flicker: false, ambientRate: 22, ambientY: [0.1, 2.5] },
  puff: { additive: false, life: [0.3, 0.55], speed: [0.4, 1.0], dir: [0, 0.6, 0], spread: 1, gravity: -0.5, drag: 3, size: [1, 2], grow: 2.5, colors: ['#a5a2b3', '#c3c0ce', '#8d8a9c'], alpha: 0.85, fadeIn: 0, gain: 1, flicker: false, ambientRate: 0, ambientY: [0, 0] },
  sparks: { additive: true, life: [0.25, 0.6], speed: [2.5, 5], dir: [0, 2.2, 0], spread: 1, gravity: 9, drag: 0.5, size: [1, 1], grow: 0, colors: ['#ffe2a8', '#ffb85c', '#ff8a3d'], alpha: 1, fadeIn: 0, gain: 3, flicker: true, ambientRate: 0, ambientY: [0, 0] },
  smoke: { additive: false, life: [1.2, 2.2], speed: [0.2, 0.5], dir: [0.1, 0.9, 0], spread: 0.6, gravity: -0.2, drag: 0.8, size: [2, 3], grow: 3, colors: ['#5b6378', '#7a849c', '#3a3f55'], alpha: 0.6, fadeIn: 0.2, gain: 1, flicker: false, ambientRate: 0, ambientY: [0, 0] },
  snow: { additive: false, life: [4, 7], speed: [0.1, 0.3], dir: [0.3, -0.7, 0.1], spread: 0.6, gravity: 0, drag: 0, size: [1, 1], grow: 0, colors: ['#f2f5fb', '#d6dde9'], alpha: 0.9, fadeIn: 0.3, gain: 1.3, flicker: false, ambientRate: 70, ambientY: [3, 6] },
  embers: { additive: true, life: [1.5, 3], speed: [0.2, 0.6], dir: [0.1, 0.8, 0], spread: 0.8, gravity: -0.3, drag: 0.4, size: [1, 1], grow: 0, colors: ['#ff8a3d', '#ffb85c', '#c4531e'], alpha: 1, fadeIn: 0.2, gain: 3.2, flicker: true, ambientRate: 18, ambientY: [0, 1] },
  rain: { additive: false, life: [0.5, 0.8], speed: [9, 11], dir: [0.4, -10, 0.6], spread: 0.05, gravity: 0, drag: 0, size: [1, 1], grow: 0, colors: ['#a9b4c9', '#c8f8ff'], alpha: 0.6, fadeIn: 0, gain: 1.1, flicker: false, ambientRate: 260, ambientY: [5, 7] },
  sparkles: { additive: true, life: [0.4, 0.9], speed: [0.3, 1], dir: [0, 0.6, 0], spread: 1, gravity: 0, drag: 1.5, size: [1, 1], grow: 0, colors: ['#c8f8ff', '#6fe6ff', '#ffffff'], alpha: 1, fadeIn: 0.1, gain: 3, flicker: true, ambientRate: 0, ambientY: [0, 0] },
  // blowing grains skimming the ground (deserts, dust storms)
  sand: { additive: false, life: [0.9, 1.8], speed: [1.6, 3.2], dir: [1, 0.06, 0.25], spread: 0.25, gravity: 0.4, drag: 0.1, size: [1, 1], grow: 0, colors: ['#e0b77a', '#c9955a', '#f0d29a'], alpha: 0.75, fadeIn: 0.15, gain: 1.15, flicker: false, ambientRate: 70, ambientY: [0.05, 1.3] },
  // glowing motes drifting up (jungles, fungal caves)
  spores: { additive: true, life: [4, 7], speed: [0.08, 0.25], dir: [0.1, 0.5, 0.05], spread: 1, gravity: -0.05, drag: 0.3, size: [1, 1], grow: 0, colors: ['#a6e07a', '#6fe6ff', '#d8ff9a'], alpha: 0.9, fadeIn: 1, gain: 1.8, flicker: false, ambientRate: 14, ambientY: [0.2, 2.6] },
  // grey flakes settling slowly (volcanic, burnt worlds)
  ash: { additive: false, life: [4, 7], speed: [0.12, 0.35], dir: [0.25, -0.5, 0.1], spread: 0.5, gravity: 0, drag: 0.05, size: [1, 1], grow: 0, colors: ['#7a7480', '#5b5660', '#9c96a2'], alpha: 0.8, fadeIn: 0.6, gain: 1, flicker: false, ambientRate: 45, ambientY: [2.5, 5.5] },
  // big soft cloud puffs drifting below the platform (gas giants: pair with env.voidColor)
  clouds: { additive: false, life: [6, 10], speed: [0.2, 0.45], dir: [1, 0, 0.12], spread: 0.15, gravity: 0, drag: 0, size: [7, 11], grow: 5, colors: ['#e8d6c0', '#d2b8a0', '#f4ece2'], alpha: 0.32, fadeIn: 2, gain: 1, flicker: false, ambientRate: 7, ambientY: [-2.8, -0.9] },
  glitch: { additive: true, life: [0.08, 0.25], speed: [0, 0.2], dir: [0, 0, 0], spread: 1, gravity: 0, drag: 0, size: [1, 3], grow: 0, colors: ['#ff4fd8', '#c2187f', '#6fe6ff'], alpha: 1, fadeIn: 0, gain: 2.2, flicker: true, ambientRate: 0, ambientY: [0, 0] },
};

export const PARTICLE_PRESETS = Object.keys(P) as ParticlePreset[];

const VS = `
attribute vec4 rgba;
attribute float size;
uniform float scale;
varying vec4 vC;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(1.0, size * scale / -mv.z);
  vC = rgba;
}`;
const FS = `varying vec4 vC; void main() { if (vC.a < 0.01) discard; gl_FragColor = vC; }`;
const FS_ADD = `varying vec4 vC; void main() { gl_FragColor = vec4(vC.rgb * vC.a, 1.0); }`;

class Pool {
  readonly max: number;
  n = 0;
  pos: Float32Array;
  vel: Float32Array;
  life: Float32Array;
  age: Float32Array;
  size0: Float32Array;
  col: Float32Array;
  preset: Uint8Array;
  geo: THREE.BufferGeometry;
  posAttr: THREE.BufferAttribute;
  rgbaAttr: THREE.BufferAttribute;
  sizeAttr: THREE.BufferAttribute;
  points: THREE.Points;
  mat: THREE.ShaderMaterial;

  constructor(max: number, additive: boolean) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.age = new Float32Array(max);
    this.size0 = new Float32Array(max);
    this.col = new Float32Array(max * 3);
    this.preset = new Uint8Array(max);
    this.geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.rgbaAttr = new THREE.BufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr = new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.posAttr);
    this.geo.setAttribute('rgba', this.rgbaAttr);
    this.geo.setAttribute('size', this.sizeAttr);
    this.geo.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 500 } },
      vertexShader: VS,
      fragmentShader: additive ? FS_ADD : FS,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }
}

export interface EmitterOpts {
  /** Particles per second. */
  rate: number;
  /** Position source (re-read every tick) or a fixed point. */
  at: { x: number; y: number; z: number } | (() => { x: number; y: number; z: number } | null);
  /** Random spawn radius around the point. */
  radius?: number;
  /** Optional lifetime in seconds (default: until stopped). */
  duration?: number;
  color?: string;
}

export interface EmitterHandle {
  stop(): void;
  readonly alive: boolean;
}

interface Emitter {
  preset: ParticlePreset;
  opts: EmitterOpts;
  acc: number;
  t: number;
  alive: boolean;
}

const PRESET_IDS = PARTICLE_PRESETS;
const tmpC = new THREE.Color();

export class Particles {
  readonly group = new THREE.Group();
  private normal = new Pool(3000, false);
  private add = new Pool(1500, true);
  private emitters: Emitter[] = [];
  private ambient: { preset: ParticlePreset; acc: number; density: number }[] = [];
  private focus = { x: 0, z: 0 };
  /** Half extents of the ambient spawn box around the focus. */
  ambientBox = { x: 11, z: 9 };

  constructor() {
    this.group.add(this.normal.points, this.add.points);
  }

  /** Projection scale so `size` texels map to world size: renderer height / (2 tan(fov/2)). */
  setScale(viewportHeightPx: number, fovDeg: number): void {
    const s = viewportHeightPx / (2 * Math.tan(((fovDeg * Math.PI) / 180) / 2)) / 16;
    this.normal.mat.uniforms.scale.value = s;
    this.add.mat.uniforms.scale.value = s;
  }

  setFocus(x: number, z: number): void {
    this.focus.x = x;
    this.focus.z = z;
  }

  /** Ambient presets spawned around the focus (dust, snow, rain, embers). density multiplies the rate. */
  setAmbient(list: (ParticlePreset | { preset: ParticlePreset; density?: number })[]): void {
    this.ambient = list.map((p) =>
      typeof p === 'string' ? { preset: p, acc: 0, density: 1 } : { preset: p.preset, acc: 0, density: p.density ?? 1 },
    );
  }

  /** One-shot burst. */
  burst(preset: ParticlePreset, x: number, y: number, z: number, count = 8, opts: { radius?: number; color?: string; speed?: number } = {}): void {
    if (!P[preset]) {
      console.warn(`[particles] unknown preset "${preset}"`);
      return;
    }
    for (let i = 0; i < count; i++) {
      const r = opts.radius ?? 0.1;
      this.spawn(preset, x + (fxRandom() - 0.5) * 2 * r, y + fxRandom() * r * 0.5, z + (fxRandom() - 0.5) * 2 * r, opts.color, opts.speed);
    }
  }

  emitter(preset: ParticlePreset, opts: EmitterOpts): EmitterHandle {
    const e: Emitter = { preset, opts, acc: 0, t: 0, alive: true };
    this.emitters.push(e);
    return {
      stop: () => {
        e.alive = false;
      },
      get alive() {
        return e.alive;
      },
    };
  }

  private spawn(preset: ParticlePreset, x: number, y: number, z: number, color?: string, speedMul = 1): void {
    const d = P[preset];
    const pool = d.additive ? this.add : this.normal;
    if (pool.n >= pool.max) return;
    const i = pool.n++;
    pool.pos[i * 3] = x;
    pool.pos[i * 3 + 1] = y;
    pool.pos[i * 3 + 2] = z;
    const sp = (d.speed[0] + fxRandom() * (d.speed[1] - d.speed[0])) * speedMul;
    let vx = (fxRandom() - 0.5) * 2 * d.spread, vy = (fxRandom() - 0.5) * 2 * d.spread, vz = (fxRandom() - 0.5) * 2 * d.spread;
    vx += d.dir[0];
    vy += d.dir[1];
    vz += d.dir[2];
    const l = Math.hypot(vx, vy, vz) || 1;
    pool.vel[i * 3] = (vx / l) * sp;
    pool.vel[i * 3 + 1] = (vy / l) * sp;
    pool.vel[i * 3 + 2] = (vz / l) * sp;
    pool.life[i] = d.life[0] + fxRandom() * (d.life[1] - d.life[0]);
    pool.age[i] = 0;
    pool.size0[i] = Math.round(d.size[0] + fxRandom() * (d.size[1] - d.size[0]));
    tmpC.set(color ?? d.colors[Math.floor(fxRandom() * d.colors.length)]);
    pool.col[i * 3] = tmpC.r * d.gain;
    pool.col[i * 3 + 1] = tmpC.g * d.gain;
    pool.col[i * 3 + 2] = tmpC.b * d.gain;
    pool.preset[i] = PRESET_IDS.indexOf(preset);
  }

  tick(dt: number): void {
    for (const a of this.ambient) {
      const d = P[a.preset];
      a.acc += d.ambientRate * a.density * dt;
      while (a.acc >= 1) {
        a.acc -= 1;
        this.spawn(
          a.preset,
          this.focus.x + (fxRandom() - 0.5) * 2 * this.ambientBox.x,
          d.ambientY[0] + fxRandom() * (d.ambientY[1] - d.ambientY[0]),
          this.focus.z + (fxRandom() - 0.5) * 2 * this.ambientBox.z,
        );
      }
    }
    for (const e of this.emitters) {
      if (!e.alive) continue;
      e.t += dt;
      if (e.opts.duration !== undefined && e.t > e.opts.duration) {
        e.alive = false;
        continue;
      }
      const at = typeof e.opts.at === 'function' ? e.opts.at() : e.opts.at;
      if (!at) continue;
      e.acc += e.opts.rate * dt;
      const r = e.opts.radius ?? 0.15;
      while (e.acc >= 1) {
        e.acc -= 1;
        this.spawn(e.preset, at.x + (fxRandom() - 0.5) * 2 * r, at.y + (fxRandom() - 0.5) * r, at.z + (fxRandom() - 0.5) * 2 * r, e.opts.color);
      }
    }
    if (this.emitters.some((e) => !e.alive)) this.emitters = this.emitters.filter((e) => e.alive);
    this.step(this.normal, dt);
    this.step(this.add, dt);
  }

  private step(p: Pool, dt: number): void {
    let i = 0;
    while (i < p.n) {
      p.age[i] += dt;
      if (p.age[i] >= p.life[i]) {
        const last = --p.n;
        if (i !== last) {
          p.pos.copyWithin(i * 3, last * 3, last * 3 + 3);
          p.vel.copyWithin(i * 3, last * 3, last * 3 + 3);
          p.col.copyWithin(i * 3, last * 3, last * 3 + 3);
          p.life[i] = p.life[last];
          p.age[i] = p.age[last];
          p.size0[i] = p.size0[last];
          p.preset[i] = p.preset[last];
        }
        continue;
      }
      const d = P[PRESET_IDS[p.preset[i]]];
      const k = Math.max(0, 1 - d.drag * dt);
      p.vel[i * 3] *= k;
      p.vel[i * 3 + 1] = p.vel[i * 3 + 1] * k - d.gravity * dt;
      p.vel[i * 3 + 2] *= k;
      p.pos[i * 3] += p.vel[i * 3] * dt;
      p.pos[i * 3 + 1] += p.vel[i * 3 + 1] * dt;
      p.pos[i * 3 + 2] += p.vel[i * 3 + 2] * dt;
      i++;
    }
  }

  /** Upload buffers (call once per rendered frame). */
  sync(): void {
    this.upload(this.normal);
    this.upload(this.add);
  }

  private upload(p: Pool): void {
    const pos = p.posAttr.array as Float32Array;
    const rgba = p.rgbaAttr.array as Float32Array;
    const size = p.sizeAttr.array as Float32Array;
    for (let i = 0; i < p.n; i++) {
      const d = P[PRESET_IDS[p.preset[i]]];
      const t = p.age[i] / p.life[i];
      let a = d.alpha * (1 - t);
      if (d.fadeIn > 0 && p.age[i] < d.fadeIn) a *= p.age[i] / d.fadeIn;
      if (d.flicker && fxRandom() < 0.25) a *= 0.3;
      pos[i * 3] = p.pos[i * 3];
      pos[i * 3 + 1] = p.pos[i * 3 + 1];
      pos[i * 3 + 2] = p.pos[i * 3 + 2];
      rgba[i * 4] = p.col[i * 3];
      rgba[i * 4 + 1] = p.col[i * 3 + 1];
      rgba[i * 4 + 2] = p.col[i * 3 + 2];
      rgba[i * 4 + 3] = a;
      size[i] = Math.round(p.size0[i] + d.grow * t);
    }
    p.geo.setDrawRange(0, p.n);
    p.posAttr.needsUpdate = true;
    p.rgbaAttr.needsUpdate = true;
    p.sizeAttr.needsUpdate = true;
  }

  /** Remove every particle, emitter and ambient preset (scene change). */
  clear(): void {
    this.normal.n = 0;
    this.add.n = 0;
    this.emitters = [];
    this.ambient = [];
    this.sync();
  }

  get count(): number {
    return this.normal.n + this.add.n;
  }
}
