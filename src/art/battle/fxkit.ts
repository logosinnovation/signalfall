// FX toolkit: frame builder and radial/ray/ring primitives. Colors come from PAL ramps (dark to light, 5 shades).
import type { PixelImage } from '../../contracts/art';
import { type Color, PAL, createImage, hash2, plot } from '../lib/index';
import { registerFx, type BattleFx } from './fxreg';

export type Ramp = readonly Color[];
export const WHITE = '#f6fbff';
export const R = {
  kin: PAL.amber, therm: PAL.orange, cryo: PAL.cyan, ion: PAL.violet, sig: PAL.magenta,
  red: PAL.red, green: PAL.green, steel: PAL.steel, amber: PAL.amber,
};
/** Ramp pick, u 0 (darkest) .. 1 (lightest). */
export const pick = (r: Ramp, u: number): Color => r[Math.max(0, Math.min(r.length - 1, Math.round(u * (r.length - 1))))]!;
export const ease = (t: number): number => 1 - (1 - t) * (1 - t);
export const clamp01 = (t: number): number => Math.max(0, Math.min(1, t));
export const rnd = (a: number, b: number, s: number): number => hash2(a, b, s);

export type FxDraw = (g: PixelImage, k: number, t: number, n: number) => void;
/** Define an effect: n frames of size w x h, drawn by fn(image, frameIndex, t 0..1, n). */
export function defFx(id: string, n: number, fps: number, w: number, h: number, ax: number, ay: number, fn: FxDraw): void {
  registerFx(id, (): BattleFx => {
    const frames: PixelImage[] = [];
    for (let k = 0; k < n; k++) { const g = createImage(w, h); fn(g, k, n === 1 ? 0 : k / (n - 1), n); frames.push(g); }
    return { frames, fps, ax, ay };
  });
}

/** Shaded disc: hot center to dark rim. */
export function disc(g: PixelImage, cx: number, cy: number, r: number, ramp: Ramp, hot = 1, lo = 0.15): void {
  for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
    const d = Math.hypot(x - cx, y - cy);
    if (d > r) continue;
    plot(g, x, y, pick(ramp, lo + (hot - lo) * (1 - d / Math.max(0.5, r))));
  }
}
/** Ring (annulus) of thickness th. u0..u1 ramp range across the thickness (outer to inner). */
export function ring(g: PixelImage, cx: number, cy: number, r: number, th: number, ramp: Ramp, uo = 0.3, ui = 1, ry = r): void {
  for (let y = Math.floor(cy - ry - th); y <= Math.ceil(cy + ry + th); y++) for (let x = Math.floor(cx - r - th); x <= Math.ceil(cx + r + th); x++) {
    const d = Math.hypot((x - cx) / r, (y - cy) / ry) * r;
    if (d > r || d < r - th) continue;
    plot(g, x, y, pick(ramp, uo + (ui - uo) * ((r - d) / th)));
  }
}
export function ray(g: PixelImage, cx: number, cy: number, a: number, r0: number, r1: number, c: Color): void {
  const n = Math.ceil(Math.abs(r1 - r0) * 1.5) + 1;
  for (let i = 0; i <= n; i++) { const r = r0 + ((r1 - r0) * i) / n; plot(g, Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), c); }
}
/** Plus-shaped sparkle with a bright center. */
export function spark(g: PixelImage, x: number, y: number, s: number, ramp: Ramp): void {
  plot(g, x, y, WHITE);
  for (let i = 1; i <= s; i++) { const c = pick(ramp, 1 - i / (s + 1) * 0.6); plot(g, x + i, y, c); plot(g, x - i, y, c); plot(g, x, y + i, c); plot(g, x, y - i, c); }
}
export const px = (g: PixelImage, x: number, y: number, c: Color): void => plot(g, Math.round(x), Math.round(y), c);
/** Filled polygon-free diamond. */
export function diamond(g: PixelImage, cx: number, cy: number, rx: number, ry: number, ramp: Ramp, hot = 1): void {
  for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
    const d = Math.abs(x) / rx + Math.abs(y) / ry; if (d > 1) continue;
    plot(g, cx + x, cy + y, pick(ramp, hot * (1 - d * 0.7) - (x + y > 0 ? 0.15 : 0)));
  }
}
