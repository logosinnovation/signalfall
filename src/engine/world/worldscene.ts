// WorldScene: base class for every map-based scene. Subclass it and override setup(params):
//   loadMap(def) -> spawnPlayer(...) -> spawnRobot(...) -> addNpc / addInteractable / addTrigger / run(...)
// It owns its THREE objects (disposed on exit), actors, collision, camera rig, triggers, interactables, the
// player controller, the robot follower and a scene-scoped coroutine scheduler (cancelled on exit).

import * as THREE from 'three';
import type { Dir4 } from '../../contracts/art';
import type { AudioAPI } from '../../contracts/audio';
import type { Input } from '../core/input';
import type { RNG } from '../core/rng';
import type { Scene, SceneDebug } from '../core/scenes';
import { Scheduler, type Co, type Task } from '../core/script';
import type { Engine } from '../engine';
import type { Particles } from '../render/particles';
import { disposeTree, type Renderer } from '../render/renderer';
import type { TextureBank } from '../render/textures';
import type { UI } from '../ui/ui';
import { Actor, type ActorHost, type ActorOpts, type SpriteRef } from './actors';
import { CameraRig } from './camera';
import { Collision } from './collision';
import { FollowerController, type FollowOpts } from './follow';
import { WorldMap, type MapDef, type SpawnDef, type TileInfo } from './map';
import { facingVec, PlayerController, type PlayerTuning } from './player';
import { MAX_XRAY, type XrayTarget } from '../render/xray';
import { isDynamicProp, PropBuilder, propPivot, tickPropAnims, type CollisionBox, type CollisionSeg, type PropAnim, type PropDef } from './props';
import { Interactable, Trigger, type InteractableDef, type RegionFlags, type TriggerDef } from './triggers';

export interface PlayerSpawn {
  sprite: SpriteRef;
  /** Spawn name from the map, or a point. Default 'start' (or the map center). */
  at?: string | { x: number; z: number };
  facing?: Dir4;
  tuning?: Partial<PlayerTuning>;
  radius?: number;
  name?: string;
}

export interface RobotSpawn {
  sprite: SpriteRef;
  /** Hover height in units (default from the sheet). */
  hover?: number;
  /** Flying robots ignore ground gates (gaps, liquids, hazards). */
  flying?: boolean;
  name?: string;
  follow?: FollowOpts;
}

export interface NpcOpts extends ActorOpts {
  /** Talk handler (makes the NPC interactable). */
  talk?: () => Co<unknown> | void;
  talkLabel?: string;
  talkRadius?: number;
  /** Turn toward the player when talked to (default true). */
  faceOnTalk?: boolean;
}

/** Book-keeping for an unmerged prop group (map props with an id / dynamic, and addProp results). */
interface PropRec {
  id: string | null;
  group: THREE.Object3D;
  boxes: CollisionBox[];
  segs: CollisionSeg[];
  lights: { l: THREE.PointLight; intensity: number }[];
  /** Collision currently registered (false while hidden). */
  solid: boolean;
}

export class WorldScene implements Scene, ActorHost {
  readonly root = new THREE.Group();
  map!: WorldMap;
  collision!: Collision;
  player: Actor | null = null;
  robot: Actor | null = null;
  playerCtl: PlayerController | null = null;
  follower: FollowerController | null = null;
  readonly actors: Actor[] = [];
  readonly interactables = new Map<string, Interactable>();
  readonly triggers: Trigger[] = [];
  /** Scene-scoped coroutines (cancelled on exit). */
  readonly scripts = new Scheduler();
  readonly camera = new CameraRig();
  /** Player control toggle independent of cutscenes. */
  controlEnabled = true;
  /** Hide this scene's HUD (hud() and the built-in objective/banner stay engine-controlled). */
  hudVisible = true;
  /** Show NPC nameplates (default true). */
  showNameplates = true;
  /** Interactable currently under the prompt. */
  focused: Interactable | null = null;
  /** Map props that had an id: their own group, positioned at the prop's (x, 0, z). */
  readonly props = new Map<string, THREE.Object3D>();
  private propRecs = new Map<THREE.Object3D, PropRec>();
  private propAnims: PropAnim[] = [];
  private propAnimT = 0;
  /**
   * Actor ids that stay visible through walls besides the player, the robot and actors with `xray: true`
   * (default: the partner and their robot, 'juno' and 'partner_robot'). At most 4 characters are revealed.
   */
  readonly xrayIds = new Set<string>(['juno', 'partner_robot']);
  private xrayList: XrayTarget[] = [];
  private locks = 0;
  private lights: THREE.PointLight[] = [];
  private regionNow: RegionFlags = {};
  private trigSeq = 0;
  private exited = false;

