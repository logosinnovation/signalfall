// The combat controller: Multi-Tool, enemies, projectiles, robot/partner AI, commanded abilities (1-4), player
// skills (Q/F), Partner Assist (R), defeated-machine Reboot/Salvage, managed gates, hazards and events.
// Attach with attachCombat(scene, opts); call update(dt) from the scene's tick and drawUI(ui) from its hud.

import * as THREE from 'three';
import type { SfxId } from '../../contracts/audio';
import { ABILITIES, ROBOT_XP_TABLE, type GateSite, type Hazard } from '../../contracts/gameplay';
import { ITEMS } from '../../contracts/gameplay';
import type { CrewMember, GameState, Role } from '../../contracts/state';
import { abilityStat, type AbilityStat } from '../upgrades/robot';
import {
  choose, dirTo, facingVec, fxRandom, type Actor, type Co, type FollowerController, type Interactable, type PlayerController, type UI,
  type WorldScene,
} from '../../engine';
import { RobotBrain, PartnerBrain, type AllyCtx } from './allies';
import {
  ability, ARMOR_MOD, ARMOR_MUL, ASSIST_COMBAT, ASSIST_COOLDOWN, enemyDef, ENERGY_REGEN, PLAYER_HIT_IFRAMES, PLAYER_SKILLS, ROBOT_SLOTS, TOOL,
} from './defs';
import { Enemy } from './enemies';
import { Fx } from './fx';
import { abilityOwner, canSolve, constructScrap, hazardDrain, sequenceFor, type GateSequence } from './gatelogic';
import { performGateSolution } from './gates';
import { drawCombatHUD } from './hud';
import { dist } from './steer';
import type { CombatController, CombatOptions, EnemyCtx, EnemyHandle, ShotOpts, SpawnOpts, Target } from './types';

interface Shot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  ally: boolean;
  dmg: number;
  life: number;
  sprite: THREE.Sprite;
  r: number;
  splash: number;
  pierce: boolean;
  kb: number;
  hit: Set<number>;
  color: string;
}

interface Effect {
  t: number;
  update(dt: number): boolean;
  end?(): void;
}

interface Barrier {
  kind: 'rect' | 'circle';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  x: number;
  z: number;
  r: number;
  hp: number;
  maxHp: number;
  /** Follows the player (shield bubble). */
  follow?: boolean;
  dead?: boolean;
  label: string;
}

interface Deployable {
  kind: 'decoy' | 'turret';
  x: number;
  z: number;
  hp: number;
  dead: boolean;
}

interface ManagedGate {
  site: GateSite;
  solved: boolean;
  it: Interactable | null;
}

/** Verb labels for gate prompts by visual sequence. */
const GATE_VERB: Record<GateSequence, string> = {
  bridge: 'Build a bridge', pontoon: 'Build a pontoon', platform: 'Build a platform', windbreak: 'Build a windbreak',
  fortify: 'Raise a shield wall', zip: 'Tether across', freeze: 'Freeze the water', cool: 'Cool the lava',
  calm: 'Calm the storm', foam: 'Foam bridge', catalyst: 'Dissolve the rubble', battery: 'Rig a bio-battery',
  blast: 'Demolish', topple: 'Topple the pylon', dismantle: 'Dismantle (slow)', vent: 'Crawl through the vent',
  hack: 'Hack the door', track: 'Follow the tracks', breach: 'Breach charge', recon: 'Recon flight',
  light: 'Scanner light', patch: 'Patch the power', bubble: 'Shield bubble',
};

const CREW_CODES = ['K', 'V', 'T', 'Q', 'R', 'M', 'S', 'D', 'N', 'L'];

let uidSeq = 1;

export class Combat implements CombatController, EnemyCtx, AllyCtx {
  readonly scene: WorldScene;
  readonly fx: Fx;
  readonly state: GameState;
  readonly opts: CombatOptions;
  readonly player: Actor;
  readonly robot: Actor;
  readonly role: Role;
  readonly partnerRole: Role;
  readonly robotRole: Role;
  readonly landing: { x: number; z: number };
  paused = false;
  hudVisible = true;

  readonly list: Enemy[] = [];
  private shots: Shot[] = [];
  private effects: Effect[] = [];
  readonly barriers: Barrier[] = [];
  readonly deployables: Deployable[] = [];
  private cds = new Map<string, number>();
  heat = 0;
  overheated = false;
  private fireT = 0;
  private coolT = 0;
  private aimFaceT = 0;
  aimX = 0;
  aimZ = 1;
  aimMouse = false;
  mouseWorld: { x: number; z: number } | null = null;
  private assistT = 0;
  downed = false;
  private aggroNow = false;
  private fightLinger = 0;
  private fighting = false;
  private stashed: FollowerController | null = null;
  cloakT = 0;
  readonly robotBrain: RobotBrain;
  readonly partnerBrain: PartnerBrain | null;
  readonly partnerRobotBrain: RobotBrain | null;
  private gates = new Map<string, ManagedGate>();
  /** Reboot hold in progress (HUD ring). */
  rebootHold: { enemy: Enemy; k: number } | null = null;
  private tickTargets: Target[] | null = null;
  private prevControlled: { a: Actor; c: boolean }[] = [];
  private prevSpeedMul = 1;
  private disposed = false;
  private raycaster = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private gateRunning = false;
  /** Recent damage flash for the HUD. */
  hurtFlash = 0;
  private time = 0;

  constructor(scene: WorldScene, opts: CombatOptions) {
    this.scene = scene;
    this.opts = opts;
    this.state = opts.state;
    this.player = opts.player;
    this.robot = opts.robot;
    this.role = opts.role;
    this.partnerRole = opts.partnerRole;
    this.robotRole = opts.state.robot.role ?? opts.role;
    this.landing = opts.landingZone ?? { x: opts.player.x, z: opts.player.z };
    this.hudVisible = opts.hud?.visible ?? true;
    this.fx = new Fx(scene.root);
    const st = this.state;
    this.robotBrain = new RobotBrain(this.robot, this.robotRole, this.player, 1, {
      get: () => st.robot.integrity,
      set: (v) => (st.robot.integrity = Math.max(0, Math.min(st.robot.integrityMax, v))),
      max: () => st.robot.integrityMax,
    });
    if (opts.partner) {
      this.partnerBrain = new PartnerBrain(opts.partner, this.player);
      this.claim(opts.partner);
    } else this.partnerBrain = null;
    if (opts.partnerRobot) {
      const leader = opts.partner ?? this.player;
      let pri = 100;
      const b: RobotBrain = new RobotBrain(opts.partnerRobot, this.partnerRole, leader, opts.partner ? -1 : -1, {
        get: () => pri,
        set: (v) => (pri = Math.max(0, Math.min(100, v))),
        max: () => 100,
      });
      this.partnerRobotBrain = b;
      this.claim(opts.partnerRobot);
    } else this.partnerRobotBrain = null;
    const ctl = this.playerCtl;
    if (ctl) {
      this.prevSpeedMul = ctl.speedMul;
      if (this.role === 'scout') ctl.speedMul = this.prevSpeedMul * 1.15;
    }
    for (const g of opts.gates ?? []) this.addGate(g, (opts.solvedGates ?? []).includes(g.id));
    const f = facingVec(this.player.facing);
    this.aimX = f.x;
    this.aimZ = f.z;
    try {
      scene.engine.registerDebug('combat', this.debugApi());
    } catch (e) {
      console.warn('[combat] registerDebug failed', e);
    }
  }

  private claim(a: Actor): void {
    this.prevControlled.push({ a, c: a.controlled });
    a.controlled = true;
    a.stopWalking();
  }

  // ───────────────────────── accessors ─────────────────────────
  get rng() {
    return this.scene.rng;
  }
  get playerCtl(): PlayerController | null {
    const c = this.scene.playerCtl;
    return c && c.actor === this.player ? c : null;
  }
  get enemies(): readonly EnemyHandle[] {
    return this.list;
  }
  get aggro(): boolean {
    return this.aggroNow;
  }
  get assistCharge(): number {
    return 1 - Math.max(0, this.assistT) / ASSIST_COOLDOWN;
  }
  get solvedGates(): readonly string[] {
    return [...this.gates.values()].filter((g) => g.solved).map((g) => g.site.id);
  }
  get robotLevel(): number {
    return this.state.robot.level;
  }
  get standby(): boolean {
    return this.state.robot.integrity <= 0;
  }
  get partnerName(): string {
    return (this.state.partner.name || 'Juno').split(' ')[0];
  }
  get robotName(): string {
    return this.state.robot.name || 'Robot';
  }
  cooldown(id: string): number {
    return Math.max(0, this.cds.get(id) ?? 0);
  }
  get robotSlots(): readonly string[] {
    return ROBOT_SLOTS[this.robotRole];
  }
  get skillSlots(): readonly string[] {
    return PLAYER_SKILLS[this.role];
  }

  // ───────────────────────── EnemyCtx / AllyCtx ─────────────────────────
  sfx(id: SfxId, opts?: { volume?: number; pitch?: number }): void {
    try {
      this.scene.audio.sfx(id, opts);
    } catch (e) {
      console.warn('[combat] sfx failed', e);
    }
  }

  shake(amount: number, sec: number): void {
    this.scene.camera.shake(amount, sec);
  }

  targets(): Target[] {
    if (this.tickTargets) return this.tickTargets;
    const out: Target[] = [];
    const p = this.player;
    if (!this.downed && this.cloakT <= 0 && !p.removed) out.push({ kind: 'player', actor: p, x: p.x, z: p.z, y: p.y, r: p.radius, weight: 1 });
    const pb = this.partnerBrain;
    if (pb && !pb.ko && !pb.actor.removed) out.push({ kind: 'partner', actor: pb.actor, x: pb.actor.x, z: pb.actor.z, y: pb.actor.y, r: pb.actor.radius, weight: 1.15 });
    const r = this.robot;
    if (!r.removed) out.push({ kind: 'robot', actor: r, x: r.x, z: r.z, y: r.y, r: r.radius, weight: this.standby ? 2.5 : 1.35 });
    const prb = this.partnerRobotBrain;
    if (prb && !prb.actor.removed) out.push({ kind: 'partnerRobot', actor: prb.actor, x: prb.actor.x, z: prb.actor.z, y: prb.actor.y, r: prb.actor.radius, weight: prb.standby ? 2.5 : 1.4 });
    for (const d of this.deployables) {
      if (d.dead) continue;
      out.push({ kind: d.kind, actor: null, x: d.x, z: d.z, y: 0, r: 0.4, weight: d.kind === 'decoy' ? 0.2 : 1.1, ref: d });
    }
    this.tickTargets = out;
    return out;
  }

  hurtTarget(t: Target, dmg: number, from: { x: number; z: number }): void {
    switch (t.kind) {
      case 'player':
        this.damagePlayer(dmg, from);
        break;
      case 'partner':
        if (this.partnerBrain) {
          if (this.inBubble(t.x, t.z)) this.blocked(t);
          else this.partnerBrain.hurt(this, dmg);
        }
        break;
      case 'robot':
        this.hurtRobot(this.robotBrain, dmg);
        break;
      case 'partnerRobot':
        if (this.partnerRobotBrain) this.hurtRobot(this.partnerRobotBrain, dmg);
        break;
      case 'decoy':
      case 'turret': {
        const d = t.ref as Deployable;
        d.hp -= dmg;
        this.fx.float(d.x, 1.1, d.z, String(Math.round(dmg)), '#a9b4c9');
        if (d.hp <= 0) d.dead = true;
        break;
      }
      case 'barricade':
        break;
    }
  }

  private hurtRobot(b: RobotBrain, dmg: number): void {
    const a = b.actor;
    if (this.inBubble(a.x, a.z)) return this.blocked({ x: a.x, z: a.z, y: a.y });
    const amount = Math.max(1, Math.round(dmg * 0.5));
    b.integrity.set(b.integrity.get() - amount);
    a.flash('#ff5a5f', 0.15);
    this.fx.float(a.x, a.y + a.hover + a.height + 0.2, a.z, String(amount), '#ffb3b3');
    this.sfx('shield_hit', { volume: 0.35, pitch: 1.4 });
  }

