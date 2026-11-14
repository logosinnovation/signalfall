// Ship art toolkit: masks, distance-field "puff" shading, sheet builder, glow helpers, damage layer.
// Pure TypeScript (no DOM). Everything draws into a content canvas that gets a 1-px pad and one
// selective outline pass (lit rim on top/left edges), because ships sit on near-black space.

import type { PixelImage, SpriteSheet } from '../../contracts/art';
import {
  MASTER_RAMPS, RampSet, alpha, autoOutline, blit, buildSheet, cloneImage, col, createImage, getPixel, hash2,
  heightLight, plot, polygon, rampIndex, setPixel, ditherPick, type AnimFrames, type Color,
} from '../lib/index';

export type Img = PixelImage;
export interface Ctx { img: Img; em: Img }

/** Outline / step ramps for every ship material (register with mk()). */
export const RS = new RampSet(MASTER_RAMPS);
export function mk<T extends readonly string[]>(r: T): T {
  RS.add(r);
  return r;
}

// ---------------------------------------------------------------- masks

export type Pt = readonly [number, number];

export function maskOf(w: number, h: number, ...shapes: (readonly Pt[])[]): Img {
  const m = createImage(w, h);
  for (const pts of shapes) polygon(m, pts, '#ffffff');
  return m;
}

export function ellipseMask(w: number, h: number, cx: number, cy: number, rx: number, ry: number): Img {
  const m = createImage(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry;
    if (u * u + v * v <= 1) setPixel(m, x, y, '#ffffff');
  }
  return m;
}

export function unionMask(a: Img, b: Img): Img {
  const o = cloneImage(a);
  blit(o, b, 0, 0);
  return o;
}

const on = (m: Img, x: number, y: number): boolean => x >= 0 && y >= 0 && x < m.w && y < m.h && alpha(getPixel(m, x, y)) > 0;

/** Chamfer distance (in px) from every inside pixel to the nearest outside pixel. */
function distField(m: Img): Float32Array {
  const w = m.w, h = m.h, d = new Float32Array(w * h);
  const BIG = 1e6;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = on(m, x, y) ? BIG : 0;
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x]!);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (d[i] === 0) continue;
    d[i] = Math.min(d[i]!, at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414);
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x;
    if (d[i] === 0) continue;
    d[i] = Math.min(d[i]!, at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414);
  }
  return d;
}

export interface PuffOpts {
  /** Bevel depth in px: larger = rounder, longer gradients. */
  depth?: number;
  gain?: number;
  /** Added to the light term (0.05 = a little brighter overall). */
  bias?: number;
  /** Top-light bias: >0 brightens the upper part of the shape, darkens the belly. */
  top?: number;
  dither?: number;
  /** Paint mode: 'normal' paints the mask, 'clip' only over existing pixels. */
  clipToImage?: boolean;
  lo?: number;
  hi?: number;
}

/**
 * Shade a mask as an inflated surface lit from the upper-left and write it into img with ramp r (darkest to lightest).
 * The distance-to-edge field gives a rounded profile; `top` adds a vertical hull gradient.
 */
export function puff(img: Img, m: Img, r: readonly Color[], o: PuffOpts = {}): void {
  const w = m.w, h = m.h, D = o.depth ?? 6;
  const d = distField(m);
  const prof = (x: number, y: number): number => {
    if (x < 0 || y < 0 || x >= w || y >= h) return 0;
    const t = Math.min(1, d[y * w + x]! / D);
    return D * Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t)));
  };
  const L = heightLight(w, h, prof, { wrap: false, strength: o.gain ?? 1 });
  let y0 = h, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(m, x, y)) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const span = Math.max(1, y1 - y0);
  const lo = o.lo ?? 0.12, hi = o.hi ?? 1.0;
  for (let y = y0; y <= y1; y++) for (let x = 0; x < w; x++) {
    if (!on(m, x, y)) continue;
    if (o.clipToImage && alpha(getPixel(img, x, y)) === 0) continue;
    let t = (L[y * w + x]! - lo) / (hi - lo) + (o.bias ?? 0);
    t += (o.top ?? 0) * (0.5 - (y - y0) / span);
    setPixel(img, x, y, r[rampIndex(t, r.length, x, y, o.dither ?? 0.22)]!);
  }
}

// ---------------------------------------------------------------- pixel helpers

export function glowPx(c: Ctx, x: number, y: number, color: Color, glow: Color = color): void {
  setPixel(c.img, x, y, color);
  setPixel(c.em, x, y, glow);
}

export function glowRect(c: Ctx, x: number, y: number, w: number, h: number, color: Color, glow: Color = color): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) glowPx(c, x + i, y + j, color, glow);
}