  constructor(readonly engine: Engine, readonly id: string) {}

  // ---------------- ActorHost ----------------
  get bank(): TextureBank {
    return this.engine.bank;
  }
  get particles(): Particles {
    return this.engine.renderer.particles;
  }
  get rng(): RNG {
    return this.engine.rng;
  }
  get input(): Input {
    return this.engine.input;
  }
  get ui(): UI {
    return this.engine.ui;
  }
  get audio(): AudioAPI {
    return this.engine.audio;
  }
  get renderer(): Renderer {
    return this.engine.renderer;
  }

  // ---------------- subclass hooks ----------------
  /** Build the scene: loadMap, spawnPlayer, spawnRobot, NPCs, triggers... */
  protected setup(params: unknown): void {
    void params;
  }
  /** Per-tick custom logic (after the player, actors and scripts have updated). */
  protected tick(dt: number): void {
    void dt;
  }
  /** Cleanup before the scene's objects are disposed. */
  protected teardown(): void {}
  /** Scene HUD drawn every frame (health bars, clocks...). */
  protected hud(ui: UI): void {
    void ui;
  }

  // ---------------- lifecycle (called by the engine) ----------------
  enter(params?: unknown): void {
    this.renderer.world.add(this.root);
    this.setup(params);
    if (!this.map) {
      console.warn(`[world] ${this.id}: setup() did not call loadMap(); using an empty map`);
      this.loadMap({ tiles: ['.'], legend: { '.': { tex: 'engine_floor' } } });
    }
    this.camera.setAspect(this.renderer.camera.aspect);
    // attach to the player unless setup placed the camera on purpose (camera.fixed, lookAt or follow = null)
    if (this.player && !this.camera.follow && !this.camera.fixed && !this.camera.detached) this.camera.follow = this.player;
    this.camera.snap();
    this.follower?.snap();
    this.updateRegions(true);
    this.preRender(1);
  }

  exit(): void {
    if (this.exited) return;
    this.exited = true;
    try {
      this.teardown();
    } catch (e) {
      console.error(`[world] ${this.id}.teardown threw`, e);
    }
    this.scripts.cancelAll();
    for (const a of [...this.actors]) a.dispose();
    this.actors.length = 0;
    for (const l of this.lights) this.renderer.releaseLight(l);
    this.lights = [];
    disposeTree(this.root);
    this.propRecs.clear();
    this.props.clear();
    this.propAnims = [];
    this.interactables.clear();
    this.triggers.length = 0;
  }

  update(dt: number): void {
    for (const a of this.actors) a.savePrev();
    const active = this.controlActive;
    if (this.playerCtl && this.player && this.player.controlled)
      this.playerCtl.update(dt, this.input, active, this.map, this.audio, this.particles);
    // interaction
    this.focused = active && this.player ? this.findInteractable() : null;
    if (this.focused && this.input.pressed('interact')) {
      this.input.consume('interact', 'confirm');
      this.use(this.focused);
    }
    this.scripts.tick(dt);
    this.follower?.update(dt);
    for (const a of this.actors) if (!a.removed) a.update(dt);
    this.updateRegions(false);
    if (this.propAnims.length) {
      this.propAnimT += dt;
      tickPropAnims(this.propAnims, this.propAnimT);
    }
    this.tick(dt);
    this.camera.setAspect(this.renderer.camera.aspect);
    this.camera.update(dt);
  }

