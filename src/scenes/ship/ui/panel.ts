// ShipPanel: the shared premium panel for the ship's stations (Healing Bay, Fabricator, Comms, Crew, Cargo).
// Glass panel that slides in, a header (subclasses may draw a tall one), tabs, a scrolling list on the left,
// a detail pane on the right with before/after numbers and cost chips, one action button, a feedback line,
// and a footer of key hints. Keyboard, gamepad and mouse; sound on every action. Debug: options()/choose(i).

import { COLORS, type Co, type Modal, type UI } from '@/engine';
import type { SfxId } from '@/contracts/audio';
import { gs } from '@/game';
import { costItems, have, itemIcon, itemName, type Cost } from '@/systems/upgrades';

export interface Row {
  id: string;
  label: string;
  icon?: string;
  /** Right-aligned short value (Lv 3, x4, 40). */
  right?: string;
  rightColor?: string;
  /** Small tag drawn after the label (NEW, MAX...). */
  tag?: string;
  tagColor?: string;
  /** Greyed (still selectable to read why). */
  dim?: boolean;
  /** Color swatch instead of an icon. */
  swatch?: string;
  /** Section header (not selectable). */
  header?: boolean;
}

export interface Action {
  label: string;
  enabled: boolean;
  run: () => void;
}

export interface TabDef {
  id: string;
  label: string;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const GOOD = '#a6e07a';
const BAD = '#ff7a7f';

/** Run a panel as a coroutine: push it and wait until it closes. Returns its `request` (or null). */
export function* runPanel(ui: UI, p: ShipPanel): Co<string | null> {
  ui.push(p);
  ui.sfx('ui_open');
  yield { until: () => p.closed };
  return p.request;
}

export abstract class ShipPanel implements Modal {
  closed = false;
  blocking = true;
  tab = 0;
  sel = 0;
  scroll = 0;
  /** Set before closing to ask the scene for an outside action (play a comm, read a shard...). */
  request: string | null = null;
  protected openT = 0;
  protected msg: { text: string; color: string; t: number } | null = null;
  protected pop = 0;
  private rowRects: { i: number; r: Rect }[] = [];
  private tabRects: { i: number; r: Rect }[] = [];
  private actionRect: Rect | null = null;
  private closeRect: Rect | null = null;
  private lastSel = -1;
  /** Remembered selection per tab. */
  private selByTab: number[] = [];

  constructor(readonly id: string, readonly title: string, readonly accent: string, readonly tabs: TabDef[] = [], startTab = 0) {
    this.tab = Math.max(0, Math.min(tabs.length - 1, startTab));
  }

  // ── subclass API ──
  abstract rows(): Row[];
  abstract detail(ui: UI, r: Rect, row: Row | undefined): void;
  abstract action(row: Row | undefined): Action | null;
  /** Height of the header area (title strip by default). */
  headerH(): number {
    return 24;
  }
  drawHeader(ui: UI, r: Rect): void {
    ui.text(this.title, r.x + 8, r.y + 7, { font: 'body', color: this.accent, shadow: true });
    this.resources(ui, r.x + r.w - 8, r.y + 7);
  }
  hints(): string {
    const t = this.tabs.length > 1 ? '◀▶ Tab   ' : '';
    return `${t}▲▼ Select   E Confirm   Esc Close`;
  }
  /** Called once per tick (animations). */
  tick(_dt: number): void {}

  // ── helpers for subclasses ──
  say(text: string, ok = true, sfx?: SfxId): void {
    this.msg = { text, color: ok ? GOOD : BAD, t: 0 };
    if (ok) this.pop = 1;
    this.sfx(sfx ?? (ok ? 'ui_confirm' : 'ui_error'));
  }
  protected sfx(id: SfxId): void {
    try {
      this.uiRef?.sfx(id);
    } catch {
      /* optional */
    }
  }
  protected uiRef: UI | null = null;

  get current(): Row | undefined {
    const rs = this.rows();
    return rs[this.sel];
  }

  /** Draw the scrap + fuel readout right-aligned at x. */
  resources(ui: UI, x: number, y: number): void {
    const s = gs();
    const sw = ui.measure(String(s.ship.fuel), 'body');
    ui.text(String(s.ship.fuel), x, y, { font: 'body', align: 'right', color: '#c8f8ff' });
    ui.icon('i_fuel', x - sw - 18, y - 4);
    const x2 = x - sw - 24;
    const cw = ui.measure(String(s.ship.scrap), 'body');
    ui.text(String(s.ship.scrap), x2, y, { font: 'body', align: 'right', color: '#ffe2a8' });
    ui.icon('i_scrap', x2 - cw - 18, y - 4);
  }

