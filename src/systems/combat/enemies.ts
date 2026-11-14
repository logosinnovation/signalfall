// Enemy runtime + AI. One AI routine per ENEMY_IDS entry, each with its own telegraph:
//   crawler      chase → red wind-up flash → lunge
//   drone        flies, kites at range, strafes, charge flash → bolt
//   sentinel     stationary, laser sight sweeps, wind-up → sweeping burst
//   brute        slow chase → ground telegraph disc → shockwave ring
//   swarmling    fast zig-zag packs, nipping contact hits
//   seeder       regenerating shield dome, keeps range, 3-way orb spread
//   warden_node  stationary jammer: pulses and spawns swarmlings
//   raider       human rifle: keeps range, glint → 3-round burst; flees when beaten (not rebootable)
//   grazer       passive wildlife: wanders, flees when you get close or hit
//   stalker      territorial: growl flash → straight charge; goes home when you leave
//   glider       flying wildlife: circles, rises → swoop through the target
// All randomness from the engine RNG (ctx.rng); cosmetic flicker uses fxRandom.

import { fxRandom, type Actor, type EmitterHandle } from '../../engine';
import type { CombatEnemyDef } from './defs';
import { newNav, slide, steer, dist, type Nav } from './steer';
import type { EnemyCtx, EnemyHandle, EnemyState, Target } from './types';

const HUSH_TINT = '#9aa0b0';
const HUSH_GLOW = '#ff4fd8';

export class Enemy implements EnemyHandle {
  readonly uid: number;
  readonly id: string;
  readonly def: CombatEnemyDef;
  readonly actor: Actor;
  hp: number;
  maxHp: number;
  shield: number;
  shieldMax: number;
  state: EnemyState = 'idle';
  aggro = false;
  group: string | null;
  home: { x: number; z: number };
  nav: Nav = newNav();
  /** State timer (counts down). */
  t = 0;
  /** Attack cooldown. */
  cd = 0;
  kx = 0;
  kz = 0;
  /** Show the health bar while > 0. */
  barT = 0;
  slowT = 0;
  slowMul = 1;
  stunT = 0;
  rootT = 0;
  analyzedT = 0;
  revealT = 0;
  target: Target | null = null;
  lostT = 0;
  dmgMul: number;
  /** Lunge / charge / swoop direction. */
  dx = 0;
  dz = 0;
  aim = 0;
  sweep = 0;
  shots = 0;
  strafe = 1;
  strafeT = 0;
  hitOnce = false;
  shieldDelay = 0;
  fear = 0;
  parent = 0;
  wanderT = 0;
  wx = 0;
  wz = 0;
  glitch: EmitterHandle | null = null;
  flickT = 0;
  /** Set by the controller (shield dome, laser sight). */
  visuals: Record<string, unknown> = {};
  /** Damage source of the last hit (for knockback/flee direction). */
  lastHitFrom: { x: number; z: number } | null = null;

  constructor(uid: number, def: CombatEnemyDef, actor: Actor, opts: { group: string | null; home: { x: number; z: number }; hpMul: number; dmgMul: number; rngCd: number }) {
    this.uid = uid;
    this.id = def.id;
    this.def = def;
    this.actor = actor;
    this.maxHp = this.hp = Math.max(1, Math.round(def.hp * opts.hpMul));
    this.shieldMax = this.shield = def.shield;
    this.group = opts.group;
    this.home = opts.home;
    this.dmgMul = opts.dmgMul;
    this.cd = opts.rngCd;
    this.wx = opts.home.x;
    this.wz = opts.home.z;
  }

  get alive(): boolean {
    return this.state !== 'disabled' && this.state !== 'rebooting' && this.state !== 'leaving' && this.state !== 'gone' && this.state !== 'flee';
  }

  /** Hostile and counts for combat music (grazers never do). */
  get hostile(): boolean {
    return this.alive && this.def.ai !== 'grazer';
  }

  get damage(): number {
    return Math.max(1, Math.round(this.def.damage * this.dmgMul));
  }

  get speed(): number {
    if (this.rootT > 0) return 0;
    return this.def.speed * (this.slowT > 0 ? this.slowMul : 1);
  }

