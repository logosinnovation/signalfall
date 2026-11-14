// Ally AI: the companion robots (yours and Juno's) fight per role, and Juno follows you, keeps her distance and
// shoots. Robots fall back to standby at 0 integrity (follow only, abilities offline).
//   Engineer robot: weak wrench swings up close; patches the other robot when it is hurt.
//   Scout robot:    darts in, hits, flies back.
//   Scientist bot:  stun pulses around itself.
//   Military mech:  shoulder-cannon shells with splash.

import type { SfxId } from '../../contracts/audio';
import type { Role } from '../../contracts/state';
import type { Actor, RNG, WorldScene } from '../../engine';
import type { Enemy } from './enemies';
import type { Fx } from './fx';
import { dist, newNav, slide, steer, type Nav } from './steer';
import type { ShotOpts } from './types';

export interface AllyCtx {
  readonly scene: WorldScene;
  readonly fx: Fx;
  readonly rng: RNG;
  nearestEnemy(x: number, z: number, r: number): Enemy | null;
  enemiesIn(x: number, z: number, r: number): Enemy[];
  hitEnemy(e: Enemy, dmg: number, from: { x: number; z: number }, kb?: number): void;
  allyShot(o: ShotOpts): void;
  sfx(id: SfxId, opts?: { volume?: number; pitch?: number }): void;
}

/** Sideways distance at which two upright sprites stop overlapping on screen (sprite widths, 16 px per unit). */
export function clearSide(a: Actor, b: Actor): number {
  const w = (x: Actor): number => (x.sheet?.frameW ?? 16) / 16;
  return (w(a) + w(b)) * 0.5 * 0.85 + 0.1;
}

/**
 * Slot beside a leader, on `side` (+1 right of its facing, -1 left), a little behind. With `who` (the follower) the
 * side distance widens to clear both sprites (big robots such as the Military Bastion), and while the leader walks
 * north (away from the camera) "behind" would be toward the camera, in front of the leader on screen: the slot then
 * moves abreast and never south of the leader, so the follower can't occlude them.
 */
export function slotBeside(leader: Actor, side: number, sideDist: number, back: number, who?: Actor): { x: number; z: number } {
  const sp = Math.hypot(leader.vx, leader.vz);
  let fx: number, fz: number;
  if (sp > 0.5) {
    fx = leader.vx / sp;
    fz = leader.vz / sp;
  } else {
    const f = leader.facing;
    fx = f === 'left' ? -1 : f === 'right' ? 1 : 0;
    fz = f === 'up' ? -1 : f === 'down' ? 1 : 0;
  }
  const north = Math.max(0, -fz);
  const lateral = who ? Math.max(sideDist, clearSide(leader, who)) : sideDist;
  const b = back * (1 - north);
  let x = leader.x - fz * side * lateral - fx * b;
  let z = leader.z + fx * side * lateral - fz * b;
  if (north > 0.5) z = Math.min(z, leader.z - 0.1);
  // lead the slot by the leader's motion: followers chase it with a speed-proportional lag (about 0.8-1 unit at a
  // walk), so without a lead they settle trailing behind, which walking north means in front of the leader on screen
  if (who && sp > 0.5) {
    const k = Math.min(1.1, sp * 0.24) / sp;
    x += leader.vx * k;
    z += leader.vz * k;
  }
  return { x, z };
}

/** Teleport an ally that fell far behind next to its slot (with a puff), when the slot is free. */
function snapNear(a: Actor, s: { x: number; z: number }): boolean {
  if (a.host.collision.blockedAt(s.x, s.z, a.radius, a.mode, a.body.ground)) return false;
  a.host.particles.burst('puff', a.x, a.y + 0.2, a.z, 8, { radius: 0.3 });
  a.place(s.x, s.z);
  a.host.particles.burst('sparkles', a.x, a.y + 0.4, a.z, 8, { radius: 0.3 });
  return true;
}

export class RobotBrain {
  readonly nav: Nav = newNav();
  private atkT = 0;
  private repairT = 4;
  private phase: 'near' | 'dart' | 'back' = 'near';
  private phaseT = 0;
  private dartTarget: Enemy | null = null;
  private orbit = 0;
  /** Integrity for robots not stored in GameState (the partner's). */
  localIntegrity = 100;
  localMax = 100;
  wasStandby = false;
  /** Seconds to keep the 'ability' pose before handing the animation back. */
  poseT = 0;

