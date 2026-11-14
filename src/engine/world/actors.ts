// Actors: upright pixel sprites anchored at the feet, with silhouette shadows, directional animation
// (idle/walk + facing -> idle_down...; left mirrors right when missing), hover/bob, flash/tint, glow masks,
// nameplates, path following and simple NPC behaviors (idle, wander, patrol).

import * as THREE from 'three';
import type { CharacterOpts, Dir4, SpriteSheet } from '../../contracts/art';
import type { RNG } from '../core/rng';
import type { Particles } from '../render/particles';
import { createSpriteMaterial, setFlash, setGlowTint, setTint, SPRITE_GLOW_I, type SpriteMaterial } from '../render/spritemat';
import type { SpriteTex, TextureBank } from '../render/textures';
import type { Body, Collision, MoveMode } from './collision';
import { SPRITE_LEAN, setFrameUV, spriteQuad } from './props';

export type SpriteRef = string | { character: CharacterOpts };

export type Behavior =
  | { type: 'idle'; facing?: Dir4 }
  | { type: 'wander'; radius?: number; pause?: [number, number]; home?: { x: number; z: number } }
  | { type: 'patrol'; points: [number, number][]; pause?: number; loop?: boolean };

export interface ActorOpts {
  id?: string;
  sprite: SpriteRef;
  x: number;
  z: number;
  facing?: Dir4;
  /** Collision radius (default 0.3). */
  radius?: number;
  /** Blocks other actors (default true for NPCs). */
  solid?: boolean;
  mode?: MoveMode;
  /** Height above the ground in units (hovering robots). Defaults to the sheet's hover. */
  hover?: number;
  /** Bob amplitude in units (default 0.06 when hovering). */
  bob?: number;
  /** Walk speed for walkTo/behaviors (units/s, default 2.2). */
  speed?: number;
  /** Optional nameplate text drawn above the head. */
  name?: string;
  nameColor?: string;
  behavior?: Behavior;
  shadow?: boolean;
  /** Backward lean in radians (default SPRITE_LEAN). */
  lean?: number;
  /** Emissive (glow-mask) intensity multiplier, default 1 (= the engine's sprite glow level). 0 turns the glow off. */
  glow?: number;
  /** Keep this actor visible through walls (see-through occlusion). The player and robot default to true. */
  xray?: boolean;
}

/** What actors need from their world (implemented by WorldScene). */
export interface ActorHost {
  readonly bank: TextureBank;
  readonly collision: Collision;
  readonly particles: Particles;
  readonly rng: RNG;
  readonly root: THREE.Object3D;
  removeActor(a: Actor): void;
}

const DIRS: readonly Dir4[] = ['down', 'up', 'left', 'right'];

interface Resolved {
  key: string;
  mirror: boolean;
}

const resolveCache = new WeakMap<SpriteSheet, Map<string, Resolved>>();

/** Resolve an animation name against a sheet, applying facing and left/right mirroring. */
export function resolveAnim(sheet: SpriteSheet, name: string, facing: Dir4): Resolved {
  let cache = resolveCache.get(sheet);
  if (!cache) resolveCache.set(sheet, (cache = new Map()));
  const ck = `${name}|${facing}`;
  const hit = cache.get(ck);
  if (hit) return hit;
  const a = sheet.anims;
  let base = name;
  let dir: Dir4 = facing;
  const us = name.lastIndexOf('_');
  if (us > 0 && (DIRS as string[]).includes(name.slice(us + 1))) {
    base = name.slice(0, us);
    dir = name.slice(us + 1) as Dir4;
  }
  const tryDir = (b: string): Resolved | null => {
    if (a[`${b}_${dir}`]) return { key: `${b}_${dir}`, mirror: false };
    if (dir === 'left' && a[`${b}_right`]) return { key: `${b}_right`, mirror: true };
    if (dir === 'right' && a[`${b}_left`]) return { key: `${b}_left`, mirror: true };
    if (a[b]) return { key: b, mirror: false };
    return null;
  };
  const alt = base === 'walk' ? 'move' : base === 'move' ? 'walk' : null;
  const r: Resolved =
    tryDir(base) ??
    (alt ? tryDir(alt) : null) ??
    tryDir('idle') ??
    (a.idle_down ? { key: 'idle_down', mirror: false } : { key: Object.keys(a)[0] ?? '', mirror: false });
  cache.set(ck, r);
  return r;
}

