// The command bar and its pages: keyboard / gamepad / mouse navigation, greyed actions with reasons, debug options.
import { COLORS, type UI } from '../../engine';
import type { BattleAction } from '../../systems/battle';
import type { Rect } from '../kit';
import { drawButton, drawCard } from './cards';
import { entries, type Entry, type Page } from './entries';
import { sfx } from './audio';
import type { View } from './view';

const ROOT_KEYS = ['', '', '', '', ''];

export class CommandMenu {
  page: Page = 'root';
  private stack: Page[] = [];
  private idx: Record<string, number> = {};
  private item = 'biogel';
  private rects: Rect[] = [];
  private rootRects: Rect[] = [];
  /** Set when the player picks a legal action. */
  picked: BattleAction | null = null;
  /** Forced pages (swap after a power-down, learn) cannot be backed out of. */
  forced = false;
  /** Brief red shake on a refused pick. */
  private deny = 0;
  private rootSel = 0;

  reset(page: Page = 'root', forced = false): void {
    this.page = page;
    this.stack = [];
    this.forced = forced;
    this.picked = null;
  }

  /** Put the cursor on the first entry that can be picked (forced swap / learn pages). */
  focusFirstOpen(v: View): void {
    const i = this.list(v).findIndex((e) => !e.off);
    if (i >= 0) this.idx[this.page] = i;
  }

  list(v: View): Entry[] {
    return entries(v.b, this.page, this.item);
  }

  sel(): number {
    return this.idx[this.page] ?? 0;
  }

  current(v: View): Entry | null {
    const l = this.list(v);
    return l[Math.min(this.sel(), l.length - 1)] ?? null;
  }

  /** Activate entry i of the current page (keyboard, mouse or the debug hook). Returns true if it did anything. */
  activate(v: View, i: number): boolean {
    const l = this.list(v);
    const en = l[i];
    if (!en) return false;
    this.idx[this.page] = i;
    if (en.off) {
      this.deny = 0.3;
      sfx('ui_error', { volume: 0.6 });
      v.line = en.off;
      v.reveal = 999;
      v.lineColor = '#ff8a8f';
      return false;
    }
    if (en.next) {
      if (this.page === 'items') this.item = en.id;
      if (this.page === 'root') this.rootSel = i;
      this.open(en.next);
      sfx('ui_confirm', { volume: 0.6 });
      return true;
    }
    if (en.action) {
      this.picked = en.action;
      sfx('ui_confirm', { volume: 0.7 });
      return true;
    }
    return false;
  }

  /** Go to a page, remembering this one for back(). */
  private open(page: Page): void {
    this.stack.push(this.page);
    this.page = page;
  }

  /** Would cancel step back a page? True on every page but the root and the forced ones, however it was opened. */
  canBack(): boolean {
    return !this.forced && this.page !== 'root';
  }

  back(): boolean {
    if (!this.canBack()) return false;
    this.page = this.stack.pop() ?? 'root';
    sfx('ui_cancel', { volume: 0.5 });
    return true;
  }

  update(ui: UI, v: View): void {
    this.deny = Math.max(0, this.deny - 1 / 60);
    const inp = ui.input;
    const l = this.list(v);
    const n = l.length;
    if (!n) return;
    let i = Math.min(this.sel(), n - 1);
    const cols = this.page === 'root' ? n : this.cols(v, n);
    const mv = (d: number) => {
      i = (i + d + n) % n;
      this.idx[this.page] = i;
      sfx('ui_move', { volume: 0.45 });
    };
    if (inp.repeat('left')) mv(-1);
    if (inp.repeat('right')) mv(1);
    if (inp.repeat('up')) {
      if (this.page !== 'root' && i - cols >= 0) mv(-cols);
      else if (this.page !== 'root' && !this.forced) this.back();
    }
    if (inp.repeat('down') && this.page !== 'root' && i + cols < n) mv(cols);
    if (this.page === 'root' || this.page === 'moves') {
      const keys = ['ability1', 'ability2', 'ability3', 'ability4'] as const;
      keys.forEach((k, ki) => {
        if (!inp.pressed(k)) return;
        if (this.page === 'root') {
          this.rootSel = 0;
          this.open('moves');
        }
        if (ki < this.list(v).length) this.activate(v, ki);
      });
    }
    if (inp.pressed('confirm')) this.activate(v, i);
    else if (inp.pressed('cancel') || inp.pointer.rightPressed) this.back();
    // pointer
    const p = inp.pointer;
    const moved = ui.pointerMoved();
    const rs = this.page === 'root' ? this.rootRects : this.rects;
    rs.forEach((r, ri) => {
      if (!ui.hover(r.x, r.y, r.w, r.h)) return;
      if (moved && ri !== i) {
        this.idx[this.page] = ri;
        i = ri;
      }
      if (p.pressed) this.activate(v, ri);
    });
    if (this.page !== 'root' && p.pressed && !rs.some((r) => ui.hover(r.x, r.y, r.w, r.h))) {
      // clicking a bar button while a page is open switches page
      this.rootRects.forEach((r, ri) => {
        if (!ui.hover(r.x, r.y, r.w, r.h) || this.forced) return;
        this.reset('root');
        this.activate(v, ri);
      });
    }
    // menu description in the strip
    const cur = this.current(v);
    if (cur && this.deny <= 0) {
      v.line = cur.off ? `${cur.label}: ${cur.off}` : cur.desc;
      v.reveal = 999;
      v.lineColor = cur.off ? COLORS.muted : COLORS.dim;
    }
    inp.consume('confirm', 'cancel', 'menu', 'interact');
  }