  /** Cost chips: icon + have/need, green when enough. Returns the height used. */
  costChips(ui: UI, x: number, y: number, w: number, cost: Cost, label = 'COST'): number {
    const s = gs();
    ui.text(label, x, y, { font: 'small', color: COLORS.muted });
    let cx = x, cy = y + 9;
    const chip = (icon: string, text: string, ok: boolean) => {
      const tw = ui.measure(text, 'small') + 22;
      if (cx + tw > x + w) {
        cx = x;
        cy += 18;
      }
      ui.rect(cx, cy, tw, 16, ok ? '#16301f' : '#3a1420', 0.9);
      ui.frame(cx, cy, tw, 16, ok ? '#3f7a3a' : '#8a2a3a');
      ui.icon(icon, cx + 2, cy, 1);
      ui.text(text, cx + 19, cy + 5, { font: 'small', color: ok ? GOOD : BAD });
      cx += tw + 4;
    };
    if (cost.scrap > 0) chip('i_scrap', `${cost.scrap}`, s.ship.scrap >= cost.scrap);
    for (const [id, n] of costItems(cost)) chip(itemIcon(id), `${have(s, id)}/${n} ${itemName(id).split(' ')[0]}`, have(s, id) >= n);
    if (cost.scrap <= 0 && costItems(cost).length === 0) chip('i_star', 'FREE', true);
    return cy + 18 - y;
  }

  /** "Label  before ▶ after" line; after in green when it improves. */
  compare(ui: UI, x: number, y: number, w: number, label: string, before: string, after: string | null): void {
    ui.text(label, x, y, { font: 'small', color: COLORS.dim });
    if (after === null || after === before) {
      ui.text(before, x + w, y, { font: 'small', align: 'right', color: COLORS.text });
      return;
    }
    const aw = ui.measure(after, 'small');
    ui.text(after, x + w, y, { font: 'small', align: 'right', color: GOOD });
    ui.text('▶', x + w - aw - 6, y - 1, { font: 'body', align: 'right', color: this.accent });
    ui.text(before, x + w - aw - 14, y, { font: 'small', align: 'right', color: COLORS.muted });
  }

  /** Wrapped body text; returns the height used. */
  para(ui: UI, x: number, y: number, w: number, text: string, color: string = COLORS.text): number {
    const l = ui.layout(text, 'body', w, color);
    ui.drawLayout(l, x, y, { font: 'body' });
    return l.lines * 11;
  }

  // ── Modal ──
  options(): string[] {
    return this.rows().map((r) => r.label);
  }

  choose(i: number): boolean {
    const rs = this.rows();
    if (i < 0 || i >= rs.length || rs[i]!.header) return false;
    this.sel = i;
    const a = this.action(rs[i]);
    if (a && a.enabled) a.run();
    else if (a) this.say('Not available.', false);
    return true;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.sfx('ui_close');
  }

  setTab(i: number): void {
    if (!this.tabs.length) return;
    this.selByTab[this.tab] = this.sel;
    this.tab = (i + this.tabs.length) % this.tabs.length;
    this.sel = this.selByTab[this.tab] ?? 0;
    this.scroll = 0;
    this.fixSel(1);
    this.sfx('ui_tab');
  }

  private fixSel(dir: 1 | -1): void {
    const rs = this.rows();
    if (!rs.length) {
      this.sel = 0;
      return;
    }
    this.sel = Math.max(0, Math.min(rs.length - 1, this.sel));
    for (let k = 0; k < rs.length && rs[this.sel]?.header; k++) this.sel = (this.sel + dir + rs.length) % rs.length;
  }