  preRender(alpha: number): void {
    for (const a of this.actors) a.syncMesh(alpha);
    this.camera.apply(this.renderer.camera, alpha, this.engine.settings.get().shake);
    const f = this.camera.renderTarget(alpha);
    this.renderer.focus.set(f.x, 0, f.z);
    this.updateXray();
  }

  /** Characters revealed through walls this frame (player, robot, partner, actors with xray). */
  private updateXray(): void {
    const list = this.xrayList;
    let n = 0;
    const add = (a: Actor | null) => {
      if (!a || n >= MAX_XRAY || a.removed || !a.visible) return;
      for (let i = 0; i < n; i++) if (list[i].x === a.mesh.position.x && list[i].z === a.mesh.position.z) return;
      const t = list[n] ?? (list[n] = { x: 0, y: 0, z: 0, h: 1.5 });
      t.x = a.mesh.position.x;
      t.y = a.y;
      t.z = a.mesh.position.z;
      t.h = Math.max(0.6, a.mesh.position.y - a.y + a.height * 0.95);
      n++;
    };
    add(this.player);
    add(this.robot);
    for (const a of this.actors) if (a !== this.player && a !== this.robot && (a.xray || this.xrayIds.has(a.id))) add(a);
    this.renderer.setXrayTargets(list, n);
  }

  drawUI(ui: UI): void {
    const showPrompts = !this.inCutscene && !ui.blocking;
    if (this.showNameplates)
      for (const a of this.actors) {
        if (!a.nameplate || !a.visible || a === this.player) continue;
        const h = a.headPos();
        const p = this.toUI(h.x, h.y + 0.1, h.z);
        if (!p) continue;
        const d = this.player ? Math.hypot(a.x - this.player.x, a.z - this.player.z) : 0;
        const alpha = Math.max(0, Math.min(1, (6 - d) / 2));
        if (alpha <= 0) continue;
        ui.text(a.nameplate, p.x, p.y - 9, { font: 'small', align: 'center', color: a.nameColor, shadow: true, alpha });
      }
    if (showPrompts && this.focused) {
      const it = this.focused;
      const a = it.def.actor;
      const y = a ? a.headPos().y + 0.35 : it.def.y ?? 1.6;
      const p = this.toUI(it.x, y, it.z);
      if (p) ui.prompt(p.x, p.y, this.input.glyph('interact'), it.label);
    }
    if (this.hudVisible) this.hud(ui);
  }

  focus(): { x: number; y?: number; z: number } | null {
    return this.player ? { x: this.player.x, y: this.player.y, z: this.player.z } : { x: this.camera.x, z: this.camera.z };
  }

  readonly debug: SceneDebug = {
    player: () => (this.player ? { x: +this.player.x.toFixed(3), z: +this.player.z.toFixed(3) } : null),
    teleport: (x, z) => this.teleportPlayer(x, z),
    interactables: () =>
      [...this.interactables.values()].filter((i) => i.enabled).map((i) => ({ id: i.id, x: +i.x.toFixed(2), z: +i.z.toFixed(2), label: i.label })),
    interact: (id, opts) => {
      const it = this.interactables.get(id);
      if (!it) {
        console.warn(`[world] interact: no interactable "${id}" in ${this.id}`);
        return false;
      }
      if (!it.enabled) {
        console.warn(`[world] interact: "${id}" is disabled`);
        return false;
      }
      if (opts?.strict) {
        const why = this.interactBlocker(it);
        if (why) {
          console.warn(`[world] interact (strict): "${id}" refused: ${why}`);
          return false;
        }
      }
      this.use(it);
      return true;
    },
  };

