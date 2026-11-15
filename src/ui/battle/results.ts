// Results card: outcome, XP per robot (bars fill, level ups), salvage, the rebooted robot, Signal Index new entries.
import { COLORS, type UI } from '../../engine';
import type { EngagementResult, RobotUnit } from '../../contracts/battle';
import { ITEMS } from '../../contracts/gameplay';
import { species, xpForLevel, type BattleState } from '../../systems/battle';
import { BAD, GOLD, GOOD, fit, keyHint, safeIcon } from '../kit';
import { sheetFor, unitLabel } from './model';

export interface ResultsData {
  res: EngagementResult;
  /** Squad before the engagement (levels / xp to animate from). */
  before: Record<string, { level: number; xp: number }>;
  units: RobotUnit[];
  newSpecies: string[];
}

export function resultsData(b: BattleState, res: EngagementResult, before: ResultsData['before'], seenBefore: string[]): ResultsData {
  return {
    res, before, units: b.player.map((f) => f.unit),
    newSpecies: res.seen.filter((id) => !seenBefore.includes(id)),
  };
}

const TITLE: Record<string, [string, string]> = {
  win: ['ENGAGEMENT WON', GOOD], lose: ['SIGNAL LOST', BAD], withdrew: ['WITHDREW', '#ffb85c'],
};

export function drawResults(ui: UI, d: ResultsData, t: number, k: number): void {
  const w = Math.min(ui.w - 24, 380);
  const rows = d.units.length;
  const extra = (Object.keys(d.res.salvaged).length ? 22 : 0) + (d.res.rebooted.length ? 38 : 0) + (d.newSpecies.length ? 16 : 0);
  const h = 44 + rows * 24 + extra + 18;
  const x = Math.round((ui.w - w) / 2);
  const y = Math.round(Math.max(8, (ui.h - h) / 2 - 20 + (1 - k) * 20));
  const [title, color] = TITLE[d.res.outcome] ?? ['ENGAGEMENT OVER', COLORS.text];
  ui.panel(x, y, w, h, { accent: color, solid: true, alpha: Math.min(1, k * 1.5) });
  ui.text(title, x + w / 2, y + 6, { font: 'big', align: 'center', color, shadow: true });
  ui.text(`${d.res.turns} turn${d.res.turns === 1 ? '' : 's'}`, x + w - 8, y + 8, { font: 'small', align: 'right', color: COLORS.muted });
  let yy = y + 34;
  const fill = Math.min(1, Math.max(0, (t - 0.3) / 1.2));
  for (const u of d.units) {
    const was = d.before[u.uid] ?? { level: u.level, xp: u.xp };
    const gained = d.res.xp[u.uid] ?? 0;
    const sh = sheetFor(u.species, false);
    const fw = Math.min(sh.frameW, 20), fh = Math.min(sh.frameH, 20);
    ui.image(sh.image, x + 8, yy + 20 - fh, { sx: Math.floor((sh.frameW - fw) / 2), sy: sh.frameH - fh, sw: fw, sh: fh });
    ui.text(fit(ui, unitLabel(u), 110), x + 32, yy + 1, { color: COLORS.text });
    const xpNow = Math.round(was.xp + gained * fill);
    let lv = was.level;
    while (lv < u.level && xpNow >= xpForLevel(lv + 1)) lv++;
    const lo = xpForLevel(lv), hi = xpForLevel(lv + 1);
    ui.text(`Lv ${lv}`, x + 32, yy + 12, { font: 'small', color: GOLD });
    const bx = x + 150, bw = w - 150 - 64;
    ui.bar(bx, yy + 4, bw, 6, xpNow - lo, Math.max(1, hi - lo), '#c08bff');
    ui.text(gained ? `+${Math.round(gained * fill)} XP` : '-', x + w - 8, yy + 3, { align: 'right', color: gained ? '#d9b8ff' : COLORS.muted });
    if (lv > was.level) ui.text('LEVEL UP!', bx, yy + 13, { font: 'small', color: Math.floor(t * 4) % 2 ? GOLD : '#ffffff' });
    yy += 24;
  }
  const salv = Object.entries(d.res.salvaged).filter(([, n]) => n > 0);
  if (salv.length) {
    ui.text('SALVAGE', x + 8, yy + 3, { font: 'small', color: COLORS.dim });
    let sx = x + 54;
    for (const [id, n] of salv) {
      const def = ITEMS.find((i) => i.id === id);
      safeIcon(ui, def?.icon ?? `i_${id}`, sx, yy);
      const s = `${def?.name ?? id} x${n}`;
      ui.text(s, sx + 14, yy + 2, { color: COLORS.text });
      sx += 22 + ui.measure(s);
      if (sx > x + w - 40) break;
    }
    yy += 22;
  }
  for (const u of d.res.rebooted.slice(0, 1)) {
    ui.rect(x + 8, yy, w - 16, 34, '#14283a', 0.9);
    ui.frame(x + 8, yy, w - 16, 34, GOOD, 0.8);
    const sh = sheetFor(u.species, false);
    const fw = Math.min(sh.frameW, 28), fh = Math.min(sh.frameH, 28);
    ui.image(sh.image, x + 12, yy + 32 - fh, { sx: Math.floor((sh.frameW - fw) / 2), sy: sh.frameH - fh, sw: fw, sh: fh });
    ui.text(`${species(u.species).name} rebooted`, x + 46, yy + 5, { color: GOOD });
    ui.text(`Lv ${u.level}  -  joined your crew`, x + 46, yy + 18, { font: 'small', color: COLORS.dim });
    yy += 38;
  }
  if (d.newSpecies.length) {
    const names = d.newSpecies.map((id) => `#${species(id).index} ${species(id).name}`).join(', ');
    ui.text('SIGNAL INDEX', x + 8, yy + 3, { font: 'small', color: COLORS.accent });
    ui.text(fit(ui, `New entry: ${names}`, w - 90), x + 76, yy + 1, { color: '#ffffff' });
    yy += 16;
  }
  if (t > 0.6) keyHint(ui, x + w / 2 - 34, y + h - 13, ui.input.glyph('confirm'), 'Continue');
}