  update(dt: number, ui: UI): void {
    this.uiRef = ui;
    this.openT = Math.min(1, this.openT + dt / 0.14);
    if (this.msg) {
      this.msg.t += dt;
      if (this.msg.t > 3.2) this.msg = null;
    }
    this.pop = Math.max(0, this.pop - dt * 4);
    this.tick(dt);
    const inp = ui.input;
    const rs = this.rows();
    if (inp.pressed('cancel') || inp.pressed('menu')) {
      this.close();
      return;
    }
    if (rs.length) {
      if (inp.repeat('up')) {
        this.sel = (this.sel - 1 + rs.length) % rs.length;
        this.fixSel(-1);
        this.sfx('ui_move');
      } else if (inp.repeat('down')) {
        this.sel = (this.sel + 1) % rs.length;
        this.fixSel(1);
        this.sfx('ui_move');
      }
    }
    if (this.tabs.length > 1) {
      if (inp.pressed('left') || inp.pressed('skillA')) this.setTab(this.tab - 1);
      else if (inp.pressed('right') || inp.pressed('skillB')) this.setTab(this.tab + 1);
    }
    if (inp.pressed('confirm')) this.activate();
    // pointer
    const p = inp.pointer;
    if (ui.pointerMoved()) {
      for (const { i, r } of this.rowRects) if (ui.hover(r.x, r.y, r.w, r.h) && i !== this.sel && !rs[i]?.header) {
        this.sel = i;
        this.sfx('ui_move');
      }
    }
    if (p.wheel) this.scroll = Math.max(0, this.scroll + Math.sign(p.wheel));
    if (p.pressed) {
      if (this.closeRect && ui.hover(this.closeRect.x, this.closeRect.y, this.closeRect.w, this.closeRect.h)) return this.close();
      for (const { i, r } of this.tabRects) if (ui.hover(r.x, r.y, r.w, r.h)) return this.setTab(i);
      if (this.actionRect && ui.hover(this.actionRect.x, this.actionRect.y, this.actionRect.w, this.actionRect.h)) return this.activate();
      for (const { i, r } of this.rowRects) if (ui.hover(r.x, r.y, r.w, r.h) && !rs[i]?.header) {
        if (i === this.sel) this.activate();
        else {
          this.sel = i;
          this.sfx('ui_move');
        }
        return;
      }
    }
    if (p.rightPressed) this.close();
    if (this.sel !== this.lastSel) this.lastSel = this.sel;
  }

  activate(): void {
    const row = this.current;
    if (!row || row.header) return;
    const a = this.action(row);
    if (!a) return;
    if (!a.enabled) {
      this.say(this.blockedReason(row) ?? 'Not available.', false);
      return;
    }
    a.run();
  }

  /** Why an action is disabled (shown on a blocked confirm). */
  blockedReason(_row: Row): string | null {
    return null;
  }

