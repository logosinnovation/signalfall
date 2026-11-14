// Sprite-sheet builder: named animations of PixelImage frames in, contract SpriteSheet out.
// Layout: one row per animation (in insertion order), frames left→right. A frame
// object reused by a later animation is stored once and referenced by index.

import type { AnimDef, PixelImage, SpriteSheet, TextureDef } from '../../contracts/art';
import { binarizeAlpha, blit, createImage } from './image';

export interface AnimFrames {
  frames: readonly PixelImage[];
  fps: number;
  loop?: boolean;
  /** Optional per-frame glow masks (same size as the frames). */
  emissive?: readonly (PixelImage | undefined)[];
}

export interface BuildSheetOpts {
  anchorX?: number;
  anchorY?: number;
  hover?: number;
}

/**
 * Pack animations into a SpriteSheet. All frames must share one size.
 * Alpha is forced to 0/255. An emissive sheet (same size) is built if any
 * animation supplies masks.
 */
export function buildSheet(id: string, anims: Readonly<Record<string, AnimFrames>>, o: BuildSheetOpts = {}): SpriteSheet {
  const names = Object.keys(anims);
  const first = names.length ? anims[names[0]!]!.frames[0] : undefined;
  const fw = first?.w ?? 16, fh = first?.h ?? 16;
  let cols = 1;
  for (const n of names) cols = Math.max(cols, anims[n]!.frames.length);

  // Assign cells: each animation's new frames start a fresh row.
  const placed: { img: PixelImage; em?: PixelImage; cell: number }[] = [];
  const seen = new Map<PixelImage, number>();
  const out: Record<string, AnimDef> = {};
  let row = 0;
  for (const n of names) {
    const a = anims[n]!;
    const idx: number[] = [];
    let col = 0;
    a.frames.forEach((f, k) => {
      const em = a.emissive?.[k];
      const prev = seen.get(f);
      if (prev !== undefined && !em) { idx.push(prev); return; }
      const cell = row * cols + col++;
      placed.push({ img: f, em, cell });
      if (!seen.has(f)) seen.set(f, cell);
      idx.push(cell);
    });
    if (col > 0) row++;
    out[n] = { frames: idx, fps: a.fps, loop: a.loop ?? true };
  }

  const image = createImage(fw * cols, fh * Math.max(1, row));
  const hasEm = placed.some((p) => p.em);
  const emissive = hasEm ? createImage(image.w, image.h) : undefined;
  for (const p of placed) {
    const x = (p.cell % cols) * fw, y = Math.floor(p.cell / cols) * fh;
    blit(image, p.img, x, y, { skipTransparent: false });
    if (emissive && p.em) blit(emissive, p.em, x, y, { skipTransparent: false });
  }
  binarizeAlpha(image);
  if (emissive) binarizeAlpha(emissive);
  const sheet: SpriteSheet = { id, image, frameW: fw, frameH: fh, anims: out };
  if (emissive) sheet.emissive = emissive;
  if (o.anchorX !== undefined) sheet.anchorX = o.anchorX;
  if (o.anchorY !== undefined) sheet.anchorY = o.anchorY;
  if (o.hover !== undefined) sheet.hover = o.hover;
  return sheet;
}

/** Convenience: a TextureDef from images. */
export function buildTexture(id: string, image: PixelImage, extra: Omit<TextureDef, 'id' | 'image'> = {}): TextureDef {
  return { id, image, ...extra };
}

/** Recolor a sheet (and its emissive mask) through `fn`, returning a new sheet with a new id. */
export function recolorSheet(sheet: SpriteSheet, id: string, fn: (img: PixelImage) => PixelImage): SpriteSheet {
  const s: SpriteSheet = { ...sheet, id, image: fn(sheet.image), anims: { ...sheet.anims } };
  if (sheet.emissive) s.emissive = fn(sheet.emissive);
  return s;
}
