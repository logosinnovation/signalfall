// Shared helpers for biome set B (jungle, barren, toxic, crystal, terran) and the mission props.
// Pure TypeScript, no import-time side effects beyond constant ramps. env/kit and props/pk are only imported, never edited.

import type { PixelImage, SpriteSheet, TextureDef } from '../../../contracts/art';
import {
  createImage, setPixel, getPixel, fbm, hash2, buildSheet, autoOutline, blit, alpha, col, rect, hline, vline, stamp, line, heightLight, lambert, createArtLibrary,
  type Color,
} from '../../lib/index';
import { T, RS, mk, GRASS_T, GOLD, SAND, DIRT, ground, paint, grain, wp, wstamp, interior, maskOf, mkImg, tex, wslab, stain, type Img } from '../../env/kit';
import { blob, pole, box, plate, type Sphere } from '../../props/pk';

export { T, RS, mk, GRASS_T, GOLD, SAND, DIRT, ground, paint, grain, wp, wstamp, interior, maskOf, mkImg, tex, wslab, stain, blob, pole, box, plate };
export type { Img, Sphere, Color };

/** Clamp-indexed ramp lookup (a float index is floored). */
export function at(r: readonly Color[], i: number): Color {
  return r[Math.max(0, Math.min(r.length - 1, Math.floor(i)))]!;
}

/** Periodic fbm on the 16 px tile (every continuous tile field uses this so tiles repeat seamlessly). */
export function nz(x: number, y: number, seed: number, cell = 8, oct = 2): number {
  return fbm(x, y, seed, cell, oct, T);
}

/** Wrapped distance between two coordinates on the 16 px torus. */
export function wd(a: number, b: number): number {
  let d = a - b;
  if (d > 8) d -= 16;
  if (d < -8) d += 16;
  return d;
}

/** Deterministic points inside a tile, at least `margin` px from the edge and `minDist` px apart. */
export function spots(seed: number, n: number, margin = 3, minDist = 4): [number, number][] {
  const out: [number, number][] = [];
  const span = T - 2 * margin;
  for (let k = 0; k < n * 24 && out.length < n; k++) {
    const x = margin + Math.floor(hash2(k, 11, seed) * span);
    const y = margin + Math.floor(hash2(k, 12, seed) * span);
    if (out.every(([a, b]) => Math.hypot(a - x, b - y) >= minDist)) out.push([x, y]);
  }
  return out;
}

/** Plot a pixel only when it lies inside the interior zone of the tile (so edges stay shared between variants). */
export function ip(img: Img, x: number, y: number, c: Color, m = 2): void {
  if (x < m || y < m || x > T - 1 - m || y > T - 1 - m) return;
  setPixel(img, x, y, c);
}

/** Stamp that is clipped to the interior zone of a tile. */
export function istamp(img: Img, rows: readonly string[], x: number, y: number, key: Readonly<Record<string, Color>>, m = 2): void {
  for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j]!.length; i++) {
    const c = key[rows[j]![i]!];
    if (c !== undefined) ip(img, x + i, y + j, c, m);
  }
}

/** Colour a rectangle and the matching glow pixels. */
export interface PropCtx { img: Img; em: Img }

/** Colour pixel plus matching glow pixel. */
export function glo(c: PropCtx, x: number, y: number, color: Color, glowColor: Color = color): void {
  setPixel(c.img, x, y, color);
  setPixel(c.em, x, y, glowColor);
}

/** Glow-only pixel (mask only). */
export function emp(c: PropCtx, x: number, y: number, color: Color): void {
  setPixel(c.em, x, y, color);
}

export interface SpriteOpts {
  outline?: 'full' | 'selective' | 'none';
  /** Anchor in drawing coordinates (before the 1 px margin). Default bottom-centre. */
  anchorX?: number;
  anchorY?: number;
  frames?: number;
  fps?: number;
}

/**
 * Compose a prop sprite on a w x h drawing canvas. The sheet frame is (w+2) x (h+2): the extra 1 px margin on every
 * side carries the hue-matched outline. draw(ctx, frame) works in canvas coordinates (0..w-1, 0..h-1).
 * Glow pixels live in ctx.em (colour = glow colour); a glow pixel is dropped where the colour layer is transparent.
 */