  /** Apply the hushed look (grey tint, magenta glow, static). */
  applyHushedLook(ctx: EnemyCtx): void {
    if (!this.def.hushed) return;
    const a = this.actor;
    a.tint(HUSH_TINT, 0.85);
    a.glowTint(HUSH_GLOW, 1);
    this.glitch = ctx.scene.particles.emitter('glitch', {
      rate: this.def.id === 'swarmling' ? 2 : 5,
      at: () => (a.removed ? null : { x: a.x, y: a.y + a.hover + a.height * 0.55, z: a.z }),
      radius: this.def.radius + 0.1,
    });
    this.flickT = 0.5 + fxRandom() * 1.5;
  }

  clearHushedLook(): void {
    this.glitch?.stop();
    this.glitch = null;
    this.actor.tint('#ffffff', 0);
    this.actor.glowTint('#ffffff', 0);
  }

  hasAnim(base: string): boolean {
    const anims = this.actor.sheet.anims;
    return !!anims[base] || Object.keys(anims).some((k) => k.startsWith(base + '_'));
  }

  playOnce(base: string): void {
    if (this.hasAnim(base)) this.actor.play(base, { restart: true, then: 'auto' });
  }

  setState(s: EnemyState, t = 0): void {
    this.state = s;
    this.t = t;
    if (s !== 'windup' && s !== 'attack') {
      if (this.hasAnim('attack')) this.actor.play(null);
    }
  }

  /** Main per-tick update (only while the enemy is alive or fleeing). */
  update(ctx: EnemyCtx, dt: number): void {
    const a = this.actor;
    // timers
    this.t -= dt;
    this.cd -= dt;
    this.barT = Math.max(0, this.barT - dt);
    this.slowT = Math.max(0, this.slowT - dt);
    this.stunT = Math.max(0, this.stunT - dt);
    this.rootT = Math.max(0, this.rootT - dt);
    this.analyzedT = Math.max(0, this.analyzedT - dt);
    this.revealT = Math.max(0, this.revealT - dt);
    this.shieldDelay -= dt;
    if (this.shieldMax > 0 && this.shieldDelay <= 0 && this.shield < this.shieldMax) this.shield = Math.min(this.shieldMax, this.shield + 10 * dt);
    // static flicker on hushed machines (cosmetic)
    if (this.glitch) {
      this.flickT -= dt;
      if (this.flickT <= 0) {
        this.flickT = 0.6 + fxRandom() * 2.2;
        a.flash(HUSH_GLOW, 0.07);
        ctx.scene.particles.burst('glitch', a.x, a.y + a.hover + a.height * 0.5, a.z, 4, { radius: 0.25 });
      }
    }
    // knockback
    if (Math.abs(this.kx) + Math.abs(this.kz) > 0.05) {
      slide(a, this.kx, this.kz, dt);
      const k = Math.exp(-dt * 9);
      this.kx *= k;
      this.kz *= k;
      if (this.state !== 'attack') return;
    } else this.kx = this.kz = 0;
    if (this.state === 'flee') return this.flee(ctx, dt);
    if (this.stunT > 0) {
      a.vx = a.vz = 0;
      if (this.state === 'windup' || this.state === 'attack') this.setState('chase');
      return;
    }
    switch (this.def.ai) {
      case 'crawler': return this.crawler(ctx, dt);
      case 'drone': return this.drone(ctx, dt);
      case 'sentinel': return this.sentinel(ctx, dt);
      case 'brute': return this.brute(ctx, dt);
      case 'swarmling': return this.swarmling(ctx, dt);
      case 'seeder': return this.seeder(ctx, dt);
      case 'warden_node': return this.wardenNode(ctx, dt);
      case 'raider': return this.raider(ctx, dt);
      case 'grazer': return this.grazer(ctx, dt);
      case 'stalker': return this.stalker(ctx, dt);
      case 'glider': return this.glider(ctx, dt);
    }
  }

