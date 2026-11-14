// Shared scene kit for Nova Galactica and Station X (both folders are owned by the same agent):
//  - LightDirector: more light sources than the engine's 8 pooled point lights; the nearest sources to the camera
//    get a pooled light, with smooth fades when a light moves to another source.
//  - Building: tile walls + door gaps + a roof and a camera-side facade that lift away when the player walks in
//    (cutaway), so buildings read as buildings from outside and as rooms from inside.
//  - Barks (speech bubbles over NPCs) and PaTicker (non-blocking PA / radio subtitles).
//  - Beam: additive searchlight / projector cone with a ground pool.
//  - Beat playback helpers (runBeat through say/choose with name overrides and default cues).

import * as THREE from 'three';
import { choose, say, tween, type Actor, type Co, type PropDef, type UI, type WorldScene } from '@/engine';
import type { CharacterOpts, HairStyle, Outfit, SkinTone } from '@/contracts/art';
import type { MusicId, SfxId } from '@/contracts/audio';
import { runBeat, type Beat, type Line } from '@/data/story';
import { gs, setFlag, sfxSafe } from '@/game';

// ───────────────────────────── art availability ─────────────────────────────

let spriteSet: Set<string> | null = null;
let texSet: Set<string> | null = null;
/** True when the art library has this sprite id (art being drawn by other agents may not exist yet). */
export function hasSprite(scene: WorldScene, id: string): boolean {
  if (!spriteSet) {
    try {
      spriteSet = new Set(scene.engine.art.listSprites());
    } catch {
      spriteSet = new Set();
    }
  }
  return spriteSet.has(id);
}
export function hasTexture(scene: WorldScene, id: string): boolean {
  if (!texSet) {
    try {
      texSet = new Set(scene.engine.art.listTextures());
    } catch {
      texSet = new Set();
    }
  }
  return texSet.has(id);
}

// ───────────────────────────── light director ─────────────────────────────

export interface LightSource {
  x: number;
  y: number;
  z: number;
  color: string;
  intensity: number;
  range: number;
  /** Intensity multiplier over time (strobes, flicker). */
  k?: (t: number) => number;
  /** Moving sources (searchlight pools). */
  at?: () => { x: number; y?: number; z: number };
  /** Switched off sources are never assigned. */
  on?: boolean;
  /** Priority bonus (units of distance). */
  bias?: number;
  tag?: string;
}

interface Slot {
  l: THREE.PointLight;
  src: LightSource | null;
  next: LightSource | null | undefined;
  cur: number;
}

export class LightDirector {
  readonly sources: LightSource[] = [];
  private slots: Slot[] = [];
  private t = 0;
  private acc = 1;
  /** Global multiplier (dimming the room for a briefing). */
  master = 1;

  constructor(private scene: WorldScene, max = 8) {
    for (let i = 0; i < max; i++) {
      const l = scene.renderer.allocLight(0, -100, 0, '#000000', 0, 1);
      if (!l) break;
      this.slots.push({ l, src: null, next: undefined, cur: 0 });
    }
  }

  add(s: LightSource): LightSource {
    this.sources.push(s);
    this.acc = 1;
    return s;
  }

  get capacity(): number {
    return this.slots.length;
  }

  private pos(s: LightSource): { x: number; y: number; z: number } {
    if (!s.at) return s;
    const p = s.at();
    return { x: p.x, y: p.y ?? s.y, z: p.z };
  }

