// Shared UI kit for the pause menu and the shop: rects, text fitting, safe icons/sprites/portraits, a scrolling
// row list with sliders/choices/toggles (mouse + keyboard + gamepad), and small drawing helpers.
// Everything is anchored by the caller to ui.w / ui.h. Nothing here throws on missing content.

import { COLORS, stripMarkup, type Engine, type UI } from '../engine';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const GOLD = '#ffe2a8';
export const GOOD = '#a6e07a';
export const BAD = '#ff5a5f';

/** Cut text to fit maxW px (plain text, no markup), adding an ellipsis. */
export function fit(ui: UI, text: string, maxW: number, font: 'body' | 'small' = 'body'): string {
  const f = ui.font(font);
  if (f.measure(text) <= maxW) return text;
  let s = text;
  while (s.length > 1 && f.measure(s + '…') > maxW) s = s.slice(0, -1);
  return s.trimEnd() + '…';
}

let iconSet: Set<string> | null = null;
/** Draw an icon only if the art library has it (the fallback is a plain diamond, with no warning spam). */
export function safeIcon(ui: UI, id: string | undefined, x: number, y: number, scale = 1, alpha = 1, fallback = 'i_star'): void {
  if (!id) return;
  try {
    if (!iconSet) iconSet = new Set(ui.host.art().listIcons());
  } catch {
    iconSet = new Set();
  }
  ui.icon(iconSet.has(id) ? id : iconSet.has(fallback) ? fallback : id, x, y, scale, alpha);
}

/** Draw the first idle frame of a sprite sheet inside a box (scaled down by integer only when it would not fit). */
export function drawSprite(ui: UI, engine: Engine, id: string | undefined, x: number, y: number, box: number, scale = 1): void {
  if (!id) return;
  let sh;
  try {
    sh = engine.art.sprite(id);
  } catch {
    sh = undefined;
  }
  if (!sh) return;
  const fi = sh.anims?.idle_down?.frames?.[0] ?? 0;
  const cols = Math.max(1, Math.floor(sh.image.w / sh.frameW));
  const sx = (fi % cols) * sh.frameW, sy = Math.floor(fi / cols) * sh.frameH;
  const w = sh.frameW * scale, h = sh.frameH * scale;
  ui.image(sh.image, x + Math.round((box - w) / 2), y + Math.round(box - h), { scale, sx, sy, sw: sh.frameW, sh: sh.frameH });
}

/** A 48x48 portrait in a framed slot. `speaker` is a registered speaker id; `portraitId` an art portrait id. */
export function drawPortrait(ui: UI, engine: Engine, o: { speaker?: string; portraitId?: string }, x: number, y: number, scale = 1, accent: string = COLORS.accent): void {
  let img;
  try {
    if (o.speaker) img = engine.speaker(o.speaker)?.portrait ?? null;
    else if (o.portraitId) img = engine.art.portrait(o.portraitId)?.image ?? null;
  } catch {
    img = null;
  }
  const s = 48 * scale;
  ui.rect(x - 2, y - 2, s + 4, s + 4, '#05060b', 0.8);
  if (img) ui.image(img, x, y, { scale });
  ui.frame(x - 2, y - 2, s + 4, s + 4, accent, 0.9);
}

/** Labelled bar with a value readout: `label` on the left in small caps, `value` on the right. */
export function labelBar(ui: UI, x: number, y: number, w: number, label: string, v: number, max: number, color: string, valueText?: string, segments?: number): void {
  ui.text(label, x, y, { font: 'small', color: COLORS.dim });
  ui.text(valueText ?? `${Math.round(v)}/${Math.round(max)}`, x + w, y, { font: 'small', align: 'right', color: COLORS.text });
  ui.bar(x, y + 8, w, 6, v, max, color, { segments });
}

/** Section title with a rule: "OBJECTIVE ────". */
export function sectionTitle(ui: UI, text: string, x: number, y: number, w: number, color: string = COLORS.accent): void {
  ui.text(text, x, y, { font: 'small', color });
  const tw = ui.font('small').measure(text.toUpperCase());
  ui.rect(x + tw + 4, y + 3, Math.max(0, w - tw - 4), 1, color, 0.4);
}

