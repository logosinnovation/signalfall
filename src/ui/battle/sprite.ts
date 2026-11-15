// Drawing one robot on the standoff: anim choice, frame, mirror, integer scale (scale.ts), hurt flash, boss aura, slump.
import type { UI } from '../../engine';
import type { PixelImage, SpriteSheet } from '../../contracts/art';
import { silOf, type Tier } from './scale';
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


export interface RobotBox { cx: number; cy: number; top: number; w: number; h: number }

const AURA: Record<string, string> = { guardian: '#ff3d6a', lighthouse: '#ffe08a', warden: '#c08bff' };

/**
 * Draw the robot with its ground anchor at (ax, ay) at integer scale sc. The player faces right; enemies are the
 * mirrored right view. Bosses get a pulsing aura outline and a ground glow. Returns the silhouette box (fx placement).
 */
export function drawRobot(ui: UI, v: Vis, ax: number, ay: number, t: number, sc: number, tier: Tier = 'normal'): RobotBox {
  const s = v.sheet;
  const fw = s.frameW, fh = s.frameH;
  const anx = s.anchorX ?? fw / 2, any = s.anchorY ?? fh;
  const flip = v.side === 'enemy';
  const cols = Math.max(1, Math.floor(s.image.w / fw));
  const fi = frameFor(v, t);
  const sx = (fi % cols) * fw, sy = Math.floor(fi / cols) * fh;
  const k = sc / 3; // motion offsets were authored for 3x
  const bob = v.pose === 'idle' ? Math.round(Math.sin(t * 2.4 + (flip ? 1.3 : 0)) * 1.5 * k) : 0;
  const shk = v.shake > 0 ? Math.round(Math.sin(t * 70) * 4 * v.shake * k) : 0;
  const dx = Math.round(v.dx * k), dy = Math.round(v.dy * k);
  const ox = Math.round(ax + dx + shk - (flip ? fw - anx : anx) * sc);
  const oy = Math.round(ay + dy + bob - any * sc);
  const sil = silOf(s);
  const silX = flip ? fw - sil.x - sil.w : sil.x;
  const box = { cx: ox + (silX + sil.w / 2) * sc, cy: oy + (sil.y + sil.h / 2) * sc, top: oy + sil.y * sc, w: sil.w * sc, h: sil.h * sc };
  if (v.alpha <= 0 || v.beam <= 0) return box;
  const a0 = v.alpha * v.beam;
  const aura = AURA[tier];
  // ground shadow (and a boss glow pool)
  const shw = Math.round(sil.w * sc * 0.8);
  if (aura) ui.rect(ax + dx - shw / 2 - 8, ay - 4, shw + 16, 7, aura, (0.18 + Math.sin(t * 3) * 0.06) * a0);
  ui.rect(ax + dx - shw / 2, ay - 2, shw, 4, '#000000', 0.3 * a0);
  ui.rect(ax + dx - shw / 2 + 4, ay - 3, shw - 8, 1, '#000000', 0.18 * a0);
  const alpha = v.alpha * (v.pose === 'down' ? 0.75 : 1);
  const opt = { scale: sc, flipX: flip, sx, sy, sw: fw, sh: fh };
  if (v.beam < 1) {
    // swap beam: the sprite resolves row by row from the feet up
    const rows = Math.ceil(fh * v.beam);
    const sy2 = sy + fh - rows;
    ui.image(s.image, ox, oy + (fh - rows) * sc, { ...opt, sy: sy2, sh: rows, alpha });
    ui.image(maskOf(s.image), ox, oy + (fh - rows) * sc, { ...opt, sy: sy2, sh: Math.min(rows, 2), alpha: 0.9 });
    return box;
  }
  if (aura && v.pose !== 'down') drawAura(ui, s.image, ox, oy, opt, aura, t, alpha);
  ui.image(s.image, ox, oy, { ...opt, alpha });
  if (v.flash > 0) ui.image(maskOf(s.image), ox, oy, { ...opt, alpha: Math.min(1, v.flash * 5) * 0.9 });
  return box;
}

/** Pulsing outline: the silhouette offset by one scaled pixel in four directions, tinted by a color wash on top. */
function drawAura(ui: UI, img: PixelImage, ox: number, oy: number, opt: { scale: number; flipX: boolean; sx: number; sy: number; sw: number; sh: number }, color: string, t: number, alpha: number): void {
  const m = tintOf(img, color);
  const d = Math.max(2, Math.round(opt.scale * 0.7));
  const a = (0.45 + Math.sin(t * 4) * 0.2) * alpha;
  for (const [x, y] of [[-d, 0], [d, 0], [0, -d], [0, d]] as const) ui.image(m, ox + x, oy + y, { ...opt, alpha: a });
  const d2 = d * 2;
  for (const [x, y] of [[-d2, 0], [d2, 0], [0, -d2]] as const) ui.image(m, ox + x, oy + y, { ...opt, alpha: a * 0.35 });
}

const tints = new Map<string, WeakMap<PixelImage, PixelImage>>();

/** Flat-colored silhouette of a sheet image (cached per color). */
function tintOf(img: PixelImage, color: string): PixelImage {
  let byImg = tints.get(color);
  if (!byImg) tints.set(color, (byImg = new WeakMap()));
  let m = byImg.get(img);
  if (!m) {
    const r = parseInt(color.slice(1, 3), 16), g = parseInt(color.slice(3, 5), 16), b = parseInt(color.slice(5, 7), 16);
    const data = new Uint8ClampedArray(img.data.length);
    for (let i = 0; i < data.length; i += 4) {
      if (img.data[i + 3]! > 0) {
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = 255;
      }
    }
    m = { w: img.w, h: img.h, data };
    byImg.set(img, m);
  }
  return m;
}