  // ───────────────────────── shared ─────────────────────────
  /** Pick/refresh the target. Returns it (or null). Handles aggro, leash and return-home. */
  protected acquire(ctx: EnemyCtx, dt: number): Target | null {
    const a = this.actor;
    if (this.state === 'return') {
      if (dist(a, this.home) < 1.2) this.setState('idle');
      return null;
    }
    const ts = ctx.targets();
    const range = this.aggro ? Math.max(this.def.aggroRange * 1.7, 9) : this.def.aggroRange;
    let best: Target | null = null, bestScore = Infinity;
    for (const t of ts) {
      const d = dist(a, t);
      if (d > range) continue;
      if (!this.aggro && !ctx.scene.collision.los(a.x, a.z, t.x, t.z)) continue;
      const s = d * t.weight;
      if (s < bestScore) {
        bestScore = s;
        best = t;
      }
    }
    if (best) {
      this.lostT = 0;
      if (!this.aggro) {
        this.aggro = true;
        ctx.alert(this.uid);
        if (this.def.hushed) ctx.sfx('static_burst', { volume: 0.25, pitch: 1.2 });
        if (this.state === 'idle') this.setState('chase');
      }
    } else if (this.aggro) {
      this.lostT += dt;
      if (this.lostT > 3) this.deaggro();
    }
    if (this.aggro && this.def.leash < 90 && dist(a, this.home) > this.def.leash) {
      this.deaggro();
      return null;
    }
    this.target = best;
    return best;
  }

  deaggro(): void {
    this.aggro = false;
    this.target = null;
    this.lostT = 0;
    this.setState(this.def.speed > 0 ? 'return' : 'idle');
  }

  protected goHome(dt: number): void {
    steer(this.actor, this.nav, this.home.x, this.home.z, this.def.speed, dt, 0.6);
  }

  protected faceT(t: { x: number; z: number }): void {
    this.actor.face(t);
  }

  protected angleTo(t: { x: number; z: number }): number {
    return Math.atan2(t.z - this.actor.z, t.x - this.actor.x);
  }

  protected muzzleY(): number {
    return this.actor.y + this.actor.hover + Math.min(0.9, this.actor.height * 0.55);
  }

  /** Contact damage against any ally target inside reach. Returns true if something was hit. */
  protected contact(ctx: EnemyCtx, pad: number, dmg: number): boolean {
    for (const t of ctx.targets()) {
      if (dist(this.actor, t) < this.def.radius + t.r + pad) {
        ctx.hurtTarget(t, dmg, this.actor);
        return true;
      }
    }
    return false;
  }

  protected idleWander(ctx: EnemyCtx, dt: number, radius: number, speedMul: number): void {
    this.wanderT -= dt;
    if (this.wanderT <= 0) {
      this.wanderT = ctx.rng.range(1.8, 4.2);
      const ang = ctx.rng.range(0, Math.PI * 2), r = ctx.rng.range(0.5, radius);
      this.wx = this.home.x + Math.cos(ang) * r;
      this.wz = this.home.z + Math.sin(ang) * r;
    }
    if (steer(this.actor, this.nav, this.wx, this.wz, this.def.speed * speedMul, dt, 0.3)) this.actor.vx = this.actor.vz = 0;
  }

  // ───────────────────────── crawler ─────────────────────────
  private crawler(ctx: EnemyCtx, dt: number): void {
    const a = this.actor;
    if (this.state === 'windup') {
      a.vx = a.vz = 0;
      if (this.t <= 0) {
        this.setState('attack', 0.24);
        this.hitOnce = false;
        ctx.sfx('dash', { volume: 0.5, pitch: 1.4 });
      }
      return;
    }
    if (this.state === 'attack') {
      slide(a, this.dx * 8.5, this.dz * 8.5, dt);
      if (!this.hitOnce && this.contact(ctx, 0.2, this.damage)) this.hitOnce = true;
      if (this.t <= 0) {
        this.setState('recover', 0.6);
        this.cd = this.def.cooldown;
      }
      return;
    }
    if (this.state === 'recover') {
      a.vx = a.vz = 0;
      if (this.t <= 0) this.setState('chase');
      return;
    }
    const t = this.acquire(ctx, dt);
    if (this.state === 'return') return this.goHome(dt);
    if (!t) {
      a.vx = a.vz = 0;
      return;
    }
    const d = dist(a, t);
    if (d < this.def.range && this.cd <= 0 && ctx.scene.collision.los(a.x, a.z, t.x, t.z)) {
      this.dx = (t.x - a.x) / (d || 1);
      this.dz = (t.z - a.z) / (d || 1);
      this.faceT(t);
      this.setState('windup', this.def.windup);
      a.flash('#ff5a5f', this.def.windup);
      this.playOnce('attack');
      ctx.fx.ring(a.x, a.y, a.z, 0.2, 0.9, this.def.windup, '#ff5a5f', 0.8);
      return;
    }
    steer(a, this.nav, t.x, t.z, this.speed, dt, this.def.range * 0.6);
  }

