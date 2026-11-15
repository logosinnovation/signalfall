// The field-ability strip (bottom centre): six key slots (1-4 robot, Q/F role skills) with icon, key glyph, cooldown and
// lock level; a tooltip line for the slot you just used, and a hint line naming what the keys do when a unit is close.

import type { UI } from '../../engine';
import { NOTICE_RANGE } from './encounters';
import type { FieldAbilities } from './field';
import type { PlanetScene } from './scene';

const DIM = '#a9b4c9';
const SLOT = 22;
const GAP = 3;

export function drawFieldHud(ui: UI, sc: PlanetScene, field: FieldAbilities): void {
  const slots = field.slots();
  const w = slots.length * (SLOT + GAP) - GAP + 8;
  const x0 = Math.round(ui.w / 2 - w / 2);
  const y0 = ui.h - SLOT - 14;
  ui.panel(x0, y0 - 2, w, SLOT + 10);
  slots.forEach((sl, i) => {
    const x = x0 + 4 + i * (SLOT + GAP), y = y0 + 2;
    const off = sl.locked > 0;
    const lit = field.last.id === sl.id && (sc.units?.time ?? 0) - field.last.at < 0.6;
    ui.rect(x, y, SLOT, SLOT, lit ? '#6fe6ff' : i < 4 ? '#1d2a3f' : '#2a2238', lit ? 0.5 : 0.9);
    ui.icon(sl.icon, x + 5, y + 3, 1, off ? 0.3 : sl.cd > 0 ? 0.5 : 1);
    if (sl.cd > 0 && !off) {
      const frac = Math.min(1, sl.cd / Math.max(1, sl.use.cd));
      ui.rect(x, y + SLOT - Math.round(SLOT * frac), SLOT, Math.round(SLOT * frac), '#000000', 0.35);
    }
    ui.text(ui.input.glyph(sl.key), x + 1, y + SLOT - 7, { font: 'small', color: off ? '#5f6a80' : '#ffe2a8' });
    if (off) ui.text(`${sl.locked}`, x + SLOT - 1, y + 1, { font: 'small', align: 'right', color: DIM });
  });
  // tooltip: the slot just used, for a few seconds
  const now = sc.units?.time ?? 0;
  const used = slots.find((s) => s.id === field.last.id);
  let line = '';
  let color = '#f2f5fb';
  if (used && now - field.last.at < 3.5) line = `${used.name}: ${used.use.text}`;
  else {
    const p = sc.player;
    const close = p && sc.units?.live.some((u) => Math.hypot(u.actors[0]!.x - p.x, u.actors[0]!.z - p.z) < NOTICE_RANGE + 3);
    if (close) {
      line = slots.filter((s) => !s.locked && s.cd <= 0).slice(0, 4).map((s) => `[${ui.input.glyph(s.key)}] ${s.use.label}`).join('   ');
      color = '#ffe2a8';
    }
  }
  if (!line) return;
  // the gap between the bottom-left status panel and the bottom-right resources panel; a wider line is lifted above
  // them, and a long one wraps with the panel growing upward so every line sits inside it
  const free = ui.w - 280;
  const max = Math.min(ui.w - 24, 480);
  const l = ui.layout(line, 'small', max - 8);
  const lh = 7 * Math.max(1, l.lines);
  const tw = Math.min(max, l.width + 12);
  const tx = Math.round(ui.w / 2 - tw / 2);
  const bottom = tw > free ? Math.min(y0 - 4, ui.h - 58) : y0 - 4;
  ui.panel(tx, bottom - lh - 7, tw, lh + 7);
  ui.text(line, ui.w / 2, bottom - lh - 4, { font: 'small', align: 'center', color, maxWidth: max - 8 });
}