export function spr(id: string, w: number, h: number, draw: (c: PropCtx, f: number) => void, o: SpriteOpts = {}): SpriteSheet {
  const n = o.frames ?? 1;
  const frames: Img[] = [];
  const ems: Img[] = [];
  let anyEm = false;
  for (let f = 0; f < n; f++) {
    const c: PropCtx = { img: createImage(w, h), em: createImage(w, h) };
    draw(c, f);
    const img = createImage(w + 2, h + 2), em = createImage(w + 2, h + 2);
    blit(img, c.img, 1, 1); blit(em, c.em, 1, 1);
    const out = o.outline === 'none' ? img : autoOutline(img, { ramps: RS, selective: o.outline === 'selective' });
    for (let y = 0; y < em.h; y++) for (let x = 0; x < em.w; x++) {
      if (alpha(getPixel(em, x, y)) === 0) continue;
      if (alpha(getPixel(out, x, y)) === 0) setPixel(em, x, y, 0);
      else anyEm = true;
    }
    frames.push(out); ems.push(em);
  }
  return buildSheet(id, {
    idle_down: { frames, fps: o.fps ?? 3, loop: true, emissive: anyEm ? ems : undefined },
  }, {
    anchorX: o.anchorX !== undefined ? o.anchorX + 1 : Math.floor((w + 2) / 2),
    anchorY: o.anchorY !== undefined ? o.anchorY + 1 : h + 2,
  });
}

/**
 * Copy of another registered texture under a new id (the registry rewrites ids in place, so never return the
 * original object). Falls back to `make()` when the source is not registered. Never throws on a missing source.
 */
export function aliasTexture(srcId: string, id: string, make: () => TextureDef): TextureDef {
  const src = createArtLibrary().texture(srcId);
  return src ? { ...src, id } : make();
}

/** Variant list helper: base image plus alternates, with duplicates of the quiet tiles to weight them. */
export function mix(base: Img, variants: Img[], o: { weights?: number[] } = {}): { image: Img; variants: Img[] } {
  const v: Img[] = [];
  variants.forEach((img, k) => { for (let i = 0; i < (o.weights?.[k] ?? 1); i++) v.push(img); });
  return { image: base, variants: v };
}

// ---------------------------------------------------------------- liquid

export interface LiquidOpts {
  r: readonly Color[];
  seed: number;
  /** Mean ramp index and amplitude of the slow field. */
  base: number;
  amp?: number;
  /** Wave direction (in 16 px cycles per tile) and speed (px per frame, whole numbers keep the loop seamless). */
  kx?: number;
  ky?: number;
  step?: number;
  /** Crest threshold (0..1, sine value) and strength. */
  crest?: number;
  crestLift?: number;
  warp?: number;
  /** Extra per-frame painting (bubbles, pads, glints). */
  overlay?: (img: Img, f: number) => void;
}

/** One frame of an animated liquid. Waves move by whole pixels per frame so 4 frames loop seamlessly. */
export function liquidFrame(o: LiquidOpts, f: number): Img {
  const img = createImage(T, T);
  const kx = o.kx ?? 1, ky = o.ky ?? 2, st = o.step ?? 4;
  paint(img, o.r, (x, y) => {
    const warp = fbm(x, y, o.seed + 1, 8, 2, T) * (o.warp ?? 3.4);
    const w = Math.sin(((x * kx + y * ky - f * st) / 16) * Math.PI * 2 + warp);
    const broken = fbm(x, y, o.seed + 3, 4, 2, T);
    let v = o.base + (fbm(x, y, o.seed + 2, 8, 2, T) - 0.5) * 2 * (o.amp ?? 0.45) + w * 0.2;
    const crest = o.crest ?? 0.82;
    if (w > crest && broken > 0.45) v += (o.crestLift ?? 1) + (w > 0.96 && broken > 0.55 ? 0.9 : 0);
    else if (w < -0.85) v -= 0.5;
    return v;
  }, 0.5);
  o.overlay?.(img, f);
  return img;
}

export function liquidTex(id: string, o: LiquidOpts, emissive?: Img): TextureDef {
  const frames = [0, 1, 2, 3].map((f) => liquidFrame(o, f));
  return tex(id, frames[0]!, { frames, fps: 3, ...(emissive ? { emissive } : {}) });
}

// ---------------------------------------------------------------- small drawing helpers

/** Draw a shaded leaf/frond along a line: rib plus leaflets to both sides. Colours from a ramp (dark..light). */
export function frond(img: Img, x0: number, y0: number, dx: number, dy: number, len: number, r: readonly Color[], o: { droop?: number; side?: number } = {}): void {
  for (let s = 0; s <= len; s++) {
    const t = s / len;
    const x = Math.round(x0 + dx * s), y = Math.round(y0 + dy * s + (o.droop ?? 0) * t * t);
    setPixel(img, x, y, r[Math.min(r.length - 1, 3)]!);
    const L = Math.max(1, Math.round((1 - t) * (o.side ?? 3) + 0.4));
    for (let k = 1; k <= L; k++) {
      setPixel(img, x, y + k, k === L ? r[1]! : r[2]!);
      if (k === 1) setPixel(img, x, y - 1, r[4 % r.length]!);
    }
  }
}

export { rect, hline, vline, stamp, line, createImage, setPixel, getPixel, hash2, fbm, col, heightLight, lambert };
