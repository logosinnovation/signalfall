// Props: boxes, buildings, domes, cylinders/towers, billboards, extruded sprites, fences/razor wire, signs and
// light posts. Static props are merged by material (textured faces use world-space UVs at 16 px per unit) or
// instanced when repeated (billboards, extruded sprites). Collision shapes are reported to the caller.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PixelImage } from '../../contracts/art';
import type { Renderer } from '../render/renderer';
import { createSpriteMaterial } from '../render/spritemat';
import type { TextureBank, TileTex } from '../render/textures';

export type Side = 'n' | 's' | 'e' | 'w';

interface Base {
  /**
   * Optional id. Map props with an id are built unmerged in their own group (scene.props.get(id) / scene.prop(id)),
   * positioned at the prop's (x, 0, z), so scenes can hide, show, move or remove them (setPropVisible, removeProp).
   */
  id?: string;
  /** Build unmerged and removable even without an id (doors, gates, toggled consoles). */
  dynamic?: boolean;
  /** Force merging an id'd prop into the static batch (cheaper; then only its position marker is findable). */
  merge?: boolean;
  /** Add collision (default true for solid props, false for billboards without a radius). */
  collide?: boolean;
  /** Cast shadows (default true). */
  cast?: boolean;
}

/** Axis-aligned box centered on (x, z), resting on y (default 0). */
export interface BoxProp extends Base {
  type: 'box';
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  y?: number;
  /** Texture for every face, or per face. */
  tex?: string;
  top?: string;
  sides?: string;
  front?: string;
  color?: string;
  /** Emissive strength (uses the texture's glow mask, or the whole face color). */
  glow?: number;
}

export interface BuildingProp extends Base {
  type: 'building';
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  wall: string;
  roof?: string;
  /** Slab color/texture strip at the base. */
  base?: string;
  door?: { side?: Side; at?: number; w?: number; h?: number; tex?: string; color?: string; light?: string };
  windows?: { tex?: string; color?: string; glow?: number; y?: number; h?: number; spacing?: number; width?: number; strip?: boolean; sides?: Side[] };
  /** Rooftop details (vents, antenna) drawn from a small seeded set. */
  roofDetail?: boolean;
}

export interface DomeProp extends Base {
  type: 'dome';
  x: number;
  z: number;
  r: number;
  /** Vertical squash (1 = hemisphere). */
  hScale?: number;
  tex?: string;
  color?: string;
  /** Emissive ring of windows at the base. */
  ring?: string;
}

export interface CylinderProp extends Base {
  type: 'cylinder';
  x: number;
  z: number;
  r: number;
  h: number;
  y?: number;
  tex?: string;
  top?: string;
  color?: string;
  segments?: number;
  cap?: 'flat' | 'cone' | 'none';
  /** Glowing beacon on top (color). */
  beacon?: string;
}

export interface BillboardProp extends Base {
  type: 'billboard';
  x: number;
  z: number;
  sprite: string;
  /** Frame index in the sheet (default: first frame of idle_down). */
  frame?: number;
  y?: number;
  /** Collision radius (0 = none). */
  radius?: number;
}

export interface ExtrudeProp extends Base {
  type: 'extrude';
  x: number;
  z: number;
  /** Sprite id (frame 0 of idle_down) or texture id. */
  sprite?: string;
  texture?: string;
  image?: PixelImage;
  frame?: number;
  /** Thickness in pixels (default 2). */
  depth?: number;
  y?: number;
  /** Rotation about Y in radians (0 = facing the camera). */
  rot?: number;
  radius?: number;
}

export interface FenceProp extends Base {
  type: 'fence';
  points: [number, number][];
  h?: number;
  /** Post color/texture. */
  post?: string;
  wire?: string;
  strands?: number;
  razor?: boolean;
  spacing?: number;
  closed?: boolean;
}

export interface LampProp extends Base {
  type: 'lamp';
  x: number;
  z: number;
  h?: number;
  color?: string;
  intensity?: number;
  range?: number;
  /** Allocate a real point light (default true; falls back to glow only when the pool is full). */
  light?: boolean;
}

export interface SignProp extends Base {
  type: 'sign';
  x: number;
  z: number;
  /** Panel texture or color, on two posts. */
  tex?: string;
  color?: string;
  w?: number;
  h?: number;
  glow?: number;
}

export type PropDef = BoxProp | BuildingProp | DomeProp | CylinderProp | BillboardProp | ExtrudeProp | FenceProp | LampProp | SignProp;

export interface CollisionBox {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  /** Top height (flying actors above it pass). */
  h: number;
}
export interface CollisionSeg {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  r: number;
  h: number;
}

