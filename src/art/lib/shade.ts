// Lighting helpers. SIGNALFALL rule: light comes from the UPPER-LEFT.
// Highlights live on top/left-facing edges, shadows on bottom/right-facing edges.
// Never darken every edge uniformly (pillow shading) — every helper here is directional.

import type { PixelImage } from '../../contracts/art';
import { type Color, type RGBA, RampSet, col, alpha, outlineOf, shiftColor } from './color';
import { cloneImage, createImage, getPixel, setPixel } from './image';
import { ditherPick, plot, type PlotMode } from './draw';
import { masterRampSet } from './palette';

/** Default light direction (x right, y down, z toward viewer): upper-left, slightly front. */
export const LIGHT: readonly [number, number, number] = (() => {
  const v = [-0.55, -0.65, 0.52];
  const l = Math.hypot(v[0]!, v[1]!, v[2]!);
  return [v[0]! / l, v[1]! / l, v[2]! / l] as const;
})();

const opaque = (img: PixelImage, x: number, y: number): boolean => alpha(getPixel(img, x, y)) > 0;

export interface OutlineOpts {
  /** Fixed outline color. Default: darkest hue-matched shade of the adjacent fill. */
  color?: Color;
  /** Ramps used to find "darkest of the same ramp" (default: master ramps). */
  ramps?: RampSet;
  /** Include diagonal neighbours (thicker corners). Default false (crisp 1-px). */
  diagonals?: boolean;
  /**
   * Selective outline ("selout"): on top/left-facing edges the outline is only
   * `selectiveSteps` darker than the fill instead of the darkest shade, so the
   * lit side reads softer. Default false.
   */
  selective?: boolean;
  selectiveSteps?: number;
  /** Skip outlining below the shape (e.g. a sprite standing on the ground). Default false. */
  skipBottom?: boolean;
}

/**
 * Auto-outline: every transparent pixel touching an opaque pixel becomes a
 * 1-px outline colored with the darkest hue-matched shade of that neighbour.
 * Leave a 1-px transparent margin around shapes. Returns a NEW image.
 */
export function autoOutline(img: PixelImage, o: OutlineOpts = {}): PixelImage {
  const out = cloneImage(img);
  const rs = o.ramps ?? masterRampSet();
  const fixed = o.color === undefined ? undefined : col(o.color);
  const dirs: [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  if (o.diagonals) dirs.push([1, 1], [-1, 1], [1, -1], [-1, -1]);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    if (opaque(img, x, y)) continue;
    let src: RGBA | undefined, litSide = false;
    for (const [dx, dy] of dirs) {
      if (o.skipBottom && dy === -1 && dx === 0) continue;
      const c = getPixel(img, x + dx, y + dy);
      if (alpha(c) === 0) continue;
      src = c;
      // Outline pixel is above or left of the shape → lit side.
      litSide = dy > 0 || dx > 0;
      break;
    }
    if (src === undefined) continue;
    let oc: RGBA;
    if (fixed !== undefined) oc = fixed;
    else if (o.selective && litSide) oc = rs.has(src) ? rs.step(src, -(o.selectiveSteps ?? 2)) : shiftColor(src, -(o.selectiveSteps ?? 2) * 1.6);
    else oc = rs.has(src) ? rs.darkest(src) : outlineOf(src);
    setPixel(out, x, y, oc);
  }
  return out;
}

/** Outline color helper: darkest of c's ramp if known, else a hue-matched dark. */
export function outlineFor(c: Color, ramps: RampSet = masterRampSet()): RGBA {
  return ramps.has(c) ? ramps.darkest(c) : outlineOf(c);
}

export interface BevelOpts {
  ramps?: RampSet;
  /** Ramp steps added on top/left edges (default 1). */
  light?: number;
  /** Ramp steps removed on bottom/right edges (default 1). */
  dark?: number;
  /** Only touch pixels inside this rect. */
  rect?: { x: number; y: number; w: number; h: number };
  /** Only touch pixels of these colors. */
  only?: readonly Color[];
  /** Treat pixels of a different color as an edge too (bevel each material separately). */
  byColor?: boolean;
}

/**
 * Directional bevel: opaque pixels with a transparent (or, with byColor, differently
 * colored) neighbour ABOVE or LEFT get lighter; BELOW or RIGHT get darker.
 * Gives forms a lit top-left rim and a shaded bottom-right without pillow shading.
 */