  private cols(v: View, n: number): number {
    if (this.page === 'moves' || this.page === 'learn') return v.L.narrow ? 2 : Math.min(n, 5);
    return v.L.narrow ? Math.min(n, 3) : Math.min(n, 5);
  }

  draw(ui: UI, v: View, active = true): void {
    const L = v.L;
    const root = entries(v.b, 'root');
    const showBar = this.page !== 'learn' && !(this.forced && this.page === 'swap');
    // bar
    this.rootRects = [];
    const bw = Math.floor((L.bar.w - (root.length - 1) * 4) / root.length);
    const g = ui.input.glyph.bind(ui.input);
    // one style for the whole bar: if any label does not fit, every button goes icon-over-label
    const tight = root.some((en) => 14 + ui.measure(en.label) > bw - 6);
    if (showBar) root.forEach((en, i) => {
      const r = { x: L.bar.x + i * (bw + 4), y: L.bar.y, w: bw, h: L.bar.h };
      this.rootRects.push(r);
      const sel = active && (this.page === 'root' ? this.sel() === i : this.rootSel === i);
      drawButton(ui, active ? en : { ...en, off: en.off ?? 'busy' }, r, sel, v.t, i === 0 && active ? g('ability1') + '-4' : ROOT_KEYS[i] ?? '', tight);
    });
    if (this.page === 'root' || !active) return;
    // page cards
    const l = this.list(v);
    const n = l.length;
    const cols = this.cols(v, n);
    const rows = Math.ceil(n / cols);
    const gap = 4;
    // narrow screens: compact two-line move cards keep the robots in view
    // (items / command / swap stay short too, so two rows end above the robots' feet)
    const ch = L.narrow && this.page === 'moves' ? 30 : Math.min(L.narrow && this.page !== 'learn' ? 34 : 46, Math.floor((L.cards.h - (rows - 1) * gap) / Math.max(1, rows)));
    const top = L.strip.y - 3 - rows * ch - (rows - 1) * gap;
    const cw = Math.min(this.page === 'moves' || this.page === 'learn' ? 170 : 150, Math.floor((L.cards.w - (cols - 1) * gap) / cols));
    this.rects = [];
    const shx = this.deny > 0 ? Math.round(Math.sin(this.deny * 80) * 3) : 0;
    for (let i = 0; i < n; i++) {
      const c = i % cols, r = Math.floor(i / cols);
      const rect = { x: L.cards.x + c * (cw + gap), y: top + r * (ch + gap), w: cw, h: ch };
      this.rects.push(rect);
      const s = this.sel() === i;
      drawCard(ui, v.b, l[i]!, { ...rect, x: rect.x + (s ? shx : 0) }, s, v.t, v.revealed);
    }
  }

  /** Debug hook: labels of the current page (+ 'Back' when it can go back). */
  options(v: View): string[] {
    const l = this.list(v).map((e) => (e.off ? `${e.label} (${e.off})` : e.label));
    if (this.canBack()) l.push('Back');
    return l;
  }

  choose(v: View, i: number): boolean {
    const n = this.list(v).length;
    if (i === n && this.page !== 'root') return this.back();
    return this.activate(v, i);
  }
}
