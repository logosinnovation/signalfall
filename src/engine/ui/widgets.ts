// Modal widgets: vertical Menu (buttons, toggles, sliders, choices, tabs, descriptions, keyboard + gamepad +
// mouse hover/click, bouncing cursor, disabled items, scrolling), Confirm dialog and icon Grid.

import { COLORS, type Modal, type UI } from './ui';

export interface MenuItem {
  label: string;
  value?: unknown;
  disabled?: boolean;
  /** Shown in the description area when selected. */
  desc?: string;
  /** Right-aligned text (price, count, key). */
  right?: string;
  icon?: string;
  color?: string;
  /** Control type (default 'button'). */
  kind?: 'button' | 'toggle' | 'slider' | 'choice';
  /** toggle: boolean; slider: number; choice: option index. */
  get?: () => number | boolean;
  set?: (v: number | boolean) => void;
  min?: number;
  max?: number;
  step?: number;
  choices?: string[];
}

export interface MenuOpts {
  id?: string;
  title?: string;
  items?: MenuItem[];
  /** Tabbed menu: each tab has its own items. Switch with left/right, Q/F (LB/RB) or a click. */
  tabs?: { label: string; items: MenuItem[] }[];
  /** Top-left position; omitted = centered. */
  x?: number;
  y?: number;
  w?: number;
  index?: number;
  /** Cancel closes with result -1 (default true). */
  cancelable?: boolean;
  accent?: string;
  maxVisible?: number;
  /** Buttons call onSelect and keep the menu open (settings pages). */
  keepOpen?: boolean;
  onSelect?: (index: number, item: MenuItem, menu: Menu) => void;
  onChange?: (index: number, item: MenuItem) => void;
  footer?: string;
  /** Darken the screen behind the menu. */
  dim?: boolean;
}

const ROW = 14;

export class Menu implements Modal {
  readonly id: string;
  closed = false;
  blocking = true;
  /** null while open; selected index, or -1 when cancelled. */
  result: number | null = null;
  index: number;
  tab = 0;
  private scroll = 0;
  private openT = 0;
  private flashT = 0;
  private rect = { x: 0, y: 0, w: 0, h: 0, listY: 0 };

  constructor(readonly opts: MenuOpts) {
    this.id = opts.id ?? 'menu';
    this.index = opts.index ?? 0;
    const items = this.items;
    if (items.length && items[this.index]?.disabled) {
      const first = items.findIndex((i) => !i.disabled);
      if (first >= 0) this.index = first;
    }
  }

  get items(): MenuItem[] {
    if (this.opts.tabs?.length) return this.opts.tabs[Math.min(this.tab, this.opts.tabs.length - 1)].items;
    return this.opts.items ?? [];
  }

  get selected(): MenuItem | undefined {
    return this.items[this.index];
  }

  options(): string[] {
    return this.items.map((i) => i.label);
  }

  /** Debug: select item i as if confirmed. */
  choose(i: number): boolean {
    if (i < 0 || i >= this.items.length) return false;
    this.index = i;
    this.activate(null);
    return true;
  }

  close(result: number): void {
    this.result = result;
    this.closed = true;
  }

  private move(d: number, ui: UI): void {
    const n = this.items.length;
    if (!n) return;
    this.index = (this.index + d + n) % n;
    ui.sfx('ui_move', { volume: 0.5 });
    this.opts.onChange?.(this.index, this.items[this.index]);
  }

  private setTab(t: number, ui: UI): void {
    const n = this.opts.tabs?.length ?? 0;
    if (n < 2) return;
    this.tab = (t + n) % n;
    this.index = 0;
    this.scroll = 0;
    ui.sfx('ui_tab');
  }

  private adjust(item: MenuItem, dir: number, ui: UI | null): void {
    if (item.disabled || !item.set || !item.get) return;
    if (item.kind === 'toggle') item.set(!item.get());
    else if (item.kind === 'slider') {
      const min = item.min ?? 0, max = item.max ?? 1, step = item.step ?? (max - min) / 10;
      const v = Math.max(min, Math.min(max, Math.round(((item.get() as number) + dir * step) / step) * step));
      item.set(+v.toFixed(4));
    } else if (item.kind === 'choice') {
      const n = item.choices?.length ?? 0;
      if (n) item.set(((item.get() as number) + dir + n) % n);
    }
    ui?.sfx('ui_move', { volume: 0.6, pitch: 1.1 });
  }

  private activate(ui: UI | null): void {
    const item = this.items[this.index];
    if (!item) return;
    if (item.disabled) {
      ui?.sfx('ui_error');
      return;
    }
    if (item.kind === 'toggle' || item.kind === 'choice') {
      this.adjust(item, 1, ui);
      return;
    }
    if (item.kind === 'slider') return;
    ui?.sfx('ui_confirm');
    this.flashT = 0.12;
    this.opts.onSelect?.(this.index, item, this);
    if (!this.opts.keepOpen) this.close(this.index);
  }

