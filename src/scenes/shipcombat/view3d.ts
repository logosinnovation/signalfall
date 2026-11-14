// 3D presentation for ship combat: space backdrop (nebula, stars, a far planet), the two ships as large lit pixel
// sprites (player left facing right, enemy right facing left), shield bubbles, fx_* sprite projectiles, beams,
// impacts and explosions, warp-out and screen shake. Cosmetic only: it reads the Battle and reacts to its events.
//
// Pixel grid: the camera is fitted so one art pixel is exactly one UI virtual pixel (the UI is always 360 px tall),
// so ship sprites stay integer-scaled at 720p / 1080p / 1440p. Ship positions, the idle bob and the shake are
// snapped to that grid. Only very narrow windows fall back to a smaller, fitted scale.

import * as THREE from 'three';
import type { AnimDef, SpriteSheet } from '../../contracts/art';
import { createSpriteMaterial, disposeTree, fxRandom, type Engine, type EnvDef } from '@/engine';
import type { ShipSystemId } from '../../contracts/state';
import { type Battle, type BattleEvent, type ShipSim, type Side, FACTION, weaponExtra } from '../../systems/shipcombat/index';
import { placeholderShip } from './placeholder';

/** Ship art is drawn facing right; the enemy is mirrored to face the player. */
export const SHIP_ART_FACES_RIGHT = true;
const PX = 1 / 16;
const UI_H = 360;
/** Emissive strength of the hull sprites (kept low so bloom never washes the hull colours out). */
const SHIP_GLOW = 1.2;
/** Virtual px kept free on the left for the crew rail. */
export const RAIL_RESERVE = 54;
/** Ship centre line, virtual px from the top. */
const SHIP_CY = 134;
/** Hull at or under this fraction shows the damaged player sprite. */
const DAMAGED_AT = 0.4;

/**
 * Room markers (the HUD's room chips, and where hits land) as a fraction of a pattern box around the ship centre:
 * x toward the nose, y down. The box is the sprite size, but never smaller than PATTERN_MIN, so chips never overlap.
 */
export const ROOM_PATTERN: Readonly<Record<ShipSystemId, readonly [number, number]>> = {
  engines: [-0.36, 0.0], shields: [-0.13, 0.27], bay: [0.02, -0.25], weapons: [0.17, 0.27], sensors: [0.38, -0.04],
};
export const PATTERN_MIN = { w: 156, h: 62 } as const;

type SpriteMat = ReturnType<typeof createSpriteMaterial>;

interface Hull {
  mesh: THREE.Mesh;
  geo: THREE.PlaneGeometry;
  mat: SpriteMat;
  sheet: SpriteSheet;
  anim: AnimDef;
}

interface ShipView {
  side: Side;
  group: THREE.Group;
  hull: Hull;
  /** Player only: the damaged hull, shown at low hull. */
  dmg: Hull | null;
  damagedShown: boolean;
  mirror: boolean;
  pxW: number;
  pxH: number;
  /** World size. */
  w: number;
  h: number;
  bubble: THREE.Mesh;
  bubbleMat: THREE.ShaderMaterial;
  baseX: number;
  baseY: number;
  /** Screen box (virtual px). */
  cx: number;
  cy: number;
  flash: number;
  hitFlash: number;
  shieldShown: number;
  frameT: number;
  /** Idle bob, already snapped to the pixel grid. */
  bobY: number;
  out: null | { kind: 'explode' | 'warp_left' | 'warp_right'; t: number };
  gone: boolean;
}

/** An animated sprite quad (fx_* one-shots, loops and projectiles). */
interface Quad {
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  mat: THREE.MeshBasicMaterial;
  sheet: SpriteSheet;
  frames: number[];
  fps: number;
  loop: boolean;
  t: number;
  frame: number;
  mirror: boolean;
  /** Seconds before a looping quad is removed (0 = never on its own). */
  life: number;
  /** Beam: tiles along +x. */
  tiles: number;
  /** Drift per second (smoke). */
  vel: THREE.Vector3 | null;
}

interface ShotView {
  id: number;
  obj: THREE.Object3D;
  quad: Quad | null;
  /** Fallback plane material (when the fx sprite is missing). */
  mat: THREE.MeshBasicMaterial | null;
  from: THREE.Vector3;
  to: THREE.Vector3;
  dur: number;
  t: number;
  beam: boolean;
  missile: boolean;
  ghost: number;
  done: boolean;
}

interface Glow {
  light: THREE.PointLight;
  t: number;
  dur: number;
  base: number;
}

const BUBBLE_VS = `
varying vec3 vN; varying vec3 vV; varying vec2 vUv;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  vUv = uv;
  gl_Position = projectionMatrix * mv;
}`;
const BUBBLE_FS = `
uniform vec3 color; uniform float strength; uniform float hit; uniform float time;
varying vec3 vN; varying vec3 vV; varying vec2 vUv;
void main(){
  float rim = 1.0 - abs(dot(vN, vV));
  float edge = pow(rim, 4.0);
  float a = edge * strength;
  float bands = step(0.88, fract(vUv.y * 26.0 - time * 0.5)) * 0.08 * strength;
  a += bands * pow(rim, 1.5);
  a += hit * (0.06 + 0.8 * pow(rim, 1.8));
  gl_FragColor = vec4(color * a, 1.0);
}`;

