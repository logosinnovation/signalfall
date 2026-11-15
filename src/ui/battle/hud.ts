// HUD: enemy panel (top-right), your robot's panel (top-left) with reserve chips, Command / Assist indicators.
import { COLORS, type UI } from '../../engine';
import { ROLE_COMMAND } from '../../contracts/battle';
import { BAD, GOLD, GOOD, fit, safeIcon } from '../kit';
import { species, weaknessesOf, xpForLevel, type Fighter } from '../../systems/battle';
import { sheetFor, type Vis } from './model';
import type { View } from './view';

export const STATUS_LABEL: Record<string, string> = {
  overheat: 'Overheat', frozen: 'Frozen', shorted: 'Shorted', jammed: 'Jammed', corroded: 'Corroded',
};
export const STATUS_COLOR: Record<string, string> = {
  overheat: '#ff8a3d', frozen: '#9df7ff', shorted: '#e6f06a', jammed: '#c08bff', corroded: '#a6e07a',
};
export const TYPE_HEX: Record<string, string> = {
  kinetic: '#e0c28a', thermal: '#ff7a3d', cryo: '#7fe6ff', ion: '#e6f06a', signal: '#ff7ae6',
};

export function hpColor(k: number): string {
  return k > 0.5 ? GOOD : k > 0.2 ? '#ffd166' : BAD;
}

/** Type chip: icon + short label. Returns its width. */
export function typeChip(ui: UI, type: string, x: number, y: number, label = true): number {
  safeIcon(ui, `i_type_${type}`, x, y);
  if (!label) return 14;
  const s = type.toUpperCase();
  ui.text(s, x + 14, y + 3, { font: 'small', color: TYPE_HEX[type] ?? COLORS.dim });
  return 14 + ui.font('small').measure(s) + 6;
}

function integrityBar(ui: UI, v: Vis, x: number, y: number, w: number, h: number): void {
  const k = v.max > 0 ? v.shown / v.max : 0;
  ui.bar(x, y, w, h, v.shown, v.max, hpColor(k), { ghost: v.ghost, segments: 10 });
  if (v.ghost > v.shown + 0.5) {
    // the trailing ghost glows red where integrity was just lost
    const gx = x + 1 + Math.round((w - 2) * (v.shown / v.max));
    const gw = Math.round((w - 2) * ((v.ghost - v.shown) / v.max));
    ui.rect(gx, y + 1, gw, h - 2, BAD, 0.55);
  }
}

const STAGE_SHORT: Record<string, string> = { attack: 'ATK', defense: 'DEF', tech: 'TEC', shielding: 'SHD', speed: 'SPD', accuracy: 'ACC', evasion: 'EVA' };

/** Stat stage chips under a panel (ATK+1, SPD-2, SHIELD). */
export function drawStages(ui: UI, v: Vis, x: number, y: number, right: boolean): void {
  const chips: [string, string][] = [];
  for (const [k, n] of Object.entries(v.stages)) {
    if (!n) continue;
    if (k === 'shield') chips.push(['SHIELD', '#6fe6ff']);
    else chips.push([`${STAGE_SHORT[k] ?? k}${n > 0 ? '+' : ''}${n}`, n > 0 ? GOOD : BAD]);
  }
  let cx = x;
  for (const [t, c] of right ? chips.reverse() : chips) {
    const w = ui.font('small').measure(t) + 6;
    const bx = right ? cx - w : cx;
    ui.rect(bx, y, w, 9, COLORS.ink, 0.85);
    ui.frame(bx, y, w, 9, c, 0.7);
    ui.text(t, bx + 3, y + 2, { font: 'small', color: c });
    cx = right ? cx - w - 3 : cx + w + 3;
  }
}

function panelBase(ui: UI, x: number, y: number, w: number, h: number, accent: string, alpha: number): void {
  ui.panel(x, y, w, h, { accent, alpha });
}

/** A panel name: the normal font, the small one when a long name (Warden Lattice on a portrait screen) would be cut. */
function panelName(ui: UI, name: string, x: number, y: number, max: number): void {
  if (ui.measure(name) <= max || ui.measure(name, 'small') > max) ui.text(fit(ui, name, max), x, y + 4, { color: COLORS.text, shadow: true });
  else ui.text(name, x, y + 6, { font: 'small', color: COLORS.text, shadow: true });
}

