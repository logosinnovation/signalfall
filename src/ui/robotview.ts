// Small shared drawing helpers for robot screens (Squad, Signal Index, Robot Bay, Fabricator chips):
// a composed species sprite fitted into a box (restored look, or a flat "???" silhouette), type chips, move lines.
// Our own helpers on purpose: src/ui/battle is another module's (the engagement screen).

import type { UI } from '../engine';
import type { BattleType, MoveDef } from '../contracts/battle';
import type { PixelImage, SpriteSheet } from '../contracts/art';
import { composeSpecies } from '../art/battle';
import { hasSpecies, species } from '../systems/battle';

export const TYPE_COLOR: Readonly<Record<BattleType, string>> = {
  kinetic: '#d9b38c', thermal: '#ff8a3d', cryo: '#8fe3ff', ion: '#ffe14d', signal: '#c08bff',
};
export const TYPE_LABEL: Readonly<Record<BattleType, string>> = {
  kinetic: 'KINETIC', thermal: 'THERMAL', cryo: 'CRYO', ion: 'ION', signal: 'SIGNAL',
};

const sheets = new Map<string, SpriteSheet | null>();
const sils = new WeakMap<PixelImage, PixelImage>();

/** The composed, restored sheet of a species (cached; null if the art is unavailable). */
export function speciesSheet(id: string): SpriteSheet | null {
  if (sheets.has(id)) return sheets.get(id)!;
  let out: SpriteSheet | null = null;
  try {
    if (hasSpecies(id)) out = composeSpecies({ ...species(id).sprite, hushed: false });
  } catch (e) {
    console.warn('[ui] species art unavailable', id, e);
  }
  sheets.set(id, out);
  return out;
}

function silhouette(img: PixelImage): PixelImage {
  let m = sils.get(img);
  if (!m) {
    const data = new Uint8ClampedArray(img.data.length);
    for (let i = 0; i < data.length; i += 4) {
      if (img.data[i + 3]! > 0) {
        data[i] = 64;
        data[i + 1] = 74;
        data[i + 2] = 104;
        data[i + 3] = 255;
      }
    }
    m = { w: img.w, h: img.h, data };
    sils.set(img, m);
  }
  return m;
}

function idleFrame(s: SpriteSheet): number {
  for (const n of ['idle_right', 'idle_down']) {
    const a = s.anims[n];
    if (a?.frames.length) return a.frames[0]!;
  }
  return 0;
}

/**
 * Draw a species fitted into a box (integer scale, centered on the ground line). `sil` = flat unknown silhouette.
 * Returns false if there was nothing to draw.
 */
export function drawSpecies(ui: UI, id: string, x: number, y: number, w: number, h: number, o: { sil?: boolean; maxScale?: number; alpha?: number } = {}): boolean {
  const s = speciesSheet(id);
  if (!s) return false;
  const fw = s.frameW, fh = s.frameH;
  const sc = Math.max(1, Math.min(o.maxScale ?? 3, Math.floor(Math.min(w / fw, h / fh))));
  const cols = Math.max(1, Math.floor(s.image.w / fw));
  const fi = idleFrame(s);
  const sx = (fi % cols) * fw, sy = Math.floor(fi / cols) * fh;
  const dw = fw * sc, dh = fh * sc;
  const ox = Math.round(x + (w - dw) / 2);
  const oy = Math.round(y + Math.max(0, h - dh) / 2);
  const img = o.sil ? silhouette(s.image) : s.image;
  // big frames (bosses) can still overflow at scale 1: crop to the box
  const cw = Math.min(fw, Math.floor(w / sc)), ch = Math.min(fh, Math.floor(h / sc));
  const cx = sx + Math.floor((fw - cw) / 2), cy = sy + (fh - ch);
  ui.image(img, Math.max(ox, Math.round(x + (w - cw * sc) / 2)), Math.max(oy, Math.round(y + (h - ch * sc) / 2)), { scale: sc, sx: cx, sy: cy, sw: cw, sh: ch, alpha: o.alpha ?? 1 });
  return true;
}

/** A small colored type chip; returns its width. */
export function typeChip(ui: UI, t: BattleType, x: number, y: number): number {
  const label = TYPE_LABEL[t];
  const w = ui.measure(label, 'small') + 6;
  ui.rect(x, y, w, 8, TYPE_COLOR[t], 0.22);
  ui.rect(x, y, 1, 8, TYPE_COLOR[t], 0.9);
  ui.text(label, x + 3, y + 1, { font: 'small', color: TYPE_COLOR[t] });
  return w;
}

/** Chips for 1-2 types in a row; returns the end x. */
export function typeChips(ui: UI, types: readonly BattleType[], x: number, y: number): number {
  let cx = x;
  for (const t of types) cx += typeChip(ui, t, cx, y) + 3;
  return cx;
}

/** "PWR 60  EN 15  ACC 95" for a move (status moves: "STATUS  EN 15"). */
export function moveStats(m: MoveDef): string {
  const acc = m.accuracy > 100 ? 'SURE' : `${m.accuracy}%`;
  return `${m.category === 'status' ? 'STATUS' : `PWR ${m.power}`}  EN ${m.cost}  ACC ${acc}`;
}

export const MOVE_CAT_LABEL: Readonly<Record<MoveDef['category'], string>> = { physical: 'PHYSICAL', tech: 'TECH', status: 'STATUS' };

