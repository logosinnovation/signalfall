// Camera rig: perspective ~32° FOV pitched ~50° down; smooth follow with velocity lead; clamp to map bounds;
// scripted pans and zoom; screen shake (scaled by the shake setting).

import * as THREE from 'three';
import { fxRandom } from '../core/rng';
import type { CameraDef } from '../render/env';

export interface CamTarget {
  x: number;
  z: number;
  vx?: number;
  vz?: number;
  y?: number;
}

export class CameraRig {
  /** Current look-at point on the ground. */
  x = 0;
  z = 0;
  private px = 0;
  private pz = 0;
  distance = 16;
  pitch = 50;
  fov = 32;
  lead = 0.25;
  /** Multiplies distance (1 = default framing, <1 closer). */
  zoom = 1;
  private zoomTarget = 1;
  private zoomRate = 0;
  private _follow: CamTarget | null = null;
  private _detached = false;
  /** What the camera follows (null = stays put). Setting null (or lookAt) detaches it on purpose: WorldScene will
   *  not re-attach it to the player on enter. */
  get follow(): CamTarget | null {
    return this._follow;
  }
  set follow(t: CamTarget | null) {
    this._follow = t;
    this._detached = t === null;
  }
  /** True when follow was explicitly set to null / lookAt was called (not just "never set"). */
  get detached(): boolean {
    return this._detached;
  }
  /**
   * Fixed camera: WorldScene never attaches it to the player (spawnPlayer / enter), and bounds clamping is skipped,
   * so a camera placed in setup with lookAt(x, z, true) stays exactly there. Explicit follow / camFollow still work.
   */
  fixed = false;
  /** Follow smoothing rate (higher = tighter). */
  stiffness = 6;
  bounds: { minX: number; minZ: number; maxX: number; maxZ: number } | null = null;
  /** How far past the bounds the view may show (diorama edges). */
  margin = 1.5;
  clamp = true;
  private shakeAmt = 0;
  private shakeT = 0;
  private shakeDur = 0;
  private offX = 0;
  private offY = 0;
  private aspect = 16 / 9;
  /** Optional vertical look offset (units) for framing taller scenes. */
  lookY = 0.6;

  configure(c: Required<CameraDef>): void {
    this.distance = c.distance;
    this.pitch = c.pitch;
    this.fov = c.fov;
    this.lead = c.lead;
  }

  setAspect(a: number): void {
    this.aspect = a;
  }

  /** Jump straight to the follow target (no smoothing). */
  snap(): void {
    if (this.follow) {
      this.x = this.follow.x;
      this.z = this.follow.z;
    }
    this.applyClamp();
    this.px = this.x;
    this.pz = this.z;
  }

  lookAt(x: number, z: number, snap = false): void {
    this.follow = null;
    this.x = x;
    this.z = z;
    if (snap) {
      this.applyClamp();
      this.px = this.x;
      this.pz = this.z;
    }
  }

  shake(amount: number, sec: number): void {
    if (amount >= this.shakeAmt * (this.shakeT / Math.max(1e-3, this.shakeDur))) {
      this.shakeAmt = amount;
      this.shakeT = this.shakeDur = Math.max(0.01, sec);
    }
  }

  zoomTo(z: number, sec = 0.6): void {
    this.zoomTarget = z;
    this.zoomRate = sec <= 0 ? Infinity : Math.abs(z - this.zoom) / sec;
    if (sec <= 0) this.zoom = z;
  }

  /** One fixed tick. */
  update(dt: number): void {
    this.px = this.x;
    this.pz = this.z;
    if (this.zoom !== this.zoomTarget) {
      const d = this.zoomTarget - this.zoom;
      const s = this.zoomRate * dt;
      this.zoom = Math.abs(d) <= s ? this.zoomTarget : this.zoom + Math.sign(d) * s;
    }
    if (this.follow) {
      const f = this.follow;
      const tx = f.x + (f.vx ?? 0) * this.lead;
      const tz = f.z + (f.vz ?? 0) * this.lead;
      const k = 1 - Math.exp(-dt * this.stiffness);
      this.x += (tx - this.x) * k;
      this.z += (tz - this.z) * k;
    }
    this.applyClamp();
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeAmt * Math.max(0, this.shakeT / this.shakeDur);
      this.offX = (fxRandom() * 2 - 1) * a;
      this.offY = (fxRandom() * 2 - 1) * a;
    } else this.offX = this.offY = 0;
  }

  /** Visible ground extents around the target: [halfWidth, nearOffset(+z), farOffset(-z)]. */
  extents(): { hw: number; near: number; far: number } {
    const D = this.distance * this.zoom;
    const p = (this.pitch * Math.PI) / 180;
    const v = ((this.fov * Math.PI) / 180) / 2;
    const camH = D * Math.sin(p);
    const back = D * Math.cos(p);
    const hfov = Math.atan(Math.tan(v) * this.aspect);
    const near = back - camH / Math.tan(Math.min(1.5, p + v));
    const farAng = p - v;
    const far = farAng > 0.05 ? back - camH / Math.tan(farAng) : -60;
    const hw = D * Math.tan(hfov);
    return { hw, near, far };
  }

  private applyClamp(): void {
    if (!this.clamp || !this.bounds || this.fixed) return;
    const b = this.bounds;
    const { hw, near, far } = this.extents();
    const m = this.margin;
    const minX = b.minX - m + hw, maxX = b.maxX + m - hw;
    this.x = minX > maxX ? (b.minX + b.maxX) / 2 : Math.max(minX, Math.min(maxX, this.x));
    const minZ = b.minZ - m - far, maxZ = b.maxZ + m - near;
    this.z = minZ > maxZ ? (b.minZ + b.maxZ) / 2 - (far + near) / 2 : Math.max(minZ, Math.min(maxZ, this.z));
  }

  /** Position the THREE camera (alpha interpolates between ticks). shakeScale = settings.shake. */
  apply(cam: THREE.PerspectiveCamera, alpha: number, shakeScale: number): void {
    const x = this.px + (this.x - this.px) * alpha;
    const z = this.pz + (this.z - this.pz) * alpha;
    const D = this.distance * this.zoom;
    const p = (this.pitch * Math.PI) / 180;
    const sx = this.offX * shakeScale, sy = this.offY * shakeScale;
    cam.position.set(x + sx, this.lookY + D * Math.sin(p) + sy, z + D * Math.cos(p));
    cam.lookAt(x + sx, this.lookY + sy, z);
    if (cam.fov !== this.fov) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
  }

  /** Interpolated target for the renderer's shadow focus. */
  renderTarget(alpha: number): { x: number; z: number } {
    return { x: this.px + (this.x - this.px) * alpha, z: this.pz + (this.z - this.pz) * alpha };
  }
}
