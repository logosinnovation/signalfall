// The galaxy map view: camera (pan / zoom with three named levels), parallax starfield, per-sector nebula wash,
// The Quiet's mist, lanes, the Lattice of restored relays, world icons, markers and labels. Drawn on the UI canvas
// at virtual resolution every frame (cheap: one lane path, ~500 small drawImage calls at most, culled).

import { squadLevel, THREAT_COLOR, threatTag, worldThreat } from './threat';
import type { UI } from '@/engine';
import type { WorldInfo } from '../../contracts/gameplay';
import type { GameState } from '../../contracts/state';
import { getGalaxy, isUncharted, LIGHTHOUSES, MAP, quietOpen, SECTOR_EDGES, sectorOfPoint, WORLD } from '../../systems/galaxy';
import { inMist, isKnown, latticeEdges, SECTOR_TINT, sectorName, worldStatus, type JumpKind } from '@/game/ext/space';
import { eyeGlyph, fragmentGlyph, glowDisc, lighthouseGlyph, planetIcon, shipGlyph } from './planets';

export type ZoomLevel = 'galaxy' | 'sector' | 'region';
export const ZOOM_MULT: Readonly<Record<ZoomLevel, number>> = { galaxy: 1, sector: 2.6, region: 6 };

export interface MapMarks {
  targets: Map<number, JumpKind>;
  hover: number | null;
  selected: number | null;
  route: number[] | null;
  /** Newly scanned worlds and when (scene seconds) the sweep reached them. */
  scans: { i: number; t: number }[];
  /** 0..1: The Quiet's mist fading out while it is being charted. */
  mistFade: number;
  time: number;
  /** Keyboard / gamepad reticle (screen px) or null when the mouse drives. */
  reticle: { x: number; y: number } | null;
}

