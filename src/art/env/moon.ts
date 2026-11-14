// Nova Galactica reference textures (quality-bar samples):
//   t_moon_regolith (+3 variants), t_metal_floor, t_hab_wall.
// Technique notes for the next env agent are in src/art/ART_GUIDE.md.

import type { PixelImage, TextureDef } from '../../contracts/art';
import {
  PAL, createImage, setPixel, fbm, hash2, heightLight, bayer, rect, hline, vline, stamp,
} from '../lib/index';

const T = 16;
const R = PAL.regolith; // 0 #454257 · 1 #6c6980 · 2 #8d8a9c · 3 #a5a2b3 · 4 #c3c0ce · 5 #dedbe6

// ---------------------------------------------------------------- regolith

/** Edge-blend weight: 0 within 1 px of the tile border, 1 from 4 px inward. */
function interior(x: number, y: number): number {
  const d = Math.min(x, y, T - 1 - x, T - 1 - y);
  return Math.max(0, Math.min(1, (d - 1) / 3));
}

export interface Crater { cx: number; cy: number; r: number; depth: number }
/** A hand-shaped pebble at (x, y); size 0..2. */
interface Pebble { x: number; y: number; size: 0 | 1 | 2 }

/**
 * Height field: a low, periodic relief shared by every variant (so edges always
 * match), a faint per-variant term that fades out toward the border, plus craters.
 */
function regolithHeight(seed: number, craters: readonly Crater[]): (x: number, y: number) => number {
  return (x, y) => {
    const w = interior(x, y);
    let h = (fbm(x, y, 1, 8, 2, T) * 0.75 + fbm(x, y, seed, 8, 2, T) * 0.25 * w) * 0.4;
    for (const c of craters) {
      const dx = (x - c.cx) / c.r, dy = (y - c.cy) / (c.r * 0.8);
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 1) h -= c.depth * (1 - d * d); // bowl
      else if (d < 1.6) h += c.depth * 0.45 * Math.cos(((d - 1) / 0.6) * Math.PI * 0.5); // raised rim
    }
    return h;
  };
}

export function regolithTile(seed: number, craters: readonly Crater[] = [], pebbles: readonly Pebble[] = []): PixelImage {
  const img = createImage(T, T);
  const lit = heightLight(T, T, regolithHeight(seed, craters), { strength: 1.0 });
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const w = interior(x, y);
    // Flat ground sits in band 3; relief pushes toward 4 (facing the light) or 2/1 (away).
    let v = 3.3 + (lit[y * T + x]! - 0.52) * 6.5;
    // Darker dust stains: irregular blobs in the tile interior only (per variant).
    if (w > 0 && fbm(x, y, seed + 70, 4, 2, T) < 0.3 - (1 - w) * 0.2) v -= 0.9;
    // Crater bowls collect shadow.
    for (const c of craters) {
      const dx = (x - c.cx) / c.r, dy = (y - c.cy) / (c.r * 0.8);
      if (dx * dx + dy * dy < 0.45) v -= 0.35;
    }
    // Grain: sparse dark speckles, each with a lit grain up-left (a tiny pebble). Per-variant
    // seed everywhere: single pixels need no edge matching, and a shared seed would repeat
    // the same dot cluster at every tile corner.
    const g = hash2(x, y, seed + 900);
    if (g < 0.025) v -= 1;
    else if (hash2(x + 1, y + 1, seed + 900) < 0.025 && g > 0.4) v += 0.8;
    const fv = v - Math.floor(v);
    let i = Math.floor(v);
    if (fv > 0.7 && bayer(x, y, 4) < ((fv - 0.7) / 0.3) * 0.6) i += 1; // sparing dither at band edges
    setPixel(img, x, y, R[Math.max(1, Math.min(5, i))]!);
  }
  for (const p of pebbles) pebble(img, p.x, p.y, p.size);
  return img;
}

/**
 * Hand-shaped pebble: lit top-left facet, mid body, dark bottom-right, and a cast
 * shadow on the ground to its lower-right (hand pixels read better than height-field
 * rocks at this size).
 */
