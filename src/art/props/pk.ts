// Prop toolkit: shape helpers shared by the props folder.

import { PAL, setPixel, hash2, fbm, lambert, plot, hline, vline, rect, shadeCylinder, shadeBox, type Color } from '../lib/index';
import { type Img, GRASS, GRASS_T, WOOD, CONC, SAND, SLATE } from '../env/kit';

export { GRASS, GRASS_T, WOOD, CONC, SAND, SLATE };
export const ST = PAL.steel;
export const CY = PAL.cyan;
export const AM = PAL.amber;
export const OR = PAL.orange;
export const RD = PAL.red;
export const VI = PAL.violet;
export const OL = PAL.olive;
export const INK = PAL.ink;
export const W = ['#5d6378', '#8890a6', '#b9c1d3', '#dde3ee', '#f2f5fb'] as const;
export const ROCK = ['#2f2a38', '#4a4250', '#6c6068', '#8d7f82', '#aea094', '#cfc2b0'] as const;

export interface Sphere { cx: number; cy: number; rx: number; ry: number; rz?: number }
export interface BlobOpts {
  seed?: number;
  /** Surface texture noise strength (leafy = 0.25, rock = 0.08). */
  noise?: number;
  /** Clump noise cell size in px (0 = none). */
  clump?: number;
  ambient?: number;
  minIndex?: number;
  maxIndex?: number;
  /** Slope gain; larger = rounder shading. */
  gain?: number;
  dither?: number;
}

/**
 * Shade a union of ellipsoids as one lit surface (upper-left light): trees, bushes, rocks, cloud-like forms.
 * Height field = max over the spheres; normals come from its gradient, so overlapping lobes read as one mass.
 */
export function blob(img: Img, spheres: readonly Sphere[], r: readonly Color[], o: BlobOpts = {}): void {
  const x0 = Math.floor(Math.min(...spheres.map((s) => s.cx - s.rx))) - 1;
  const x1 = Math.ceil(Math.max(...spheres.map((s) => s.cx + s.rx))) + 1;
  const y0 = Math.floor(Math.min(...spheres.map((s) => s.cy - s.ry))) - 1;
  const y1 = Math.ceil(Math.max(...spheres.map((s) => s.cy + s.ry))) + 1;
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const H = new Float32Array(w * h).fill(-1);
  for (const s of spheres) {
    const rz = s.rz ?? (s.rx + s.ry) / 2;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const u = (x + 0.5 - s.cx) / s.rx, v = (y + 0.5 - s.cy) / s.ry, d = u * u + v * v;
      if (d >= 1) continue;
      const z = Math.sqrt(1 - d) * rz;
      const i = (y - y0) * w + (x - x0);
      if (z > H[i]!) H[i] = z;
    }
  }
  const at = (x: number, y: number): number => (x < x0 || x > x1 || y < y0 || y > y1 ? 0 : Math.max(0, H[(y - y0) * w + (x - x0)]!));
  const lo = o.minIndex ?? 0, hi = o.maxIndex ?? r.length - 1, n = hi - lo + 1;
  const amb = o.ambient ?? 0.2, seed = o.seed ?? 1, g = o.gain ?? 0.55;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (H[(y - y0) * w + (x - x0)]! < 0) continue;
    const dx = (at(x + 1, y) - at(x - 1, y)) * 0.5 * g, dy = (at(x, y + 1) - at(x, y - 1)) * 0.5 * g;
    let lit = lambert(-dx, -dy, 1);
    if (o.noise) lit += (hash2(x, y, seed) - 0.5) * o.noise;
    if (o.clump) lit += (fbm(x, y, seed + 3, o.clump, 2) - 0.5) * (o.noise ?? 0.2) * 1.6;
    const t = Math.max(0, Math.min(1, amb + (1 - amb) * lit));
    const v = t * n;
    let i = Math.min(n - 1, Math.floor(v));
    const f = v - Math.floor(v);
    if ((o.dither ?? 0.25) > 0 && f > 0.7 && i + 1 < n && hash2(x, y, seed + 9) < (f - 0.7) * (o.dither ?? 0.25) * 3) i += 1;
    plot(img, x, y, r[lo + i]!);
  }
}

/** Vertical pole shaded as a cylinder. */
export function pole(img: Img, x: number, y0: number, y1: number, w: number, r: readonly Color[], minI = 1): void {
  shadeCylinder(img, x, y0, w, y1 - y0 + 1, r, { minIndex: minI, ambient: 0.28 });
}

/** Three-quarter box (top face + front) lit from the upper-left. */
export function box(img: Img, x: number, y: number, w: number, h: number, top: number, r: readonly Color[]): void {
  shadeBox(img, x, y, w, h, top, r);
}

/** Simple rivet / bolt pixel pair. */
export function bolt(img: Img, x: number, y: number, hi: Color = ST[4]!, lo: Color = ST[0]!): void {
  setPixel(img, x, y, hi); setPixel(img, x + 1, y + 1, lo);
}

/** Bevelled rect: lit top/left, shaded bottom/right. */
export function plate(img: Img, x: number, y: number, w: number, h: number, r: readonly Color[], i: number): void {
  rect(img, x, y, w, h, r[i]!);
  hline(img, x, x + w - 1, y, r[Math.min(r.length - 1, i + 1)]!);
  vline(img, x, y, y + h - 1, r[Math.min(r.length - 1, i + 1)]!);
  hline(img, x, x + w - 1, y + h - 1, r[Math.max(0, i - 1)]!);
  vline(img, x + w - 1, y, y + h - 1, r[Math.max(0, i - 1)]!);
}

/** Tiny soft ground contact: darkens nothing (the engine casts shadows) but keeps API for future use. */
export const noop = (): void => undefined;
