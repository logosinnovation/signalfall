// Battle art kit: part context, materials, silhouette analysis and shaded primitives for mutation parts.
// Pure toolkit code: no DOM, no random, no import-time side effects.

import type { PixelImage } from '../../contracts/art';
import {
  type Color, type RGBA, PAL, RNG, RampSet, alpha, col, createImage, fromOklch, getPixel, mix, ramp, setPixel, toOklch,
} from '../lib/index';

export type View = 'down' | 'up' | 'right';
/** 0 tiny (<=10 px body), 1 small, 2 medium, 3 large. */
export type SizeClass = 0 | 1 | 2 | 3;

/** One drawing layer: visible pixels plus a parallel emissive (glow) mask. */
export interface Layer { img: PixelImage; em: PixelImage }
export const newLayer = (w: number, h: number): Layer => ({ img: createImage(w, h), em: createImage(w, h) });

/** A part material: r = 5-shade ramp dark to light, g = glow dim/mid/hot, d = four mechanical darks. */
export interface Mat { r: RGBA[]; g: [RGBA, RGBA, RGBA]; d: RGBA[] }

/** Silhouette of the base robot frame (opaque pixels, outline included). */
export interface Sil {
  x0: number; y0: number; x1: number; y1: number; w: number; h: number; cx: number; cy: number;
  /** First opaque row of column x (clamped into the body), or y0. */
  top(x: number): number;
  bot(x: number): number;
  left(y: number): number;
  right(y: number): number;
}

export interface PartCtx {
  view: View;
  size: SizeClass;
  sil: Sil;
  /** Animation clock: frame number within its animation (drives spin/flicker/sway). */
  t: number;
  rng: RNG;
  /** Material of this part (accent). */
  m: Mat;
  /** Neutral metal and dark mechanics. */
  metal: Mat;
  back: Layer;
  front: Layer;
  decal: Layer;
}

export interface PartDef {
  id: string;
  /** Default material id (see MATERIALS). */
  material: string;
  /** Extra room needed around the body as fractions of the body size: [left, top, right, bottom]. */
  pad: readonly [number, number, number, number];
  draw(c: PartCtx): void;
}

// ───────────────────────────── materials ─────────────────────────────
const INK = '#0b0e1f';
function mk(base: Color, glow: [Color, Color, Color], dark?: Color): Mat {
  const r = ramp(base, 5, { step: 0.115, baseIndex: 2 });
  r[0] = mix(r[0]!, INK, 0.45);
  const g: [RGBA, RGBA, RGBA] = [col(glow[0]), col(glow[1]), col(glow[2])];
  const d = ramp(dark ?? '#4a5168', 4, { step: 0.1, baseIndex: 1 });
  d[0] = mix(d[0]!, INK, 0.5);
  return { r, g, d };
}

const MAT_BASES: Record<string, [Color, [Color, Color, Color], Color?]> = {
  metal: ['#7a849c', [PAL.cyan[2], PAL.cyan[3], PAL.cyan[4]]],
  ember: ['#b8431c', [PAL.orange[2], PAL.amber[3], PAL.amber[4]], '#4a2f2a'],
  frost: ['#8fd0ec', [PAL.cyan[3], PAL.cyan[4], PAL.white], '#3c5a78'],
  crystal: ['#2fb7d6', [PAL.cyan[2], PAL.cyan[3], PAL.cyan[4]], '#274a66'],
  ion: ['#8a5bf0', [PAL.violet[3], PAL.violet[4], '#f1e6ff'], '#2c2552'],
  bone: ['#b9ad92', [PAL.amber[2], PAL.amber[3], PAL.amber[4]], '#5a4c3a'],
  coral: ['#e0626e', [PAL.orange[3], PAL.amber[3], PAL.amber[4]], '#5a2a3c'],
  bio: ['#6ea14a', [PAL.green[3], PAL.green[4], '#e4ffc8'], '#2d4a2a'],
  toxic: ['#9fcf2e', [PAL.green[3], '#d6ff6a', '#f4ffc0'], '#3a4a1c'],
  signal: ['#c2187f', [PAL.magenta[3], PAL.magenta[4], '#fff0fa'], '#3f1a48'],
  gold: ['#d9a23b', [PAL.amber[3], PAL.amber[4], '#fff4cf'], '#5a4020'],
  rust: ['#a85a2a', [PAL.orange[3], PAL.amber[3], PAL.amber[4]], '#4a3024'],
};
export const MATERIAL_IDS: readonly string[] = Object.keys(MAT_BASES);