let nextId = 1;

export class Actor {
  readonly id: string;
  readonly host: ActorHost;
  x: number;
  z: number;
  /** Previous-tick position (render interpolation). */
  px: number;
  pz: number;
  /** Smoothed ground height. */
  y = 0;
  hover: number;
  bob: number;
  facing: Dir4;
  vx = 0;
  vz = 0;
  speed: number;
  readonly body: Body;
  nameplate: string | null;
  nameColor: string;
  behavior: Behavior | null;
  /** When true, idle/walk animation follows velocity automatically. */
  autoAnim = true;
  /** Set by controllers: actor is driven externally (player/follower), behaviors pause. */
  controlled = false;
  /** Pauses behaviors (talking, cutscenes). */
  busy = false;
  visible = true;
  removed = false;
  /** Free-form data for game code. */
  data: Record<string, unknown> = {};

  sprite!: SpriteTex;
  readonly mesh: THREE.Mesh;
  private geo!: THREE.BufferGeometry;
  private mat!: SpriteMaterial;
  private animName = 'idle';
  private manual: string | null = null;
  private manualThen: 'auto' | 'hold' = 'hold';
  private animKey = '';
  private mirror = false;
  private animT = 0;
  private frame = -1;
  private frameMirror = false;
  private flashT = 0;
  private flashDur = 0;
  private flashColor = '#ffffff';
  private bobT = 0;
  private lean: number;
  private path: { x: number; z: number }[] | null = null;
  private pathStuck = 0;
  private behaviorT = 0;
  private behaviorIdx = 0;
  private wanderTarget: { x: number; z: number } | null = null;
  private home: { x: number; z: number };
  /** Called when a path finishes (true) or fails (false). */
  private pathCb: ((ok: boolean) => void) | null = null;
  private glowMul = 1;
  /** Walls between the camera and this actor dissolve around it (WorldScene passes it to the renderer). */
  xray = false;

  constructor(host: ActorHost, o: ActorOpts) {
    this.host = host;
    this.id = o.id ?? `actor${nextId++}`;
    this.x = this.px = o.x;
    this.z = this.pz = o.z;
    this.home = { x: o.x, z: o.z };
    this.facing = o.facing ?? 'down';
    this.speed = o.speed ?? 2.2;
    this.nameplate = o.name ?? null;
    this.nameColor = o.nameColor ?? '#d6dde9';
    this.behavior = o.behavior ?? null;
    this.lean = o.lean ?? SPRITE_LEAN;
    this.mesh = new THREE.Mesh();
    this.mesh.castShadow = o.shadow ?? true;
    this.mesh.receiveShadow = false;
    this.mesh.rotation.x = -this.lean;
    this.mesh.name = `actor:${this.id}`;
    this.mesh.userData.noXray = true;
    this.glowMul = Math.max(0, o.glow ?? 1);
    this.xray = !!o.xray;
    this.setSprite(o.sprite);
    this.hover = o.hover ?? this.sprite.sheet.hover ?? 0;
    this.bob = o.bob ?? (this.hover > 0 ? 0.06 : 0);
    this.body = { x: o.x, z: o.z, r: o.radius ?? 0.3, mode: o.mode ?? (this.hover > 0 ? 'hover' : 'walk'), ground: 0, solid: o.solid ?? true };
    this.body.ground = host.collision.groundAt(o.x, o.z, this.body.mode, 0);
    this.y = this.body.ground;
    host.collision.bodies.add(this.body);
    host.root.add(this.mesh);
    this.bobT = host.rng.range(0, 6);
    this.syncMesh(1);
  }

