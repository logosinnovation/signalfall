// Screen-space sky drawn before the world: vertical gradient, twinkling star field, optional nebula and big
// far "sky bodies" (Earth over the Moon, ringed planets, suns). Bodies are procedural pixel art unless the env
// names an art texture. The camera only translates, so a screen-space backdrop with slight parallax is correct.

import * as THREE from 'three';
import type { PixelImage } from '../../contracts/art';
import { RNG } from '../core/rng';
import { flipRows, makeDataTexture } from './textures';

export type SkyBodyKind = 'earth' | 'planet' | 'ringed' | 'moon' | 'sun';

export interface SkyBody {
  kind: SkyBodyKind;
  /** Screen position, 0..1 (x from the left, y from the top). */
  x: number;
  y: number;
  /** Diameter as a fraction of the screen height. */
  size: number;
  /** Main / secondary colors for planet, ringed, moon, sun. */
  color?: string;
  color2?: string;
  seed?: number;
  /** Use an art texture instead of procedural art. */
  tex?: string;
  /** Screen-space drift per world unit of camera motion (default 0.004). */
  parallax?: number;
  /** Ring tilt for 'ringed' (default 0.32). */
  ringTilt?: number;
}

export interface SkyDef {
  /** Gradient colors from the top of the screen to the bottom. */
  top?: string;
  mid?: string;
  bottom?: string;
  /** Star count (0 = none). */
  stars?: number;
  bodies?: SkyBody[];
  nebula?: { color: string; color2?: string; strength?: number; seed?: number } | null;
}

const GRAD_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const GRAD_FS = `
uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cBot;
varying vec2 vUv;
void main(){
  float t = vUv.y;
  vec3 c = t > 0.5 ? mix(cMid, cTop, (t - 0.5) * 2.0) : mix(cBot, cMid, t * 2.0);
  gl_FragColor = vec4(c, 1.0);
}`;

const STAR_VS = `
attribute float size; attribute float phase; attribute vec3 color;
uniform float time; uniform vec2 offset; uniform float pr;
varying vec3 vColor; varying float vA;
void main(){
  vec2 p = position.xy + offset * position.z;
  p = mod(p + 1.0, 2.0) - 1.0;
  gl_Position = vec4(p, 0.0, 1.0);
  gl_PointSize = size * pr;
  vColor = color;
  vA = 0.55 + 0.45 * sin(time * (0.7 + phase) + phase * 17.0);
}`;
const STAR_FS = `varying vec3 vColor; varying float vA; void main(){ gl_FragColor = vec4(vColor * vA, 1.0); }`;

const QUAD_VS = `varying vec2 vUv; uniform vec4 rect; void main(){ vUv = uv; gl_Position = vec4(rect.xy + position.xy * rect.zw, 0.0, 1.0); }`;
const QUAD_FS = `uniform sampler2D map; uniform float gain; uniform float alpha; varying vec2 vUv;
void main(){ vec4 c = texture2D(map, vUv); if (c.a < 0.5) discard; gl_FragColor = vec4(c.rgb * gain, alpha); }`;
const NEB_FS = `uniform sampler2D map; uniform float alpha; varying vec2 vUv;
void main(){ vec4 c = texture2D(map, vUv); gl_FragColor = vec4(c.rgb * c.a * alpha, 1.0); }`;

interface BodyMesh {
  def: SkyBody;
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  aspect: number;
}

export class Sky {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private grad: THREE.ShaderMaterial;
  private starGeo = new THREE.BufferGeometry();
  private starMat: THREE.ShaderMaterial;
  private stars: THREE.Points;
  private quadGeo = new THREE.PlaneGeometry(2, 2);
  private bodies: BodyMesh[] = [];
  private bodyTex = new Map<string, THREE.DataTexture>();
  private nebula: THREE.Mesh | null = null;
  private nebulaMat: THREE.ShaderMaterial | null = null;
  private nebTex = new Map<string, THREE.DataTexture>();
  private starCount = -1;

