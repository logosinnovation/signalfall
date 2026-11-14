// Engagement backdrops: side-on standoff. Sky band on top, horizon at ~58% of the height, a calm ground strip below
// (the command bar covers the bottom ~20%, robots stand around the horizon+10%). Low contrast on purpose.
import type { PixelImage } from '../../contracts/art';
import { type Color, type RGBA, createImage, fbm, gradientRect, hash2, mix, plot, rect } from '../lib/index';
import { SPECS, type Spec, horizonY } from './backdropSpecs';
import { drawFar, drawSkyDecor, drawGroundDecor, drawSpecial } from './backdropDecor';

const cache = new Map<string, PixelImage>();

/** Ramp of n shades between colors (dark to light), linear in sRGB via mix. */
export function shades(cols: readonly Color[], n: number): RGBA[] {
  const out: RGBA[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * (cols.length - 1), k = Math.min(cols.length - 2, Math.floor(t));
    out.push(mix(cols[k]!, cols[k + 1]!, t - k));
  }
  return out;
}


function ground(img: PixelImage, s: Spec, seed: number): void {
  const w = img.w, h = img.h, hy = horizonY(h), r = shades(s.ground, 6);
  for (let y = hy; y < h; y++) {
    const depth = (y - hy) / Math.max(1, h - hy); // 0 far .. 1 near
    for (let x = 0; x < w; x++) {
      const n = fbm(x * (0.35 + depth * 0.5), y * 1.4, seed, 9, 3);
      const t = 0.62 - depth * 0.42 + (n - 0.5) * 0.5 + (hash2(x, y, seed) - 0.5) * 0.07;
      const i = Math.max(0, Math.min(5, Math.round(t * 5)));
      plot(img, x, y, r[i]!);
    }
  }
  // atmosphere haze at the far edge, then a crisp contact line
  for (let k = 0; k < 4; k++) rect(img, 0, hy + k, w, 1, mix(s.far, s.ground[1]!, 0.25 + k * 0.12));
  rect(img, 0, hy, w, 1, mix(s.far, s.ground[2]!, 0.4));
}

function sky(img: PixelImage, s: Spec): void {
  const hy = horizonY(img.h);
  const r = shades(s.sky, 9);
  gradientRect(img, 0, 0, img.w, hy + 1, r, { from: 0, to: 1, dither: 0.3 });
}

/** The side-on standoff backdrop for `id` (a Biome, 'ship', 'nova', 'cantor' or 'sim'). Cached. Unknown ids fall back to barren. */
export function backdrop(id: string, w: number, h: number): PixelImage {
  w = Math.max(32, Math.round(w)); h = Math.max(24, Math.round(h));
  const key = id + '|' + w + 'x' + h;
  const hit = cache.get(key);
  if (hit) return hit;
  const spec = SPECS[id] ?? SPECS['barren']!;
  const seed = spec.seed;
  const img = createImage(w, h);
  sky(img, spec);
  drawSkyDecor(img, spec, seed);
  drawFar(img, spec, seed);
  ground(img, spec, seed + 7);
  drawGroundDecor(img, spec, seed + 11);
  drawSpecial(img, id, spec, seed + 13);
  cache.set(key, img);
  return img;
}

export const BACKDROP_IDS: readonly string[] = Object.keys(SPECS);
export function clearBackdropCache(): void { cache.clear(); }
export { horizonY };
