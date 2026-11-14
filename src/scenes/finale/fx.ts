// Cantor's Deep spectacle: the Choir's crystal lattice rising out of the cloud sea (bigger toward the core),
// lightning inside the clouds, the jammer core on the dais, and the two ending states (dark / bloom).
// Render-side only: cosmetic jitter uses fxRandom; nothing here touches game state.

import * as THREE from 'three';
import { fxRandom, tween, ease, type Co, type EmitterHandle, type WorldScene } from '../../engine';
import { SPOTS } from './map';

interface Spire {
  obj: THREE.Object3D;
  base: number;
  y: number;
}

/** Lattice spires in the clouds: x, z, scale. North = larger (the lattice grows as you descend toward the core). */
const SPIRES: readonly [number, number, number][] = [
  [3, 63, 1.8], [33, 58, 2.1], [1.5, 47, 2.6], [34.5, 41, 2.8], [1, 31, 3.1], [34, 27, 3.3], [3, 21, 3.6],
  [33.5, 14, 4], [1.5, 9, 4.4], [34.5, 5, 4.8], [9, -1, 5.2], [27, -1.5, 5.6], [4, -3, 6.4], [32, -3.5, 6.8],
];
const SHARDS: readonly [number, number, number][] = [
  [8, 56, 1.4], [28, 54, 1.5], [2.5, 37, 1.6], [33, 33, 1.8], [6.5, 23, 2], [29.5, 22, 2], [13, 1.5, 2.6], [23, 1.5, 2.6],
];

function glowMat(color: string, k: number): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color });
  m.color.multiplyScalar(k);
  m.userData.noXray = true;
  return m;
}

export class ChoirFx {
  private spires: Spire[] = [];
  private bolts: { mesh: THREE.Group; t: number; light: THREE.PointLight | null }[] = [];
  private emitters: EmitterHandle[] = [];
  private jammerGlow: THREE.Mesh | null = null;
  private jammerLight: THREE.PointLight | null = null;
  private boltT = 2.5;
  private time = 0;
  /** 0 hushed (magenta), 1 silenced (dark), 2 shared (cyan bloom). */
  mood: 0 | 1 | 2 = 0;
  lightning = true;
  private readonly root = new THREE.Group();
  /** Share: notes of light circling the dais. */
  private notes: THREE.Mesh[] = [];

  constructor(private sc: WorldScene, private art: { lattice: string; bloom: string; crystal: string }) {
    sc.root.add(this.root);
    for (const [x, z, s] of SPIRES) this.addSpire(art.lattice, x, z, s, -2.7);
    for (const [x, z, s] of SHARDS) this.addSpire(art.crystal, x, z, s, -2.4);
    this.buildJammer();
    // the chord made visible: slow motes over the core
    this.emitters.push(sc.particles.emitter('sparkles', { rate: 6, at: { x: SPOTS.dais.x, y: 2.5, z: SPOTS.dais.z }, radius: 3.5, color: '#ff7ac8' }));
  }

  private addSpire(sprite: string, x: number, z: number, s: number, y: number): void {
    const obj = this.sc.addProp({ type: 'billboard', x, z, sprite, collide: false, dynamic: true } as Parameters<WorldScene['addProp']>[0]);
    obj.scale.setScalar(s);
    obj.position.y = y;
    this.spires.push({ obj, base: y, y });
  }

  private buildJammer(): void {
    const { x, z } = SPOTS.jammer;
    this.sc.addProp({ type: 'cylinder', x, z, r: 0.55, h: 2.6, tex: 't_gas_cliff', top: 't_gas_cliff_top', cap: 'cone' } as Parameters<WorldScene['addProp']>[0]);
    const glow = new THREE.Mesh(new THREE.OctahedronGeometry(0.42), glowMat('#ff4fd8', 3));
    glow.position.set(x, 3.25, z);
    glow.userData.noXray = true;
    this.root.add(glow);
    this.jammerGlow = glow;
    this.jammerLight = this.sc.renderer.allocLight(x, 3.4, z, '#ff4fd8', 5, 9);
  }

  /** Grow the lattice a little (the closer you are, the larger it sings). */
  *swell(k = 1.12, sec = 1.2): Co {
    const from = this.spires.map((p) => p.obj.scale.x);
    yield* tween(this.sc.engine.fast ? 0.01 : sec, (t) => {
      this.spires.forEach((p, i) => p.obj.scale.setScalar(from[i]! * (1 + (k - 1) * t)));
    }, ease.inOut);
  }

