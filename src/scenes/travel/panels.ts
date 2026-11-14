// Travel UI: the EVENT panel (illustrated vignette, typewriter text, requirement-tagged choices) and the RESULTS
// panel (outcome text plus summary lines with icons). Both are modals that answer the debug hook (choose/options).

import type { Engine, Modal, UI } from '@/engine';
import type { EventDef, EventRequirement } from '../../contracts/gameplay';
import { ITEMS } from '../../contracts/gameplay';
import { ROLE_COLOR, ROLE_LABEL } from '../../contracts/state';
import type { AppliedOutcome, AvailableChoice } from '../../data/events';
import { sfxSafe } from '@/game';
import { SECTOR_TINT } from '@/game/ext/space';
import { safeIcon } from '../../ui/kit';
import { drawSheet, sheetOf } from './sprites';

const SYS_NAME: Record<string, string> = { shields: 'Shields', engines: 'Engines', weapons: 'Weapons', sensors: 'Sensors', bay: 'Bay' };
const ITEM_NAME: Record<string, string> = Object.fromEntries(ITEMS.map((i) => [i.id, i.name]));
const ITEM_ICON: Record<string, string> = Object.fromEntries(ITEMS.map((i) => [i.id, i.icon]));

export interface Chip {
  text: string;
  color: string;
}

export function chipsFor(req: EventRequirement | undefined): Chip[] {
  if (!req) return [];
  const out: Chip[] = [];
  if (req.role) out.push({ text: ROLE_LABEL[req.role], color: ROLE_COLOR[req.role] });
  if (req.item) out.push({ text: `${req.itemCount && req.itemCount > 1 ? req.itemCount + ' ' : ''}${ITEM_NAME[req.item] ?? req.item}`, color: '#ffb85c' });
  if (req.crew !== undefined) out.push({ text: `Crew ${req.crew}`, color: '#a6e07a' });
  if (req.system) out.push({ text: `${SYS_NAME[req.system.id] ?? req.system.id} ${req.system.level}`, color: '#6fe6ff' });
  if (req.scrap !== undefined) out.push({ text: `${req.scrap} scrap`, color: '#ffe2a8' });
  if (req.fuel !== undefined) out.push({ text: `${req.fuel} fuel`, color: '#6fe6ff' });
  return out;
}

function hash(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Subject sprite for an event's vignette, by tags. */
export function subjectFor(ev: EventDef, sector: number): { id: string; dark?: boolean; y?: number } | null {
  const tags = ev.tags;
  const has = (t: string) => tags.includes(t);
  if (has('raider')) return { id: sector >= 2 ? 'ship_raider_gunship' : 'ship_raider_corvette' };
  if (has('quiet')) return { id: 'ship_hushed_picket' };
  if (has('hush')) return { id: 'ship_hushed_drone' };
  if (has('merchant') || has('distress') || has('refugee') || has('patrol')) return { id: 'prop_shuttle_phoenix' };
  if (has('derelict')) return { id: 'prop_cruiser', dark: true };
  if (has('relic')) return { id: 'prop_relay_tower', y: 4 };
  if (has('storm') || has('nebula') || has('anomaly')) return { id: 'sky_nebula_a' };
  if (/seeder/i.test(ev.id)) return { id: 'ship_seeder_sentinel' };
  return null;
}

/** The illustrated strip at the top of an event: sky, stars, a world's limb, our cruiser and the subject. */
export function drawVignette(ui: UI, engine: Engine, x: number, y: number, w: number, h: number, sector: number, ev: EventDef | null, t: number, hullLow: boolean): void {
  const ctx = ui.ctx;
  const tint = SECTOR_TINT[sector] ?? SECTOR_TINT[0]!;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#03040c');
  g.addColorStop(1, tint.wash);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  for (let i = 0; i < 60; i++) {
    const sx = x + Math.floor(hash(i * 7 + 1) * w), sy = y + Math.floor(hash(i * 7 + 2) * h);
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.5 + i));
    ui.rect(sx, sy, 1, 1, i % 5 === 0 ? tint.accent : '#ffffff', (0.3 + hash(i * 7 + 3) * 0.6) * tw);
  }
  // a world's limb along the bottom
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = tint.wash;
  ctx.beginPath();
  ctx.ellipse(x + w * 0.62, y + h + w * 0.9, w * 1.0, w * 0.96, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.6;
  ctx.strokeStyle = tint.accent;
  ctx.stroke();
  ctx.globalAlpha = 1;
  // subject on the right, facing our ship
  const sub = ev ? subjectFor(ev, sector) : null;
  const bob = Math.round(Math.sin(t * 1.3) * 1.5);
  if (sub) {
    const sh = sheetOf(engine, sub.id);
    const sz = { w: sh?.frameW ?? 0, h: sh?.frameH ?? 0 };
    const sx = x + w - Math.min(sz.w, Math.round(w * 0.5)) - 4;
    const sy = y + Math.round((h - sz.h) / 2) + (sub.y ?? 0) - bob;
    drawSheet(ui, engine, sub.id, sx, sy, { t, flip: !sub.id.startsWith('sky_'), alpha: sub.dark ? 0.75 : 1 });
  }
  // our cruiser on the left, nose in frame
  const ship = hullLow ? 'ship_player_damaged' : 'ship_player';
  drawSheet(ui, engine, ship, x - 46, y + Math.round((h - 64) / 2) + bob, { t });
  ctx.restore();
  ui.frame(x, y, w, h, tint.accent, 0.6);
}