  update(dt: number, ui: UI): void {
    this.openT += dt;
    this.flashT = Math.max(0, this.flashT - dt);
    const inp = ui.input;
    const items = this.items;
    const item = items[this.index];
    const ctl = item && (item.kind === 'slider' || item.kind === 'choice' || item.kind === 'toggle');
    if (inp.repeat('up')) this.move(-1, ui);
    if (inp.repeat('down')) this.move(1, ui);
    if (inp.pressed('skillA')) this.setTab(this.tab - 1, ui);
    if (inp.pressed('skillB')) this.setTab(this.tab + 1, ui);
    if (inp.repeat('left')) {
      if (ctl) this.adjust(item, -1, ui);
      else this.setTab(this.tab - 1, ui);
    }
    if (inp.repeat('right')) {
      if (ctl) this.adjust(item, 1, ui);
      else this.setTab(this.tab + 1, ui);
    }
    if (inp.pressed('confirm')) this.activate(ui);
    else if (inp.pressed('cancel') && (this.opts.cancelable ?? true)) {
      ui.sfx('ui_cancel');
      this.close(-1);
      return;
    }
    // pointer
    const p = inp.pointer;
    const r = this.rect;
    const vis = this.visibleCount();
    if (p.wheel && items.length > vis) this.scroll = Math.max(0, Math.min(items.length - vis, this.scroll + p.wheel));
    const moved = ui.pointerMoved();
    for (let i = 0; i < vis; i++) {
      const k = i + this.scroll;
      if (k >= items.length) break;
      const ry = r.listY + i * ROW;
      if (ui.hover(r.x + 4, ry, r.w - 8, ROW)) {
        if (moved && this.index !== k) {
          this.index = k;
          ui.sfx('ui_move', { volume: 0.35 });
          this.opts.onChange?.(k, items[k]);
        }
        if (p.pressed) {
          this.index = k;
          const it = items[k];
          if (it.kind === 'slider' && it.set && !it.disabled) {
            const bx = r.x + r.w - 76;
            const t = Math.max(0, Math.min(1, (p.x - bx) / 60));
            const min = it.min ?? 0, max = it.max ?? 1, step = it.step ?? (max - min) / 10;
            it.set(+(Math.round((min + t * (max - min)) / step) * step).toFixed(4));
            ui.sfx('ui_move', { volume: 0.6 });
          } else this.activate(ui);
        }
      }
    }
    if (this.opts.tabs && p.pressed) {
      const tabs = this.opts.tabs;
      let tx = r.x + 8;
      for (let i = 0; i < tabs.length; i++) {
        const tw = ui.measure(tabs[i].label) + 12;
        if (ui.hover(tx, r.y + (this.opts.title ? 16 : 6), tw, 13)) this.setTab(i, ui);
        tx += tw + 3;
      }
    }
    if (p.rightPressed && (this.opts.cancelable ?? true)) {
      ui.sfx('ui_cancel');
      this.close(-1);
    }
    // keep selection visible
    if (this.index < this.scroll) this.scroll = this.index;
    if (this.index >= this.scroll + vis) this.scroll = this.index - vis + 1;
  }

  private visibleCount(): number {
    return Math.min(this.items.length, this.opts.maxVisible ?? 9);
  }

  private width(ui: UI): number {
    if (this.opts.w) return this.opts.w;
    let w = this.opts.title ? ui.measure(this.opts.title) + 20 : 80;
    const all = this.opts.tabs ? this.opts.tabs.flatMap((t) => t.items) : this.items;
    for (const it of all) {
      let iw = ui.measure(it.label) + 30 + (it.icon ? 16 : 0);
      if (it.right) iw += ui.measure(it.right) + 12;
      if (it.kind === 'slider') iw += 86;
      if (it.kind === 'toggle') iw += 40;
      if (it.kind === 'choice') iw += 20 + Math.max(...(it.choices ?? ['']).map((c) => ui.measure(c)));
      w = Math.max(w, iw);
    }
    if (this.opts.tabs) w = Math.max(w, this.opts.tabs.reduce((s, t) => s + ui.measure(t.label) + 15, 16));
    return Math.min(ui.w - 16, Math.max(110, w));
  }