  // ---------------- building API ----------------
  /** Build the map: tiles, props, lights, regions, env, camera framing, music. */
  loadMap(def: MapDef): WorldMap {
    if (this.map) console.warn(`[world] ${this.id}: loadMap called twice`);
    this.map = new WorldMap(def);
    this.collision = new Collision(this.map);
    this.renderer.setEnv(def.env);
    this.camera.configure(this.renderer.env.camera);
    this.camera.bounds = this.map.bounds;
    this.root.add(this.map.build(this.bank));
    const pb = new PropBuilder(this.bank, this.renderer, this.engine.extrudeCache);
    const dyn: PropDef[] = [];
    for (const p of def.props ?? []) {
      if (isDynamicProp(p)) dyn.push(p);
      else pb.add(p);
    }
    const res = pb.finish();
    this.root.add(res.group);
    for (const b of res.boxes) this.collision.addBox(b);
    for (const s of res.segs) this.collision.addSeg(s);
    this.lights.push(...res.lights);
    this.propAnims.push(...res.anims);
    for (const [k, v] of res.byId) this.props.set(k, v);
    // id'd / dynamic props: one unmerged group each (removable, toggleable, movable)
    for (const p of dyn) this.addProp(p);
    for (const l of def.lights ?? []) {
      const pl = this.renderer.allocLight(l.x, l.y ?? 1.5, l.z, l.color ?? '#ffb85c', l.intensity ?? 4, l.range ?? 6);
      if (pl) this.lights.push(pl);
      else this.engine.warnOnce(`lights:${this.id}`, `[world] ${this.id}: more than 8 point lights; extra lights skipped`);
    }
    for (const r of def.regions ?? []) this.addTrigger({ id: r.id, rect: r.rect, flags: r.flags });
    try {
      if (def.music !== undefined) {
        if (def.music === null) this.audio.stopMusic(1);
        else this.audio.playMusic(def.music);
      }
      if (def.ambience !== undefined) this.audio.ambience(def.ambience);
    } catch (e) {
      console.warn('[world] audio start failed', e);
    }
    return this.map;
  }

  /** Named spawn point from the map (warns and returns the map center when missing). */
  spawnPoint(name: string): SpawnDef {
    const s = this.map?.def.spawns?.[name];
    if (s) return s;
    this.engine.warnOnce(`spawn:${this.id}:${name}`, `[world] ${this.id}: no spawn "${name}"`);
    const b = this.map.bounds;
    return { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 };
  }

  private resolveAt(at: string | { x: number; z: number } | undefined, fallback: string): SpawnDef {
    if (at && typeof at === 'object') return at;
    return this.spawnPoint(at ?? fallback);
  }

  spawnPlayer(o: PlayerSpawn): Actor {
    if (this.player) this.removeActor(this.player);
    const sp = this.resolveAt(o.at, 'start');
    const a = this.addActor({ id: 'player', sprite: o.sprite, x: sp.x, z: sp.z, facing: o.facing ?? sp.facing ?? 'down', radius: o.radius ?? 0.3, solid: false, name: o.name, xray: true });
    this.player = a;
    this.playerCtl = new PlayerController(a, o.tuning);
    if (!this.camera.fixed) this.camera.follow = a;
    if (this.robot) {
      this.follower = new FollowerController(this.robot, a, this.followOpts);
      this.follower.snap();
    }
    return a;
  }

  private followOpts: FollowOpts = {};

  /** Spawn the companion robot beside the player (call after spawnPlayer). */
  spawnRobot(o: RobotSpawn): Actor {
    if (this.robot) this.removeActor(this.robot);
    const p = this.player;
    const a = this.addActor({
      id: 'robot',
      sprite: o.sprite,
      x: (p?.x ?? 0) + 1,
      z: (p?.z ?? 0) + 0.3,
      hover: o.hover,
      mode: o.flying ? 'fly' : (o.hover ?? this.bank.sprite(o.sprite).sheet.hover ?? 0) > 0 ? 'hover' : 'walk',
      solid: false,
      radius: 0.28,
      name: o.name,
      xray: true,
    });
    this.robot = a;
    if (p) {
      this.followOpts = { leaderSpeed: this.playerCtl?.tuning.speed, ...o.follow };
      this.follower = new FollowerController(a, p, this.followOpts);
      this.follower.snap();
    }
    return a;
  }

  addActor(o: ActorOpts): Actor {
    if (!this.collision) {
      console.warn(`[world] ${this.id}: spawning before loadMap(); using an empty map`);
      this.loadMap({ tiles: ['.'], legend: { '.': { tex: 'engine_floor' } } });
    }
    const a = new Actor(this, o);
    this.actors.push(a);
    return a;
  }