  /** One lightning strike in the cloud sea (or at x, z). */
  strike(x?: number, z?: number, big = false): void {
    const bx = x ?? 2 + fxRandom() * 32;
    const bz = z ?? 2 + fxRandom() * 66;
    const g = new THREE.Group();
    const mat = glowMat(this.mood === 2 ? '#9ff4ff' : '#f1ddff', big ? 4 : 2.6);
    let px = 0, py = -0.3;
    for (let i = 0; i < 6; i++) {
      const nx = px + (fxRandom() - 0.5) * 0.9, ny = py - 0.55;
      const len = Math.hypot(nx - px, ny - py);
      const seg = new THREE.Mesh(new THREE.BoxGeometry(0.07, len, 0.07), mat);
      seg.position.set((px + nx) / 2, (py + ny) / 2, 0);
      seg.rotation.z = Math.atan2(nx - px, ny - py) * -1;
      g.add(seg);
      px = nx;
      py = ny;
    }
    g.position.set(bx, -0.4, bz);
    g.userData.noXray = true;
    this.root.add(g);
    const light = this.sc.renderer.allocLight(bx, -0.8, bz, this.mood === 2 ? '#9ff4ff' : '#e9d2ff', big ? 9 : 5, big ? 18 : 11);
    this.bolts.push({ mesh: g, t: big ? 0.28 : 0.16, light });
    this.sc.particles.burst('sparkles', bx, -0.6, bz, big ? 18 : 8, { radius: 0.8, color: '#f1ddff' });
    const p = this.sc.player;
    const near = p ? Math.hypot(p.x - bx, p.z - bz) : 30;
    this.sc.audio.sfx('static_burst', { volume: Math.max(0.08, (big ? 0.5 : 0.3) - near * 0.008), pitch: 0.45 });
    if (big) {
      this.sc.ui.flash('#f1ddff', 0.12);
      this.sc.camera.shake(0.08, 0.25);
    }
  }