  update(dt: number, fx: number, fz: number): void {
    this.t += dt;
    this.acc += dt;
    if (this.acc >= 0.2) {
      this.acc = 0;
      const ranked = this.sources
        .filter((s) => s.on !== false && (s.k ? s.k(this.t) > 0.02 || s.tag === 'strobe' : true))
        .map((s) => {
          const p = this.pos(s);
          return { s, d: Math.hypot(p.x - fx, (p.z - fz) * 1.25) - s.range * 0.35 - (s.bias ?? 0) };
        })
        .sort((a, b) => a.d - b.d)
        .slice(0, this.slots.length)
        .map((r) => r.s);
      const want = new Set(ranked);
      const held = new Set<LightSource>();
      for (const sl of this.slots) if (sl.src && want.has(sl.src) && sl.next === undefined) held.add(sl.src);
      const free = ranked.filter((s) => !held.has(s));
      for (const sl of this.slots) {
        if (sl.src && held.has(sl.src)) continue;
        const pending = sl.next;
        if (pending && want.has(pending) && !held.has(pending)) {
          held.add(pending);
          free.splice(free.indexOf(pending), 1);
          continue;
        }
        sl.next = free.shift() ?? null;
        if (sl.next) held.add(sl.next);
      }
    }
    for (const sl of this.slots) {
      if (sl.next !== undefined) {
        sl.cur = Math.max(0, sl.cur - dt * 6);
        if (sl.cur <= 0.001) {
          sl.src = sl.next;
          sl.next = undefined;
          if (sl.src) {
            sl.l.color.set(sl.src.color);
            sl.l.distance = sl.src.range;
          }
        }
      } else if (sl.src) sl.cur = Math.min(1, sl.cur + dt * 3);
      const s = sl.src;
      if (!s) {
        sl.l.intensity = 0;
        sl.l.position.set(0, -100, 0);
        continue;
      }
      const p = this.pos(s);
      sl.l.position.set(p.x, p.y, p.z);
      const k = s.on === false ? 0 : s.k ? s.k(this.t) : 1;
      sl.l.intensity = s.intensity * k * sl.cur * (s.tag === 'room' || s.tag === undefined ? this.master : 1);
    }
  }

  dispose(): void {
    for (const sl of this.slots) this.scene.renderer.releaseLight(sl.l);
    this.slots = [];
    this.sources.length = 0;
  }
}

// ───────────────────────────── buildings (cutaway) ─────────────────────────────

export interface DoorSpec {
  side: 'n' | 's' | 'e' | 'w';
  /** Tile index along the wall (x for n/s walls, z for e/w walls) of the first door tile. */
  at: number;
  w?: number;
  /** Door tiles stay unwalkable (locked doors, airlocks): the scene opens them. */
  locked?: boolean;
  id?: string;
}

export interface BuildingSpec {
  id: string;
  label: string;
  sub?: string;
  /** Wall tile rectangle (inclusive); the interior is one tile in. */
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  h: number;
  /** Legend chars: tall wall, low (camera-side) wall, interior floor. */
  wall: string;
  low: string;
  floor: string;
  doors: DoorSpec[];
  /** Facade texture for the camera-side (south) wall and roof texture. */
  facade: string;
  facadeSide?: string;
  roof?: string;
  /** Accent light strip color on the facade. */
  accent?: string;
  atmosphere?: boolean;
  /** Legend char for a locked door tile (floor look, unwalkable). Default "%". */
  lockedFloor?: string;
}

export interface BuiltBuilding {
  spec: BuildingSpec;
  /** Interior rect in world units [x0, z0, x1, z1]. */
  inner: [number, number, number, number];
  /** Reveal rect (interior + door approaches). */
  reveal: [number, number, number, number];
  doorCells: Map<string, { col: number; row: number }[]>;
}

