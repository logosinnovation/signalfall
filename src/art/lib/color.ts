// Color utilities. Colors are packed RGBA uint32 numbers (0xRRGGBBAA) internally;
// every public function also accepts '#rrggbb' / '#rrggbbaa' strings (type Color).
//
// Ramps are generated in OkLCh (perceptual) with hue shifting:
// shadows rotate toward cool blue-violet, highlights toward warm yellow — the
// classic pixel-art rule that keeps shading lively instead of muddy.

/** Packed 0xRRGGBBAA. */
export type RGBA = number;
/** Packed RGBA or a hex string. */
export type Color = RGBA | string;

export const TRANSPARENT: RGBA = 0;

export function rgba(r: number, g: number, b: number, a = 255): RGBA {
  return (((r & 255) << 24) | ((g & 255) << 16) | ((b & 255) << 8) | (a & 255)) >>> 0;
}
export const red = (c: RGBA): number => (c >>> 24) & 255;
export const green = (c: RGBA): number => (c >>> 16) & 255;
export const blue = (c: RGBA): number => (c >>> 8) & 255;
export const alpha = (c: RGBA): number => c & 255;

const hexCache = new Map<string, RGBA>();

/** Parse '#rgb', '#rrggbb' or '#rrggbbaa'. Invalid input yields magenta (never throws). */
export function hexToRgba(hex: string): RGBA {
  const cached = hexCache.get(hex);
  if (cached !== undefined) return cached;
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) h = h[0]! + h[0]! + h[1]! + h[1]! + h[2]! + h[2]!;
  if (h.length === 6) h += 'ff';
  let v: RGBA;
  if (h.length !== 8 || !/^[0-9a-fA-F]{8}$/.test(h)) v = rgba(255, 0, 255);
  else v = parseInt(h, 16) >>> 0;
  hexCache.set(hex, v);
  return v;
}

export function rgbaToHex(c: RGBA, withAlpha = false): string {
  const s = (n: number): string => n.toString(16).padStart(2, '0');
  return '#' + s(red(c)) + s(green(c)) + s(blue(c)) + (withAlpha ? s(alpha(c)) : '');
}

/** Resolve a Color (number or hex string) to packed RGBA. */
export function col(c: Color): RGBA {
  return typeof c === 'number' ? c >>> 0 : hexToRgba(c);
}

export function withAlpha(c: Color, a: number): RGBA {
  const v = col(c);
  return ((v & 0xffffff00) | (a & 255)) >>> 0;
}

/** Linear mix in sRGB space (t=0 → a, t=1 → b). */
export function mix(a: Color, b: Color, t: number): RGBA {
  const x = col(a), y = col(b);
  const l = (p: number, q: number): number => Math.round(p + (q - p) * t);
  return rgba(l(red(x), red(y)), l(green(x), green(y)), l(blue(x), blue(y)), l(alpha(x), alpha(y)));
}

/** Perceptual mix in OkLab. */
export function mixOk(a: Color, b: Color, t: number): RGBA {
  const p = toOklab(a), q = toOklab(b);
  return fromOklab(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t, alpha(col(a)));
}

/** Relative luminance 0..1 (sRGB-ish, fast). */
export function luma(c: Color): number {
  const v = col(c);
  return (0.2126 * red(v) + 0.7152 * green(v) + 0.0722 * blue(v)) / 255;
}

// ---------------------------------------------------------------- OkLab / OkLCh

const toLin = (u: number): number => {
  const x = u / 255;
  return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
};
const toSrgb = (x: number): number => {
  const v = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(Math.max(0, x), 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(v * 255)));
};