  constructor(
    readonly actor: Actor,
    readonly role: Role,
    public leader: Actor,
    readonly side: number,
    /** Read/write integrity (main robot: GameState). */
    readonly integrity: { get(): number; set(v: number): void; max(): number },
  ) {}

  get standby(): boolean {
    return this.integrity.get() <= 0;
  }

  /** Called when the robot is driven by this brain (fight, or always for the partner's robot). */
  update(ctx: AllyCtx, dt: number, mode: 'fight' | 'follow' | 'passive', other: RobotBrain | null): void {
    const a = this.actor;
    this.atkT -= dt;
    this.repairT -= dt;
    this.phaseT -= dt;
    if (this.poseT > 0) {
      this.poseT -= dt;
      if (this.poseT <= 0) a.play(null);
    }
    if (a.walking || a.data.gateBusy) return; // a cutscene walkTo or a gate sequence owns the robot
    const sb = this.standby;
    if (sb !== this.wasStandby) {
      this.wasStandby = sb;
      if (sb) {
        a.play('standby');
        ctx.sfx('robot_powerdown', { volume: 0.6 });
        ctx.scene.particles.burst('smoke', a.x, a.y + 0.4, a.z, 8, { radius: 0.3 });
      } else a.play(null);
    }
    if (mode === 'passive') return;
    if (mode === 'follow' || sb) {
      this.follow(dt, 1.15);
      return;
    }
    const target = ctx.nearestEnemy(this.leader.x, this.leader.z, 8.5);
    // the Engineer patches the other robot first
    if (this.role === 'engineer' && other && this.repairT <= 0 && other.integrity.get() < other.integrity.max() * 0.7 && !other.actor.removed) {
      if (steer(a, this.nav, other.actor.x, other.actor.z, 4.5, dt, 1.0)) {
        other.integrity.set(Math.min(other.integrity.max(), other.integrity.get() + 15));
        ctx.fx.beam(a.x, a.y + 0.5, a.z, other.actor.x, other.actor.y + 0.5, other.actor.z, '#ffb85c', 0.5, 0.06);
        ctx.scene.particles.burst('sparks', other.actor.x, other.actor.y + 0.5, other.actor.z, 10, { radius: 0.25 });
        ctx.fx.float(other.actor.x, other.actor.y + 1.2, other.actor.z, '+15', '#ffb85c');
        ctx.sfx('build', { volume: 0.5, pitch: 1.3 });
        this.pose();
        this.repairT = 9;
      }
      return;
    }
    if (!target) {
      this.follow(dt, 1.15);
      return;
    }
    switch (this.role) {
      case 'engineer': return this.engineer(ctx, dt, target);
      case 'scout': return this.scout(ctx, dt, target);
      case 'scientist': return this.scientist(ctx, dt, target);
      case 'military': return this.military(ctx, dt, target);
    }
  }

  follow(dt: number, sideDist: number): void {
    const s = slotBeside(this.leader, this.side, sideDist, 0.35, this.actor);
    const d = dist(this.actor, s);
    if (d > 10 && snapNear(this.actor, s)) return;
    const sp = d > 3 ? 7 : d > 1 ? 5.2 : 3.5;
    steer(this.actor, this.nav, s.x, s.z, sp, dt, 0.25);
    if (d < 0.3) this.actor.face(this.leader.facing);
  }

  private pose(sec = 0.5): void {
    this.actor.play('ability', { restart: true, then: 'auto' });
    this.poseT = sec;
  }

  private engineer(ctx: AllyCtx, dt: number, t: Enemy): void {
    const a = this.actor;
    if (steer(a, this.nav, t.actor.x, t.actor.z, 3.6, dt, a.radius + t.def.radius + 0.35)) {
      a.face(t.actor);
      if (this.atkT <= 0) {
        this.atkT = 0.95;
        ctx.hitEnemy(t, 4, a, 1.2);
        ctx.scene.particles.burst('sparks', t.actor.x, t.actor.y + 0.4, t.actor.z, 5, { radius: 0.15 });
        ctx.sfx('hit_enemy', { volume: 0.5, pitch: 0.7 });
        this.pose(0.3);
      }
    }
  }

