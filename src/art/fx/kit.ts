// FX toolkit: frame-animated, emissive pixel effects. No outline pass (glows are lit shapes, not objects).
// Convention (see CATALOG_ships_fx.md): every sheet has `idle_down` (the effect, loop false for one-shots) and a
// `play` alias; frames are centred on the anchor unless a sprite says otherwise; projectiles face right.

import type { PixelImage, SpriteSheet } from '../../contracts/art';
import {
  RNG, buildSheet, createImage, ditherPick, getPixel, hash2, plot, setPixel, valueNoise, alpha, type AnimFrames, type Color,
} from '../lib/index';

export type Img = PixelImage;
export interface Ctx { img: Img; em: Img; w: number; h: number }

export interface FxOpts {
  fps: number;
  loop?: boolean;
  anchorX?: number;
  anchorY?: number;
  /** Frames drawn without an emissive mask (smoke). */
  noGlow?: boolean;
}

/** Build an fx sheet: draw(ctx, f, n) paints frame f of n. */
export function fxSheet(id: string, w: number, h: number, n: number, draw: (c: Ctx, f: number, n: number) => void, o: FxOpts): SpriteSheet {
  const frames: Img[] = [], ems: Img[] = [];
  for (let f = 0; f < n; f++) {
    const c: Ctx = { img: createImage(w, h), em: createImage(w, h), w, h };
    draw(c, f, n);
    frames.push(c.img);
    ems.push(c.em);
  }
  const anim: AnimFrames = { frames, fps: o.fps, loop: o.loop ?? true, ...(o.noGlow ? {} : { emissive: ems }) };
  const sheet = buildSheet(id, { idle_down: anim }, { anchorX: o.anchorX ?? Math.floor(w / 2), anchorY: o.anchorY ?? Math.floor(h / 2) });
  sheet.anims['play'] = { ...sheet.anims['idle_down']! };
  return sheet;
}

/** Plot a glowing pixel (colour and emissive share the colour). Bounds-checked by plot/setPixel. */
export function gp(c: Ctx, x: number, y: number, color: Color, glow: Color | 0 = color): void {
  x = Math.round(x); y = Math.round(y);
  setPixel(c.img, x, y, color);
  if (glow !== 0) setPixel(c.em, x, y, glow);
}

/** Plot a lit pixel with no glow. */
export function dp(c: Ctx, x: number, y: number, color: Color): void {
  setPixel(c.img, Math.round(x), Math.round(y), color);
  setPixel(c.em, Math.round(x), Math.round(y), 0);
}

export const FIRE = ['#ffffff', '#ffe2a8', '#ffb85c', '#ff8a3d', '#c4531e', '#7a2e10'] as const;
export const SMOKE = ['#141420', '#2a2731', '#443f4c', '#665f68', '#8d8284'] as const;

/** Heat 0..1 to a fire colour, dithered at band edges. */
export function heatColor(h: number, x: number, y: number): Color {
  const bands = [0.82, 0.62, 0.44, 0.28, 0.12];
  for (let i = 0; i < bands.length; i++) {
    if (h >= bands[i]!) {
      const below = bands[i]! - h < 0.06 && i + 1 < FIRE.length && ditherPick(x, y, (bands[i]! - h) / 0.06, 4);
      return FIRE[below ? i + 1 : i]!;
    }
  }
  return FIRE[5]!;
}

export interface FireballOpts {
  /** Lobe unevenness 0..1. */
  rough?: number;
  seed?: number;
  /** Hue: 'fire' (default) or custom ramp fn. */
  color?: (h: number, x: number, y: number) => Color;
  /** Fraction of time (0..1) after which what remains is dark smoke instead of fire. */
  smokeAt?: number;
  /** Squash vertically (0..1, 1 = round). */
  squash?: number;
}

