// Effects layer: battleFx frame animations (scaled to the robot they land on, one-shot or looped), procedural particles as a fallback and garnish,
// floating numbers and callouts. Cosmetic only: jitter uses a local LCG, never Math.random.
import type { UI } from '../../engine';
import { battleFx } from '../../art/battle/index';
import { PX } from './layout';

interface FxInst { id: string; x: number; y: number; t: number; loop: number; flip: boolean; alpha: number; sc: number }
/** A robot on the standoff: silhouette centre/size and its integer pixel scale. */
export interface FxTarget { cx: number; cy: number; w: number; h: number; sc: number }
interface Part { x: number; y: number; vx: number; vy: number; g: number; t: number; life: number; c: string; s: number }
interface Pop { text: string; x: number; y: number; t: number; color: string; big: boolean; life: number }

let seed = 1234567;
export function jit(): number {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
}

export const TYPE_COLOR: Record<string, string[]> = {
  kinetic: ['#ffe2a8', '#ffffff', '#c9b28a'],
  thermal: ['#ff8a3d', '#ffd166', '#ff4d2e'],
  cryo: ['#bff4ff', '#6fe6ff', '#ffffff'],
  ion: ['#e6f06a', '#9df7ff', '#ffffff'],
  signal: ['#ff7ae6', '#c08bff', '#ffffff'],
  heal: ['#a6e07a', '#e9ffd0', '#6fe6ff'],
  shield: ['#6fe6ff', '#bff4ff'],
  debuff: ['#ff5a5f', '#c08bff'],
  buff: ['#a6e07a', '#ffe2a8'],
};

export class FxLayer {
  fx: FxInst[] = [];
  parts: Part[] = [];
  pops: Pop[] = [];
  /** Robots drawn this frame (stage.ts): an effect takes the scale of the nearest one. */
  targets: FxTarget[] = [];

  /** Integer scale for an effect of size fw x fh centred near (x, y): as big as the robot it lands on, crisp. */
  scaleAt(x: number, y: number, fw: number, fh: number, force?: number): number {
    if (force) return force;
    let best: FxTarget | null = null, bd = Infinity;
    for (const b of this.targets) {
      const d = Math.hypot(b.cx - x, b.cy - y);
      if (b.w > 0 && d < bd) { bd = d; best = b; }
    }
    if (!best) return PX;
    // the effect covers about 1.3x the robot's silhouette (big bosses drawn at a low scale too), never smaller than
    // the old 3x, and its pixels at most twice the robot's
    const want = Math.round((Math.max(best.w, best.h) * 1.3) / Math.max(8, Math.max(fw, fh)));
    return Math.max(PX, Math.min(best.sc * 2, want));
  }

  /** Play a battleFx animation centred on (x, y). Returns false when the art is missing (caller falls back). */
  play(id: string, x: number, y: number, o: { loop?: number; flip?: boolean; alpha?: number; scale?: number } = {}): boolean {
    const f = battleFx(id);
    if (!f || !f.frames.length) return false;
    const f0 = f.frames[0]!;
    const sc = this.scaleAt(x, y, f0.w, f0.h, o.scale);
    this.fx.push({ id, x, y, t: 0, loop: o.loop ?? 0, flip: !!o.flip, alpha: o.alpha ?? 1, sc });
    return true;
  }

  stop(id: string): void {
    this.fx = this.fx.filter((f) => f.id !== id);
  }

  burst(x: number, y: number, n: number, colors: string[], o: { speed?: number; up?: number; g?: number; life?: number; size?: number; spread?: number } = {}): void {
    // garnish grows with the robot too (speed, spread, chunk size)
    const k = this.scaleAt(x, y, 32, 32) / PX;
    const sp = (o.speed ?? 90) * k;
    for (let i = 0; i < n && this.parts.length < 260; i++) {
      const a = jit() * Math.PI * 2;
      const v = sp * (0.35 + jit() * 0.65);
      const sr = (o.spread ?? 4) * k;
      this.parts.push({
        x: x + (jit() - 0.5) * sr * 2, y: y + (jit() - 0.5) * sr * 2,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up ?? 0) * k,
        g: o.g ?? 160, t: 0, life: (o.life ?? 0.6) * (0.6 + jit() * 0.6),
        c: colors[i % colors.length] ?? '#ffffff', s: Math.round((o.size ?? (jit() < 0.3 ? 3 : 2)) * Math.min(2, k)),
      });
    }
  }

  pop(text: string, x: number, y: number, color: string, big = false, life = 1.1): void {
    this.pops.push({ text, x, y, t: 0, color, big, life });
    if (this.pops.length > 10) this.pops.shift();
  }

  update(dt: number): void {
    for (const f of this.fx) f.t += dt;
    this.fx = this.fx.filter((f) => {
      const d = battleFx(f.id);
      if (!d) return false;
      const dur = d.frames.length / d.fps;
      return f.loop < 0 || f.t < dur * Math.max(1, f.loop || 1);
    });
    for (const p of this.parts) {
      p.t += dt;
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - Math.min(1, dt * 2);
    }
    this.parts = this.parts.filter((p) => p.t < p.life);
    for (const p of this.pops) p.t += dt;
    this.pops = this.pops.filter((p) => p.t < p.life);
  }

  get busy(): boolean {
    return this.fx.some((f) => f.loop >= 0) || this.parts.length > 0;
  }

  draw(ui: UI): void {
    for (const f of this.fx) {
      const d = battleFx(f.id);
      if (!d) continue;
      const i = Math.floor(f.t * d.fps) % d.frames.length;
      const img = d.frames[i]!;
      const ax = f.flip ? img.w - d.ax : d.ax;
      ui.image(img, Math.round(f.x - ax * f.sc), Math.round(f.y - d.ay * f.sc), { scale: f.sc, flipX: f.flip, alpha: f.alpha });
    }
    for (const p of this.parts) {
      const a = Math.min(1, (1 - p.t / p.life) * 2);
      ui.rect(Math.round(p.x), Math.round(p.y), p.s, p.s, p.c, a);
    }
    for (const p of this.pops) {
      const k = p.t / p.life;
      const rise = p.big ? Math.min(1, p.t * 6) * 10 : k * 18;
      const sc = p.big && p.t < 0.12 ? 1.4 - p.t * 3 : 1;
      void sc;
      ui.text(p.text, Math.round(p.x), Math.round(p.y - rise), {
        font: p.big ? 'big' : 'body', align: 'center', color: p.color, shadow: true, alpha: Math.min(1, (1 - k) * 3),
      });
    }
  }

  clear(): void {
    this.fx = [];
    this.parts = [];
    this.pops = [];
  }
}
