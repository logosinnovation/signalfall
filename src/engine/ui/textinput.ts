// Name entry: type with the keyboard, or pick characters from an on-screen grid (gamepad/mouse).
// result: the entered string, or null when cancelled.

import { COLORS, type Modal, type UI } from './ui';

export interface TextInputOpts {
  id?: string;
  prompt: string;
  initial?: string;
  /** Max length (default 12). */
  max?: number;
  /** Allow cancel (result null). Default false. */
  cancelable?: boolean;
  /** Allowed characters (default letters, digits, space, - ' .). */
  allowed?: RegExp;
  accent?: string;
}

const GRID = ['ABCDEFGHIJKLM', 'NOPQRSTUVWXYZ', 'abcdefghijklm', 'nopqrstuvwxyz', "0123456789-'."];
const ACTIONS = ['SPACE', 'DEL', 'OK'];

export class TextInput implements Modal {
  readonly id: string;
  closed = false;
  result: string | null = null;
  done = false;
  value: string;
  private gx = 0;
  private gy = 0;
  private openT = 0;
  private rect = { x: 0, y: 0, cell: 13 };
  private max: number;
  private allowed: RegExp;

  constructor(private ui: UI, readonly opts: TextInputOpts) {
    this.id = opts.id ?? 'textinput';
    this.value = (opts.initial ?? '').slice(0, opts.max ?? 12);
    this.max = opts.max ?? 12;
    this.allowed = opts.allowed ?? /^[A-Za-z0-9 .'-]$/;
    ui.input.textMode = true;
    ui.input.takeText();
  }

  onClose(): void {
    this.ui.input.textMode = false;
  }

  options(): string[] {
    return [...GRID.join(''), ...ACTIONS];
  }

  /** Debug: type text directly. */
  type(text: string): void {
    for (const ch of text) this.key(ch);
  }

  /** Debug: choose = confirm current value (index ignored). */
  choose(): boolean {
    this.submit();
    return true;
  }

  private key(ch: string): void {
    if (ch === '\b') {
      if (this.value.length) {
        this.value = this.value.slice(0, -1);
        this.ui.sfx('ui_type', { pitch: 0.8 });
      }
      return;
    }
    if (ch === '\n') {
      this.submit();
      return;
    }
    if (!this.allowed.test(ch)) return;
    if (this.value.length >= this.max) {
      this.ui.sfx('ui_error');
      return;
    }
    if (ch === ' ' && (!this.value.length || this.value.endsWith(' '))) return;
    this.value += ch;
    this.ui.sfx('ui_type');
  }

  private submit(): void {
    const v = this.value.trim();
    if (!v.length) {
      this.ui.sfx('ui_error');
      return;
    }
    this.ui.sfx('ui_confirm');
    this.result = v;
    this.done = true;
    this.closed = true;
  }

  private gridAction(): void {
    if (this.gy < GRID.length) this.key(GRID[this.gy][this.gx] ?? '');
    else {
      const a = ACTIONS[Math.min(this.gx, ACTIONS.length - 1)];
      if (a === 'SPACE') this.key(' ');
      else if (a === 'DEL') this.key('\b');
      else this.submit();
    }
  }

  private rowLen(y: number): number {
    return y < GRID.length ? GRID[y].length : ACTIONS.length;
  }

  update(dt: number, ui: UI): void {
    this.openT += dt;
    ui.input.textMode = true;
    for (const ch of ui.input.takeText()) this.key(ch);
    if (this.closed) return;
    const inp = ui.input;
    const rows = GRID.length + 1;
    const mv = (dx: number, dy: number) => {
      if (dy) {
        const frac = this.gx / Math.max(1, this.rowLen(this.gy) - 1);
        this.gy = (this.gy + dy + rows) % rows;
        this.gx = Math.round(frac * (this.rowLen(this.gy) - 1));
      }
      if (dx) this.gx = (this.gx + dx + this.rowLen(this.gy)) % this.rowLen(this.gy);
      ui.sfx('ui_move', { volume: 0.4 });
    };
    if (inp.repeat('left')) mv(-1, 0);
    if (inp.repeat('right')) mv(1, 0);
    if (inp.repeat('up')) mv(0, -1);
    if (inp.repeat('down')) mv(0, 1);
    if (inp.pressed('confirm')) this.gridAction();
    if (inp.pressed('cancel')) {
      if (this.value.length) this.key('\b');
      else if (this.opts.cancelable) {
        ui.sfx('ui_cancel');
        this.result = null;
        this.done = true;
        this.closed = true;
        return;
      }
    }
    // pointer
    const { x, y, cell } = this.rect;
    const moved = ui.pointerMoved();
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < this.rowLen(r); c++) {
        const [cx, cy, cw] = this.cellRect(r, c, x, y, cell);
        if (ui.hover(cx, cy, cw, cell)) {
          if (moved && (this.gx !== c || this.gy !== r)) {
            this.gx = c;
            this.gy = r;
            ui.sfx('ui_move', { volume: 0.3 });
          }
          if (inp.pointer.pressed) {
            this.gx = c;
            this.gy = r;
            this.gridAction();
          }
        }
      }
  }

  private cellRect(r: number, c: number, x: number, y: number, cell: number): [number, number, number] {
    if (r < GRID.length) return [x + 10 + c * (cell + 2), y + 44 + r * (cell + 2), cell];
    const w = 44;
    return [x + 10 + c * (w + 6), y + 44 + r * (cell + 2) + 4, w];
  }

  draw(ui: UI): void {
    const cell = 13;
    const w = 13 * (cell + 2) + 18;
    const h = 44 + (GRID.length + 1) * (cell + 2) + 14;
    const k = Math.min(1, this.openT / 0.12);
    const x = Math.round((ui.w - w) / 2), y = Math.round((ui.h - h) / 2 + (1 - k) * 8);
    this.rect = { x, y, cell };
    const accent = this.opts.accent ?? COLORS.accent;
    ui.rect(0, 0, ui.w, ui.h, '#05060b', 0.45 * k);
    ui.panel(x, y, w, h, { accent, alpha: 0.3 + 0.7 * k });
    ui.text(this.opts.prompt, x + w / 2, y + 7, { align: 'center', color: accent });
    // field
    const fx = x + 20, fw = w - 40;
    ui.rect(fx, y + 20, fw, 16, COLORS.ink);
    ui.frame(fx, y + 20, fw, 16, accent, 0.8);
    const tw = ui.measure(this.value);
    ui.text(this.value, x + w / 2 - tw / 2, y + 24, { markup: false });
    if (Math.floor(ui.t * 2.5) % 2 === 0) ui.rect(x + w / 2 + tw / 2 + 2, y + 23, 1, 10, accent);
    ui.text(`${this.value.length}/${this.max}`, fx + fw - 3, y + 26, { font: 'small', align: 'right', color: COLORS.muted });
    // grid
    for (let r = 0; r <= GRID.length; r++)
      for (let c = 0; c < this.rowLen(r); c++) {
        const [cx, cy, cw] = this.cellRect(r, c, x, y, cell);
        const sel = r === this.gy && c === this.gx;
        ui.rect(cx, cy, cw, cell, sel ? accent : '#1b2448', sel ? 0.9 : 0.7);
        const label = r < GRID.length ? GRID[r][c] : ACTIONS[c];
        ui.text(label, cx + cw / 2, cy + (r < GRID.length ? 3 : 4), { align: 'center', font: r < GRID.length ? 'body' : 'small', color: sel ? COLORS.ink : COLORS.text, markup: false });
      }
  }
}
