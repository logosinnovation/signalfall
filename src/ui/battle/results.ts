// Results card: outcome, XP per robot (bars fill, level ups), salvage, the rebooted robot, Signal Index new entries.
import { COLORS, type UI } from '../../engine';
import type { EngagementResult, RobotUnit } from '../../contracts/battle';
import { ITEMS } from '../../contracts/gameplay';
import { species, statsOf, type BattleState } from '../../systems/battle';
import { silOf } from './scale';
import { BAD, GOLD, GOOD, fit, keyHint, safeIcon } from '../kit';
import { sheetFor, unitLabel } from './model';
import { xpFrame } from './xpanim';

export interface ResultsData {
  res: EngagementResult;
  /** Squad before the engagement (levels / xp to animate from). */
  before: Record<string, { level: number; xp: number }>;
  units: RobotUnit[];
  newSpecies: string[];
  /** A Training Sim round: nothing was at stake, a loss is not a Signal lost. */
  training?: boolean;
}

export function resultsData(b: BattleState, res: EngagementResult, before: ResultsData['before'], seenBefore: string[]): ResultsData {
  return {
    res, before, units: b.player.map((f) => f.unit),
    newSpecies: res.seen.filter((id) => !seenBefore.includes(id)),
    training: b.setup.kind === 'training',
  };
}

const TITLE: Record<string, [string, string]> = {
  win: ['ENGAGEMENT WON', GOOD], lose: ['SIGNAL LOST', BAD], withdrew: ['WITHDREW', '#ffb85c'],
};
/** Training Sim: a cleared or ended simulation, never a Signal lost. */
const SIM_TITLE: Record<string, [string, string]> = {
  win: ['SIM CLEARED', GOOD], lose: ['SIMULATION ENDED', '#7fd1ff'], withdrew: ['SIM ENDED', '#7fd1ff'],
};

export function drawResults(ui: UI, d: ResultsData, t: number, k: number): void {
  const w = Math.min(ui.w - 24, 380);
  const rowsH = d.units.reduce((n, u) => n + rowH(d, u), 0);
  const salvN = Object.values(d.res.salvaged).filter((n) => n > 0).length;
  const extra = (salvN ? 14 + Math.ceil(salvN / 2) * 14 : d.res.outcome === 'lose' ? 13 : 0) + (d.res.rebooted.length ? 52 : 0) + (d.newSpecies.length ? 16 : 0);
  const h = 44 + rowsH + extra + 18;
  const x = Math.round((ui.w - w) / 2);
  const y = Math.round(Math.max(8, (ui.h - h) / 2 - 20 + (1 - k) * 20));
  const [title, color] = (d.training ? SIM_TITLE : TITLE)[d.res.outcome] ?? ['ENGAGEMENT OVER', COLORS.text];
  ui.panel(x, y, w, h, { accent: color, solid: true, alpha: Math.min(1, k * 1.5) });
  ui.text(title, x + w / 2, y + 6, { font: 'big', align: 'center', color, shadow: true });
  if (w >= 340) ui.text(`${d.res.turns} turn${d.res.turns === 1 ? '' : 's'}`, x + w - 8, y + 8, { font: 'small', align: 'right', color: COLORS.muted });
  let yy = y + 34;
  for (const u of d.units) {
    const was = d.before[u.uid] ?? { level: u.level, xp: u.xp };
    const gained = d.res.xp[u.uid] ?? 0;
    const sh = sheetFor(u.species, false);
    const fw = Math.min(sh.frameW, 20), fh = Math.min(sh.frameH, 20);
    ui.image(sh.image, x + 8, yy + 20 - fh, { sx: Math.floor((sh.frameW - fw) / 2), sy: sh.frameH - fh, sw: fw, sh: fh });
    ui.text(fit(ui, unitLabel(u), Math.min(110, Math.round(w * 0.42) - 36)), x + 32, yy + 1, { color: COLORS.text });
    const f = xpFrame(was, gained, u.level, t);
    const lv = f.lv;
    ui.text(`Lv ${lv}`, x + 32, yy + 12, { font: 'small', color: GOLD });
    const bx = x + Math.min(150, Math.round(w * 0.42)), bw = x + w - 64 - bx;
    ui.bar(bx, yy + 4, bw, 6, Math.min(f.cur, f.max), f.max, '#c08bff');
    if (f.flash > 0) {
      // the full bar flashes white as the level lands
      ui.rect(bx - 1, yy + 3, bw + 2, 8, '#ffffff', 0.85 * f.flash);
      ui.rect(bx - 3, yy + 1, bw + 6, 12, GOLD, 0.25 * f.flash);
    }
    ui.text(gained ? `+${f.shown} XP` : '-', x + w - 8, yy + 3, { align: 'right', color: gained ? '#d9b8ff' : COLORS.muted });
    if (f.levelled) {
      ui.text('LEVEL UP!', bx, yy + 13, { font: 'small', color: f.flash > 0 || Math.floor(t * 4) % 2 ? GOLD : '#ffffff' });
      drawGains(ui, { ...u, level: was.level }, { ...u, level: lv }, x + 32, yy + 23, w - 40);
    }
    yy += rowH(d, u);
  }
  const salv = Object.entries(d.res.salvaged).filter(([, n]) => n > 0);
  const lost = d.res.outcome === 'lose';
  if (lost) {
    // a loss is not a reward screen: say plainly what came home
    const msg = d.training ? 'The simulation ended. Your squad is restored.' : salv.length ? 'Kept from before the squad went down:' : 'Nothing was recovered from the field.';
    ui.text(fit(ui, msg, w - 16, 'small'), x + 8, yy + 3, { font: 'small', color: d.training ? '#7fd1ff' : COLORS.dim });
    yy += 13;
  } else if (salv.length) {
    ui.text('SALVAGE', x + 8, yy + 3, { font: 'small', color: COLORS.dim });
    ui.rect(x + 50, yy + 5, w - 58, 1, COLORS.edge, 0.6);
    yy += 13;
  }
  if (salv.length) {
    const cw = Math.floor((w - 16) / 2);
    salv.forEach(([id, n], i) => {
      const def = ITEMS.find((it) => it.id === id);
      const sx = x + 8 + (i % 2) * cw, sy = yy + Math.floor(i / 2) * 14;
      safeIcon(ui, def?.icon ?? `i_${id}`, sx, sy);
      ui.text(fit(ui, def?.name ?? id, cw - 50), sx + 18, sy + 2, { color: COLORS.text });
      ui.text(`x${n}`, sx + cw - 8, sy + 2, { align: 'right', color: lost ? COLORS.dim : GOLD });
    });
    yy += Math.ceil(salv.length / 2) * 14 + 3;
  }
  for (const u of d.res.rebooted.slice(0, 1)) {
    drawRebootCard(ui, u, x + 8, yy, w - 16, t);
    yy += 52;
  }
  if (d.newSpecies.length) {
    const names = d.newSpecies.map((id) => `#${species(id).index} ${species(id).name}`).join(', ');
    ui.text('SIGNAL INDEX', x + 8, yy + 3, { font: 'small', color: COLORS.accent });
    ui.text(fit(ui, `New entry: ${names}`, w - 90), x + 76, yy + 1, { color: '#ffffff' });
    yy += 16;
  }
  if (t > 0.6) keyHint(ui, x + w / 2 - 34, y + h - 13, ui.input.glyph('confirm'), 'Continue');
}

