// Shared helpers for the robot / NPC-bot sprites (robots art agent).
// A Canvas pairs the colour image with a parallel emissive mask. `put` stamps an
// ASCII part into both: glow keys copy their colour into the mask, every other key
// CLEARS the mask, so a part stamped over a light correctly hides it.
// Generic transforms (hurt flash, standby dimming, glitch) work on finished frames.

import type { PixelImage } from '../../contracts/art';
import {
  type AnimFrames, type Color, PAL, RampSet, alpha, autoOutline, blit, cloneImage, col, createImage,
  flipX, getPixel, mix, paletteSwap, setPixel, stamp, shift, swapRamps,
} from '../lib/index';

/** Partner robots trade cool steel for this warm gunmetal (one rule for every partner variant). */
export const WARM_STEEL = ['#3f3a3a', '#655b58', '#8a7d76', '#b5a79c', '#ddd2c6', '#f4ece4'] as const;
export const STEEL_TO_WARM = swapRamps(PAL.steel, WARM_STEEL);

export type SwapTable = readonly (readonly [Color, Color])[];

/** Palette-swap a rendered frame (image and glow mask). Partner variants swap BEFORE
 *  hurt/standby are derived, so those frames keep the partner palette too. */
export function swapFrame(f: Frame, table: SwapTable | undefined): Frame {
  if (!table) return f;
  return { img: paletteSwap(f.img, table), em: paletteSwap(f.em, table) };
}

export interface Canvas { img: PixelImage; em: PixelImage }
export interface Frame { img: PixelImage; em: PixelImage }

export function canvas(w: number, h: number): Canvas {
  return { img: createImage(w, h), em: createImage(w, h) };
}

/** A stamp key plus the set of its letters that glow. */
export interface Ink { key: Record<string, Color>; glow: ReadonlySet<string>; emKey: Record<string, Color> }

export function ink(key: Record<string, Color>, glow: Iterable<string>): Ink {
  const g = new Set(glow);
  const emKey: Record<string, Color> = {};
  for (const k of Object.keys(key)) emKey[k] = g.has(k) ? key[k]! : 0;
  return { key, glow: g, emKey };
}

/** Stamp rows into the canvas (and its glow mask). `fx` mirrors the part horizontally. */
export function put(cv: Canvas, rows: readonly string[], x: number, y: number, k: Ink, fx = false): void {
  stamp(cv.img, rows, x, y, k.key, { flipX: fx });
  stamp(cv.em, rows, x, y, k.emKey, { flipX: fx });
}

/** Plot one pixel by key letter. */
export function dot(cv: Canvas, x: number, y: number, ch: string, k: Ink): void {
  put(cv, [ch], x, y, k);
}

/** Reverse every row of an ASCII part (horizontal mirror of the part itself). */
export function rev(rows: readonly string[]): string[] {
  return rows.map((r) => r.split('').reverse().join(''));
}

/** One auto-outline pass (full dark, hue-matched). */
export function finish(cv: Canvas, ramps: RampSet): Frame {
  return { img: autoOutline(cv.img, { ramps }), em: cv.em };
}

export function mirror(f: Frame): Frame {
  return { img: flipX(f.img), em: flipX(f.em) };
}

export function anim(frames: readonly Frame[], fps: number, loop = true): AnimFrames {
  return { frames: frames.map((f) => f.img), emissive: frames.map((f) => f.em), fps, loop };
}

/** Paint every opaque pixel through fn (colour, x, y, isGlow). */
function remap(f: Frame, fn: (c: number, x: number, y: number, glow: boolean) => number): PixelImage {
  const out = cloneImage(f.img);
  for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) {
    const c = getPixel(f.img, x, y);
    if (alpha(c) === 0) continue;
    setPixel(out, x, y, fn(c, x, y, alpha(getPixel(f.em, x, y)) > 0));
  }
  return out;
}

/**
 * Hurt: [white-hot flash knocked 1 px back, red-tinted recoil the other way, settle].
 * Glow is kept on the recoil frames so the eyes still read.
 */
export function hurtFrames(base: Frame, ramps: RampSet, hurtRed: Color = '#ff5a5f'): Frame[] {
  const flash = remap(base, (c, _x, _y, g) => (g ? col('#ffffff') : mix(ramps.step(c, 2), '#ffffff', 0.45)));
  const red = remap(base, (c, _x, _y, g) => (g ? c : mix(c, hurtRed, 0.38)));
  return [
    { img: shift(flash, -1, 0), em: shift(base.em, -1, 0) },
    { img: shift(red, 1, 0), em: shift(base.em, 1, 0) },
    { img: shift(red, -1, 0), em: shift(base.em, -1, 0) },
    base,
  ];
}

/**
 * Standby (Integrity 0): shell one shade darker and desaturated, eyes dimmed to an
 * ember. Returns 2 frames: dim glow, dimmer glow (a slow "sleep" pulse at ~1 fps).
 */
export function standbyFrames(pose: Frame, ramps: RampSet): Frame[] {
  const grey = col('#4a4e60');
  const img = remap(pose, (c, _x, _y, g) => {
    if (g) return ramps.step(c, -2);
    return mix(ramps.step(c, -1), grey, 0.22);
  });
  const emA = createImage(pose.em.w, pose.em.h), emB = createImage(pose.em.w, pose.em.h);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const e = getPixel(pose.em, x, y);
    if (alpha(e) === 0) continue;
    setPixel(emA, x, y, ramps.step(e, -2));
    setPixel(emB, x, y, ramps.step(e, -3));
  }
  const imgB = remap({ img, em: emA }, (c, _x, _y, g) => (g ? ramps.step(c, -1) : c));
  return [{ img, em: emA }, { img: imgB, em: emB }];
}

/** Composite b over a (both frames same size). */
export function over(a: Frame, b: Frame): Frame {
  const img = cloneImage(a.img), em = cloneImage(a.em);
  blit(img, b.img, 0, 0);
  // b's opaque pixels own the mask at their position.
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    if (alpha(getPixel(b.img, x, y)) === 0) continue;
    setPixel(em, x, y, getPixel(b.em, x, y));
  }
  return { img, em };
}

/** Pixel FX layer drawn AFTER the outline pass (sparks, flashes, rings): every pixel glows. */
export function fx(base: Frame, rows: readonly string[], x: number, y: number, key: Record<string, Color>, glow = true): Frame {
  const img = cloneImage(base.img), em = cloneImage(base.em);
  stamp(img, rows, x, y, key);
  if (glow) stamp(em, rows, x, y, key);
  else {
    const clear: Record<string, Color> = {};
    for (const k of Object.keys(key)) clear[k] = 0;
    stamp(em, rows, x, y, clear);
  }
  return { img, em };
}
