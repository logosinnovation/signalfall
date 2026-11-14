// Drawing primitives on PixelImage. All coordinates are integer pixels, row 0 at the top.
// Every primitive takes an optional PlotMode:
//   'normal' — overwrite (default)
//   'clip'   — only paint over already-opaque pixels (shade inside a shape)
//   'empty'  — only paint into transparent pixels (draw behind)

import type { PixelImage } from '../../contracts/art';
import { type Color, type RGBA, col, alpha } from './color';
import { getPixel, setPixel, inBounds } from './image';
import { hash2 } from './rng';

export type PlotMode = 'normal' | 'clip' | 'empty';

export function plot(img: PixelImage, x: number, y: number, c: Color, mode: PlotMode = 'normal'): void {
  x = Math.floor(x); y = Math.floor(y);
  if (!inBounds(img, x, y)) return;
  if (mode !== 'normal') {
    const a = alpha(getPixel(img, x, y));
    if (mode === 'clip' && a === 0) return;
    if (mode === 'empty' && a !== 0) return;
  }
  setPixel(img, x, y, c);
}

export function rect(img: PixelImage, x: number, y: number, w: number, h: number, c: Color, mode: PlotMode = 'normal'): void {
  const v = col(c);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) plot(img, x + i, y + j, v, mode);
}

export function rectOutline(img: PixelImage, x: number, y: number, w: number, h: number, c: Color, mode: PlotMode = 'normal'): void {
  hline(img, x, x + w - 1, y, c, mode);
  hline(img, x, x + w - 1, y + h - 1, c, mode);
  vline(img, x, y, y + h - 1, c, mode);
  vline(img, x + w - 1, y, y + h - 1, c, mode);
}

export function hline(img: PixelImage, x0: number, x1: number, y: number, c: Color, mode: PlotMode = 'normal'): void {
  const a = Math.min(x0, x1), b = Math.max(x0, x1);
  for (let x = a; x <= b; x++) plot(img, x, y, c, mode);
}

export function vline(img: PixelImage, x: number, y0: number, y1: number, c: Color, mode: PlotMode = 'normal'): void {
  const a = Math.min(y0, y1), b = Math.max(y0, y1);
  for (let y = a; y <= b; y++) plot(img, x, y, c, mode);
}

/** Bresenham line (pixel-perfect, no doubled corners). */
export function line(img: PixelImage, x0: number, y0: number, x1: number, y1: number, c: Color, mode: PlotMode = 'normal'): void {
  x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    plot(img, x0, y0, c, mode);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

/**
 * Filled ellipse. Center may be fractional: use cx = 7.5 for a shape centered
 * in a 16-px-wide box (pixels 0..15), cx = 8 for odd-width shapes.
 */
export function ellipse(img: PixelImage, cx: number, cy: number, rx: number, ry: number, c: Color, mode: PlotMode = 'normal'): void {
  const v = col(c);
  const x0 = Math.floor(cx - rx - 1), x1 = Math.ceil(cx + rx + 1);
  const y0 = Math.floor(cy - ry - 1), y1 = Math.ceil(cy + ry + 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const nx = (x + 0.5 - (cx + 0.5)) / (rx + 0.5), ny = (y + 0.5 - (cy + 0.5)) / (ry + 0.5);
    if (nx * nx + ny * ny <= 1) plot(img, x, y, v, mode);
  }
}

export function circle(img: PixelImage, cx: number, cy: number, r: number, c: Color, mode: PlotMode = 'normal'): void {
  ellipse(img, cx, cy, r, r, c, mode);
}

/** 1-px ellipse outline (the inside border of the filled ellipse of the same params). */
export function ellipseOutline(img: PixelImage, cx: number, cy: number, rx: number, ry: number, c: Color, mode: PlotMode = 'normal'): void {
  const inside = (x: number, y: number): boolean => {
    const nx = (x + 0.5 - (cx + 0.5)) / (rx + 0.5), ny = (y + 0.5 - (cy + 0.5)) / (ry + 0.5);
    return nx * nx + ny * ny <= 1;
  };
  const x0 = Math.floor(cx - rx - 1), x1 = Math.ceil(cx + rx + 1);
  const y0 = Math.floor(cy - ry - 1), y1 = Math.ceil(cy + ry + 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!inside(x, y)) continue;
    if (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)) plot(img, x, y, c, mode);
  }
}