/** A rough fireball: radius R at time t (0..1 of the whole effect), heat fading outwards and over time. */
export function fireball(c: Ctx, cx: number, cy: number, R: number, t: number, o: FireballOpts = {}): void {
  const seed = o.seed ?? 1, rough = o.rough ?? 0.5, sq = o.squash ?? 1;
  const smokeAt = o.smokeAt ?? 0.62;
  const x0 = Math.floor(cx - R * 1.5), x1 = Math.ceil(cx + R * 1.5), y0 = Math.floor(cy - R * 1.5), y1 = Math.ceil(cy + R * 1.5);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = x + 0.5 - cx, dy = (y + 0.5 - cy) / sq;
    const ang = Math.atan2(dy, dx);
    const lobe = 1 + rough * 0.55 * (valueNoise(Math.cos(ang) * 3 + 20, Math.sin(ang) * 3 + 20, seed, 1.4) - 0.5) * 2;
    const grain = (valueNoise(x, y, seed + 7, 2.5) - 0.5) * 0.22;
    const d = Math.hypot(dx, dy) / (R * lobe) + grain;
    if (d >= 1) continue;
    const heat = (1 - d) * (1.15 - t * 1.0);
    if (t < smokeAt) {
      if (heat < 0.06) continue;
      const col = o.color ? o.color(heat, x, y) : heatColor(heat, x, y);
      gp(c, x, y, col, heat > 0.28 ? col : 0);
    } else {
      // late frames: fading dark smoke with a few embers
      const keep = (1 - d) * (1 - (t - smokeAt) / (1 - smokeAt) * 0.85);
      if (keep < 0.18 || !ditherPick(x, y, Math.min(1, keep * 1.6), 4)) continue;
      const k = Math.min(4, Math.max(0, Math.floor(keep * 5.5)));
      dp(c, x, y, SMOKE[Math.max(1, k)]!);
      if (hash2(x, y, seed) < 0.04 * (1 - t)) gp(c, x, y, FIRE[4]!);
    }
  }
}

/** Thin ring of radius r (px) with thickness th, optional dithered gaps (0..1 = fraction kept). */
export function ring(c: Ctx, cx: number, cy: number, r: number, color: Color, glow: Color | 0 = color, th = 1, keep = 1, ry?: number): void {
  const rY = ry ?? r;
  const R = Math.max(r, rY) + th + 1;
  for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++) for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
    const d = Math.hypot((x + 0.5 - cx) / r, (y + 0.5 - cy) / rY) * Math.min(r, rY);
    if (Math.abs(d - Math.min(r, rY)) > th / 2 + 0.5) continue;
    if (keep < 1 && !ditherPick(x, y, keep, 4)) continue;
    gp(c, x, y, color, glow);
  }
}

/** Radial sparks: n short streaks leaving the centre between radii a and b. */
export function sparks(c: Ctx, cx: number, cy: number, n: number, a: number, b: number, seed: number, colors: readonly Color[], glow = true): void {
  const rng = new RNG(seed);
  for (let i = 0; i < n; i++) {
    const ang = rng.range(0, Math.PI * 2), r0 = a + rng.range(0, (b - a) * 0.4), r1 = b - rng.range(0, (b - a) * 0.3);
    const len = Math.max(1, Math.round(r1 - r0));
    for (let k = 0; k < len; k++) {
      const r = r0 + k;
      const col = colors[Math.min(colors.length - 1, Math.floor((k / len) * colors.length))]!;
      gp(c, cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, col, glow ? col : 0);
    }
  }
}

/** Four- or eight-point star flash (+ and optionally x). */
export function starburst(c: Ctx, cx: number, cy: number, arm: number, diag: number, core: Color, mid: Color, glow = true): void {
  for (let k = -arm; k <= arm; k++) {
    const a = Math.abs(k), col = a < arm * 0.35 ? core : a < arm * 0.7 ? mid : mid;
    gp(c, cx + k, cy, col, glow ? col : 0);
    gp(c, cx, cy + k, col, glow ? col : 0);
  }
  for (let k = -diag; k <= diag; k++) {
    gp(c, cx + k, cy + k, mid, glow ? mid : 0);
    gp(c, cx + k, cy - k, mid, glow ? mid : 0);
  }
  gp(c, cx, cy, core, core);
}

export { RNG, hash2, plot, getPixel, alpha, valueNoise, ditherPick };
