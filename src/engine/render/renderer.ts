// WebGL renderer + HD-2D post chain:
//   sky (screen-space) -> world (+ xray dither) -> crisp bloom -> tilt-shift (H, V) -> fused OutputPass + grade (ACES, sRGB, grade/vignette/grain).
// Owns engine-lifetime GPU objects (composer, sun + shadow map, point-light pool, particles, sky).
// Scene content goes under `world`; scenes dispose what they add (see disposeTree).

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { PixelImage } from '../../contracts/art';
import type { Quality } from '../core/settings';
import { DEFAULT_ENV, resolveEnv, type EnvDef, type ResolvedEnv } from './env';
import { Particles } from './particles';
import { GradeShader, OUTPUT_GRADE_FRAG, TiltShiftShader } from './post';
import { Sky } from './sky';
import { SPRITE_FLOOR } from './spritemat';
import { MAX_XRAY, XRAY_UNIFORMS, xrayPatchTree, xraySetColumn, type XrayTarget } from './xray';

export const MAX_POINT_LIGHTS = 8;

// maxPx caps the 3D drawing buffer on high-DPI screens (the UI canvas is separate and stays sharp). It only trims the
// device-pixel-ratio excess (never below 1 buffer px per CSS px), so a dpr-1 window renders exactly as before; a
// 1915x925 CSS window at dpr 2 (7.1M px) drops to ~2.8M on high, because the fill-rate cost of world + bloom +
// tilt-shift scales with pixels while the pixel art (one art pixel = several screen pixels) gains almost nothing.
const QUALITY: Record<Quality, { pr: number; shadow: number; bloom: boolean; tilt: boolean; grain: boolean; maxPx: number }> = {
  low: { pr: 1, shadow: 1024, bloom: false, tilt: false, grain: false, maxPx: 1920 * 1080 },
  medium: { pr: 1.5, shadow: 2048, bloom: true, tilt: true, grain: true, maxPx: 1920 * 1080 },
  high: { pr: 2, shadow: 2048, bloom: true, tilt: true, grain: true, maxPx: 2560 * 1440 },
};

export interface RenderStats {
  /** Draw calls of the last frame measured before post-processing (sky + shadow maps + world). */
  calls: number;
  /** Triangles of the last frame before post-processing. */
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  points: number;
  /** Draw calls spent in post-processing (bloom, tilt-shift, output, grade). */
  postCalls: number;
  /** All draw calls of the last frame (calls + postCalls). */
  frameCalls: number;
}

/**
 * Crisp bloom bright-pass: only the excess above the threshold blooms (soft knee), measured on the brightest channel
 * so saturated emissives glow like white ones, then soft-capped so large lit areas never wash out.
 */