  // ───────────────────────── drone ─────────────────────────
  private drone(ctx: EnemyCtx, dt: number): void {
    const a = this.actor;
    if (this.state === 'windup') {
      a.vx = a.vz = 0;
      if (this.target) this.faceT(this.target);
      if (this.t <= 0) {
        const t = this.target;
        if (t) {
          const lead = 0.25;
          const tx = t.x + (t.actor?.vx ?? 0) * lead, tz = t.z + (t.actor?.vz ?? 0) * lead;
          ctx.enemyShot({ x: a.x, z: a.z, y: this.muzzleY(), angle: Math.atan2(tz - a.z, tx - a.x), speed: this.def.shotSpeed, damage: this.damage, color: '#ff4fd8' });
          ctx.sfx('tool_fire', { volume: 0.35, pitch: 1.5 });
        }
        this.cd = this.def.cooldown + ctx.rng.range(-0.2, 0.4);
        this.setState('chase');
      }
      return;
    }
    const t = this.acquire(ctx, dt);
    if (this.state === 'return') return this.goHome(dt);
    if (!t) {
      this.idleWander(ctx, dt, 2, 0.4);
      return;
    }
    const d = dist(a, t);
    const r = this.def.range;
    this.strafeT -= dt;
    if (this.strafeT <= 0) {
      this.strafeT = ctx.rng.range(1.2, 2.6);
      this.strafe = ctx.rng.chance(0.5) ? 1 : -1;
    }
    const ux = (a.x - t.x) / (d || 1), uz = (a.z - t.z) / (d || 1);
    let vx = -uz * this.strafe * 0.8, vz = ux * this.strafe * 0.8;
    if (d < r - 1.2) {
      vx += ux;
      vz += uz;
    } else if (d > r + 0.8) {
      vx -= ux * 1.2;
      vz -= uz * 1.2;
    }
    const l = Math.hypot(vx, vz) || 1;
    if (d > r + 3) steer(a, this.nav, t.x, t.z, this.speed, dt, r);
    else if (slide(a, (vx / l) * this.speed, (vz / l) * this.speed, dt)) this.strafe = -this.strafe as 1 | -1;
    this.faceT(t);
    if (this.cd <= 0 && d < r + 1.5 && ctx.scene.collision.los(a.x, a.z, t.x, t.z)) {
      this.setState('windup', this.def.windup);
      a.flash('#ff4fd8', this.def.windup);
      ctx.scene.particles.burst('sparkles', a.x, this.muzzleY(), a.z, 5, { radius: 0.15, color: '#ff4fd8' });
    }
  }

  // ───────────────────────── sentinel ─────────────────────────
  private sentinel(ctx: EnemyCtx, dt: number): void {
    const a = this.actor;
    a.vx = a.vz = 0;
    const t = this.acquire(ctx, dt);
    const want = t ? this.angleTo(t) : this.aim;
    if (this.state === 'idle' || this.state === 'return' || this.state === 'chase') {
      // idle sweep back and forth; track slowly when a target is near
      this.sweep += dt * 1.1;
      if (t) this.aim = turnToward(this.aim, want, dt * 1.6);
      else this.aim += Math.sin(this.sweep) * dt * 0.9;
      if (t && this.cd <= 0 && ctx.scene.collision.los(a.x, a.z, t.x, t.z)) {
        this.setState('windup', this.def.windup);
        a.flash('#ff5a5f', this.def.windup);
        ctx.sfx('relay_tune', { volume: 0.3, pitch: 1.8 });
      }
    } else if (this.state === 'windup') {
      if (t) this.aim = turnToward(this.aim, want - 0.45, dt * 3);
      if (this.t <= 0) {
        this.setState('attack', 1.25);
        this.shots = 0;
        this.sweep = 0;
      }
    } else if (this.state === 'attack') {
      // sweep across the target's bearing while firing
      this.aim += dt * 0.75;
      this.sweep -= dt;
      if (this.sweep <= 0) {
        this.sweep = this.def.cooldown;
        ctx.enemyShot({ x: a.x, z: a.z, y: this.muzzleY(), angle: this.aim, speed: this.def.shotSpeed, damage: this.damage, color: '#ff5a5f', size: 0.26 });
        ctx.sfx('tool_fire', { volume: 0.25, pitch: 1.9 });
      }
      if (this.t <= 0) {
        this.setState('recover', 1.3);
      }
    } else if (this.state === 'recover') {
      if (this.t <= 0) {
        this.cd = 0;
        this.setState('chase');
      }
    }
    a.facing = angleToDir(this.aim);
  }