export function drawEnemyPanel(ui: UI, view: View): void {
  const { e, L, b } = view;
  const r = L.enemy;
  panelBase(ui, r.x, r.y, r.w, r.h, BAD, view.hudAlpha);
  const sp = species(e.speciesId);
  const x = r.x + 6;
  const lv = `Lv ${e.level}`;
  const lw = ui.measure(lv);
  panelName(ui, e.name, x, r.y, r.w - lw - 20);
  ui.text(lv, r.x + r.w - 6 - lw, r.y + 4, { color: GOLD });
  // type chips drop their labels (icons only) when they would run into the status / HUSHED tag
  const tag = e.status ? STATUS_LABEL[e.status] ?? e.status : sp.origin === 'hushed' || e.hushed ? 'HUSHED' : '';
  const small = ui.font('small');
  const tagW = tag ? small.measure(tag) + (e.status ? 21 : 6) + 4 : 0;
  const chipsW = e.types.reduce((n, ty) => n + 20 + small.measure(ty.toUpperCase()), 0);
  const labels = x + chipsW <= r.x + r.w - tagW;
  let cx = x;
  for (const ty of e.types) cx += typeChip(ui, ty, cx, r.y + 16, labels);
  if (e.status) {
    safeIcon(ui, `i_status_${e.status}`, r.x + r.w - 18, r.y + 16);
    ui.text(STATUS_LABEL[e.status] ?? e.status, r.x + r.w - 21, r.y + 19, { font: 'small', align: 'right', color: STATUS_COLOR[e.status] });
  } else if (sp.origin === 'hushed' || e.hushed) ui.text('HUSHED', r.x + r.w - 6, r.y + 19, { font: 'small', align: 'right', color: '#ff7ae6' });
  integrityBar(ui, e, x, r.y + 31, r.w - 12, 7);
  drawStages(ui, e, r.x + r.w, r.y + r.h + (b.enemy.length > 1 ? 13 : 2), true);
  // remaining enemies: one pip per robot in the crew / Warden phase (active pulses, powered-down crossed out)
  if (b.enemy.length > 1) drawPips(ui, view, r.x + r.w - 2, r.y + r.h + 2);
  if (view.revealed) {
    const ef = b.enemy[b.ea];
    const weak = ef ? weaknessesOf(species(ef.unit.species).types, species(ef.unit.species).traits) : [];
    ui.text('WEAK', r.x + 6, r.y + r.h + 4, { font: 'small', color: COLORS.dim });
    weak.forEach((ty, i) => safeIcon(ui, `i_type_${ty}`, r.x + 26 + i * 13, r.y + r.h + 1));
  }
}

export function drawPlayerPanel(ui: UI, view: View): void {
  const { p, L, b } = view;
  const r = L.player;
  panelBase(ui, r.x, r.y, r.w, r.h, COLORS.accent, view.hudAlpha);
  const lv = `Lv ${p.level}`;
  const lw = ui.measure(lv);
  panelName(ui, p.name, r.x + 6, r.y, r.w - lw - 20);
  ui.text(lv, r.x + r.w - 6 - lw, r.y + 4, { color: GOLD });
  let cx = r.x + 6;
  for (const ty of p.types) cx += typeChip(ui, ty, cx, r.y + 16, !view.L.narrow);
  if (p.status) {
    safeIcon(ui, `i_status_${p.status}`, r.x + r.w - 18, r.y + 16);
    ui.text(STATUS_LABEL[p.status] ?? p.status, r.x + r.w - 21, r.y + 19, { font: 'small', align: 'right', color: STATUS_COLOR[p.status] });
  }
  const bw = r.w - 12;
  integrityBar(ui, p, r.x + 6, r.y + 29, bw, 7);
  if (!p.status) ui.text(`${Math.ceil(p.shown)}/${p.max}`, r.x + r.w - 7, r.y + 19, { font: 'small', align: 'right', color: '#ffffff' });
  ui.bar(r.x + 6, r.y + 37, bw, 4, p.energyShown, p.emax, '#6fb8ff');
  // xp sliver along the panel's bottom edge
  const lo = xpForLevel(p.level), hi = xpForLevel(p.level + 1);
  const xk = hi > lo ? Math.max(0, Math.min(1, (p.xp - lo) / (hi - lo))) : 1;
  ui.rect(r.x + 6, r.y + r.h - 2, Math.round(bw * xk), 1, '#c08bff', 0.9);
  drawChips(ui, view, r.x, r.y + r.h + 3);
  drawStages(ui, p, r.x + (b.player.length - 1) * 37, r.y + r.h + 3 + (b.player.length > 1 ? 4 : 0), false);
  drawCommandInfo(ui, view, r.x + r.w + 4, r.y + 2);
}