/** A key-cap glyph followed by a label. Returns the width used. */
export function keyHint(ui: UI, x: number, y: number, key: string, label: string, alpha = 1): number {
  const kw = ui.font('small').measure(key) + 6;
  ui.rect(x, y, kw, 9, COLORS.edgeHi, alpha);
  ui.rect(x, y + 8, kw, 1, COLORS.muted, alpha);
  ui.text(key, x + 3, y + 2, { font: 'small', color: COLORS.ink, alpha });
  const lw = ui.text(label, x + kw + 4, y - 1, { font: 'body', color: COLORS.dim, alpha }).w;
  return kw + 4 + lw + 10;
}

/** Wrapped text block clipped to a box. Returns the y after the block. */
export function para(ui: UI, text: string, x: number, y: number, w: number, maxLines: number, color: string = COLORS.text): number {
  const l = ui.layout(text, 'body', w, color);
  const to = Math.min(l.lines, maxLines);
  ui.drawLayout(l, x, y, { toLine: to });
  return y + to * 11 + (l.lines > to ? 0 : 0);
}

/** Clip drawing to a rect (restore with unclip). */
export function clip(ui: UI, r: Rect): void {
  const c = ui.ctx;
  c.save();
  c.beginPath();
  c.rect(r.x, r.y, r.w, r.h);
  c.clip();
}
export function unclip(ui: UI): void {
  ui.ctx.restore();
}

// ───────────────────────────── row list ─────────────────────────────

export interface Ctl {
  kind: 'slider' | 'choice' | 'toggle';
  get: () => number | boolean;
  set: (v: number | boolean) => void;
  min?: number;
  max?: number;
  step?: number;
  choices?: string[];
}

export interface Row {
  id: string;
  label: string;
  /** Section header: not selectable. */
  header?: boolean;
  icon?: string;
  /** Sprite id drawn instead of an icon. */
  sprite?: string;
  right?: string;
  color?: string;
  rightColor?: string;
  disabled?: boolean;
  /** Reads like text, not a button (selectable for its detail, but not activatable). */
  info?: boolean;
  ctl?: Ctl;
  data?: unknown;
}

export interface ListEvent {
  activate?: Row;
  /** left/right pressed on a non-control row (the caller may use it to leave the list). */
  edge?: 'left' | 'right';
  /** The pointer pressed on a row. */
  clicked?: boolean;
  changed?: boolean;
}

const ROW_H = 14;
const HEAD_H = 13;

export class ListView {
  index = 0;
  rows: Row[] = [];
  rect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private scroll = 0;
  private scrollTarget = 0;
  private flash = 0;
  private shakeId = '';
  private shakeT = 0;
  private dragId: string | null = null;
  private t = 0;
  private openT = 0;

  constructor(private engine?: Engine) {}

  /** Replace the rows, keeping the selection on the same row id when it still exists. */
  setRows(rows: Row[]): void {
    const keep = this.rows[this.index]?.id;
    this.rows = rows;
    let i = keep ? rows.findIndex((r) => r.id === keep && !r.header) : -1;
    if (i < 0) i = Math.min(this.index, Math.max(0, rows.length - 1));
    this.index = i;
    this.fix(1);
  }

  resetView(): void {
    this.scroll = this.scrollTarget = 0;
    this.openT = 0;
    this.index = 0;
    this.fix(1);
  }

  /** Replay the slide-in of the rows (page switch). */
  replay(): void {
    this.openT = 0;
  }

  get selected(): Row | null {
    return this.rows[this.index] ?? null;
  }

  /** Make the selection land on a selectable row. */
  fix(dir: 1 | -1): void {
    const n = this.rows.length;
    if (!n) {
      this.index = 0;
      return;
    }
    this.index = Math.max(0, Math.min(n - 1, this.index));
    for (let k = 0; k < n && this.rows[this.index]?.header; k++) this.index = (this.index + dir + n) % n;
  }