const CRISP_HIGHPASS = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float luminosityThreshold;
uniform float smoothWidth;
uniform float sfCap;
varying vec2 vUv;
void main() {
  vec4 texel = texture2D(tDiffuse, vUv);
  float l = max(max(texel.r, texel.g), texel.b);
  float knee = max(smoothWidth, 1e-3);
  float s = clamp(l - luminosityThreshold + knee, 0.0, 2.0 * knee);
  float ex = max(s * s / (4.0 * knee), l - luminosityThreshold);
  vec3 c = texel.rgb * (ex / max(l, 1e-4));
  float m = max(max(c.r, c.g), c.b);
  c *= sfCap / (sfCap + m);
  gl_FragColor = vec4(c, 1.0);
}`;

/** Bloom mip weights (half-res .. 1/32-res). Tight: small emissive pixels get a close halo; wide: soft haze. */
const BLOOM_TIGHT = [1.0, 0.5, 0.2, 0.08, 0.03];
const BLOOM_WIDE = [1.0, 0.75, 0.5, 0.3, 0.15];
const BLOOM_LEGACY = [1.0, 0.8, 0.6, 0.4, 0.2];

interface BloomInternals {
  materialHighPassFilter: THREE.ShaderMaterial;
  highPassUniforms: Record<string, THREE.IUniform>;
  compositeMaterial: THREE.ShaderMaterial;
}

export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.5, 400);
  readonly sun = new THREE.DirectionalLight('#fff0d8', 2.6);
  readonly hemi = new THREE.HemisphereLight('#a8b8ff', '#3b2f4f', 0.9);
  readonly lights: THREE.PointLight[] = [];
  readonly world = new THREE.Group();
  readonly particles = new Particles();
  readonly sky: Sky;
  /** Camera target (shadow frustum + particles follow it). */
  readonly focus = new THREE.Vector3();
  env: ResolvedEnv = resolveEnv(undefined);
  quality: Quality;
  width = 1;
  height = 1;
  pixelRatio = 1;
  /** Global see-through occlusion switch (player setting `xray`); env.xray turns it off per scene. */
  xrayEnabled = true;
  /** Glow look: 'crisp' (default) or 'legacy' (the original wide Unreal bloom; for comparisons). */
  glowMode: 'crisp' | 'legacy' = 'crisp';
  /** Bloom soft cap (linear HDR units of excess brightness). Lower = less wash-out on big emissive areas. */
  bloomCap = 1.1;
  /**
   * Pixel budget of the 3D drawing buffer (width x height in device pixels) on high-DPI screens; it never lowers the
   * ratio below 1. null = the quality preset's budget (low/medium 1920x1080, high 2560x1440). Applies on the next
   * resize (engine.resize()).
   */
  maxPixels: number | null = null;

  private composer: EffectComposer;
  private skyPass: RenderPass;
  private mainPass: RenderPass;
  private bloom: UnrealBloomPass;
  private tiltH: ShaderPass;
  private tiltV: ShaderPass;
  private grade: ShaderPass;
  private lightUsed: boolean[] = [];
  private time = 0;
  private sunDir = new THREE.Vector3();
  private xrayTargets: XrayTarget[] = [];
  private xrayCount = 0;
  private legacyHighPass = '';
  private appliedGlow: 'crisp' | 'legacy' | '' = '';
  private statPre = { calls: 0, triangles: 0, points: 0 };
  private statAll = { calls: 0 };
  private tmpV = new THREE.Vector3();

  constructor(root: HTMLElement, quality: Quality, artTexture: (id: string) => PixelImage | null) {
    this.quality = quality;
    this.gl = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', alpha: false });
    this.canvas = this.gl.domElement;
    this.canvas.className = 'gl';
    root.appendChild(this.canvas);
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1;
    this.gl.outputColorSpace = THREE.SRGBColorSpace;
    this.gl.setClearColor('#05060b', 1);

    this.sky = new Sky(artTexture);
    this.scene.background = null;
    this.scene.add(this.hemi);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.025;
    this.sun.shadow.radius = 2.5;
    this.scene.add(this.sun, this.sun.target);
    for (let i = 0; i < MAX_POINT_LIGHTS; i++) {
      const l = new THREE.PointLight('#ffffff', 0, 6, 2);
      l.position.set(0, -100, 0);
      this.lights.push(l);
      this.lightUsed.push(false);
      this.scene.add(l);
    }
    this.scene.add(this.world);
    this.scene.add(this.particles.group);

    this.composer = new EffectComposer(this.gl);
    this.skyPass = new RenderPass(this.sky.scene, this.sky.camera);
    this.mainPass = new RenderPass(this.scene, this.camera);
    this.mainPass.clear = false;
    this.mainPass.clearDepth = true;
    // draw-call stats are snapshotted right after the world pass (before post-processing)
    this.gl.info.autoReset = false;
    const mainRender = this.mainPass.render.bind(this.mainPass);
    this.mainPass.render = (...args: Parameters<RenderPass['render']>) => {
      mainRender(...args);
      const r = this.gl.info.render;
      this.statPre.calls = r.calls;
      this.statPre.triangles = r.triangles;
      this.statPre.points = r.points;
    };
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.45, 0.85);
    {
      const b = this.bloom as unknown as BloomInternals;
      this.legacyHighPass = b.materialHighPassFilter.fragmentShader;
      b.highPassUniforms.sfCap = { value: this.bloomCap };
    }
    this.tiltH = new ShaderPass(TiltShiftShader);
    this.tiltV = new ShaderPass(TiltShiftShader);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.skyPass);
    this.composer.addPass(this.mainPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.tiltH);
    this.composer.addPass(this.tiltV);
    // tone mapping + sRGB + grade run as one fused pass; the grade ShaderPass only holds the shared uniforms
    const out = new OutputPass();
    const ou = (out as unknown as { uniforms: Record<string, THREE.IUniform> }).uniforms;
    for (const [k, u] of Object.entries(this.grade.uniforms)) if (k !== 'tDiffuse') ou[k] = u;
    out.material.fragmentShader = OUTPUT_GRADE_FRAG;
    out.material.needsUpdate = true;
    this.grade.enabled = false;
    this.composer.addPass(out);
    this.composer.addPass(this.grade);
    this.applyQuality();
    this.setEnv(undefined);
  }

  setQuality(q: Quality): void {
    if (q === this.quality) return;
    this.quality = q;
    this.applyQuality();
    this.resize(this.width, this.height);
  }

  private applyQuality(): void {
    const q = QUALITY[this.quality];
    const size = q.shadow;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.applyPost();
  }

  private applyPost(): void {
    const q = QUALITY[this.quality];
    const e = this.env;
    this.bloom.enabled = q.bloom && e.bloom.strength > 0;
    this.tiltH.enabled = this.tiltV.enabled = q.tilt && e.tiltShift > 0;
    this.grade.uniforms.grain.value = q.grain ? e.grade.grain : 0;
  }

  /** Apply a scene environment (missing fields use defaults). */
  setEnv(def: EnvDef | undefined): void {
    const e = (this.env = resolveEnv(def));
    this.sky.set(e.sky);
    this.sun.color.set(e.sun.color);
    this.sun.intensity = e.sun.intensity;
    this.sun.castShadow = e.sun.shadows;
    const az = (e.sun.azimuth * Math.PI) / 180;
    const el = (Math.max(5, Math.min(89, e.sun.elevation)) * Math.PI) / 180;
    this.sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
    this.hemi.color.set(e.ambient.sky);
    this.hemi.groundColor.set(e.ambient.ground);
    this.hemi.intensity = e.ambient.intensity;
    this.scene.fog = e.fog ? new THREE.Fog(e.fog.color, e.fog.near, e.fog.far) : null;
    this.bloom.strength = e.bloom.strength;
    this.bloom.threshold = e.bloom.threshold;
    this.applyGlow();
    const g = this.grade.uniforms;
    g.exposure.value = e.grade.exposure;
    g.contrast.value = e.grade.contrast;
    g.saturation.value = e.grade.saturation;
    (g.tint.value as THREE.Color).set(e.grade.tint).convertLinearToSRGB();
    (g.lift.value as THREE.Color).set(e.grade.lift).convertLinearToSRGB();
    g.vignette.value = e.grade.vignette;
    this.tiltH.uniforms.focus.value = this.tiltV.uniforms.focus.value = e.tiltFocus;
    this.gl.toneMappingExposure = e.exposure;
    SPRITE_FLOOR.value = e.spriteFloor;
    this.particles.setAmbient(e.particles);
    this.camera.fov = e.camera.fov;
    this.camera.updateProjectionMatrix();
    this.applyPost();
    this.updateTilt();
  }

  /** Bloom shaping: crisp (excess-only bright pass, soft cap, tight mips) or the legacy wide haze. */
  private applyGlow(): void {
    const b = this.bloom as unknown as BloomInternals;
    const f = b.compositeMaterial.uniforms.bloomFactors.value as number[];
    b.highPassUniforms.sfCap.value = this.bloomCap;
    if (this.glowMode === 'legacy') {
      if (this.appliedGlow !== 'legacy') {
        b.materialHighPassFilter.fragmentShader = this.legacyHighPass;
        b.materialHighPassFilter.needsUpdate = true;
      }
      b.highPassUniforms.smoothWidth.value = 0.01;
      for (let i = 0; i < f.length; i++) f[i] = BLOOM_LEGACY[i];
      this.bloom.radius = this.env.bloom.radius;
    } else {
      if (this.appliedGlow !== 'crisp') {
        b.materialHighPassFilter.fragmentShader = CRISP_HIGHPASS;
        b.materialHighPassFilter.needsUpdate = true;
      }
      b.highPassUniforms.smoothWidth.value = 0.35;
      // env radius 0..1 blends tight -> wide halo (0.5, the usual scene value, stays mostly tight)
      const k = Math.max(0, Math.min(1, this.env.bloom.radius)) * 0.6;
      for (let i = 0; i < f.length; i++) f[i] = BLOOM_TIGHT[i] + (BLOOM_WIDE[i] - BLOOM_TIGHT[i]) * k;
      this.bloom.radius = 0; // UnrealBloom's own radius lerp is replaced by the factors above
    }
    this.appliedGlow = this.glowMode;
  }

  /** Debug/profiling access to the post passes (toggle `.enabled`). Not for scene code. */
  debugPasses(): Record<'sky' | 'main' | 'bloom' | 'tiltH' | 'tiltV' | 'grade', { enabled: boolean }> {
    return { sky: this.skyPass, main: this.mainPass, bloom: this.bloom, tiltH: this.tiltH, tiltV: this.tiltV, grade: this.grade };
  }

  /** Switch the glow look at runtime ('legacy' exists for before/after comparisons). */
  setGlowMode(mode: 'crisp' | 'legacy'): void {
    this.glowMode = mode;
    this.applyGlow();
  }

  /**
   * Characters to keep visible through walls this frame: feet positions + body heights. WorldScene calls this every
   * frame for the party; other scenes may call it too (an empty list turns the effect off). Cleared by reset().
   */
  setXrayTargets(list: readonly XrayTarget[], count = list.length): void {
    const n = Math.min(MAX_XRAY, count, list.length);
    for (let i = 0; i < n; i++) {
      const t = this.xrayTargets[i] ?? (this.xrayTargets[i] = { x: 0, y: 0, z: 0, h: 1.5 });
      t.x = list[i].x;
      t.y = list[i].y;
      t.z = list[i].z;
      t.h = list[i].h ?? 1.5;
    }
    this.xrayCount = n;
  }

  private updateXray(): void {
    const x = this.env.xray;
    const u = XRAY_UNIFORMS;
    if (!this.xrayEnabled || !x.enabled || this.xrayCount === 0 || x.strength <= 0) {
      u.uXrN.value = 0;
      return;
    }
    xrayPatchTree(this.world);
    const w = this.width * this.pixelRatio, h = this.height * this.pixelRatio;
    const v = this.tmpV;
    let n = 0;
    for (let i = 0; i < this.xrayCount; i++) {
      const t = this.xrayTargets[i];
      const cy = t.y + (t.h ?? 1.5) * 0.5;
      v.set(t.x, cy, t.z).project(this.camera);
      if (v.z > 1 || v.z < -1) continue;
      const sx = ((v.x + 1) / 2) * w, sy = ((v.y + 1) / 2) * h;
      v.set(t.x + x.radius, cy, t.z).project(this.camera);
      const rx = Math.abs(((v.x + 1) / 2) * w - sx);
      if (!(rx > 0.5)) continue;
      // feet line on screen: geometry drawn below it can never cover the character (it is in front of the feet)
      v.set(t.x, t.y, t.z).project(this.camera);
      const fy = ((v.y + 1) / 2) * h;
      xraySetColumn(u.uXrC.value, n, sx, sy, rx, rx * x.aspect);
      xraySetColumn(u.uXrP.value, n, t.x, t.y + x.minHeight, t.z, fy - rx * 0.15);
      n++;
    }
    u.uXrN.value = n;
    u.uXrS.value = Math.max(0, Math.min(1, x.strength));
    u.uXrCell.value = Math.max(1, Math.round(this.pixelRatio * 2));
  }

  /** Reset to the default environment and free all point lights (between scenes). */
  reset(): void {
    this.xrayCount = 0;
    this.setEnv(undefined);
    for (let i = 0; i < this.lights.length; i++) this.releaseLight(this.lights[i]);
    this.particles.clear();
  }

  resize(cssW: number, cssH: number): void {
    this.width = Math.max(1, Math.floor(cssW));
    this.height = Math.max(1, Math.floor(cssH));
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    let pr = Math.min(dpr, QUALITY[this.quality].pr);
    const budget = Math.max(320 * 180, this.maxPixels ?? QUALITY[this.quality].maxPx);
    const css = this.width * this.height;
    // the budget trims device-pixel-ratio excess only: it never renders below one buffer pixel per CSS pixel
    if (pr > 1 && css * pr * pr > budget) pr = Math.max(1, Math.floor(Math.sqrt(budget / css) * 16) / 16);
    this.pixelRatio = pr;
    this.gl.setPixelRatio(this.pixelRatio);
    this.gl.setSize(this.width, this.height, true);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(this.width, this.height);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.grade.uniforms.aspect.value = this.camera.aspect;
    this.particles.setScale(this.height * this.pixelRatio, this.camera.fov);
    this.updateTilt();
  }

  private updateTilt(): void {
    const s = this.env.tiltShift;
    const w = this.width * this.pixelRatio, h = this.height * this.pixelRatio;
    const px = 3.2 * s * (h / 1080 + 0.5);
    (this.tiltH.uniforms.dir.value as THREE.Vector2).set(1 / w, 0);
    (this.tiltV.uniforms.dir.value as THREE.Vector2).set(0, 1 / h);
    this.tiltH.uniforms.amount.value = px;
    this.tiltV.uniforms.amount.value = px;
  }

  // ---------- point light pool ----------
  /** Borrow a point light (null when all 8 are in use). Release it on scene exit (reset() does this). */
  allocLight(x: number, y: number, z: number, color: string, intensity: number, range: number): THREE.PointLight | null {
    const i = this.lightUsed.indexOf(false);
    if (i < 0) return null;
    this.lightUsed[i] = true;
    const l = this.lights[i];
    l.position.set(x, y, z);
    l.color.set(color);
    l.intensity = intensity;
    l.distance = range;
    l.decay = 2;
    return l;
  }

  releaseLight(l: THREE.PointLight): void {
    const i = this.lights.indexOf(l);
    if (i < 0) return;
    this.lightUsed[i] = false;
    l.intensity = 0;
    l.position.set(0, -100, 0);
  }

  get freeLights(): number {
    return this.lightUsed.filter((u) => !u).length;
  }

  // ---------- frame ----------
  render(dt: number): void {
    this.time += dt;
    const f = this.focus;
    // shadow frustum follows the camera target, snapped to shadow texels to avoid shimmer
    const half = Math.max(10, this.env.camera.distance * 0.95);
    const cam = this.sun.shadow.camera;
    if (cam.right !== half) {
      cam.left = -half;
      cam.right = half;
      cam.top = half;
      cam.bottom = -half;
      cam.near = 1;
      cam.far = 140;
      cam.updateProjectionMatrix();
    }
    const texel = (half * 2) / this.sun.shadow.mapSize.x;
    const right = new THREE.Vector3().crossVectors(this.sunDir, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(right, this.sunDir).normalize();
    const pr = Math.round(f.dot(right) / texel) * texel - f.dot(right);
    const pu = Math.round(f.dot(up) / texel) * texel - f.dot(up);
    const tgt = f.clone().addScaledVector(right, pr).addScaledVector(up, pu);
    this.sun.target.position.copy(tgt);
    this.sun.position.copy(tgt).addScaledVector(this.sunDir, 60);
    this.sun.target.updateMatrixWorld();
    this.particles.setFocus(f.x, f.z);
    this.particles.sync();
    this.sky.update(this.time, f.x, f.z, this.camera.aspect, this.pixelRatio);
    this.grade.uniforms.time.value = this.time;
    this.updateXray();
    this.gl.info.reset();
    this.statPre.calls = this.statPre.triangles = this.statPre.points = 0;
    this.composer.render(dt);
    this.statAll.calls = this.gl.info.render.calls;
  }

  /** World point -> CSS pixel coordinates. `behind` when the point is behind the camera. */
  project(x: number, y: number, z: number): { x: number; y: number; behind: boolean } {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height, behind: v.z > 1 };
  }

  stats(): RenderStats {
    const i = this.gl.info;
    return {
      calls: this.statPre.calls,
      triangles: this.statPre.triangles,
      geometries: i.memory.geometries,
      textures: i.memory.textures,
      programs: i.programs?.length ?? 0,
      points: this.statPre.points,
      postCalls: Math.max(0, this.statAll.calls - this.statPre.calls),
      frameCalls: this.statAll.calls,
    };
  }

  /** Default env (exported for scenes that want to extend it). */
  static get defaultEnv(): ResolvedEnv {
    return DEFAULT_ENV;
  }
}

/** Dispose every geometry/material/texture under `root` that is not flagged userData.shared. */
export function disposeTree(root: THREE.Object3D): void {
  const mats = new Set<THREE.Material>();
  const geos = new Set<THREE.BufferGeometry>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry && !m.geometry.userData.shared) geos.add(m.geometry);
    const mm = m.material as THREE.Material | THREE.Material[] | undefined;
    if (mm) for (const x of Array.isArray(mm) ? mm : [mm]) if (!x.userData.shared) mats.add(x);
    const cd = (o as THREE.Mesh).customDepthMaterial;
    if (cd && !cd.userData.shared) mats.add(cd);
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
  });
  for (const g of geos) g.dispose();
  for (const m of mats) {
    for (const v of Object.values(m)) {
      if (v instanceof THREE.Texture && !v.userData.shared) v.dispose();
    }
    m.dispose();
  }
  root.removeFromParent();
}