export function bevel(img: PixelImage, o: BevelOpts = {}): PixelImage {
  const src = cloneImage(img);
  const rs = o.ramps ?? masterRampSet();
  const only = o.only ? new Set(o.only.map(col)) : undefined;
  const r = o.rect ?? { x: 0, y: 0, w: img.w, h: img.h };
  const L = o.light ?? 1, D = o.dark ?? 1;
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
    const c = getPixel(src, x, y);
    if (alpha(c) === 0 || (only && !only.has(c))) continue;
    const edge = (dx: number, dy: number): boolean => {
      const n = getPixel(src, x + dx, y + dy);
      return alpha(n) === 0 || (!!o.byColor && n !== c && rs.rampOf(n) !== rs.rampOf(c));
    };
    const top = edge(0, -1) || edge(-1, 0);
    const bot = edge(0, 1) || edge(1, 0);
    if (bot && D) setPixel(img, x, y, rs.step(c, -D));
    else if (top && L) setPixel(img, x, y, rs.step(c, L));
  }
  return img;
}

/**
 * Contact occlusion along a horizontal contact line at row y, x0..x1.
 * dir 'up' (default) darkens y, y-1, ... (the bottom of a wall/body sitting on something);
 * dir 'down' darkens y, y+1, ... (the floor right in front of a wall or under a prop).
 * Each row steps one ramp shade darker (o.steps), fading out with optional dither.
 */
export function contactShadow(
  img: PixelImage, x0: number, x1: number, y: number, depth = 2,
  o: { ramps?: RampSet; steps?: number; dither?: boolean; dir?: 'up' | 'down' } = {},
): void {
  const rs = o.ramps ?? masterRampSet();
  const sgn = o.dir === 'down' ? 1 : -1;
  for (let d = 0; d < depth; d++) {
    const yy = y + sgn * d;
    for (let x = x0; x <= x1; x++) {
      const c = getPixel(img, x, yy);
      if (alpha(c) === 0) continue;
      const strength = 1 - d / depth;
      if (o.dither && d > 0 && !ditherPick(x, yy, strength, 2)) continue;
      setPixel(img, x, yy, rs.step(c, -(o.steps ?? 1)));
    }
  }
}

/** Lambert term for a surface normal against the upper-left light, 0..1. */
export function lambert(nx: number, ny: number, nz: number, light: readonly [number, number, number] = LIGHT): number {
  const l = Math.hypot(nx, ny, nz) || 1;
  return Math.max(0, (nx * light[0] + ny * light[1] + nz * light[2]) / l);
}

export interface FormShadeOpts {
  light?: readonly [number, number, number];
  /** Ambient floor (0..1) so the shadow side never hits the outline shade. Default 0.18. */
  ambient?: number;
  /** Band-edge dither width (0..1). Default 0 (clean bands). */
  dither?: number;
  mode?: PlotMode;
  /** Ramp index range to use, default full ramp. Leave the darkest out for outlines. */
  minIndex?: number;
  maxIndex?: number;
  /** Specular pop: pixels above this light get the max index. */
  specular?: number;
}

function shadeFromLight(r: readonly Color[], lit: number, x: number, y: number, o: FormShadeOpts): RGBA {
  const lo = o.minIndex ?? 0, hi = o.maxIndex ?? r.length - 1;
  const amb = o.ambient ?? 0.18;
  const t = Math.max(0, Math.min(1, amb + (1 - amb) * lit));
  if (o.specular !== undefined && lit >= o.specular) return col(r[hi]!);
  const n = hi - lo + 1;
  let v = t * n;
  let i = Math.floor(Math.min(n - 0.0001, v));
  const dw = o.dither ?? 0;
  if (dw > 0) {
    const f = v - i;
    if (f > 1 - dw && i + 1 < n && ditherPick(x, y, (f - (1 - dw)) / dw, 4)) i += 1;
  }
  return col(r[lo + i]!);
}

/** Shade a filled ellipse as a sphere/dome lit from the upper-left (no pillow). */
export function shadeSphere(img: PixelImage, cx: number, cy: number, rx: number, ry: number, r: readonly Color[], o: FormShadeOpts = {}): void {
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
    for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
      const nx = (x - cx) / (rx + 0.5), ny = (y - cy) / (ry + 0.5);
      const d = nx * nx + ny * ny;
      if (d > 1) continue;
      const nz = Math.sqrt(1 - d);
      plot(img, x, y, shadeFromLight(r, lambert(nx, ny, nz, o.light), x, y, o), o.mode ?? 'normal');
    }
  }
}

