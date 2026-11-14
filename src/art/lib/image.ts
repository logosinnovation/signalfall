// PixelImage helpers: create, clone, pixel access, blit, crop, sheet assembly.
// Pure TypeScript — no DOM, no three.js. Row 0 is the TOP row.

import type { PixelImage } from '../../contracts/art';
import { type Color, type RGBA, col, alpha } from './color';

export type { PixelImage };

export function createImage(w: number, h: number, fill: Color = 0): PixelImage {
  const img: PixelImage = { w, h, data: new Uint8ClampedArray(w * h * 4) };
  const f = col(fill);
  if (f !== 0) fillImage(img, f);
  return img;
}

export function cloneImage(img: PixelImage): PixelImage {
  return { w: img.w, h: img.h, data: new Uint8ClampedArray(img.data) };
}

export function inBounds(img: PixelImage, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < img.w && y < img.h;
}

/** Packed RGBA at (x, y); 0 (transparent) when out of bounds. */
export function getPixel(img: PixelImage, x: number, y: number): RGBA {
  x |= 0; y |= 0;
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return 0;
  const i = (y * img.w + x) * 4, d = img.data;
  return ((d[i]! << 24) | (d[i + 1]! << 16) | (d[i + 2]! << 8) | d[i + 3]!) >>> 0;
}

/** Pixel with wrap-around addressing (for tileable textures). */
export function getPixelWrap(img: PixelImage, x: number, y: number): RGBA {
  const wx = ((x % img.w) + img.w) % img.w, wy = ((y % img.h) + img.h) % img.h;
  return getPixel(img, wx, wy);
}

/** Write a pixel (ignored out of bounds). Writes raw RGBA, no blending. */
export function setPixel(img: PixelImage, x: number, y: number, c: Color): void {
  x |= 0; y |= 0;
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return;
  const v = col(c), i = (y * img.w + x) * 4, d = img.data;
  d[i] = v >>> 24; d[i + 1] = (v >>> 16) & 255; d[i + 2] = (v >>> 8) & 255; d[i + 3] = v & 255;
}

export function isOpaque(img: PixelImage, x: number, y: number): boolean {
  return alpha(getPixel(img, x, y)) > 0;
}

export function fillImage(img: PixelImage, c: Color): void {
  const v = col(c), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = v >>> 24; d[i + 1] = (v >>> 16) & 255; d[i + 2] = (v >>> 8) & 255; d[i + 3] = v & 255;
  }
}

/** Map every pixel through fn(color, x, y) → new color, in place. */
export function mapPixels(img: PixelImage, fn: (c: RGBA, x: number, y: number) => RGBA): PixelImage {
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) setPixel(img, x, y, fn(getPixel(img, x, y), x, y));
  return img;
}

export interface BlitOpts {
  flipX?: boolean;
  flipY?: boolean;
  /** Source rect (defaults to the whole source). */
  sx?: number; sy?: number; sw?: number; sh?: number;
  /** Skip transparent source pixels (default true). False copies alpha 0 too. */
  skipTransparent?: boolean;
  /** Recolor every opaque source pixel with this color (silhouettes, masks). */
  tint?: Color;
}

/** Copy src onto dst at (dx, dy). Alpha is binary: opaque source pixels overwrite. */
export function blit(dst: PixelImage, src: PixelImage, dx: number, dy: number, o: BlitOpts = {}): PixelImage {
  const sx = o.sx ?? 0, sy = o.sy ?? 0, sw = o.sw ?? src.w - sx, sh = o.sh ?? src.h - sy;
  const skip = o.skipTransparent ?? true;
  const tint = o.tint === undefined ? undefined : col(o.tint);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const srcX = sx + (o.flipX ? sw - 1 - x : x);
      const srcY = sy + (o.flipY ? sh - 1 - y : y);
      const c = getPixel(src, srcX, srcY);
      if (skip && alpha(c) === 0) continue;
      setPixel(dst, dx + x, dy + y, tint !== undefined && alpha(c) > 0 ? tint : c);
    }
  }
  return dst;
}

export function crop(img: PixelImage, x: number, y: number, w: number, h: number): PixelImage {
  const out = createImage(w, h);
  blit(out, img, 0, 0, { sx: x, sy: y, sw: w, sh: h, skipTransparent: false });
  return out;
}

export function flipX(img: PixelImage): PixelImage {
  const out = createImage(img.w, img.h);
  return blit(out, img, 0, 0, { flipX: true, skipTransparent: false });
}