export interface PropBuildResult {
  group: THREE.Group;
  boxes: CollisionBox[];
  segs: CollisionSeg[];
  lights: THREE.PointLight[];
  /** Objects for props that had an id. */
  byId: Map<string, THREE.Object3D>;
  /** Multi-frame idle animations (billboards / extruded sprites); tick them with tickPropAnims. */
  anims: PropAnim[];
}

/** A frame-animated prop (all instances of one sprite share the frame). */
export interface PropAnim {
  /** Object that owns the animation; the animation stops once it is detached from the scene. */
  obj: THREE.Object3D;
  frames: number[];
  fps: number;
  loop: boolean;
  current: number;
  apply(frameIndex: number): void;
}

/** Advance prop animations to time t (seconds). Drops animations whose object left the scene. */
export function tickPropAnims(anims: PropAnim[], t: number): void {
  for (let i = anims.length - 1; i >= 0; i--) {
    const a = anims[i];
    if (!a.obj.parent) {
      anims.splice(i, 1);
      continue;
    }
    const n = a.frames.length;
    let k = Math.floor(t * a.fps);
    k = a.loop ? k % n : Math.min(n - 1, k);
    if (k !== a.current) {
      a.current = k;
      try {
        a.apply(k);
      } catch (e) {
        console.warn('[props] animation frame failed', e);
        anims.splice(i, 1);
      }
    }
  }
}

/** Does this prop get its own unmerged group (id or dynamic, unless merge is forced)? */
export function isDynamicProp(p: PropDef): boolean {
  return !p.merge && (!!p.dynamic || !!p.id);
}

/** Pivot of a prop for its own group (x, z; fences use their first point). */
export function propPivot(p: PropDef): { x: number; z: number } {
  if (p.type === 'fence') return { x: p.points[0]?.[0] ?? 0, z: p.points[0]?.[1] ?? 0 };
  return { x: p.x, z: p.z };
}

const isColor = (s: string | undefined): s is string => !!s && s.startsWith('#');

/** Per-material geometry collector for static merging. */
class Merger {
  private parts = new Map<string, { geos: THREE.BufferGeometry[]; mat: () => THREE.Material; cast: boolean }>();
  add(key: string, geo: THREE.BufferGeometry, mat: () => THREE.Material, cast = true): void {
    const k = `${key}|${cast ? 1 : 0}`;
    let p = this.parts.get(k);
    if (!p) this.parts.set(k, (p = { geos: [], mat, cast }));
    p.geos.push(geo.index ? geo : geo);
  }
  build(group: THREE.Group): void {
    for (const [k, p] of this.parts) {
      const geos = p.geos.map((g) => (g.index ? g.toNonIndexed() : g));
      for (const g of p.geos) g.dispose();
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) {
        console.warn(`[props] merge failed for ${k}`);
        continue;
      }
      const mesh = new THREE.Mesh(merged, p.mat());
      mesh.castShadow = p.cast;
      mesh.receiveShadow = true;
      mesh.name = `props:${k}`;
      group.add(mesh);
    }
  }
}

/** Scale a box geometry's UVs to world units (16 px per unit) for a texture of tw×th px. */
function boxWorldUV(g: THREE.BufferGeometry, w: number, h: number, d: number, tw: number, th: number): void {
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z; 4 verts per face
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  const tu = tw / 16, tv = th / 16;
  for (let f = 0; f < 6; f++)
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, (uv.getX(k) * dims[f][0]) / tu, (uv.getY(k) * dims[f][1]) / tv);
    }
  uv.needsUpdate = true;
}

/** Keep only some faces of a BoxGeometry (by face index) as a new non-indexed geometry. */
function boxFaces(src: THREE.BufferGeometry, faces: number[]): THREE.BufferGeometry {
  const idx = src.index!;
  const keep: number[] = [];
  for (const f of faces) for (let i = 0; i < 6; i++) keep.push(idx.getX(f * 6 + i));
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const a = src.getAttribute(name) as THREE.BufferAttribute;
    const out = new Float32Array(keep.length * a.itemSize);
    keep.forEach((vi, j) => {
      for (let c = 0; c < a.itemSize; c++) out[j * a.itemSize + c] = a.array[vi * a.itemSize + c];
    });
    g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  return g;
}