  /** Make a row id the selection. */
  select(id: string): void {
    const i = this.rows.findIndex((r) => r.id === id && !r.header);
    if (i >= 0) this.index = i;
  }

  nudge(id: string): void {
    this.shakeId = id;
    this.shakeT = 0.3;
  }

  private rowY(i: number): number {
    let y = 0;
    for (let k = 0; k < i; k++) y += this.rows[k].header ? HEAD_H : ROW_H;
    return y;
  }
  private totalH(): number {
    return this.rowY(this.rows.length);
  }

  /** Fast scroll: move the selection by n rows (clamped, lands on a selectable row). */
  jump(ui: UI, n: number): void {
    const len = this.rows.length;
    if (!len || !n) return;
    const from = this.index;
    this.index = Math.max(0, Math.min(len - 1, this.index + n));
    this.fix(n > 0 ? 1 : -1);
    if (this.index !== from) ui.sfx('ui_move', { volume: 0.5 });
  }

  private move(ui: UI, d: 1 | -1): void {
    const n = this.rows.length;
    if (!n) return;
    const from = this.index;
    let i = this.index;
    for (let k = 0; k < n; k++) {
      i = (i + d + n) % n;
      if (!this.rows[i].header) break;
    }
    if (i !== from) {
      this.index = i;
      ui.sfx('ui_move', { volume: 0.5 });
    }
  }

  private adjust(ui: UI, row: Row, dir: number): boolean {
    const c = row.ctl;
    if (!c || row.disabled) return false;
    if (c.kind === 'toggle') c.set(!c.get());
    else if (c.kind === 'slider') {
      const min = c.min ?? 0, max = c.max ?? 1, step = c.step ?? (max - min) / 10;
      const v = Math.max(min, Math.min(max, Math.round(((c.get() as number) + dir * step) / step) * step));
      c.set(+v.toFixed(4));
    } else {
      const n = c.choices?.length ?? 0;
      if (!n) return false;
      c.set(((c.get() as number) + dir + n) % n);
    }
    ui.sfx('ui_move', { volume: 0.6, pitch: 1.1 });
    return true;
  }