function animOf(sheet: SpriteSheet): AnimDef {
  const a = sheet.anims?.idle_down ?? sheet.anims?.play ?? Object.values(sheet.anims ?? {})[0];
  return a && a.frames.length ? a : { frames: [0], fps: 1, loop: true };
}

/** Write one cell's UVs into a PlaneGeometry (vertex order: TL, TR, BL, BR). */
function setPlaneFrame(geo: THREE.BufferGeometry, sheet: SpriteSheet, frame: number, mirror: boolean): void {
  const iw = sheet.image.w, ih = sheet.image.h;
  const cols = Math.max(1, Math.floor(iw / sheet.frameW));
  const c = frame % cols, r = Math.floor(frame / cols);
  let u0 = (c * sheet.frameW) / iw, u1 = ((c + 1) * sheet.frameW) / iw;
  if (mirror) [u0, u1] = [u1, u0];
  const vt = 1 - (r * sheet.frameH) / ih, vb = 1 - ((r + 1) * sheet.frameH) / ih;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  uv.setXY(0, u0, vt);
  uv.setXY(1, u1, vt);
  uv.setXY(2, u0, vb);
  uv.setXY(3, u1, vb);
  uv.needsUpdate = true;
}

/** A strip of `tiles` frame-wide quads along +x (tileable beams), starting at x = 0. */
function beamGeometry(sheet: SpriteSheet, length: number): THREE.BufferGeometry {
  const tw = sheet.frameW * PX, th = sheet.frameH * PX;
  const n = Math.max(1, Math.ceil(length / tw));
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const x0 = i * tw, x1 = Math.min(length, (i + 1) * tw);
    const b = i * 4;
    pos.push(x0, th / 2, 0, x1, th / 2, 0, x0, -th / 2, 0, x1, -th / 2, 0);
    uv.push(0, 1, 1, 1, 0, 0, 1, 0);
    idx.push(b, b + 2, b + 1, b + 2, b + 3, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 3).fill(0).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  g.setIndex(idx);
  g.userData.length = length;
  g.userData.tiles = n;
  return g;
}

function setBeamFrame(geo: THREE.BufferGeometry, sheet: SpriteSheet, frame: number): void {
  const iw = sheet.image.w, ih = sheet.image.h;
  const cols = Math.max(1, Math.floor(iw / sheet.frameW));
  const c = frame % cols, r = Math.floor(frame / cols);
  const u0 = (c * sheet.frameW) / iw, uw = sheet.frameW / iw;
  const vt = 1 - (r * sheet.frameH) / ih, vb = 1 - ((r + 1) * sheet.frameH) / ih;
  const n = geo.userData.tiles as number;
  const len = geo.userData.length as number;
  const tw = sheet.frameW * PX;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < n; i++) {
    const frac = Math.min(1, (len - i * tw) / tw);
    const b = i * 4;
    uv.setXY(b, u0, vt);
    uv.setXY(b + 1, u0 + uw * frac, vt);
    uv.setXY(b + 2, u0, vb);
    uv.setXY(b + 3, u0 + uw * frac, vb);
  }
  uv.needsUpdate = true;
}

export class CombatView {
  private root = new THREE.Group();
  private ships: Record<Side, ShipView>;
  private shotViews = new Map<number, ShotView>();
  private quads: Quad[] = [];
  private glows: Glow[] = [];
  private shakeAmt = 0;
  private shakeT = 0;
  private time = 0;
  private camD = 40;
  /** Art px per virtual px (1 = pixel perfect). */
  private k = 1;
  private uiW = 640;
  private explodeQueue: { side: Side; t: number }[] = [];
  private sheets = new Map<string, SpriteSheet | null>();

  constructor(private engine: Engine, private battle: Battle) {
    const r = engine.renderer;
    r.setEnv(spaceEnv(battle));
    r.world.add(this.root);
    this.ships = { player: this.makeShip(battle.player, false), enemy: this.makeShip(battle.enemy, SHIP_ART_FACES_RIGHT) };
    this.layout();
    this.placeCamera(0, 0);
  }

  // ───────────────────────────── construction ─────────────────────────────
  private fxSheet(id: string): SpriteSheet | null {
    if (this.sheets.has(id)) return this.sheets.get(id)!;
    let s: SpriteSheet | undefined;
    try {
      s = this.engine.art.sprite(id);
    } catch {
      s = undefined;
    }
    const ok = s && s.image && s.frameW > 0 && s.frameH > 0 ? s : null;
    if (!ok) this.engine.warnOnce(`shipcombat:fx:${id}`, `[shipcombat] missing sprite "${id}" (using particles)`);
    this.sheets.set(id, ok);
    return ok;
  }

  private shipSheet(id: string): SpriteSheet {
    let s: SpriteSheet | undefined;
    try {
      s = this.engine.art.sprite(id);
    } catch {
      s = undefined;
    }
    if (!s || !s.image || s.frameW <= 0) {
      this.engine.warnOnce(`shipcombat:sprite:${id}`, `[shipcombat] missing sprite "${id}" (using a stand-in hull)`);
      return placeholderShip(id);
    }
    return s;
  }

  private makeHull(sheet: SpriteSheet, mirror: boolean): Hull {
    const tex = this.engine.bank.image(sheet.image);
    const glow = sheet.emissive && sheet.emissive.w === sheet.image.w && sheet.emissive.h === sheet.image.h ? this.engine.bank.image(sheet.emissive) : null;
    const geo = new THREE.PlaneGeometry(sheet.frameW * PX, sheet.frameH * PX);
    const anim = animOf(sheet);
    setPlaneFrame(geo, sheet, anim.frames[0] ?? 0, mirror);
    const mat = createSpriteMaterial(tex, glow, SHIP_GLOW);
    const mesh = new THREE.Mesh(geo, mat);
    return { mesh, geo, mat, sheet, anim };
  }