export class PropBuilder {
  private merger = new Merger();
  private group = new THREE.Group();
  private boxes: CollisionBox[] = [];
  private segs: CollisionSeg[] = [];
  private lights: THREE.PointLight[] = [];
  private byId = new Map<string, THREE.Object3D>();
  private instanced = new Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material; depth: THREE.Material | null; mats: THREE.Matrix4[]; cast: boolean; anim?: (mesh: THREE.Mesh) => PropAnim }>();
  /** Add empty marker objects for id'd props (the merged path); per-prop groups do not need them. */
  markers = true;
  private colorMats = new Map<string, THREE.Material>();

  constructor(private bank: TextureBank, private renderer: Renderer | null, private extrudeCache: Map<string, THREE.BufferGeometry>) {}

  // ---------- materials ----------
  private texMat(id: string, glow = 0): () => THREE.Material {
    return () => {
      const tt = this.bank.repeat(id);
      const m = new THREE.MeshLambertMaterial({ map: tt.map });
      if (tt.emissiveMap) {
        m.emissive.set('#ffffff');
        m.emissiveMap = tt.emissiveMap;
        m.emissiveIntensity = glow || 2.2;
      } else if (glow > 0) {
        m.emissive.set('#ffffff');
        m.emissiveMap = tt.map;
        m.emissiveIntensity = glow;
      }
      return m;
    };
  }
  private colorMat(color: string, glow = 0): () => THREE.Material {
    return () => {
      if (glow > 0) return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(glow) });
      return new THREE.MeshLambertMaterial({ color });
    };
  }
  /** Material key + factory for a surface given a texture id or a #color. */
  private surface(texOrColor: string | undefined, fallback: string, glow = 0): { key: string; mat: () => THREE.Material; tt: TileTex | null } {
    const s = texOrColor ?? fallback;
    if (isColor(s)) return { key: `c:${s}:${glow}`, mat: this.colorMat(s, glow), tt: null };
    return { key: `t:${s}:${glow}`, mat: this.texMat(s, glow), tt: this.bank.repeat(s) };
  }

  private addBox(x: number, y: number, z: number, w: number, h: number, d: number, faces: { tex: string | undefined; f: number[] }[], fallback: string, cast: boolean, glow = 0): void {
    for (const part of faces) {
      if (!part.f.length) continue;
      const s = this.surface(part.tex, fallback, glow);
      const g = new THREE.BoxGeometry(w, h, d);
      boxWorldUV(g, w, h, d, s.tt?.w ?? 16, s.tt?.h ?? 16);
      const sub = boxFaces(g, part.f);
      g.dispose();
      sub.translate(x, y + h / 2, z);
      this.merger.add(s.key, sub, s.mat, cast);
    }
  }

  private collideBox(x: number, z: number, w: number, d: number, h: number): void {
    this.boxes.push({ minX: x - w / 2, minZ: z - d / 2, maxX: x + w / 2, maxZ: z + d / 2, h });
  }

  add(p: PropDef): void {
    try {
      this.addInner(p);
    } catch (e) {
      console.error(`[props] failed to build ${p.type}`, e);
    }
  }

  private addInner(p: PropDef): void {
    const cast = p.cast ?? true;
    switch (p.type) {
      case 'box': {
        const y = p.y ?? 0;
        const side = p.sides ?? p.tex ?? p.color;
        const top = p.top ?? p.tex ?? p.color;
        const front = p.front ?? side;
        this.addBox(p.x, y, p.z, p.w, p.h, p.d, [
          { tex: side, f: [0, 1, 5] },
          { tex: top, f: [2, 3] },
          { tex: front, f: [4] },
        ], '#7a849c', cast, p.glow ?? 0);
        if (p.collide ?? true) this.collideBox(p.x, p.z, p.w, p.d, y + p.h);
        break;
      }
      case 'building':
        this.building(p, cast);
        break;
      case 'dome': {
        const hs = p.hScale ?? 1;
        const s = this.surface(p.tex ?? p.color, '#d6dde9');
        const g = new THREE.SphereGeometry(p.r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
        const uv = g.getAttribute('uv') as THREE.BufferAttribute;
        const circ = (2 * Math.PI * p.r) / ((s.tt?.w ?? 16) / 16);
        const arc = ((Math.PI / 2) * p.r * hs) / ((s.tt?.h ?? 16) / 16);
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * circ, uv.getY(i) * arc);
        g.scale(1, hs, 1);
        g.translate(p.x, 0, p.z);
        this.merger.add(s.key, g, s.mat, cast);
        if (p.ring) {
          const ring = new THREE.CylinderGeometry(p.r * 1.002, p.r * 1.002, 0.18, 24, 1, true);
          ring.translate(p.x, 0.45, p.z);
          this.merger.add(`glow:${p.ring}`, ring, this.colorMat(p.ring, 2.5), false);
        }
        if (p.collide ?? true) this.collideBox(p.x, p.z, p.r * 1.6, p.r * 1.6, p.r * hs);
        break;
      }
      case 'cylinder': {
        const y = p.y ?? 0;
        const seg = p.segments ?? 16;
        const s = this.surface(p.tex ?? p.color, '#a9b4c9');
        const g = new THREE.CylinderGeometry(p.r, p.r, p.h, seg, 1, true);
        const uv = g.getAttribute('uv') as THREE.BufferAttribute;
        const circ = (2 * Math.PI * p.r) / ((s.tt?.w ?? 16) / 16);
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * circ, (uv.getY(i) * p.h) / ((s.tt?.h ?? 16) / 16));
        g.translate(p.x, y + p.h / 2, p.z);
        this.merger.add(s.key, g, s.mat, cast);
        const cap = p.cap ?? 'flat';
        if (cap !== 'none') {
          const ts = this.surface(p.top ?? p.tex ?? p.color, '#a9b4c9');
          const cg = cap === 'cone' ? new THREE.ConeGeometry(p.r * 1.08, p.r * 0.9, seg) : new THREE.CylinderGeometry(p.r, p.r, 0.02, seg);
          cg.translate(p.x, y + p.h + (cap === 'cone' ? p.r * 0.45 : 0.01), p.z);
          this.merger.add(ts.key, cg, ts.mat, cast);
        }
        if (p.beacon) {
          const b = new THREE.BoxGeometry(0.2, 0.2, 0.2);
          b.translate(p.x, y + p.h + (cap === 'cone' ? p.r * 0.9 : 0) + 0.15, p.z);
          this.merger.add(`glow:${p.beacon}`, b, this.colorMat(p.beacon, 3.5), false);
        }
        if (p.collide ?? true) this.collideBox(p.x, p.z, p.r * 1.8, p.r * 1.8, y + p.h);
        break;
      }
      case 'billboard': {
        const st = this.bank.sprite(p.sprite);
        const sh = st.sheet;
        const idle = sh.anims.idle_down;
        const animated = p.frame === undefined && !!idle && idle.frames.length > 1;
        const frame = p.frame ?? idle?.frames[0] ?? 0;
        const key = animated ? `bb:${st.key}:anim` : `bb:${st.key}:${frame}`;
        let inst = this.instanced.get(key);
        if (!inst) {
          const geo = spriteQuad(sh.frameW, sh.frameH, sh.anchorX ?? sh.frameW / 2, sh.anchorY ?? sh.frameH, frame, st.cols, st.rows, false);
          const mat = createSpriteMaterial(st.map, st.glow);
          inst = { geo, mat, depth: st.depth, mats: [], cast };
          if (animated && idle) {
            const frames = idle.frames;
            const fps = idle.fps || 4;
            const loop = idle.loop !== false;
            inst.anim = (mesh) => ({
              obj: mesh, frames, fps, loop, current: 0,
              apply: (k) => setFrameUV(geo, frames[k], st.cols, st.rows, false),
            });
          }
          this.instanced.set(key, inst);
        }
        const m = new THREE.Matrix4().makeRotationX(-SPRITE_LEAN).setPosition(p.x, p.y ?? 0, p.z);
        inst.mats.push(m);
        const r = p.radius ?? 0;
        if (r > 0 && (p.collide ?? true)) this.collideBox(p.x, p.z, r * 2, r * 2, sh.frameH / 16);
        break;
      }
      case 'extrude': {
        let img: PixelImage | null = p.image ?? null;
        let srcKey = 'img';
        if (!img && p.sprite) {
          const st = this.bank.sprite(p.sprite);
          const frame = p.frame ?? st.sheet.anims.idle_down?.frames[0] ?? 0;
          srcKey = `s:${st.key}:${frame}`;
          img = EXTRUDE_IMAGES.get(srcKey) ?? cropFrame(st.sheet.image, st.sheet.frameW, st.sheet.frameH, frame);
          EXTRUDE_IMAGES.set(srcKey, img);
        } else if (!img && p.texture) {
          const tt = this.bank.repeat(p.texture);
          srcKey = `t:${p.texture}`;
          img = EXTRUDE_IMAGES.get(srcKey) ?? { w: tt.w, h: tt.h, data: unflip(tt.map.image.data as Uint8Array, tt.w, tt.h) };
          EXTRUDE_IMAGES.set(srcKey, img);
        }
        if (!img) {
          console.warn('[props] extrude prop needs sprite, texture or image');
          return;
        }
        const depth = p.depth ?? 2;
        // multi-frame idle_down sprites animate: one cached voxel mesh + texture per frame, swapped in place
        let animFrames: { geo: THREE.BufferGeometry; tex: THREE.Texture }[] | null = null;
        let animDef: { frames: number[]; fps: number; loop?: boolean } | null = null;
        if (p.sprite && p.frame === undefined && !p.image) {
          const st = this.bank.sprite(p.sprite);
          const idle = st.sheet.anims.idle_down;
          if (idle && idle.frames.length > 1) {
            animDef = idle;
            animFrames = idle.frames.map((f) => {
              const k = `s:${st.key}:${f}`;
              const im = EXTRUDE_IMAGES.get(k) ?? cropFrame(st.sheet.image, st.sheet.frameW, st.sheet.frameH, f);
              EXTRUDE_IMAGES.set(k, im);
              const gk = `ex:${k}:${depth}`;
              let g = this.extrudeCache.get(gk);
              if (!g) {
                g = extrudeGeometry(im, depth);
                g.userData.shared = true;
                this.extrudeCache.set(gk, g);
              }
              return { geo: g, tex: this.bank.image(im) };
            });
          }
        }
        const baseKey = `ex:${srcKey}:${depth}`;
        const key = animFrames ? `${baseKey}:anim` : baseKey;
        let inst = this.instanced.get(key);
        if (!inst) {
          let geo = srcKey !== 'img' ? this.extrudeCache.get(baseKey) : undefined;
          if (!geo) {
            geo = extrudeGeometry(img, depth);
            if (srcKey !== 'img') {
              geo.userData.shared = true;
              this.extrudeCache.set(baseKey, geo);
            }
          }
          const tex = this.bank.image(img);
          const mat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
          const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
          inst = { geo, mat, depth: dm, mats: [], cast };
          if (animFrames && animDef) {
            const frames = animFrames;
            const fr = animDef.frames;
            const fps = animDef.fps || 4;
            const loop = animDef.loop !== false;
            inst.anim = (mesh) => ({
              obj: mesh, frames: fr, fps, loop, current: 0,
              apply: (k) => {
                const f = frames[k];
                mesh.geometry = f.geo;
                mat.map = f.tex;
                dm.map = f.tex;
              },
            });
          }
          this.instanced.set(key, inst);
        }
        inst.mats.push(new THREE.Matrix4().makeRotationY(p.rot ?? 0).setPosition(p.x, p.y ?? 0, p.z));
        const r = p.radius ?? 0;
        if (r > 0 && (p.collide ?? true)) this.collideBox(p.x, p.z, r * 2, r * 2, img.h / 16);
        break;
      }
      case 'fence':
        this.fence(p, cast);
        break;
      case 'lamp': {
        const h = p.h ?? 2.2;
        const color = p.color ?? '#6fe6ff';
        this.addBox(p.x, 0, p.z, 0.3, 0.16, 0.3, [{ tex: '#3a3f55', f: [0, 1, 2, 3, 4, 5] }], '#3a3f55', cast);
        this.addBox(p.x, 0, p.z, 0.12, h, 0.12, [{ tex: '#5b6378', f: [0, 1, 2, 3, 4, 5] }], '#5b6378', cast);
        this.addBox(p.x, h, p.z, 0.42, 0.12, 0.42, [{ tex: '#3a3f55', f: [0, 1, 2, 3, 4, 5] }], '#3a3f55', cast);
        const bulb = new THREE.BoxGeometry(0.3, 0.12, 0.3);
        bulb.translate(p.x, h - 0.06, p.z);
        this.merger.add(`glow:${color}`, bulb, this.colorMat(color, 4), false);
        if (p.light ?? true) {
          const l = this.renderer?.allocLight(p.x, h - 0.3, p.z, color, p.intensity ?? 3.5, p.range ?? 6);
          if (l) this.lights.push(l);
        }
        if (p.collide ?? true) this.collideBox(p.x, p.z, 0.3, 0.3, h);
        break;
      }
      case 'sign': {
        const w = p.w ?? 1.5, h = p.h ?? 0.8;
        for (const dx of [-w / 2 + 0.1, w / 2 - 0.1]) this.addBox(p.x + dx, 0, p.z, 0.08, 0.7, 0.08, [{ tex: '#5b6378', f: [0, 1, 2, 3, 4, 5] }], '#5b6378', cast);
        this.addBox(p.x, 0.7, p.z, w, h, 0.1, [
          { tex: p.tex ?? p.color ?? '#1b2448', f: [4] },
          { tex: '#3a3f55', f: [0, 1, 2, 3, 5] },
        ], '#1b2448', cast, p.glow ?? 0);
        if (p.collide ?? true) this.collideBox(p.x, p.z, w, 0.2, 0.7 + h);
        break;
      }
      default:
        console.warn(`[props] unknown prop type "${(p as { type: string }).type}"`);
    }
    if (p.id && this.markers) {
      // Id'd props get an empty marker object so scenes can find their position.
      const o = new THREE.Object3D();
      const pp = p as { x?: number; z?: number };
      o.position.set(pp.x ?? 0, 0, pp.z ?? 0);
      o.name = p.id;
      this.byId.set(p.id, o);
      this.group.add(o);
    }
  }

  private building(p: BuildingProp, cast: boolean): void {
    const { x, z, w, d, h } = p;
    const roof = p.roof ?? '#5b6378';
    // walls (faces 0,1,4,5), roof slab with overhang
    this.addBox(x, 0, z, w, h, d, [{ tex: p.wall, f: [0, 1, 4, 5] }], '#a9b4c9', cast);
    this.addBox(x, h, z, w + 0.24, 0.22, d + 0.24, [
      { tex: roof, f: [2] },
      { tex: isColor(roof) ? roof : '#5b6378', f: [0, 1, 3, 4, 5] },
    ], '#5b6378', cast);
    if (p.base) this.addBox(x, 0, z, w + 0.06, 0.3, d + 0.06, [{ tex: p.base, f: [0, 1, 4, 5] }], '#5b6378', cast);
    const faceInfo = (side: Side) => {
      // returns origin on the face, along-vector, outward normal, face length
      switch (side) {
        case 's': return { ox: x, oz: z + d / 2, ax: 1, az: 0, nx: 0, nz: 1, len: w };
        case 'n': return { ox: x, oz: z - d / 2, ax: -1, az: 0, nx: 0, nz: -1, len: w };
        case 'e': return { ox: x + w / 2, oz: z, ax: 0, az: -1, nx: 1, nz: 0, len: d };
        case 'w': return { ox: x - w / 2, oz: z, ax: 0, az: 1, nx: -1, nz: 0, len: d };
      }
    };
    const panel = (side: Side, along: number, y0: number, pw: number, ph: number, tex: string, glow: number, depth = 0.06) => {
      const f = faceInfo(side);
      const cx = f.ox + f.ax * along + f.nx * depth / 2;
      const cz = f.oz + f.az * along + f.nz * depth / 2;
      const bw = f.ax !== 0 ? pw : depth, bd = f.ax !== 0 ? depth : pw;
      this.addBox(cx, y0, cz, bw, ph, bd, [{ tex, f: [0, 1, 2, 3, 4, 5] }], '#141420', false, glow);
    };
    let doorSide: Side | null = null;
    let doorAt = 0, doorW = 0;
    if (p.door) {
      doorSide = p.door.side ?? 's';
      doorAt = p.door.at ?? 0;
      doorW = p.door.w ?? 1;
      const dh = p.door.h ?? Math.min(1.7, h - 0.3);
      panel(doorSide, doorAt, 0, doorW + 0.2, dh + 0.12, '#3a3f55', 0, 0.05);
      panel(doorSide, doorAt, 0, doorW, dh, p.door.tex ?? p.door.color ?? '#1b2448', 0, 0.09);
      if (p.door.light) panel(doorSide, doorAt, dh + 0.18, doorW * 0.8, 0.08, p.door.light, 3, 0.1);
    }
    if (p.windows) {
      const wi = p.windows;
      const wy = wi.y ?? Math.min(h * 0.55, h - 0.7);
      const wh = wi.h ?? 0.35;
      const col = wi.tex ?? wi.color ?? '#ffb85c';
      const glow = wi.glow ?? (isColor(col) ? 2.4 : 0);
      for (const side of wi.sides ?? (['s', 'e', 'w', 'n'] as Side[])) {
        const f = faceInfo(side);
        if (wi.strip) {
          const len = f.len - 0.8;
          if (side === doorSide) {
            // split the strip around the door
            const left0 = -f.len / 2 + 0.4, left1 = doorAt - doorW / 2 - 0.25;
            const right0 = doorAt + doorW / 2 + 0.25, right1 = f.len / 2 - 0.4;
            if (left1 - left0 > 0.3) panel(side, (left0 + left1) / 2, wy, left1 - left0, wh, col, glow);
            if (right1 - right0 > 0.3) panel(side, (right0 + right1) / 2, wy, right1 - right0, wh, col, glow);
          } else if (len > 0.3) panel(side, 0, wy, len, wh, col, glow);
        } else {
          const sp = wi.spacing ?? 1.5;
          const ww = wi.width ?? 0.6;
          const n = Math.max(1, Math.floor((f.len - 0.6) / sp));
          for (let i = 0; i < n; i++) {
            const at = -((n - 1) * sp) / 2 + i * sp;
            if (side === doorSide && Math.abs(at - doorAt) < doorW / 2 + ww / 2 + 0.1) continue;
            panel(side, at, wy, ww, wh, col, glow);
          }
        }
      }
    }
    if (p.roofDetail) {
      const s = Math.abs(Math.sin(x * 12.9898 + z * 78.233)) * 1000;
      const n = 1 + (Math.floor(s) % 3);
      for (let i = 0; i < n; i++) {
        const fx = ((Math.floor(s * (i + 1)) % 100) / 100 - 0.5) * (w - 1);
        const fz = ((Math.floor(s * (i + 7)) % 100) / 100 - 0.5) * (d - 1);
        this.addBox(x + fx, h + 0.22, z + fz, 0.5, 0.3, 0.5, [{ tex: '#7a849c', f: [0, 1, 2, 3, 4, 5] }], '#7a849c', cast);
      }
    }
    if (p.collide ?? true) this.collideBox(x, z, w, d, h);
  }

  private fence(p: FenceProp, cast: boolean): void {
    const pts = p.closed && p.points.length > 2 ? [...p.points, p.points[0]] : p.points;
    const h = p.h ?? 1.4;
    const post = p.post ?? '#5b6378';
    const wire = p.wire ?? '#a9b4c9';
    const strands = p.strands ?? 3;
    const spacing = p.spacing ?? 2;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1e-3) continue;
      const n = Math.max(1, Math.round(len / spacing));
      for (let k = 0; k <= n; k++) {
        if (k === n && i + 2 < pts.length) continue; // shared post
        const t = k / n;
        this.addBox(ax + (bx - ax) * t, 0, az + (bz - az) * t, 0.12, h, 0.12, [{ tex: post, f: [0, 1, 2, 3, 4, 5] }], '#5b6378', cast);
      }
      const ang = Math.atan2(bz - az, bx - ax);
      for (let s = 0; s < strands; s++) {
        const y = 0.35 + (s * (h - 0.45)) / Math.max(1, strands - 1);
        const g = new THREE.BoxGeometry(len, 0.03, 0.03);
        g.rotateY(-ang);
        g.translate((ax + bx) / 2, y, (az + bz) / 2);
        this.merger.add(`c:${wire}:0`, g, this.colorMat(wire), cast);
      }
      if (p.razor) {
        const coils = Math.max(2, Math.round(len / 0.35));
        for (let c = 0; c < coils; c++) {
          const t = (c + 0.5) / coils;
          const tg = new THREE.TorusGeometry(0.2, 0.018, 3, 8);
          tg.rotateY(Math.PI / 2 - ang);
          tg.translate(ax + (bx - ax) * t, h + 0.12, az + (bz - az) * t);
          this.merger.add(`c:${wire}:0`, stripUV(tg), this.colorMat(wire), cast);
        }
      }
      if (p.collide ?? true) this.segs.push({ ax, az, bx, bz, r: 0.1, h });
    }
  }

  /**
   * Build the meshes. With `pivot`, the group is placed at (pivot.x, 0, pivot.z) and its children are offset so the
   * world result is unchanged (per-prop groups: moving the group moves the prop).
   */
  finish(pivot?: { x: number; z: number }): PropBuildResult {
    this.merger.build(this.group);
    const anims: PropAnim[] = [];
    for (const [k, inst] of this.instanced) {
      let mesh: THREE.Mesh;
      if (inst.mats.length === 1) {
        mesh = new THREE.Mesh(inst.geo, inst.mat);
        mesh.applyMatrix4(inst.mats[0]);
        mesh.name = `prop:${k}`;
      } else {
        const im = new THREE.InstancedMesh(inst.geo, inst.mat, inst.mats.length);
        inst.mats.forEach((m, i) => im.setMatrixAt(i, m));
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere();
        im.name = `props:${k}`;
        mesh = im;
      }
      mesh.castShadow = inst.cast;
      mesh.receiveShadow = true;
      if (inst.depth) mesh.customDepthMaterial = inst.depth;
      if (inst.anim) anims.push(inst.anim(mesh));
      this.group.add(mesh);
    }
    if (pivot) {
      for (const c of this.group.children) {
        c.position.x -= pivot.x;
        c.position.z -= pivot.z;
      }
      this.group.position.set(pivot.x, 0, pivot.z);
    }
    return { group: this.group, boxes: this.boxes, segs: this.segs, lights: this.lights, byId: this.byId, anims };
  }
}