  draw(ui: UI): void {
    this.uiRef = ui;
    const ease = 1 - Math.pow(1 - this.openT, 3);
    ui.rect(0, 0, ui.w, ui.h, '#03040a', 0.55 * ease);
    const W = Math.min(ui.w - 16, 620);
    const H = Math.min(ui.h - 20, 336);
    const x = Math.round((ui.w - W) / 2);
    const y = Math.round((ui.h - H) / 2 + (1 - ease) * 18);
    ui.panel(x, y, W, H, { accent: this.accent, solid: true });
    // header
    const hh = this.headerH();
    this.drawHeader(ui, { x, y, w: W, h: hh });
    // close box
    this.closeRect = { x: x + W - 14, y: y + 3, w: 11, h: 11 };
    const hc = ui.hover(this.closeRect.x, this.closeRect.y, 11, 11);
    ui.text('✗', x + W - 9, y + 4, { font: 'body', align: 'center', color: hc ? COLORS.red : COLORS.muted });
    // tabs
    let ty = y + hh;
    this.tabRects = [];
    if (this.tabs.length > 1) {
      let tx = x + 8;
      this.tabs.forEach((t, i) => {
        const tw = ui.measure(t.label.toUpperCase(), 'small') + 14;
        const on = i === this.tab;
        const hov = ui.hover(tx, ty, tw, 13);
        ui.rect(tx, ty, tw, 13, on ? this.accent : hov ? '#2a3563' : '#141a33', on ? 0.9 : 1);
        ui.text(t.label.toUpperCase(), tx + tw / 2, ty + 4, { font: 'small', align: 'center', color: on ? '#0b0e1f' : COLORS.dim });
        this.tabRects.push({ i, r: { x: tx, y: ty, w: tw, h: 13 } });
        tx += tw + 3;
      });
      ui.rect(x + 6, ty + 13, W - 12, 1, this.accent, 0.6);
      ty += 17;
    }
    // body
    const footH = 14;
    const bodyH = y + H - footH - ty - 2;
    const listW = Math.min(232, Math.round(W * 0.42));
    const rs = this.rows();
    const rowH = 18;
    const visible = Math.max(1, Math.floor((bodyH - 4) / rowH));
    if (this.sel < this.scroll) this.scroll = this.sel;
    if (this.sel >= this.scroll + visible) this.scroll = this.sel - visible + 1;
    this.scroll = Math.max(0, Math.min(Math.max(0, rs.length - visible), this.scroll));
    this.rowRects = [];
    const lx = x + 8;
    ui.rect(lx, ty, listW, bodyH, '#0f1430', 0.8);
    if (!rs.length) ui.text('Nothing here yet.', lx + listW / 2, ty + 20, { font: 'small', align: 'center', color: COLORS.muted });
    for (let k = 0; k < visible && this.scroll + k < rs.length; k++) {
      const i = this.scroll + k;
      const r = rs[i]!;
      const ry = ty + 2 + k * rowH;
      const rr = { x: lx + 1, y: ry, w: listW - 2, h: rowH - 1 };
      this.rowRects.push({ i, r: rr });
      if (r.header) {
        ui.text(r.label.toUpperCase(), lx + 6, ry + 8, { font: 'small', color: this.accent });
        ui.rect(lx + 6 + ui.measure(r.label.toUpperCase(), 'small') + 4, ry + 10, listW - 20 - ui.measure(r.label.toUpperCase(), 'small'), 1, this.accent, 0.4);
        continue;
      }
      const on = i === this.sel;
      if (on) {
        ui.rect(rr.x, rr.y, rr.w, rr.h, this.accent, 0.22 + 0.06 * Math.sin(ui.t * 6));
        ui.rect(rr.x, rr.y, 2, rr.h, this.accent);
      } else if (ui.hover(rr.x, rr.y, rr.w, rr.h)) ui.rect(rr.x, rr.y, rr.w, rr.h, '#ffffff', 0.05);
      let tx = lx + 6;
      if (r.swatch) {
        ui.rect(tx, ry + 3, 12, 12, '#0b0e1f');
        ui.rect(tx + 1, ry + 4, 10, 10, r.swatch);
        tx += 16;
      } else if (r.icon) {
        ui.icon(r.icon, tx, ry + 1, 1, r.dim ? 0.45 : 1);
        tx += 18;
      }
      if (on) ui.cursor(lx + 4, ry + 5, this.accent);
      const lc = r.dim ? COLORS.muted : on ? '#ffffff' : COLORS.text;
      ui.text(r.label, tx, ry + 5, { font: 'body', color: lc, maxWidth: 0 });
      if (r.tag) {
        const lw = ui.measure(r.label, 'body');
        ui.text(r.tag, tx + lw + 4, ry + 7, { font: 'small', color: r.tagColor ?? this.accent });
      }
      if (r.right) ui.text(r.right, lx + listW - 6, ry + 6, { font: 'small', align: 'right', color: r.rightColor ?? COLORS.dim });
    }
    // scroll marks
    if (this.scroll > 0) ui.text('▲', lx + listW / 2, ty - 1, { font: 'small', align: 'center', color: this.accent });
    if (this.scroll + visible < rs.length) ui.text('▼', lx + listW / 2, ty + bodyH - 6, { font: 'small', align: 'center', color: this.accent });
    // detail
    const dx = lx + listW + 8;
    const dw = x + W - 8 - dx;
    const row = rs[this.sel];
    const actH = 18;
    const dRect = { x: dx, y: ty, w: dw, h: bodyH - actH - 6 };
    ui.rect(dx, ty, dw, bodyH, '#0f1430', 0.55);
    try {
      this.detail(ui, { x: dx + 8, y: ty + 6, w: dw - 16, h: dRect.h - 6 }, row);
    } catch (e) {
      console.error('[ship] panel detail failed', e);
    }
    // action button
    this.actionRect = null;
    const a = row && !row.header ? this.action(row) : null;
    if (a) {
      const bw = Math.max(90, ui.measure(a.label.toUpperCase(), 'small') + 30);
      const bx = dx + dw - bw - 8;
      const by = ty + bodyH - actH - 6;
      this.actionRect = { x: bx, y: by, w: bw, h: actH };
      const hov = ui.hover(bx, by, bw, actH);
      const col = a.enabled ? this.accent : '#3a3f52';
      const pz = Math.round(this.pop * 2);
      ui.rect(bx - pz, by - pz, bw + pz * 2, actH + pz * 2, col, a.enabled ? (hov ? 1 : 0.85) : 0.6);
      ui.frame(bx - pz, by - pz, bw + pz * 2, actH + pz * 2, a.enabled ? '#ffffff' : '#5b6378', a.enabled ? 0.6 : 0.4);
      ui.text(`E  ${a.label.toUpperCase()}`, bx + bw / 2, by + 6, { font: 'small', align: 'center', color: a.enabled ? '#0b0e1f' : COLORS.muted });
    }
    // feedback line
    if (this.msg) {
      const al = this.msg.t > 2.6 ? Math.max(0, 1 - (this.msg.t - 2.6) / 0.6) : 1;
      const lift = Math.round(Math.max(0, 0.15 - this.msg.t) * 30);
      ui.text(this.msg.text, dx + 8, ty + bodyH - actH + 1 - lift, { font: 'body', color: this.msg.color, alpha: al, shadow: true, maxWidth: dw - 130 });
    }
    // footer
    ui.text(this.hints(), x + 10, y + H - 11, { font: 'small', color: COLORS.muted });
  }
}