  /** NPC with optional behavior and talk handler (creates a "Talk" interactable that follows it). */
  addNpc(o: NpcOpts): Actor {
    const a = this.addActor({ solid: true, ...o });
    if (o.talk) {
      const talk = o.talk;
      this.addInteractable({
        id: `talk:${a.id}`,
        x: a.x,
        z: a.z,
        actor: a,
        label: o.talkLabel ?? 'Talk',
        radius: o.talkRadius ?? 1.5,
        handler: () => this.talkCo(a, talk, o.faceOnTalk ?? true),
      });
    }
    return a;
  }

  private *talkCo(a: Actor, talk: () => Co<unknown> | void, faceIt: boolean): Co {
    const prevFacing = a.facing;
    a.busy = true;
    a.stopWalking();
    if (faceIt && this.player) a.face(this.player);
    try {
      const r = talk();
      if (r && typeof (r as Co<unknown>).next === 'function') yield r as Co<unknown>;
    } finally {
      a.busy = false;
      if (faceIt && a.behavior?.type === 'idle') a.facing = a.behavior.facing ?? prevFacing;
    }
  }

  removeActor(a: Actor): void {
    const i = this.actors.indexOf(a);
    if (i >= 0) this.actors.splice(i, 1);
    for (const [k, it] of this.interactables) if (it.def.actor === a) this.interactables.delete(k);
    if (a === this.player) {
      this.player = null;
      this.playerCtl = null;
      this.follower = null;
    }
    if (a === this.robot) {
      this.robot = null;
      this.follower = null;
    }
    a.dispose();
  }

  actor(id: string): Actor | undefined {
    return this.actors.find((a) => a.id === id);
  }

  addInteractable(def: InteractableDef): Interactable {
    if (this.interactables.has(def.id)) console.warn(`[world] ${this.id}: interactable "${def.id}" replaced`);
    const it = new Interactable(def);
    this.interactables.set(def.id, it);
    return it;
  }

  removeInteractable(id: string): void {
    this.interactables.delete(id);
  }

  addTrigger(def: TriggerDef): Trigger {
    const t = new Trigger(def, def.id ?? `trigger${++this.trigSeq}`);
    this.triggers.push(t);
    return t;
  }

  removeTrigger(t: Trigger | string): void {
    const i = this.triggers.findIndex((x) => x === t || x.id === t);
    if (i >= 0) this.triggers.splice(i, 1);
  }

  /**
   * Add an unmerged prop after load (also used for map props with an id or dynamic: true). Its collision and lamp
   * light are registered too. Returns its group, positioned at the prop's (x, 0, z): moving the group moves the
   * visual (collision and lights stay where they were built). A def with an id is also stored in `props`.
   */
  addProp(def: PropDef): THREE.Object3D {
    const pb = new PropBuilder(this.bank, this.renderer, this.engine.extrudeCache);
    pb.markers = false;
    pb.add(def);
    const res = pb.finish(propPivot(def));
    if (def.id) res.group.name = def.id;
    this.root.add(res.group);
    for (const b of res.boxes) this.collision.addBox(b);
    for (const s of res.segs) this.collision.addSeg(s);
    this.lights.push(...res.lights);
    this.propAnims.push(...res.anims);
    const rec: PropRec = {
      id: def.id ?? null,
      group: res.group,
      boxes: res.boxes,
      segs: res.segs,
      lights: res.lights.map((l) => ({ l, intensity: l.intensity })),
      solid: true,
    };
    this.propRecs.set(res.group, rec);
    if (def.id) {
      if (this.props.has(def.id)) this.engine.warnOnce(`prop-id:${this.id}:${def.id}`, `[world] ${this.id}: prop id "${def.id}" used twice; the last one wins`);
      this.props.set(def.id, res.group);
    }
    return res.group;
  }

  /** The group of a prop with this id (map props with an id, or addProp with an id). */
  prop(id: string): THREE.Object3D | undefined {
    return this.props.get(id);
  }

  private propRec(ref: THREE.Object3D | string): PropRec | undefined {
    const obj = typeof ref === 'string' ? this.props.get(ref) : ref;
    return obj ? this.propRecs.get(obj) : undefined;
  }