/** Paint a building's walls, floor and door gaps into a tile grid; returns props (roof, facade, door leaves). */
export function paintBuilding(g: string[][], b: BuildingSpec, props: PropDef[]): BuiltBuilding {
  const { x0, z0, x1, z1 } = b;
  for (let z = z0; z <= z1; z++)
    for (let x = x0; x <= x1; x++) {
      const edge = x === x0 || x === x1 || z === z0 || z === z1;
      g[z][x] = edge ? (z === z1 ? b.low : b.wall) : b.floor;
    }
  const doorCells = new Map<string, { col: number; row: number }[]>();
  let dn = 0;
  for (const d of b.doors) {
    const w = d.w ?? 2;
    const cells: { col: number; row: number }[] = [];
    for (let i = 0; i < w; i++) {
      const col = d.side === 'n' || d.side === 's' ? d.at + i : d.side === 'w' ? x0 : x1;
      const row = d.side === 'n' ? z0 : d.side === 's' ? z1 : d.at + i;
      g[row][col] = d.locked ? (b.lockedFloor ?? '%') : b.floor;
      cells.push({ col, row });
    }
    doorCells.set(d.id ?? `${b.id}_door${dn++}`, cells);
  }
  const W = x1 - x0 + 1;
  const cx = x0 + W / 2;
  // roof over the whole footprint (hidden while the player is inside)
  props.push({ type: 'box', id: `${b.id}_roof`, x: cx, z: z0 + (z1 - z0 + 1) / 2, w: W + 0.2, d: z1 - z0 + 1 + 0.2, h: 0.18, y: b.h, top: b.roof ?? 't_hab_roof', sides: '#c9cfdd', collide: false });
  // camera-side facade (drops to a low wall while inside); split around south doors
  const south = b.doors.filter((d) => d.side === 's').sort((a, c) => a.at - c.at);
  let from = x0;
  let fi = 0;
  const seg = (a: number, bEnd: number) => {
    if (bEnd < a) return;
    const w = bEnd - a + 1;
    props.push({ type: 'box', id: `${b.id}_facade${fi++}`, x: a + w / 2, z: z1 + 0.5, w, d: 1, h: b.h, front: b.facade, sides: b.facadeSide ?? b.facade, top: b.roof ?? 't_hab_roof', collide: false });
  };
  for (const d of south) {
    seg(from, d.at - 1);
    from = d.at + (d.w ?? 2);
  }
  seg(from, x1);
  // door leaves (visual sliding doors) for every door
  let k = 0;
  for (const d of b.doors) {
    const w = d.w ?? 2;
    const vertical = d.side === 'e' || d.side === 'w';
    const dz = d.side === 'n' ? z0 + 0.5 : d.side === 's' ? z1 + 0.5 : d.at + w / 2;
    const dx = d.side === 'w' ? x0 + 0.5 : d.side === 'e' ? x1 + 0.5 : d.at + w / 2;
    const hh = d.side === 's' ? b.h : Math.min(b.h, 2.2);
    props.push({ type: 'box', id: `${b.id}_leaf${k++}`, x: dx, z: dz, w: vertical ? 0.22 : w, d: vertical ? w : 0.22, h: hh - 0.05, front: 't_metal_door', sides: '#5b6378', top: '#7a849c', collide: false });
  }
  const inner: [number, number, number, number] = [x0 + 1, z0 + 1, x1, z1];
  const reveal: [number, number, number, number] = [x0 + 0.6, z0 + 0.6, x1 + 0.4, z1 + 0.4];
  for (const d of b.doors) {
    const w = d.w ?? 2;
    if (d.side === 'n') reveal[1] = Math.min(reveal[1], z0 - 1.2);
    if (d.side === 's') reveal[3] = Math.max(reveal[3], z1 + 1.4);
    if (d.side === 'w') reveal[0] = Math.min(reveal[0], x0 - 1.2);
    if (d.side === 'e') reveal[2] = Math.max(reveal[2], x1 + 2.2);
    void w;
  }
  return { spec: b, inner, reveal, doorCells };
}

interface CutState {
  b: BuiltBuilding;
  open: number;
  target: number;
  roof: THREE.Object3D | undefined;
  facades: THREE.Object3D[];
  leaves: { obj: THREE.Object3D; base: THREE.Vector3; axis: 'x' | 'z'; open: number }[];
  locked: Set<number>;
}

/** Drives the roof/facade cutaway and the sliding door leaves of every building in a scene. */
export class Cutaway {
  private list: CutState[] = [];
  /** Actors that open doors (besides the player). */
  openers: () => Actor[] = () => [];
  onEnter: ((b: BuiltBuilding) => void) | null = null;
  current: BuiltBuilding | null = null;

