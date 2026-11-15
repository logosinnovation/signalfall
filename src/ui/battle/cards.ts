// Card drawing for the command-bar pages (moves, items, squad, learn) and the bar buttons.
import { COLORS, type UI } from '../../engine';
import { BAD, GOLD, GOOD, fit, safeIcon, type Rect } from '../kit';
import type { BattleState } from '../../systems/battle';
import { hpColor, TYPE_HEX } from './hud';
import { sheetFor } from './model';
import type { Entry } from './entries';

export function effLabel(eff: number | undefined): { text: string; color: string } | null {
  if (eff === undefined) return null;
  if (eff === 0) return { text: 'No effect', color: COLORS.muted };
  if (eff > 1) return { text: 'Overload', color: GOOD };
  if (eff < 1) return { text: 'Dampened', color: '#ffb85c' };
  return { text: 'Neutral', color: COLORS.dim };
}

function cardBack(ui: UI, r: Rect, sel: boolean, off: boolean, accent: string, t: number): void {
  ui.rect(r.x, r.y, r.w, r.h, COLORS.glassSolid, 0.94);
  ui.rect(r.x, r.y, 3, r.h, off ? COLORS.muted : accent, off ? 0.5 : 1);
  ui.frame(r.x, r.y, r.w, r.h, sel ? (off ? COLORS.edge : COLORS.edgeHi) : '#2a3150');
  if (sel && !off) {
    const pulse = 0.5 + Math.sin(t * 6) * 0.25;
    ui.frame(r.x - 1, r.y - 1, r.w + 2, r.h + 2, accent, pulse);
  }
  ui.markHot(r.x, r.y, r.w, r.h);
}

export function drawCard(ui: UI, b: BattleState, en: Entry, r: Rect, sel: boolean, t: number, revealed: boolean): void {
  const off = !!en.off;
  const a = off ? 0.45 : 1;
  const tc = en.move ? TYPE_HEX[en.move.type] ?? COLORS.accent : en.kind === 'keep' ? COLORS.dim : COLORS.accent;
  cardBack(ui, r, sel, off, tc, t);
  const x = r.x + 7;
  if (en.move && r.h < 40) {
    drawCompactMove(ui, b, en, r, revealed);
    return;
  }
  if (en.move) {
    const m = en.move;
    ui.text(fit(ui, m.name, r.w - 30), x, r.y + 4, { color: off ? COLORS.muted : COLORS.text, shadow: true });
    safeIcon(ui, `i_type_${m.type}`, r.x + r.w - 16, r.y + 3, 1, a);
    const cat = m.category === 'physical' ? 'PHYS' : m.category === 'tech' ? 'TECH' : 'STATUS';
    ui.text(`${m.type.toUpperCase()} ${cat}`, x, r.y + 17, { font: 'small', color: TYPE_HEX[m.type], alpha: a });
    const pow = m.power > 0 ? `POW ${m.power}` : 'POW -';
    const acc = m.accuracy > 100 ? 'ACC --' : `ACC ${m.accuracy}`;
    ui.text(`${pow}  ${acc}`, x, r.y + 26, { font: 'small', color: COLORS.dim, alpha: a });
    const en2 = m.cost > 0 ? `EN ${m.cost}` : 'EN 0';
    const short = b.player[b.pa] && b.player[b.pa]!.unit.energy < m.cost;
    ui.text(en2, r.x + r.w - 6, r.y + 26, { font: 'small', align: 'right', color: short ? BAD : '#6fb8ff' });
    if (off && en.off) ui.text(fit(ui, en.off, r.w - 12, 'small'), x, r.y + r.h - 10, { font: 'small', color: BAD });
    else if (revealed) {
      const el = effLabel(en.eff);
      if (el) ui.text(el.text.toUpperCase(), x, r.y + r.h - 10, { font: 'small', color: el.color });
    }
    return;
  }
  if (en.kind === 'unit' && en.unit !== undefined) {
    const f = b.player[en.unit]!;
    const sh = sheetFor(f.unit.species, false);
    const fw = Math.min(sh.frameW, 24), fh = Math.min(sh.frameH, 24);
    ui.image(sh.image, x, r.y + r.h - fh - 4, { sx: Math.floor((sh.frameW - fw) / 2), sy: sh.frameH - fh, sw: fw, sh: fh, alpha: f.unit.integrity > 0 ? 1 : 0.35 });
    const tx = x + 28;
    ui.text(fit(ui, en.label, r.w - 40), tx, r.y + 4, { color: off ? COLORS.muted : COLORS.text, shadow: true });
    ui.text(`Lv ${f.unit.level}`, tx, r.y + 16, { font: 'small', color: GOLD });
    const k = f.maxIntegrity ? f.unit.integrity / f.maxIntegrity : 0;
    ui.bar(tx, r.y + 25, r.w - 42, 5, f.unit.integrity, f.maxIntegrity, hpColor(k));
    ui.text(`${Math.ceil(f.unit.integrity)}/${f.maxIntegrity}`, r.x + r.w - 6, r.y + 16, { font: 'small', align: 'right', color: COLORS.dim });
    if (f.unit.status) safeIcon(ui, `i_status_${f.unit.status}`, r.x + r.w - 16, r.y + 3);
    // short cards (narrow screens) leave the reason to the text strip: it would sit on the integrity bar
    if (off && en.off && r.h >= 40) ui.text(fit(ui, en.off, r.w - 42, 'small'), tx, r.y + r.h - 10, { font: 'small', color: BAD });
    return;
  }
  // item / command / keep
  if (en.icon) safeIcon(ui, en.icon, x, r.y + 5, 1, a);
  const lx = en.icon ? x + 16 : x;
  ui.text(fit(ui, en.label, r.w - (lx - r.x) - 26), lx, r.y + 6, { color: off ? COLORS.muted : COLORS.text, shadow: true });
  if (en.count !== undefined) ui.text(`x${en.count}`, r.x + r.w - 6, r.y + 7, { font: 'small', align: 'right', color: en.count > 0 ? GOLD : COLORS.muted });
  if (off && en.off) ui.text(fit(ui, en.off, r.w - 12, 'small'), x, r.y + r.h - 10, { font: 'small', color: BAD });
  else ui.text(fit(ui, en.desc, r.w - 12, 'small'), x, r.y + r.h - 10, { font: 'small', color: COLORS.dim });
}