function hash(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Value noise (0..1) on a lattice, smooth-stepped, a few octaves. Deterministic. */
function fbm(x: number, y: number, seed: number): number {
  let a = 0, amp = 0.55, f = 1;
  for (let o = 0; o < 4; o++) {
    const xi = Math.floor(x * f), yi = Math.floor(y * f);
    const xf = x * f - xi, yf = y * f - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const s = seed + o * 101;
    const n00 = hash(xi * 7919 + yi * 104729 + s), n10 = hash((xi + 1) * 7919 + yi * 104729 + s);
    const n01 = hash(xi * 7919 + (yi + 1) * 104729 + s), n11 = hash((xi + 1) * 7919 + (yi + 1) * 104729 + s);
    a += amp * ((n00 * (1 - u) + n10 * u) * (1 - v) + (n01 * (1 - u) + n11 * u) * v);
    amp *= 0.5;
    f *= 2;
  }
  return a;
}

const washCache = new Map<string, HTMLCanvasElement>();
const WASH_PX = 10; // map units per wash pixel

/** Map-space nebula wash (one pixel per 10 map units), tinted per sector; The Quiet as dark mist until charted. */
function washCanvas(kind: 'wash' | 'mist'): HTMLCanvasElement {
  const hit = washCache.get(kind);
  if (hit) return hit;
  const w = Math.ceil(MAP.width / WASH_PX) + 2, h = Math.ceil(MAP.height / WASH_PX) + 2;
  const c = canvas(w, h);
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const rgb = SECTOR_TINT.map((t) => {
    const n = parseInt(t.wash.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const mx = MAP.minX + (x - 1) * WASH_PX, my = MAP.minY + (y - 1) * WASH_PX;
      const r = Math.sqrt((mx / MAP.rx) ** 2 + (my / MAP.ry) ** 2);
      const sec = sectorOfPoint(mx, my);
      const o = (y * w + x) * 4;
      const n = fbm(x / 22, y / 22, 7 + sec);
      if (kind === 'mist') {
        if (sec !== 4) continue;
        const edge = Math.min(1, Math.max(0, (r - SECTOR_EDGES[3]!) / 0.04));
        const fade = r > 1 ? Math.max(0, 1 - (r - 1) / 0.12) : 1;
        img.data[o] = 14 + n * 20;
        img.data[o + 1] = 8 + n * 10;
        img.data[o + 2] = 24 + n * 30;
        img.data[o + 3] = Math.round(255 * Math.min(1, 0.55 + n * 0.5) * edge * fade);
        continue;
      }
      const c0 = rgb[sec]!;
      const fade = r > 1 ? Math.max(0, 1 - (r - 1) / 0.15) : 1;
      const k = Math.max(0, n - 0.36) * 1.4;
      img.data[o] = c0[0]!;
      img.data[o + 1] = c0[1]!;
      img.data[o + 2] = c0[2]!;
      img.data[o + 3] = Math.round(255 * Math.min(0.42, k * 0.55) * fade);
    }
  }
  ctx.putImageData(img, 0, 0);
  washCache.set(kind, c);
  return c;
}

interface Star {
  x: number;
  y: number;
  b: number;
  c: string;
}
let starLayers: Star[][] | null = null;
const STAR_TILE = 320;
function stars(): Star[][] {
  if (starLayers) return starLayers;
  const cols = ['#ffffff', '#c8f8ff', '#ffe2a8', '#d2b8ff', '#9cb4ff'];
  starLayers = [0, 1, 2].map((L) => {
    const n = [140, 70, 26][L]!;
    const out: Star[] = [];
    for (let i = 0; i < n; i++) {
      const s = L * 10007 + i * 31;
      out.push({ x: hash(s) * STAR_TILE, y: hash(s + 1) * STAR_TILE, b: 0.25 + hash(s + 2) * 0.75, c: cols[Math.floor(hash(s + 3) * cols.length)]! });
    }
    return out;
  });
  return starLayers;
}

export class MapView {
  cx = 0;
  cy = 0;
  s = 0.25;
  tcx = 0;
  tcy = 0;
  ts = 0.25;
  W = 640;
  H = 360;
  /** Top offset (HUD strip). */
  top = 18;
  /** Width reserved on the right for the info panel (wide layouts). */
  right = 0;
  /** Height reserved at the bottom (narrow layouts). */
  bottom = 0;

  fit(): number {
    const w = this.W - this.right - 12, h = this.H - this.top - this.bottom - 16;
    return Math.max(0.05, Math.min(w / (MAP.width + 80), h / (MAP.height + 60)));
  }

  level(): ZoomLevel {
    const k = this.ts / this.fit();
    return k < 1.7 ? 'galaxy' : k < 4 ? 'sector' : 'region';
  }

  setZoom(level: ZoomLevel): void {
    this.ts = this.fit() * ZOOM_MULT[level];
  }

  zoomBy(f: number, ax?: number, ay?: number): void {
    const fit = this.fit();
    const next = Math.max(fit * 0.85, Math.min(fit * 10, this.ts * f));
    if (ax !== undefined && ay !== undefined) {
      // keep the map point under the pointer fixed
      const m = this.toMap(ax, ay, true);
      this.tcx = m.x - (ax - this.centerX()) / next;
      this.tcy = m.y - (ay - this.centerY()) / next;
    }
    this.ts = next;
  }

  centerOn(x: number, y: number, snap = false): void {
    this.tcx = x;
    this.tcy = y;
    if (snap) {
      this.cx = x;
      this.cy = y;
    }
  }

  centerX(): number {
    return (this.W - this.right) / 2;
  }

  centerY(): number {
    return this.top + (this.H - this.top - this.bottom) / 2;
  }

  /** Smoothly approach the targets; clamp so the galaxy never leaves the view. */
  tick(dt: number): void {
    const k = Math.min(1, dt * 9);
    this.cx += (this.tcx - this.cx) * k;
    this.cy += (this.tcy - this.cy) * k;
    this.s += (this.ts - this.s) * k;
    const lim = (v: number, m: number) => Math.max(-m, Math.min(m, v));
    this.tcx = lim(this.tcx, MAP.rx);
    this.tcy = lim(this.tcy, MAP.ry);
  }

  snap(): void {
    this.cx = this.tcx;
    this.cy = this.tcy;
    this.s = this.ts;
  }

  toScreen(x: number, y: number): { x: number; y: number } {
    return { x: this.centerX() + (x - this.cx) * this.s, y: this.centerY() + (y - this.cy) * this.s };
  }

  toMap(px: number, py: number, target = false): { x: number; y: number } {
    const s = target ? this.ts : this.s;
    const cx = target ? this.tcx : this.cx, cy = target ? this.tcy : this.cy;
    return { x: cx + (px - this.centerX()) / s, y: cy + (py - this.centerY()) / s };
  }

  /** Icon diameter at the current zoom. */
  iconSize(w: WorldInfo): number {
    const lv = this.level();
    const base = lv === 'galaxy' ? 3 : lv === 'sector' ? 5 : 9;
    return base + (w.special && lv !== 'galaxy' ? 2 : 0);
  }

  /** Is a world drawn (and pickable) at all? */
  visible(state: GameState, w: WorldInfo, mistFade: number): boolean {
    return !(inMist(state, w) && mistFade <= 0);
  }

  /** Nearest pickable world to a screen point within `radius` px. */
  pick(state: GameState, px: number, py: number, radius = 9, mistFade = 0): number | null {
    let best: number | null = null;
    let bd = radius * radius;
    for (const w of getGalaxy(state.galaxy.seed)) {
      if (!this.visible(state, w, mistFade)) continue;
      const p = this.toScreen(w.x, w.y);
      const d = (p.x - px) ** 2 + (p.y - py) ** 2;
      if (d < bd) {
        bd = d;
        best = w.index;
      }
    }
    return best;
  }

  // ───────────────────────────── drawing ─────────────────────────────
  draw(ui: UI, state: GameState, m: MapMarks): void {
    const ctx = ui.ctx;
    const g = getGalaxy(state.galaxy.seed);
    const open = quietOpen(state);
    const t = m.time;
    const lv = this.level();
    this.drawStars(ui, t);
    // nebula wash
    const wash = washCanvas('wash');
    const tl = this.toScreen(MAP.minX - WASH_PX, MAP.minY - WASH_PX);
    const ww = wash.width * WASH_PX * this.s, wh = wash.height * WASH_PX * this.s;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.7;
    ctx.drawImage(wash, tl.x, tl.y, ww, wh);
    ctx.restore();
    // sector band edges (dotted ellipses) and names
    this.drawBands(ui, lv, open);
    // lanes
    const known = (i: number) => isKnown(state, i);
    ctx.save();
    ctx.lineWidth = 1;
    const faint = new Path2D(), bright = new Path2D(), unch = new Path2D();
    for (const w of g) {
      const mistA = inMist(state, w) && m.mistFade <= 0;
      for (const j of w.lanes) {
        if (j < w.index) continue;
        const v = g[j]!;
        const mistB = inMist(state, v) && m.mistFade <= 0;
        const uncharted = isUncharted(w.index, j, state.galaxy.seed);
        if ((mistA || mistB) && !(uncharted && !open)) continue;
        const a = this.toScreen(w.x, w.y), b = this.toScreen(v.x, v.y);
        if (Math.max(a.x, b.x) < 0 || Math.min(a.x, b.x) > this.W || Math.max(a.y, b.y) < 0 || Math.min(a.y, b.y) > this.H) continue;
        const path = uncharted && !open ? unch : known(w.index) || known(j) ? bright : faint;
        if (uncharted && !open && !(known(w.index) || known(j))) continue;
        path.moveTo(Math.round(a.x) + 0.5, Math.round(a.y) + 0.5);
        path.lineTo(Math.round(b.x) + 0.5, Math.round(b.y) + 0.5);
      }
    }
    ctx.strokeStyle = '#5a6fa0';
    ctx.globalAlpha = 0.16;
    ctx.stroke(faint);
    ctx.globalAlpha = 0.42;
    ctx.strokeStyle = '#7f9ad0';
    ctx.stroke(bright);
    ctx.setLineDash([2, 3]);
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#ff4fd8';
    ctx.stroke(unch);
    ctx.setLineDash([]);
    // jump lanes from the current world
    const cur = g[state.galaxy.current];
    if (cur) {
      for (const [i, kind] of m.targets) {
        if (kind === 'relay') continue;
        const a = this.toScreen(cur.x, cur.y), b = this.toScreen(g[i]!.x, g[i]!.y);
        ctx.globalAlpha = 0.55 + 0.25 * Math.sin(t * 3);
        ctx.strokeStyle = kind === 'command' ? '#ffb85c' : '#6fe6ff';
        ctx.beginPath();
        ctx.moveTo(Math.round(a.x) + 0.5, Math.round(a.y) + 0.5);
        ctx.lineTo(Math.round(b.x) + 0.5, Math.round(b.y) + 0.5);
        ctx.stroke();
      }
    }
    // the Lattice: restored relays joined by light
    for (const [ia, ib] of latticeEdges(state)) {
      const a = this.toScreen(g[ia]!.x, g[ia]!.y), b = this.toScreen(g[ib]!.x, g[ib]!.y);
      ctx.strokeStyle = '#ffd27a';
      ctx.globalAlpha = 0.18;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(Math.round(a.x) + 0.5, Math.round(a.y) + 0.5);
      ctx.lineTo(Math.round(b.x) + 0.5, Math.round(b.y) + 0.5);
      ctx.stroke();
      // pulses travelling along
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const n = Math.max(1, Math.floor(len / 40));
      for (let k = 0; k < n; k++) {
        const u = (t * 0.35 + k / n + hash(ia * 31 + ib) ) % 1;
        ui.rect(a.x + (b.x - a.x) * u - 1, a.y + (b.y - a.y) * u - 1, 2, 2, '#fff4d0', 0.9);
      }
    }
    // route preview
    if (m.route && m.route.length > 1) {
      ctx.setLineDash([3, 2]);
      ctx.lineDashOffset = -t * 12;
      ctx.strokeStyle = '#ffe2a8';
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      m.route.forEach((i, k) => {
        const p = this.toScreen(g[i]!.x, g[i]!.y);
        if (k === 0) ctx.moveTo(Math.round(p.x) + 0.5, Math.round(p.y) + 0.5);
        else ctx.lineTo(Math.round(p.x) + 0.5, Math.round(p.y) + 0.5);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // worlds
    for (const w of g) this.drawWorld(ui, state, w, m, lv);

    // The Quiet's mist over its worlds
    if (!open || m.mistFade > 0) {
      const mist = washCanvas('mist');
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      const a0 = open ? m.mistFade : 1;
      for (let k = 0; k < 2; k++) {
        const ox = Math.sin(t * 0.13 + k * 2) * 18 * this.s, oy = Math.cos(t * 0.11 + k) * 10 * this.s;
        ctx.globalAlpha = a0 * (k === 0 ? 0.9 : 0.35);
        ctx.drawImage(mist, tl.x + ox, tl.y + oy, ww, wh);
      }
      ctx.restore();
      if (a0 > 0.2) {
        const p = this.toScreen(MAP.rx * 0.93, 0);
        ui.text('UNCHARTED', p.x, p.y - 3, { font: 'small', align: 'center', color: '#ff4fd8', alpha: a0 * (0.45 + 0.25 * Math.sin(t * 1.5)) });
      }
    }

    // scan sweep rings
    for (const sc of m.scans) {
      const age = t - sc.t;
      if (age < 0 || age > 1.2) continue;
      const w = g[sc.i]!;
      const p = this.toScreen(w.x, w.y);
      const r = 2 + age * 14;
      ctx.save();
      ctx.strokeStyle = '#6fe6ff';
      ctx.globalAlpha = Math.max(0, 1 - age / 1.2);
      ctx.beginPath();
      ctx.arc(Math.round(p.x) + 0.5, Math.round(p.y) + 0.5, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // ship marker
    if (cur) {
      const p = this.toScreen(cur.x, cur.y);
      const bob = Math.round(Math.sin(t * 3) * 1.5);
      const sg = shipGlyph();
      ctx.save();
      ctx.strokeStyle = '#6fe6ff';
      ctx.globalAlpha = 0.8;
      ctx.setLineDash([2, 2]);
      ctx.lineDashOffset = t * 6;
      ctx.beginPath();
      ctx.arc(Math.round(p.x) + 0.5, Math.round(p.y) + 0.5, this.iconSize(cur) / 2 + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.drawImage(sg, Math.round(p.x - sg.width / 2), Math.round(p.y - this.iconSize(cur) / 2 - 11 + bob));
    }

    // labels
    this.drawLabels(ui, state, m, lv);

    // reticle
    if (m.reticle) {
      const r = m.reticle;
      const c = '#ffe2a8';
      ui.rect(r.x - 6, r.y, 4, 1, c);
      ui.rect(r.x + 3, r.y, 4, 1, c);
      ui.rect(r.x, r.y - 6, 1, 4, c);
      ui.rect(r.x, r.y + 3, 1, 4, c);
    }
  }

  private drawStars(ui: UI, t: number): void {
    const L = stars();
    const fac = [0.02, 0.06, 0.14];
    L.forEach((layer, li) => {
      const ox = -this.cx * this.s * fac[li]! * 4, oy = -this.cy * this.s * fac[li]! * 4;
      for (const st of layer) {
        for (let tx = -1; tx <= Math.ceil(this.W / STAR_TILE); tx++) {
          for (let ty = -1; ty <= Math.ceil(this.H / STAR_TILE); ty++) {
            const x = ((st.x + ox) % STAR_TILE + STAR_TILE) % STAR_TILE + tx * STAR_TILE;
            const y = ((st.y + oy) % STAR_TILE + STAR_TILE) % STAR_TILE + ty * STAR_TILE;
            if (x < 0 || y < 0 || x >= this.W || y >= this.H) continue;
            const tw = li === 2 ? 0.7 + 0.3 * Math.sin(t * 2 + st.x) : 1;
            ui.rect(x, y, 1, 1, st.c, st.b * tw * (0.35 + li * 0.3));
            if (li === 2 && st.b > 0.85) {
              ui.rect(x - 1, y, 3, 1, st.c, 0.25 * tw);
              ui.rect(x, y - 1, 1, 3, st.c, 0.25 * tw);
            }
          }
        }
      }
    });
  }

  private drawBands(ui: UI, lv: ZoomLevel, open: boolean): void {
    const ctx = ui.ctx;
    const c = this.toScreen(0, 0);
    ctx.save();
    ctx.setLineDash([1, 4]);
    for (let k = 0; k < 4; k++) {
      const e = SECTOR_EDGES[k]!;
      ctx.strokeStyle = SECTOR_TINT[k + 1]!.accent;
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, MAP.rx * e * this.s, MAP.ry * e * this.s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    // sector names along the upper-left of each band
    for (let k = 0; k < 5; k++) {
      const r0 = k === 0 ? 0.08 : SECTOR_EDGES[k - 1]!, r1 = SECTOR_EDGES[k]!;
      const r = k === 0 ? 0.17 : (r0 + r1) / 2;
      const ang = -2.25;
      const p = this.toScreen(Math.cos(ang) * MAP.rx * r, Math.sin(ang) * MAP.ry * r);
      const name = sectorName(k).toUpperCase().split('').join(' ');
      const col = k === 4 && !open ? '#ff4fd8' : SECTOR_TINT[k]!.accent;
      const a = lv === 'galaxy' ? 0.75 : 0.45;
      if (p.x < -60 || p.x > this.W + 60 || p.y < -10 || p.y > this.H + 10) continue;
      ui.text(name, p.x, p.y, { font: 'small', align: 'center', color: col, alpha: a, shadow: true });
    }
  }

  private drawWorld(ui: UI, state: GameState, w: WorldInfo, m: MapMarks, lv: ZoomLevel): void {
    const ctx = ui.ctx;
    const p = this.toScreen(w.x, w.y);
    if (p.x < -20 || p.y < -20 || p.x > this.W + 20 || p.y > this.H + 20) return;
    const mist = inMist(state, w);
    if (mist && m.mistFade <= 0) return;
    const st = worldStatus(state, w.index);
    const t = m.time;
    const hover = m.hover === w.index || m.selected === w.index;
    const x = Math.round(p.x), y = Math.round(p.y);
    if (st === 'dark') {
      const sz = lv === 'galaxy' ? 1 : 2;
      ui.rect(x - (sz >> 1), y - (sz >> 1), sz, sz, hover ? '#c3c0ce' : '#5b6378', hover ? 1 : 0.8);
      if (w.lighthouse) ctx.drawImage(lighthouseGlyph(false), x + 3, y - 9);
      if (hover) this.ring(ui, x, y, 5, '#ffe2a8', 1);
      return;
    }
    const d = this.iconSize(w) + (hover ? 2 : 0);
    if (st === 'restored') {
      const gl = glowDisc('#ffd27a', 10 + d);
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 2 + w.index);
      ctx.drawImage(gl, x - gl.width / 2, y - gl.height / 2);
      ctx.globalAlpha = 1;
    }
    const icon = planetIcon(w.biome, d, w.seed, false);
    ctx.globalAlpha = mist ? m.mistFade < 1 ? 1 - m.mistFade : 1 : 1;
    ctx.drawImage(icon, Math.round(x - icon.width / 2), Math.round(y - icon.height / 2));
    ctx.globalAlpha = 1;
    // markers
    const kind = m.targets.get(w.index);
    if (kind === 'lane') this.ring(ui, x, y, d / 2 + 3, '#6fe6ff', 0.6 + 0.4 * Math.sin(t * 4));
    else if (kind === 'relay') this.diamond(ui, x, y, d / 2 + 4, '#ffd27a', 0.6 + 0.4 * Math.sin(t * 4));
    else if (kind === 'command') {
      const r = d / 2 + 3 + ((t * 6) % 6);
      this.ring(ui, x, y, r, '#ffb85c', 1 - ((t * 6) % 6) / 6);
      this.ring(ui, x, y, d / 2 + 3, '#ffb85c', 1);
    }
    if (state.galaxy.navLocked && state.galaxy.assigned === w.index && !kind) {
      this.ring(ui, x, y, d / 2 + 3 + ((t * 5) % 7), '#ffb85c', 1 - ((t * 5) % 7) / 7);
    }
    if (hover) this.ring(ui, x, y, d / 2 + 6, '#ffe2a8', 1);
    if (w.lighthouse || LIGHTHOUSES.includes(w.index)) {
      const lit = state.story.lighthousesRestored.includes(w.index) || st === 'restored';
      ctx.drawImage(lighthouseGlyph(lit), x + Math.ceil(d / 2) + 1, y - 9);
    }
    if (w.index === WORLD.CANTOR && quietOpen(state)) {
      const eg = eyeGlyph();
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 2);
      ctx.drawImage(eg, x - 4, y - Math.ceil(d / 2) - 9);
      ctx.globalAlpha = 1;
    }
    if (w.hasFragment && lv !== 'galaxy') {
      const fg = fragmentGlyph();
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 5 + w.index);
      ctx.drawImage(fg, x - Math.ceil(d / 2) - 4, y - Math.ceil(d / 2) - 2);
      ctx.globalAlpha = 1;
    }
  }

  private drawLabels(ui: UI, state: GameState, m: MapMarks, lv: ZoomLevel): void {
    const g = getGalaxy(state.galaxy.seed);
    const shown = new Set<number>();
    const want = (i: number) => {
      const w = g[i];
      if (!w) return;
      if (inMist(state, w) && m.mistFade <= 0) return;
      shown.add(i);
    };
    want(state.galaxy.current);
    if (m.hover !== null) want(m.hover);
    if (m.selected !== null) want(m.selected);
    for (const w of g) {
      const st = worldStatus(state, w.index);
      if (w.special && (st !== 'dark' || w.lighthouse)) want(w.index);
      if (lv !== 'galaxy' && (m.targets.has(w.index) || st === 'restored')) want(w.index);
      if (lv === 'region' && st !== 'dark') want(w.index);
    }
    const sqLv = squadLevel(state);
    for (const i of shown) {
      const w = g[i]!;
      const p = this.toScreen(w.x, w.y);
      if (p.x < -40 || p.x > this.W + 40 || p.y < -10 || p.y > this.H + 10) continue;
      const st = worldStatus(state, i);
      const name = st === 'dark' && !w.lighthouse ? w.designation : w.name;
      const hot = i === m.hover || i === m.selected;
      const col = hot ? '#ffe2a8' : i === state.galaxy.current ? '#c8f8ff' : st === 'restored' ? '#ffd27a' : st === 'dark' ? '#7a849c' : '#d6dde9';
      const d = this.iconSize(w);
      ui.text(name, Math.round(p.x), Math.round(p.y + d / 2 + 3), { font: 'small', align: 'center', color: col, shadow: true, alpha: hot ? 1 : 0.9 });
      if (st !== 'dark' && i !== 0) {
        // threat tag: a colored pip before the name (comfortable / risky / deadly against the squad's level)
        const tc = THREAT_COLOR[threatTag(sqLv, worldThreat(w).band)];
        const nx = Math.round(p.x - ui.measure(name, 'small') / 2 - 6);
        ui.rect(nx - 1, Math.round(p.y + d / 2 + 3), 5, 5, '#05060b', 0.7);
        ui.rect(nx, Math.round(p.y + d / 2 + 4), 3, 3, tc, 1);
      }
      const kind = m.targets.get(i);
      if (kind && lv !== 'galaxy') {
        const tag = kind === 'relay' ? 'RELAY 1' : '1';
        ui.text(`${tag}`, Math.round(p.x + d / 2 + 4), Math.round(p.y - 3), { font: 'small', color: kind === 'relay' ? '#ffd27a' : '#6fe6ff', shadow: true });
      }
    }
  }

  private ring(ui: UI, x: number, y: number, r: number, color: string, alpha: number): void {
    const ctx = ui.ctx;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x + 0.5, y + 0.5, Math.max(1, r), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private diamond(ui: UI, x: number, y: number, r: number, color: string, alpha: number): void {
    const ctx = ui.ctx;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.beginPath();
    ctx.moveTo(x + 0.5, y - r + 0.5);
    ctx.lineTo(x + r + 0.5, y + 0.5);
    ctx.lineTo(x + 0.5, y + r + 0.5);
    ctx.lineTo(x - r + 0.5, y + 0.5);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
}