  draw(ui: UI): void {
    const items = this.items;
    const w = this.width(ui);
    const hasDesc = (this.opts.tabs ? this.opts.tabs.flatMap((t) => t.items) : items).some((i) => i.desc);
    const descL = hasDesc ? ui.layout(items[this.index]?.desc ?? '', 'body', w - 16, COLORS.dim) : null;
    const descLines = hasDesc ? Math.max(2, descL!.lines) : 0;
    const vis = this.visibleCount();
    const headH = (this.opts.title ? 16 : 6) + (this.opts.tabs ? 17 : 0);
    const h = headH + vis * ROW + 6 + (hasDesc ? descLines * 11 + 8 : 0) + (this.opts.footer ? 12 : 0);
    const k = Math.min(1, this.openT / 0.12);
    const ease = 1 - (1 - k) * (1 - k);
    const x = Math.round(this.opts.x ?? (ui.w - w) / 2);
    const y = Math.round((this.opts.y ?? (ui.h - h) / 2) + (1 - ease) * 8);
    const accent = this.opts.accent ?? COLORS.accent;
    if (this.opts.dim) ui.rect(0, 0, ui.w, ui.h, '#05060b', 0.5 * ease);
    ui.panel(x, y, w, h, { alpha: 0.3 + 0.7 * ease, accent });
    if (this.opts.title) ui.text(this.opts.title, x + 8, y + 5, { color: accent, shadow: true });
    let cy = y + (this.opts.title ? 16 : 6);
    if (this.opts.tabs) {
      let tx = x + 8;
      this.opts.tabs.forEach((t, i) => {
        const tw = ui.measure(t.label) + 12;
        const sel = i === this.tab;
        ui.rect(tx, cy, tw, 13, sel ? accent : '#262b40', sel ? 0.9 : 0.8);
        ui.text(t.label, tx + 6, cy + 3, { color: sel ? COLORS.ink : COLORS.dim });
        tx += tw + 3;
      });
      ui.rect(x + 6, cy + 14, w - 12, 1, accent, 0.5);
      cy += 17;
    }
    this.rect = { x, y, w, h, listY: cy };
    for (let i = 0; i < vis; i++) {
      const idx = i + this.scroll;
      const it = items[idx];
      if (!it) break;
      const ry = cy + i * ROW;
      const sel = idx === this.index;
      if (sel) {
        ui.rect(x + 4, ry, w - 8, ROW - 1, accent, this.flashT > 0 ? 0.45 : 0.16);
        ui.cursor(x + 13, ry + 3, accent);
      }
      const col = it.disabled ? COLORS.muted : sel ? '#ffffff' : it.color ?? COLORS.text;
      let lx = x + 16;
      if (it.icon) {
        ui.icon(it.icon, lx, ry + 1, 1, it.disabled ? 0.5 : 1);
        lx += 16;
      }
      ui.text(it.label, lx, ry + 3, { color: col });
      const rx = x + w - 10;
      if (it.kind === 'toggle' && it.get) {
        const on = !!it.get();
        ui.rect(rx - 26, ry + 2, 26, 9, on ? accent : '#262b40');
        ui.text(on ? 'ON' : 'OFF', rx - 13, ry + 3, { font: 'small', align: 'center', color: on ? COLORS.ink : COLORS.dim });
      } else if (it.kind === 'slider' && it.get) {
        const min = it.min ?? 0, max = it.max ?? 1;
        const v = it.get() as number;
        const bx = x + w - 76;
        ui.bar(bx, ry + 4, 60, 5, v - min, max - min, sel ? accent : COLORS.edge);
        const kx = bx + Math.round(((v - min) / (max - min || 1)) * 58);
        ui.rect(kx, ry + 2, 2, 9, '#ffffff');
        ui.text(`${Math.round(((v - min) / (max - min || 1)) * 100)}`, bx - 4, ry + 4, { font: 'small', align: 'right', color: COLORS.dim });
      } else if (it.kind === 'choice' && it.get) {
        const c = it.choices?.[it.get() as number] ?? '';
        ui.text(`{c:${sel ? accent : COLORS.dim}}◀{/c} ${c} {c:${sel ? accent : COLORS.dim}}▶{/c}`, rx, ry + 3, { align: 'right' });
      } else if (it.right) ui.text(it.right, rx, ry + 3, { align: 'right', color: it.disabled ? COLORS.muted : COLORS.dim });
    }
    if (items.length > vis) {
      if (this.scroll > 0) ui.text('▲', x + w - 10, cy - 8, { font: 'small', color: accent });
      if (this.scroll + vis < items.length) ui.text('▼', x + w - 10, cy + vis * ROW - 3, { font: 'small', color: accent });
    }
    let by = cy + vis * ROW + 4;
    if (hasDesc && descL) {
      ui.rect(x + 6, by, w - 12, 1, accent, 0.35);
      ui.drawLayout(descL, x + 8, by + 5);
      by += descLines * 11 + 8;
    }
    if (this.opts.footer) ui.text(this.opts.footer, x + w / 2, by + 1, { font: 'small', align: 'center', color: COLORS.muted });
  }
}

