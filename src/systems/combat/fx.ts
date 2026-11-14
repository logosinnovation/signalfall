// Combat visual effects built from small three.js meshes owned by the controller: glowing pixel bolts, ground
// telegraph rings, beams, shield domes and floating damage numbers. Everything here is cosmetic (fxRandom only)
// and is freed in dispose().

import * as THREE from 'three';
import { fxRandom } from '../../engine';

export interface FloatText {
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  t: number;
  dur: number;
  big: boolean;
  vx: number;
}

interface Timed {
  obj: THREE.Object3D;
  t: number;
  dur: number;
  update?: (k: number, dt: number) => void;
  /** Kill early. */
  dead?: boolean;
}

function pixelTex(rows: string[], palette: Record<string, [number, number, number]>): THREE.DataTexture {
  const h = rows.length, w = rows[0].length;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = rows[h - 1 - y][x];
      const p = palette[c];
      const i = (y * w + x) * 4;
      if (!p) continue;
      data[i] = p[0];
      data[i + 1] = p[1];
      data[i + 2] = p[2];
      data[i + 3] = 255;
    }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

const BOLT_ROWS = ['..o..', '.oxo.', 'oxwxo', '.oxo.', '..o..'];
const ORB_ROWS = ['.ooo.', 'oxxxo', 'oxwxo', 'oxxxo', '.ooo.'];
const PAL: Record<string, [number, number, number]> = { o: [120, 120, 120], x: [200, 200, 200], w: [255, 255, 255] };

export type BoltLook = 'bolt' | 'orb';

/** Brightness multiplier so emissive bolts cross the bloom threshold. */
const GLOW = 2.4;

export class Fx {
  readonly group = new THREE.Group();
  readonly floats: FloatText[] = [];
  private timed: Timed[] = [];
  private tex: Record<BoltLook, THREE.DataTexture>;
  private ringGeo = new THREE.RingGeometry(0.86, 1, 40, 1);
  private discGeo = new THREE.CircleGeometry(1, 40);
  private boxGeo = new THREE.BoxGeometry(1, 1, 1);
  private domeGeo = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  private mats = new Set<THREE.Material>();

  constructor(parent: THREE.Object3D) {
    this.group.name = 'combat-fx';
    parent.add(this.group);
    this.tex = { bolt: pixelTex(BOLT_ROWS, PAL), orb: pixelTex(ORB_ROWS, PAL) };
  }