  private makeShip(s: ShipSim, mirror: boolean): ShipView {
    const sheet = this.shipSheet(s.sprite);
    const hull = this.makeHull(sheet, mirror);
    let dmg: Hull | null = null;
    if (s.side === 'player' && s.sprite === 'ship_player') {
      let d: SpriteSheet | undefined;
      try {
        d = this.engine.art.sprite('ship_player_damaged');
      } catch {
        d = undefined;
      }
      if (d && d.image && d.frameW === sheet.frameW && d.frameH === sheet.frameH) {
        dmg = this.makeHull(d, mirror);
        dmg.mesh.visible = false;
      }
    }
    const w = sheet.frameW * PX, h = sheet.frameH * PX;
    const group = new THREE.Group();
    group.add(hull.mesh);
    if (dmg) group.add(dmg.mesh);
    const color = s.faction === 'player' ? '#6fe6ff' : FACTION[s.faction].color;
    const bubbleMat = new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(color) }, strength: { value: 0 }, hit: { value: 0 }, time: { value: 0 } },
      vertexShader: BUBBLE_VS, fragmentShader: BUBBLE_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20), bubbleMat);
    bubble.scale.set(w * 0.58 + 0.35, h * 0.72 + 0.5, 1.6);
    bubble.renderOrder = 2;
    group.add(bubble);
    this.root.add(group);
    return {
      side: s.side, group, hull, dmg, damagedShown: false, mirror, pxW: sheet.frameW, pxH: sheet.frameH, w, h, bubble, bubbleMat,
      baseX: 0, baseY: 0, cx: 0, cy: SHIP_CY, flash: 0, hitFlash: 0, shieldShown: 0, frameT: 0, bobY: 0, out: null, gone: false,
    };
  }

  // ───────────────────────────── layout and camera ─────────────────────────────
  /** Place both ships on the pixel grid for the current window. Cheap; runs every frame. */
  layout(): void {
    const cam = this.engine.renderer.camera;
    const aspect = Math.max(0.3, cam.aspect || 16 / 9);
    const W = UI_H * aspect;
    this.uiW = W;
    const p = this.ships.player, e = this.ships.enemy;
    const need = RAIL_RESERVE + p.pxW + e.pxW + 3 * 22 + 8;
    this.k = W >= need ? 1 : Math.max(0.35, W / need);
    const k = this.k;
    const pw = p.pxW * k, ew = e.pxW * k;
    let d = Math.min(0.27 * W, W / 2 - RAIL_RESERVE - pw / 2, W / 2 - 8 - ew / 2);
    d = Math.max(d, (pw + ew) / 4 + 10);
    const place = (v: ShipView, dir: number): void => {
      const sw = v.pxW * k;
      const left = Math.round(W / 2 + dir * d - sw / 2);
      v.cx = left + sw / 2;
      v.cy = SHIP_CY;
      v.baseX = (v.cx - W / 2) / (16 * k);
      v.baseY = (UI_H / 2 - v.cy) / (16 * k);
    };
    place(p, -1);
    place(e, 1);
    const tanHalf = Math.tan(((cam.fov / 2) * Math.PI) / 180);
    this.camD = UI_H / (16 * k) / 2 / tanHalf;
  }

  private placeCamera(sx: number, sy: number): void {
    const cam = this.engine.renderer.camera;
    cam.position.set(sx, sy, this.camD);
    cam.lookAt(sx, sy, 0);
    cam.updateMatrixWorld();
  }

  /** Kept for callers: re-fit to the window. */
  fitCamera(): void {
    this.layout();
  }

  // ───────────────────────────── queries ─────────────────────────────
  /** Ship centre and size on screen (virtual px). */
  shipScreen(side: Side): { cx: number; cy: number; w: number; h: number } {
    const v = this.ships[side];
    return { cx: v.cx, cy: v.cy, w: v.pxW * this.k, h: v.pxH * this.k };
  }

  /** Screen-space box of a ship sprite (virtual px). */
  shipBox(side: Side): { x: number; y: number; w: number; h: number } {
    const s = this.shipScreen(side);
    return { x: s.cx - s.w / 2, y: s.cy - s.h / 2, w: s.w, h: s.h };
  }

  /** Where a room's chip sits on screen (virtual px), before clamping to the hull. */
  chipSpot(side: Side, sys: ShipSystemId): { x: number; y: number } {
    const s = this.shipScreen(side);
    const [fx, fy] = ROOM_PATTERN[sys];
    const dir = side === 'player' ? 1 : -1;
    const bw = Math.max(s.w, PATTERN_MIN.w), bh = Math.max(s.h, PATTERN_MIN.h);
    return { x: Math.round(s.cx + dir * fx * bw), y: Math.round(s.cy + fy * bh) };
  }

  /** World point of a room on a ship (its chip, pulled inside the hull). */
  roomPoint(side: Side, sys: ShipSystemId): THREE.Vector3 {
    const v = this.ships[side];
    const s = this.shipScreen(side);
    const c = this.chipSpot(side, sys);
    const ox = Math.max(-0.42 * s.w, Math.min(0.42 * s.w, c.x - s.cx));
    const oy = Math.max(-0.34 * s.h, Math.min(0.34 * s.h, c.y - s.cy));
    const u = 16 * this.k;
    return new THREE.Vector3(v.group.position.x + ox / u, v.group.position.y - oy / u, 0.05);
  }

  shipPoint(side: Side): THREE.Vector3 {
    return this.ships[side].group.position.clone();
  }

  /** World point to UI (virtual px). */
  toUI(p: THREE.Vector3): { x: number; y: number } {
    const s = this.engine.renderer.project(p.x, p.y, p.z);
    return this.engine.ui.fromCss(s.x, s.y);
  }

  /** 'live' while fighting, 'leaving' during the death / warp animation, 'gone' once it has left the screen. */
  shipState(side: Side): 'live' | 'leaving' | 'gone' {
    const v = this.ships[side];
    return v.gone ? 'gone' : v.out ? 'leaving' : 'live';
  }

  /** True when the player hull shows its damaged sprite. */
  get playerDamaged(): boolean {
    return this.ships.player.damagedShown;
  }

  // ───────────────────────────── fx quads ─────────────────────────────
  private spawnQuad(
    id: string, x: number, y: number, z: number,
    o: { scale?: number; rot?: number; mirror?: boolean; gain?: number; tint?: string; life?: number; loop?: boolean; anchor?: boolean; vel?: THREE.Vector3 } = {},
  ): Quad | null {
    const sheet = this.fxSheet(id);
    if (!sheet) return null;
    const anim = animOf(sheet);
    const sc = o.scale ?? 1;
    const fw = sheet.frameW * PX * sc, fh = sheet.frameH * PX * sc;
    const geo = new THREE.PlaneGeometry(fw, fh);
    if (o.anchor) {
      const ax = sheet.anchorX ?? sheet.frameW / 2, ay = sheet.anchorY ?? sheet.frameH / 2;
      geo.translate((sheet.frameW / 2 - ax) * PX * sc * (o.mirror ? -1 : 1), (ay - sheet.frameH / 2) * PX * sc, 0);
    }
    setPlaneFrame(geo, sheet, anim.frames[0] ?? 0, !!o.mirror);
    const gain = o.gain ?? 1.4;
    const col = new THREE.Color(o.tint ?? '#ffffff').multiplyScalar(gain);
    const mat = new THREE.MeshBasicMaterial({ map: this.engine.bank.image(sheet.image), alphaTest: 0.5, depthWrite: false, color: col });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.z = o.rot ?? 0;
    mesh.renderOrder = 4;
    this.root.add(mesh);
    const q: Quad = {
      mesh, geo, mat, sheet, frames: anim.frames, fps: anim.fps || 10, loop: o.loop ?? anim.loop !== false, t: 0, frame: 0,
      mirror: !!o.mirror, life: o.life ?? 0, tiles: 0, vel: o.vel ?? null,
    };
    return q;
  }

  /** A one-shot or timed effect managed by the view. */
  private fx(id: string, p: THREE.Vector3, o: Parameters<CombatView['spawnQuad']>[4] = {}): boolean {
    const q = this.spawnQuad(id, p.x, p.y, p.z, o);
    if (!q) return false;
    this.quads.push(q);
    return true;
  }

  /** Advance a quad; true when it has finished. */
  private stepQuad(q: Quad, dt: number): boolean {
    q.t += dt;
    if (q.vel) q.mesh.position.addScaledVector(q.vel, dt);
    const n = Math.floor(q.t * q.fps);
    if (!q.loop && n >= q.frames.length) return true;
    if (q.life > 0 && q.t >= q.life) return true;
    const f = q.frames[n % q.frames.length] ?? 0;
    if (f !== q.frame) {
      q.frame = f;
      if (q.tiles > 0) setBeamFrame(q.geo, q.sheet, f);
      else setPlaneFrame(q.geo, q.sheet, f, q.mirror);
    }
    return false;
  }

  private dropQuad(q: Quad): void {
    q.mesh.removeFromParent();
    q.geo.dispose();
    q.mat.dispose();
  }

  // ───────────────────────────── events ─────────────────────────────
  onEvent(e: BattleEvent): void {
    const parts = this.engine.renderer.particles;
    switch (e.type) {
      case 'launch': {
        const sh = this.battle.shots.find((s) => s.id === e.shot);
        if (sh) this.spawnShot(sh.id, e.side, sh.target, sh.weaponId, sh.hit, sh.beam, sh.kind === 'missile', sh.kind === 'ion', sh.dur, sh.pierce);
        const m = this.muzzle(e.side);
        const col = weaponExtra(e.weaponId).color;
        if (!this.fx('fx_muzzle', m, { anchor: true, mirror: e.side === 'enemy', tint: col, gain: 1.6 })) {
          parts.burst('sparkles', m.x, m.y, m.z, 4, { radius: 0.1, color: col, speed: 1.5 });
        }
        break;
      }
      case 'shield': {
        const sv = this.shotViews.get(e.shot);
        const p = sv ? sv.to.clone() : this.shipPoint(e.side);
        this.finishShot(e.shot);
        p.z = 0.7;
        this.fx('fx_impact', p, { tint: '#9fefff', gain: 1.6 });
        parts.burst('sparkles', p.x, p.y, p.z, 6, { radius: 0.2, color: '#c8f8ff', speed: 2 });
        this.ships[e.side].hitFlash = 1;
        this.addGlow(p, '#6fe6ff', 2.5, 0.25);
        break;
      }
      case 'miss': {
        const sv = this.shotViews.get(e.shot);
        if (sv) sv.ghost = 0.7;
        break;
      }
      case 'hit': {
        this.finishShot(e.shot);
        const p = this.roomPoint(e.side, e.room);
        p.z = 0.4;
        const big = e.damage >= 2 || e.kind === 'missile';
        if (big) {
          if (!this.fx('fx_explosion_small', p, { gain: 1.3 })) parts.burst('embers', p.x, p.y, p.z, 10, { radius: 0.4 });
        }
        this.fx('fx_impact', p.clone().setZ(0.5), { gain: 1.5 });
        parts.burst('sparks', p.x, p.y, p.z, big ? 14 : 8, { radius: 0.2, speed: big ? 5 : 3.5 });
        this.ships[e.side].flash = 1;
        this.addGlow(p, '#ffb85c', big ? 5 : 3, big ? 0.4 : 0.25);
        this.shake(e.side === 'player' ? (big ? 0.35 : 0.2) : big ? 0.16 : 0.08, 0.3);
        break;
      }
      case 'ion': {
        const p = this.roomPoint(e.side, e.room);
        p.z = 0.5;
        if (!this.fx('fx_ion', p, { life: 0.6, gain: 1.5 })) parts.burst('sparkles', p.x, p.y, p.z, 6, { radius: 0.3, color: '#6fe6ff' });
        this.fx('fx_static', p.clone().setZ(0.45), { life: 0.5, gain: 1.1 });
        break;
      }
      case 'system_down': {
        const p = this.roomPoint(e.side, e.room);
        p.z = 0.3;
        if (!this.fx('fx_smoke', p, { gain: 0.9, vel: new THREE.Vector3(0, 0.4, 0) })) parts.burst('smoke', p.x, p.y, p.z, 10, { radius: 0.4 });
        break;
      }
      case 'repaired': {
        const p = this.roomPoint(e.side, e.room);
        parts.burst('sparkles', p.x, p.y, p.z + 0.3, 6, { radius: 0.3, color: '#a6e07a' });
        break;
      }
      case 'end': {
        if (e.result === 'win' && !e.escaped) this.startOut('enemy', 'explode');
        else if (e.result === 'win' && e.escaped) this.startOut('enemy', 'warp_right');
        else if (e.result === 'flee') this.startOut('player', 'warp_left');
        else this.startOut('player', 'explode');
        for (const sv of this.shotViews.values()) sv.done = true;
        break;
      }
      default:
        break;
    }
  }

  private muzzle(side: Side): THREE.Vector3 {
    const v = this.ships[side];
    const dir = side === 'player' ? 1 : -1;
    return new THREE.Vector3(v.group.position.x + dir * v.w * 0.42, v.group.position.y + 0.05, 0.3);
  }

  private spawnShot(id: number, from: Side, target: ShipSystemId, weaponId: string, hit: boolean, beam: boolean, missile: boolean, ion: boolean, dur: number, pierce: number): void {
    const to: Side = from === 'player' ? 'enemy' : 'player';
    const def = this.battle[to];
    const start = this.muzzle(from);
    let end = this.roomPoint(to, target);
    end.z = 0.3;
    if (!hit) end.y += (fxRandom() < 0.5 ? -1 : 1) * (this.ships[to].h * 0.5 + 0.6);
    else if (!beam && def.shields > pierce) {
      // stop at the bubble's edge (the shield is likely to take it)
      const c = this.shipPoint(to);
      const b = this.ships[to].bubble.scale;
      const d = start.clone().sub(c);
      const t = 1 / Math.sqrt((d.x * d.x) / (b.x * b.x) + (d.y * d.y) / (b.y * b.y));
      end = c.add(d.multiplyScalar(Math.min(1, t)));
      end.z = 0.6;
    }
    const colHex = weaponExtra(weaponId).color;
    const tint = '#' + new THREE.Color('#ffffff').lerp(new THREE.Color(colHex), 0.45).getHexString();
    let obj: THREE.Object3D | null = null;
    let quad: Quad | null = null;
    let mat: THREE.MeshBasicMaterial | null = null;
    if (beam) {
      const sheet = this.fxSheet('fx_beam');
      if (sheet) {
        const len = Math.max(0.5, start.distanceTo(end));
        const geo = beamGeometry(sheet, len);
        const anim = animOf(sheet);
        setBeamFrame(geo, sheet, anim.frames[0] ?? 0);
        const m = new THREE.MeshBasicMaterial({ map: this.engine.bank.image(sheet.image), alphaTest: 0.5, depthWrite: false, color: new THREE.Color(colHex).lerp(new THREE.Color('#ffffff'), 0.5).multiplyScalar(1.5), transparent: true });
        const mesh = new THREE.Mesh(geo, m);
        mesh.position.copy(start);
        mesh.rotation.z = Math.atan2(end.y - start.y, end.x - start.x);
        mesh.renderOrder = 3;
        this.root.add(mesh);
        quad = { mesh, geo, mat: m, sheet, frames: anim.frames, fps: anim.fps || 12, loop: true, t: 0, frame: anim.frames[0] ?? 0, mirror: false, life: 0, tiles: geo.userData.tiles as number, vel: null };
        obj = mesh;
      }
    } else {
      const fxId = missile ? 'fx_missile' : ion ? 'fx_ion' : 'fx_laser';
      quad = this.spawnQuad(fxId, start.x, start.y, start.z, { tint: missile || ion ? '#ffffff' : tint, gain: missile ? 1.15 : 1.6, loop: true });
      if (quad) {
        quad.mesh.renderOrder = 3;
        obj = quad.mesh;
      }
    }
    if (!obj) {
      // fallback: plain glowing planes
      mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(colHex).multiplyScalar(beam ? 3 : 3.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const geo = beam ? new THREE.PlaneGeometry(1, 0.14) : missile ? new THREE.PlaneGeometry(0.42, 0.16) : new THREE.PlaneGeometry(0.62, 0.1);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 3;
      this.root.add(mesh);
      obj = mesh;
    }
    const sv: ShotView = { id, obj, quad, mat, from: start, to: end, dur: Math.max(0.05, dur), t: 0, beam, missile, ghost: 0, done: false };
    this.shotViews.set(id, sv);
    this.placeShot(sv);
  }

  private finishShot(id: number): void {
    const sv = this.shotViews.get(id);
    if (sv && !sv.beam) sv.done = true;
  }

  private placeShot(sv: ShotView): void {
    const k = sv.t / sv.dur;
    if (sv.beam) {
      const fade = Math.max(0, 1 - Math.max(0, k - 0.6) / 0.4);
      if (sv.quad) {
        sv.quad.mat.opacity = fade;
        sv.obj.scale.y = 1 + (Math.sin(this.time * 50) > 0 ? 0.12 : 0);
      } else if (sv.mat) {
        const mid = sv.from.clone().add(sv.to).multiplyScalar(0.5);
        const d = sv.to.clone().sub(sv.from);
        sv.obj.position.copy(mid);
        sv.obj.scale.set(d.length(), 1 + Math.sin(this.time * 60) * 0.25, 1);
        sv.obj.rotation.z = Math.atan2(d.y, d.x);
        sv.mat.opacity = fade;
      }
      return;
    }
    const p = sv.from.clone().lerp(sv.to, Math.min(1, k));
    if (sv.missile) p.y += Math.sin(Math.min(1, k) * Math.PI) * 0.6;
    sv.obj.position.copy(p);
    const d = sv.to.clone().sub(sv.from);
    sv.obj.rotation.z = Math.atan2(d.y + (sv.missile ? Math.cos(Math.min(1, k) * Math.PI) * 1.2 : 0), d.x);
  }

  private addGlow(p: THREE.Vector3, color: string, intensity: number, dur: number): void {
    const l = this.engine.renderer.allocLight(p.x, p.y, p.z + 1.2, color, intensity, 7);
    if (l) this.glows.push({ light: l, t: 0, dur, base: intensity });
  }

  shake(amount: number, sec: number): void {
    const s = this.engine.settings.get().shake;
    this.shakeAmt = Math.max(this.shakeAmt, amount * s);
    this.shakeT = Math.max(this.shakeT, sec);
  }

  private startOut(side: Side, kind: 'explode' | 'warp_left' | 'warp_right'): void {
    const v = this.ships[side];
    if (v.out) return;
    v.out = { kind, t: 0 };
    if (kind === 'explode') for (let i = 0; i < 7; i++) this.explodeQueue.push({ side, t: i * 0.18 });
    else {
      this.engine.ui.flash('#c8f8ff', 0.2);
      const p = this.shipPoint(side);
      const dir = kind === 'warp_left' ? -1 : 1;
      this.fx('fx_warp', new THREE.Vector3(p.x - dir * v.w * 0.3, p.y, 0.4), { scale: 2, mirror: dir < 0, life: 0.9, gain: 1.4 });
      this.engine.renderer.particles.burst('sparkles', p.x, p.y, p.z, 20, { radius: v.w * 0.4, color: '#c8f8ff', speed: 3 });
    }
  }

  /** True once death/warp animations are done (the end panel can show). */
  get settled(): boolean {
    return this.explodeQueue.length === 0 && Object.values(this.ships).every((v) => !v.out || v.out.t > 1.6);
  }

  // ───────────────────────────── per tick ─────────────────────────────
  private setHullFrame(v: ShipView, h: Hull): void {
    const n = Math.floor(v.frameT * (h.anim.fps || 6));
    setPlaneFrame(h.geo, h.sheet, h.anim.frames[n % h.anim.frames.length] ?? 0, v.mirror);
  }

  /** Advance cosmetics. When paused, everything holds still except the shield shimmer. */
  tick(dt: number, paused: boolean): void {
    this.time += dt;
    const b = this.battle;
    const parts = this.engine.renderer.particles;
    for (const v of Object.values(this.ships)) {
      const s = v.side === 'player' ? b.player : b.enemy;
      const ml = Math.floor(Math.min(s.rooms.shields.power, s.rooms.shields.level - s.rooms.shields.damage) / 2);
      v.shieldShown += ((s.shields > 0 ? 0.42 + 0.18 * s.shields : 0) - v.shieldShown) * Math.min(1, dt * 6);
      v.bubbleMat.uniforms.strength.value = v.gone ? 0 : Math.min(0.85, v.shieldShown * (ml > 0 ? 1 : 0.6));
      v.bubbleMat.uniforms.time.value = this.time;
      // damaged hull swap (player)
      if (v.dmg) {
        const want = s.hull / s.hullMax <= DAMAGED_AT && !v.gone;
        if (want !== v.damagedShown) {
          v.damagedShown = want;
          v.dmg.mesh.visible = want;
          v.hull.mesh.visible = !want;
          if (want) {
            const p = this.shipPoint(v.side);
            parts.burst('sparks', p.x, p.y, 0.4, 18, { radius: v.w * 0.25, speed: 4 });
          }
        }
      }
      if (paused) continue;
      v.frameT += dt;
      this.setHullFrame(v, v.hull);
      if (v.dmg) this.setHullFrame(v, v.dmg);
      v.hitFlash = Math.max(0, v.hitFlash - dt * 3.5);
      v.bubbleMat.uniforms.hit.value = v.gone ? 0 : v.hitFlash;
      v.flash = Math.max(0, v.flash - dt * 6);
      v.hull.mat.userData.sprite.uFlash.value.set(1, 0.85, 0.7, v.flash * 0.6);
      if (v.dmg) v.dmg.mat.userData.sprite.uFlash.value.set(1, 0.85, 0.7, v.flash * 0.6);
      const u = 1 / (16 * this.k);
      const bob = Math.round(Math.sin(this.time * 0.9 + (v.side === 'player' ? 0 : 1.7)) * 1.4) * u;
      v.bobY = bob;
      if (!v.out) {
        v.group.position.set(v.baseX, v.baseY + bob, 0);
        // crippled ships smoke
        if (s.hull / s.hullMax < 0.35 && fxRandom() < dt * 2.2) {
          const p = this.roomPoint(v.side, 'engines');
          p.z = 0.2;
          if (!this.fx('fx_smoke', p, { gain: 0.8, vel: new THREE.Vector3((v.side === 'player' ? -1 : 1) * 0.5, 0.5, 0) })) parts.burst('smoke', p.x, p.y, p.z, 1, { radius: 0.4 });
        }
      } else {
        v.out.t += dt;
        const t = v.out.t;
        if (v.out.kind === 'explode') {
          if (t > 1.3 && !v.gone) {
            v.gone = true;
            v.group.visible = false;
            const p = this.shipPoint(v.side);
            p.z = 0.5;
            if (!this.fx('fx_explosion_big', p, { scale: 2, gain: 1.35 })) parts.burst('embers', p.x, p.y, p.z, 40, { radius: v.w * 0.35, speed: 4 });
            for (let i = 0; i < 3; i++) {
              const q = p.clone().add(new THREE.Vector3((fxRandom() - 0.5) * v.w * 0.6, (fxRandom() - 0.5) * v.h * 0.5, 0.05));
              this.fx('fx_explosion_small', q, { gain: 1.3 });
            }
            parts.burst('smoke', p.x, p.y, p.z, 18, { radius: v.w * 0.35 });
            parts.burst('sparks', p.x, p.y, p.z, 30, { radius: v.w * 0.3, speed: 6 });
            this.addGlow(p, '#ff8a3d', 9, 0.8);
            this.shake(0.6, 0.7);
            this.engine.ui.flash('#ffe2a8', 0.25);
            this.engine.audio.sfx('explosion_big');
          } else if (!v.gone) {
            v.group.position.x = v.baseX + Math.round(Math.sin(t * 60)) * u;
            v.group.rotation.z = (v.side === 'player' ? 1 : -1) * t * 0.04;
          }
        } else {
          const dir = v.out.kind === 'warp_left' ? -1 : 1;
          const a = Math.max(0, t - 0.35);
          v.group.position.x = v.baseX + dir * a * a * 70;
          v.hull.mesh.scale.x = 1 + Math.min(4, a * 10);
          if (v.dmg) v.dmg.mesh.scale.x = v.hull.mesh.scale.x;
          if (Math.abs(v.group.position.x) > 80 && !v.gone) {
            v.gone = true;
            v.group.visible = false;
          }
        }
      }
    }
    if (paused) return;
    // queued explosion bursts
    for (let i = this.explodeQueue.length - 1; i >= 0; i--) {
      const q = this.explodeQueue[i];
      q.t -= dt;
      if (q.t > 0) continue;
      this.explodeQueue.splice(i, 1);
      const v = this.ships[q.side];
      const p = this.shipPoint(q.side).add(new THREE.Vector3((fxRandom() - 0.5) * v.w * 0.7, (fxRandom() - 0.5) * v.h * 0.6, 0.4));
      if (!this.fx('fx_explosion_small', p, { gain: 1.3 })) parts.burst('embers', p.x, p.y, p.z, 6, { radius: 0.3 });
      parts.burst('sparks', p.x, p.y, p.z, 10, { radius: 0.3, speed: 4 });
      v.flash = 1;
      this.addGlow(p, '#ffb85c', 4, 0.3);
      this.shake(0.25, 0.25);
      this.engine.audio.sfx('explosion_small', { pitch: 0.85 + fxRandom() * 0.3 });
    }
    // projectiles
    for (const [id, sv] of this.shotViews) {
      if (sv.done && !sv.beam) {
        this.removeShot(id, sv);
        continue;
      }
      sv.t += dt;
      if (sv.quad) this.stepQuad(sv.quad, dt);
      if (sv.missile && fxRandom() < dt * 30) {
        const p = sv.obj.position;
        parts.burst('smoke', p.x, p.y, p.z, 1, { radius: 0.05 });
      }
      if (sv.ghost > 0) {
        sv.ghost -= dt;
        // keep flying past the target
        const d = sv.to.clone().sub(sv.from).multiplyScalar(dt / sv.dur);
        sv.obj.position.add(d);
        if (sv.ghost <= 0) this.removeShot(id, sv);
        continue;
      }
      if (sv.beam && sv.t > sv.dur * 1.6) {
        this.removeShot(id, sv);
        continue;
      }
      if (!sv.beam && sv.t > sv.dur + 1.5) {
        this.removeShot(id, sv);
        continue;
      }
      if (!sv.beam && sv.t > sv.dur) continue;
      this.placeShot(sv);
    }
    // effects
    for (let i = this.quads.length - 1; i >= 0; i--) {
      const q = this.quads[i];
      if (this.stepQuad(q, dt)) {
        this.dropQuad(q);
        this.quads.splice(i, 1);
      }
    }
    // impact lights
    for (let i = this.glows.length - 1; i >= 0; i--) {
      const g = this.glows[i];
      g.t += dt;
      g.light.intensity = g.base * Math.max(0, 1 - g.t / g.dur);
      if (g.t >= g.dur) {
        this.engine.renderer.releaseLight(g.light);
        this.glows.splice(i, 1);
      }
    }
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      if (this.shakeT <= 0) this.shakeAmt = 0;
    }
  }

  private removeShot(id: number, sv: ShotView): void {
    sv.obj.removeFromParent();
    if (sv.quad) {
      sv.quad.geo.dispose();
      sv.quad.mat.dispose();
    } else if (sv.obj instanceof THREE.Mesh) {
      sv.obj.geometry.dispose();
      sv.mat?.dispose();
    }
    this.shotViews.delete(id);
  }

  /** Every rendered frame: pixel-grid layout and camera with a pixel-snapped shake. */
  preRender(): void {
    this.layout();
    for (const v of Object.values(this.ships)) if (!v.out) v.group.position.set(v.baseX, v.baseY + v.bobY, 0);
    const u = 1 / (16 * this.k);
    const a = this.shakeT > 0 ? this.shakeAmt * Math.min(1, this.shakeT * 4) : 0;
    const sx = a ? Math.round(((fxRandom() - 0.5) * a) / u) * u : 0;
    const sy = a ? Math.round(((fxRandom() - 0.5) * a) / u) * u : 0;
    this.placeCamera(sx, sy);
    this.engine.renderer.focus.set(0, 0, 0);
  }

  /** Debug: pixel-scale facts for tests. */
  debugInfo(): Record<string, unknown> {
    const f = (side: Side) => {
      const v = this.ships[side];
      const a = this.toUI(new THREE.Vector3(v.group.position.x - v.w / 2, v.group.position.y + v.h / 2, 0));
      const b = this.toUI(new THREE.Vector3(v.group.position.x + v.w / 2, v.group.position.y - v.h / 2, 0));
      return { art: [v.pxW, v.pxH], screen: [Math.round((b.x - a.x) * 100) / 100, Math.round((b.y - a.y) * 100) / 100], left: Math.round(a.x * 100) / 100, top: Math.round(a.y * 100) / 100, damaged: v.damagedShown };
    };
    return { k: this.k, uiW: Math.round(this.uiW), player: f('player'), enemy: f('enemy'), quads: this.quads.length, shots: this.shotViews.size };
  }

  dispose(): void {
    for (const g of this.glows) this.engine.renderer.releaseLight(g.light);
    this.glows.length = 0;
    this.shotViews.clear();
    this.quads.length = 0;
    disposeTree(this.root);
  }
}

