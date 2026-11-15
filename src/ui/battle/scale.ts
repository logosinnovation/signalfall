// Robot size on the standoff: an integer pixel scale per sheet, picked from the idle silhouette so every robot reads big
// (about 27% of the screen height) and bosses read bigger still. Constant across poses; clamped to the space available.
import type { PixelImage, SpriteSheet } from '../../contracts/art';
import type { Layout } from './layout';

export type Tier = 'normal' | 'guardian' | 'lighthouse' | 'warden';

/** Opaque bounds of one frame, relative to the frame's top-left. */
export interface Sil { x: number; y: number; w: number; h: number }

const sils = new WeakMap<SpriteSheet, Sil>();

function bounds(img: PixelImage, sx: number, sy: number, fw: number, fh: number): Sil | null {
  let x0 = fw, y0 = fh, x1 = -1, y1 = -1;
  for (let y = 0; y < fh; y++) {
    const row = (sy + y) * img.w;
    for (let x = 0; x < fw; x++) {
      if (img.data[(row + sx + x) * 4 + 3]! > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Idle silhouette of a sheet (cached). Falls back to the whole frame. */
export function silOf(s: SpriteSheet): Sil {
  let r = sils.get(s);
  if (r) return r;
  const a = s.anims.idle_right ?? s.anims.idle_down;
  const fi = a?.frames[0] ?? 0;
  const cols = Math.max(1, Math.floor(s.image.w / s.frameW));
  const sx = (fi % cols) * s.frameW, sy = Math.floor(fi / cols) * s.frameH;
  r = bounds(s.image, sx, sy, s.frameW, s.frameH) ?? { x: 0, y: 0, w: s.frameW, h: s.frameH };
  sils.set(s, r);
  return r;
}

/** Target height as a fraction of the screen, per tier. */
const TARGET: Record<Tier, number> = { normal: 0.27, guardian: 0.37, lighthouse: 0.41, warden: 0.45 };
const MAX_SCALE: Record<Tier, number> = { normal: 6, guardian: 8, lighthouse: 8, warden: 9 };

/** Integer pixel scale for a sheet on this layout. */
export function scaleFor(s: SpriteSheet, tier: Tier, L: Layout): number {
  const sil = silOf(s);
  const h = Math.max(4, sil.h), w = Math.max(4, sil.w);
  // room: from just under the HUD down to the ground line; the width a robot may take on its half of the screen
  const roomH = Math.max(40, L.ground - (tier === 'normal' ? 78 : 60));
  // the two robots never overlap: each takes at most its share of the gap between the anchors
  const roomW = Math.max(40, (L.ex - L.px) * (tier === 'normal' ? 0.75 : 0.95));
  const want = Math.round((L.h * TARGET[tier]) / h);
  const fitH = Math.floor(roomH / h), fitW = Math.floor(roomW / w);
  return Math.max(2, Math.min(want, fitH, fitW, MAX_SCALE[tier]));
}

/** Tier of a side's robot for this engagement kind. */
export function tierOf(kind: string, side: 'player' | 'enemy'): Tier {
  if (side === 'player') return 'normal';
  if (kind === 'guardian' || kind === 'lighthouse' || kind === 'warden') return kind;
  return 'normal';
}