export function circleOutline(img: PixelImage, cx: number, cy: number, r: number, c: Color, mode: PlotMode = 'normal'): void {
  ellipseOutline(img, cx, cy, r, r, c, mode);
}

/** Scanline polygon fill (even-odd), points as [x, y] pairs in pixel-center space. */
export function polygon(img: PixelImage, pts: readonly (readonly [number, number])[], c: Color, mode: PlotMode = 'normal'): void {
  if (pts.length < 3) return;
  const v = col(c);
  let ymin = Infinity, ymax = -Infinity;
  for (const p of pts) { ymin = Math.min(ymin, p[1]); ymax = Math.max(ymax, p[1]); }
  for (let y = Math.floor(ymin); y <= Math.ceil(ymax); y++) {
    const yc = y; // pixel-center space: pixel row y is sampled at its center
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
      if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) {
        xs.push(a[0] + ((yc - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.ceil(xs[k]! - 0.0001); x <= Math.floor(xs[k + 1]! + 0.0001); x++) plot(img, x, y, v, mode);
    }
  }
  // Edges too, so thin polygons never vanish.
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
    line(img, Math.round(a[0]), Math.round(a[1]), Math.round(b[0]), Math.round(b[1]), v, mode);
  }
}

/** 4-connected flood fill of the region matching the color at (x, y). */
export function floodFill(img: PixelImage, x: number, y: number, c: Color): void {
  if (!inBounds(img, x, y)) return;
  const target = getPixel(img, x, y), v = col(c);
  if (target === v) return;
  const stack: number[] = [x, y];
  while (stack.length) {
    const py = stack.pop()!, px = stack.pop()!;
    if (!inBounds(img, px, py) || getPixel(img, px, py) !== target) continue;
    setPixel(img, px, py, v);
    stack.push(px + 1, py, px - 1, py, px, py + 1, px, py - 1);
  }
}

// ---------------------------------------------------------------- stamps (ASCII pixel maps)

/**
 * Stamp a hand-authored pixel map. Each string is a row; each char maps through
 * `key` to a color. '.' and ' ' are transparent (skipped) unless present in key.
 *   stamp(img, ['.ab.', 'abba'], 3, 4, { a: PAL.steel[1], b: PAL.steel[3] })
 */
export function stamp(
  img: PixelImage, rows: readonly string[], x: number, y: number,
  key: Readonly<Record<string, Color>>, o: { flipX?: boolean; mode?: PlotMode } = {},
): void {
  for (let j = 0; j < rows.length; j++) {
    const row = rows[j]!;
    for (let i = 0; i < row.length; i++) {
      const ch = row[i]!;
      const c = key[ch];
      if (c === undefined) continue;
      const px = o.flipX ? x + row.length - 1 - i : x + i;
      plot(img, px, y + j, c, o.mode ?? 'normal');
    }
  }
}

// ---------------------------------------------------------------- dithering

const BAYER2 = [0, 2, 3, 1];
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const BAYER8 = (() => {
  const m: number[] = new Array(64);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const q = BAYER4[(y & 3) * 4 + (x & 3)]!, b = BAYER2[(y >> 2) * 2 + (x >> 2)]!;
    m[y * 8 + x] = q * 4 + b;
  }
  return m;
})();

/** Ordered-dither threshold in [0, 1) for pixel (x, y). n = 2, 4 or 8. */
export function bayer(x: number, y: number, n: 2 | 4 | 8 = 4): number {
  const xi = ((x % n) + n) % n, yi = ((y % n) + n) % n;
  if (n === 2) return (BAYER2[yi * 2 + xi]! + 0.5) / 4;
  if (n === 8) return (BAYER8[yi * 8 + xi]! + 0.5) / 64;
  return (BAYER4[yi * 4 + xi]! + 0.5) / 16;
}

/** True if a pixel should take the "b" color when mixing a→b at proportion t. */
export function ditherPick(x: number, y: number, t: number, n: 2 | 4 | 8 = 4): boolean {
  return t > bayer(x, y, n);
}