  constructor(private scene: WorldScene, buildings: BuiltBuilding[]) {
    for (const b of buildings) {
      const roof = scene.props.get(`${b.spec.id}_roof`);
      const facades: THREE.Object3D[] = [];
      for (let i = 0; i < 8; i++) {
        const f = scene.props.get(`${b.spec.id}_facade${i}`);
        if (f) facades.push(f);
      }
      const leaves: CutState['leaves'] = [];
      b.spec.doors.forEach((d, i) => {
        const obj = scene.props.get(`${b.spec.id}_leaf${i}`);
        if (obj) leaves.push({ obj, base: obj.position.clone(), axis: d.side === 'e' || d.side === 'w' ? 'z' : 'x', open: 0 });
      });
      const locked = new Set<number>();
      b.spec.doors.forEach((d, i) => {
        if (d.locked) locked.add(i);
      });
      this.list.push({ b, open: 0, target: 0, roof, facades, leaves, locked });
    }
  }

  /** Lock/unlock a door's leaf animation (gameplay walkability is the scene's job). */
  setLocked(buildingId: string, door: number, v: boolean): void {
    const c = this.list.find((x) => x.b.spec.id === buildingId);
    if (!c) return;
    if (v) c.locked.add(door);
    else c.locked.delete(door);
  }

  /** Force a building open (cutscenes). */
  forceOpen(buildingId: string | null): void {
    for (const c of this.list) if (c.b.spec.id === buildingId) c.target = 1;
  }

  isInside(b: BuiltBuilding, x: number, z: number): boolean {
    const r = b.reveal;
    return x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3];
  }

  update(dt: number): void {
    const p = this.scene.player;
    if (!p) return;
    let cur: BuiltBuilding | null = null;
    for (const c of this.list) {
      const inside = this.isInside(c.b, p.x, p.z);
      c.target = inside ? 1 : 0;
      if (inside) cur = c.b;
      if (c.open !== c.target) {
        c.open = c.target > c.open ? Math.min(1, c.open + dt * 4.5) : Math.max(0, c.open - dt * 3.2);
        const e = c.open * c.open * (3 - 2 * c.open);
        if (c.roof) {
          c.roof.position.y = e * 1.6;
          c.roof.visible = e < 0.98;
          c.roof.scale.set(1 - 0.1 * e, 1, 1 - 0.1 * e);
        }
        for (const f of c.facades) {
          f.scale.y = Math.max(0.16, 1 - e * 0.84);
        }
      }
      // door leaves: slide open when someone is close
      const others = this.openers();
      c.b.spec.doors.forEach((d, i) => {
        const lf = c.leaves[i];
        if (!lf) return;
        const w = d.w ?? 2;
        const cx = lf.base.x, cz = lf.base.z;
        let near = !c.locked.has(i) && Math.hypot(p.x - cx, p.z - cz) < 1.9;
        if (!near && !c.locked.has(i)) for (const a of others) if (Math.hypot(a.x - cx, a.z - cz) < 1.7) near = true;
        const before = lf.open;
        lf.open = near ? Math.min(1, lf.open + dt * 5) : Math.max(0, lf.open - dt * 3);
        if (before === 0 && lf.open > 0 && Math.hypot(p.x - cx, p.z - cz) < 7) sfxSafe('door_open', { volume: 0.5 });
        if (before > 0.99 && lf.open < 0.99 && Math.hypot(p.x - cx, p.z - cz) < 7) sfxSafe('door_close', { volume: 0.4 });
        const off = lf.open * (w * 0.5 + 0.1);
        const sx = 1 - lf.open * 0.92;
        if (lf.axis === 'x') {
          lf.obj.position.x = lf.base.x - off * 0.5;
          lf.obj.scale.x = sx;
        } else {
          lf.obj.position.z = lf.base.z - off * 0.5;
          lf.obj.scale.z = sx;
        }
        // camera-side door leaves drop with the facade while the player is inside
        if (d.side === 's') lf.obj.scale.y = Math.max(0.19, 1 - (c.open * c.open * (3 - 2 * c.open)) * 0.81);
        lf.obj.visible = lf.open < 0.97;
      });
    }
    if (cur !== this.current) {
      this.current = cur;
      if (cur && this.onEnter) this.onEnter(cur);
    }
  }
}