  /**
   * Show or hide an unmerged prop (by id or object). Hiding also removes its collision and darkens its lamp light;
   * showing restores both. Returns false when the prop is unknown.
   */
  setPropVisible(ref: THREE.Object3D | string, visible: boolean): boolean {
    const r = this.propRec(ref);
    if (!r) {
      this.engine.warnOnce(`prop-vis:${this.id}:${String(typeof ref === 'string' ? ref : ref.name)}`, `[world] ${this.id}: setPropVisible: unknown prop "${typeof ref === 'string' ? ref : ref.name}"`);
      return false;
    }
    r.group.visible = visible;
    if (visible && !r.solid) {
      r.boxes = r.boxes.map((b) => ({ ...b }));
      for (const b of r.boxes) this.collision.addBox(b);
      for (const s of r.segs) this.collision.addSeg(s);
      r.solid = true;
    } else if (!visible && r.solid) {
      for (const b of r.boxes) this.collision.removeBox(b);
      for (const s of r.segs) this.collision.removeSeg(s);
      r.solid = false;
    }
    for (const x of r.lights) x.l.intensity = visible ? x.intensity : 0;
    return true;
  }

  /**
   * Remove an unmerged prop (by id or object): frees its GPU resources, drops its collision and returns its light to
   * the pool. Works for addProp results and map props with an id / dynamic. Other objects are just disposed.
   */
  removeProp(ref: THREE.Object3D | string): void {
    const r = this.propRec(ref);
    if (r) {
      if (r.solid) {
        for (const b of r.boxes) this.collision.removeBox(b);
        for (const s of r.segs) this.collision.removeSeg(s);
      }
      for (const x of r.lights) {
        this.renderer.releaseLight(x.l);
        const i = this.lights.indexOf(x.l);
        if (i >= 0) this.lights.splice(i, 1);
      }
      this.propRecs.delete(r.group);
      if (r.id && this.props.get(r.id) === r.group) this.props.delete(r.id);
      disposeTree(r.group);
      return;
    }
    if (typeof ref === 'string') {
      this.engine.warnOnce(`prop-rm:${this.id}:${ref}`, `[world] ${this.id}: removeProp: unknown prop "${ref}"`);
      return;
    }
    disposeTree(ref);
  }

  // ---------------- scripts ----------------
  /** Run a scene-scoped coroutine (player keeps control). */
  run<T>(co: Co<T>, label = 'script'): Task<T> {
    return this.scripts.run(co, label);
  }

  /** Run a coroutine as a cutscene: player control locked, prompts hidden until it ends. */
  cutscene<T>(co: Co<T>, label = 'cutscene'): Task<T> {
    this.locks++;
    this.playerCtl?.stop();
    const t = this.scripts.run(co, label);
    t.then(() => {
      this.locks = Math.max(0, this.locks - 1);
    });
    return t;
  }

  get inCutscene(): boolean {
    return this.locks > 0;
  }

  /** Player input is applied this tick. */
  get controlActive(): boolean {
    return this.locks === 0 && this.controlEnabled && !this.engine.ui.blocking && !this.engine.scenes.transitioning;
  }

  /** Use an interactable as if the player pressed interact next to it. */
  use(it: Interactable): void {
    if (this.player) this.player.face({ x: it.x, z: it.z });
    const r = it.def.handler();
    if (!r || typeof (r as Co<unknown>).next !== 'function') return;
    if (it.def.lock ?? true) this.cutscene(r as Co<unknown>, `use:${it.id}`);
    else this.run(r as Co<unknown>, `use:${it.id}`);
  }

  /** Why a real key press could not use this interactable right now (null = it could). */
  interactBlocker(it: Interactable): string | null {
    if (!it.enabled) return 'disabled';
    if (!this.player) return 'no player';
    if (this.inCutscene) return 'a cutscene is running';
    if (this.engine.ui.blocking) return `modal "${this.engine.ui.top()?.id ?? '?'}" is open`;
    if (this.engine.scenes.transitioning) return 'a scene transition is running';
    if (!this.controlEnabled) return 'player control is disabled';
    const d = Math.hypot(it.x - this.player.x, it.z - this.player.z);
    const reach = it.radius + this.player.radius;
    if (d > reach + 1e-3) return `out of reach (${d.toFixed(2)} > ${reach.toFixed(2)})`;
    return null;
  }

