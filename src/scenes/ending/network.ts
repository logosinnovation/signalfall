// The relay network waking up: a galaxy-map-style view on the UI canvas. Light spreads from Nova Galactica along
// the jump lanes, world by world (Dijkstra over lane length, so the wave front reads as a wave), restored worlds
// flare gold, Cantor's Deep takes the ending's colour. Deterministic: stars come from a hash, timing from `t`.

import type { UI } from '../../engine';
import { getGalaxy, MAP, WORLD } from '../../systems/galaxy';

function hash(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class NetworkView {
  /** Seconds after start at which each world lights. */
  readonly litAt: number[];
  readonly duration: number;
  private edges: [number, number][] = [];
  private stars: [number, number, number][] = [];
  /** World to highlight (montage), or -1. */
  focus = -1;
  focusLabel = '';

  constructor(private restored: ReadonlySet<number>, private ending: 'silence' | 'share', spread = 9) {
    const w = getGalaxy();
    const n = w.length;
    const dist = new Array<number>(n).fill(Infinity);
    const done = new Array<boolean>(n).fill(false);
    dist[WORLD.NOVA] = 0;
    for (let k = 0; k < n; k++) {
      let u = -1;
      for (let i = 0; i < n; i++) if (!done[i] && (u < 0 || dist[i]! < dist[u]!)) u = i;
      if (u < 0 || dist[u] === Infinity) break;
      done[u] = true;
      for (const v of w[u]!.lanes) {
        const d = dist[u]! + Math.hypot(w[v]!.x - w[u]!.x, w[v]!.y - w[u]!.y);
        if (d < dist[v]!) dist[v] = d;
        if (u < v) this.edges.push([u, v]);
      }
    }
    const max = Math.max(1, ...dist.filter((d) => d < Infinity));
    // restored worlds were already lit: they light a little early and burst
    this.litAt = dist.map((d, i) => (d === Infinity ? spread : (d / max) * spread * (restored.has(i) ? 0.85 : 1)));
    this.duration = spread + 0.6;
    for (let i = 0; i < 220; i++) this.stars.push([hash(i * 3 + 1), hash(i * 3 + 2), hash(i * 3 + 3)]);
  }

  litCount(t: number): number {
    let c = 0;
    for (const a of this.litAt) if (a <= t) c++;
    return c;
  }

  draw(ui: UI, t: number, alpha = 1): void {
    const ctx = ui.ctx;
    const worlds = getGalaxy();
    const k = Math.min((ui.w - 40) / MAP.width, (ui.h - 70) / MAP.height);
    const ox = ui.w / 2, oy = ui.h / 2 + 4;
    const P = (i: number): [number, number] => [ox + worlds[i]!.x * k, oy + worlds[i]!.y * k];
    ui.rect(0, 0, ui.w, ui.h, '#04050c', alpha);
    ctx.save();
    ctx.globalAlpha = alpha;
    for (const [sx, sy, b] of this.stars) {
      const tw = 0.35 + 0.35 * Math.sin(t * (1 + b * 2) + sx * 40);
      ctx.fillStyle = b > 0.8 ? '#ffe2a8' : '#a9b4c9';
      ctx.globalAlpha = alpha * tw * (0.4 + b * 0.6);
      ctx.fillRect(Math.round(sx * ui.w), Math.round(sy * ui.h), 1, 1);
    }
    // sector rings
    ctx.globalAlpha = alpha * 0.18;
    ctx.strokeStyle = '#6a3f78';
    for (const e of [0.26, 0.5, 0.7, 0.86, 1]) {
      ctx.beginPath();
      ctx.ellipse(ox, oy, MAP.rx * e * k, (MAP.height / 2) * e * k, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // lanes: dark, lit, and the ones lighting right now
    ctx.lineWidth = 1;
    ctx.globalAlpha = alpha * 0.35;
    ctx.strokeStyle = '#1b2448';
    ctx.beginPath();
    for (const [a, b] of this.edges) {
      const [ax, ay] = P(a), [bx, by] = P(b);
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
    }
    ctx.stroke();
    const lane = this.ending === 'share' ? '#6fe6ff' : '#9fd8ff';
    // a soft halo under the lit lanes, then the lanes themselves
    const lit = new Path2D();
    for (const [a, b] of this.edges) {
      if (t < Math.max(this.litAt[a]!, this.litAt[b]!, Math.min(this.litAt[a]!, this.litAt[b]!) + 0.05)) continue;
      const [ax, ay] = P(a), [bx, by] = P(b);
      lit.moveTo(ax, ay);
      lit.lineTo(bx, by);
    }
    ctx.globalAlpha = alpha * 0.12;
    ctx.strokeStyle = lane;
    ctx.lineWidth = 3;
    ctx.stroke(lit);
    ctx.lineWidth = 1;
    ctx.globalAlpha = alpha * 0.55;
    ctx.strokeStyle = lane;
    ctx.beginPath();
    const live: [number, number, number][] = [];
    for (const [a, b] of this.edges) {
      const ta = this.litAt[a]!, tb = this.litAt[b]!;
      const [s, e] = ta <= tb ? [a, b] : [b, a];
      const t0 = Math.min(ta, tb), t1 = Math.max(ta, tb, t0 + 0.05);
      if (t >= t1) {
        const [ax, ay] = P(s), [bx, by] = P(e);
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
      } else if (t > t0) live.push([s, e, (t - t0) / (t1 - t0)]);
    }
    ctx.stroke();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    for (const [s, e, f] of live) {
      const [ax, ay] = P(s), [bx, by] = P(e);
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax + (bx - ax) * f, ay + (by - ay) * f);
    }
    ctx.stroke();
    ctx.restore();
    // worlds
    for (let i = 0; i < worlds.length; i++) {
      const [x, y] = P(i);
      const lit = this.litAt[i]! <= t;
      const age = t - this.litAt[i]!;
      if (i === WORLD.CANTOR) {
        const c = this.ending === 'share' ? '#9ff4ff' : lit ? '#a9b4c9' : '#ff4fd8';
        ui.rect(x - 2, y - 2, 4, 4, c, alpha);
        if (this.ending === 'share' && lit) ui.rect(x - 4, y - 4, 8, 8, '#6fe6ff', alpha * (0.25 + 0.15 * Math.sin(t * 3)));
        continue;
      }
      if (this.restored.has(i) || i === WORLD.NOVA) {
        ui.rect(x - 1, y - 1, 3, 3, lit ? '#ffe2a8' : '#5a5040', alpha);
        if (lit && age < 0.8) ui.rect(x - 4, y - 4, 9, 9, '#ffe2a8', alpha * (0.8 - age));
      } else {
        ui.rect(x, y, 1, 1, lit ? '#9ff4ff' : '#3a4060', alpha);
        if (lit && age < 0.35) ui.rect(x - 1, y - 1, 3, 3, '#ffffff', alpha * (0.35 - age) * 2);
      }
    }
    if (this.focus >= 0) {
      const [x, y] = P(this.focus);
      const r = 6 + Math.sin(t * 5) * 1.5;
      ui.frame(x - r, y - r, r * 2 + 1, r * 2 + 1, '#ffe2a8', alpha);
      if (this.focusLabel) ui.text(this.focusLabel, x, y - r - 11, { font: 'small', align: 'center', color: '#ffe2a8', shadow: true, alpha });
    }
  }
}