  // ───────────────────────── brute ─────────────────────────
  private brute(ctx: EnemyCtx, dt: number): void {
    const a = this.actor;
    if (this.state === 'windup') {
      a.vx = a.vz = 0;
      if (this.t <= 0) {
        this.setState('recover', 0.9);
        this.cd = this.def.cooldown;
        const R = 3.2;
        ctx.fx.ring(a.x, a.y, a.z, 0.4, R + 0.2, 0.45, '#ff8a3d', 1);
        ctx.fx.ring(a.x, a.y, a.z, 0.2, R * 0.7, 0.35, '#ffe2a8', 0.8);
        ctx.scene.particles.burst('smoke', a.x, a.y + 0.1, a.z, 14, { radius: 1.2 });
        ctx.scene.particles.burst('sparks', a.x, a.y + 0.1, a.z, 12, { radius: 0.8 });
        ctx.sfx('explosion_small', { volume: 0.9, pitch: 0.7 });
        ctx.shake(0.22, 0.35);
        ctx.hurtAllies(a.x, a.z, R, this.damage, a);
      }
      return;
    }
    if (this.state === 'recover') {
      a.vx = a.vz = 0;
      if (this.t <= 0) this.setState('chase');
      return;
    }
    const t = this.acquire(ctx, dt);
    if (this.state === 'return') return this.goHome(dt);
    if (!t) {
      a.vx = a.vz = 0;
      return;
    }
    const d = dist(a, t);
    if (d < this.def.range && this.cd <= 0) {
      this.faceT(t);
      this.setState('windup', this.def.windup);
      a.flash('#ff8a3d', this.def.windup);
      this.playOnce('attack');
      ctx.fx.telegraph(a.x, a.y, a.z, 3.2, this.def.windup, '#ff8a3d');
      ctx.sfx('robot_powerdown', { volume: 0.4, pitch: 0.6 });
      return;
    }
    steer(a, this.nav, t.x, t.z, this.speed, dt, this.def.range * 0.7);
  }

  // ───────────────────────── swarmling ─────────────────────────
  private swarmling(ctx: EnemyCtx, dt: number): void {
    const a = this.actor;
    if (this.state === 'recover') {
      if (this.t <= 0) this.setState('chase');
      a.vx *= 0.9;
      a.vz *= 0.9;
      return;
    }
    const t = this.acquire(ctx, dt);
    if (this.state === 'return') return this.goHome(dt);
    if (!t) {
      this.idleWander(ctx, dt, 1.5, 0.35);
      return;
    }
    const d = dist(a, t);
    this.sweep += dt * 9;
    // zig-zag: offset the aim point sideways
    const ux = (t.x - a.x) / (d || 1), uz = (t.z - a.z) / (d || 1);
    const side = Math.sin(this.sweep + this.uid) * Math.min(1.2, d * 0.4);
    const tx = t.x - uz * side, tz = t.z + ux * side;
    steer(a, this.nav, tx, tz, this.speed, dt, 0.05);
    if (this.cd <= 0 && d < this.def.radius + t.r + 0.25) {
      ctx.hurtTarget(t, this.damage, a);
      this.cd = this.def.cooldown;
      this.kx = -ux * 4;
      this.kz = -uz * 4;
      this.setState('recover', 0.25);
    }
  }

