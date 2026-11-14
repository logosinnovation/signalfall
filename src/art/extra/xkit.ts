// Shared helpers for the extra art folder (hull shading, ring and lamp parts).

import type { PixelImage } from '../../contracts/art';
import { PAL, RampSet, bayer, hash2, plot, type Color } from '../lib/index';

export type Img = PixelImage;
export const ST = PAL.steel;
export const CY = PAL.cyan;
export const AM = PAL.amber;
export const RD = PAL.red;
export const GN = PAL.green;
export const NV = ['#0e1330', '#18204a', '#263372', '#3a4c98', '#566bb8', '#8296d6'] as const;
export const STEEL_SET = new RampSet([PAL.steel, PAL.cyan, PAL.amber, PAL.red, PAL.green, NV, PAL.ink, PAL.violet, PAL.magenta]);

/**
 * Shade one column span like a cylinder lit from above-left: `r` runs darkest to lightest.
 * Band edges get a touch of ordered dither so long hulls do not band like a gradient.
 */
export function tubeCol(img: Img, x: number, y0: number, y1: number, r: readonly Color[], leftBias = 0): void {
  const n = r.length, span = y1 - y0 + 1;
  for (let y = y0; y <= y1; y++) {
    const t = (y - y0 + 0.5) / span + leftBias * 0.1;
    const bands = [0.12, 0.34, 0.6, 0.84];
    let i = n - 1;
    for (let k = 0; k < bands.length; k++) {
      if (t < bands[k]! + (bayer(x, y, 4) - 0.5) * 0.07) { i = n - 1 - k; break; }
      i = n - 2 - k;
    }
    plot(img, x, y, r[Math.max(0, Math.min(n - 1, i))]!);
  }
}

/** A tube whose top and bottom edges follow `top(x)` and `bot(x)`; returns nothing, paints into img. */
export function tube(img: Img, x0: number, x1: number, top: (x: number) => number, bot: (x: number) => number, r: readonly Color[]): void {
  for (let x = x0; x <= x1; x++) {
    const lean = 1 - (x - x0) / Math.max(1, x1 - x0);
    tubeCol(img, x, Math.round(top(x)), Math.round(bot(x)), r, lean);
  }
}

/** Deterministic window light: 1 when lit. */
export function lit(x: number, y: number, seed: number, density = 0.7): boolean {
  return hash2(x, y, seed) < density;
}