  private blocked(p: { x: number; z: number; y?: number }): void {
    this.fx.float(p.x, (p.y ?? 0) + 1.5, p.z, 'BLOCKED', '#6fe6ff');
    this.sfx('shield_hit', { volume: 0.5 });
  }

  hurtAllies(x: number, z: number, r: number, dmg: number, from: { x: number; z: number }): void {
    for (const t of this.targets()) if (Math.hypot(t.x - x, t.z - z) < r + t.r) this.hurtTarget(t, dmg, from);
    for (const b of this.barriers) {
      if (b.follow || b.dead) continue;
      const cx = Math.max(b.minX, Math.min(x, b.maxX)), cz = Math.max(b.minZ, Math.min(z, b.maxZ));
      if (b.kind === 'rect' && Math.hypot(cx - x, cz - z) < r) this.damageBarrier(b, dmg);
    }
  }

  enemyShot(o: ShotOpts): void {
    this.addShot(o, false);
  }

  allyShot(o: ShotOpts): void {
    this.addShot(o, true);
  }

  spawnMinion(id: string, x: number, z: number, parentUid: number): void {
    const parent = this.list.find((e) => e.uid === parentUid);
    const e = this.spawn(id, x, z, { group: parent?.group ?? `node${parentUid}`, aggro: true, home: parent?.home });
    e.parent = parentUid;
    e.actor.flash('#ff4fd8', 0.3);
    this.scene.particles.burst('glitch', x, 0.4, z, 8, { radius: 0.3 });
  }

  minionCount(parentUid: number): number {
    return this.list.filter((e) => e.parent === parentUid && e.alive).length;
  }

  alert(uid: number): void {
    const src = this.list.find((e) => e.uid === uid);
    if (!src) return;
    for (const e of this.list) {
      if (e === src || !e.alive || e.aggro || e.def.ai === 'grazer') continue;
      const sameGroup = src.group !== null && e.group === src.group;
      if (sameGroup || dist(e.actor, src.actor) < 5) {
        e.aggro = true;
        e.lostT = 0;
        if (e.state === 'idle' || e.state === 'return') e.setState('chase');
        e.actor.flash('#ff4fd8', 0.12);
      }
    }
  }

