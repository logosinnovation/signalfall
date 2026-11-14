// Relay visuals: the lit relay base (t_relay_base_lit over the 'r' tiles), the beam of light into the sky when the
// relay is restored (emissive columns that bloom; an optional point light), the fx_relay_pulse signal arcs on the
// tower top, and the progress ring drawn in screen space during the reboot defense.

import type * as THREE from 'three';
import type { Actor, UI, WorldScene } from '../../engine';
import { tween, ease, type Co } from '../../engine';
import type { PlanetLayout } from '../../systems/planetgen';

export class RelayFx {
  private base: THREE.Object3D | null = null;
  private beam: THREE.Object3D[] = [];
  private pulse: Actor | null = null;
  private light: THREE.PointLight | null = null;
  private sparkle: { stop(): void } | null = null;

  constructor(private scene: WorldScene, private layout: PlanetLayout) {}

  /** Bounding rect of the relay base tiles ('r'), or a small square around the relay. */
  private baseRect(): { x0: number; z0: number; x1: number; z1: number } {
    const t = this.layout.map.tiles;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    const cx = Math.floor(this.layout.relay.x), cz = Math.floor(this.layout.relay.z);
    for (let r = cz - 4; r <= cz + 4; r++)
      for (let c = cx - 4; c <= cx + 4; c++) {
        if (t[r]?.[c] !== 'r') continue;
        x0 = Math.min(x0, c);
        z0 = Math.min(z0, r);
        x1 = Math.max(x1, c + 1);
        z1 = Math.max(z1, r + 1);
      }
    if (!Number.isFinite(x0)) return { x0: cx - 1, z0: cz - 1, x1: cx + 2, z1: cz + 2 };
    return { x0, z0, x1, z1 };
  }

  /** Power the base plate (cyan traces). */
  lightBase(): void {
    if (this.base) return;
    const r = this.baseRect();
    this.base = this.scene.addProp({
      type: 'box', x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, w: r.x1 - r.x0, d: r.z1 - r.z0, h: 0.03,
      top: 't_relay_base_lit', tex: '#2a3044', glow: 2, cast: false, collide: false,
    });
  }

  /** Signal arcs on the tower top (looping fx sprite on a hovering actor). */
  startPulse(): void {
    if (this.pulse) return;
    const { x, z } = this.layout.relay;
    this.pulse = this.scene.addActor({ id: 'relay_pulse', sprite: 'fx_relay_pulse', x, z: z + 0.05, hover: 4.6, mode: 'fly', solid: false, radius: 0.1, shadow: false, bob: 0 });
    this.pulse.play('idle_down');
  }

  /** The beam of light into the sky (grows up from the tower), plus a bright burst. */
  *beamUp(): Co {
    const sc = this.scene;
    const { x, z } = this.layout.relay;
    const outer = sc.addProp({ type: 'box', x, z, w: 0.7, d: 0.7, h: 40, y: 0, tex: '#6fe6ff', glow: 2.2, cast: false, collide: false });
    const inner = sc.addProp({ type: 'box', x, z, w: 0.3, d: 0.3, h: 40, y: 0, tex: '#ffffff', glow: 3.4, cast: false, collide: false });
    this.beam.push(outer, inner);
    for (const b of this.beam) b.scale.y = 0.001;
    this.light = sc.renderer.allocLight(x, 4, z, '#6fe6ff', 9, 14);
    sc.particles.burst('sparkles', x, 4.8, z, 60, { radius: 1.6, color: '#c8f8ff', speed: 3 });
    sc.particles.burst('sparks', x, 4.8, z, 30, { radius: 0.8 });
    this.sparkle = sc.particles.emitter('sparkles', { rate: 22, at: { x, y: 5.2, z }, radius: 0.8 });
    yield* tween(0.7, (t) => {
      for (const b of this.beam) b.scale.y = Math.max(0.001, t);
    }, ease.out);
  }

  /** The beam settles into a thinner standing column (kept while the scene lives). */
  settleBeam(): void {
    for (const b of this.beam) {
      b.scale.x = 0.7;
      b.scale.z = 0.7;
    }
    if (this.light) this.light.intensity = 4;
  }

  dispose(): void {
    this.sparkle?.stop();
    this.sparkle = null;
    if (this.light) this.scene.renderer.releaseLight(this.light);
    this.light = null;
  }
}

/** Screen-space progress ring around a world point (reboot defense). */
export function drawRing(ui: UI, scene: WorldScene, x: number, y: number, z: number, k: number, jammed: boolean, t: number): void {
  const p = scene.toUI(x, y, z);
  if (!p) return;
  const R = 22;
  const n = 64;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    const on = i / n < k;
    const col = on ? (jammed ? (Math.floor(t * 8) % 2 ? '#ff4fd8' : '#ff5a5f') : '#6fe6ff') : '#1b2448';
    ui.rect(Math.round(p.x + Math.cos(a) * R) - 1, Math.round(p.y + Math.sin(a) * R) - 1, 3, 3, col, on ? 1 : 0.7);
  }
  ui.text(`${Math.floor(k * 100)}%`, p.x, p.y - 4, { font: 'small', color: jammed ? '#ff5a5f' : '#c8f8ff', align: 'center', shadow: true });
}