  update(dt: number): void {
    this.time += dt;
    for (let i = 0; i < this.spires.length; i++) {
      const p = this.spires[i]!;
      p.obj.position.y = p.y + Math.sin(this.time * 0.35 + i * 1.7) * 0.12;
    }
    for (let i = 0; i < this.notes.length; i++) {
      const m = this.notes[i]!;
      const a = this.time * (0.5 + (i % 3) * 0.15) + (i / this.notes.length) * Math.PI * 2;
      const r = 2.6 + (i % 2) * 1.1;
      m.position.set(SPOTS.dais.x + Math.cos(a) * r, 1.2 + Math.sin(this.time * 1.3 + i) * 0.5 + (i % 3) * 0.6, SPOTS.dais.z + Math.sin(a) * r * 0.8);
      m.rotation.y += dt * 2;
    }
    if (this.jammerGlow) {
      this.jammerGlow.rotation.y += dt * (this.mood === 1 ? 0.2 : 1.4);
      const pulse = this.mood === 1 ? 0 : 0.85 + Math.sin(this.time * 3.1) * 0.15;
      this.jammerGlow.scale.setScalar(this.mood === 1 ? 0.7 : pulse);
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i]!;
      b.t -= dt;
      b.mesh.visible = b.t > 0.05 || Math.floor(b.t * 60) % 2 === 0;
      if (b.t <= 0) this.freeBolt(i);
    }
    if (this.lightning && this.mood !== 1) {
      this.boltT -= dt;
      if (this.boltT <= 0) {
        this.boltT = 2.2 + fxRandom() * 4.5;
        this.strike();
      }
    }
  }

  private freeBolt(i: number): void {
    const b = this.bolts[i]!;
    this.root.remove(b.mesh);
    b.mesh.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    if (b.light) this.sc.renderer.releaseLight(b.light);
    this.bolts.splice(i, 1);
  }

  /** Jump straight to an ending state (post-game revisit, ending scene setup). */
  setMood(m: 0 | 1 | 2): void {
    this.mood = m;
    if (m === 1) {
      if (this.jammerGlow) (this.jammerGlow.material as THREE.MeshBasicMaterial).color.set('#2a1f30');
      if (this.jammerLight) this.sc.renderer.releaseLight(this.jammerLight);
      this.jammerLight = null;
      for (const e of this.emitters) e.stop();
      this.emitters = [];
      for (const p of this.spires) p.y = p.base - 2.6;
    } else if (m === 2) {
      this.addNotes();
      if (this.jammerGlow) (this.jammerGlow.material as THREE.MeshBasicMaterial).color.set('#6fe6ff').multiplyScalar(3.2);
      if (this.jammerLight) this.jammerLight.color.set('#6fe6ff');
      for (const e of this.emitters) e.stop();
      this.emitters = [this.sc.particles.emitter('sparkles', { rate: 14, at: { x: SPOTS.dais.x, y: 2, z: SPOTS.dais.z }, radius: 5, color: '#9ff4ff' })];
      for (const p of this.spires) p.y = p.base + 0.9;
    }
  }

  /** Silence: the jammer core goes dark and the lattice sinks back into the clouds. */
  *silence(): Co {
    this.mood = 1;
    const fast = this.sc.engine.fast;
    const { x, z } = SPOTS.jammer;
    this.sc.particles.burst('sparks', x, 3.2, z, 40, { radius: 0.6, color: '#ff4fd8' });
    this.sc.particles.burst('smoke', x, 3, z, 20, { radius: 0.8 });
    if (this.jammerGlow) (this.jammerGlow.material as THREE.MeshBasicMaterial).color.set('#2a1f30');
    if (this.jammerLight) {
      this.sc.renderer.releaseLight(this.jammerLight);
      this.jammerLight = null;
    }
    for (const e of this.emitters) e.stop();
    this.emitters = [];
    yield* tween(fast ? 0.01 : 4, (t) => {
      for (const p of this.spires) p.y = p.base - 2.6 * t;
    }, ease.inOut);
  }

  private addNotes(): void {
    if (this.notes.length) return;
    const geo = new THREE.OctahedronGeometry(0.12);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(geo, glowMat(i % 3 ? '#9ff4ff' : '#ffe2a8', 3));
      m.userData.noXray = true;
      this.root.add(m);
      this.notes.push(m);
    }
  }

  /** Share: the lattice blooms with light, cyan and gold, and rises a little. */
  *bloom(): Co {
    this.mood = 2;
    this.addNotes();
    const fast = this.sc.engine.fast;
    if (this.jammerGlow) (this.jammerGlow.material as THREE.MeshBasicMaterial).color.set('#6fe6ff').multiplyScalar(3.2);
    if (this.jammerLight) this.jammerLight.color.set('#6fe6ff');
    for (const e of this.emitters) e.stop();
    this.emitters = [
      this.sc.particles.emitter('sparkles', { rate: 30, at: { x: SPOTS.dais.x, y: 2, z: SPOTS.dais.z }, radius: 5, color: '#9ff4ff' }),
      this.sc.particles.emitter('sparkles', { rate: 18, at: { x: 18, y: 0.5, z: 30 }, radius: 16, color: '#ffe2a8' }),
    ];
    for (let i = 0; i < this.spires.length; i++) {
      const p = this.spires[i]!;
      const pos = p.obj.position;
      if (i % 2 === 0) {
        const b = this.sc.addProp({ type: 'billboard', x: pos.x + 0.6, z: pos.z + 0.3, sprite: this.art.bloom, collide: false, dynamic: true } as Parameters<WorldScene['addProp']>[0]);
        b.scale.setScalar(p.obj.scale.x * 0.6);
        b.position.y = p.y - 0.5;
        this.spires.push({ obj: b, base: p.y - 0.5, y: p.y - 0.5 });
      }
      this.sc.particles.burst('sparkles', pos.x, 0.2, pos.z, 14, { radius: 1.2, color: i % 3 ? '#9ff4ff' : '#ffe2a8' });
      if (!fast) yield 0.12;
    }
    const n = this.spires.length;
    const from = this.spires.map((p) => p.y);
    yield* tween(fast ? 0.01 : 2.5, (t) => {
      for (let i = 0; i < n; i++) this.spires[i]!.y = from[i]! + 0.9 * t;
    }, ease.out);
  }

  dispose(): void {
    for (let i = this.bolts.length - 1; i >= 0; i--) this.freeBolt(i);
    for (const e of this.emitters) e.stop();
    this.emitters = [];
    if (this.jammerLight) this.sc.renderer.releaseLight(this.jammerLight);
    this.jammerLight = null;
    this.jammerGlow?.geometry.dispose();
    this.notes[0]?.geometry.dispose();
    this.notes = [];
    this.sc.root.remove(this.root);
  }
}