/** Reserve squad chips: tiny portrait + integrity sliver per bench robot. */
function drawChips(ui: UI, view: View, x: number, y: number): void {
  const { b } = view;
  b.player.forEach((f: Fighter, i: number) => {
    if (i === b.pa) return;
    const k = f.maxIntegrity > 0 ? f.unit.integrity / f.maxIntegrity : 0;
    ui.rect(x, y, 34, 18, COLORS.ink, 0.75 * view.hudAlpha);
    ui.frame(x, y, 34, 18, k > 0 ? COLORS.edge : COLORS.muted, 0.6);
    const sh = sheetFor(f.unit.species, false);
    const fw = sh.frameW, fh = sh.frameH, sc = fh > 16 ? 0.5 : 1;
    if (sc === 1) ui.image(sh.image, x + 2, y + 1, { sw: Math.min(fw, 16), sh: Math.min(fh, 16), alpha: k > 0 ? 1 : 0.35 });
    else ui.image(sh.image, x + 2, y + 1, { sx: Math.max(0, Math.floor(fw / 2) - 8), sy: Math.max(0, fh - 16), sw: 16, sh: 16, alpha: k > 0 ? 1 : 0.35 });
    ui.bar(x + 19, y + 4, 13, 3, f.unit.integrity, f.maxIntegrity, hpColor(k));
    if (f.unit.status) safeIcon(ui, `i_status_${f.unit.status}`, x + 19, y + 7, 1, 0.9);
    x += 37;
  });
}

function drawCommandInfo(ui: UI, view: View, x: number, y: number): void {
  const { b } = view;
  if (view.L.narrow) return;
  if (b.role) {
    const c = ROLE_COMMAND[b.role];
    const ready = b.commandCd <= 0;
    safeIcon(ui, `i_cmd_${c.id}`, x, y, 1, ready ? 1 : 0.4);
    ui.text(ready ? 'CMD READY' : `CMD IN ${b.commandCd}`, x + 14, y + 3, { font: 'small', color: ready ? GOOD : COLORS.muted });
  }
  if (b.partnerRole) {
    safeIcon(ui, 'i_assist', x, y + 14, 1, b.assistUsed ? 0.35 : 1);
    ui.text(b.assistUsed ? 'USED' : 'ASSIST', x + 14, y + 17, { font: 'small', color: b.assistUsed ? COLORS.muted : '#ff7ae6' });
  }
}

function drawPips(ui: UI, view: View, right: number, y: number): void {
  const { b } = view;
  const n = b.enemy.length;
  const warden = b.setup.kind === 'warden';
  const label = warden ? 'PHASE' : 'LEFT';
  // the active robot counts until the next one steps in; once the engagement is decided its pip crosses out too
  const live = (f: (typeof b.enemy)[number], i: number) => f.unit.integrity > 0 || (i === b.ea && b.phase !== 'over');
  const left = b.enemy.filter(live).length;
  let x = right - n * 13;
  const lw = ui.font('small').measure(warden ? label : `${left} ${label}`);
  ui.rect(x - lw - 6, y - 1, lw + n * 13 + 6, 11, COLORS.ink, 0.6 * view.hudAlpha);
  ui.text(warden ? label : `${left} ${label}`, x - 3, y + 2, { font: 'small', align: 'right', color: COLORS.dim, alpha: view.hudAlpha });
  b.enemy.forEach((f, i) => {
    const gone = !live(f, i);
    const act = i === b.ea;
    const c = gone ? COLORS.muted : act ? BAD : '#ffb3b8';
    const pulse = act ? 0.75 + Math.sin(view.t * 6) * 0.25 : 1;
    ui.rect(x, y, 10, 9, COLORS.ink, 0.85 * view.hudAlpha);
    ui.frame(x, y, 10, 9, c, pulse * view.hudAlpha);
    if (gone) {
      for (let k = 0; k < 6; k++) {
        ui.rect(x + 2 + k, y + 1 + k, 1, 1, c, view.hudAlpha);
        ui.rect(x + 7 - k, y + 1 + k, 1, 1, c, view.hudAlpha);
      }
    } else ui.rect(x + 3, y + 3, 4, 3, c, pulse * view.hudAlpha);
    x += 13;
  });
}