  nearestEnemy(x: number, z: number, r: number): Enemy | null {
    let best: Enemy | null = null, bd = r;
    for (const e of this.list) {
      if (!e.alive || e.def.ai === 'grazer' || (!e.aggro && e.def.ai !== 'warden_node')) continue;
      const d = Math.hypot(e.actor.x - x, e.actor.z - z);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  enemiesIn(x: number, z: number, r: number): Enemy[] {
    return this.list.filter((e) => (e.alive || e.state === 'flee') && Math.hypot(e.actor.x - x, e.actor.z - z) < r + e.def.radius);
  }

  // ───────────────────────── spawning ─────────────────────────
  spawnEnemy(id: string, x: number, z: number, opts: SpawnOpts = {}): EnemyHandle {
    return this.spawn(id, x, z, opts);
  }

  spawnGroup(id: string, x: number, z: number, count?: number, opts: SpawnOpts = {}): EnemyHandle[] {
    const def = enemyDef(id);
    const n = Math.max(1, count ?? def.pack);
    const group = opts.group ?? `grp${uidSeq}`;
    const out: Enemy[] = [];
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + this.rng.range(-0.3, 0.3);
      const r = n === 1 ? 0 : 0.7 + this.rng.range(0, 0.6) + (n > 4 ? 0.4 : 0);
      let px = x + Math.cos(ang) * r, pz = z + Math.sin(ang) * r;
      if (this.scene.collision.blockedAt(px, pz, def.radius, def.flying ? 'fly' : 'walk', 0)) {
        px = x;
        pz = z;
      }
      out.push(this.spawn(id, px, pz, { ...opts, group, home: opts.home ?? { x, z } }));
    }
    return out;
  }

  private spawn(id: string, x: number, z: number, opts: SpawnOpts): Enemy {
    const def = enemyDef(id);
    const actor = this.scene.addActor({
      id: `enemy_${def.id}_${uidSeq}`,
      sprite: def.sprite,
      x, z,
      facing: opts.facing ?? 'down',
      radius: def.radius,
      solid: def.ai !== 'swarmling',
      mode: def.flying ? 'fly' : 'walk',
      hover: def.hover,
      bob: def.flying ? 0.08 : def.hover > 0 ? 0.04 : 0,
      speed: def.speed,
    });
    actor.controlled = true;
    const e = new Enemy(uidSeq++, def, actor, {
      group: opts.group ?? null,
      home: opts.home ?? { x, z },
      hpMul: opts.hpMul ?? 1,
      dmgMul: opts.dmgMul ?? 1,
      rngCd: this.rng.range(0.4, 1.4),
    });
    e.aim = this.rng.range(0, Math.PI * 2);
    e.applyHushedLook(this);
    if (opts.aggro) {
      e.aggro = true;
      e.setState('chase');
    }
    this.list.push(e);
    return e;
  }

  clearEnemies(): void {
    for (const e of this.list) this.removeEnemy(e);
    this.list.length = 0;
  }

  private removeEnemy(e: Enemy): void {
    e.glitch?.stop();
    this.scene.removeInteractable(`combat:enemy:${e.uid}`);
    const shieldMesh = e.visuals.shield as THREE.Object3D | undefined;
    if (shieldMesh) this.fx.kill(shieldMesh);
    const laser = e.visuals.laser as THREE.Object3D | undefined;
    if (laser) this.fx.kill(laser);
    if (!e.actor.removed) e.actor.remove();
    e.state = 'gone';
  }

  // ───────────────────────── main tick ─────────────────────────
  update(dt: number): void {
    if (this.disposed) return;
    this.fx.update(dt);
    this.tickTargets = null;
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    if (this.paused) return;
    this.updateGatePrompts();
    // freeze the fight while a modal, cutscene or transition holds the screen
    if (!this.scene.controlActive) {
      for (const e of this.list) if (e.alive) e.actor.vx = e.actor.vz = 0;
      // story cutscenes: allies keep following (no fighting); gate sequences and modals freeze them
      if (this.scene.inCutscene && !this.scene.ui.blocking && !this.gateRunning) this.updateAllies(dt, false);
      return;
    }
    this.time += dt;
    for (const [k, v] of this.cds) if (v > 0) this.cds.set(k, v - dt);
    this.assistT = Math.max(0, this.assistT - dt);
    this.cloakT = Math.max(0, this.cloakT - dt);
    if (this.cloakT <= 0 && this.player.data.cloaked) {
      this.player.data.cloaked = false;
      this.player.tint('#ffffff', 0);
    }
    const st = this.state;
    // energy recharges even in standby, so a gate solution is never out of reach
    st.robot.energy = Math.min(st.robot.energyMax, st.robot.energy + ENERGY_REGEN * dt);
    if (!this.downed) this.playerInput(dt);
    this.coolTool(dt);
    // enemies
    for (const e of this.list) {
      if (e.state === 'gone') continue;
      if (e.state === 'disabled') continue;
      if (e.state === 'rebooting' || e.state === 'leaving') {
        this.updateRescued(e, dt);
        continue;
      }
      e.update(this, dt);
      if (e.state === 'flee' && e.t <= 0) this.vanish(e);
      this.updateEnemyVisuals(e);
    }
    if (this.list.some((e) => e.state === 'gone')) {
      for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i].state === 'gone') this.list.splice(i, 1);
    }
    this.updateShots(dt);
    this.effects = this.effects.filter((f) => {
      f.t += dt;
      const alive = f.update(dt);
      if (!alive) f.end?.();
      return alive;
    });
    this.updateBarriers();
    // aggro state
    const ag = this.list.some((e) => e.hostile && e.aggro);
    if (ag !== this.aggroNow) {
      this.aggroNow = ag;
      this.emit('combat:aggro', { aggro: ag });
    }
    if (ag) this.fightLinger = 1.5;
    else this.fightLinger = Math.max(0, this.fightLinger - dt);
    this.updateAllies(dt, ag || this.fightLinger > 0);
    if (!ag) this.autoRation();
  }

  // ───────────────────────── player ─────────────────────────
  private playerInput(dt: number): void {
    const inp = this.scene.input;
    const p = this.player;
    // aim: twin-stick style. The mouse aims once it moves or clicks (WASD keeps moving freely); the pad or the
    // J/RT fire button switch back to aiming along the move direction.
    const ax = inp.axis();
    const ptr = inp.pointer;
    const mouseFire = ptr.down && !this.scene.ui.blocking && inp.lastDevice !== 'gamepad';
    if ((ptr.moved && inp.lastDevice === 'pointer') || mouseFire) this.aimMouse = true;
    if (inp.lastDevice === 'gamepad' || inp.pressed('fire')) this.aimMouse = false;
    if (!this.aimMouse && Math.hypot(ax.x, ax.y) > 0.3) {
      const l = Math.hypot(ax.x, ax.y);
      this.aimX = ax.x / l;
      this.aimZ = ax.y / l;
    }
    if (this.aimMouse) {
      const w = this.pointerWorld();
      this.mouseWorld = w;
      if (w) {
        const dx = w.x - p.x, dz = w.z - p.z, l = Math.hypot(dx, dz);
        if (l > 0.2) {
          this.aimX = dx / l;
          this.aimZ = dz / l;
        }
      }
    } else this.mouseWorld = null;
    if (Math.hypot(ax.x, ax.y) <= 0.3 && !this.aimMouse && this.aimFaceT <= 0) {
      const f = facingVec(p.facing);
      this.aimX = f.x;
      this.aimZ = f.z;
    }
    this.aimFaceT = Math.max(0, this.aimFaceT - dt);
    // fire (J / RT, or the left mouse button)
    this.fireT -= dt;
    if ((inp.down('fire') || mouseFire) && this.fireT <= 0) this.fireTool();
    if (this.aimFaceT > 0) p.facing = dirTo(this.aimX, this.aimZ, p.facing);
    // skills and abilities
    if (inp.pressed('skillA')) this.usePlayerSkill(0);
    if (inp.pressed('skillB')) this.usePlayerSkill(1);
    for (let i = 0; i < 4; i++) if (inp.pressed(`ability${i + 1}` as 'ability1')) this.useRobotSlot(i);
    if (inp.pressed('assist')) this.useAssist();
  }

  private pointerWorld(): { x: number; z: number } | null {
    const ui = this.scene.ui;
    const ptr = this.scene.input.pointer;
    if (ptr.x < 0 || ptr.y < 0) return null;
    const ndc = new THREE.Vector2((ptr.x / ui.w) * 2 - 1, -((ptr.y / ui.h) * 2 - 1));
    this.raycaster.setFromCamera(ndc, this.scene.renderer.camera);
    this.plane.constant = -(this.player.y + 0.6);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.plane, hit)) return null;
    return { x: hit.x, z: hit.z };
  }

  private toolDamage(base: number): number {
    return base * (this.role === 'military' ? TOOL.militaryMul : 1);
  }

  private fireTool(): void {
    if (this.overheated) {
      if (this.fireT <= -0.5) {
        this.fireT = 0;
        this.sfx('ui_error', { volume: 0.4 });
      }
      return;
    }
    const p = this.player;
    this.fireT = TOOL.interval;
    this.coolT = 0;
    this.aimFaceT = 0.3;
    const ang = Math.atan2(this.aimZ, this.aimX);
    const mx = p.x + this.aimX * 0.45, mz = p.z + this.aimZ * 0.45;
    this.allyShot({
      x: mx, z: mz, y: p.y + 0.72, angle: ang, speed: TOOL.boltSpeed, damage: this.toolDamage(TOOL.damage), color: this.role === 'military' ? '#ffb85c' : '#6fe6ff',
      range: TOOL.boltRange, knockback: TOOL.knockback, size: this.role === 'military' ? 0.36 : 0.32,
    });
    this.sfx('tool_fire', { volume: 0.5, pitch: 0.95 + fxRandom() * 0.1 });
    this.scene.particles.burst('sparks', mx, p.y + 0.72, mz, 2, { radius: 0.05, color: '#c8f8ff' });
    this.heat += TOOL.heatPerShot;
    if (this.heat >= 1) {
      this.heat = 1;
      this.overheated = true;
      this.sfx('tool_overheat', { volume: 0.8 });
      this.scene.particles.burst('smoke', p.x, p.y + 0.8, p.z, 10, { radius: 0.2 });
      this.fx.float(p.x, p.y + 1.7, p.z, 'OVERHEAT', '#ff5a5f', true);
    }
  }

  private coolTool(dt: number): void {
    this.coolT += dt;
    if (this.overheated) {
      this.heat = Math.max(0, this.heat - TOOL.overheatCoolRate * dt);
      if (this.heat <= TOOL.overheatRelease) {
        this.overheated = false;
        this.sfx('ui_confirm', { volume: 0.35, pitch: 1.4 });
      }
      if (fxRandom() < 0.15) this.scene.particles.burst('smoke', this.player.x + this.aimX * 0.4, this.player.y + 0.8, this.player.z + this.aimZ * 0.4, 1, { radius: 0.05 });
    } else if (this.coolT > TOOL.coolDelay) this.heat = Math.max(0, this.heat - TOOL.coolRate * dt);
  }

  damagePlayer(amount: number, from?: { x: number; z: number }): void {
    if (this.downed || amount <= 0) return;
    const p = this.player;
    const ctl = this.playerCtl;
    if (ctl?.invulnerable) {
      if (ctl.dashing) this.fx.float(p.x, p.y + 1.6, p.z, 'DODGE', '#c8f8ff');
      return;
    }
    if (this.inBubble(p.x, p.z)) return this.blocked({ x: p.x, z: p.z, y: p.y });
    const st = this.state;
    const amt = Math.max(1, Math.round(amount * (st.player.suit.mods.includes(ARMOR_MOD) ? ARMOR_MUL : 1)));
    st.player.health = Math.max(0, st.player.health - amt);
    p.flash('#ff5a5f', 0.2);
    this.shake(0.12, 0.2);
    this.sfx('hit_player', { volume: 0.8 });
    this.hurtFlash = 0.35;
    ctl?.setInvulnerable(PLAYER_HIT_IFRAMES);
    this.fx.float(p.x, p.y + 1.6, p.z, String(amt), '#ff5a5f', amt >= 12);
    if (from) {
      const d = Math.hypot(p.x - from.x, p.z - from.z) || 1;
      p.move(((p.x - from.x) / d) * 0.3, ((p.z - from.z) / d) * 0.3);
    }
    if (st.player.health <= 0) {
      this.downed = true;
      ctl?.stop();
      const anims = p.sheet.anims;
      if (anims.ko) p.play('ko', { then: 'hold' });
      else if (anims.hurt) p.play('hurt', { then: 'hold' });
      this.emit('combat:downed', { x: p.x, z: p.z });
    }
  }

  revive(health = 50): void {
    this.downed = false;
    this.state.player.health = Math.max(1, Math.min(100, health));
    this.player.play(null);
  }

  hazardTick(zone: Hazard, dt = 1 / 60): number {
    if (this.downed || !this.scene.controlActive) return 0;
    const d = hazardDrain(this.state, zone, dt);
    if (d <= 0) return 0;
    const st = this.state;
    st.player.health = Math.max(0, st.player.health - d);
    const p = this.player;
    p.data.hazardAcc = ((p.data.hazardAcc as number | undefined) ?? 0) + d;
    if ((p.data.hazardAcc as number) >= 1) {
      p.data.hazardAcc = 0;
      const col = zone === 'heat' ? '#ff8a3d' : zone === 'cold' ? '#c8f8ff' : zone === 'toxic' ? '#a6e07a' : '#ffe2a8';
      p.flash(col, 0.15);
      this.fx.float(p.x, p.y + 1.6, p.z, '1', col);
      this.scene.particles.burst(zone === 'cold' ? 'snow' : zone === 'heat' ? 'embers' : 'sparkles', p.x, p.y + 0.6, p.z, 3, { radius: 0.3, color: col });
    }
    if (st.player.health <= 0 && !this.downed) {
      this.downed = true;
      this.playerCtl?.stop();
      this.emit('combat:downed', { x: p.x, z: p.z });
    }
    return d;
  }

  // ───────────────────────── shots ─────────────────────────
  private addShot(o: ShotOpts, ally: boolean): void {
    const sprite = this.fx.bolt(o.color, o.size ?? 0.3, o.look ?? 'bolt');
    const y = o.y ?? 0.7;
    sprite.position.set(o.x, y, o.z);
    this.shots.push({
      x: o.x, y, z: o.z, vx: Math.cos(o.angle) * o.speed, vz: Math.sin(o.angle) * o.speed, ally, dmg: o.damage,
      life: (o.range ?? 10) / Math.max(0.1, o.speed), sprite, r: (o.size ?? 0.3) * 0.5, splash: o.splash ?? 0, pierce: !!o.pierce,
      kb: o.knockback ?? 0, hit: new Set(), color: o.color,
    });
    if (this.shots.length > 160) this.killShot(this.shots[0], false);
  }

  private killShot(s: Shot, impact: boolean): void {
    s.life = -1;
    this.fx.kill(s.sprite);
    if (impact) this.scene.particles.burst('sparks', s.x, s.y, s.z, 4, { radius: 0.05, color: s.color });
  }

  private updateShots(dt: number): void {
    const col = this.scene.collision;
    for (const s of this.shots) {
      if (s.life < 0) continue;
      s.life -= dt;
      if (s.life <= 0) {
        if (s.splash > 0) this.splash(s);
        this.killShot(s, false);
        continue;
      }
      const sp = Math.hypot(s.vx, s.vz) * dt;
      const steps = Math.max(1, Math.ceil(sp / 0.2));
      for (let i = 0; i < steps && s.life >= 0; i++) {
        s.x += (s.vx * dt) / steps;
        s.z += (s.vz * dt) / steps;
        if (col.blockedAt(s.x, s.z, 0.04, 'fly', 0)) {
          if (s.splash > 0) this.splash(s);
          this.killShot(s, true);
          break;
        }
        if (s.ally) this.shotHitsEnemy(s);
        else this.shotHitsAlly(s);
      }
      if (s.life >= 0) s.sprite.position.set(s.x, s.y, s.z);
    }
    this.shots = this.shots.filter((s) => s.life >= 0);
  }

  private shotHitsEnemy(s: Shot): void {
    for (const e of this.list) {
      if (!(e.alive || e.state === 'flee') || s.hit.has(e.uid)) continue;
      const a = e.actor;
      if (Math.hypot(a.x - s.x, a.z - s.z) > e.def.radius + s.r + 0.12) continue;
      s.hit.add(e.uid);
      if (s.splash > 0) {
        this.splash(s);
        this.killShot(s, true);
        return;
      }
      this.hitEnemy(e, s.dmg, { x: s.x - s.vx, z: s.z - s.vz }, s.kb);
      if (!s.pierce) {
        this.killShot(s, true);
        return;
      }
    }
  }

  private splash(s: Shot): void {
    this.fx.ring(s.x, 0, s.z, 0.2, s.splash + 0.3, 0.3, s.color, 0.9);
    this.scene.particles.burst('smoke', s.x, 0.3, s.z, 6, { radius: s.splash * 0.5 });
    this.sfx('explosion_small', { volume: 0.5, pitch: 1.2 });
    for (const e of this.enemiesIn(s.x, s.z, s.splash)) this.hitEnemy(e, s.dmg, { x: s.x - s.vx, z: s.z - s.vz }, s.kb);
  }

  private shotHitsAlly(s: Shot): void {
    for (const b of this.barriers) {
      if (b.dead) continue;
      if (b.kind === 'circle') {
        const d0 = Math.hypot(s.x - s.vx / 60 - b.x, s.z - s.vz / 60 - b.z), d1 = Math.hypot(s.x - b.x, s.z - b.z);
        if (d1 < b.r && d0 >= b.r - 0.05) {
          this.damageBarrier(b, s.dmg);
          this.fx.ring(s.x, 0.6, s.z, 0.1, 0.5, 0.25, '#6fe6ff', 0.9);
          this.killShot(s, true);
          return;
        }
      } else if (s.x > b.minX - 0.05 && s.x < b.maxX + 0.05 && s.z > b.minZ - 0.05 && s.z < b.maxZ + 0.05) {
        this.damageBarrier(b, s.dmg);
        this.killShot(s, true);
        return;
      }
    }
    for (const t of this.targets()) {
      if (Math.hypot(t.x - s.x, t.z - s.z) > t.r + s.r + 0.12) continue;
      this.hurtTarget(t, s.dmg, { x: s.x - s.vx, z: s.z - s.vz });
      this.killShot(s, true);
      return;
    }
  }

  /** Damage (and knock back) an enemy from a player-side source. */
  hitEnemy(e: Enemy, dmg: number, from: { x: number; z: number }, kb = 0): void {
    if (!(e.alive || e.state === 'flee')) return;
    const a = e.actor;
    let d = dmg * (e.analyzedT > 0 ? TOOL.analyzedMul : 1);
    if (e.shield > 0) {
      const ab = Math.min(e.shield, d);
      e.shield -= ab;
      d -= ab;
      e.shieldDelay = 3;
      this.fx.float(a.x, a.y + a.hover + a.height + 0.1, a.z, String(Math.round(ab)), '#6fe6ff');
      this.sfx('shield_hit', { volume: 0.45 });
      if (e.shield <= 0) {
        e.stunT = Math.max(e.stunT, 0.9);
        this.fx.ring(a.x, a.y + 0.5, a.z, 0.4, 1.6, 0.35, '#6fe6ff', 1);
        this.scene.particles.burst('sparks', a.x, a.y + 0.8, a.z, 16, { radius: 0.4, color: '#c8f8ff' });
        this.sfx('system_down', { volume: 0.6 });
      }
    }
    e.lastHitFrom = { x: from.x, z: from.z };
    e.barT = 3.5;
    if (e.def.ai === 'grazer') e.fear = 3.5;
    if (d > 0) {
      e.hp -= d;
      a.flash('#ffffff', 0.12);
      this.fx.float(a.x, a.y + a.hover + a.height + 0.1, a.z, String(Math.max(1, Math.round(d))), e.analyzedT > 0 ? '#ffb85c' : '#f2f5fb', d >= 20);
      this.scene.particles.burst('sparks', a.x, a.y + a.hover + a.height * 0.5, a.z, 5, { radius: 0.12 });
      this.sfx('hit_enemy', { volume: 0.55, pitch: 0.9 + fxRandom() * 0.2 });
    }
    if (kb > 0) {
      const l = Math.hypot(a.x - from.x, a.z - from.z) || 1;
      const k = kb * (1 - e.def.heft);
      e.kx += ((a.x - from.x) / l) * k;
      e.kz += ((a.z - from.z) / l) * k;
    }
    if (!e.aggro && e.alive && e.def.ai !== 'grazer') {
      e.aggro = true;
      e.lostT = 0;
      if (e.state === 'idle' || e.state === 'return') e.setState('chase');
      this.alert(e.uid);
    }
    if (e.hp <= 0 && e.alive) this.defeat(e);
  }

  // ───────────────────────── defeat, reboot, salvage ─────────────────────────
  private defeat(e: Enemy): void {
    const a = e.actor;
    const def = e.def;
    e.hp = 0;
    e.aggro = false;
    e.kx = e.kz = 0;
    e.barT = 0;
    this.emit('combat:xp', { amount: def.xp, source: def.id });
    this.emit('combat:disabled', { uid: e.uid, enemy: def.id, name: def.name, rebootable: def.rebootable, x: a.x, z: a.z });
    if (this.opts.autoApply) {
      this.state.stats.enemiesDisabled++;
      this.gainXp(def.xp);
    }
    this.fx.float(a.x, a.y + a.height + 0.5, a.z, `+${def.xp} XP`, '#a6e07a');
    const shieldMesh = e.visuals.shield as THREE.Object3D | undefined;
    if (shieldMesh) {
      this.fx.kill(shieldMesh);
      delete e.visuals.shield;
    }
    const laser = e.visuals.laser as THREE.Object3D | undefined;
    if (laser) {
      this.fx.kill(laser);
      delete e.visuals.laser;
    }
    if (!def.hushed) {
      // raiders and wildlife: they flee, dropping what they carried
      e.setState('flee', 2.2);
      e.t = 2.2;
      a.flash('#ffffff', 0.3);
      this.sfx(def.ai === 'raider' ? 'hit_player' : 'enemy_die', { volume: 0.6, pitch: def.ai === 'raider' ? 0.7 : 1.3 });
      this.giveLoot(e, false, true);
      this.fx.float(a.x, a.y + a.height + 0.2, a.z, def.ai === 'raider' ? 'Retreating!' : 'Fled', '#a9b4c9');
      return;
    }
    // hushed machine powers down
    e.setState('disabled');
    e.glitch?.stop();
    e.glitch = null;
    a.vx = a.vz = 0;
    a.body.solid = false;
    if (e.hasAnim('die')) a.play('die', { then: 'hold' });
    else if (e.hasAnim('standby')) a.play('standby', { then: 'hold' });
    a.tint('#5b6378', 0.9);
    a.glowTint('#3a3f55', 1);
    if (def.flying) a.hover = Math.max(0.15, a.hover * 0.25);
    this.sfx('robot_powerdown', { volume: 0.8 });
    this.sfx('enemy_die', { volume: 0.6 });
    this.scene.particles.burst('sparks', a.x, a.y + 0.5, a.z, 14, { radius: 0.3 });
    this.scene.particles.burst('smoke', a.x, a.y + 0.4, a.z, 10, { radius: 0.3 });
    this.scene.particles.burst('glitch', a.x, a.y + 0.6, a.z, 10, { radius: 0.4 });
    this.shake(0.06, 0.15);
    if (e.parent) {
      // a node's swarmling just crumbles
      this.delayed(1.6, () => {
        if (e.state !== 'disabled') return;
        this.scene.particles.burst('puff', a.x, a.y + 0.2, a.z, 6, { radius: 0.2 });
        this.removeEnemy(e);
      });
      return;
    }
    const label = def.rebootable ? 'Reboot / Salvage' : 'Salvage';
    this.scene.addInteractable({
      id: `combat:enemy:${e.uid}`,
      x: a.x, z: a.z, actor: a, radius: 1.4, label, lock: false,
      handler: () => this.disabledInteraction(e),
      enabled: () => e.state === 'disabled' && !this.rebootHold && !this.aggroNow,
    });
  }

  private *disabledInteraction(e: Enemy): Co {
    if (e.state !== 'disabled') return;
    const def = e.def;
    const options = def.rebootable ? ['Reboot it (rescue)', 'Salvage parts', 'Leave it'] : ['Salvage parts', 'Leave it'];
    const salvageText = Object.entries(def.salvage).map(([k, n]) => `${n} ${itemName(k)}`).join(', ');
    const prompt = def.rebootable
      ? `The ${def.name.toLowerCase()} has powered down. Its comm core still flickers.{br}{c:#a9b4c9}Salvage: ${salvageText}{/c}`
      : `The ${def.name.toLowerCase()} is offline.{br}{c:#a9b4c9}Salvage: ${salvageText}{/c}`;
    const i = yield* choose(prompt, options, { cancel: options.length - 1 });
    if (e.state !== 'disabled') return;
    const pick = def.rebootable ? i : i + 1;
    if (pick === 0) {
      if (this.role !== 'engineer') {
        const ok = yield* this.holdToReboot(e);
        if (!ok) return;
      }
      this.reboot(e);
    } else if (pick === 1) this.salvage(e);
  }

  private *holdToReboot(e: Enemy): Co<boolean> {
    const need = this.opts.rebootHold ?? 1.5;
    const inp = this.scene.input;
    let k = 0, idle = 0;
    this.rebootHold = { enemy: e, k: 0 };
    try {
      for (;;) {
        yield null;
        if (e.state !== 'disabled' || this.downed) return false;
        if (dist(this.player, e.actor) > 2.4) {
          this.scene.ui.toast('Reboot cancelled');
          return false;
        }
        if (this.scene.controlActive && inp.down('interact')) {
          k += 1 / 60;
          idle = 0;
          if (Math.floor(k * 60) % 12 === 0) {
            this.sfx('relay_tune', { volume: 0.3, pitch: 0.8 + k });
            this.scene.particles.burst('sparkles', e.actor.x, e.actor.y + 0.5, e.actor.z, 2, { radius: 0.3 });
          }
        } else {
          k = Math.max(0, k - 2 / 60);
          idle += 1 / 60;
          if (idle > 6) return false;
        }
        this.rebootHold.k = k / need;
        if (k >= need) return true;
      }
    } finally {
      this.rebootHold = null;
    }
  }

  private reboot(e: Enemy): void {
    const a = e.actor;
    const def = e.def;
    this.scene.removeInteractable(`combat:enemy:${e.uid}`);
    e.setState('rebooting', 1.3);
    e.t = 1.3;
    a.play(null);
    a.tint('#ffffff', 0);
    a.glowTint('#6fe6ff', 0.8);
    a.flash('#ffffff', 0.5);
    this.sfx('robot_reboot', { volume: 0.9 });
    this.scene.particles.burst('sparkles', a.x, a.y + 0.6, a.z, 24, { radius: 0.5 });
    this.fx.ring(a.x, a.y, a.z, 0.2, 1.6, 0.6, '#6fe6ff', 1);
    this.fx.float(a.x, a.y + a.height + 0.5, a.z, 'Rebooted!', '#6fe6ff', true);
    const code = CREW_CODES[e.uid % CREW_CODES.length] + String((e.uid * 7) % 90 + 10);
    const crew: CrewMember = {
      id: `crew_${def.id}_${e.uid}_${this.scene.engine.time.tick}`,
      name: `${def.name.replace(/^Hushed |^Seeder /, '')} ${code}`,
      sprite: def.sprite,
      station: null,
      skill: def.id === 'seeder' ? 3 : def.id === 'brute' || def.id === 'sentinel' ? 2 : 1,
      hp: 100,
    };
    this.emit('combat:rebooted', { uid: e.uid, enemy: def.id, crew, x: a.x, z: a.z });
    if (this.opts.autoApply) {
      this.state.ship.crew.push(crew);
      this.state.stats.robotsRebooted++;
      this.scene.ui.toast(`${crew.name} joins the crew`, 'i_crew');
    }
    const glow = this.scene.particles.emitter('sparkles', { rate: 18, at: () => (a.removed ? null : { x: a.x, y: a.y + a.hover + 0.5, z: a.z }), radius: 0.3, duration: 2.5 });
    e.visuals.glow = glow;
  }

  private updateRescued(e: Enemy, dt: number): void {
    const a = e.actor;
    e.t -= dt;
    if (e.state === 'rebooting') {
      a.vx = a.vz = 0;
      a.hover = e.def.hover + Math.max(0, Math.sin((1.3 - e.t) * 6)) * 0.15;
      if (e.t <= 0) {
        a.hover = e.def.hover;
        a.glowTint('#ffffff', 0);
        e.setState('leaving', 14);
        e.t = 14;
        a.face(this.player);
      }
      return;
    }
    // leaving toward the landing zone, then gone with a puff
    const arrived = steerSafe(a, e, this.landing.x, this.landing.z, Math.max(2.2, e.def.speed || 2.2), dt);
    if (arrived || e.t <= 0) {
      this.scene.particles.burst('puff', a.x, a.y + 0.3, a.z, 10, { radius: 0.3 });
      this.scene.particles.burst('sparkles', a.x, a.y + 0.6, a.z, 10, { radius: 0.3 });
      this.removeEnemy(e);
    }
  }

  private salvage(e: Enemy): void {
    const a = e.actor;
    this.scene.removeInteractable(`combat:enemy:${e.uid}`);
    this.giveLoot(e, true);
    if (this.opts.autoApply) this.state.stats.robotsSalvaged++;
    this.sfx('pickup', { volume: 0.8 });
    this.scene.particles.burst('sparks', a.x, a.y + 0.4, a.z, 16, { radius: 0.3 });
    this.scene.particles.burst('puff', a.x, a.y + 0.3, a.z, 10, { radius: 0.4 });
    this.removeEnemy(e);
  }

  /** Loot drop. `fled`: a raider or wildlife ran off and dropped it (not a Salvage; listeners skip the stat). */
  private giveLoot(e: Enemy, toasts: boolean, fled = false): void {
    const a = e.actor;
    const loot = { ...e.def.salvage };
    const scrap = e.def.scrap;
    this.emit('combat:salvaged', fled
      ? { uid: e.uid, enemy: e.def.id, loot, scrap, x: a.x, z: a.z, fled: true }
      : { uid: e.uid, enemy: e.def.id, loot, scrap, x: a.x, z: a.z });
    let line = 0;
    for (const [k, n] of Object.entries(loot)) {
      this.fx.float(a.x, a.y + a.height + 0.4 + line * 0.35, a.z, `+${n} ${itemName(k)}`, '#ffe2a8');
      line++;
    }
    if (scrap) this.fx.float(a.x, a.y + a.height + 0.4 + line * 0.35, a.z, `+${scrap} scrap`, '#ffb85c');
    if (this.opts.autoApply) {
      const inv = this.state.inventory;
      for (const [k, n] of Object.entries(loot)) inv[k] = (inv[k] ?? 0) + n;
      this.state.ship.scrap += scrap;
      if (toasts) for (const [k, n] of Object.entries(loot)) this.scene.ui.toast(`+${n} ${itemName(k)}`, ITEMS.find((it) => it.id === k)?.icon);
    }
  }

  private vanish(e: Enemy): void {
    const a = e.actor;
    this.scene.particles.burst('puff', a.x, a.y + 0.3, a.z, 10, { radius: 0.3 });
    this.removeEnemy(e);
  }

  private gainXp(amount: number): void {
    const r = this.state.robot;
    r.xp += amount;
    while (r.level < 10 && r.xp >= (ROBOT_XP_TABLE[r.level + 1] ?? Infinity)) {
      r.level++;
      this.scene.ui.toast(`${this.robotName} reached level ${r.level}`, 'i_star');
      try {
        this.scene.audio.jingle('level_up');
      } catch (e) {
        console.warn('[combat] jingle failed', e);
      }
      const unlocked = ABILITIES.filter((ab) => ab.owner === 'robot' && ab.role === this.robotRole && ab.unlockLevel === r.level);
      for (const ab of unlocked) this.scene.ui.toast(`New ability: ${ab.name}`, ab.icon);
    }
  }

  private updateEnemyVisuals(e: Enemy): void {
    const a = e.actor;
    // seeder shield dome
    if (e.shieldMax > 0) {
      let m = e.visuals.shield as THREE.Mesh | undefined;
      if (e.shield > 0 && e.alive) {
        if (!m) m = e.visuals.shield = this.fx.dome(a.x, a.y, a.z, e.def.radius + 0.45, '#6fe6ff', 0.2);
        m.position.set(a.x, a.y, a.z);
        (m.material as THREE.MeshBasicMaterial).opacity = 0.08 + 0.2 * (e.shield / e.shieldMax) + (e.shieldDelay > 2.7 ? 0.3 : 0);
      } else if (m) {
        this.fx.kill(m);
        delete e.visuals.shield;
      }
    }
    // sentinel laser sight
    if (e.def.ai === 'sentinel') {
      let l = e.visuals.laser as THREE.Mesh | undefined;
      if (e.alive) {
        if (!l) l = e.visuals.laser = this.fx.line('#ff5a5f', 0.3);
        const len = e.state === 'windup' || e.state === 'attack' ? e.def.range : 3;
        const y = a.y + Math.min(0.9, a.height * 0.55);
        const ex = a.x + Math.cos(e.aim) * len, ez = a.z + Math.sin(e.aim) * len;
        l.position.set((a.x + ex) / 2, y, (a.z + ez) / 2);
        l.scale.set(0.035, 0.035, len);
        l.lookAt(ex, y, ez);
        const mat = l.material as THREE.MeshBasicMaterial;
        mat.opacity = e.state === 'windup' ? 0.5 + 0.4 * Math.abs(Math.sin(this.time * 30)) : e.state === 'attack' ? 0.8 : 0.22;
      }
    }
  }

  // ───────────────────────── allies ─────────────────────────
  private updateAllies(dt: number, fight: boolean): void {
    const robotFight = fight && !this.standby;
    if (robotFight !== this.fighting) {
      this.fighting = robotFight;
      const sc = this.scene;
      if (robotFight) {
        if (sc.follower && sc.follower.actor === this.robot) {
          this.stashed = sc.follower;
          sc.follower = null;
        }
      } else this.restoreFollower();
    } else if (!robotFight && this.stashed) this.restoreFollower();
    // the scene's follower drives your robot outside fights; the brain then only tracks standby and poses
    const hasFollower = !!this.scene.follower && this.scene.follower.actor === this.robot;
    this.robotBrain.update(this, dt, this.fighting ? 'fight' : hasFollower ? 'passive' : 'follow', this.partnerRobotBrain);
    if (this.partnerBrain) this.partnerBrain.update(this, dt, fight);
    if (this.partnerRobotBrain) this.partnerRobotBrain.update(this, dt, fight ? 'fight' : 'follow', this.robotBrain);
  }

  private restoreFollower(): void {
    const sc = this.scene;
    if (this.robot.data.gateBusy && !this.disposed) return; // a gate sequence owns the robot; retry next tick
    if (this.stashed && !sc.follower && sc.robot === this.robot) sc.follower = this.stashed;
    this.stashed = null;
  }

  private autoRation(): void {
    if (this.robotRole !== 'scientist' || this.standby) return;
    const st = this.state;
    if (this.cooldown('ration_synth') > 0 || st.robot.energy < st.robot.energyMax * 0.8 || (st.inventory.ration ?? 0) >= 3) return;
    const def = ability('ration_synth');
    if (!def || st.robot.level < def.unlockLevel) return;
    const k = abilityStat(st, def);
    st.robot.energy -= k.energy;
    this.cds.set('ration_synth', k.cooldown);
    st.inventory.ration = (st.inventory.ration ?? 0) + 1;
    const a = this.robot;
    a.play('ability', { restart: true, then: 'auto' });
    this.scene.particles.burst('sparkles', a.x, a.y + a.hover + 0.4, a.z, 12, { radius: 0.3, color: '#a6e07a' });
    this.sfx('pickup', { volume: 0.5, pitch: 1.2 });
    this.scene.ui.toast(`${this.robotName} synthesized a Ration`, 'i_ration');
  }

  // ───────────────────────── abilities ─────────────────────────
  tryUseAbility(id: string, opts: { silent?: boolean; free?: boolean; ignoreCooldown?: boolean } = {}): boolean {
    const def = ability(id);
    if (!def) {
      this.scene.engine.warnOnce(`ability:${id}`, `[combat] unknown ability "${id}"`);
      return false;
    }
    const fail = (msg: string): boolean => {
      if (!opts.silent) {
        this.scene.ui.toast(msg, def.icon);
        this.sfx('ui_error', { volume: 0.5 });
      }
      return false;
    };
    if (def.owner === 'robot' && def.unlockLevel > this.robotLevel) return fail(`${def.name} unlocks at robot level ${def.unlockLevel}`);
    if (!opts.ignoreCooldown && this.cooldown(id) > 0) return fail(`${def.name} recharging (${Math.ceil(this.cooldown(id))}s)`);
    const st = this.state;
    // robot upgrades (src/systems/upgrades): Tuned / Mastered tiers cut the cost and the cooldown
    const k = abilityStat(st, def);
    if (def.owner === 'robot' && !opts.free) {
      if (st.robot.energy < k.energy) return fail(`Not enough energy for ${def.name}`);
      st.robot.energy -= k.energy;
      // Mastered Experiment: the bio-battery tops the robot up too
      if (id === 'experiment' && k.tier === 2) st.robot.energy = Math.min(st.robot.energyMax, st.robot.energy + 10);
    }
    this.cds.set(id, k.cooldown);
    return true;
  }

  /** Effective numbers for an ability after robot upgrades (cooldown, energy, power and duration multipliers, tier). */
  abilityStat(id: string): AbilityStat | null {
    const def = ability(id);
    return def ? abilityStat(this.state, def) : null;
  }

  /** Power / duration multipliers for your robot's ability (1 for the partner's robot and Partner Assist). */
  private mult(id: string, doer: Actor, assist: boolean): { pow: number; dur: number; mastered: boolean } {
    if (assist || doer !== this.robot) return { pow: 1, dur: 1, mastered: false };
    const k = this.abilityStat(id);
    return k ? { pow: k.powerMul, dur: k.durationMul, mastered: k.tier === 2 } : { pow: 1, dur: 1, mastered: false };
  }

  private refund(id: string): void {
    const def = ability(id);
    if (!def) return;
    this.cds.set(id, 0);
    if (def.owner === 'robot') this.state.robot.energy = Math.min(this.state.robot.energyMax, this.state.robot.energy + abilityStat(this.state, def).energy);
  }

  /** Nearest unsolved managed gate within reach that this ability can open. */
  private gateFor(id: string, who: Actor = this.player): ManagedGate | null {
    let best: ManagedGate | null = null, bd = 3.2;
    for (const g of this.gates.values()) {
      if (g.solved || !sequenceFor(id, g.site.type)) continue;
      const d = Math.hypot(g.site.use.x - who.x, g.site.use.z - who.z);
      if (d < bd) {
        bd = d;
        best = g;
      }
    }
    return best;
  }

  private useRobotSlot(i: number): void {
    const id = this.robotSlots[i];
    const def = ability(id);
    if (!def) return;
    if (def.unlockLevel > this.robotLevel) {
      this.scene.ui.toast(`${def.name} unlocks at robot level ${def.unlockLevel}`, 'i_lock');
      this.sfx('ui_error', { volume: 0.5 });
      return;
    }
    const gate = this.gateFor(id);
    if (gate) {
      if (this.tryUseAbility(id, { ignoreCooldown: true })) this.runGate(gate, id, false);
      return;
    }
    if (this.standby) {
      this.scene.ui.toast(`${this.robotName} is in standby`, 'i_integrity');
      this.sfx('ui_error', { volume: 0.5 });
      return;
    }
    if (!this.tryUseAbility(id)) return;
    if (!this.robotAbility(id)) this.refund(id);
  }

  private usePlayerSkill(i: number): void {
    const id = this.skillSlots[i];
    const gate = this.gateFor(id);
    if (gate) {
      if (this.tryUseAbility(id, { ignoreCooldown: true })) this.runGate(gate, id, false);
      return;
    }
    if (!this.tryUseAbility(id)) return;
    if (!this.playerSkill(id)) this.refund(id);
  }

  private useAssist(): void {
    const pr = this.partnerRole;
    // at a gate: the partner's solution
    for (const g of this.gates.values()) {
      if (g.solved) continue;
      if (Math.hypot(g.site.use.x - this.player.x, g.site.use.z - this.player.z) > 3.2) continue;
      const cs = canSolve(g.site, this.role, pr, this.robotLevel);
      if (!cs.assist) continue;
      if (this.assistT > 0) {
        this.scene.ui.toast(`${this.partnerName}'s assist is recharging (${Math.ceil(this.assistT)}s)`);
        this.sfx('ui_error', { volume: 0.5 });
        return;
      }
      this.assistT = ASSIST_COOLDOWN;
      this.runGate(g, cs.assist, true);
      return;
    }
    if (this.assistT > 0) {
      this.scene.ui.toast(`${this.partnerName}'s assist is recharging (${Math.ceil(this.assistT)}s)`);
      this.sfx('ui_error', { volume: 0.4 });
      return;
    }
    const doer = this.opts.partnerRobot ?? this.robot;
    const id = ASSIST_COMBAT[pr];
    if (this.robotAbility(id, doer, true)) {
      this.assistT = ASSIST_COOLDOWN;
      this.scene.ui.toast(`${this.partnerName}: "On it!"`, `i_role_${pr}`);
    } else {
      this.scene.ui.toast('No target for Partner Assist');
      this.sfx('ui_error', { volume: 0.4 });
    }
  }

  /** Target point for an ability: enemy nearest the aim ray, else nearest enemy, else a point ahead. */
  private abilityTarget(range = 9): { x: number; z: number; e: Enemy | null } {
    const p = this.player;
    let best: Enemy | null = null, bs = Infinity;
    for (const e of this.list) {
      if (!e.alive) continue;
      const dx = e.actor.x - p.x, dz = e.actor.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > range) continue;
      const along = dx * this.aimX + dz * this.aimZ;
      const off = Math.abs(dx * this.aimZ - dz * this.aimX);
      const s = (along > 0 ? off : 4 + d) + d * 0.15;
      if (s < bs) {
        bs = s;
        best = e;
      }
    }
    if (best) return { x: best.actor.x, z: best.actor.z, e: best };
    if (this.mouseWorld && this.aimMouse && Math.hypot(this.mouseWorld.x - p.x, this.mouseWorld.z - p.z) < range) return { ...this.mouseWorld, e: null };
    return { x: p.x + this.aimX * 4, z: p.z + this.aimZ * 4, e: null };
  }

  private pose(a: Actor): void {
    a.play('ability', { restart: true, then: 'auto' });
  }

  /** Robot ability combat effect. doer defaults to your robot. Returns false when it could not be used. */
  private robotAbility(id: string, doer: Actor = this.robot, assist = false): boolean {
    const a = doer;
    const t = this.abilityTarget();
    const sc = this.scene;
    const P = sc.particles;
    // robot upgrades: power scales damage / heals / strength, duration scales effect time and reach
    const { pow, dur, mastered } = this.mult(id, a, assist);
    switch (id) {
      case 'construct': {
        const st = this.state;
        const cost = constructScrap(st);
        if (st.ship.scrap < cost) {
          sc.ui.toast(`Construct needs ${cost} scrap`, 'i_scrap');
          return false;
        }
        st.ship.scrap -= cost;
        this.pose(a);
        this.placeWall('scrap', 2.2, 70 * pow, 18 * dur);
        this.sfx('build', { volume: 0.9 });
        return true;
      }
      case 'repair': {
        this.pose(a);
        this.sfx('build', { volume: 0.8, pitch: 1.2 });
        const prb = this.partnerRobotBrain;
        const heal = Math.round(30 * pow);
        if (prb) {
          prb.integrity.set(prb.integrity.get() + heal);
          this.fx.beam(a.x, a.y + 0.5, a.z, prb.actor.x, prb.actor.y + 0.5, prb.actor.z, '#ffb85c', 0.6, 0.06);
          P.burst('sparks', prb.actor.x, prb.actor.y + 0.5, prb.actor.z, 12, { radius: 0.3 });
          this.fx.float(prb.actor.x, prb.actor.y + 1.3, prb.actor.z, `+${heal}`, '#ffb85c');
        }
        // Mastered: another 10 integrity for your own robot on top of the base self-patch
        const self = Math.round(10 * pow) + (mastered ? 10 : 0);
        this.robotBrain.integrity.set(this.robotBrain.integrity.get() + self);
        this.fx.float(a.x, a.y + 1.2, a.z, `+${self}`, '#ffb85c');
        for (const b of this.barriers) if (!b.follow) b.hp = Math.min(b.maxHp, b.hp + heal);
        P.burst('sparks', a.x, a.y + 0.6, a.z, 10, { radius: 0.3 });
        return true;
      }
      case 'turret': {
        this.pose(a);
        this.deployTurret(a.x + this.aimX * 0.8, a.z + this.aimZ * 0.8, pow, dur);
        this.sfx('turret', { volume: 0.9 });
        return true;
      }
      case 'fortify': {
        this.pose(a);
        this.placeWall('shield', 3.2, 140 * pow, 10 * dur);
        this.sfx('shield_up', { volume: 0.9 });
        return true;
      }
      case 'tether': {
        const e = t.e;
        if (!e || dist(e.actor, a) > 8) return false;
        this.pose(a);
        this.sfx('tether', { volume: 0.9 });
        e.rootT = Math.max(e.rootT, 2.5 * dur);
        this.hitEnemy(e, 4 * pow, a, 0);
        const line = this.fx.line('#9c6bff', 0.85);
        this.effects.push({
          t: 0,
          update: (dt) => {
            if (e.state === 'gone' || a.removed) return false;
            const d = dist(e.actor, a);
            if (d > 1.2 && e.alive) {
              const pull = Math.min(d - 1.2, 3 * dt);
              e.actor.move(((a.x - e.actor.x) / d) * pull, ((a.z - e.actor.z) / d) * pull);
            }
            const y0 = a.y + a.hover + 0.4, y1 = e.actor.y + e.actor.hover + 0.4;
            placeBeamMesh(line, a.x, y0, a.z, e.actor.x, y1, e.actor.z, 0.045);
            return e.rootT > 0 && e.alive;
          },
          end: () => this.fx.kill(line),
        });
        return true;
      }
      case 'recon': {
        this.pose(a);
        this.sfx('scan', { volume: 0.9, pitch: 0.9 });
        const reach = 16 * dur;
        this.fx.ring(a.x, a.y, a.z, 0.5, reach, 1.1, '#9c6bff', 0.7);
        for (const e of this.list) if (e.alive && dist(e.actor, a) < reach) e.revealT = 8 * dur;
        P.burst('sparkles', a.x, a.y + a.hover + 0.5, a.z, 20, { radius: 0.6, color: '#d2b8ff' });
        this.emit('combat:scan', { x: a.x, z: a.z, radius: reach, kind: 'recon' });
        return true;
      }
      case 'dart': {
        const e = t.e ?? this.nearestEnemy(a.x, a.z, 9);
        if (!e) return false;
        this.pose(a);
        this.allyShot({
          x: a.x, z: a.z, y: a.y + a.hover + 0.4, angle: Math.atan2(e.actor.z - a.z, e.actor.x - a.x), speed: 19, damage: assist ? 18 : 22 * pow,
          color: '#9c6bff', size: 0.5, knockback: 4.5, range: 10,
        });
        // Mastered: the strike chains once to the next enemy in reach
        const chain = mastered ? this.list.find((o) => o !== e && o.alive && dist(o.actor, e.actor) < 5) : undefined;
        if (chain) {
          this.allyShot({
            x: a.x, z: a.z, y: a.y + a.hover + 0.4, angle: Math.atan2(chain.actor.z - a.z, chain.actor.x - a.x), speed: 18, damage: 12 * pow,
            color: '#d2b8ff', size: 0.4, knockback: 3, range: 12,
          });
        }
        if (assist) {
          for (let k = 1; k <= 2; k++) {
            const off = k === 1 ? -0.18 : 0.18;
            this.allyShot({ x: a.x, z: a.z, y: a.y + a.hover + 0.4, angle: Math.atan2(e.actor.z - a.z, e.actor.x - a.x) + off, speed: 18, damage: 12, color: '#d2b8ff', size: 0.4, knockback: 3, range: 10 });
          }
        }
        this.sfx('dash', { volume: 0.8, pitch: 1.5 });
        P.burst('sparkles', a.x, a.y + a.hover + 0.4, a.z, 10, { radius: 0.3, color: '#9c6bff' });
        return true;
      }
      case 'decoy': {
        this.pose(a);
        this.deployDecoy(this.player.x + this.aimX * 1.6, this.player.z + this.aimZ * 1.6, dur);
        this.sfx('cloak', { volume: 0.8, pitch: 1.3 });
        return true;
      }
      case 'weather': {
        this.pose(a);
        this.sfx('weather', { volume: 0.9 });
        const wr = 2.8 * dur;
        this.fx.ring(t.x, 0, t.z, 0.3, wr, 0.5, '#c8f8ff', 1);
        P.burst('snow', t.x, 1.6, t.z, 40, { radius: 1.6 * dur });
        for (const e of this.enemiesIn(t.x, t.z, wr)) {
          e.slowT = Math.max(e.slowT, 4);
          e.slowMul = 0.45;
          e.actor.flash('#c8f8ff', 0.4);
          this.hitEnemy(e, 4 * pow, { x: t.x, z: t.z }, 0);
        }
        return true;
      }
      case 'experiment': {
        this.pose(a);
        this.sfx('stasis', { volume: 0.8, pitch: 0.7 });
        this.fx.ring(t.x, 0, t.z, 0.2, 2.2, 0.4, '#a6e07a', 1);
        P.burst('puff', t.x, 0.2, t.z, 24, { radius: 1.2, color: '#d8f0c8' });
        for (const e of this.enemiesIn(t.x, t.z, 2.2)) {
          e.rootT = Math.max(e.rootT, 2.2 * dur);
          this.hitEnemy(e, 6 * pow, { x: t.x, z: t.z }, 0);
          e.actor.flash('#a6e07a', 0.5);
        }
        return true;
      }
      case 'stasis': {
        this.pose(a);
        this.sfx('stasis', { volume: 0.9 });
        this.field(t.x, t.z, 3, 5 * dur, '#6fe6ff', (e) => {
          e.slowT = 0.2;
          e.slowMul = 0.3;
        });
        return true;
      }
      case 'bloom': {
        this.pose(a);
        this.sfx('heal', { volume: 0.9 });
        const px = this.player.x, pz = this.player.z;
        const disc = this.fx.disc(px, this.player.y, pz, 3, '#5fb34a', 0.22);
        const life = 8 * dur;
        const emitter = P.emitter('sparkles', { rate: 24, at: { x: px, y: this.player.y + 0.3, z: pz }, radius: 2.4, color: '#a6e07a', duration: life });
        const bloom: Effect = {
          t: 0,
          update: (dt) => {
            const st = this.state;
            if (Math.hypot(this.player.x - px, this.player.z - pz) < 3 && !this.downed) st.player.health = Math.min(100, st.player.health + 2.5 * pow * dt);
            const pb = this.partnerBrain;
            if (pb && Math.hypot(pb.actor.x - px, pb.actor.z - pz) < 3) pb.hp = Math.min(pb.maxHp, pb.hp + 2.5 * pow * dt);
            for (const b of [this.robotBrain, this.partnerRobotBrain]) if (b && Math.hypot(b.actor.x - px, b.actor.z - pz) < 3) b.integrity.set(b.integrity.get() + 2 * pow * dt);
            return bloom.t < life;
          },
          end: () => {
            this.fx.kill(disc);
            emitter.stop();
          },
        };
        this.effects.push(bloom);
        return true;
      }
      case 'cannon': {
        const ang = Math.atan2(t.z - a.z, t.x - a.x);
        this.pose(a);
        // Mastered: harder hits (power) and a wider splash
        this.allyShot({ x: a.x, z: a.z, y: a.y + 1.2, angle: ang, speed: 13, damage: 30 * pow, color: '#ffb85c', look: 'orb', size: 0.55, splash: mastered ? 1.9 : 1.2, knockback: 5, range: 11 });
        this.sfx('cannon', { volume: 1 });
        this.shake(0.1, 0.15);
        P.burst('smoke', a.x, a.y + 1.2, a.z, 8, { radius: 0.2 });
        return true;
      }
      case 'demolish': {
        this.pose(a);
        this.sfx('cannon', { volume: 0.9, pitch: 0.8 });
        this.fx.telegraph(t.x, 0, t.z, 2.4, 0.5, '#ffb85c');
        this.delayed(0.5, () => {
          this.blast(t.x, t.z, 2.4, 24 * pow, true);
          // Mastered: the shockwave staggers everything nearby
          if (mastered) {
            for (const e of this.enemiesIn(t.x, t.z, 4.2)) {
              e.slowT = Math.max(e.slowT, 1.5);
              e.slowMul = 0.35;
            }
          }
        });
        return true;
      }
      case 'shield_bubble': {
        this.pose(a);
        this.sfx('shield_up', { volume: 1 });
        this.shieldBubble(6 * dur);
        return true;
      }
      case 'barrage': {
        this.pose(a);
        this.sfx('cannon', { volume: 0.9, pitch: 0.9 });
        const shells = mastered ? 10 : 8;
        for (let k = 0; k < shells; k++) {
          const ang = this.rng.range(0, Math.PI * 2), r = this.rng.range(0, 2.6);
          const x = t.x + Math.cos(ang) * r, z = t.z + Math.sin(ang) * r;
          this.delayed(0.15 + k * 0.17, () => this.fx.telegraph(x, 0, z, 1.2, 0.35, '#ffb85c'));
          this.delayed(0.5 + k * 0.17, () => this.blast(x, z, 1.2, assist ? 9 : 10 * pow, false));
        }
        return true;
      }
      default:
        this.scene.engine.warnOnce(`robotAbility:${id}`, `[combat] no combat effect for ability "${id}"`);
        return false;
    }
  }

  /** Player skill (Q/F) combat effect. Returns false when it could not be used (cooldown refunded). */
  private playerSkill(id: string): boolean {
    const p = this.player;
    const sc = this.scene;
    const P = sc.particles;
    switch (id) {
      case 'patch': {
        const rb = this.robotBrain;
        const hurtBarrier = this.barriers.some((b) => !b.follow && b.hp < b.maxHp);
        if (rb.integrity.get() >= rb.integrity.max() && !hurtBarrier) {
          sc.ui.toast('Nothing to patch', 'i_ab_patch');
          return false;
        }
        rb.integrity.set(rb.integrity.get() + 15);
        for (const b of this.barriers) if (!b.follow) b.hp = Math.min(b.maxHp, b.hp + 30);
        this.fx.beam(p.x, p.y + 0.6, p.z, this.robot.x, this.robot.y + 0.5, this.robot.z, '#ff8a3d', 0.4, 0.05);
        P.burst('sparks', this.robot.x, this.robot.y + 0.5, this.robot.z, 12, { radius: 0.3 });
        this.fx.float(this.robot.x, this.robot.y + 1.3, this.robot.z, '+15', '#ffb85c');
        this.sfx('build', { volume: 0.8, pitch: 1.1 });
        return true;
      }
      case 'barricade':
        this.placeWall('barricade', 2.4, 60, 14);
        this.sfx('build', { volume: 0.9, pitch: 0.9 });
        return true;
      case 'pulse_scan': {
        this.fx.ring(p.x, p.y, p.z, 0.3, 8, 0.8, '#9c6bff', 0.9);
        this.fx.ring(p.x, p.y, p.z, 0.2, 6, 0.6, '#d2b8ff', 0.6);
        for (const e of this.list) if (e.alive && dist(e.actor, p) < 8) {
          e.revealT = 6;
          e.actor.flash('#d2b8ff', 0.3);
        }
        this.sfx('scan', { volume: 0.9 });
        this.emit('combat:scan', { x: p.x, z: p.z, radius: 8, kind: 'pulse_scan' });
        return true;
      }
      case 'cloak':
        this.cloakT = 3;
        p.data.cloaked = true;
        p.tint('#3b1f6b', 0.65);
        P.burst('sparkles', p.x, p.y + 0.7, p.z, 16, { radius: 0.4, color: '#9c6bff' });
        this.sfx('cloak', { volume: 0.9 });
        for (const e of this.list) if (e.target?.kind === 'player') e.target = null;
        return true;
      case 'analyze': {
        const hits = this.list.filter((e) => e.alive && dist(e.actor, p) < 7);
        this.fx.ring(p.x, p.y, p.z, 0.3, 7, 0.7, '#6fe6ff', 0.8);
        this.sfx('scan', { volume: 0.9, pitch: 1.3 });
        if (!hits.length) {
          sc.ui.toast('Analyze: nothing in range', 'i_ab_analyze');
          return true;
        }
        for (const e of hits) {
          e.analyzedT = 12;
          e.revealT = 12;
          e.actor.flash('#6fe6ff', 0.4);
          this.fx.float(e.actor.x, e.actor.y + e.actor.height + 0.6, e.actor.z, 'WEAK POINT', '#ffb85c');
        }
        const e0 = hits[0];
        sc.ui.toast(`${e0.def.name}: ${Math.ceil(e0.hp)}/${e0.maxHp} — weak point exposed`, 'i_ab_analyze');
        this.emit('combat:scan', { x: p.x, z: p.z, radius: 7, kind: 'analyze' });
        return true;
      }
      case 'synthesize': {
        const inv = this.state.inventory;
        if ((inv.sample ?? 0) < 2) {
          sc.ui.toast('Synthesize needs 2 Samples', 'i_sample');
          this.sfx('ui_error', { volume: 0.5 });
          return false;
        }
        inv.sample -= 2;
        inv.medkit = (inv.medkit ?? 0) + 1;
        P.burst('sparkles', p.x, p.y + 0.8, p.z, 14, { radius: 0.3, color: '#ffb3b3' });
        this.sfx('heal', { volume: 0.8 });
        sc.ui.toast('Synthesized a Medkit', 'i_medkit');
        return true;
      }
      case 'overcharge': {
        const ang = Math.atan2(this.aimZ, this.aimX);
        this.aimFaceT = 0.4;
        this.allyShot({
          x: p.x + this.aimX * 0.5, z: p.z + this.aimZ * 0.5, y: p.y + 0.72, angle: ang, speed: 17, damage: this.toolDamage(32), color: '#ffb85c',
          look: 'orb', size: 0.7, pierce: true, knockback: 6, range: 11,
        });
        this.heat = Math.min(0.95, this.heat + 0.3);
        this.coolT = 0;
        this.shake(0.12, 0.18);
        this.sfx('cannon', { volume: 0.9, pitch: 1.5 });
        P.burst('sparks', p.x + this.aimX * 0.5, p.y + 0.72, p.z + this.aimZ * 0.5, 12, { radius: 0.1 });
        return true;
      }
      case 'breach': {
        let tx = p.x, tz = p.z;
        for (let k = 0; k < 10; k++) {
          const nx = tx + this.aimX * 0.28, nz = tz + this.aimZ * 0.28;
          if (sc.collision.blockedAt(nx, nz, 0.1, 'walk', p.body.ground)) break;
          tx = nx;
          tz = nz;
        }
        const charge = this.fx.box(tx, p.y, tz, 0.22, 0.16, 0.22, '#c42a3c', 0.6);
        let beep = 0;
        this.sfx('build', { volume: 0.6, pitch: 1.6 });
        const fx = { t: 0 } as Effect;
        fx.update = (dt) => {
          beep -= dt;
          if (beep <= 0) {
            beep = Math.max(0.1, 0.35 - fx.t * 0.25);
            this.sfx('ui_move', { volume: 0.5, pitch: 1.6 });
            (charge.material as THREE.MeshStandardMaterial).emissiveIntensity = 3;
          } else (charge.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.4;
          return fx.t < 1.1;
        };
        fx.end = () => {
          this.fx.kill(charge);
          this.blast(tx, tz, 2.2, 32, true);
        };
        this.effects.push(fx);
        return true;
      }
      default:
        this.scene.engine.warnOnce(`playerSkill:${id}`, `[combat] no combat effect for skill "${id}"`);
        return false;
    }
  }

  private delayed(sec: number, fn: () => void): void {
    const f: Effect = { t: 0, update: () => f.t < sec, end: fn };
    this.effects.push(f);
  }

  /** Explosion that hurts enemies (never allies). */
  private blast(x: number, z: number, r: number, dmg: number, big: boolean): void {
    const P = this.scene.particles;
    this.fx.ring(x, 0, z, 0.3, r + 0.3, 0.35, '#ffb85c', 1);
    P.burst('sparks', x, 0.3, z, big ? 24 : 12, { radius: r * 0.4 });
    P.burst('smoke', x, 0.3, z, big ? 18 : 8, { radius: r * 0.5 });
    P.burst('embers', x, 0.2, z, 8, { radius: r * 0.4 });
    this.sfx(big ? 'explosion_big' : 'explosion_small', { volume: big ? 1 : 0.7 });
    this.shake(big ? 0.28 : 0.12, big ? 0.35 : 0.2);
    for (const e of this.enemiesIn(x, z, r)) this.hitEnemy(e, dmg, { x, z }, big ? 5 : 3);
  }

  private field(x: number, z: number, r: number, sec: number, color: string, apply: (e: Enemy) => void): void {
    const disc = this.fx.disc(x, 0, z, r, color, 0.1);
    const edge = this.fx.ring(x, 0, z, r, r, sec, color, 0.7);
    const dome = this.fx.dome(x, 0, z, r, color, 0.045);
    const em = this.scene.particles.emitter('sparkles', { rate: 14, at: { x, y: 0.6, z }, radius: r * 0.8, color, duration: sec });
    const f: Effect = {
      t: 0,
      update: () => {
        for (const e of this.enemiesIn(x, z, r)) apply(e);
        return f.t < sec;
      },
      end: () => {
        this.fx.kill(disc);
        this.fx.kill(dome);
        void edge;
        em.stop();
      },
    };
    this.effects.push(f);
  }

  private shieldBubble(sec: number): void {
    const p = this.player;
    const b: Barrier = { kind: 'circle', minX: 0, maxX: 0, minZ: 0, maxZ: 0, x: p.x, z: p.z, r: 1.9, hp: 9999, maxHp: 9999, follow: true, label: 'Shield' };
    this.barriers.push(b);
    const dome = this.fx.dome(p.x, p.y, p.z, 1.9, '#6fe6ff', 0.12);
    const f: Effect = {
      t: 0,
      update: () => {
        b.x = p.x;
        b.z = p.z;
        dome.position.set(p.x, p.y, p.z);
        (dome.material as THREE.MeshBasicMaterial).opacity = 0.09 + 0.04 * Math.sin(f.t * 8) + (f.t > sec - 1 ? 0.1 * Math.sin(f.t * 40) : 0);
        return f.t < sec;
      },
      end: () => {
        b.dead = true;
        this.fx.kill(dome);
        this.sfx('shield_hit', { volume: 0.4, pitch: 0.7 });
      },
    };
    this.effects.push(f);
  }

  private inBubble(x: number, z: number): boolean {
    return this.barriers.some((b) => b.follow && !b.dead && Math.hypot(b.x - x, b.z - z) < b.r);
  }

  /** Cover wall in front of the player: barricade (Engineer Q/F), scrap wall (Construct), shield wall (Fortify). */
  private placeWall(kind: 'barricade' | 'scrap' | 'shield', width: number, hp: number, sec: number): void {
    const p = this.player;
    const horiz = Math.abs(this.aimX) > Math.abs(this.aimZ);
    const cx = p.x + this.aimX * 1.3, cz = p.z + this.aimZ * 1.3;
    const w = horiz ? 0.35 : width, d = horiz ? width : 0.35;
    const b: Barrier = {
      kind: 'rect', minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, x: cx, z: cz, r: 0, hp, maxHp: hp,
      label: kind === 'shield' ? 'Shield wall' : kind === 'scrap' ? 'Scrap wall' : 'Barricade',
    };
    const color = kind === 'shield' ? '#2fb7d6' : kind === 'scrap' ? '#7a849c' : '#c4531e';
    const h = kind === 'shield' ? 1.5 : 0.9;
    const mesh = this.fx.box(cx, p.y, cz, w, h, d, color, kind === 'shield' ? 1.6 : 0.05);
    if (kind === 'shield') {
      const m = mesh.material as THREE.MeshStandardMaterial;
      m.transparent = true;
      m.opacity = 0.55;
    }
    const stripe = kind === 'barricade' ? this.fx.box(cx, p.y + 0.62, cz, w + 0.02, 0.12, d + 0.02, '#ffb85c', 0.4) : null;
    const box = { minX: b.minX, minZ: b.minZ, maxX: b.maxX, maxZ: b.maxZ, h };
    this.scene.collision.addBox(box);
    this.barriers.push(b);
    this.scene.particles.burst(kind === 'shield' ? 'sparkles' : 'sparks', cx, p.y + 0.4, cz, 14, { radius: width * 0.4 });
    this.scene.particles.burst('puff', cx, p.y + 0.1, cz, 8, { radius: width * 0.4 });
    mesh.scale.y = 0.01;
    const f: Effect = {
      t: 0,
      update: () => {
        mesh.scale.y = Math.min(h, h * f.t * 6);
        mesh.position.y = p.y * 0 + mesh.scale.y / 2;
        if (b.hp < b.maxHp * 0.35 && fxRandom() < 0.05) this.scene.particles.burst('smoke', cx, 0.8, cz, 1, { radius: 0.4 });
        return f.t < sec && !b.dead;
      },
      end: () => {
        b.dead = true;
        this.scene.collision.removeBox(box);
        this.scene.particles.burst('puff', cx, 0.4, cz, 10, { radius: width * 0.4 });
        this.fx.kill(mesh);
        if (stripe) this.fx.kill(stripe);
      },
    };
    this.effects.push(f);
  }

  private damageBarrier(b: Barrier, dmg: number): void {
    if (b.follow) return;
    b.hp -= dmg;
    this.scene.particles.burst('sparks', b.x, 0.6, b.z, 3, { radius: 0.3 });
    if (b.hp <= 0 && !b.dead) {
      b.dead = true;
      this.sfx('explosion_small', { volume: 0.5, pitch: 1.3 });
    }
  }

  private updateBarriers(): void {
    for (let i = this.barriers.length - 1; i >= 0; i--) if (this.barriers[i].dead) this.barriers.splice(i, 1);
    for (let i = this.deployables.length - 1; i >= 0; i--) if (this.deployables[i].dead) this.deployables.splice(i, 1);
  }

  private deployTurret(x: number, z: number, power = 1, dur = 1): void {
    const d: Deployable = { kind: 'turret', x, z, hp: 40, dead: false };
    const life = 15 * dur;
    this.deployables.push(d);
    const base = this.fx.box(x, 0, z, 0.5, 0.35, 0.5, '#c4531e', 0.05);
    const head = this.fx.box(x, 0.35, z, 0.32, 0.22, 0.32, '#5b6378', 0.05);
    const eye = this.fx.box(x, 0.45, z + 0.17, 0.08, 0.06, 0.02, '#6fe6ff', 3);
    let fire = 0.4;
    this.scene.particles.burst('sparks', x, 0.4, z, 12, { radius: 0.3 });
    const f: Effect = {
      t: 0,
      update: (dt) => {
        fire -= dt;
        const e = this.nearestEnemy(x, z, 7.5);
        if (e && fire <= 0 && this.scene.collision.los(x, z, e.actor.x, e.actor.z)) {
          fire = 0.5;
          const ang = Math.atan2(e.actor.z - z, e.actor.x - x);
          head.rotation.y = -ang + Math.PI / 2;
          this.allyShot({ x: x + Math.cos(ang) * 0.3, z: z + Math.sin(ang) * 0.3, y: 0.5, angle: ang, speed: 14, damage: 5 * power, color: '#ff8a3d', size: 0.24, knockback: 1, range: 8 });
          this.sfx('tool_fire', { volume: 0.3, pitch: 1.7 });
        }
        return f.t < life && !d.dead;
      },
      end: () => {
        d.dead = true;
        this.scene.particles.burst('puff', x, 0.3, z, 10, { radius: 0.3 });
        this.fx.kill(base);
        this.fx.kill(head);
        this.fx.kill(eye);
      },
    };
    this.effects.push(f);
  }

  private deployDecoy(x: number, z: number, dur = 1): void {
    const d: Deployable = { kind: 'decoy', x, z, hp: 50, dead: false };
    const life = 6 * dur;
    this.deployables.push(d);
    const holo = this.fx.box(x, 0, z, 0.42, 1.35, 0.12, '#9c6bff', 2);
    const mat = holo.material as THREE.MeshStandardMaterial;
    mat.transparent = true;
    mat.opacity = 0.45;
    const ring = this.fx.disc(x, 0, z, 0.6, '#9c6bff', 0.25);
    const em = this.scene.particles.emitter('glitch', { rate: 10, at: { x, y: 0.7, z }, radius: 0.3, duration: life });
    const f: Effect = {
      t: 0,
      update: () => {
        mat.opacity = 0.3 + 0.25 * (fxRandom() < 0.1 ? 0 : 1);
        return f.t < life && !d.dead;
      },
      end: () => {
        d.dead = true;
        em.stop();
        this.fx.kill(holo);
        this.fx.kill(ring);
        this.scene.particles.burst('glitch', x, 0.7, z, 12, { radius: 0.4 });
      },
    };
    this.effects.push(f);
  }

  // ───────────────────────── gates ─────────────────────────
  private addGate(site: GateSite, solved: boolean): void {
    const g: ManagedGate = { site, solved, it: null };
    this.gates.set(site.id, g);
    if (solved) return;
    g.it = this.scene.addInteractable({
      id: `combat:gate:${site.id}`,
      x: site.use.x, z: site.use.z, radius: 1.7, label: 'Gate', lock: false,
      handler: () => {
        this.solveGate(site.id, false);
      },
    });
  }

  private updateGatePrompts(): void {
    for (const g of this.gates.values()) {
      if (!g.it || g.solved) continue;
      const cs = canSolve(g.site, this.role, this.partnerRole, this.robotLevel);
      let label: string;
      if (cs.own) {
        const seq = sequenceFor(cs.own, g.site.type);
        label = seq ? GATE_VERB[seq] : ability(cs.own)?.name ?? cs.own;
      } else if (cs.assist) {
        const seq = sequenceFor(cs.assist, g.site.type);
        const verb = seq ? GATE_VERB[seq] : cs.assist;
        label = this.assistT > 0 ? `${this.partnerName}: ${verb} (${Math.ceil(this.assistT)}s)` : `${this.partnerName}: ${verb}`;
      } else label = 'Blocked';
      g.it.def.label = label;
      g.it.def.enabled = !this.gateRunning;
    }
  }

  solveGate(gateId: string, assist = false): boolean {
    const g = this.gates.get(gateId);
    if (!g || g.solved || this.gateRunning) return false;
    const cs = canSolve(g.site, this.role, this.partnerRole, this.robotLevel);
    if (!assist && cs.own) {
      if (!this.tryUseAbility(cs.own, { ignoreCooldown: true })) return false;
      this.runGate(g, cs.own, false);
      return true;
    }
    if (cs.assist) {
      if (this.assistT > 0) {
        this.scene.ui.toast(`${this.partnerName}'s assist is recharging (${Math.ceil(this.assistT)}s)`);
        this.sfx('ui_error', { volume: 0.4 });
        return false;
      }
      this.assistT = ASSIST_COOLDOWN;
      this.runGate(g, cs.assist, true);
      return true;
    }
    this.scene.ui.toast('Nobody on the team can open this yet', 'i_lock');
    this.sfx('ui_error', { volume: 0.5 });
    return false;
  }

  private runGate(g: ManagedGate, abilityId: string, assist: boolean): void {
    const owner = abilityOwner(abilityId);
    const doer = assist
      ? owner === 'robot' ? this.opts.partnerRobot ?? this.robot : this.opts.partner ?? this.player
      : owner === 'robot' ? this.robot : this.player;
    if (assist) this.scene.ui.toast(`${this.partnerName}: "I've got this one."`, `i_role_${this.partnerRole}`);
    if (abilityId === 'construct') {
      // building costs scrap (GDD 4.3); with less than 3 the robot scrapes the parts together (never a soft-lock)
      const st = this.state;
      if (st.ship.scrap >= 3) {
        st.ship.scrap -= 3;
        this.scene.ui.toast('Construct: −3 scrap', 'i_scrap');
      } else this.scene.ui.toast('Low on scrap: built from salvage', 'i_scrap');
    }
    this.gateRunning = true;
    g.solved = true;
    if (g.it) this.scene.removeInteractable(g.it.id);
    g.it = null;
    // the driven robots must not fight the cutscene's walkTo
    const restore: { a: Actor; c: boolean }[] = [];
    for (const a of [this.opts.partner, this.opts.partnerRobot, this.fighting ? this.robot : undefined]) if (a) restore.push({ a, c: a.controlled });
    const self = this;
    function* run(): Co {
      try {
        yield* performGateSolution(self.scene, g.site, abilityId, doer);
      } finally {
        self.gateRunning = false;
        for (const r of restore) if (!r.a.removed) r.a.controlled = r.c;
        self.emit('combat:gate', { id: g.site.id, type: g.site.type, ability: abilityId, assist });
      }
    }
    this.scene.cutscene(run(), `gate:${g.site.id}`);
  }

  // ───────────────────────── misc ─────────────────────────
  emit(name: string, payload: unknown): void {
    try {
      this.scene.engine.events.emit(name, payload);
    } catch (e) {
      console.warn(`[combat] listener for ${name} threw`, e);
    }
  }

  drawUI(ui: UI): void {
    if (this.disposed) return;
    drawCombatHUD(ui, this);
  }

  snapshot(): Record<string, unknown> {
    const st = this.state;
    return {
      role: this.role,
      partnerRole: this.partnerRole,
      health: Math.round(st.player.health),
      energy: Math.round(st.robot.energy),
      integrity: Math.round(st.robot.integrity),
      level: st.robot.level,
      heat: +this.heat.toFixed(2),
      overheated: this.overheated,
      aggro: this.aggroNow,
      downed: this.downed,
      assist: +this.assistCharge.toFixed(2),
      enemies: this.list.map((e) => ({ uid: e.uid, id: e.id, state: e.state, hp: Math.ceil(e.hp), x: +e.actor.x.toFixed(1), z: +e.actor.z.toFixed(1), aggro: e.aggro })),
      gates: [...this.gates.values()].map((g) => ({ id: g.site.id, type: g.site.type, solved: g.solved })),
      cooldowns: Object.fromEntries([...this.cds].filter(([, v]) => v > 0).map(([k, v]) => [k, +v.toFixed(1)])),
    };
  }

  private debugApi(): Record<string, unknown> {
    return {
      snapshot: () => this.snapshot(),
      spawn: (id: string, x?: number, z?: number, n?: number) => {
        const px = x ?? this.player.x + this.aimX * 4, pz = z ?? this.player.z + this.aimZ * 4;
        return (n ?? 1) > 1 ? this.spawnGroup(id, px, pz, n).length : (this.spawnEnemy(id, px, pz), 1);
      },
      killAll: () => {
        for (const e of this.list) if (e.alive) this.hitEnemy(e, 99999, this.player, 0);
      },
      clear: () => this.clearEnemies(),
      solveGate: (id: string, assist?: boolean) => this.solveGate(id, !!assist),
      heal: () => {
        this.state.player.health = 100;
        this.state.robot.energy = this.state.robot.energyMax;
        this.state.robot.integrity = this.state.robot.integrityMax;
        if (this.downed) this.revive(100);
      },
      interactDisabled: (uid: number, choice: 'reboot' | 'salvage') => {
        const e = this.list.find((x) => x.uid === uid && x.state === 'disabled');
        if (!e) return false;
        if (choice === 'reboot' && e.def.rebootable) this.reboot(e);
        else this.salvage(e);
        return true;
      },
      resetCooldowns: () => {
        this.cds.clear();
        this.assistT = 0;
      },
      use: (id: string) => {
        if (this.robotSlots.includes(id)) this.useRobotSlot(this.robotSlots.indexOf(id));
        else if (this.skillSlots.includes(id)) this.usePlayerSkill(this.skillSlots.indexOf(id));
        else if (id === 'assist') this.useAssist();
        else return false;
        return true;
      },
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const e of this.list) this.removeEnemy(e);
    this.list.length = 0;
    for (const s of this.shots) this.killShot(s, false);
    this.shots = [];
    for (const f of this.effects) {
      try {
        f.end?.();
      } catch (e) {
        console.warn('[combat] effect cleanup failed', e);
      }
    }
    this.effects = [];
    for (const g of this.gates.values()) if (g.it) this.scene.removeInteractable(g.it.id);
    this.gates.clear();
    this.restoreFollower();
    for (const r of this.prevControlled) if (!r.a.removed) r.a.controlled = r.c;
    const ctl = this.playerCtl;
    if (ctl) ctl.speedMul = this.prevSpeedMul;
    if (this.player.data.cloaked) {
      this.player.data.cloaked = false;
      this.player.tint('#ffffff', 0);
    }
    this.fx.dispose();
    try {
      this.scene.engine.registerDebug('combat', { attached: false });
    } catch {
      /* ignore */
    }
  }
}

