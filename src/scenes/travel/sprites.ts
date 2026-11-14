// Pixel sprite drawing on the UI canvas for the space scenes: animated sheet frames at integer scale, mirrored or not.

import type { Engine, UI } from '@/engine';
import type { SpriteSheet } from '../../contracts/art';

const sheets = new Map<string, SpriteSheet | null>();

export function sheetOf(engine: Engine, id: string): SpriteSheet | null {
  if (sheets.has(id)) return sheets.get(id)!;
  let s: SpriteSheet | null = null;
  try {
    s = engine.art.sprite(id) ?? null;
  } catch {
    s = null;
  }
  if (!s || !s.image || s.frameW <= 0) {
    engine.warnOnce(`space:sprite:${id}`, `[space] missing sprite "${id}"`);
    s = null;
  }
  sheets.set(id, s);
  return s;
}

/** Cell index of the looping idle animation at time t (seconds). */
export function frameAt(s: SpriteSheet, t: number, anim = 'idle_down'): number {
  const a = s.anims[anim] ?? s.anims.idle_down;
  if (!a || !a.frames.length) return 0;
  const k = Math.floor(t * (a.fps || 6));
  const loop = a.loop !== false;
  const i = loop ? k % a.frames.length : Math.min(a.frames.length - 1, k);
  return a.frames[i] ?? 0;
}

export interface DrawOpts {
  t?: number;
  flip?: boolean;
  scale?: number;
  alpha?: number;
  /** Draw centred on (x, y) instead of top-left. */
  center?: boolean;
  anim?: string;
  /** Fixed cell instead of animating. */
  cell?: number;
}

/** Draw one frame of a sprite sheet. Returns the drawn size (0 when missing). */
export function drawSheet(ui: UI, engine: Engine, id: string, x: number, y: number, o: DrawOpts = {}): { w: number; h: number } {
  const s = sheetOf(engine, id);
  if (!s) return { w: 0, h: 0 };
  const cell = o.cell ?? frameAt(s, o.t ?? 0, o.anim);
  const cols = Math.max(1, Math.floor(s.image.w / s.frameW));
  const sx = (cell % cols) * s.frameW, sy = Math.floor(cell / cols) * s.frameH;
  const sc = Math.max(1, Math.round(o.scale ?? 1));
  const w = s.frameW * sc, h = s.frameH * sc;
  const px = Math.round(o.center ? x - w / 2 : x), py = Math.round(o.center ? y - h / 2 : y);
  ui.image(s.image, px, py, { sx, sy, sw: s.frameW, sh: s.frameH, scale: sc, flipX: o.flip, alpha: o.alpha ?? 1 });
  return { w, h };
}

/** Number of frames in an animation (1 when missing). */
export function animLength(engine: Engine, id: string, anim = 'idle_down'): { n: number; fps: number } {
  const s = sheetOf(engine, id);
  const a = s?.anims[anim] ?? s?.anims.idle_down;
  return { n: Math.max(1, a?.frames.length ?? 1), fps: a?.fps || 10 };
}