  get sheet(): SpriteSheet {
    return this.sprite.sheet;
  }
  get radius(): number {
    return this.body.r;
  }
  get mode(): MoveMode {
    return this.body.mode;
  }
  set mode(m: MoveMode) {
    this.body.mode = m;
  }
  /** Height of the sprite in units (for nameplates, bubbles). */
  get height(): number {
    return (this.sprite.sheet.anchorY ?? this.sprite.sheet.frameH) / 16;
  }

  /** Swap the sprite sheet (keeps animation name). */
  setSprite(ref: SpriteRef): void {
    const st = this.host.bank.sprite(ref);
    if (st === this.sprite) return;
    this.sprite = st;
    const sh = st.sheet;
    const oldGeo = this.geo;
    const oldMat = this.mat;
    this.geo = spriteQuad(sh.frameW, sh.frameH, sh.anchorX ?? sh.frameW / 2, sh.anchorY ?? sh.frameH, 0, st.cols, st.rows, false);
    this.mat = createSpriteMaterial(st.map, st.glow, SPRITE_GLOW_I * this.glowMul);
    if (oldMat) {
      // carry flash/tint state over
      this.mat.userData.sprite.uTint.value.copy(oldMat.userData.sprite.uTint.value);
      this.mat.userData.sprite.uGlowTint.value.copy(oldMat.userData.sprite.uGlowTint.value);
    }
    this.mesh.geometry = this.geo;
    this.mesh.material = this.mat;
    this.mesh.customDepthMaterial = st.depth;
    oldGeo?.dispose();
    oldMat?.dispose();
    this.frame = -1;
    this.animKey = '';
    this.applyAnim(true);
  }

  /**
   * Play an animation by base name ('walk', 'ability') or exact key ('idle_down'). Directional names follow
   * `facing`. Pass null to return to automatic idle/walk. `then: 'auto'` returns to auto after a one-shot.
   */
  play(name: string | null, opts: { restart?: boolean; then?: 'auto' | 'hold' } = {}): void {
    if (name === null) {
      this.manual = null;
      this.applyAnim(false);
      return;
    }
    const changed = this.manual !== name;
    this.manual = name;
    this.manualThen = opts.then ?? 'hold';
    if (changed || opts.restart) this.animT = 0;
    this.applyAnim(!!opts.restart);
  }

  /** Face a direction, a point or another actor. */
  face(target: Dir4 | { x: number; z: number }): void {
    if (typeof target === 'string') this.facing = target;
    else this.facing = dirTo(target.x - this.x, target.z - this.z, this.facing);
  }

  /** Flash a color over the sprite, fading out over `sec`. */
  flash(color = '#ffffff', sec = 0.15): void {
    this.flashColor = color;
    this.flashT = this.flashDur = Math.max(0.01, sec);
  }

  /** Persistent tint: amount 0..1 toward grey * color (hushed robots: tint('#9aa0b0', 0.85)). */
  tint(color: string, amount: number): void {
    setTint(this.mat, color, amount);
  }

  /** Emissive (glow-mask) intensity multiplier (1 = default level, 0 = off). Survives setSprite. */
  get glow(): number {
    return this.glowMul;
  }
  set glow(v: number) {
    this.glowMul = Math.max(0, isFinite(v) ? v : 1);
    this.mat.userData.sprite.uGlowI.value = SPRITE_GLOW_I * this.glowMul;
  }

  /** Override the glow-mask color (hushed eyes glow magenta). amount 0 restores the sprite's own colors. */
  glowTint(color: string, amount = 1): void {
    setGlowTint(this.mat, color, amount);
  }

  show(): void {
    this.visible = true;
    this.mesh.visible = true;
  }
  hide(): void {
    this.visible = false;
    this.mesh.visible = false;
  }

  remove(): void {
    if (this.removed) return;
    this.host.removeActor(this);
  }