function itemName(id: string): string {
  return ITEMS.find((i) => i.id === id)?.name ?? id;
}

function placeBeamMesh(m: THREE.Object3D, ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number): void {
  const len = Math.max(0.001, Math.hypot(bx - ax, by - ay, bz - az));
  m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  m.scale.set(w, w, len);
  m.lookAt(bx, by, bz);
}

/** Steer helper for rescued robots (uses the enemy's nav cache). */
function steerSafe(a: Actor, e: Enemy, x: number, z: number, speed: number, dt: number): boolean {
  const d = Math.hypot(a.x - x, a.z - z);
  if (d < 1) return true;
  const ox = a.x, oz = a.z;
  const step = Math.min(d, speed * dt);
  if (!a.host.collision.clearLine(a.x, a.z, x, z, a.radius * 0.9, a.mode, a.body.ground)) {
    e.nav.repath -= dt;
    if (!e.nav.path || e.nav.repath <= 0) {
      e.nav.path = a.host.collision.findPath(a.x, a.z, x, z, { mode: a.mode, r: a.radius, maxNodes: 2000 });
      e.nav.repath = 1;
    }
    const p = e.nav.path;
    if (p && p.length) {
      while (p.length > 1 && Math.hypot(p[0].x - a.x, p[0].z - a.z) < 0.3) p.shift();
      const dx = p[0].x - a.x, dz = p[0].z - a.z, l = Math.hypot(dx, dz) || 1;
      a.move((dx / l) * step, (dz / l) * step);
    } else return true;
  } else a.move(((x - a.x) / d) * step, ((z - a.z) / d) * step);
  a.vx = (a.x - ox) / dt;
  a.vz = (a.z - oz) / dt;
  a.facing = dirTo(a.vx, a.vz, a.facing);
  return false;
}

/** Attach field combat to a WorldScene. See README.md. */
export function attachCombat(scene: WorldScene, opts: CombatOptions): CombatController {
  return new Combat(scene, opts);
}
