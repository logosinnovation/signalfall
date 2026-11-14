// Shared helpers for biome set A (ocean, ice, magma, gas, desert). Pure TypeScript, no import-time side effects
// beyond constant ramps. Everything here is local to setA; env/kit and props/pk are only imported, never edited.

import type { PixelImage, SpriteSheet, TextureDef } from '../../../contracts/art';
import {
  RampSet, MASTER_RAMPS, createImage, setPixel, getPixel, fbm, hash2, buildSheet, autoOutline, blit, alpha, col,
  type Color,
} from '../../lib/index';
import { heightLight, lambert, bayer } from '../../lib/index';
import { T, ground, paint, grain, wp, wstamp, interior, maskOf, mkImg, tex, type Img } from '../../env/kit';
import { blob, pole, type Sphere } from '../../props/pk';

export { T, ground, paint, grain, wp, wstamp, interior, maskOf, mkImg, tex, blob, pole };
export type { Img, Sphere };

/** Outline ramp set for every setA sprite: master ramps plus each biome ramp registered through mkr(). */
export const RSA = new RampSet(MASTER_RAMPS);
export function mkr<R extends readonly string[]>(r: R): R {
  RSA.add(r);
  return r;
}

/** Clamp-indexed ramp lookup (float index is floored). */
export function at(r: readonly Color[], i: number): Color {
  return r[Math.max(0, Math.min(r.length - 1, Math.floor(i)))]!;
}

export const wrapN = (v: number, n: number): number => ((v % n) + n) % n;

/** Wrapped signed distance on the 16 px torus. */
export function wd(a: number, b: number): number {
  let d = a - b;
  if (d > 8) d -= 16;
  if (d < -8) d += 16;
  return d;
}

/** Periodic fbm helper on the 16 px tile. */
export function nz(x: number, y: number, seed: number, cell = 8, oct = 2): number {
  return fbm(x, y, seed, cell, oct, T);
}

// ---------------------------------------------------------------- sprites

export interface PropCtx { img: Img; em: Img }
export interface SpriteOpts {
  outline?: 'full' | 'selective' | 'none';
  anchorX?: number;
  anchorY?: number;
  hover?: number;
  frames?: number;
  fps?: number;
}

/**
 * Compose a prop sprite on a w x h canvas with a 1 px transparent margin kept for the outline.
 * draw(ctx, frame) works in canvas coordinates (0..w-1, 0..h-1); the sprite is padded by 1 px on every side
 * internally, so draw() should keep content inside (1 .. w-2, 1 .. h-2) only when it wants a margin of its own.
 * Final sheet size is (w+2) x (h+2); the anchor is bottom-centre unless overridden.
 */
export function sprite(id: string, w: number, h: number, draw: (c: PropCtx, f: number) => void, o: SpriteOpts = {}): SpriteSheet {
  const n = o.frames ?? 1;
  const frames: Img[] = [];
  const ems: Img[] = [];
  let anyEm = false;
  for (let f = 0; f < n; f++) {
    const c: PropCtx = { img: createImage(w, h), em: createImage(w, h) };
    draw(c, f);
    const img = createImage(w + 2, h + 2), em = createImage(w + 2, h + 2);
    blit(img, c.img, 1, 1); blit(em, c.em, 1, 1);
    const out = o.outline === 'none' ? img : autoOutline(img, { ramps: RSA, selective: o.outline === 'selective' });
    // an outline pixel is never glow; glow only where the colour layer is opaque
    for (let y = 0; y < em.h; y++) for (let x = 0; x < em.w; x++) {
      if (alpha(getPixel(em, x, y)) > 0) { anyEm = true; if (alpha(getPixel(out, x, y)) === 0) setPixel(em, x, y, 0); }
    }
    frames.push(out); ems.push(em);
  }
  return buildSheet(id, {
    idle_down: { frames, fps: o.fps ?? 3, loop: true, emissive: anyEm ? ems : undefined },
  }, { anchorX: o.anchorX !== undefined ? o.anchorX + 1 : Math.floor((w + 2) / 2), anchorY: o.anchorY !== undefined ? o.anchorY + 1 : h + 2, ...(o.hover !== undefined ? { hover: o.hover } : {}) });
}

/** Colour pixel plus matching glow pixel. */
export function glo(c: PropCtx, x: number, y: number, color: Color, glowColor: Color = color): void {
  setPixel(c.img, x, y, color);
  setPixel(c.em, x, y, glowColor);
}

/** Colour a rectangle and mark it as glow with the same colours. */
export function glowRect(c: PropCtx, x: number, y: number, w: number, h: number, color: Color): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) glo(c, x + i, y + j, color);
}

/** Soft radial gradient ellipse into the glow mask only (for halo-less lamps use sparingly). */
export function emDot(c: PropCtx, x: number, y: number, color: Color): void {
  setPixel(c.em, x, y, color);
}

/** Wrapped-noise based speckle on an existing tile: replace pixels of ramp `r` by a step with probability p. */
export function speckle(img: Img, r: readonly Color[], seed: number, dark: number, light: number, margin = 0): void {
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    if (margin && interior(x, y, img.w, img.h) < 1) continue;
    const c = getPixel(img, x, y);
    const ix = r.findIndex((k) => col(k) === c);
    if (ix < 0) continue;
    const g = hash2(x, y, seed);
    if (g < dark) setPixel(img, x, y, r[Math.max(0, ix - 1)]!);
    else if (g > 1 - light) setPixel(img, x, y, r[Math.min(r.length - 1, ix + 1)]!);
  }
}