  private scout(ctx: AllyCtx, dt: number, t: Enemy): void {
    const a = this.actor;
    if (this.phase === 'dart') {
      const tt = this.dartTarget;
      if (!tt || !tt.alive || this.phaseT <= 0) {
        this.phase = 'back';
        this.phaseT = 0.8;
        return;
      }
      const d = dist(a, tt.actor);
      const ux = (tt.actor.x - a.x) / (d || 1), uz = (tt.actor.z - a.z) / (d || 1);
      slide(a, ux * 12, uz * 12, dt);
      a.face(tt.actor);
      if (d < a.radius + tt.def.radius + 0.25) {
        ctx.hitEnemy(tt, 6, a, 2.2);
        ctx.scene.particles.burst('sparks', tt.actor.x, tt.actor.y + 0.5, tt.actor.z, 8, { radius: 0.2, color: '#d2b8ff' });
        ctx.sfx('dash', { volume: 0.5, pitch: 1.6 });
        this.phase = 'back';
        this.phaseT = 0.8;
      }
      return;
    }
    if (this.phase === 'back') {
      this.follow(dt, 1.6);
      if (this.phaseT <= 0) this.phase = 'near';
      return;
    }
    // orbit the leader, then dart
    this.orbit += dt * 2.2;
    const L = this.leader;
    steer(a, this.nav, L.x + Math.cos(this.orbit) * 1.6, L.z + Math.sin(this.orbit) * 1.6, 6, dt, 0.2);
    if (this.atkT <= 0 && dist(a, t.actor) < 7.5) {
      this.atkT = 1.8;
      this.phase = 'dart';
      this.phaseT = 1.2;
      this.dartTarget = t;
      ctx.scene.particles.burst('sparkles', a.x, a.y + a.hover + 0.3, a.z, 6, { radius: 0.2, color: '#9c6bff' });
    }
  }

  private scientist(ctx: AllyCtx, dt: number, t: Enemy): void {
    const a = this.actor;
    // hover between the leader and the fight, never closer than 1.6 to the target
    const L = this.leader;
    const mx = (L.x * 2 + t.actor.x) / 3, mz = (L.z * 2 + t.actor.z) / 3;
    steer(a, this.nav, mx, mz, 4, dt, 0.4);
    a.face(t.actor);
    if (this.atkT <= 0) {
      const near = ctx.enemiesIn(a.x, a.z, 2.6);
      if (near.length || dist(a, t.actor) < 3.2) {
        this.atkT = 3.2;
        ctx.fx.ring(a.x, a.y + 0.05, a.z, 0.3, 2.6, 0.45, '#6fe6ff', 0.9);
        ctx.scene.particles.burst('sparkles', a.x, a.y + 0.5, a.z, 12, { radius: 0.6 });
        ctx.sfx('stasis', { volume: 0.5, pitch: 1.4 });
        for (const e of near) {
          e.stunT = Math.max(e.stunT, 0.9);
          ctx.hitEnemy(e, 2, a, 0.8);
        }
        this.pose(0.4);
      }
    }
  }

  private military(ctx: AllyCtx, dt: number, t: Enemy): void {
    const a = this.actor;
    this.follow(dt, 1.3);
    a.face(t.actor);
    if (this.atkT <= 0 && dist(a, t.actor) < 9 && ctx.scene.collision.los(a.x, a.z, t.actor.x, t.actor.z)) {
      this.atkT = 2.6;
      ctx.allyShot({
        x: a.x, z: a.z, y: a.y + 1.2, angle: Math.atan2(t.actor.z - a.z, t.actor.x - a.x), speed: 11, damage: 10,
        color: '#ffb85c', look: 'orb', size: 0.42, splash: 1.0, knockback: 3, range: 10,
      });
      ctx.sfx('cannon', { volume: 0.6 });
      ctx.scene.particles.burst('smoke', a.x + 0.2, a.y + 1.2, a.z, 5, { radius: 0.15 });
      this.pose(0.45);
    }
  }
}