// ───────────────────────────── barks + PA ticker ─────────────────────────────

interface Bark {
  a: Actor;
  text: string;
  t: number;
  dur: number;
  color: string;
}

export class Barks {
  private list: Bark[] = [];
  say(a: Actor, text: string, dur = 3.2, color = '#f2f5fb'): void {
    this.list = this.list.filter((b) => b.a !== a);
    this.list.push({ a, text, t: 0, dur, color });
  }
  has(a: Actor): boolean {
    return this.list.some((b) => b.a === a);
  }
  clear(): void {
    this.list.length = 0;
  }
  update(dt: number): void {
    for (const b of this.list) b.t += dt;
    this.list = this.list.filter((b) => b.t < b.dur && !b.a.removed);
  }
  draw(ui: UI, scene: WorldScene, maxDist = 9): void {
    const p = scene.player;
    for (const b of this.list) {
      if (!b.a.visible) continue;
      const d = p ? Math.hypot(b.a.x - p.x, b.a.z - p.z) : 0;
      if (d > maxDist) continue;
      const h = b.a.headPos();
      const at = scene.toUI(h.x, h.y + 0.25, h.z);
      if (!at) continue;
      const fade = Math.min(1, b.t / 0.15, (b.dur - b.t) / 0.3) * Math.min(1, (maxDist - d) / 2);
      if (fade <= 0) continue;
      const w = Math.min(150, ui.measure(b.text, 'small') + 8);
      const x = Math.round(at.x - w / 2);
      const y = Math.round(at.y - 22 - (1 - Math.min(1, b.t / 0.15)) * 3);
      ui.rect(x, y, w, 12, '#0b0e1f', 0.82 * fade);
      ui.rect(x, y, w, 1, '#a9b4c9', 0.7 * fade);
      ui.rect(at.x - 1, y + 12, 3, 2, '#0b0e1f', 0.82 * fade);
      ui.text(b.text, x + 4, y + 3, { font: 'small', color: b.color, alpha: fade, maxWidth: 146 });
    }
  }
}

interface PaMsg {
  who: string;
  text: string;
  color: string;
  t: number;
}

/** Non-blocking announcements (base PA, radio). Typewriter + radio blips; never opens a modal. */
export class PaTicker {
  private q: PaMsg[] = [];
  private cur: PaMsg | null = null;
  private blip = 0;
  constructor(private scene: WorldScene) {}
  push(who: string, text: string, color = '#ffb85c'): void {
    this.q.push({ who, text: text.replace(/\{p\}/g, ''), color, t: 0 });
  }
  get busy(): boolean {
    return !!this.cur || this.q.length > 0;
  }
  update(dt: number): void {
    if (!this.cur && this.q.length) {
      this.cur = this.q.shift()!;
      sfxSafe('radio_chatter', { volume: 0.35 });
    }
    const c = this.cur;
    if (!c) return;
    c.t += dt;
    const shown = Math.floor(c.t * 38);
    if (shown < c.text.length) {
      this.blip -= dt;
      if (this.blip <= 0) {
        this.blip = 0.07;
        try {
          this.scene.audio.voice('radio', 1);
        } catch {
          /* optional */
        }
      }
    }
    if (c.t > c.text.length / 38 + 3.4) this.cur = null;
  }
  draw(ui: UI, y = 34): void {
    const c = this.cur;
    if (!c) return;
    const plain = c.text.replace(/\{c:[^}]*\}|\{\/c\}/g, '');
    const n = Math.min(plain.length, Math.floor(c.t * 38));
    const end = c.text.length / 38 + 3.4;
    const a = Math.min(1, c.t / 0.2, (end - c.t) / 0.4);
    const w = Math.min(ui.w - 40, 360);
    const x = Math.round(ui.w / 2 - w / 2);
    const lay = ui.layout(plain.slice(0, n), 'small', w - 52);
    const h = Math.max(16, lay.lines * 7 + 8);
    ui.rect(x, y, w, h, '#0b0e1f', 0.86 * a);
    ui.rect(x, y, 2, h, c.color, a);
    ui.text(c.who, x + 6, y + 4, { font: 'small', color: c.color, alpha: a });
    ui.drawLayout(lay, x + 48, y + 4, { font: 'small', alpha: a });
  }
}