/** Row height of one squad robot (taller when it levelled up: the stat gains line). */
function rowH(d: ResultsData, u: RobotUnit): number {
  const was = d.before[u.uid];
  return was && u.level > was.level ? 34 : 24;
}

const GAIN: [keyof ReturnType<typeof statsOf>, string][] = [
  ['integrity', 'INT'], ['attack', 'ATK'], ['defense', 'DEF'], ['tech', 'TEC'], ['shielding', 'SHD'], ['speed', 'SPD'],
];

/** "+4 INT +2 ATK ..." between two levels of the same robot. */
function drawGains(ui: UI, a: RobotUnit, b: RobotUnit, x: number, y: number, w: number): void {
  const sa = statsOf(a), sb = statsOf(b);
  let cx = x;
  for (const [k, label] of GAIN) {
    const d = sb[k] - sa[k];
    if (d <= 0) continue;
    const s = `${label} +${d}`;
    const sw = ui.font('small').measure(s) + 8;
    if (cx + sw > x + w) break;
    ui.text(s, cx, y, { font: 'small', color: GOOD });
    cx += sw;
  }
}

/** The rebooted robot: big restored sprite, name, level, types and a short lore line. */
function drawRebootCard(ui: UI, u: RobotUnit, x: number, y: number, w: number, t: number): void {
  const sp = species(u.species);
  ui.rect(x, y, w, 48, '#14283a', 0.92);
  ui.frame(x, y, w, 48, GOOD, 0.6 + Math.sin(t * 5) * 0.3);
  const sh = sheetFor(u.species, false);
  const sil = silOf(sh);
  const sc = Math.max(1, Math.min(3, Math.floor(42 / Math.max(sil.h, sil.w))));
  const cols = Math.max(1, Math.floor(sh.image.w / sh.frameW));
  const fi = sh.anims.idle_right?.frames[0] ?? 0;
  const fx = (fi % cols) * sh.frameW + sil.x, fy = Math.floor(fi / cols) * sh.frameH + sil.y;
  ui.image(sh.image, x + 26 - Math.round((sil.w * sc) / 2), y + 45 - sil.h * sc, { scale: sc, sx: fx, sy: fy, sw: sil.w, sh: sil.h });
  ui.text('REBOOTED', x + 56, y + 5, { font: 'small', color: GOOD });
  ui.text(fit(ui, `${u.nickname ?? sp.name}`, w - 150), x + 56, y + 14, { color: '#ffffff', shadow: true });
  ui.text(`Lv ${u.level}`, x + w - 8, y + 5, { font: 'small', align: 'right', color: GOLD });
  let cx = x + w - 8;
  for (const ty of [...sp.types].reverse()) {
    cx -= 14;
    safeIcon(ui, `i_type_${ty}`, cx, y + 13);
  }
  ui.text(fit(ui, 'Joined your crew. Its colors are back.', w - 64, 'small'), x + 56, y + 28, { font: 'small', color: COLORS.dim });
  ui.text(fit(ui, `#${sp.index}  ${sp.lore}`, w - 64, 'small'), x + 56, y + 37, { font: 'small', color: '#8fa0bf' });
}