/** [L, a, b] with L in 0..1. */
export function toOklab(c: Color): [number, number, number] {
  const v = col(c);
  const r = toLin(red(v)), g = toLin(green(v)), b = toLin(blue(v));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function fromOklab(L: number, A: number, B: number, a = 255): RGBA {
  const l = Math.pow(L + 0.3963377774 * A + 0.2158037573 * B, 3);
  const m = Math.pow(L - 0.1055613458 * A - 0.0638541728 * B, 3);
  const s = Math.pow(L - 0.0894841775 * A - 1.291485548 * B, 3);
  return rgba(
    toSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    toSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    toSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    a,
  );
}

/** [L 0..1, C ~0..0.37, h degrees 0..360]. */
export function toOklch(c: Color): [number, number, number] {
  const [L, A, B] = toOklab(c);
  let h = (Math.atan2(B, A) * 180) / Math.PI;
  if (h < 0) h += 360;
  return [L, Math.hypot(A, B), h];
}

export function fromOklch(L: number, C: number, h: number, a = 255): RGBA {
  const r = (h * Math.PI) / 180;
  return fromOklab(Math.max(0, Math.min(1, L)), C * Math.cos(r), C * Math.sin(r), a);
}

/** Rotate hue h toward target by at most `deg` degrees (shortest way round). */
function hueToward(h: number, target: number, deg: number): number {
  let d = target - h;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  const step = Math.sign(d) * Math.min(Math.abs(d), Math.abs(deg));
  return (h + step + 360) % 360;
}

/** OkLCh hue of cool shadows (blue-violet) and warm highlights (yellow). */
export const COOL_HUE = 275;
export const WARM_HUE = 85;

export interface RampOpts {
  /** Index the base color lands on (default: middle-dark, e.g. 2 of 5). */
  baseIndex?: number;
  /** Lightness step between shades in OkLab L units (default 0.1). */
  step?: number;
  /** Max hue rotation per step in degrees (default 9). */
  hueShift?: number;
  /** Chroma multiplier for the darkest/lightest ends (default 0.85 / 0.7). */
  darkChroma?: number;
  lightChroma?: number;
}

/**
 * Build an n-shade ramp (darkest → lightest, 3..6 shades) around a base color.
 * Shadows get darker AND cooler, highlights lighter AND warmer.
 */
export function ramp(base: Color, n = 5, opts: RampOpts = {}): RGBA[] {
  const count = Math.max(2, Math.min(8, n | 0));
  const bi = Math.max(0, Math.min(count - 1, opts.baseIndex ?? Math.floor((count - 1) / 2)));
  const step = opts.step ?? 0.1;
  const hs = opts.hueShift ?? 9;
  const [L, C, h] = toOklch(base);
  const out: RGBA[] = [];
  for (let i = 0; i < count; i++) {
    const k = i - bi;
    if (k === 0) {
      out.push((col(base) | 255) >>> 0);
      continue;
    }
    const Li = L + k * step * (k < 0 ? 1 : 0.9);
    const hi = hueToward(h, k < 0 ? COOL_HUE : WARM_HUE, Math.abs(k) * hs);
    const far = Math.abs(k) / Math.max(1, k < 0 ? bi : count - 1 - bi);
    const cm = k < 0 ? 1 + ((opts.darkChroma ?? 0.85) - 1) * far : 1 + ((opts.lightChroma ?? 0.7) - 1) * far;
    out.push(fromOklch(Li, C * cm, hi) >>> 0);
  }
  return out;
}

/** Shift a single color along an implied ramp: steps < 0 darken+cool, > 0 lighten+warm. */
export function shiftColor(c: Color, steps: number, stepL = 0.08, hueShift = 8): RGBA {
  if (steps === 0) return col(c);
  const [L, C, h] = toOklch(c);
  const k = steps;
  const hi = hueToward(h, k < 0 ? COOL_HUE : WARM_HUE, Math.abs(k) * hueShift);
  const cm = k < 0 ? 1 - Math.min(0.3, Math.abs(k) * 0.05) : 1 - Math.min(0.4, k * 0.1);
  return fromOklch(L + k * stepL, C * cm, hi, alpha(col(c)));
}
export const darken = (c: Color, amt = 1): RGBA => shiftColor(c, -amt);
export const lighten = (c: Color, amt = 1): RGBA => shiftColor(c, amt);

/** Ink base used for outlines; hue-matched outlines are mixed toward it. */
export const INK: RGBA = hexToRgba('#141420');

/**
 * Darkest hue-matched shade for outlining a color: low lightness, keeps a hint
 * of the hue (never pure black), leaning cool.
 */
export function outlineOf(c: Color, strength = 1): RGBA {
  const [L, C, h] = toOklch(c);
  const targetL = 0.2 + 0.05 * (1 - strength);
  const hc = hueToward(h, COOL_HUE, 20);
  const o = fromOklch(Math.min(L, targetL), Math.min(C * 0.7, 0.07), hc);
  return mixOk(o, INK, 0.35);
}

/** Darkest member of a ramp (the outline color for that material). */
export function darkestOf(r: readonly Color[]): RGBA {
  let best = col(r[0] ?? INK), bl = 9;
  for (const c of r) {
    const l = toOklab(c)[0];
    if (l < bl) { bl = l; best = col(c); }
  }
  return best;
}

/** Convert a list of colors to packed RGBA. */
export function cols(list: readonly Color[]): RGBA[] {
  return list.map(col);
}

/** Squared perceptual distance between two colors. */
export function dist2(a: Color, b: Color): number {
  const p = toOklab(a), q = toOklab(b);
  return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
}

/** Nearest color in a palette (perceptual). */
export function nearest(c: Color, palette: readonly Color[]): RGBA {
  let best = col(palette[0] ?? c), bd = Infinity;
  for (const p of palette) {
    const d = dist2(c, p);
    if (d < bd) { bd = d; best = col(p); }
  }
  return best;
}

/**
 * A set of ramps you can step along: given any color that belongs to one of
 * the registered ramps, `step(c, -1)` returns the next darker shade of the same
 * ramp. Colors not in any ramp fall back to shiftColor().
 */
export class RampSet {
  private index = new Map<RGBA, { r: RGBA[]; i: number }>();
  constructor(ramps: readonly (readonly Color[])[] = []) {
    for (const r of ramps) this.add(r);
  }
  add(r: readonly Color[]): this {
    const packed = r.map((c) => col(c) | 0xff).map((c) => c >>> 0);
    packed.forEach((c, i) => { if (!this.index.has(c)) this.index.set(c, { r: packed, i }); });
    return this;
  }
  has(c: Color): boolean {
    return this.index.has(col(c));
  }
  /** Ramp containing c, or undefined. */
  rampOf(c: Color): RGBA[] | undefined {
    return this.index.get(col(c))?.r;
  }
  step(c: Color, delta: number): RGBA {
    const v = col(c);
    if (alpha(v) === 0) return v;
    const e = this.index.get(v);
    if (!e) return shiftColor(v, delta);
    const j = Math.max(0, Math.min(e.r.length - 1, e.i + delta));
    return e.r[j]!;
  }
  /** Darkest of c's ramp (or outlineOf(c) if unknown). */
  darkest(c: Color): RGBA {
    const e = this.index.get(col(c));
    return e ? e.r[0]! : outlineOf(c);
  }
}
