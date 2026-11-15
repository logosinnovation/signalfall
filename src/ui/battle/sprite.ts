// Drawing one robot on the standoff: anim choice, frame, mirror, 3x scale, hurt flash silhouette, powered-down slump.
import type { UI } from '../../engine';
import type { PixelImage, SpriteSheet } from '../../contracts/art';
import { PX } from './layout';
import type { Vis } from './model';

const masks = new WeakMap<PixelImage, PixelImage>();

/** Flat-white silhouette of a sheet image (cached once per sheet). */
function maskOf(img: PixelImage): PixelImage {
  let m = masks.get(img);
  if (!m) {
    const data = new Uint8ClampedArray(img.data.length);
    for (let i = 0; i < data.length; i += 4) {
      if (img.data[i + 3]! > 0) {
        data[i] = 255;
        data[i + 1] = 255;
        data[i + 2] = 255;
        data[i + 3] = 255;
      }
    }
    m = { w: img.w, h: img.h, data };
    masks.set(img, m);
  }
  return m;
}

function anim(sheet: SpriteSheet, names: string[]): { frames: number[]; fps: number; loop: boolean } | null {
  for (const n of names) {
    const a = sheet.anims[n];
    if (a && a.frames.length) return { frames: a.frames, fps: a.fps || 6, loop: a.loop !== false };
  }
  return null;
}

/** Frame index for the robot's pose. */
export function frameFor(v: Vis, t: number): number {
  const s = v.sheet;
  let a: ReturnType<typeof anim> = null;
  let tt = t;
  if (v.pose === 'attack') {
    a = anim(s, ['attack_right', 'move_right', 'attack', 'idle_right']);
    tt = v.poseT;
  } else if (v.pose === 'hurt') {
    a = anim(s, s.anims.attack_right ? ['hurt', 'idle_right'] : ['idle_right', 'hurt']);
    tt = v.poseT;
  } else if (v.pose === 'down' || v.pose === 'gone') {
    a = anim(s, ['disabled', 'standby', 'die', 'hurt', 'idle_down']);
    tt = 99;
  } else a = anim(s, ['idle_right', 'idle_down']);
  if (!a) return 0;
  const n = a.frames.length;
  let i = Math.floor(tt * a.fps);
  i = a.loop && v.pose === 'idle' ? i % n : Math.min(n - 1, i);
  return a.frames[i] ?? a.frames[0]!;
}

/**
 * Draw the robot with its ground anchor at (ax, ay). The player faces right; enemies are the mirrored right view.
 * Returns the drawn box (for fx placement).
 */
export function drawRobot(ui: UI, v: Vis, ax: number, ay: number, t: number): { cx: number; cy: number; top: number; w: number; h: number } {
  const s = v.sheet;
  const fw = s.frameW, fh = s.frameH;
  const anx = s.anchorX ?? fw / 2, any = s.anchorY ?? fh;
  const flip = v.side === 'enemy';
  const cols = Math.max(1, Math.floor(s.image.w / fw));
  const fi = frameFor(v, t);
  const sx = (fi % cols) * fw, sy = Math.floor(fi / cols) * fh;
  const bob = v.pose === 'idle' ? Math.round(Math.sin(t * 2.4 + (flip ? 1.3 : 0)) * 1.5) : 0;
  const shk = v.shake > 0 ? Math.round(Math.sin(t * 70) * 4 * v.shake) : 0;
  const ox = Math.round(ax + v.dx + shk - (flip ? fw - anx : anx) * PX);
  const oy = Math.round(ay + v.dy + bob - any * PX);
  const box = { cx: ox + (fw * PX) / 2, cy: oy + (fh * PX) / 2, top: oy, w: fw * PX, h: fh * PX };
  if (v.alpha <= 0 || v.beam <= 0) return box;
  // ground shadow
  const shw = Math.round(fw * PX * 0.7);
  ui.rect(ax + v.dx - shw / 2, ay - 2, shw, 4, '#000000', 0.28 * v.alpha * v.beam);
  ui.rect(ax + v.dx - shw / 2 + 4, ay - 3, shw - 8, 1, '#000000', 0.18 * v.alpha * v.beam);
  const alpha = v.alpha * (v.pose === 'down' ? 0.75 : 1);
  if (v.beam < 1) {
    // swap beam: the sprite resolves row by row from the feet up
    const rows = Math.ceil(fh * v.beam);
    const sy2 = sy + fh - rows;
    ui.image(s.image, ox, oy + (fh - rows) * PX, { scale: PX, flipX: flip, sx, sy: sy2, sw: fw, sh: rows, alpha });
    ui.image(maskOf(s.image), ox, oy + (fh - rows) * PX, { scale: PX, flipX: flip, sx, sy: sy2, sw: fw, sh: Math.min(rows, 2), alpha: 0.9 });
    return box;
  }
  ui.image(s.image, ox, oy, { scale: PX, flipX: flip, sx, sy, sw: fw, sh: fh, alpha });
  if (v.flash > 0) ui.image(maskOf(s.image), ox, oy, { scale: PX, flipX: flip, sx, sy, sw: fw, sh: fh, alpha: Math.min(1, v.flash * 5) * 0.9 });
  return box;
}