/** Fill a rect with an ordered dither between a and b (t = share of b, 0..1). */
export function ditherRect(img: PixelImage, x: number, y: number, w: number, h: number, a: Color, b: Color, t: number, mode: PlotMode = 'normal', n: 2 | 4 | 8 = 4): void {
  const ca = col(a), cb = col(b);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    plot(img, x + i, y + j, ditherPick(x + i, y + j, t, n) ? cb : ca, mode);
  }
}

/** Checkerboard 50% pattern helper. */
export function checker(x: number, y: number): boolean {
  return ((x + y) & 1) === 0;
}

// ---------------------------------------------------------------- noise

const smooth = (t: number): number => t * t * (3 - 2 * t);

/**
 * Seeded value noise in [0, 1). `cell` is the lattice spacing in pixels.
 * If `period` (in pixels, a multiple of cell) is given, the noise wraps so
 * textures tile seamlessly: use period = texture size.
 */
export function valueNoise(x: number, y: number, seed: number, cell = 4, period?: number): number {
  const gx = x / cell, gy = y / cell;
  const ix = Math.floor(gx), iy = Math.floor(gy);
  const fx = smooth(gx - ix), fy = smooth(gy - iy);
  const p = period ? Math.max(1, Math.round(period / cell)) : 0;
  const w = (v: number): number => (p ? ((v % p) + p) % p : v);
  const a = hash2(w(ix), w(iy), seed), b = hash2(w(ix + 1), w(iy), seed);
  const c = hash2(w(ix), w(iy + 1), seed), d = hash2(w(ix + 1), w(iy + 1), seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** Fractal (octave) value noise in [0, 1). Periodic if `period` is set. */
export function fbm(x: number, y: number, seed: number, cell = 8, octaves = 3, period?: number): number {
  let sum = 0, amp = 1, norm = 0, c = cell;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise(x, y, seed + o * 1013, c, period) * amp;
    norm += amp; amp *= 0.5; c = Math.max(1, c / 2);
  }
  return sum / norm;
}

// ---------------------------------------------------------------- ramps / gradients

/**
 * Quantize t (0..1) to a ramp index, with optional ordered dithering at band
 * edges (`ditherWidth` = fraction of a band that gets dithered, 0 = hard bands).
 */
export function rampIndex(t: number, n: number, x: number, y: number, ditherWidth = 0, bn: 2 | 4 | 8 = 4): number {
  const v = Math.max(0, Math.min(0.99999, t)) * n;
  let i = Math.floor(v);
  if (ditherWidth > 0) {
    const f = v - i;
    const lo = 0.5 - ditherWidth / 2, hi = 0.5 + ditherWidth / 2;
    if (f > lo && f < hi && i + 1 < n && ditherPick(x, y, (f - lo) / (hi - lo), bn)) i += 1;
  }
  return Math.max(0, Math.min(n - 1, i));
}

export function rampAt(r: readonly Color[], t: number, x = 0, y = 0, ditherWidth = 0): RGBA {
  return col(r[rampIndex(t, r.length, x, y, ditherWidth)]!);
}

export interface GradientOpts {
  /** 'v' = top→bottom (default), 'h' = left→right. */
  dir?: 'v' | 'h';
  /** t at the start and end of the rect (default 1 → 0: light at top/left). */
  from?: number;
  to?: number;
  /** Fraction of each band boundary that gets dithered (0 = none, 0.5 = soft). */
  dither?: number;
  mode?: PlotMode;
}

/** Gradient quantized to a ramp (darkest→lightest). Default: light at top. */
export function gradientRect(img: PixelImage, x: number, y: number, w: number, h: number, r: readonly Color[], o: GradientOpts = {}): void {
  const from = o.from ?? 1, to = o.to ?? 0, dir = o.dir ?? 'v';
  const len = dir === 'v' ? h : w;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = dir === 'v' ? j : i;
    const t = from + (to - from) * (len <= 1 ? 0 : k / (len - 1));
    plot(img, x + i, y + j, rampAt(r, t, x + i, y + j, o.dither ?? 0), o.mode ?? 'normal');
  }
}