/** Juno: follows on your other side, fights at range and keeps her distance. Gets knocked out, never dies. */
export class PartnerBrain {
  readonly nav: Nav = newNav();
  hp = 100;
  readonly maxHp = 100;
  koT = 0;
  private fireT = 0.5;
  private strafe = 1;
  private strafeT = 0;
  hurtCd = 0;

  constructor(readonly actor: Actor, public leader: Actor) {}

  get ko(): boolean {
    return this.koT > 0;
  }

  update(ctx: AllyCtx, dt: number, fight: boolean): void {
    const a = this.actor;
    if (a.walking || a.data.gateBusy) return; // a cutscene walkTo or a gate sequence owns her
    this.hurtCd = Math.max(0, this.hurtCd - dt);
    if (this.koT > 0) {
      this.koT -= dt;
      a.vx = a.vz = 0;
      if (this.koT <= 0) {
        this.hp = Math.round(this.maxHp * 0.5);
        a.play(null);
        ctx.scene.particles.burst('sparkles', a.x, a.y + 0.6, a.z, 14, { radius: 0.4 });
        ctx.sfx('heal', { volume: 0.5 });
        ctx.fx.float(a.x, a.y + 1.6, a.z, 'Back up!', '#a6e07a');
      }
      return;
    }
    this.fireT -= dt;
    const L = this.leader;
    const target = fight ? ctx.nearestEnemy(L.x, L.z, 9) : null;
    if (!target) {
      const s = slotBeside(L, -1, 1.5, 1.1, a);
      const d = dist(a, s);
      if (d > 10 && snapNear(a, s)) return;
      steer(a, this.nav, s.x, s.z, d > 3 ? 6.5 : d > 1 ? 4.6 : 3, dt, 0.35);
      if (d < 0.4) a.face(L.facing);
      return;
    }
    const d = dist(a, target.actor);
    const leash = dist(a, L);
    if (leash > 6) steer(a, this.nav, L.x, L.z, 5.5, dt, 2);
    else if (d < 3.2) {
      const ux = (a.x - target.actor.x) / (d || 1), uz = (a.z - target.actor.z) / (d || 1);
      slide(a, ux * 3.6, uz * 3.6, dt);
    } else if (d > 6.5) steer(a, this.nav, target.actor.x, target.actor.z, 4, dt, 5.5);
    else {
      this.strafeT -= dt;
      if (this.strafeT <= 0) {
        this.strafeT = ctx.rng.range(1, 2.2);
        this.strafe = ctx.rng.chance(0.5) ? 1 : -1;
      }
      const ux = (target.actor.x - a.x) / (d || 1), uz = (target.actor.z - a.z) / (d || 1);
      if (slide(a, -uz * this.strafe * 1.6, ux * this.strafe * 1.6, dt)) this.strafe = -this.strafe;
    }
    a.face(target.actor);
    if (this.fireT <= 0 && ctx.scene.collision.los(a.x, a.z, target.actor.x, target.actor.z)) {
      this.fireT = 0.62;
      ctx.allyShot({ x: a.x, z: a.z, y: a.y + 0.75, angle: Math.atan2(target.actor.z - a.z, target.actor.x - a.x), speed: 14, damage: 4, color: '#ffb85c', size: 0.26, knockback: 1.2 });
      ctx.sfx('tool_fire', { volume: 0.3, pitch: 1.15 });
    }
  }

  hurt(ctx: AllyCtx, dmg: number): void {
    if (this.koT > 0 || this.hurtCd > 0) return;
    this.hp -= dmg;
    this.hurtCd = 0.4;
    this.actor.flash('#ff5a5f', 0.15);
    if (this.hp <= 0) {
      this.hp = 0;
      this.koT = 6;
      const anims = this.actor.sheet.anims;
      if (anims.ko) this.actor.play('ko', { then: 'hold' });
      else if (anims.hurt) this.actor.play('hurt', { then: 'hold' });
      ctx.fx.float(this.actor.x, this.actor.y + 1.6, this.actor.z, 'Juno down!', '#ff5a5f', true);
      ctx.sfx('hit_player', { volume: 0.6, pitch: 0.8 });
    }
  }
}
