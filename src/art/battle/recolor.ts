// Base-sheet preparation for composeSpecies: restored vs hushed looks, drained palettes, palette mutation.

import type { PixelImage, SpriteSheet } from '../../contracts/art';
import {
  type RGBA, PAL, alpha, cloneImage, fromOklch, getPixel, rgba, setPixel, sheetFrame, toOklch,
} from '../lib/index';

const rgbKey = (c: RGBA): number => (c >>> 8) & 0xffffff;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** Copy a whole sheet (deep image copies) so recoloring never touches the registry's cached sheet. */
export function cloneSheet(s: SpriteSheet): SpriteSheet {
  const o: SpriteSheet = { ...s, image: cloneImage(s.image), anims: {} };
  for (const [k, a] of Object.entries(s.anims)) o.anims[k] = { ...a, frames: [...a.frames] };
  if (s.emissive) o.emissive = cloneImage(s.emissive);
  return o;
}

function copyCell(dst: PixelImage, src: PixelImage, fw: number, fh: number, di: number, si: number, sw: number): void {
  const dc = Math.floor(dst.w / fw), sc = Math.floor(sw / fw);
  const dx = (di % dc) * fw, dy = Math.floor(di / dc) * fh, sx = (si % sc) * fw, sy = Math.floor(si / sc) * fh;
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) setPixel(dst, dx + x, dy + y, getPixel(src, sx + x, sy + y));
}

/**
 * Restored look of a hushed machine: its idle/move cells come from the crew twin; every other cell
 * (attack, hurt, die, disabled) is recolored through a hushed to crew color map learned from the pairs.
 */
export function restoreFromTwin(hushed: SpriteSheet, crew: SpriteSheet): SpriteSheet {
  const out = cloneSheet(hushed);
  const fw = hushed.frameW, fh = hushed.frameH;
  if (crew.frameW !== fw || crew.frameH !== fh) return out;
  const votes = new Map<number, Map<number, number>>();
  const vote = (a: RGBA, b: RGBA): void => {
    if (a === b) return;
    let m = votes.get(a);
    if (!m) { m = new Map(); votes.set(a, m); }
    m.set(b, (m.get(b) ?? 0) + 1);
  };
  const replaced = new Set<number>();
  for (const [name, a] of Object.entries(hushed.anims)) {
    const b = crew.anims[name];
    if (!b || b.frames.length !== a.frames.length) continue;
    a.frames.forEach((ci, j) => {
      if (replaced.has(ci)) return;
      const f1 = sheetFrame(hushed.image, fw, fh, ci), f2 = sheetFrame(crew.image, fw, fh, b.frames[j]!);
      for (let i = 0; i < f1.data.length; i += 4) {
        if (f1.data[i + 3] && f2.data[i + 3]) {
          const c1 = rgba(f1.data[i]!, f1.data[i + 1]!, f1.data[i + 2]!), c2 = rgba(f2.data[i]!, f2.data[i + 1]!, f2.data[i + 2]!);
          vote(rgbKey(c1), rgbKey(c2));
        }
      }
      replaced.add(ci);
    });
  }
  // learn the map first, then swap the cells
  const map = new Map<number, number>();
  for (const [a, m] of votes) {
    let best = a, bn = 0;
    for (const [b, n] of m) if (n > bn) { bn = n; best = b; }
    map.set(a, best);
  }
  const recolor = (img: PixelImage): void => {
    for (let i = 0; i < img.data.length; i += 4) {
      if (!img.data[i + 3]) continue;
      const k = (img.data[i]! << 16) | (img.data[i + 1]! << 8) | img.data[i + 2]!;
      const r = map.get(k);
      if (r !== undefined) { img.data[i] = r >> 16; img.data[i + 1] = (r >> 8) & 255; img.data[i + 2] = r & 255; }
    }
  };
  recolor(out.image);
  if (out.emissive) recolor(out.emissive);
  for (const [name, a] of Object.entries(hushed.anims)) {
    const b = crew.anims[name];
    if (!b || b.frames.length !== a.frames.length) continue;
    const done = new Set<number>();
    a.frames.forEach((ci, j) => {
      if (done.has(ci)) return;
      done.add(ci);
      copyCell(out.image, crew.image, fw, fh, ci, b.frames[j]!, crew.image.w);
      if (out.emissive && crew.emissive) copyCell(out.emissive, crew.emissive, fw, fh, ci, b.frames[j]!, crew.image.w);
    });
  }
  return out;
}

const HUSH_GREY = [[0x1a, 0x14, 0x22], [0x2f, 0x26, 0x39], [0x46, 0x3b, 0x53], [0x62, 0x56, 0x6f], [0x85, 0x7a, 0x91], [0xa2, 0x98, 0xad]] as const;
const MAGENTA = [PAL.magenta[2], PAL.magenta[3], PAL.magenta[4]] as const;

/** Drain a restored sheet into the hushed look: grey-violet shell by luma, magenta glow. */
export function drainSheet(s: SpriteSheet): SpriteSheet {
  const out = cloneSheet(s);
  const em = out.emissive;
  for (let i = 0; i < out.image.data.length; i += 4) {
    const d = out.image.data;
    if (!d[i + 3]) continue;
    const lum = clamp01((0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!) / 255);
    const glow = em !== undefined && em.data[i + 3] !== 0;
    let r: number, g: number, b: number;
    if (glow) {
      const hex = MAGENTA[Math.min(2, Math.floor(lum * 3))]!;
      [r, g, b] = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
      if (em) { em.data[i] = r; em.data[i + 1] = g; em.data[i + 2] = b; }
    } else {
      const j = Math.min(HUSH_GREY.length - 1, Math.floor(Math.pow(lum, 0.9) * HUSH_GREY.length));
      [r, g, b] = HUSH_GREY[j]!;
    }
    d[i] = r; d[i + 1] = g; d[i + 2] = b;
  }
  return out;
}

export interface Mutation { hue: number; sat: number; bright: number; keepGlow: boolean }

/** Palette mutation in OkLCh. Glow pixels keep their hue when `keepGlow` (hushed magenta optics). */
export function mutateSheet(s: SpriteSheet, m: Mutation): SpriteSheet {
  if (m.hue === 0 && m.sat === 1 && m.bright === 1) return s;
  const out = cloneSheet(s);
  const cache = new Map<number, number>();
  const map = (r: number, g: number, b: number): number => {
    const k = (r << 16) | (g << 8) | b;
    let v = cache.get(k);
    if (v !== undefined) return v;
    const [L, C, h] = toOklch(rgba(r, g, b));
    const c = fromOklch(Math.max(0.04, Math.min(0.98, L * m.bright)), Math.min(0.37, C * m.sat), h + m.hue);
    v = (c >>> 8) & 0xffffff;
    cache.set(k, v);
    return v;
  };
  const em = out.emissive;
  const d = out.image.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const glow = em !== undefined && em.data[i + 3] !== 0;
    if (glow && m.keepGlow) continue;
    const v = map(d[i]!, d[i + 1]!, d[i + 2]!);
    d[i] = v >> 16; d[i + 1] = (v >> 8) & 255; d[i + 2] = v & 255;
    if (glow && em) { em.data[i] = d[i]!; em.data[i + 1] = d[i + 1]!; em.data[i + 2] = d[i + 2]!; }
  }
  return out;
}
export { alpha };