  /** Internal: free GPU resources (called by the host). */
  dispose(): void {
    this.removed = true;
    this.host.collision.bodies.delete(this.body);
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
    this.pathCb?.(false);
    this.pathCb = null;
  }

  /** Teleport (no interpolation smear). */
  place(x: number, z: number): void {
    this.x = this.px = this.body.x = x;
    this.z = this.pz = this.body.z = z;
    this.body.ground = this.host.collision.groundAt(x, z, this.body.mode, this.body.ground);
    this.y = this.body.ground;
    this.vx = this.vz = 0;
    this.syncMesh(1);
  }

  /** Move with collision by (dx, dz). Returns true if blocked. */
  move(dx: number, dz: number): boolean {
    this.body.x = this.x;
    this.body.z = this.z;
    const hit = this.host.collision.move(this.body, dx, dz);
    this.x = this.body.x;
    this.z = this.body.z;
    return hit;
  }

  /** Start walking along an A* path to (x, z). cb(true) on arrival, cb(false) if unreachable/stuck. */
  walkTo(x: number, z: number, cb?: (ok: boolean) => void): boolean {
    this.pathCb?.(false);
    this.pathCb = cb ?? null;
    const p = this.host.collision.findPath(this.x, this.z, x, z, { mode: this.body.mode, r: this.body.r });
    if (!p) {
      this.path = null;
      const f = this.pathCb;
      this.pathCb = null;
      f?.(false);
      return false;
    }
    this.path = p;
    this.pathStuck = 0;
    return true;
  }

  stopWalking(): void {
    this.path = null;
    this.vx = this.vz = 0;
    const f = this.pathCb;
    this.pathCb = null;
    f?.(false);
  }

  get walking(): boolean {
    return !!this.path;
  }

  /** Called at the start of each tick by the host. */
  savePrev(): void {
    this.px = this.x;
    this.pz = this.z;
  }

  update(dt: number): void {
    if (!this.controlled) {
      if (this.path) this.followPath(dt);
      else if (!this.busy) this.runBehavior(dt);
      else {
        this.vx = 0;
        this.vz = 0;
      }
    }
    // ground smoothing (steps, hover over liquids)
    const g = this.body.ground;
    this.y += (g - this.y) * Math.min(1, dt * 14);
    if (Math.abs(g - this.y) < 0.002) this.y = g;
    this.bobT += dt;
    if (this.flashT > 0) {
      this.flashT -= dt;
      setFlash(this.mat, this.flashColor, Math.max(0, this.flashT / this.flashDur));
    }
    this.animT += dt;
    this.applyAnim(false);
  }

  private followPath(dt: number): void {
    const p = this.path!;
    const t = p[0];
    const dx = t.x - this.x, dz = t.z - this.z;
    const d = Math.hypot(dx, dz);
    const step = this.speed * dt;
    if (d <= Math.max(0.05, step)) {
      this.move(dx, dz);
      p.shift();
      if (!p.length) {
        this.path = null;
        this.vx = this.vz = 0;
        const f = this.pathCb;
        this.pathCb = null;
        f?.(true);
      }
      return;
    }
    const ox = this.x, oz = this.z;
    this.move((dx / d) * step, (dz / d) * step);
    this.vx = (this.x - ox) / dt;
    this.vz = (this.z - oz) / dt;
    this.facing = dirTo(dx, dz, this.facing);
    const moved = Math.hypot(this.x - ox, this.z - oz);
    if (moved < step * 0.2) {
      this.pathStuck += dt;
      if (this.pathStuck > 1.2) {
        this.path = null;
        this.vx = this.vz = 0;
        const f = this.pathCb;
        this.pathCb = null;
        f?.(false);
      }
    } else this.pathStuck = 0;
  }