  // ───────────────────────── seeder ─────────────────────────
  private seeder(ctx: EnemyCtx, dt: number): void {
    const a = this.actor;
    if (this.state === 'windup') {
      a.vx = a.vz = 0;
      if (this.target) this.faceT(this.target);
      if (this.t <= 0) {
        const t = this.target;
        if (t) {
          const base = this.angleTo(t);
          for (const off of [-0.32, 0, 0.32])
            ctx.enemyShot({ x: a.x, z: a.z, y: this.muzzleY(), angle: base + off, speed: this.def.shotSpeed, damage: this.damage, color: '#6fe6ff', look: 'orb', size: 0.42 });
          ctx.sfx('ship_ion', { volume: 0.4, pitch: 1.3 });
        }
        this.cd = this.def.cooldown;
        this.setState('chase');
      }
      return;
    }
    if (this.state === 'recover') {
      a.vx = a.vz = 0;
      if (this.t <= 0) this.setState('chase');
      return;
    }
    const t = this.acquire(ctx, dt);
    if (this.state === 'return') return this.goHome(dt);
    if (!t) {
      a.vx = a.vz = 0;
      return;
    }
    const d = dist(a, t);
    if (d > this.def.range) steer(a, this.nav, t.x, t.z, this.speed, dt, this.def.range - 0.5);
    else if (d < this.def.range - 2) {
      const ux = (a.x - t.x) / (d || 1), uz = (a.z - t.z) / (d || 1);
      slide(a, ux * this.speed, uz * this.speed, dt);
      this.faceT(t);
    } else {
      a.vx = a.vz = 0;
      this.faceT(t);
    }
    if (this.cd <= 0 && d < this.def.range + 1 && ctx.scene.collision.los(a.x, a.z, t.x, t.z)) {
      this.setState('windup', this.def.windup);
      a.flash('#6fe6ff', this.def.windup);
      ctx.fx.ring(a.x, a.y, a.z, 1.2, 0.3, this.def.windup, '#6fe6ff', 0.7);
    }
  }

  // ───────────────────────── warden node ─────────────────────────
  private wardenNode(ctx: EnemyCtx, dt: number): void {
    const a = this.actor;
    a.vx = a.vz = 0;
    const t = this.acquire(ctx, dt);
    if (this.state === 'windup') {
      if (this.t <= 0) {
        // spawn a pair of swarmlings and pulse
        for (let i = 0; i < 2 && ctx.minionCount(this.uid) < 5; i++) {
          const ang = ctx.rng.range(0, Math.PI * 2);
          ctx.spawnMinion('swarmling', a.x + Math.cos(ang) * 1.1, a.z + Math.sin(ang) * 1.1, this.uid);
        }
        ctx.fx.ring(a.x, a.y, a.z, 0.5, 2.6, 0.5, '#ff4fd8', 1);
        ctx.scene.particles.burst('glitch', a.x, a.y + 0.6, a.z, 18, { radius: 0.7 });
        ctx.sfx('static_burst', { volume: 0.6, pitch: 0.8 });
        ctx.hurtAllies(a.x, a.z, 2.5, this.damage, a);
        this.cd = this.def.cooldown;
        this.setState('chase');
      }
      return;
    }
    if (t && this.cd <= 0) {
      this.setState('windup', this.def.windup);
      a.flash('#ff4fd8', this.def.windup);
      ctx.fx.telegraph(a.x, a.y, a.z, 2.5, this.def.windup, '#ff4fd8');
    }
    if (t) this.faceT(t);
  }

