// Shared helpers for the env / props / sky art folders (all mine). Pure TypeScript, no import-time side effects
// beyond building constant ramps.

import type { PixelImage, SpriteSheet, TextureDef } from '../../contracts/art';
import {
  RampSet, MASTER_RAMPS, createImage, setPixel, getPixel, fbm, hash2, heightLight, lambert, bayer,
  rect, hline, vline, buildSheet, autoOutline, blit, col, alpha, type Color,
} from '../lib/index';

export const T = 16;
export type Img = PixelImage;

// ---------------------------------------------------------------- ramps

/** RampSet over the master ramps plus every ramp made with mk(), for outlines and bevels. */
export const RS = new RampSet(MASTER_RAMPS);
/** Register a hand-built ramp (darkest to lightest) so outlines and steps follow it. */
export function mk<T extends readonly string[]>(r: T): T {
  RS.add(r);
  return r;
}

export const GRASS = mk(['#27502c', '#38702f', '#4f9038', '#74b044', '#a2cc5e', '#c9e482'] as const);
export const GRASS_T = mk(['#1f4a2c', '#2f6d38', '#46913f', '#6cb349', '#9bd062', '#c4e688'] as const); // Terran: slightly cooler, lusher
export const GOLD = mk(['#6e5a26', '#957a32', '#bd9c43', '#dcbb5c', '#efd88a', '#faf0b8'] as const);
export const SAND = mk(['#a2845a', '#c3a46e', '#dcc088', '#eed6a4', '#f8e8c2', '#fff6dc'] as const);
export const SEA = mk(['#0d4a68', '#146e8e', '#1f94ab', '#43bdc4', '#8ae2db', '#d4f8ee'] as const);
export const DIRT = mk(['#3d2a22', '#5b3f30', '#7c573d', '#9b7250', '#b98e66', '#d4aa80'] as const);
export const STONE = mk(['#5f5b5c', '#85807d', '#a8a199', '#c8c1b4', '#e2dccd', '#f4efe2'] as const); // warm academy stone
export const SLATE = mk(['#2c3040', '#454b5f', '#5f677d', '#7d86a0', '#a1aac0', '#c8cfdf'] as const);
export const NAVY = mk(['#0e1330', '#18204a', '#263372', '#3a4c98', '#566bb8', '#8296d6'] as const);
export const WOOD = mk(['#3f2618', '#5e3a22', '#7f5230', '#a06c3f', '#bf8c58', '#dcae7c'] as const);
export const CONC = mk(['#3b3d49', '#575a68', '#74788a', '#9296a6', '#b2b6c4', '#d0d3de'] as const); // cool concrete
export const RUST = mk(['#3a1a12', '#5e2c1a', '#8a3f20', '#b25a2a', '#d4803d', '#eaa860'] as const);
export const ICE = mk(['#4a6a98', '#6c92bc', '#92b9d8', '#b8d8ea', '#dceef8', '#f6fcff'] as const);
export const SNOW = mk(['#8d9fc2', '#aebfdc', '#cad8ec', '#e2ecf6', '#f4f9fd', '#ffffff'] as const);
export const BASALT = mk(['#0c0a12', '#171320', '#241e30', '#352c44', '#4a3f5c', '#625676'] as const);
export const GLASS = mk(['#2a6a86', '#3f91ad', '#68b9cf', '#9adbe6', '#cbf2f6', '#f0fdff'] as const);
export const CARPET = mk(['#16314a', '#1f4a62', '#2c647a', '#3d8190', '#5ca2a6', '#86c4be'] as const);
export const PLUM = mk(['#2a1832', '#44284e', '#623a6c', '#82538c', '#a674ae', '#caa0cf'] as const);
export const SAGE = mk(['#26382f', '#3b5445', '#547158', '#72906f', '#98b48c', '#c0d6ad'] as const);

// ---------------------------------------------------------------- pixel helpers

const wrap = (v: number, n: number): number => ((v % n) + n) % n;

/** Build an image by calling fn for every pixel (0 / transparent allowed). */
export function mkImg(w: number, h: number, fn: (x: number, y: number) => Color): Img {
  const img = createImage(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) setPixel(img, x, y, fn(x, y));
  return img;
}

/** setPixel with wrap-around (features that cross a tile edge stay seamless). */
export function wp(img: Img, x: number, y: number, c: Color): void {
  setPixel(img, wrap(Math.floor(x), img.w), wrap(Math.floor(y), img.h), c);
}

/** Wrapped stamp of an ASCII map. */
export function wstamp(img: Img, rows: readonly string[], x: number, y: number, key: Readonly<Record<string, Color>>): void {
  for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j]!.length; i++) {
    const c = key[rows[j]![i]!];
    if (c !== undefined) wp(img, x + i, y + j, c);
  }
}