  private runBehavior(dt: number): void {
    const b = this.behavior;
    this.vx = this.vz = 0;
    if (!b) return;
    if (b.type === 'idle') {
      if (b.facing) this.facing = b.facing;
      return;
    }
    this.behaviorT -= dt;
    if (this.behaviorT > 0) return;
    const rng = this.host.rng;
    if (b.type === 'wander') {
      const home = b.home ?? this.home;
      const r = b.radius ?? 3;
      for (let tries = 0; tries < 6; tries++) {
        const a = rng.range(0, Math.PI * 2), rr = rng.range(0.5, r);
        const tx = home.x + Math.cos(a) * rr, tz = home.z + Math.sin(a) * rr;
        if (!this.host.collision.blockedAt(tx, tz, this.body.r, this.body.mode, this.body.ground)) {
          this.walkTo(tx, tz);
          break;
        }
      }
      const pause = b.pause ?? [1.5, 4];
      this.behaviorT = rng.range(pause[0], pause[1]);
    } else if (b.type === 'patrol') {
      if (!b.points.length) return;
      const pt = b.points[this.behaviorIdx % b.points.length];
      this.walkTo(pt[0], pt[1]);
      this.behaviorIdx++;
      if (b.loop === false && this.behaviorIdx >= b.points.length) this.behavior = { type: 'idle' };
      this.behaviorT = b.pause ?? 0.6;
    }
  }

  private applyAnim(force: boolean): void {
    let name: string;
    if (this.manual) name = this.manual;
    else {
      const moving = this.vx * this.vx + this.vz * this.vz > 0.09;
      name = moving ? 'walk' : 'idle';
    }
    const sheet = this.sprite.sheet;
    const r = resolveAnim(sheet, name, this.facing);
    if (r.key !== this.animKey) {
      // keep the walk cycle phase when only the direction changes
      const sameBase = this.animName === name;
      this.animKey = r.key;
      if (!sameBase) this.animT = 0;
      this.animName = name;
    }
    this.mirror = r.mirror;
    const def = sheet.anims[r.key];
    let f = 0;
    if (def && def.frames.length) {
      const n = def.frames.length;
      let i = Math.floor(this.animT * def.fps);
      if (def.loop === false) {
        if (i >= n) {
          i = n - 1;
          if (this.manual && this.manualThen === 'auto') {
            this.manual = null;
          }
        }
      } else i %= n;
      f = def.frames[i];
    }
    if (force || f !== this.frame || this.mirror !== this.frameMirror) {
      this.frame = f;
      this.frameMirror = this.mirror;
      setFrameUV(this.geo, f, this.sprite.cols, this.sprite.rows, this.mirror);
    }
  }

  /** True when a non-looping manual animation has reached its last frame. */
  get animDone(): boolean {
    const def = this.sprite.sheet.anims[this.animKey];
    if (!def || def.loop !== false) return false;
    return Math.floor(this.animT * def.fps) >= def.frames.length - 1;
  }

  /** Position the mesh (alpha interpolates between the previous and current tick). */
  syncMesh(alpha: number): void {
    const x = this.px + (this.x - this.px) * alpha;
    const z = this.pz + (this.z - this.pz) * alpha;
    const bob = this.bob ? Math.sin(this.bobT * 2.4) * this.bob : 0;
    this.mesh.position.set(x, this.y + this.hover + bob, z);
  }

  /** World position of the top of the head (nameplates, prompts). */
  headPos(): { x: number; y: number; z: number } {
    return { x: this.mesh.position.x, y: this.mesh.position.y + this.height * Math.cos(this.lean) + 0.15, z: this.mesh.position.z - this.height * Math.sin(this.lean) };
  }
}

/** Facing from a direction vector, with hysteresis toward the current facing on diagonals. */
export function dirTo(dx: number, dz: number, current: Dir4 = 'down'): Dir4 {
  const ax = Math.abs(dx), az = Math.abs(dz);
  if (ax < 1e-6 && az < 1e-6) return current;
  const horiz = current === 'left' || current === 'right';
  const bias = 1.15;
  const useH = horiz ? ax * bias >= az : ax > az * bias;
  if (useH) return dx < 0 ? 'left' : 'right';
  return dz < 0 ? 'up' : 'down';
}
