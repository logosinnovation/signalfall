// Shaded primitives for mutation parts. Light comes from the upper-left; glow pixels also write the emissive mask.

import type { PixelImage } from '../../contracts/art';
import { type RGBA, alpha, createImage, getPixel, polygon, setPixel } from '../lib/index';
import type { Layer } from './kit';

/** Write one pixel (visible + emissive). */
export function px(L: Layer, x: number, y: number, c: RGBA, glow = false): void {
  x = Math.floor(x); y = Math.floor(y);
  if (x < 0 || y < 0 || x >= L.img.w || y >= L.img.h) return;
  setPixel(L.img, x, y, c);
  setPixel(L.em, x, y, glow ? c : 0);
}
/** Write a pixel only where the layer is still empty. */
export function pxUnder(L: Layer, x: number, y: number, c: RGBA, glow = false): void {
  if (x < 0 || y < 0 || x >= L.img.w || y >= L.img.h) return;
  if (alpha(getPixel(L.img, Math.floor(x), Math.floor(y))) === 0) px(L, x, y, c, glow);
}
export const has = (L: Layer, x: number, y: number): boolean => alpha(getPixel(L.img, x, y)) > 0;

export function ln(L: Layer, x0: number, y0: number, x1: number, y1: number, c: RGBA, glow = false): void {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (let n = 0; n < 400; n++) {
    px(L, x0, y0, c, glow);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

/** Tapered capsule from a to b (full widths wa, wb), lit on the upper-left side. r = 5-shade ramp. */
export function taper(L: Layer, ax: number, ay: number, bx: number, by: number, wa: number, wb: number, r: readonly RGBA[], glow = false): void {
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
  let nx = -uy, ny = ux;
  if (-nx - ny < 0) { nx = -nx; ny = -ny; }
  const m = Math.max(wa, wb) / 2 + 1;
  const x0 = Math.floor(Math.min(ax, bx) - m), x1 = Math.ceil(Math.max(ax, bx) + m);
  const y0 = Math.floor(Math.min(ay, by) - m), y1 = Math.ceil(Math.max(ay, by) + m);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const rx = x - ax, ry = y - ay;
    const t = (rx * ux + ry * uy) / len;
    if (t < -0.02 || t > 1.02) continue;
    const s = rx * nx + ry * ny;
    const half = Math.max(0.5, (wa + (wb - wa) * Math.min(1, Math.max(0, t))) / 2);
    if (Math.abs(s) > half) continue;
    const q = s / half; // +1 toward the light
    let i = q > 0.5 ? 3 : q > -0.25 ? 2 : 1;
    if (half <= 1) i = q >= 0 ? 3 : 2;
    if (q > 0.5 && t > 0.8 && half > 1.4) i = 4;
    px(L, x, y, r[Math.min(r.length - 1, i)]!, glow);
  }
}
/** Curve through points with per-point widths. */
export function chain(L: Layer, pts: readonly (readonly [number, number])[], ws: readonly number[], r: readonly RGBA[], glow = false): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    taper(L, pts[i]![0], pts[i]![1], pts[i + 1]![0], pts[i + 1]![1], ws[i] ?? 1, ws[i + 1] ?? 1, r, glow);
  }
}

/** Shaded ball / ellipse. */
export function ball(L: Layer, cx: number, cy: number, rx: number, ry: number, r: readonly RGBA[], glow = false): void {
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
    const nx = (x + 0.5 - cx - 0.5) / (rx + 0.5), ny = (y + 0.5 - cy - 0.5) / (ry + 0.5), d = nx * nx + ny * ny;
    if (d > 1) continue;
    const z = Math.sqrt(1 - d), lam = z * 0.62 - nx * 0.5 - ny * 0.6;
    px(L, x, y, r[Math.min(r.length - 1, lam > 0.78 ? 4 : lam > 0.42 ? 3 : lam > 0.05 ? 2 : 1)]!, glow);
  }
}

/** Bevel-shaded polygon: lit top/left edges, dark bottom/right edges. */
export function poly(L: Layer, pts: readonly (readonly [number, number])[], r: readonly RGBA[], glow = false): void {
  const mask = createImage(L.img.w, L.img.h);
  polygon(mask, pts, 0xffffffff);
  const on = (x: number, y: number): boolean => alpha(getPixel(mask, x, y)) > 0;
  for (let y = 0; y < mask.h; y++) for (let x = 0; x < mask.w; x++) {
    if (!on(x, y)) continue;
    const lit = !on(x - 1, y) || !on(x, y - 1), dark = !on(x + 1, y) || !on(x, y + 1);
    px(L, x, y, r[lit && !dark ? 3 : dark && !lit ? 1 : 2]!, glow);
  }
}
/** Flat polygon in one color. */
export function flat(L: Layer, pts: readonly (readonly [number, number])[], c: RGBA, glow = false): void {
  const mask = createImage(L.img.w, L.img.h);
  polygon(mask, pts, 0xffffffff);
  for (let y = 0; y < mask.h; y++) for (let x = 0; x < mask.w; x++) if (alpha(getPixel(mask, x, y)) > 0) px(L, x, y, c, glow);
}

/** Faceted crystal shard standing on (bx, by): tip leans by `lean`. Left facet light, right facet dark. */
export function shard(L: Layer, bx: number, by: number, w: number, h: number, lean: number, r: readonly RGBA[], glow = false): void {
  const tx = bx + lean, ty = by - h, hw = w / 2;
  poly(L, [[bx - hw, by], [tx, ty], [bx, by]], [r[0]!, r[2]!, r[3]!, r[4]!, r[4]!], glow);
  poly(L, [[bx, by], [tx, ty], [bx + hw, by]], [r[0]!, r[1]!, r[1]!, r[2]!, r[2]!], glow);
  if (h >= 5) px(L, bx - 0.5 + lean * 0.3, by - h * 0.55, r[4]!, glow);
}
export type { PixelImage };

import { type PartCtx, type Layer as LayerT, type Pt, bySize, topPt } from './kit';

/** Layer a "behind the head" part uses: back in the front view, front otherwise. */
export const rear = (c: PartCtx): LayerT => (c.view === 'down' ? c.back : c.front);
/** Points spread along the top edge: symmetric in front/back views, back-to-front in profile. */
export function topRow(c: PartCtx, n: number, sink = 1): { p: Pt; u: number; k: number }[] {
  const out: { p: Pt; u: number; k: number }[] = [];
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 0.5 : i / (n - 1);
    const u = c.view === 'right' ? -0.85 + k * 1.25 : -0.78 + k * 1.56;
    out.push({ p: topPt(c, u, sink), u, k });
  }
  return out;
}
export const size4 = bySize;
export type { Pt };