function pebble(img: PixelImage, x: number, y: number, size: 0 | 1 | 2): void {
  const key = { l: R[5]!, a: R[4]!, m: R[3]!, d: R[1]!, s: R[1]! };
  const shapes: Record<0 | 1 | 2, string[]> = {
    0: ['am', 'md'],
    1: ['.la.', 'lamd', '.mdd', '..ss'],
    2: ['.laa.', 'laamd', 'amddd', '.ddd.s', '..sss'],
  };
  stamp(img, shapes[size], x - 1, y - 1, key);
}

function regolith(): TextureDef {
  // Refined: the base and two variants are plain so features stay rare (about one tile in three carries a
  // crater or pebble); the nearly flat tiles keep grain and soft relief only.
  const image = regolithTile(10);
  const variants = [
    regolithTile(14),
    regolithTile(20, [{ cx: 7.5, cy: 7.5, r: 3.2, depth: 1.1 }]),
    regolithTile(30, [], [{ x: 4, y: 11, size: 0 }]),
    regolithTile(12),
    regolithTile(40, [{ cx: 10.5, cy: 10.5, r: 1.9, depth: 0.9 }], [{ x: 4, y: 4, size: 2 }, { x: 9, y: 4, size: 0 }, { x: 3, y: 10, size: 0 }]),
    regolithTile(13, [], [{ x: 11, y: 5, size: 1 }]),
  ];
  return { id: 't_moon_regolith', image, variants };
}

// ---------------------------------------------------------------- metal floor

const S = PAL.steel; // 0 #3a3f52 · 1 #5b6378 · 2 #7a849c · 3 #a9b4c9 · 4 #d6dde9 · 5 #f2f5fb

/** Deck plate: bevelled 16×16 plate with a recessed walkway grate and corner bolts. */
function metalFloor(): TextureDef {
  const img = createImage(T, T, S[2]!);
  // Recessed walkway grate: inset frame (dark top/left inner edge, lit bottom/right),
  // three slots with lit far lips so they read as holes, not stripes.
  hline(img, 3, 12, 3, S[1]!); vline(img, 3, 3, 12, S[1]!);
  hline(img, 4, 12, 12, S[3]!); vline(img, 12, 4, 12, S[3]!);
  for (const y of [5, 8]) {
    hline(img, 5, 10, y, S[0]!);
    hline(img, 5, 10, y + 1, PAL.ink[3]!);
    hline(img, 5, 10, y + 2, S[3]!);
  }
  // Plate bevel: lit top/left rim, shaded bottom/right rim, dark seam on the last row/col.
  hline(img, 0, 14, 0, S[4]!);
  vline(img, 0, 0, 14, S[3]!);
  setPixel(img, 0, 0, S[5]!);
  hline(img, 1, 14, 14, S[1]!);
  vline(img, 14, 1, 14, S[1]!);
  hline(img, 0, 15, 15, S[0]!);
  vline(img, 15, 0, 15, S[0]!);
  // Corner bolts (2×2: highlight, mid, shadow).
  const bolt = (x: number, y: number): void => stamp(img, ['ab', 'bc'], x, y, { a: S[5]!, b: S[3]!, c: S[0]! });
  bolt(2, 2); bolt(11, 2); bolt(2, 11); bolt(11, 11);
  return { id: 't_metal_floor', image: img };
}

// ---------------------------------------------------------------- habitat wall

export const W = ['#5d6378', '#8890a6', '#b9c1d3', '#dde3ee', '#f2f5fb'] as const; // white panel ramp (cool shadow)
const CY = PAL.cyan;   // 0 #0e4560 · 1 #1a7f9e · 2 #2fb7d6 · 3 #6fe6ff · 4 #c8f8ff
const AM = PAL.amber;

/**
 * 16×32 habitat wall (2 units tall): white composite panels, a navy kick plate,
 * a cyan running-light strip (emissive) and a panel seam. Variants: vent, hatch.
 */