/** Source images for extruded props, cached so their textures are cached too (cleared on art change). */
const EXTRUDE_IMAGES = new Map<string, PixelImage>();
export function clearPropCaches(): void {
  EXTRUDE_IMAGES.clear();
}

/** Default backward lean of upright sprites (radians) so their pixels stay close to square on screen. */
export const SPRITE_LEAN = 0.2;

function stripUV(g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
  return g;
}

/** Quad for one sprite frame, anchored at the feet. UVs select the frame (u swapped when mirrored). */
export function spriteQuad(fw: number, fh: number, ax: number, ay: number, frame: number, cols: number, rows: number, mirror: boolean): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(fw / 16, fh / 16);
  // anchor (ax, ay) px from the frame's top-left lands on the origin
  g.translate((fw / 2 - ax) / 16, fh / 32 - (fh - ay) / 16, 0);
  setFrameUV(g, frame, cols, rows, mirror);
  return g;
}

/** Rewrite a sprite quad's UVs for a frame index. */
export function setFrameUV(g: THREE.BufferGeometry, frame: number, cols: number, rows: number, mirror: boolean): void {
  const col = frame % cols;
  const row = Math.floor(frame / cols) % rows;
  let u0 = col / cols, u1 = (col + 1) / cols;
  const v1 = 1 - row / rows, v0 = 1 - (row + 1) / rows;
  if (mirror) [u0, u1] = [u1, u0];
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  // PlaneGeometry vertex order: top-left, top-right, bottom-left, bottom-right
  uv.setXY(0, u0, v1);
  uv.setXY(1, u1, v1);
  uv.setXY(2, u0, v0);
  uv.setXY(3, u1, v0);
  uv.needsUpdate = true;
}