/** Mark existing pixels as emissive (copy their colour, or use `color`). */
export function emitRect(c: Ctx, x: number, y: number, w: number, h: number, color?: Color): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const p = getPixel(c.img, x + i, y + j);
    if (alpha(p) > 0) setPixel(c.em, x + i, y + j, color ?? p);
  }
}

/** Horizontal panel seam: a dark line with a light line under it (only over existing pixels). */
export function seamH(img: Img, x0: number, x1: number, y: number, dark: Color, light: Color): void {
  for (let x = x0; x <= x1; x++) {
    plot(img, x, y, dark, 'clip');
    plot(img, x, y + 1, light, 'clip');
  }
}
export function seamV(img: Img, x: number, y0: number, y1: number, dark: Color, light: Color): void {
  for (let y = y0; y <= y1; y++) {
    plot(img, x, y, dark, 'clip');
    plot(img, x + 1, y, light, 'clip');
  }
}

/** Darken (steps < 0) or lighten existing pixels in an ellipse, with ordered dither at the rim. */
export function tintEllipse(img: Img, cx: number, cy: number, rx: number, ry: number, steps: number, seed = 0): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    const p = getPixel(img, x, y);
    if (alpha(p) === 0) continue;
    const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry, dd = u * u + v * v;
    if (dd > 1) continue;
    const strength = 1 - dd;
    if (strength < 0.35 && !ditherPick(x, y, strength / 0.35, 4)) continue;
    const n = strength > 0.7 ? steps : Math.round(steps / 2) || Math.sign(steps);
    if (hash2(x, y, seed) < 0.08) continue;
    setPixel(img, x, y, RS.step(p, n));
  }
}

// ---------------------------------------------------------------- sheet builder

export interface ShipSheetOpts {
  frames: number;
  fps: number;
  anchorX?: number;
  anchorY?: number;
  /** Frame draw can opt out of the outline (overlays). */
  outline?: boolean;
  /** Extra animations built from the same draw function, name -> frame indices of the main run. */
  loop?: boolean;
  /** Runs on each finished frame (after the outline): glitch jitter and the like. May mutate img and em. */
  post?: (img: Img, em: Img, f: number) => void;
}

/**
 * Build a ship sheet of total size w x h (the draw canvas is (w-2) x (h-2) with a 1-px pad for the outline).
 * Returns the sheet and the raw frames so callers can derive overlays.
 */
export function shipSheet(id: string, w: number, h: number, draw: (c: Ctx, f: number) => void, o: ShipSheetOpts): SpriteSheet {
  const frames: Img[] = [], ems: Img[] = [];
  for (let f = 0; f < o.frames; f++) {
    const cv: Ctx = { img: createImage(w - 2, h - 2), em: createImage(w - 2, h - 2) };
    draw(cv, f);
    let img = createImage(w, h), em = createImage(w, h);
    blit(img, cv.img, 1, 1);
    blit(em, cv.em, 1, 1);
    if (o.outline !== false) img = autoOutline(img, { ramps: RS, selective: true });
    o.post?.(img, em, f);
    frames.push(img);
    ems.push(em);
  }
  const anim: AnimFrames = { frames, emissive: ems, fps: o.fps, loop: o.loop ?? true };
  return buildSheet(id, { idle_down: anim }, { anchorX: o.anchorX ?? Math.floor(w / 2), anchorY: o.anchorY ?? Math.floor(h / 2) });
}

/** Colour of the pixel if opaque, else 0. */
export const px = (img: Img, x: number, y: number): number => getPixel(img, x, y);
export { col, alpha };

/** Scanline jitter: rows in [y0, y1) with (y + seed) % every === 0 slide dx px sideways (image and glow together). */
export function jitterRows(img: Img, em: Img, y0: number, y1: number, every: number, dx: number, seed = 0): void {
  for (let y = y0; y < y1; y++) {
    if ((y + seed) % every !== 0) continue;
    for (const g of [img, em]) {
      const row: number[] = [];
      for (let x = 0; x < g.w; x++) row.push(getPixel(g, x, y));
      for (let x = 0; x < g.w; x++) {
        const sx = x - dx;
        setPixel(g, x, y, sx >= 0 && sx < g.w ? row[sx]! : 0);
      }
    }
  }
}

/** Wrap a draw function so everything it paints is moved dx px to the right (room for a long engine plume). */
export function shiftDraw(draw: (c: Ctx, f: number) => void, dx: number): (c: Ctx, f: number) => void {
  return (c, f) => {
    const t: Ctx = { img: createImage(c.img.w, c.img.h), em: createImage(c.em.w, c.em.h) };
    draw(t, f);
    blit(c.img, t.img, dx, 0);
    blit(c.em, t.em, dx, 0);
  };
}
