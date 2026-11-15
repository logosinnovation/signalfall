// Drawing for the Squad screens: the squad strip (3 slots) and a robot's full detail card.

import { COLORS, type UI } from '../engine';
import type { GameState } from '../contracts/state';
import { normalizeSquad } from '../systems/upgrades';
import { fit, GOLD, GOOD, BAD } from './kit';
import { drawSpecies, moveStats, TYPE_COLOR, typeChips } from './robotview';
import { robotInfo, upgradeName, type RobotInfo } from './squadinfo';

export interface Box { x: number; y: number; w: number; h: number }

function intColor(i: RobotInfo): string {
  const k = i.integrity / Math.max(1, i.integrityMax);
  return k <= 0 ? BAD : k < 0.35 ? '#ffb85c' : GOOD;
}

/** Three slot cards: lead + 2 crew (empty slots dashed). Returns the strip height. */
export function drawSquadStrip(ui: UI, r: Box, s: GameState, accent: string, sel: string | null): number {
  const ids = ['lead', ...normalizeSquad(s)];
  const gap = 4, h = 44;
  const w = Math.floor((r.w - gap * 2) / 3);
  for (let k = 0; k < 3; k++) {
    const x = r.x + k * (w + gap), y = r.y + 2;
    const uid = ids[k];
    const on = !!uid && uid === sel;
    ui.rect(x, y, w, h, '#0b0e1f', 0.85);
    ui.frame(x, y, w, h, on ? '#ffffff' : accent, on ? 0.9 : 0.45);
    const info = uid ? robotInfo(s, uid) : null;
    if (!info) {
      ui.text(k === 0 ? 'NO ROBOT' : `SLOT ${k}`, x + w / 2, y + 12, { font: 'small', align: 'center', color: COLORS.muted });
      ui.text('EMPTY', x + w / 2, y + 22, { font: 'small', align: 'center', color: COLORS.dim });
      continue;
    }
    const sb = w < 120 ? 28 : 38;
    drawSpecies(ui, info.speciesId, x + 2, y + 2, sb, 40, { maxScale: 2 });
    const tx = x + sb + 4, tw = w - sb - 8;
    ui.text(fit(ui, info.name, tw, 'small'), tx, y + 4, { font: 'small', color: k === 0 ? GOLD : '#ffffff', markup: false });
    ui.text(`LV ${info.level}${k === 0 ? '  LEAD' : ''}`, tx, y + 13, { font: 'small', color: COLORS.dim });
    ui.bar(tx, y + 23, tw, 4, info.integrity, info.integrityMax, intColor(info));
    ui.text(`${info.integrity}/${info.integrityMax}`, tx, y + 30, { font: 'small', color: COLORS.muted });
  }
  return h + 6;
}

/** Full robot card: sprite, name, species, level, XP, integrity, types, stats, moves, traits, upgrades. */
export function drawRobotDetail(ui: UI, r: Box, info: RobotInfo, accent: string, note?: { text: string; color: string }): void {
  const box = Math.min(56, Math.floor(r.w * 0.3));
  ui.rect(r.x, r.y + 2, box, box, '#0b0e1f', 0.9);
  ui.frame(r.x, r.y + 2, box, box, accent, 0.7);
  drawSpecies(ui, info.speciesId, r.x + 2, r.y + 4, box - 4, box - 4, { maxScale: 3 });
  const tx = r.x + box + 6, tw = r.w - box - 8;
  ui.text(fit(ui, info.name, tw), tx, r.y + 3, { color: '#ffffff', shadow: true, markup: false });
  ui.text(fit(ui, `#${String(info.index).padStart(3, '0')} ${info.speciesName.toUpperCase()}  LV ${info.level}`, tw, 'small'), tx, r.y + 16, { font: 'small', color: accent, markup: false });
  typeChips(ui, info.types, tx, r.y + 25);
  const span = Math.max(1, info.xpTo - info.xpFrom);
  ui.bar(tx, r.y + 36, tw, 3, Math.max(0, info.xp - info.xpFrom), span, '#ffb85c');
  ui.text(info.level >= 50 ? 'MAX LEVEL' : `XP ${info.xp}/${info.xpTo}`, tx, r.y + 41, { font: 'small', color: COLORS.muted });
  ui.text(`${info.integrity}/${info.integrityMax}`, tx + tw, r.y + 41, { font: 'small', align: 'right', color: intColor(info) });
  ui.bar(tx, r.y + 49, tw, 4, info.integrity, info.integrityMax, intColor(info), { segments: 8 });
  let y = r.y + box + 8;
  // stats row
  const cw = Math.floor(r.w / 5);
  info.stats.forEach(([k, v], i) => {
    ui.text(k, r.x + i * cw, y, { font: 'small', color: COLORS.muted });
    ui.text(String(v), r.x + i * cw + ui.measure(k, 'small') + 3, y, { font: 'small', color: COLORS.text });
  });
  y += 10;
  ui.rect(r.x, y, r.w, 1, accent, 0.3);
  y += 3;
  for (const m of info.moves) {
    ui.rect(r.x, y + 2, 3, 6, TYPE_COLOR[m.type]);
    ui.text(fit(ui, m.name, r.w * 0.5, 'small'), r.x + 6, y + 1, { font: 'small', color: '#ffffff', markup: false });
    ui.text(moveStats(m), r.x + r.w, y + 1, { font: 'small', align: 'right', color: COLORS.dim });
    y += 9;
  }
  y += 2;
  const line = (k: string, v: string, col: string = COLORS.text) => {
    if (y > r.y + r.h - 20) return;
    ui.text(k, r.x, y, { font: 'small', color: COLORS.muted });
    ui.text(fit(ui, v, r.w - 52, 'small'), r.x + 50, y, { font: 'small', color: col, markup: false });
    y += 9;
  };
  line('TRAITS', info.traits.map((t) => t.name).join(', ') || 'None');
  line('UPGRADES', info.upgrades.map(upgradeName).join(', ') || 'None', info.upgrades.length ? GOOD : COLORS.dim);
  if (info.status) line('STATUS', info.status.toUpperCase(), BAD);
  if (note) ui.text(fit(ui, note.text, r.w, 'small'), r.x, r.y + r.h - 10, { font: 'small', color: note.color, markup: false });
}
