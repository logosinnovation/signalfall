// Big centred banners (boss titles, "next robot steps in", Warden phase changes) and the beats that raise them.
import { COLORS, type UI } from '../../engine';
import { restartBattleMusic, sfx } from './audio';
import type { BGen } from './co';
import type { View } from './view';

/** Raise a banner; it ages in the modal's update and clears itself. */
export function showBanner(v: View, text: string, sub: string, color: string, dur = 1.4): void {
  v.banner = { text, sub, color, t: 0, dur };
}

/** Draw the current banner: a slab that slides in, holds, and slides out, with scanline trim. */
export function drawBanner(ui: UI, v: View): void {
  const b = v.banner;
  if (!b) return;
  const inK = Math.min(1, b.t / 0.18), outK = Math.min(1, Math.max(0, (b.dur - b.t) / 0.22));
  const k = Math.min(inK, outK);
  if (k <= 0) return;
  const big = ui.font('big');
  const h = b.sub ? 40 : 28;
  // under the robots' feet, above the text strip (the robots stay in full view)
  const y = Math.round(Math.min(v.L.ground + 8, v.L.strip.y - h - 4));
  const w = ui.w;
  const slab = Math.round(w * k);
  const x0 = Math.round((w - slab) / 2);
  ui.rect(x0, y, slab, h, '#05060f', 0.82);
  ui.rect(x0, y, slab, 1, b.color, 0.9);
  ui.rect(x0, y + h - 1, slab, 1, b.color, 0.9);
  for (let yy = y + 3; yy < y + h - 2; yy += 3) ui.rect(x0, yy, slab, 1, b.color, 0.06);
  if (k < 0.6) return;
  const a = (k - 0.6) / 0.4;
  const slide = Math.round((1 - inK) * 30);
  ui.text(b.text, w / 2 + slide, y + 5, { font: 'big', align: 'center', color: b.color, shadow: true, alpha: a });
  if (b.sub) ui.text(b.sub, w / 2 - slide, y + 9 + big.lineHeight, { align: 'center', color: COLORS.text, alpha: a });
}

/** Banner and wait (hurried by confirm / fast-forward). */
export function* bannerBeat(v: View, text: string, sub: string, color: string, dur = 1.2): BGen {
  showBanner(v, text, sub, color, dur);
  if (v.instant) return;
  yield dur * 0.75;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

/** The Warden reconfigures between phases: quake, white-out flash, music swell, the new name on a banner. */
export function* phaseBeat(v: View, phase: number, total: number, name: string): BGen {
  sfx('explosion_big', { volume: 0.9 });
  v.quake = 10;
  v.tint = { color: '#ffffff', t: 0, dur: 0.6 };
  v.fx.burst(v.L.ex, v.L.ground - 60, 40, ['#c08bff', '#ffffff', '#ff7ae6'], { speed: 160, g: 30, spread: 20 });
  restartBattleMusic('warden');
  sfx('static_burst', { volume: 0.6 });
  yield* bannerBeat(v, name.toUpperCase(), `Phase ${ROMAN[phase] ?? phase + 1} of ${total}`, '#c08bff', 1.6);
}
