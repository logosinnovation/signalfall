// Screen layout for the engagement (virtual UI canvas: 360+ px tall, width follows the aspect ratio).
import type { UI } from '../../engine';
import { horizonY } from '../../art/battle/index';
import type { Rect } from '../kit';

export const PX = 3;

export interface Layout {
  w: number;
  h: number;
  /** Ground line where both robots stand. */
  ground: number;
  horizon: number;
  /** Robot anchor x (player left, enemy right). */
  px: number;
  ex: number;
  /** Command bar and the one-line text strip above it. */
  bar: Rect;
  strip: Rect;
  /** Card area (submenus) above the strip. */
  cards: Rect;
  /** HUD panels. */
  enemy: Rect;
  player: Rect;
  narrow: boolean;
}

export function layoutOf(ui: UI): Layout {
  const w = ui.w, h = ui.h;
  const narrow = w < 560;
  const bh = Math.ceil(h / PX);
  const horizon = horizonY(bh) * PX;
  const barH = 26;
  const bar = { x: 8, y: h - barH - 6, w: w - 16, h: barH };
  const strip = { x: 8, y: bar.y - 19, w: w - 16, h: 17 };
  // robots stand clear of the move cards (one 46px row wide, two 30px rows narrow) so their feet stay visible
  const movesTop = strip.y - 3 - (narrow ? 64 : 46);
  const ground = Math.min(h - 70, movesTop - 7, Math.round(horizon + h * 0.11));
  const cardH = narrow ? 96 : 54;
  const cards = { x: 8, y: strip.y - cardH - 3, w: w - 16, h: cardH };
  const pw = Math.min(176, Math.floor((w - 24) / 2));
  return {
    w, h, ground, horizon, narrow,
    px: Math.round(w * (narrow ? 0.26 : 0.28)),
    ex: Math.round(w * (narrow ? 0.74 : 0.72)),
    bar, strip, cards,
    enemy: { x: w - pw - 8, y: 8, w: pw, h: 44 },
    player: { x: 8, y: 8, w: pw, h: 44 },
  };
}