/** Shade a vertical cylinder occupying a rect (light from the left). */
export function shadeCylinder(img: PixelImage, x0: number, y0: number, w: number, h: number, r: readonly Color[], o: FormShadeOpts = {}): void {
  for (let x = 0; x < w; x++) {
    const nx = w <= 1 ? 0 : (x / (w - 1)) * 2 - 1;
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx));
    const lit = lambert(nx, -0.25, nz, o.light);
    for (let y = 0; y < h; y++) plot(img, x0 + x, y0 + y, shadeFromLight(r, lit, x0 + x, y0 + y, o), o.mode ?? 'normal');
  }
}

/**
 * Three-quarter-view box: a lit TOP face (`top` rows tall) above a FRONT face.
 * Top face = lightest band, front face = base with a lit left column and a
 * shaded right column, plus contact occlusion at the bottom. `r` is a ramp of
 * at least 4 shades (darkest → lightest); index 0 is reserved for the outline.
 */
export function shadeBox(img: PixelImage, x: number, y: number, w: number, h: number, top: number, r: readonly Color[], o: { mode?: PlotMode; rim?: boolean } = {}): void {
  const n = r.length, m = o.mode ?? 'normal';
  const C = (i: number): RGBA => col(r[Math.max(0, Math.min(n - 1, i))]!);
  const iTop = n - 1, iFront = n - 3 >= 1 ? n - 3 : 1, iLeft = iFront + 1, iRight = Math.max(1, iFront - 1);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let c: RGBA;
    if (j < top) c = C(j === 0 && o.rim !== false ? iTop : iTop - (j === top - 1 && top > 2 ? 1 : 0));
    else if (j === top && o.rim !== false) c = C(iLeft);
    else if (i === 0) c = C(iLeft);
    else if (i === w - 1) c = C(iRight);
    else if (j === h - 1) c = C(iRight);
    else c = C(iFront);
    plot(img, x + i, y + j, c, m);
  }
}

/** Build an emissive mask: pixels whose color is in `colors` keep their color, others are transparent. */
export function emissiveMask(img: PixelImage, colors: readonly Color[]): PixelImage {
  const set = new Set(colors.map(col));
  const out = createImage(img.w, img.h);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const c = getPixel(img, x, y);
    if (alpha(c) > 0 && set.has(c)) setPixel(out, x, y, c);
  }
  return out;
}

/** Count opaque pixels whose 4 neighbours are all a different color (stray "orphan" pixels). */
export function countOrphans(img: PixelImage): number {
  let n = 0;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const c = getPixel(img, x, y);
    if (alpha(c) === 0) continue;
    if (getPixel(img, x + 1, y) !== c && getPixel(img, x - 1, y) !== c && getPixel(img, x, y + 1) !== c && getPixel(img, x, y - 1) !== c) n++;
  }
  return n;
}

export interface HeightLightOpts {
  /** Height-to-slope gain (bigger = more relief). Default 1. */
  strength?: number;
  light?: readonly [number, number, number];
  /** Sample height with wrap-around (tileable textures). Default true. */
  wrap?: boolean;
}

/**
 * Light a height field: returns, per pixel, the lambert term (0..1) of the
 * surface whose height is hf(x, y), lit from the upper-left. Use it for
 * terrain/rock textures, then quantize with rampAt()/rampIndex(). With wrap,
 * hf is sampled modulo w/h so the result tiles if hf is periodic.
 * A flat surface returns lambert(0,0,1) ≈ LIGHT[2].
 */
export function heightLight(w: number, h: number, hf: (x: number, y: number) => number, o: HeightLightOpts = {}): Float32Array {
  const s = o.strength ?? 1, wrap = o.wrap ?? true;
  const H = (x: number, y: number): number => hf(wrap ? ((x % w) + w) % w : x, wrap ? ((y % h) + h) % h : y);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * 0.5 * s;
    const dy = (H(x, y + 1) - H(x, y - 1)) * 0.5 * s;
    out[y * w + x] = lambert(-dx, -dy, 1, o.light);
  }
  return out;
}