  // ───────────────────────── raider ─────────────────────────
  private raider(ctx: EnemyCtx, dt: number): void {
    const a = this.actor;
    if (this.state === 'windup') {
      a.vx = a.vz = 0;
      if (this.target) this.faceT(this.target);
      if (this.t <= 0) {
        this.setState('attack', 0.36);
        this.shots = 0;
        this.sweep = 0;
      }
      return;
    }
    if (this.state === 'attack') {
      a.vx = a.vz = 0;
      this.sweep -= dt;
      if (this.sweep <= 0 && this.shots < 3) {
        this.sweep = 0.12;
        this.shots++;
        const t = this.target;
        if (t) {
          const spread = (this.shots - 2) * 0.06;
          ctx.enemyShot({ x: a.x, z: a.z, y: this.muzzleY(), angle: this.angleTo(t) + spread, speed: this.def.shotSpeed, damage: this.damage, color: '#ffb85c', size: 0.24 });
          ctx.sfx('tool_fire', { volume: 0.4, pitch: 0.8 });
        }
      }
      if (this.t <= 0) {
        this.cd = this.def.cooldown + ctx.rng.range(-0.3, 0.5);
        this.setState('chase');
      }
      return;
    }
    const t = this.acquire(ctx, dt);
    if (this.state === 'return') return this.goHome(dt);
    if (!t) {
      a.vx = a.vz = 0;
      return;
    }
    const d = dist(a, t);
    const los = ctx.scene.collision.los(a.x, a.z, t.x, t.z);
    if (!los || d > this.def.range + 0.5) steer(a, this.nav, t.x, t.z, this.speed, dt, 1);
    else if (d < this.def.range - 2.2) {
      const ux = (a.x - t.x) / (d || 1), uz = (a.z - t.z) / (d || 1);
      slide(a, ux * this.speed * 0.8, uz * this.speed * 0.8, dt);
      this.faceT(t);
    } else {
      this.strafeT -= dt;
      if (this.strafeT <= 0) {
        this.strafeT = ctx.rng.range(0.8, 1.8);
        this.strafe = ctx.rng.chance(0.5) ? 1 : -1;
      }
      const ux = (t.x - a.x) / (d || 1), uz = (t.z - a.z) / (d || 1);
      if (slide(a, -uz * this.strafe * this.speed * 0.5, ux * this.strafe * this.speed * 0.5, dt)) this.strafe = -this.strafe;
      this.faceT(t);
    }
    if (this.cd <= 0 && los && d < this.def.range + 1) {
      this.setState('windup', this.def.windup);
      a.flash('#ffe2a8', 0.12);
      ctx.scene.particles.burst('sparkles', a.x, this.muzzleY(), a.z, 3, { radius: 0.1, color: '#ffe2a8' });
    }
  }

  // ───────────────────────── grazer (passive wildlife) ─────────────────────────
  private grazer(ctx: EnemyCtx, dt: number): void {
    const a = this.actor;
    this.fear -= dt;
    let threat: Target | null = null, td = Infinity;
    for (const t of ctx.targets()) {
      if (t.kind === 'barricade' || t.kind === 'turret') continue;
      const d = dist(a, t);
      if (d < td) {
        td = d;
        threat = t;
      }
    }
    if (threat && td < this.def.aggroRange) this.fear = Math.max(this.fear, 2.5);
    if (this.fear > 0) {
      const from = this.lastHitFrom && this.fear > 2 ? this.lastHitFrom : threat ?? this.home;
      const d = dist(a, from) || 1;
      const ux = (a.x - from.x) / d, uz = (a.z - from.z) / d;
      if (slide(a, ux * this.def.speed * 1.7, uz * this.def.speed * 1.7, dt)) {
        // cornered: veer
        slide(a, -uz * this.def.speed, ux * this.def.speed, dt);
      }
      a.facing = angleToDir(Math.atan2(a.vz, a.vx));
      return;
    }
    this.idleWander(ctx, dt, 3, 0.35);
  }

  // ───────────────────────── stalker (territorial) ─────────────────────────
  private stalker(ctx: EnemyCtx, dt: number): void {
    const a = this.actor;
    if (this.state === 'windup') {
      a.vx = a.vz = 0;
      if (this.t <= 0) {
        this.setState('attack', 0.5);
        this.hitOnce = false;
        ctx.sfx('dash', { volume: 0.6, pitch: 0.7 });
      }
      return;
    }
    if (this.state === 'attack') {
      if (slide(a, this.dx * 8, this.dz * 8, dt)) this.t = Math.min(this.t, 0.02);
      ctx.scene.particles.burst('puff', a.x, a.y + 0.05, a.z, 1, { radius: 0.2 });
      if (!this.hitOnce && this.contact(ctx, 0.15, this.damage)) this.hitOnce = true;
      if (this.t <= 0) {
        this.setState('recover', 0.9);
        this.cd = this.def.cooldown;
      }
      return;
    }
    if (this.state === 'recover') {
      a.vx = a.vz = 0;
      if (this.t <= 0) this.setState('chase');
      return;
    }
    // territorial: only targets inside the territory count
    const t = this.acquire(ctx, dt);
    if (this.state === 'return') return this.goHome(dt);
    if (!t || dist(t, this.home) > this.def.leash) {
      if (this.aggro && t) this.deaggro();
      if (!this.aggro) this.idleWander(ctx, dt, 2, 0.3);
      return;
    }
    const d = dist(a, t);
    this.faceT(t);
    if (d < this.def.range && this.cd <= 0 && ctx.scene.collision.los(a.x, a.z, t.x, t.z)) {
      this.dx = (t.x - a.x) / (d || 1);
      this.dz = (t.z - a.z) / (d || 1);
      this.setState('windup', this.def.windup);
      a.flash('#ffb85c', this.def.windup);
      this.playOnce('attack');
      ctx.fx.beam(a.x, a.y + 0.05, a.z, a.x + this.dx * 4, a.y + 0.05, a.z + this.dz * 4, '#ff5a5f', this.def.windup, 0.12);
      return;
    }
    steer(a, this.nav, t.x, t.z, this.speed * 0.8, dt, 2.5);
  }