  /** moved = ui.pointerMoved() for this tick (call it once per tick and pass it in). */
  update(ui: UI, active: boolean, moved: boolean, dt: number): ListEvent {
    this.t += dt;
    this.openT += dt;
    this.flash = Math.max(0, this.flash - dt);
    this.shakeT = Math.max(0, this.shakeT - dt);
    const ev: ListEvent = {};
    const inp = ui.input;
    const r = this.rect;
    const sel = this.rows[this.index];
    if (active) {
      if (inp.repeat('up')) this.move(ui, -1);
      if (inp.repeat('down')) this.move(ui, 1);
      const cur = this.rows[this.index];
      if (inp.repeat('left')) {
        if (cur?.ctl) ev.changed = this.adjust(ui, cur, -1);
        else ev.edge = 'left';
      }
      if (inp.repeat('right')) {
        if (cur?.ctl) ev.changed = this.adjust(ui, cur, 1);
        else ev.edge = 'right';
      }
      if (inp.pressed('confirm') && cur) {
        if (cur.disabled) {
          ui.sfx('ui_error');
          this.nudge(cur.id);
        } else if (cur.ctl) {
          if (cur.ctl.kind !== 'slider') this.adjust(ui, cur, 1);
        } else if (!cur.info) {
          this.flash = 0.12;
          ev.activate = cur;
        }
      }
    }
    // pointer
    const p = inp.pointer;
    const total = this.totalH();
    const maxScroll = Math.max(0, total - r.h);
    if (p.wheel && ui.hover(r.x, r.y, r.w, r.h)) this.scrollTarget = Math.max(0, Math.min(maxScroll, this.scrollTarget + Math.sign(p.wheel) * ROW_H * 2));
    if (!p.down) this.dragId = null;
    if (r.w > 0) {
      for (let i = 0; i < this.rows.length; i++) {
        const row = this.rows[i];
        if (row.header) continue;
        const ry = r.y + this.rowY(i) - this.scroll;
        if (ry + ROW_H < r.y || ry > r.y + r.h) continue;
        const over = ui.hover(r.x, Math.max(ry, r.y), r.w, Math.min(ROW_H, r.y + r.h - ry)) && p.y >= r.y && p.y < r.y + r.h;
        if (over && moved && this.index !== i) {
          this.index = i;
          ui.sfx('ui_move', { volume: 0.35 });
        }
        const bx = r.x + r.w - 84;
        if (over && p.pressed) {
          this.index = i;
          ev.clicked = true;
          if (row.ctl?.kind === 'slider' && !row.disabled) {
            this.dragId = row.id;
          } else if (row.disabled) {
            ui.sfx('ui_error');
            this.nudge(row.id);
          } else if (row.ctl) {
            this.adjust(ui, row, p.x < bx + 40 && row.ctl.kind === 'choice' ? -1 : 1);
          } else if (!row.info) {
            this.flash = 0.12;
            ev.activate = row;
          }
        }
        if (this.dragId === row.id && p.down && row.ctl) {
          const c = row.ctl;
          const min = c.min ?? 0, max = c.max ?? 1, step = c.step ?? (max - min) / 10;
          const tk = Math.max(0, Math.min(1, (p.x - (r.x + r.w - 76)) / 60));
          const v = +(Math.round((min + tk * (max - min)) / step) * step).toFixed(4);
          if (v !== c.get()) {
            c.set(v);
            ui.sfx('ui_move', { volume: 0.4, pitch: 1.1 });
            ev.changed = true;
          }
        }
      }
    }
    void sel;
    // keep the selection visible, ease the scroll
    const sy = this.rowY(this.index);
    const rh = this.rows[this.index]?.header ? HEAD_H : ROW_H;
    if (r.h > 0) {
      if (sy < this.scrollTarget) this.scrollTarget = this.index <= 1 ? 0 : sy - HEAD_H;
      if (sy + rh > this.scrollTarget + r.h) this.scrollTarget = sy + rh - r.h;
      this.scrollTarget = Math.max(0, Math.min(maxScroll, this.scrollTarget));
    }
    this.scroll += (this.scrollTarget - this.scroll) * Math.min(1, dt * 16);
    if (Math.abs(this.scrollTarget - this.scroll) < 0.3) this.scroll = this.scrollTarget;
    return ev;
  }