/** One bar button (root page). */
export function drawButton(ui: UI, en: Entry, r: Rect, sel: boolean, t: number, key: string, tight = false): void {
  const off = !!en.off;
  ui.rect(r.x, r.y, r.w, r.h, sel && !off ? '#1d2a52' : COLORS.glassSolid, 0.95);
  ui.frame(r.x, r.y, r.w, r.h, sel ? COLORS.accent : '#2a3150', sel ? 0.7 + Math.sin(t * 6) * 0.3 : 1);
  if (sel) ui.rect(r.x + 2, r.y + r.h - 3, r.w - 4, 1, COLORS.accent, 0.8);
  ui.markHot(r.x, r.y, r.w, r.h);
  const lw = ui.measure(en.label);
  const total = 14 + lw;
  if (tight || total > r.w - 6) {
    // tight bar (portrait): icon on top, small label under it
    const sl = fit(ui, en.label.toUpperCase(), r.w - 4, 'small');
    if (en.icon) safeIcon(ui, en.icon, Math.round(r.x + r.w / 2 - 6), r.y + 3, 1, off ? 0.4 : 1);
    ui.text(sl, r.x + r.w / 2, r.y + 17, { font: 'small', align: 'center', color: off ? COLORS.muted : sel ? '#ffffff' : COLORS.text });
    return;
  }
  const sx = Math.round(r.x + (r.w - total) / 2);
  if (en.icon) safeIcon(ui, en.icon, sx, r.y + 7, 1, off ? 0.4 : 1);
  ui.text(en.label, sx + 14, r.y + 8, { color: off ? COLORS.muted : sel ? '#ffffff' : COLORS.text, shadow: true });
  // key hint: a small keycap at the right edge, only when it clears the centred label
  if (key) {
    const kw = ui.font('small').measure(key) + 5;
    if (r.x + r.w - 5 - kw > sx + total + 4) {
      const kx = r.x + r.w - 5 - kw, ky = r.y + Math.round((r.h - 9) / 2);
      ui.frame(kx, ky, kw, 9, '#2a3150', 1);
      ui.text(key, kx + 3, ky + 2, { font: 'small', color: off ? COLORS.edge : COLORS.muted });
    }
  }
}

/** Two-line move card (narrow screens): name + type icon, then stats (or why it is greyed) and energy. */
function drawCompactMove(ui: UI, b: BattleState, en: Entry, r: Rect, revealed: boolean): void {
  const m = en.move!;
  const off = !!en.off;
  const x = r.x + 7;
  ui.text(fit(ui, m.name, r.w - 30), x, r.y + 4, { color: off ? COLORS.muted : COLORS.text, shadow: true });
  safeIcon(ui, `i_type_${m.type}`, r.x + r.w - 16, r.y + 3, 1, off ? 0.45 : 1);
  const short = b.player[b.pa] && b.player[b.pa]!.unit.energy < m.cost;
  ui.text(`EN ${m.cost}`, r.x + r.w - 6, r.y + 19, { font: 'small', align: 'right', color: short ? BAD : '#6fb8ff' });
  if (off && en.off) {
    ui.text(fit(ui, en.off, r.w - 44, 'small'), x, r.y + 19, { font: 'small', color: BAD });
    return;
  }
  const el = revealed ? effLabel(en.eff) : null;
  let lx = x;
  if (el) {
    ui.text(el.text.toUpperCase(), lx, r.y + 19, { font: 'small', color: el.color });
    lx += ui.font('small').measure(el.text.toUpperCase()) + 6;
  }
  const pow = m.power > 0 ? `POW ${m.power}` : 'POW -';
  const acc = m.accuracy > 100 ? 'ACC --' : `ACC ${m.accuracy}`;
  ui.text(fit(ui, `${pow}  ${acc}`, r.x + r.w - 44 - lx, 'small'), lx, r.y + 19, { font: 'small', color: TYPE_HEX[m.type] ?? COLORS.dim });
}