function spaceEnv(b: Battle): EnvDef {
  const fac = b.enemy.faction;
  const warden = fac === 'warden';
  const seed = b.seed >>> 0;
  const nebula = warden
    ? { color: '#3b1f6b', color2: '#1a7f9e', strength: 1.0, seed }
    : fac === 'raider'
      ? { color: '#6b1022', color2: '#3b1f6b', strength: 0.7, seed }
      : fac === 'seeder'
        ? { color: '#1a7f9e', color2: '#3b1f6b', strength: 0.8, seed }
        : { color: '#3b1f6b', color2: '#6b0f5a', strength: 0.65, seed };
  const planetX = 0.25 + ((seed % 97) / 97) * 0.5;
  return {
    sky: {
      top: '#03040b', mid: '#070918', bottom: '#111733', stars: 420, nebula,
      bodies: warden
        ? [{ kind: 'ringed', x: 0.5, y: 1.0, size: 0.5, color: '#b98a6a', color2: '#6a3fb5', parallax: 0 }]
        : [{ kind: 'planet', x: planetX, y: 1.0, size: 0.38, color: fac === 'raider' ? '#c4531e' : '#2f7d9e', color2: '#1b2448', seed, parallax: 0 }],
    },
    sun: { azimuth: -70, elevation: 30, color: '#fff0d8', intensity: 2.0, shadows: false },
    ambient: { sky: '#8fa0ff', ground: '#3b2f4f', intensity: 1.15 },
    fog: null,
    bloom: { strength: 0.6, radius: 0.35, threshold: 1.05 },
    tiltShift: 0,
    grade: { exposure: 1, contrast: 1.05, saturation: 1.08, tint: '#f4f6ff', vignette: 0.45, grain: 0.02 },
    particles: [],
    camera: { distance: 20, pitch: 0, fov: 32, lead: 0 },
    spriteFloor: 0.5,
  };
}