  // ───────────────────────── glider (flying wildlife) ─────────────────────────
  private glider(ctx: EnemyCtx, dt: number): void {
    const a = this.actor;
    const baseHover = this.def.hover;
    if (this.state === 'windup') {
      a.vx = a.vz = 0;
      a.hover = Math.min(baseHover + 0.6, a.hover + dt * 1.5);
      if (this.t <= 0) {
        this.setState('attack', 0.55);
        this.hitOnce = false;
        ctx.sfx('thrusters', { volume: 0.4, pitch: 1.6 });
      }
      return;
    }
    if (this.state === 'attack') {
      slide(a, this.dx * 9, this.dz * 9, dt);
      const k = 1 - this.t / 0.55;
      a.hover = baseHover + 0.6 - Math.sin(k * Math.PI) * (baseHover + 0.3);
      if (!this.hitOnce && a.hover < 0.8 && this.contact(ctx, 0.2, this.damage)) this.hitOnce = true;
      if (this.t <= 0) {
        this.setState('recover', 0.8);
        this.cd = this.def.cooldown;
      }
      return;
    }
    a.hover += (baseHover - a.hover) * Math.min(1, dt * 3);
    const t = this.acquire(ctx, dt);
    if (this.state === 'return') return this.goHome(dt);
    // circle (home, or the target when hunting)
    this.sweep += dt * 1.3;
    const c = t ?? this.home;
    const R = t ? 3.2 : 2.6;
    const tx = c.x + Math.cos(this.sweep + this.uid) * R, tz = c.z + Math.sin(this.sweep + this.uid) * R;
    steer(a, this.nav, tx, tz, this.def.speed, dt, 0.1);
    if (this.state === 'recover') {
      if (this.t <= 0) this.setState('chase');
      return;
    }
    if (t && this.cd <= 0 && dist(a, t) < this.def.range) {
      const d = dist(a, t);
      this.dx = (t.x - a.x) / (d || 1);
      this.dz = (t.z - a.z) / (d || 1);
      this.faceT(t);
      this.setState('windup', this.def.windup);
      a.flash('#ffe2a8', this.def.windup);
      ctx.fx.telegraph(t.x, t.y, t.z, 0.8, this.def.windup + 0.25, '#ffb85c');
    }
  }

  // ───────────────────────── fleeing (raiders, wildlife after defeat) ─────────────────────────
  private flee(ctx: EnemyCtx, dt: number): void {
    const a = this.actor;
    const from = this.lastHitFrom ?? ctx.targets()[0] ?? this.home;
    const d = dist(a, from) || 1;
    const ux = (a.x - from.x) / d, uz = (a.z - from.z) / d;
    if (slide(a, ux * this.def.speed * 1.6, uz * this.def.speed * 1.6, dt)) slide(a, -uz * this.def.speed, ux * this.def.speed, dt);
    a.facing = angleToDir(Math.atan2(a.vz, a.vx));
  }
}

export function turnToward(a: number, b: number, maxStep: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + Math.max(-maxStep, Math.min(maxStep, d));
}

export function angleToDir(ang: number): 'down' | 'up' | 'left' | 'right' {
  const x = Math.cos(ang), z = Math.sin(ang);
  if (Math.abs(x) > Math.abs(z)) return x < 0 ? 'left' : 'right';
  return z < 0 ? 'up' : 'down';
}