function drawChips(ui: UI, chips: Chip[], x: number, y: number, enabled: boolean): number {
  let cx = x;
  for (const c of chips) {
    const cw = ui.measure(c.text, 'small') + 6;
    ui.rect(cx, y, cw, 9, c.color, enabled ? 0.22 : 0.08);
    ui.frame(cx, y, cw, 9, c.color, enabled ? 0.9 : 0.35);
    ui.text(c.text, cx + 3, y + 2, { font: 'small', color: enabled ? c.color : '#5b6378' });
    cx += cw + 3;
  }
  return cx - x;
}

interface Row {
  label: string;
  chips: Chip[];
  enabled: boolean;
  reason: string | null;
  /** Index into event.choices, or -2 for the merchant's shop. */
  index: number;
  y: number;
  h: number;
}

export const SHOP_CHOICE = -2;

export class EventModal implements Modal {
  readonly id = 'travel_event';
  closed = false;
  result: number | null = null;
  private t = 0;
  private reveal = 0;
  private cursor = 0;
  private rows: Row[] = [];
  private box = { x: 0, y: 0, w: 0, h: 0 };
  private shake = 0;

  constructor(private engine: Engine, private ev: EventDef, choices: AvailableChoice[], private sector: number, private step: number, shop: boolean, private hullLow: boolean) {
    this.rows = choices.map((c) => ({
      label: c.text, chips: chipsFor(ev.choices[c.index]?.require), enabled: c.enabled, reason: c.reason, index: c.index, y: 0, h: 0,
    }));
    if (shop) this.rows.push({ label: 'Browse their hold.', chips: [{ text: 'Trade', color: '#ffe2a8' }], enabled: true, reason: null, index: SHOP_CHOICE, y: 0, h: 0 });
    this.cursor = Math.max(0, this.rows.findIndex((r) => r.enabled));
    sfxSafe('ui_open');
  }

  private get fullText(): string {
    return this.ev.text;
  }

  update(dt: number, ui: UI): void {
    this.t += dt;
    this.shake = Math.max(0, this.shake - dt);
    const total = this.fullText.length;
    const before = Math.floor(this.reveal);
    this.reveal = this.engine.fast ? total : Math.min(total, this.reveal + dt * 70);
    if (Math.floor(this.reveal) !== before && Math.floor(this.reveal) % 4 === 0 && this.reveal < total) sfxSafe('ui_type', { volume: 0.25 });
    const inp = ui.input;
    const typing = this.reveal < total;
    if (typing && (inp.pressed('confirm') || inp.pointer.pressed)) {
      this.reveal = total;
      return;
    }
    if (inp.repeat('down')) this.move(1);
    if (inp.repeat('up')) this.move(-1);
    (['ability1', 'ability2', 'ability3', 'ability4'] as const).forEach((a, i) => {
      if (inp.pressed(a) && this.rows[i]) {
        this.cursor = i;
        this.pick(i);
      }
    });
    const p = inp.pointer;
    for (let i = 0; i < this.rows.length; i++) {
      const r = this.rows[i]!;
      if (p.x >= this.box.x && p.x < this.box.x + this.box.w && p.y >= r.y && p.y < r.y + r.h) {
        if (p.moved && this.cursor !== i) {
          this.cursor = i;
          sfxSafe('ui_move', { volume: 0.4 });
        }
        if (p.pressed) this.pick(i);
      }
    }
    if (inp.pressed('confirm')) this.pick(this.cursor);
  }