// ───────────────────────────── beams (searchlights, projector) ─────────────────────────────

let poolTex: THREE.DataTexture | null = null;
function poolTexture(): THREE.DataTexture {
  if (poolTex) return poolTex;
  const n = 32;
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = (x + 0.5) / n - 0.5, dy = (y + 0.5) / n - 0.5;
      const r = Math.sqrt(dx * dx + dy * dy) * 2;
      const v = Math.max(0, 1 - r);
      const i = (y * n + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = 255;
      d[i + 3] = Math.round(255 * Math.pow(v, 1.4));
    }
  poolTex = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  poolTex.needsUpdate = true;
  return poolTex;
}

export class Beam {
  readonly group = new THREE.Group();
  private cone: THREE.Mesh;
  private pool: THREE.Mesh;
  private coneMat: THREE.MeshBasicMaterial;
  private poolMat: THREE.MeshBasicMaterial;
  private up = new THREE.Vector3(0, -1, 0);
  constructor(root: THREE.Object3D, color: string, opacity = 0.09, poolOpacity = 0.5) {
    const geo = new THREE.CylinderGeometry(0.06, 1, 1, 18, 1, true);
    geo.translate(0, -0.5, 0);
    this.coneMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.cone = new THREE.Mesh(geo, this.coneMat);
    this.cone.renderOrder = 5;
    const pg = new THREE.CircleGeometry(1, 28);
    pg.rotateX(-Math.PI / 2);
    this.poolMat = new THREE.MeshBasicMaterial({ color, map: poolTexture(), transparent: true, opacity: poolOpacity, blending: THREE.AdditiveBlending, depthWrite: false });
    this.pool = new THREE.Mesh(pg, this.poolMat);
    this.pool.renderOrder = 4;
    this.group.add(this.cone, this.pool);
    for (const m of [this.cone, this.pool]) {
      m.castShadow = false;
      m.receiveShadow = false;
    }
    root.add(this.group);
  }
  set(top: { x: number; y: number; z: number }, ground: { x: number; z: number; y?: number }, radius: number): void {
    const gy = ground.y ?? 0.04;
    const dir = new THREE.Vector3(ground.x - top.x, gy - top.y, ground.z - top.z);
    const len = dir.length();
    dir.normalize();
    this.cone.position.set(top.x, top.y, top.z);
    this.cone.quaternion.setFromUnitVectors(this.up, dir);
    this.cone.scale.set(radius, len, radius);
    this.pool.position.set(ground.x, gy, ground.z);
    this.pool.scale.set(radius * 1.25, 1, radius * 1.25);
  }
  setOpacity(cone: number, pool: number): void {
    this.coneMat.opacity = cone;
    this.poolMat.opacity = pool;
  }
  set visible(v: boolean) {
    this.group.visible = v;
  }
}

/** Small glowing bulb (strobe, beacon) that blooms. */
export function bulb(root: THREE.Object3D, x: number, y: number, z: number, color: string, r = 0.09, gain = 3): THREE.Mesh {
  const c = new THREE.Color(color).multiplyScalar(gain);
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
  m.position.set(x, y, z);
  m.castShadow = false;
  root.add(m);
  return m;
}

// ───────────────────────────── beats ─────────────────────────────

const VOICE_OF: Record<string, 'default' | 'low' | 'high' | 'radio'> = { guard: 'low', crew: 'default', comms: 'radio' };

/** say() a story Line, building an inline speaker when the line carries a display-name override. */
export function* sayLine(l: Line, character?: CharacterOpts): Co {
  if (l.name || character) {
    const base = l.s ?? 'crew';
    yield* say({ name: l.name ?? 'Crew', character, portrait: character ? undefined : base === 'guard' ? 'p_guard' : 'p_crew_a', voice: VOICE_OF[base] ?? 'default', color: '#a9b4c9' }, l.t);
    return;
  }
  yield* say(l.s, l.t);
}