/** Yes/No confirm dialog; result 0 = yes, 1 = no, -1 = cancelled. */
export class Confirm extends Menu {
  constructor(text: string, opts: { id?: string; yes?: string; no?: string; accent?: string; defaultNo?: boolean } = {}) {
    super({
      id: opts.id ?? 'confirm',
      title: text,
      items: [{ label: opts.yes ?? 'Yes' }, { label: opts.no ?? 'No' }],
      index: opts.defaultNo ? 1 : 0,
      accent: opts.accent,
      dim: true,
    });
  }
  /** true if confirmed. */
  get yes(): boolean {
    return this.result === 0;
  }
}

export interface GridCell {
  label: string;
  icon?: string;
  count?: number;
  disabled?: boolean;
  desc?: string;
}

/** Icon grid (inventory, crew). result = cell index or -1. */
export class Grid implements Modal {
  readonly id: string;
  closed = false;
  result: number | null = null;
  index = 0;
  private openT = 0;
  private rect = { x: 0, y: 0, cell: 26 };

  constructor(readonly opts: { id?: string; title?: string; cells: GridCell[]; cols?: number; accent?: string; cancelable?: boolean }) {
    this.id = opts.id ?? 'grid';
  }

  options(): string[] {
    return this.opts.cells.map((c) => c.label);
  }
  choose(i: number): boolean {
    if (i < 0 || i >= this.opts.cells.length) return false;
    this.index = i;
    this.result = i;
    this.closed = true;
    return true;
  }

  update(dt: number, ui: UI): void {
    this.openT += dt;
    const inp = ui.input;
    const n = this.opts.cells.length;
    const cols = this.opts.cols ?? 6;
    const mv = (d: number) => {
      if (!n) return;
      this.index = Math.max(0, Math.min(n - 1, this.index + d));
      ui.sfx('ui_move', { volume: 0.5 });
    };
    if (inp.repeat('left')) mv(-1);
    if (inp.repeat('right')) mv(1);
    if (inp.repeat('up')) mv(-cols);
    if (inp.repeat('down')) mv(cols);
    const sel = () => {
      const c = this.opts.cells[this.index];
      if (!c || c.disabled) return ui.sfx('ui_error');
      ui.sfx('ui_confirm');
      this.result = this.index;
      this.closed = true;
    };
    if (inp.pressed('confirm')) sel();
    else if ((inp.pressed('cancel') || inp.pointer.rightPressed) && (this.opts.cancelable ?? true)) {
      ui.sfx('ui_cancel');
      this.result = -1;
      this.closed = true;
      return;
    }
    const moved = ui.pointerMoved();
    const { x, y, cell } = this.rect;
    for (let i = 0; i < n; i++) {
      const cx = x + 8 + (i % cols) * (cell + 3), cy = y + 18 + Math.floor(i / cols) * (cell + 3);
      if (ui.hover(cx, cy, cell, cell)) {
        if (moved && this.index !== i) {
          this.index = i;
          ui.sfx('ui_move', { volume: 0.35 });
        }
        if (inp.pointer.pressed) sel();
      }
    }
  }

  draw(ui: UI): void {
    const cols = this.opts.cols ?? 6;
    const n = this.opts.cells.length;
    const rows = Math.max(1, Math.ceil(n / cols));
    const cell = 26;
    const w = 16 + cols * (cell + 3) - 3;
    const desc = this.opts.cells[this.index]?.desc ?? this.opts.cells[this.index]?.label ?? '';
    const h = 18 + rows * (cell + 3) + 22;
    const k = Math.min(1, this.openT / 0.12);
    const x = Math.round((ui.w - w) / 2), y = Math.round((ui.h - h) / 2 + (1 - k) * 8);
    this.rect = { x, y, cell };
    const accent = this.opts.accent ?? COLORS.accent;
    ui.panel(x, y, w, h, { accent, alpha: 0.3 + 0.7 * k });
    if (this.opts.title) ui.text(this.opts.title, x + 8, y + 5, { color: accent });
    this.opts.cells.forEach((c, i) => {
      const cx = x + 8 + (i % cols) * (cell + 3), cy = y + 18 + Math.floor(i / cols) * (cell + 3);
      const sel = i === this.index;
      ui.rect(cx, cy, cell, cell, sel ? accent : '#1b2448', sel ? 0.35 : 0.8);
      ui.frame(cx, cy, cell, cell, sel ? accent : '#3a3f55');
      if (c.icon) ui.icon(c.icon, cx + 5, cy + 5, 1, c.disabled ? 0.4 : 1);
      else ui.text(c.label.slice(0, 2), cx + cell / 2, cy + 9, { align: 'center', color: c.disabled ? COLORS.muted : COLORS.text });
      if (c.count !== undefined) ui.text(`${c.count}`, cx + cell - 2, cy + cell - 7, { font: 'small', align: 'right', shadow: true });
    });
    ui.text(desc, x + 8, y + h - 16, { maxWidth: w - 16, color: COLORS.dim });
  }
}