export function cropFrame(img: PixelImage, fw: number, fh: number, frame: number): PixelImage {
  const cols = Math.max(1, Math.floor(img.w / fw));
  const cx = (frame % cols) * fw, cy = Math.floor(frame / cols) * fh;
  const data = new Uint8ClampedArray(fw * fh * 4);
  for (let y = 0; y < fh; y++)
    for (let x = 0; x < fw; x++) {
      const sx = cx + x, sy = cy + y;
      if (sx >= img.w || sy >= img.h) continue;
      const si = (sy * img.w + sx) * 4, di = (y * fw + x) * 4;
      data[di] = img.data[si];
      data[di + 1] = img.data[si + 1];
      data[di + 2] = img.data[si + 2];
      data[di + 3] = img.data[si + 3];
    }
  return { w: fw, h: fh, data };
}

function unflip(data: Uint8Array, w: number, h: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) out.set(data.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  return out;
}

/**
 * Voxel-column mesh from pixel art: front + back alpha-tested quads, plus side faces along every opaque edge,
 * each sampling its own pixel's color. Anchored at the bottom center; `depth` px thick (centered on z = 0).
 */
export function extrudeGeometry(img: PixelImage, depth: number): THREE.BufferGeometry {
  const { w, h } = img;
  const d = depth / 16 / 2;
  const W = w / 16, H = h / 16;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const quad = (p: number[], n: number[], u: number[]) => {
    const b = pos.length / 3;
    pos.push(...p);
    for (let i = 0; i < 4; i++) nor.push(n[0], n[1], n[2]);
    uv.push(...u);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const x0 = -W / 2;
  // front (+z) and back (-z)
  quad([x0, 0, d, x0 + W, 0, d, x0 + W, H, d, x0, H, d], [0, 0, 1], [0, 0, 1, 0, 1, 1, 0, 1]);
  quad([x0 + W, 0, -d, x0, 0, -d, x0, H, -d, x0 + W, H, -d], [0, 0, -1], [1, 0, 0, 0, 0, 1, 1, 1]);
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && img.data[(y * w + x) * 4 + 3] > 127;
  for (let py = 0; py < h; py++)
    for (let px = 0; px < w; px++) {
      if (!solid(px, py)) continue;
      const u = (px + 0.5) / w, v = 1 - (py + 0.5) / h;
      const cu = [u, v, u, v, u, v, u, v];
      const lx = x0 + px / 16, rx = x0 + (px + 1) / 16;
      const ty = H - py / 16, by = H - (py + 1) / 16;
      if (!solid(px - 1, py)) quad([lx, by, -d, lx, by, d, lx, ty, d, lx, ty, -d], [-1, 0, 0], cu);
      if (!solid(px + 1, py)) quad([rx, by, d, rx, by, -d, rx, ty, -d, rx, ty, d], [1, 0, 0], cu);
      if (!solid(px, py - 1)) quad([lx, ty, d, rx, ty, d, rx, ty, -d, lx, ty, -d], [0, 1, 0], cu);
      if (!solid(px, py + 1)) quad([lx, by, -d, rx, by, -d, rx, by, d, lx, by, d], [0, -1, 0], cu);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}