  constructor(private artTexture: (id: string) => PixelImage | null) {
    this.grad = new THREE.ShaderMaterial({
      uniforms: { cTop: { value: new THREE.Color() }, cMid: { value: new THREE.Color() }, cBot: { value: new THREE.Color() } },
      vertexShader: GRAD_VS,
      fragmentShader: GRAD_FS,
      depthWrite: false,
      depthTest: false,
    });
    const bg = new THREE.Mesh(this.quadGeo, this.grad);
    bg.frustumCulled = false;
    bg.renderOrder = -10;
    this.scene.add(bg);
    this.starMat = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, offset: { value: new THREE.Vector2() }, pr: { value: 1 } },
      vertexShader: STAR_VS,
      fragmentShader: STAR_FS,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      transparent: true,
    });
    this.stars = new THREE.Points(this.starGeo, this.starMat);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -8;
    this.scene.add(this.stars);
  }

  set(def: SkyDef): void {
    (this.grad.uniforms.cTop.value as THREE.Color).set(def.top ?? '#05060f');
    (this.grad.uniforms.cMid.value as THREE.Color).set(def.mid ?? def.top ?? '#0b0e1f');
    (this.grad.uniforms.cBot.value as THREE.Color).set(def.bottom ?? '#141a33');
    this.setStars(def.stars ?? 0);
    for (const b of this.bodies) {
      this.scene.remove(b.mesh);
      b.mat.dispose();
    }
    this.bodies = [];
    for (const body of def.bodies ?? []) this.addBody(body);
    if (this.nebula) {
      this.scene.remove(this.nebula);
      this.nebulaMat?.dispose();
      this.nebula = null;
    }
    if (def.nebula) {
      const key = JSON.stringify(def.nebula);
      let tex = this.nebTex.get(key);
      if (!tex) {
        const img = paintNebula(def.nebula.color, def.nebula.color2 ?? def.nebula.color, def.nebula.seed ?? 7);
        tex = makeDataTexture(flipRows(img), img.w, img.h, false);
        tex.magFilter = tex.minFilter = THREE.LinearFilter;
        this.nebTex.set(key, tex);
      }
      this.nebulaMat = new THREE.ShaderMaterial({
        uniforms: { map: { value: tex }, alpha: { value: def.nebula.strength ?? 0.6 }, rect: { value: new THREE.Vector4(0, 0, 1, 1) } },
        vertexShader: QUAD_VS,
        fragmentShader: NEB_FS,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        transparent: true,
      });
      this.nebula = new THREE.Mesh(this.quadGeo, this.nebulaMat);
      this.nebula.frustumCulled = false;
      this.nebula.renderOrder = -9;
      this.scene.add(this.nebula);
    }
  }

  private setStars(n: number): void {
    if (n === this.starCount) return;
    this.starCount = n;
    const rng = new RNG(0x5747a5);
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const phase = new Float32Array(n);
    const tints = [[1, 1, 1], [0.75, 0.85, 1], [1, 0.9, 0.7], [0.8, 1, 1]];
    for (let i = 0; i < n; i++) {
      pos[i * 3] = rng.range(-1, 1);
      pos[i * 3 + 1] = rng.range(-1, 1);
      pos[i * 3 + 2] = rng.range(0.3, 1);
      const t = rng.pick(tints);
      const b = rng.range(0.35, 1);
      col.set([t[0] * b, t[1] * b, t[2] * b], i * 3);
      size[i] = rng.chance(0.08) ? 3 : rng.chance(0.3) ? 2 : 1;
      phase[i] = rng.range(0, 3);
    }
    this.starGeo.dispose();
    this.starGeo = new THREE.BufferGeometry();
    this.starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.starGeo.setAttribute('size', new THREE.BufferAttribute(size, 1));
    this.starGeo.setAttribute('phase', new THREE.BufferAttribute(phase, 1));
    this.stars.geometry = this.starGeo;
    this.stars.visible = n > 0;
  }

  private addBody(def: SkyBody): void {
    const key = JSON.stringify({ k: def.kind, c: def.color, c2: def.color2, s: def.seed, t: def.tex, r: def.ringTilt, sz: def.size > 0.3 });
    let tex = this.bodyTex.get(key);
    if (!tex) {
      let img: PixelImage | null = def.tex ? this.artTexture(def.tex) : null;
      if (!img) img = paintBody(def);
      tex = makeDataTexture(flipRows(img), img.w, img.h, false);
      this.bodyTex.set(key, tex);
    }
    const img = tex.image as { width: number; height: number };
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        map: { value: tex },
        gain: { value: def.kind === 'sun' ? 3.5 : 1.0 },
        alpha: { value: 1 },
        rect: { value: new THREE.Vector4() },
      },
      vertexShader: QUAD_VS,
      fragmentShader: QUAD_FS,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.quadGeo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = -7;
    this.scene.add(mesh);
    this.bodies.push({ def, mesh, mat, aspect: img.width / img.height });
  }

  /** Per-frame update. camX/camZ = camera target in world units; aspect = width/height. */
  update(time: number, camX: number, camZ: number, aspect: number, pixelRatio: number): void {
    this.starMat.uniforms.time.value = time;
    (this.starMat.uniforms.offset.value as THREE.Vector2).set(-camX * 0.0015, camZ * 0.0015);
    this.starMat.uniforms.pr.value = pixelRatio;
    for (const b of this.bodies) {
      const p = b.def.parallax ?? 0.004;
      const hgt = b.def.size * 2; // NDC height
      const wdt = (hgt * b.aspect) / aspect;
      const cx = (b.def.x - camX * p) * 2 - 1;
      const cy = 1 - (b.def.y + camZ * p * 0.5) * 2;
      (b.mat.uniforms.rect.value as THREE.Vector4).set(cx, cy, wdt / 2, hgt / 2);
    }
  }

  dispose(): void {
    for (const t of this.bodyTex.values()) t.dispose();
    for (const t of this.nebTex.values()) t.dispose();
    this.bodyTex.clear();
    this.nebTex.clear();
  }
}