export function mkTex(id: string, image: Img, extra: Omit<TextureDef, 'id' | 'image'> = {}): TextureDef {
  return tex(id, image, extra);
}

export type { PixelImage };
export { createImage, setPixel, getPixel };


// ---------------------------------------------------------------- rippled ground (sand, snow drifts, dunes)

export interface RippleOpts {
  r: readonly Color[];
  /** Shared periodic field seed (every variant and family member uses the same one so edges match). */
  seed: number;
  /** Per-variant interior noise seed. */
  vseed?: number;
  mid: number;
  /** Broad tone noise in ramp steps. */
  amp?: number;
  /** Ripple wave vector in whole cycles per 16 px tile, wave height, and warp strength. */
  kx?: number;
  ky?: number;
  wave?: number;
  warp?: number;
  /** Bump height of the noise part of the height field. */
  bump?: number;
  relief?: number;
  gain?: number;
  vamp?: number;
  speck?: number;
  glint?: number;
  dither?: number;
}

const FLAT = lambert(0, 0, 1);

/** Seamless ground with wind ripples: periodic noise bumps plus warped sine ridges, lit from the upper-left. */
export function rippleGround(o: RippleOpts): Img {
  const img = createImage(T, T);
  const kx = o.kx ?? 1, ky = o.ky ?? 2, wave = o.wave ?? 0.5, warp = o.warp ?? 2.4, bump = o.bump ?? 2;
  const hf = (x: number, y: number): number =>
    nz(x, y, o.seed, 8, 2) * bump + Math.sin(((kx * x + ky * y) / 16) * Math.PI * 2 + nz(x, y, o.seed + 7, 8, 2) * warp) * wave;
  const lit = heightLight(T, T, hf, { strength: o.relief ?? 1 });
  const vs = o.vseed ?? o.seed + 5;
  const n = o.r.length;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    let v = o.mid + (lit[y * T + x]! - FLAT) * (o.gain ?? 5) + (nz(x, y, o.seed + 3, 8, 2) - 0.5) * 2 * (o.amp ?? 0.5);
    if (o.vamp) v += (nz(x, y, vs, 8, 2) - 0.5) * 2 * o.vamp * interior(x, y);
    let i = Math.floor(v);
    const f = v - i;
    if (f > 0.62 && bayer(x, y, 4) < ((f - 0.62) / 0.38) * (o.dither ?? 0.4)) i += 1;
    const g = hash2(x, y, vs + 900);
    if (o.speck && g < o.speck) i -= 1;
    else if (o.glint && g > 1 - o.glint) i += 1;
    setPixel(img, x, y, o.r[Math.max(0, Math.min(n - 1, i))]!);
  }
  return img;
}


// ---------------------------------------------------------------- crystal prism

/**
 * A faceted crystal prism standing on baseY: pointed top, lit left facet, mid facet, shaded right facet,
 * lighter tip and a bright vertical edge where the facets meet. Ramp r is darkest -> lightest (indices 1..5 used).
 */
export function prism(img: Img, x: number, baseY: number, w: number, h: number, r: readonly Color[], tipH = 3, apex = 0.4): void {
  const ai = Math.max(1, Math.round((w - 1) * apex));
  const top = baseY - h;
  for (let i = 0; i < w; i++) {
    const t0 = i <= ai ? top + tipH * (1 - i / ai) : top + (tipH + 1) * ((i - ai) / (w - 1 - ai));
    const y0 = Math.round(t0);
    const face = i < ai ? 4 : i === ai ? 5 : i < w - 1 - (w > 4 ? 1 : 0) ? 3 : 2;
    for (let y = y0; y <= baseY; y++) {
      let k = face;
      if (y - y0 < 2 && face < 5) k = Math.min(5, face + 1);
      if (y >= baseY - 1) k = Math.max(1, face - 2);
      else if (y >= baseY - 3 && bayer(i + x, y, 4) < 0.5) k = Math.max(1, face - 1);
      setPixel(img, x + i, y, r[k]!);
    }
  }
}

// ---------------------------------------------------------------- voronoi cells on the 16 px torus

/** Jittered grid of n x n cell centres on the 16 px tile (points are shared by every variant that uses the same seed). */
export function jitterPts(n: number, seed: number, jit = 0.35): [number, number][] {
  const pts: [number, number][] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    pts.push([(i + 0.5 + (hash2(i, j, seed) - 0.5) * 2 * jit) * (16 / n), (j + 0.5 + (hash2(i, j, seed + 1) - 0.5) * 2 * jit) * (16 / n)]);
  }
  return pts;
}

export interface Near { d1: number; d2: number; i: number; i2: number; dx: number; dy: number }
/** Nearest and second-nearest centre distance with wrap-around; (dx, dy) is the offset from the nearest centre. */
export function nearest2(pts: readonly (readonly [number, number])[], x: number, y: number): Near {
  let d1 = 1e9, d2 = 1e9, bi = 0, bi2 = 0, bdx = 0, bdy = 0;
  pts.forEach((p, i) => {
    const dx = wd(x, p[0]), dy = wd(y, p[1]);
    const d = Math.hypot(dx, dy);
    if (d < d1) { d2 = d1; bi2 = bi; d1 = d; bi = i; bdx = dx; bdy = dy; } else if (d < d2) { d2 = d; bi2 = i; }
  });
  return { d1, d2, i: bi, i2: bi2, dx: bdx, dy: bdy };
}
