// Player controller: acceleration-based 8-way movement, dash with i-frames, footsteps by tile material.

import type { AudioAPI, SfxId } from '../../contracts/audio';
import type { Input } from '../core/input';
import { fxRandom } from '../core/rng';
import type { Particles } from '../render/particles';
import { dirTo, type Actor } from './actors';
import type { WorldMap } from './map';

export interface PlayerTuning {
  /** Top speed, units/s. */
  speed: number;
  accel: number;
  decel: number;
  dashSpeed: number;
  dashTime: number;
  dashCooldown: number;
  /** Invulnerability after a dash starts. */
  iframes: number;
  /** Seconds between footsteps at top speed. */
  stepInterval: number;
}

export const DEFAULT_TUNING: PlayerTuning = {
  speed: 4.2,
  accel: 42,
  decel: 36,
  dashSpeed: 11.5,
  dashTime: 0.16,
  dashCooldown: 0.55,
  iframes: 0.3,
  stepInterval: 0.3,
};

const SOFT = new Set(['soft', 'sand', 'snow']);

export class PlayerController {
  tuning: PlayerTuning;
  /** Multiplies top speed (Scout +15%, slow zones...). */
  speedMul = 1;
  /** Allow dashing (default true). */
  canDash = true;
  vx = 0;
  vz = 0;
  private dashT = 0;
  private dashCd = 0;
  private iframeT = 0;
  private dashDx = 0;
  private dashDz = 0;
  private stepT = 0;

  constructor(readonly actor: Actor, tuning: Partial<PlayerTuning> = {}) {
    this.tuning = { ...DEFAULT_TUNING, ...tuning };
    actor.controlled = true;
  }

  get invulnerable(): boolean {
    return this.iframeT > 0;
  }
  get dashing(): boolean {
    return this.dashT > 0;
  }

  /** Grant invulnerability for `sec` (hit recovery). */
  setInvulnerable(sec: number): void {
    this.iframeT = Math.max(this.iframeT, sec);
  }

  stop(): void {
    this.vx = this.vz = 0;
    this.dashT = 0;
    this.actor.vx = this.actor.vz = 0;
  }

  /** One fixed tick. `active` false = no input (cutscene/modal); the actor decelerates to a stop. */
  update(dt: number, input: Input, active: boolean, map: WorldMap, audio: AudioAPI, particles: Particles): void {
    const t = this.tuning;
    const a = this.actor;
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.iframeT = Math.max(0, this.iframeT - dt);
    let ix = 0, iz = 0;
    if (active) {
      const ax = input.axis();
      ix = ax.x;
      iz = ax.y;
      if (this.canDash && this.dashCd <= 0 && input.pressed('dash')) {
        let dx = ix, dz = iz;
        if (Math.hypot(dx, dz) < 0.2) {
          const f = facingVec(a.facing);
          dx = f.x;
          dz = f.z;
        }
        const l = Math.hypot(dx, dz) || 1;
        this.dashDx = dx / l;
        this.dashDz = dz / l;
        this.dashT = t.dashTime;
        this.dashCd = t.dashCooldown;
        this.iframeT = Math.max(this.iframeT, t.iframes);
        safeSfx(audio, 'dash');
        particles.burst('puff', a.x, a.y + 0.05, a.z, 6, { radius: 0.2 });
      }
    }
    if (this.dashT > 0) {
      this.dashT -= dt;
      this.vx = this.dashDx * t.dashSpeed;
      this.vz = this.dashDz * t.dashSpeed;
      if (this.dashT <= 0) {
        this.vx *= t.speed / t.dashSpeed;
        this.vz *= t.speed / t.dashSpeed;
      }
    } else {
      const max = t.speed * this.speedMul;
      const tx = ix * max, tz = iz * max;
      const has = Math.hypot(ix, iz) > 0.05;
      const rate = (has ? t.accel : t.decel) * dt;
      this.vx = approach(this.vx, tx, rate);
      this.vz = approach(this.vz, tz, rate);
      if (has) a.facing = dirTo(ix, iz, a.facing);
    }
    if (this.vx !== 0 || this.vz !== 0) {
      const ox = a.x, oz = a.z;
      a.move(this.vx * dt, this.vz * dt);
      // kill velocity into walls so we don't keep pushing
      const rx = (a.x - ox) / dt, rz = (a.z - oz) / dt;
      if (Math.abs(rx) < Math.abs(this.vx) * 0.5) this.vx = rx;
      if (Math.abs(rz) < Math.abs(this.vz) * 0.5) this.vz = rz;
    }
    a.vx = this.vx;
    a.vz = this.vz;
    // footsteps
    const sp = Math.hypot(this.vx, this.vz);
    if (sp > 1 && this.dashT <= 0) {
      this.stepT -= dt * (sp / t.speed);
      if (this.stepT <= 0) {
        this.stepT = t.stepInterval;
        const tile = map.tileAt(a.x, a.z);
        const mat = tile?.mat ?? 'hard';
        safeSfx(audio, `step_${mat}` as SfxId, { volume: 0.45, pitch: 0.94 + fxRandom() * 0.12 });
        if (SOFT.has(mat)) particles.burst('puff', a.x, a.y + 0.03, a.z + 0.05, 3, { radius: 0.12, speed: 0.6 });
      }
    } else this.stepT = Math.min(this.stepT, 0.08);
  }
}

export function facingVec(f: string): { x: number; z: number } {
  switch (f) {
    case 'up': return { x: 0, z: -1 };
    case 'left': return { x: -1, z: 0 };
    case 'right': return { x: 1, z: 0 };
    default: return { x: 0, z: 1 };
  }
}

function approach(v: number, target: number, rate: number): number {
  if (v < target) return Math.min(target, v + rate);
  if (v > target) return Math.max(target, v - rate);
  return v;
}

function safeSfx(audio: AudioAPI, id: SfxId, opts?: { volume?: number; pitch?: number }): void {
  try {
    audio.sfx(id, opts);
  } catch (e) {
    console.warn('[player] audio.sfx failed', e);
  }
}