// ---------------- procedural sky-body pixel art ----------------

function hex(c: string): [number, number, number] {
  const col = new THREE.Color(c);
  return [Math.round(col.r * 255), Math.round(col.g * 255), Math.round(col.b * 255)];
}
function mixc(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function shade(c: [number, number, number], k: number): [number, number, number] {
  return [c[0] * k, c[1] * k, c[2] * k];
}

/** Smooth value noise on a 3D point (deterministic). */
function vnoise(x: number, y: number, z: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const s = (t: number) => t * t * (3 - 2 * t);
  const h = (a: number, b: number, c: number) => {
    let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 2147483647) + Math.imul(seed, 982451653);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const u = s(xf), v = s(yf), w = s(zf);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(
    l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v),
    w,
  );
}
function fbm(x: number, y: number, z: number, seed: number, oct = 4): number {
  let a = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    a += vnoise(x * f, y * f, z * f, seed + i * 31) * amp;
    f *= 2;
    amp *= 0.5;
  }
  return a;
}

function paintBody(def: SkyBody): PixelImage {
  const R = def.size > 0.3 ? 46 : 30;
  const ringed = def.kind === 'ringed';
  const W = ringed ? R * 4 + 8 : R * 2 + 8;
  const H = R * 2 + 8;
  const data = new Uint8ClampedArray(W * H * 4);
  const cx = W / 2, cy = H / 2;
  const seed = def.seed ?? 3;
  const put = (x: number, y: number, c: [number, number, number]) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4;
    data[i] = c[0];
    data[i + 1] = c[1];
    data[i + 2] = c[2];
    data[i + 3] = 255;
  };
  const L = [-0.55, -0.45, 0.7];
  const ll = Math.hypot(L[0], L[1], L[2]);
  const lx = L[0] / ll, ly = L[1] / ll, lz = L[2] / ll;
  const tilt = def.ringTilt ?? 0.32;
  const ringIn = R * 1.35, ringOut = R * 1.95;
  const c1 = hex(def.color ?? (def.kind === 'moon' ? '#a5a2b3' : def.kind === 'sun' ? '#ffe2a8' : '#d9822b'));
  const c2 = hex(def.color2 ?? (def.kind === 'moon' ? '#6c6980' : def.kind === 'sun' ? '#ffb85c' : '#ffc08a'));
  const ringPx = (x: number, y: number, front: boolean) => {
    const dx = x + 0.5 - cx, dy = (y + 0.5 - cy) / tilt;
    const r = Math.hypot(dx, dy);
    if (r < ringIn || r > ringOut) return;
    const isFront = dy > 0;
    if (isFront !== front) return;
    const band = Math.floor(((r - ringIn) / (ringOut - ringIn)) * 6);
    if (band === 3) return; // gap
    const k = [0.8, 0.95, 1.0, 0, 0.75, 0.6][band];
    put(x, y, shade(mixc(c1, c2, 0.5), k * (front ? 1 : 0.7)));
  };
  if (ringed) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) ringPx(x, y, false);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const nx = (x + 0.5 - cx) / R, ny = (y + 0.5 - cy) / R;
      const r2 = nx * nx + ny * ny;
      if (def.kind === 'earth' && r2 > 1 && r2 < 1.12) {
        const lit = -nx * 0.7 - ny * 0.7 > -0.3;
        if (lit) put(x, y, r2 < 1.05 ? [111, 230, 255] : [47, 120, 170]);
        continue;
      }
      if (r2 > 1) continue;
      const nz = Math.sqrt(1 - r2);
      const dot = nx * lx + ny * ly + nz * lz;
      const lq = dot < -0.05 ? 0 : dot < 0.25 ? 1 : dot < 0.6 ? 2 : 3; // quantized light
      let c: [number, number, number];
      if (def.kind === 'earth') {
        const n = fbm(nx * 2.2 + 5, ny * 2.2, nz * 2.2, seed, 5);
        const cloud = fbm(nx * 3 + 11, ny * 6, nz * 3, seed + 99, 4);
        const ocean = [[8, 24, 64], [16, 52, 120], [26, 98, 170], [70, 160, 220]] as [number, number, number][];
        const land = [[22, 50, 30], [45, 96, 48], [98, 150, 70], [190, 182, 120]] as [number, number, number][];
        const desert = [[60, 42, 24], [130, 96, 50], [190, 150, 90], [230, 200, 140]] as [number, number, number][];
        if (Math.abs(ny) > 0.86) c = shade([235, 242, 255], [0.35, 0.65, 0.85, 1][lq]);
        else if (n > 0.53) c = (n > 0.62 && Math.abs(ny) < 0.35 ? desert : land)[lq];
        else c = ocean[lq];
        if (cloud > 0.58 && lq > 0) c = mixc(c, [240, 246, 255], lq === 1 ? 0.45 : 0.85);
        if (lq === 0 && n > 0.55 && fbm(nx * 30, ny * 30, nz * 30, seed + 5, 1) > 0.78) c = [255, 190, 90]; // city lights
      } else if (def.kind === 'moon') {
        const n = fbm(nx * 3, ny * 3, nz * 3, seed, 4);
        const crater = fbm(nx * 7 + 3, ny * 7, nz * 7, seed + 17, 2);
        c = mixc(c1, c2, n > 0.5 ? 0.6 : 0.15);
        if (crater > 0.62) c = shade(c, 0.78);
        c = shade(c, [0.25, 0.55, 0.8, 1][lq]);
      } else if (def.kind === 'sun') {
        const n = fbm(nx * 4, ny * 4, nz * 4, seed, 3);
        c = mixc(c2, c1, Math.min(1, nz * 1.2 + (n - 0.5) * 0.5));
      } else {
        const band = Math.sin(ny * 9 + fbm(nx * 2, ny * 5, nz * 2, seed, 3) * 4);
        c = band > 0.35 ? c1 : band > -0.2 ? mixc(c1, c2, 0.5) : c2;
        c = shade(c, [0.3, 0.6, 0.85, 1.05][lq]);
      }
      put(x, y, [Math.min(255, c[0]), Math.min(255, c[1]), Math.min(255, c[2])]);
    }
  if (ringed) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) ringPx(x, y, true);
  return { w: W, h: H, data };
}

function paintNebula(color: string, color2: string, seed: number): PixelImage {
  const W = 128, H = 72;
  const a = hex(color), b = hex(color2);
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const n = fbm(x / 28, y / 20, 0.5, seed, 5);
      const m = fbm(x / 14 + 9, y / 10, 2.5, seed + 3, 3);
      const k = Math.max(0, n - 0.42) * 2.4;
      const c = mixc(a, b, m);
      const i = (y * W + x) * 4;
      data[i] = c[0];
      data[i + 1] = c[1];
      data[i + 2] = c[2];
      data[i + 3] = Math.min(255, k * 255);
    }
  return { w: W, h: H, data };
}