  private findInteractable(): Interactable | null {
    const p = this.player!;
    const f = facingVec(p.facing);
    let best: Interactable | null = null;
    let bestScore = Infinity;
    for (const it of this.interactables.values()) {
      if (!it.enabled) continue;
      const dx = it.x - p.x, dz = it.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > it.radius + p.radius) continue;
      const dot = d > 1e-3 ? (dx * f.x + dz * f.z) / d : 1;
      if (dot < -0.2 && d > 0.75) continue; // behind the player
      const score = d - dot * 0.6;
      if (score < bestScore) {
        bestScore = score;
        best = it;
      }
    }
    return best;
  }

  // ---------------- regions ----------------
  private updateRegions(initial: boolean): void {
    const p = this.player;
    if (!p) return;
    const flags: RegionFlags = {};
    for (const t of [...this.triggers]) {
      if (!t.enabled) continue;
      const inside = t.contains(p.x, p.z);
      if (inside) Object.assign(flags, t.flags);
      if (inside === t.inside) continue;
      t.inside = inside;
      if (inside) {
        if (t.def.flags) this.engine.events.emit('region:enter', { scene: this.id, id: t.id, flags: t.def.flags, initial });
        if (t.def.onEnter && !(t.def.once && t.fired)) {
          t.fired = true;
          this.runHandler(t.def.onEnter(t), !!t.def.cutscene, `trigger:${t.id}`);
        }
      } else {
        if (t.def.flags) this.engine.events.emit('region:exit', { scene: this.id, id: t.id, flags: t.def.flags });
        if (t.def.onExit) this.runHandler(t.def.onExit(t), false, `trigger-exit:${t.id}`);
      }
    }
    this.regionNow = flags;
  }

  private runHandler(r: Co<unknown> | void, cut: boolean, label: string): void {
    if (!r || typeof (r as Co<unknown>).next !== 'function') return;
    if (cut) this.cutscene(r as Co<unknown>, label);
    else this.run(r as Co<unknown>, label);
  }

  /** Merged flags of every region the player is inside. */
  regionFlags(): RegionFlags {
    return this.regionNow;
  }

  inRegion(flag: string): boolean {
    return !!this.regionNow[flag];
  }

  // ---------------- helpers ----------------
  teleportPlayer(x: number, z: number, facing?: Dir4): void {
    if (!this.player) return;
    this.player.place(x, z);
    if (facing) this.player.facing = facing;
    this.playerCtl?.stop();
    this.follower?.snap();
    this.camera.snap();
  }

  tileAt(x: number, z: number): TileInfo | null {
    return this.map.tileAt(x, z);
  }

  /**
   * Runtime walkability change for gates (bridge over a chasm, ice over water, cooled lava, cleared rubble).
   * cells are grid coordinates (col = floor(x - origin.x), row = floor(z - origin.z)). Gameplay data only:
   * add a prop for the visual. Example — a finished bridge: patchTiles(cells, { kind: 'floor', walk: true, top: 0, mat: 'metal' }).
   */
  patchTiles(cells: ReadonlyArray<{ col: number; row: number }>, patch: Partial<Pick<TileInfo, 'kind' | 'walk' | 'top' | 'mat'>>): void {
    for (const c of cells) this.map.patchCell(c.col, c.row, patch);
    this.collision.invalidatePaths();
  }

  /** Undo patchTiles for these cells. */
  restoreTiles(cells: ReadonlyArray<{ col: number; row: number }>): void {
    for (const c of cells) this.map.restoreCell(c.col, c.row);
    this.collision.invalidatePaths();
  }

  /** World point -> UI virtual coordinates (null if behind the camera). */
  toUI(x: number, y: number, z: number): { x: number; y: number } | null {
    const p = this.renderer.project(x, y, z);
    if (p.behind) return null;
    return this.ui.fromCss(p.x, p.y);
  }
}