  private move(d: number): void {
    if (!this.rows.length) return;
    this.cursor = (this.cursor + d + this.rows.length) % this.rows.length;
    sfxSafe('ui_move', { volume: 0.5 });
  }

  private pick(i: number): boolean {
    const r = this.rows[i];
    if (!r) return false;
    if (!r.enabled) {
      sfxSafe('ui_error');
      this.shake = 0.25;
      return false;
    }
    sfxSafe('ui_confirm');
    this.result = r.index;
    this.closed = true;
    return true;
  }

  choose(i: number): boolean {
    this.reveal = this.fullText.length;
    return this.pick(i);
  }

  options(): string[] {
    return this.rows.map((r) => `${r.chips.map((c) => `[${c.text}]`).join('')}${r.chips.length ? ' ' : ''}${r.label}${r.enabled ? '' : ` (${r.reason ?? 'unavailable'})`}`);
  }

  draw(ui: UI): void {
    const W = Math.min(392, ui.w - 12);
    const vh = ui.w < 470 ? 56 : 76;
    const textW = W - 20;
    const textL = ui.layout(this.fullText, 'body', textW);
    // measure rows
    let rowsH = 0;
    const rowH: number[] = this.rows.map((r) => {
      const chipW = r.chips.reduce((a, c) => a + ui.measure(c.text, 'small') + 9, 0);
      const lay = ui.layout(r.label, 'body', textW - 14 - chipW);
      const h = Math.max(12, lay.lines * 11 + 2) + (!r.enabled && r.reason ? 8 : 0) + 3;
      rowsH += h;
      return h;
    });
    const H = 8 + vh + 20 + textL.lines * 11 + 8 + rowsH + 18;
    const x = Math.round(ui.w / 2 - W / 2) + (this.shake > 0 ? Math.round(Math.sin(this.t * 80) * 2) : 0);
    const y = Math.max(4, Math.round(ui.h / 2 - H / 2));
    const k = Math.min(1, this.t / 0.15);
    ui.rect(0, 0, ui.w, ui.h, '#03040a', 0.45 * k);
    const accent = (SECTOR_TINT[this.sector] ?? SECTOR_TINT[0]!).accent;
    ui.panel(x, y + Math.round((1 - k) * 12), W, H, { accent, solid: true, alpha: k });
    const top = y + Math.round((1 - k) * 12);
    drawVignette(ui, this.engine, x + 6, top + 6, W - 12, vh, this.sector, this.ev, this.t, this.hullLow);
    let cy = top + 8 + vh + 4;
    ui.text(this.ev.title.toUpperCase(), x + 10, cy, { font: 'body', color: '#ffe2a8', shadow: true });
    if (this.step > 0) ui.text(`PART ${this.step + 1}`, x + W - 10, cy + 2, { font: 'small', align: 'right', color: '#7a849c' });
    cy += 14;
    ui.drawLayout(textL, x + 10, cy, { reveal: Math.floor(this.reveal) });
    cy += textL.lines * 11 + 6;
    ui.rect(x + 10, cy - 3, W - 20, 1, accent, 0.3);
    const typing = this.reveal < this.fullText.length;
    this.box = { x, y: top, w: W, h: H };
    this.rows.forEach((r, i) => {
      const h = rowH[i]!;
      r.y = cy;
      r.h = h;
      const sel = i === this.cursor && !typing;
      if (sel) {
        ui.rect(x + 6, cy - 1, W - 12, h - 1, r.enabled ? accent : '#5b6378', 0.14);
        ui.cursor(x + 9, cy + 2, r.enabled ? accent : '#5b6378');
      }
      ui.text(`${i + 1}`, x + 17, cy + 1, { font: 'small', color: '#5b6378' });
      const cw = drawChips(ui, r.chips, x + 24, cy + 1, r.enabled);
      const lx = x + 24 + cw + (cw ? 2 : 0);
      ui.text(r.label, lx, cy, { font: 'body', color: r.enabled ? (sel ? '#ffffff' : '#d6dde9') : '#5b6378', maxWidth: x + W - 10 - lx, alpha: typing ? 0.5 : 1 });
      if (!r.enabled && r.reason) {
        const lines = ui.layout(r.label, 'body', x + W - 10 - lx).lines;
        ui.text(`✗ ${r.reason}`, lx, cy + lines * 11, { font: 'small', color: '#ff8a8a' });
      }
      cy += h;
    });
    ui.text(typing ? 'SPACE: skip text' : 'W/S or 1-4 choose   SPACE confirm', x + W - 10, top + H - 11, { font: 'small', align: 'right', color: '#7a849c' });
  }
}

