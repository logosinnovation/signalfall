// Follower: the companion robot stays BESIDE the player (abreast, ~1.1 units to the side and a little back),
// keeps a sticky side so it doesn't cross in front, follows a breadcrumb trail around obstacles, and snaps
// next to the player with a puff if it is stuck for more than 1.5 s.

import type { Actor } from './actors';
import { facingVec } from './player';

export interface FollowOpts {
  /** Sideways distance (default 1.1). */
  side?: number;
  /** Distance behind the leader (default 0.35). */
  back?: number;
  /** Max speed multiplier relative to the leader's top speed (default 1.4). */
  catchUp?: number;
  /** Leader top speed (default 4.2). */
  leaderSpeed?: number;
}

export class FollowerController {
  side: 1 | -1 = 1;
  private trail: { x: number; z: number }[] = [];
  private stuckT = 0;
  private vx = 0;
  private vz = 0;
  private fwd = { x: 0, z: 1 };
  private opts: Required<FollowOpts>;
  /** Paused followers stand still (cutscenes can still walkTo them). */
  paused = false;

  constructor(readonly actor: Actor, readonly leader: Actor, opts: FollowOpts = {}) {
    this.opts = { side: 1.1, back: 0.35, catchUp: 1.4, leaderSpeed: 4.2, ...opts };
    actor.controlled = true;
  }

  /** Ideal slot beside the leader for a given side. */
  slot(side: number): { x: number; z: number } {
    const L = this.leader, f = this.fwd;
    // perpendicular: rotate forward 90° (side=+1 is the leader's right hand)
    const px = -f.z * side, pz = f.x * side;
    return { x: L.x + px * this.opts.side - f.x * this.opts.back, z: L.z + pz * this.opts.side - f.z * this.opts.back };
  }

  /** Put the follower in its slot immediately (scene start, after teleports). */
  snap(): void {
    this.updateForward();
    const a = this.actor;
    for (const s of [this.side, -this.side]) {
      const p = this.slot(s);
      if (!a.host.collision.blockedAt(p.x, p.z, a.radius, a.mode, a.body.ground)) {
        a.place(p.x, p.z);
        this.side = s as 1 | -1;
        this.trail = [];
        a.facing = this.leader.facing;
        return;
      }
    }
    a.place(this.leader.x, this.leader.z + 0.4);
    this.trail = [];
  }

  private updateForward(): void {
    const L = this.leader;
    const sp = Math.hypot(L.vx, L.vz);
    if (sp > 0.6) {
      this.fwd = { x: L.vx / sp, z: L.vz / sp };
    } else {
      const f = facingVec(L.facing);
      // ease toward the facing so idle turns don't swing the robot around instantly
      this.fwd = { x: this.fwd.x + (f.x - this.fwd.x) * 0.08, z: this.fwd.z + (f.z - this.fwd.z) * 0.08 };
      const l = Math.hypot(this.fwd.x, this.fwd.z) || 1;
      this.fwd.x /= l;
      this.fwd.z /= l;
    }
  }

  update(dt: number): void {
    const a = this.actor, L = this.leader;
    if (this.paused || a.walking) {
      if (!a.walking) a.vx = a.vz = 0;
      return;
    }
    this.updateForward();
    // breadcrumbs
    const last = this.trail[this.trail.length - 1];
    if (!last || Math.hypot(L.x - last.x, L.z - last.z) > 0.3) {
      this.trail.push({ x: L.x, z: L.z });
      if (this.trail.length > 80) this.trail.shift();
    }
    const col = a.host.collision;
    const free = (p: { x: number; z: number }) => !col.blockedAt(p.x, p.z, a.radius, a.mode, a.body.ground);
    let target = this.slot(this.side);
    if (!free(target)) {
      const other = this.slot(-this.side);
      if (free(other)) {
        this.side = -this.side as 1 | -1;
        target = other;
      } else {
        target = { x: L.x - this.fwd.x * 0.9, z: L.z - this.fwd.z * 0.9 };
        if (!free(target)) target = this.trail[Math.max(0, this.trail.length - 3)] ?? { x: L.x, z: L.z };
      }
    } else if (Math.hypot(L.vx, L.vz) < 0.3) {
      // when idle, prefer whichever slot is closer (prevents a long walk around the player)
      const other = this.slot(-this.side);
      if (free(other) && dist(a, other) + 0.6 < dist(a, target)) {
        this.side = -this.side as 1 | -1;
        target = other;
      }
    }
    // route around obstacles via the newest visible breadcrumb
    if (!col.clearLine(a.x, a.z, target.x, target.z, a.radius * 0.9, a.mode, a.body.ground)) {
      for (let i = this.trail.length - 1; i >= 0; i--) {
        const p = this.trail[i];
        if (col.clearLine(a.x, a.z, p.x, p.z, a.radius * 0.9, a.mode, a.body.ground)) {
          target = p;
          break;
        }
      }
    }
    const dx = target.x - a.x, dz = target.z - a.z;
    const d = Math.hypot(dx, dz);
    const max = this.opts.leaderSpeed * this.opts.catchUp * (d > 3 ? 1.3 : 1);
    let tvx = 0, tvz = 0;
    if (d > 0.08) {
      const sp = Math.min(max, d * 5);
      tvx = (dx / d) * sp;
      tvz = (dz / d) * sp;
    }
    const k = 1 - Math.exp(-dt * 12);
    this.vx += (tvx - this.vx) * k;
    this.vz += (tvz - this.vz) * k;
    const ox = a.x, oz = a.z;
    if (Math.abs(this.vx) + Math.abs(this.vz) > 1e-4) a.move(this.vx * dt, this.vz * dt);
    a.vx = (a.x - ox) / dt;
    a.vz = (a.z - oz) / dt;
    const moving = Math.hypot(a.vx, a.vz) > 0.4;
    if (moving) a.facing = dirTo4(a.vx, a.vz, a.facing);
    else if (d < 0.3) a.face(L.facing);
    // stuck -> snap with a puff
    const far = Math.hypot(L.x - a.x, L.z - a.z) > 2.6;
    const progress = Math.hypot(a.x - ox, a.z - oz);
    if (far && progress < max * dt * 0.25) this.stuckT += dt;
    else this.stuckT = Math.max(0, this.stuckT - dt * 2);
    if (this.stuckT > 1.5) {
      this.stuckT = 0;
      a.host.particles.burst('puff', a.x, a.y + 0.2, a.z, 10, { radius: 0.3 });
      this.snap();
      a.host.particles.burst('sparkles', a.x, a.y + 0.4, a.z, 10, { radius: 0.3 });
    }
  }
}

function dist(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function dirTo4(dx: number, dz: number, cur: 'down' | 'up' | 'left' | 'right'): 'down' | 'up' | 'left' | 'right' {
  const ax = Math.abs(dx), az = Math.abs(dz);
  const horiz = cur === 'left' || cur === 'right';
  const useH = horiz ? ax * 1.15 >= az : ax > az * 1.15;
  if (useH) return dx < 0 ? 'left' : 'right';
  return dz < 0 ? 'up' : 'down';
}