  draw(ui: UI, r: Rect, active: boolean, accent: string): void {
    this.rect = r;
    ui.markHot(r.x, r.y, r.w, r.h);
    clip(ui, r);
    const rows = this.rows;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const h = row.header ? HEAD_H : ROW_H;
      const ry = Math.round(r.y + this.rowY(i) - this.scroll);
      if (ry + h < r.y || ry > r.y + r.h) continue;
      // staggered slide-in when a page opens
      const k = Math.max(0, Math.min(1, (this.openT - i * 0.012) / 0.14));
      const ease = 1 - (1 - k) * (1 - k);
      const ox = Math.round((1 - ease) * 8) + (this.shakeId === row.id && this.shakeT > 0 ? Math.round(Math.sin(this.shakeT * 70) * 2) : 0);
      const a = 0.2 + 0.8 * ease;
      if (row.header) {
        ui.text(row.label, r.x + 2 + ox, ry + 3, { font: 'small', color: accent, alpha: a });
        const tw = ui.font('small').measure(row.label.toUpperCase());
        ui.rect(r.x + 6 + tw + ox, ry + 6, Math.max(0, r.w - tw - 14), 1, accent, 0.35 * a);
        continue;
      }
      const sel = i === this.index;
      if (sel) {
        ui.rect(r.x + 1, ry, r.w - 2, h - 1, accent, active ? (this.flash > 0 ? 0.5 : 0.18) : 0.07);
        if (active) ui.rect(r.x + 1, ry, 2, h - 1, accent, 0.9);
        if (active) ui.cursor(r.x + 12 + ox, ry + 3, accent);
      }
      const dim = row.disabled;
      const col = dim ? COLORS.muted : sel ? '#ffffff' : row.color ?? COLORS.text;
      let lx = r.x + 14 + ox;
      if (row.icon) {
        safeIcon(ui, row.icon, lx, ry + 1, 1, dim ? 0.45 : a);
        lx += 15;
      } else if (row.sprite) {
        if (this.engine) drawSprite(ui, this.engine, row.sprite, lx - 1, ry, 14, 1);
        lx += 15;
      }
      const rightW = row.right ? ui.font('body').measure(row.right) + 6 : 0;
      let ctlW = 0;
      if (row.ctl) ctlW = row.ctl.kind === 'slider' ? 92 : row.ctl.kind === 'toggle' ? 34 : 86;
      const maxLabel = r.x + r.w - 6 - lx - rightW - ctlW + ox;
      ui.text(fit(ui, stripMarkup(row.label), Math.max(20, maxLabel)), lx, ry + 3, { color: col, alpha: a, markup: false });
      const rx = r.x + r.w - 8 + ox;
      if (row.ctl) this.drawCtl(ui, row, rx, ry, sel && active ? accent : COLORS.dim, r);
      else if (row.right) ui.text(row.right, rx, ry + 3, { align: 'right', color: dim ? COLORS.muted : row.rightColor ?? COLORS.dim, alpha: a, markup: false });
    }
    unclip(ui);
    // scrollbar
    const total = this.totalH();
    if (total > r.h) {
      const th = Math.max(10, Math.round((r.h * r.h) / total));
      const ty = r.y + Math.round((this.scroll / (total - r.h)) * (r.h - th));
      ui.rect(r.x + r.w - 2, r.y, 1, r.h, '#262b40', 0.8);
      ui.rect(r.x + r.w - 2, ty, 1, th, accent, 0.9);
    }
  }

  private drawCtl(ui: UI, row: Row, rx: number, ry: number, accent: string, r: Rect): void {
    const c = row.ctl!;
    if (c.kind === 'toggle') {
      const on = !!c.get();
      ui.rect(rx - 28, ry + 2, 28, 9, on ? accent : '#262b40');
      ui.text(on ? 'ON' : 'OFF', rx - 14, ry + 3, { font: 'small', align: 'center', color: on ? COLORS.ink : COLORS.dim });
    } else if (c.kind === 'slider') {
      const min = c.min ?? 0, max = c.max ?? 1;
      const v = c.get() as number;
      const bx = r.x + r.w - 76;
      ui.bar(bx, ry + 4, 60, 5, v - min, max - min, accent);
      const kx = bx + Math.round(((v - min) / (max - min || 1)) * 58);
      ui.rect(kx, ry + 2, 2, 9, '#ffffff');
      ui.text(`${Math.round(((v - min) / (max - min || 1)) * 100)}`, bx - 4, ry + 4, { font: 'small', align: 'right', color: COLORS.dim });
    } else {
      const txt = c.choices?.[c.get() as number] ?? '';
      ui.text(`{c:${accent}}◀{/c} ${txt} {c:${accent}}▶{/c}`, rx, ry + 3, { align: 'right' });
    }
  }
}

/** Floating "+12" style popups that rise and fade (shop scrap counter, item use). */
export class Floaters {
  private list: { text: string; x: number; y: number; t: number; color: string }[] = [];
  add(text: string, x: number, y: number, color: string): void {
    this.list.push({ text, x, y, t: 0, color });
    if (this.list.length > 8) this.list.shift();
  }
  update(dt: number): void {
    for (const f of this.list) f.t += dt;
    this.list = this.list.filter((f) => f.t < 1);
  }
  draw(ui: UI): void {
    for (const f of this.list) {
      const k = f.t;
      ui.text(f.text, f.x, f.y - Math.round(k * 16), { align: 'center', color: f.color, shadow: true, alpha: Math.min(1, (1 - k) * 2) });
    }
  }
}