  private basic(color: string, opacity: number, additive = true, side: THREE.Side = THREE.FrontSide): THREE.MeshBasicMaterial {
    const m = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(additive ? GLOW * 0.6 : 1),
      transparent: true,
      opacity,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      side,
      toneMapped: false,
    });
    this.mats.add(m);
    return m;
  }

  /** A glowing pixel bolt sprite (the caller moves it). */
  bolt(color: string, size = 0.32, look: BoltLook = 'bolt'): THREE.Sprite {
    const m = new THREE.SpriteMaterial({
      map: this.tex[look],
      color: new THREE.Color(color).multiplyScalar(GLOW),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.mats.add(m);
    const s = new THREE.Sprite(m);
    s.scale.set(size, size, 1);
    s.renderOrder = 6;
    this.group.add(s);
    return s;
  }

  /** Remove an object created by this Fx (bolts, persistent meshes). */
  kill(obj: THREE.Object3D): void {
    obj.removeFromParent();
    obj.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!m) return;
      for (const mm of Array.isArray(m) ? m : [m]) {
        if (this.mats.delete(mm)) mm.dispose();
      }
    });
  }

  /** Flat ring on the ground that scales from r0 to r1 over dur (telegraphs, shockwaves, pulses). */
  ring(x: number, y: number, z: number, r0: number, r1: number, dur: number, color: string, opacity = 0.9, fill = false): THREE.Mesh {
    const m = new THREE.Mesh(fill ? this.discGeo : this.ringGeo, this.basic(color, opacity));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y + 0.04, z);
    m.scale.setScalar(Math.max(0.01, r0));
    m.renderOrder = 4;
    this.group.add(m);
    this.timed.push({
      obj: m, t: 0, dur,
      update: (k) => {
        m.scale.setScalar(Math.max(0.01, r0 + (r1 - r0) * k));
        (m.material as THREE.MeshBasicMaterial).opacity = opacity * (1 - k * k);
      },
    });
    return m;
  }

  /** A telegraph disc that fills while the attack winds up (kept until dur, then fades fast). */
  telegraph(x: number, y: number, z: number, r: number, dur: number, color = '#ff5a5f'): void {
    const edge = new THREE.Mesh(this.ringGeo, this.basic(color, 0.75));
    edge.rotation.x = -Math.PI / 2;
    edge.position.set(x, y + 0.035, z);
    edge.scale.setScalar(r);
    const fill = new THREE.Mesh(this.discGeo, this.basic(color, 0.22));
    fill.rotation.x = -Math.PI / 2;
    fill.position.set(x, y + 0.03, z);
    fill.scale.setScalar(0.01);
    const g = new THREE.Group();
    g.add(edge, fill);
    this.group.add(g);
    this.timed.push({
      obj: g, t: 0, dur,
      update: (k) => {
        fill.scale.setScalar(Math.max(0.01, r * k));
        (edge.material as THREE.MeshBasicMaterial).opacity = 0.45 + 0.4 * Math.abs(Math.sin(k * 14));
      },
    });
  }

  /** A straight glowing beam between two points for dur seconds (tether lines, sweeps, zaps). */
  beam(ax: number, ay: number, az: number, bx: number, by: number, bz: number, color: string, dur: number, width = 0.05): THREE.Mesh {
    const m = new THREE.Mesh(this.boxGeo, this.basic(color, 0.9));
    placeBeam(m, ax, ay, az, bx, by, bz, width);
    m.renderOrder = 5;
    this.group.add(m);
    this.timed.push({ obj: m, t: 0, dur, update: (k) => ((m.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k * k)) });
    return m;
  }

  /** A persistent beam the caller re-aims with placeBeam and removes with kill(). */
  line(color: string, opacity = 0.7): THREE.Mesh {
    const m = new THREE.Mesh(this.boxGeo, this.basic(color, opacity));
    m.renderOrder = 5;
    this.group.add(m);
    return m;
  }

  /** Translucent dome (shield bubble, stasis field). Persistent: remove with kill(). */
  dome(x: number, y: number, z: number, r: number, color: string, opacity = 0.22): THREE.Mesh {
    const m = new THREE.Mesh(this.domeGeo, this.basic(color, opacity, true, THREE.DoubleSide));
    m.position.set(x, y, z);
    m.scale.set(r, r * 0.8, r);
    m.renderOrder = 3;
    this.group.add(m);
    return m;
  }

  /** Persistent flat disc on the ground (fields). Remove with kill(). */
  disc(x: number, y: number, z: number, r: number, color: string, opacity = 0.18): THREE.Mesh {
    const m = new THREE.Mesh(this.discGeo, this.basic(color, opacity));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y + 0.03, z);
    m.scale.setScalar(r);
    m.renderOrder = 3;
    this.group.add(m);
    return m;
  }

  /** Solid box (barricades, turrets, walls). Remove with kill(). */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, emissive = 0): THREE.Mesh {
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.1, emissive: new THREE.Color(color), emissiveIntensity: emissive });
    this.mats.add(mat);
    const m = new THREE.Mesh(this.boxGeo, mat);
    m.position.set(x, y + h / 2, z);
    m.scale.set(w, h, d);
    m.castShadow = true;
    m.receiveShadow = true;
    this.group.add(m);
    return m;
  }

  /** Track an object for dur seconds with a custom update (k = 0..1); removed afterwards. */
  animate(obj: THREE.Object3D, dur: number, update: (k: number, dt: number) => void): void {
    if (!obj.parent) this.group.add(obj);
    this.timed.push({ obj, t: 0, dur, update });
  }

  /** Floating text (damage numbers, "+XP", "BLOCKED"). */
  float(x: number, y: number, z: number, text: string, color: string, big = false): void {
    this.floats.push({ x, y, z, text, color, t: 0, dur: big ? 1.0 : 0.75, big, vx: (fxRandom() - 0.5) * 0.6 });
    if (this.floats.length > 40) this.floats.shift();
  }

  update(dt: number): void {
    for (const f of this.timed) {
      f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      f.update?.(k, dt);
      if (k >= 1) f.dead = true;
    }
    if (this.timed.some((f) => f.dead)) {
      for (const f of this.timed) if (f.dead) this.kill(f.obj);
      this.timed = this.timed.filter((f) => !f.dead);
    }
    for (const f of this.floats) {
      f.t += dt;
      f.y += dt * (f.big ? 0.9 : 1.2) * (1 - f.t / f.dur);
      f.x += f.vx * dt;
    }
    while (this.floats.length && this.floats[0].t >= this.floats[0].dur) this.floats.shift();
    for (let i = this.floats.length - 1; i >= 0; i--) if (this.floats[i].t >= this.floats[i].dur) this.floats.splice(i, 1);
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const m of this.mats) m.dispose();
    this.mats.clear();
    this.ringGeo.dispose();
    this.discGeo.dispose();
    this.boxGeo.dispose();
    this.domeGeo.dispose();
    this.tex.bolt.dispose();
    this.tex.orb.dispose();
    this.timed = [];
    this.floats.length = 0;
  }
}

/** Stretch a unit box between two points. */
export function placeBeam(m: THREE.Object3D, ax: number, ay: number, az: number, bx: number, by: number, bz: number, width: number): void {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const len = Math.max(0.001, Math.hypot(dx, dy, dz));
  m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  m.scale.set(width, width, len);
  m.lookAt(bx, by, bz);
  // lookAt on a child of a group uses world space; the fx group sits at the origin so this is exact.
}