const matCache = new Map<string, Mat>();
/** Material by id, hue-rotated by `hue` degrees (parts follow a fraction of the species hue shift). */
export function material(id: string, hue = 0): Mat {
  const h = Math.round(hue / 10) * 10;
  const key = id + '|' + h;
  let m = matCache.get(key);
  if (m) return m;
  const spec = MAT_BASES[id] ?? MAT_BASES['metal']!;
  const rot = (c: Color): Color => {
    if (!h) return c;
    const [L, C, hh] = toOklch(c);
    return fromOklch(L, C, hh + h);
  };
  m = mk(rot(spec[0]), [rot(spec[1][0]), rot(spec[1][1]), rot(spec[1][2])], spec[2]);
  matCache.set(key, m);
  return m;
}

// ───────────────────────────── silhouette ─────────────────────────────
/** Analyse a frame: the "core" body ignores thin effects (sparks, muzzle flashes) by row/column thresholds. */
export function silOf(img: PixelImage): Sil | null {
  const rows = new Array<number>(img.h).fill(0), cols = new Array<number>(img.w).fill(0);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    if (alpha(getPixel(img, x, y)) > 0) { rows[y]!++; cols[x]!++; }
  }
  const mr = Math.max(...rows), mc = Math.max(...cols);
  if (mr === 0) return null;
  const tr = Math.max(2, mr * 0.2), tc = Math.max(2, mc * 0.2);
  let y0 = 0, y1 = img.h - 1, x0 = 0, x1 = img.w - 1;
  while (y0 < y1 && rows[y0]! < tr) y0++;
  while (y1 > y0 && rows[y1]! < tr) y1--;
  while (x0 < x1 && cols[x0]! < tc) x0++;
  while (x1 > x0 && cols[x1]! < tc) x1--;
  const topA: number[] = [], botA: number[] = [], leftA: number[] = [], rightA: number[] = [];
  for (let x = x0; x <= x1; x++) {
    let t = -1, b = -1;
    for (let y = y0; y <= y1; y++) if (alpha(getPixel(img, x, y)) > 0) { if (t < 0) t = y; b = y; }
    topA[x - x0] = t; botA[x - x0] = b;
  }
  for (let y = y0; y <= y1; y++) {
    let l = -1, r = -1;
    for (let x = x0; x <= x1; x++) if (alpha(getPixel(img, x, y)) > 0) { if (l < 0) l = x; r = x; }
    leftA[y - y0] = l; rightA[y - y0] = r;
  }
  const fill = (a: number[], def: number): void => {
    for (let i = 0; i < a.length; i++) if (a[i]! < 0) {
      let j = 1, v = -1;
      while (v < 0 && (i - j >= 0 || i + j < a.length)) { v = a[i - j] ?? a[i + j] ?? -1; if (v < 0) v = a[i + j] ?? -1; j++; }
      a[i] = v < 0 ? def : v;
    }
  };
  fill(topA, y0); fill(botA, y1); fill(leftA, x0); fill(rightA, x1);
  const cl = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
  return {
    x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2,
    top: (x) => topA[cl(Math.round(x), x0, x1) - x0]!,
    bot: (x) => botA[cl(Math.round(x), x0, x1) - x0]!,
    left: (y) => leftA[cl(Math.round(y), y0, y1) - y0]!,
    right: (y) => rightA[cl(Math.round(y), y0, y1) - y0]!,
  };
}

export const sizeClassOf = (s: Sil): SizeClass => {
  const r = (s.w + s.h) / 2;
  return r <= 10 ? 0 : r <= 16 ? 1 : r <= 23 ? 2 : 3;
};
/** Pick by size class. */
export const bySize = <T>(c: PartCtx, a: T, b: T, cc: T, d: T): T => [a, b, cc, d][c.size]!;

export interface Pt { x: number; y: number }
/** Point on the top edge, u in -1..1 across the body. */
export function topPt(c: PartCtx, u: number, sink = 1): Pt {
  const x = Math.round(c.sil.cx + u * (c.sil.w / 2 - 1));
  return { x, y: c.sil.top(x) + sink };
}
export function botPt(c: PartCtx, u: number, sink = 1): Pt {
  const x = Math.round(c.sil.cx + u * (c.sil.w / 2 - 1));
  return { x, y: c.sil.bot(x) - sink };
}
/** Point on a side edge: side -1 left/back, +1 right/front; v 0 top .. 1 bottom. */
export function sidePt(c: PartCtx, side: -1 | 1, v: number, sink = 1): Pt {
  const y = Math.round(c.sil.y0 + v * (c.sil.h - 1));
  return { x: side < 0 ? c.sil.left(y) + sink : c.sil.right(y) - sink, y };
}
/** Sides to draw for a symmetric part: both flanks front/back, or near + far in profile. */
export const sides = (c: PartCtx): (-1 | 1)[] => (c.view === 'right' ? [-1, 1] : [-1, 1]);

/** Ramp set of every material built so far (outline colors come from each part's own darkest shade). */
export function outlineRamps(): RampSet {
  const rs = new RampSet();
  for (const m of matCache.values()) { rs.add(m.r); rs.add(m.d); }
  return rs;
}