/** Edge-blend weight: 0 within 1 px of the tile border, 1 from 4 px inward. */
export function interior(x: number, y: number, w = T, h = T): number {
  const d = Math.min(x, y, w - 1 - x, h - 1 - y);
  return Math.max(0, Math.min(1, (d - 1) / 3));
}

const FLAT = lambert(0, 0, 1);

export interface GroundOpts {
  r: readonly Color[];
  /** Seed of the SHARED periodic field (variants and family members use the same one so edges match). */
  seed: number;
  /** Per-variant seed: interior-only noise and grain. */
  vseed?: number;
  /** Centre ramp index (fractional). */
  mid: number;
  /** Broad noise amplitude in ramp steps. */
  amp?: number;
  cell?: number;
  oct?: number;
  /** Height-field lighting strength (0 = none). */
  relief?: number;
  /** Per-variant interior noise amplitude. */
  vamp?: number;
  /** Dark grain density and light grain density. */
  speck?: number;
  glint?: number;
  /** Band-edge dither strength 0..1. */
  dither?: number;
}

/** Seamless noise ground tile: shared periodic field + height lighting + sparse grain. */
export function ground(o: GroundOpts): Img {
  const img = createImage(T, T);
  const cell = o.cell ?? 8, oct = o.oct ?? 2, amp = o.amp ?? 1;
  const vs = o.vseed ?? o.seed + 5;
  const lit = o.relief ? heightLight(T, T, (x, y) => fbm(x, y, o.seed, cell, oct, T) * 6, { strength: o.relief }) : undefined;
  const n = o.r.length;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    let v = o.mid + (fbm(x, y, o.seed, cell, oct, T) - 0.5) * 2 * amp;
    if (lit) v += (lit[y * T + x]! - FLAT) * 3.5;
    if (o.vamp) v += (fbm(x, y, vs, cell, oct, T) - 0.5) * 2 * o.vamp * interior(x, y);
    let i = Math.floor(v);
    const f = v - i;
    if (f > 0.62 && bayer(x, y, 4) < ((f - 0.62) / 0.38) * (o.dither ?? 0.5)) i += 1;
    const g = hash2(x, y, vs + 900);
    if (o.speck && g < o.speck) i -= 1;
    else if (o.glint && g > 1 - o.glint) i += 1;
    setPixel(img, x, y, o.r[Math.max(0, Math.min(n - 1, i))]!);
  }
  return img;
}

/** Lit block: lit top/left edge, shaded bottom/right edge, body tone `i` of ramp r. Clipped to the image. */
export function slab(img: Img, x: number, y: number, w: number, h: number, r: readonly Color[], i: number, o: { soft?: boolean } = {}): void {
  const C = (k: number): Color => r[Math.max(0, Math.min(r.length - 1, k))]!;
  rect(img, x, y, w, h, C(i));
  if (!o.soft) {
    hline(img, x, x + w - 1, y, C(i + 1));
    vline(img, x, y, y + h - 1, C(i + 1));
    hline(img, x, x + w - 1, y + h - 1, C(i - 1));
    vline(img, x + w - 1, y, y + h - 1, C(i - 1));
    setPixel(img, x, y, C(i + 2));
  } else {
    hline(img, x, x + w - 1, y, C(i + 1));
    hline(img, x, x + w - 1, y + h - 1, C(i - 1));
  }
}

/** Per-pixel grain on an existing image: dark and light specks, optionally only on pixels matching `only`. */
export function grain(img: Img, seed: number, dark: number, light: number, r: readonly Color[], only?: Color[]): void {
  const set = only ? new Set(only.map(col)) : undefined;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const c = getPixel(img, x, y);
    if (alpha(c) === 0 || (set && !set.has(c))) continue;
    const ix = r.findIndex((k) => col(k) === c);
    if (ix < 0) continue;
    const g = hash2(x, y, seed);
    if (g < dark) setPixel(img, x, y, r[Math.max(0, ix - 1)]!);
    else if (g > 1 - light) setPixel(img, x, y, r[Math.min(r.length - 1, ix + 1)]!);
  }
}

export function tex(id: string, image: Img, extra: Omit<TextureDef, 'id' | 'image'> = {}): TextureDef {
  return { id, image, ...extra };
}

/** Mask image: opaque colour where fn returns a colour. */
export function maskOf(w: number, h: number, fn: (x: number, y: number) => Color | 0): Img {
  const m = createImage(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = fn(x, y);
    if (c !== 0) setPixel(m, x, y, c);
  }
  return m;
}

// ---------------------------------------------------------------- sprites

