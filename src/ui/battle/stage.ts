// The standoff: backdrop at 3x, both robots on the horizon, fx, and the entry / exit wipe.
import { COLORS, type UI } from '../../engine';
import { backdrop } from '../../art/battle/index';
import { PX } from './layout';
import { drawRobot } from './sprite';
import { scaleFor, tierOf } from './scale';
import type { View } from './view';

export function drawStage(ui: UI, v: View): void {
  const { L } = v;
  const qx = v.quake > 0 ? Math.round(Math.sin(v.t * 83) * v.quake) : 0;
  const qy = v.quake > 0 ? Math.round(Math.cos(v.t * 71) * v.quake * 0.6) : 0;
  const bg = backdrop(v.b.setup.backdrop, Math.ceil(L.w / PX) + 2, Math.ceil(L.h / PX) + 2);
  ui.image(bg, -PX + qx, -PX + qy, { scale: PX });
  // a soft vignette band over the sky keeps the HUD readable
  ui.rect(0, 0, L.w, 64, '#05060f', 0.28);
  ui.rect(0, 64, L.w, 6, '#05060f', 0.14);
  // the floor under the command bar darkens toward the bottom
  ui.rect(0, L.strip.y - 8, L.w, L.h - L.strip.y + 8, '#05060f', 0.35);
  const kind = v.b.setup.kind;
  const et = tierOf(kind, 'enemy');
  const ps = scaleFor(v.p.sheet, 'normal', L), es = scaleFor(v.e.sheet, et, L);
  v.pBox = drawRobot(ui, v.p, L.px + qx, L.ground + qy, v.t, ps);
  v.eBox = drawRobot(ui, v.e, L.ex + qx, L.ground + qy, v.t, es, et);
  // hit effects scale with the robot they land on (nearest box picks the scale)
  v.fx.targets = [{ ...v.pBox, sc: ps }, { ...v.eBox, sc: es }];
  v.fx.draw(ui);
  if (v.tint) {
    const k = 1 - v.tint.t / v.tint.dur;
    if (k > 0) ui.rect(0, 0, L.w, L.h, v.tint.color, 0.35 * k);
  }
}

/**
 * Signal-static wipe. amount 0 = open, 1 = covered. The cover is a band of horizontal scanlines with static noise on
 * its leading edge, sweeping top to bottom (dir 1) or bottom to top (dir -1).
 */
export function drawWipe(ui: UI, amount: number, t: number, dir: 1 | -1): void {
  if (amount <= 0) return;
  const w = ui.w, h = ui.h;
  const edge = Math.round(h * Math.min(1, amount) * 1.15);
  const cover = Math.min(h, edge);
  const y0 = dir === 1 ? 0 : h - cover;
  ui.rect(0, y0, w, cover, '#05060f', 1);
  // scanlines over the covered part
  for (let y = y0; y < y0 + cover; y += 3) ui.rect(0, y, w, 1, COLORS.navy, 0.35);
  // static band on the leading edge
  const lead = dir === 1 ? cover : h - cover;
  let s = (Math.floor(t * 30) * 7919) & 0xffff;
  for (let i = 0; i < 90; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const x = s % w;
    const dy = ((s >> 8) % 22) * (dir === 1 ? 1 : -1);
    const len = 4 + ((s >> 4) % 26);
    const c = i % 5 === 0 ? COLORS.accent : i % 7 === 0 ? '#ff7ae6' : '#d6dde9';
    ui.rect(x, lead + dy - (dir === 1 ? 0 : 1), len, 1, c, 0.5 + ((s >> 12) % 50) / 100);
  }
  ui.rect(0, lead - 1, w, 2, COLORS.accent, 0.85);
  ui.rect(0, lead + (dir === 1 ? 1 : -3), w, 2, COLORS.accent, 0.25);
}

/** Scanline sweep: one bright line crossing the frozen world before the static wipe. */
export function drawSweep(ui: UI, k: number): void {
  if (k <= 0 || k >= 1) return;
  const y = Math.round(ui.h * k);
  ui.rect(0, y, ui.w, 1, '#ffffff', 0.9);
  ui.rect(0, y - 3, ui.w, 3, COLORS.accent, 0.35);
  ui.rect(0, 0, ui.w, y, COLORS.navy, 0.18);
}