/** Shift contents by (dx, dy); vacated pixels become transparent (or wrap). */
export function shift(img: PixelImage, dx: number, dy: number, wrap = false): PixelImage {
  const out = createImage(img.w, img.h);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const c = wrap ? getPixelWrap(img, x - dx, y - dy) : getPixel(img, x - dx, y - dy);
    setPixel(out, x, y, c);
  }
  return out;
}

/** Pad an image to w×h, placing it at (ox, oy). */
export function pad(img: PixelImage, w: number, h: number, ox: number, oy: number): PixelImage {
  return blit(createImage(w, h), img, ox, oy, { skipTransparent: false });
}

/** Force every alpha to 0 or 255 (sprites must be alpha-tested). */
export function binarizeAlpha(img: PixelImage, threshold = 128): PixelImage {
  const d = img.data;
  for (let i = 3; i < d.length; i += 4) {
    if (d[i]! >= threshold) d[i] = 255;
    else { d[i - 3] = 0; d[i - 2] = 0; d[i - 1] = 0; d[i] = 0; }
  }
  return img;
}

/** Bounding box of opaque pixels, or null if empty. */
export function opaqueBounds(img: PixelImage): { x: number; y: number; w: number; h: number } | null {
  let x0 = img.w, y0 = img.h, x1 = -1, y1 = -1;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    if (img.data[(y * img.w + x) * 4 + 3]! > 0) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Nearest-neighbour upscale (for previews). */
export function scaleNearest(img: PixelImage, s: number): PixelImage {
  const k = Math.max(1, s | 0);
  const out = createImage(img.w * k, img.h * k);
  for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) {
    const si = ((((y / k) | 0) * img.w) + ((x / k) | 0)) * 4, di = (y * out.w + x) * 4;
    out.data[di] = img.data[si]!; out.data[di + 1] = img.data[si + 1]!;
    out.data[di + 2] = img.data[si + 2]!; out.data[di + 3] = img.data[si + 3]!;
  }
  return out;
}

/**
 * Assemble equally sized frames into a sheet, `cols` per row (default: all in one row).
 * Frame i lands at cell (i % cols, floor(i / cols)).
 */
export function assembleSheet(frames: readonly PixelImage[], cols?: number): { image: PixelImage; frameW: number; frameH: number; cols: number } {
  const fw = Math.max(1, ...frames.map((f) => f.w)), fh = Math.max(1, ...frames.map((f) => f.h));
  const c = Math.max(1, cols ?? frames.length);
  const rows = Math.max(1, Math.ceil(frames.length / c));
  const image = createImage(fw * c, fh * rows);
  frames.forEach((f, i) => blit(image, f, (i % c) * fw, Math.floor(i / c) * fh, { skipTransparent: false }));
  return { image, frameW: fw, frameH: fh, cols: c };
}

/** Extract frame `index` from a sheet image laid out in cells of fw×fh. */
export function sheetFrame(sheet: PixelImage, fw: number, fh: number, index: number): PixelImage {
  const cols = Math.max(1, Math.floor(sheet.w / fw));
  return crop(sheet, (index % cols) * fw, Math.floor(index / cols) * fh, fw, fh);
}

/** True if two images have identical size and pixels. */
export function imagesEqual(a: PixelImage, b: PixelImage): boolean {
  if (a.w !== b.w || a.h !== b.h) return false;
  for (let i = 0; i < a.data.length; i++) if (a.data[i] !== b.data[i]) return false;
  return true;
}

/**
 * Palette swap: returns a NEW image where every pixel whose color is a key of
 * `map` is replaced by its value (alpha preserved). Keys/values are Colors.
 *   paletteSwap(img, [[PAL.orange[2], PAL.violet[2]], ...])
 * Pass ramps of equal length with swapRamps() for whole-material swaps.
 */
export function paletteSwap(img: PixelImage, map: Iterable<readonly [Color, Color]>): PixelImage {
  const m = new Map<RGBA, RGBA>();
  for (const [a, b] of map) m.set(col(a) >>> 0, col(b) >>> 0);
  const out = cloneImage(img);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const c = getPixel(img, x, y);
    if (alpha(c) === 0) continue;
    const opaqueC = (c | 0xff) >>> 0;
    const r = m.get(opaqueC);
    if (r !== undefined) setPixel(out, x, y, ((r & 0xffffff00) | alpha(c)) >>> 0);
  }
  return out;
}

/** Pairs for paletteSwap() mapping ramp `from[i]` → `to[i]` (lengths may differ: index is scaled). */
export function swapRamps(from: readonly Color[], to: readonly Color[]): [Color, Color][] {
  return from.map((c, i) => [c, to[Math.round((i / Math.max(1, from.length - 1)) * (to.length - 1))]!] as [Color, Color]);
}