export interface PropCtx { img: Img; em: Img }
export interface PropOpts {
  /** 'full' (default): hue-matched dark outline. 'selective': lighter outline on lit edges. 'none'. */
  outline?: 'full' | 'selective' | 'none';
  anchorX?: number;
  anchorY?: number;
  hover?: number;
  /** Animation frame count (draw is called once per frame) and fps. */
  frames?: number;
  fps?: number;
  loop?: boolean;
  /** Transparent margin (px) kept around the drawing canvas, so shapes that reach the canvas edge still get an outline. */
  pad?: number;
}

/**
 * Compose a prop sprite. draw(ctx, frame) paints colour into ctx.img and glow into ctx.em
 * (em colours are the glow colour). The outline is added once afterwards; the emissive mask stays inside it.
 */
export function prop(id: string, w: number, h: number, draw: (c: PropCtx, f: number) => void, o: PropOpts = {}): SpriteSheet {
  const n = o.frames ?? 1;
  const pad = o.pad ?? 0;
  const iw = w - 2 * pad, ih = h - 2 * pad;
  const frames: Img[] = [];
  const ems: Img[] = [];
  let anyEm = false;
  for (let f = 0; f < n; f++) {
    const c: PropCtx = { img: createImage(iw, ih), em: createImage(iw, ih) };
    draw(c, f);
    let img = c.img, em = c.em;
    if (pad) {
      img = createImage(w, h); em = createImage(w, h);
      blit(img, c.img, pad, pad); blit(em, c.em, pad, pad);
    }
    if (o.outline !== 'none') img = autoOutline(img, { ramps: RS, selective: o.outline === 'selective' });
    for (let k = 0; k < em.data.length; k += 4) if (em.data[k + 3]! > 0) { anyEm = true; break; }
    frames.push(img);
    ems.push(em);
  }
  return buildSheet(id, {
    idle_down: { frames, fps: o.fps ?? 4, loop: o.loop ?? true, emissive: anyEm ? ems : undefined },
  }, { anchorX: o.anchorX !== undefined ? o.anchorX + pad : Math.floor(w / 2), anchorY: o.anchorY ?? h, ...(o.hover !== undefined ? { hover: o.hover } : {}) });
}

/** Add `em` glow pixel and matching colour pixel in one go. */
export function glow(c: PropCtx, x: number, y: number, color: Color, glowColor: Color = color): void {
  setPixel(c.img, x, y, color);
  setPixel(c.em, x, y, glowColor);
}

/** Wrapping bevelled block (for stones that straddle a tile edge). Lit top/left, shaded bottom/right. */
export function wslab(img: Img, x: number, y: number, w: number, h: number, r: readonly Color[], i: number, edge = true): void {
  const C = (k: number): Color => r[Math.max(0, Math.min(r.length - 1, k))]!;
  for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) {
    let c = C(i);
    if (edge) {
      if (j === h - 1 || k === w - 1) c = C(i - 1);
      else if (j === 0 || k === 0) c = C(i + 1);
      if (j === 0 && k === 0) c = C(i + 2);
      if (j === h - 1 && k === w - 1) c = C(i - 2);
    }
    wp(img, x + k, y + j, c);
  }
}

/** Fill the whole image from a ramp-index function (float index, with sparse dither). */
export function paint(img: Img, r: readonly Color[], fn: (x: number, y: number) => number, dith = 0.5): void {
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const v = fn(x, y);
    let i = Math.floor(v);
    const f = v - i;
    if (f > 0.62 && bayer(x, y, 4) < ((f - 0.62) / 0.38) * dith) i += 1;
    setPixel(img, x, y, r[Math.max(0, Math.min(r.length - 1, i))]!);
  }
}

/** Soft stain: solid core with a dithered rim, wobbled by periodic noise. Stays inside the tile (r + 2 px from edges). */
export function stain(img: Img, cx: number, cy: number, r: number, seed: number, c: Color, c2?: Color): void {
  for (let y = Math.floor(cy - r - 2); y <= Math.ceil(cy + r + 2); y++) for (let x = Math.floor(cx - r - 2); x <= Math.ceil(cx + r + 2); x++) {
    if (x < 0 || y < 0 || x >= img.w || y >= img.h) continue;
    const d = Math.hypot(x - cx, y - cy) + (fbm(x, y, seed, 4, 2, T) - 0.5) * 2.4;
    if (d < r * 0.62) setPixel(img, x, y, c);
    else if (d < r) { const p = (r - d) / (r * 0.38); if (bayer(x, y, 4) < p * 0.9) setPixel(img, x, y, c); }
    else if (c2 !== undefined && d < r + 1.2 && bayer(x, y, 4) < 0.3) setPixel(img, x, y, c2);
  }
}