/** Play a story beat with the default cues (music, sfx, pause). `cue` handles scene-specific cues first. */
export function* playBeat(scene: WorldScene, beat: Beat, cue?: (name: string, arg?: string | number) => Co | void | boolean): Co {
  yield* runBeat(beat, {
    say: (l) => sayLine(l),
    choose: (prompt, options, opts) => choose(prompt, options, { speaker: opts.speaker }),
    cue: (name, arg) => {
      if (cue) {
        const r = cue(name, arg);
        if (r === true) return;
        if (r && typeof r === 'object') return r;
      }
      if (name === 'music' && typeof arg === 'string') {
        try {
          scene.audio.playMusic(arg as MusicId);
        } catch {
          /* optional */
        }
      } else if (name === 'sfx' && typeof arg === 'string') sfxSafe(arg as SfxId);
      else if (name === 'pause' && typeof arg === 'number') return (function* () {
        yield arg;
      })();
      return;
    },
    onChoice: (key, i) => setFlag(key, i),
  });
}

/** Lines of a beat with every narration and cue removed (used to splice beats into new staging). */
export function spokenOnly(beat: Beat): Beat {
  return beat.filter((n) => !('s' in n) || n.s !== null);
}

// ───────────────────────────── crowd looks ─────────────────────────────

const HAIRS: HairStyle[] = ['short', 'buzz', 'curly', 'long', 'bun', 'ponytail', 'mohawk', 'bald', 'braids', 'afro'];
const HAIR_COLORS = ['#2a1d16', '#5a3a22', '#c9a36a', '#8a2f1d', '#1c1c24', '#d6d0c4', '#6b4a2e', '#3b2a20'];
export const SUIT_PAINTS = ['#ff8a3d', '#9c6bff', '#6fe6ff', '#7f9446', '#ff5a5f', '#ffb85c', '#5fb34a', '#d6dde9', '#c2187f', '#2fb7d6', '#ffe2a8', '#556b2f'];
const BUILDS: CharacterOpts['build'][] = ['average', 'tall', 'broad', 'average'];

/** Deterministic varied crew look. */
export function crewLook(i: number, outfit: Outfit, color?: string): CharacterOpts {
  const acc: CharacterOpts['accessory'][] = ['none', 'none', 'glasses', 'headset', 'beard', 'none', 'visor', 'cap'];
  const accessory = outfit === 'suit_helmet' ? 'none' : acc[(i * 7 + 3) % acc.length];
  return {
    skin: (i % 4) as SkinTone,
    hairStyle: HAIRS[(i * 3 + 1) % HAIRS.length],
    hairColor: HAIR_COLORS[(i * 5 + 2) % HAIR_COLORS.length],
    outfit,
    outfitColor: color ?? SUIT_PAINTS[(i * 5) % SUIT_PAINTS.length],
    accentColor: SUIT_PAINTS[(i * 7 + 4) % SUIT_PAINTS.length],
    build: BUILDS[(i * 3) % BUILDS.length],
    accessory: accessory === 'cap' && outfit !== 'colonist' && outfit !== 'casual' ? 'none' : accessory,
  };
}

// ───────────────────────────── misc ─────────────────────────────

/** Ext bag helpers (state.ext['nova.<key>']). */
export function ext<T>(key: string, fallback: T): T {
  const v = gs().ext[key];
  return v === undefined ? fallback : (v as T);
}
export function setExt(key: string, v: unknown): void {
  gs().ext[key] = v;
}

/** Tween a camera pitch (degrees). */
export function* camPitch(scene: WorldScene, to: number, sec: number): Co {
  const from = scene.camera.pitch;
  yield* tween(scene.engine.fast ? 0 : sec, (t) => {
    scene.camera.pitch = from + (to - from) * t;
  });
}

export function roleLabelA(label: string): string {
  return /^[AEIOU]/.test(label) ? `an ${label}` : `a ${label}`;
}