export function habWallTile(kind: 'plain' | 'vent' | 'hatch'): { img: PixelImage; em: PixelImage } {
  const H = 32;
  const img = createImage(T, H, W[3]!);
  const em = createImage(T, H);
  // Top cap (rows 0-2): lit lip, then shadow under the lip.
  hline(img, 0, 15, 0, W[4]!);
  hline(img, 0, 15, 1, W[2]!);
  hline(img, 0, 15, 2, W[1]!);
  // Upper panel (rows 3-14): subtle vertical light gradient + right seam.
  for (let y = 3; y < 15; y++) for (let x = 0; x < 15; x++) {
    setPixel(img, x, y, y < 5 ? W[3]! : (y > 12 && bayer(x, y, 4) < 0.5) ? W[2]! : W[3]!);
  }
  vline(img, 15, 3, 25, W[1]!);
  vline(img, 0, 3, 25, W[4]!);
  // Panel break (row 15-16): seam + lit edge of the lower panel.
  hline(img, 0, 15, 15, W[1]!);
  hline(img, 0, 15, 16, W[4]!);
  // Running light strip (rows 18-20): housing + cyan core (emissive).
  hline(img, 0, 15, 18, PAL.ink[3]!);
  hline(img, 0, 15, 19, CY[3]!);
  hline(img, 0, 15, 20, CY[1]!);
  for (let x = 0; x < T; x++) {
    setPixel(em, x, 19, CY[4]!);
    setPixel(em, x, 20, CY[2]!);
  }
  hline(img, 0, 15, 21, W[2]!);
  // Lower panel rows 22-25, then navy kick plate rows 26-31 (contact shadow at the floor).
  for (let y = 22; y < 26; y++) for (let x = 0; x < 15; x++) setPixel(img, x, y, W[2]!);
  hline(img, 0, 15, 26, PAL.ink[4]!);
  for (let y = 27; y < 32; y++) for (let x = 0; x < T; x++) setPixel(img, x, y, y >= 30 ? PAL.ink[2]! : PAL.ink[3]!);
  hline(img, 0, 15, 27, '#3a4778');
  // Kick-plate bolts.
  setPixel(img, 3, 28, '#4d5b8f'); setPixel(img, 11, 28, '#4d5b8f');

  if (kind === 'vent') {
    // Louvred vent in the upper panel: dark slots with lit lower lips.
    rect(img, 4, 5, 8, 8, W[2]!);
    for (let k = 0; k < 4; k++) {
      hline(img, 5, 10, 6 + k * 2, W[0]!);
      hline(img, 5, 10, 7 + k * 2, W[4]!);
    }
    vline(img, 4, 5, 12, W[1]!);
    hline(img, 4, 11, 5, W[1]!);
    vline(img, 11, 5, 12, W[4]!);
    hline(img, 4, 11, 12, W[4]!);
  } else if (kind === 'hatch') {
    // Service hatch with an amber status LED (emissive) and a stencilled ID tick.
    hline(img, 3, 11, 5, W[1]!); vline(img, 3, 5, 12, W[1]!);
    hline(img, 4, 12, 13, W[4]!); vline(img, 12, 6, 13, W[4]!);
    rect(img, 4, 6, 8, 7, W[3]!);
    setPixel(img, 10, 7, AM[3]!); setPixel(img, 10, 8, AM[2]!);
    setPixel(em, 10, 7, AM[4]!); setPixel(em, 10, 8, AM[3]!);
    // Recessed pull handle.
    hline(img, 5, 8, 10, W[0]!); hline(img, 5, 8, 11, W[4]!);
    // Hazard corner tab (bottom-left) instead of mid-panel marks, which read as a face.
    setPixel(img, 4, 12, PAL.orange[3]!); setPixel(img, 5, 12, PAL.orange[2]!); setPixel(img, 4, 11, PAL.orange[2]!);
  }
  return { img, em };
}

function habWall(): TextureDef {
  const base = habWallTile('plain');
  const vent = habWallTile('vent');
  const hatch = habWallTile('hatch');
  // The contract has one emissive mask for all variants, so only the shared light strip glows.
  // The plain panel is listed twice to weight it: most wall tiles stay quiet.
  return { id: 't_hab_wall', image: base.img, variants: [base.img, vent.img, base.img, hatch.img], emissive: base.em };
}

export function installMoon(define: (id: string, f: () => TextureDef) => void): void {
  define('t_moon_regolith', regolith);
  define('t_metal_floor', metalFloor);
  define('t_hab_wall', habWall);
}