export interface ResultLine {
  icon: string;
  text: string;
  color: string;
}

export function summaryLines(a: AppliedOutcome): ResultLine[] {
  const out: ResultLine[] = [];
  const d = a.delta;
  const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);
  const col = (n: number) => (n > 0 ? '#a6e07a' : '#ff8a8a');
  if (d.scrap) out.push({ icon: 'i_scrap', text: `${sign(d.scrap)} scrap`, color: col(d.scrap) });
  if (d.fuel) out.push({ icon: 'i_fuel', text: `${sign(d.fuel)} fuel`, color: col(d.fuel) });
  if (d.hull) out.push({ icon: 'i_hull', text: `${sign(d.hull)} hull`, color: col(d.hull) });
  if (d.health) out.push({ icon: 'i_health', text: `${sign(d.health)} health`, color: col(d.health) });
  if (d.crew) out.push({ icon: 'i_crew', text: d.crew > 0 ? `${sign(d.crew)} crew: a rescued robot joins` : `${d.crew} crew`, color: col(d.crew) });
  for (const [id, n] of Object.entries(d.items)) out.push({ icon: ITEM_ICON[id] ?? 'i_star', text: `${sign(n)} ${ITEM_NAME[id] ?? id}`, color: col(n) });
  return out;
}

export class ResultModal implements Modal {
  readonly id = 'travel_result';
  closed = false;
  private t = 0;
  private reveal = 0;

  constructor(private engine: Engine, private title: string, private text: string, private lines: ResultLine[], private alert: string | null, private accent: string) {
    sfxSafe(lines.some((l) => l.color === '#a6e07a') ? 'pickup' : 'ui_open');
  }

  update(dt: number, ui: UI): void {
    this.t += dt;
    const total = this.text.length;
    this.reveal = this.engine.fast ? total : Math.min(total, this.reveal + dt * 80);
    const inp = ui.input;
    if (inp.pressed('confirm') || inp.pointer.pressed || inp.pressed('cancel')) {
      if (this.reveal < total) this.reveal = total;
      else if (this.t > 0.3) this.close();
    }
  }

  private close(): void {
    sfxSafe('ui_confirm');
    this.closed = true;
  }

  choose(): boolean {
    this.closed = true;
    return true;
  }

  options(): string[] {
    return ['Continue'];
  }

  draw(ui: UI): void {
    const W = Math.min(320, ui.w - 16);
    const lay = ui.layout(this.text, 'body', W - 20);
    const H = 26 + lay.lines * 11 + 8 + this.lines.length * 15 + (this.alert ? 14 : 0) + 18;
    const x = Math.round(ui.w / 2 - W / 2), y = Math.max(4, Math.round(ui.h / 2 - H / 2));
    const k = Math.min(1, this.t / 0.15);
    ui.rect(0, 0, ui.w, ui.h, '#03040a', 0.45 * k);
    ui.panel(x, y, W, H, { accent: this.accent, solid: true, alpha: k });
    ui.text(this.title, x + 10, y + 7, { font: 'body', color: this.accent, shadow: true });
    ui.drawLayout(lay, x + 10, y + 22, { reveal: Math.floor(this.reveal) });
    let cy = y + 22 + lay.lines * 11 + 6;
    const shown = this.reveal >= this.text.length;
    this.lines.forEach((l, i) => {
      const a = shown ? Math.min(1, Math.max(0, (this.t - 0.1 * i) * 4)) : 0;
      safeIcon(ui, l.icon, x + 12, cy, 1, a);
      ui.text(l.text, x + 30, cy + 2, { font: 'body', color: l.color, alpha: a });
      cy += 15;
    });
    if (this.alert) {
      const blink = Math.sin(this.t * 8) > -0.3;
      ui.text(this.alert, x + W / 2, cy + 1, { font: 'body', align: 'center', color: blink ? '#ff5a5f' : '#c42a3c' });
      cy += 14;
    }
    if (shown) ui.text('CONTINUE [SPACE] ▶', x + W - 10, y + H - 11, { font: 'small', align: 'right', color: Math.sin(this.t * 5) > -0.2 ? '#ffe2a8' : '#ffb85c' });
  }
}
