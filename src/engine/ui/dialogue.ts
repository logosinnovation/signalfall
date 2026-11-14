// Dialogue box: 48×48 portrait, name tag, typewriter with per-voice blips and {p} pauses, 3-line pages,
// ▼ advance indicator, choices (keyboard/gamepad/mouse), skip. Text speed comes from settings.

import type { PixelImage } from '../../contracts/art';
import type { VoiceId } from '../../contracts/audio';
import { TEXT_CPS } from '../core/settings';
import type { RichLayout } from './markup';
import { COLORS, type Modal, type UI } from './ui';

export interface ResolvedSpeaker {
  name: string;
  portrait: PixelImage | null;
  voice: VoiceId;
  pitch: number;
  color: string;
}

const LINES = 3;
const LH = 11;

type State = 'typing' | 'waiting' | 'choosing' | 'done';

export class Dialogue implements Modal {
  readonly id = 'dialogue';
  closed = true;
  blocking = true;
  state: State = 'done';
  speaker: ResolvedSpeaker | null = null;
  text = '';
  choices: string[] | null = null;
  choiceIndex = 0;
  /** Choice result (index) for the last show() with choices; -1 if cancelled. */
  result = 0;
  /** Increments on each show(); say() waits for its own token. */
  token = 0;
  private finishedToken = 0;
  private layoutL: RichLayout | null = null;
  private page = 0;
  private reveal = 0;
  private pauseT = 0;
  private blip = 0;
  private openT = 0;
  private cancelIndex: number | null = null;
  private box = { x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0, cw: 0 };
  private textW = 300;
  private pendingText: string | null = null;

  constructor(private ui: UI) {}

  /** Start a line (pushes the box if needed). Returns a token for isDone(). */
  show(speaker: ResolvedSpeaker | null, text: string, choices: string[] | null = null, cancelIndex: number | null = null): number {
    this.speaker = speaker;
    this.text = text;
    this.choices = choices && choices.length ? choices : null;
    this.choiceIndex = 0;
    this.cancelIndex = cancelIndex;
    this.result = 0;
    this.page = 0;
    this.pauseT = 0;
    this.blip = 0;
    this.layoutL = null;
    this.pendingText = text;
    this.state = 'typing';
    if (this.closed || !this.ui.modals.includes(this)) {
      this.closed = false;
      this.openT = 0;
      if (!this.ui.modals.includes(this)) this.ui.push(this);
    }
    this.token++;
    if (this.ui.host.fast()) {
      // tests: the page is fully visible immediately
      this.ensureLayout();
      this.reveal = this.pageRange()[1];
      this.pauseT = 0;
      this.afterPageRevealed();
    }
    return this.token;
  }

  /** Re-show the current text fully revealed with choices (choose() with no prompt). */
  showChoicesOnLast(choices: string[], cancelIndex: number | null = null): number {
    const t = this.show(this.speaker, this.text, choices, cancelIndex);
    this.ensureLayout();
    this.page = this.pageCount() - 1;
    this.reveal = this.layoutL!.glyphs.length;
    this.state = 'choosing';
    return t;
  }

  isDone(token: number): boolean {
    return this.finishedToken >= token;
  }

  get open(): boolean {
    return !this.closed && this.state !== 'done';
  }

  /** Visible text of the current page (debug hook). */
  get pageText(): string {
    this.ensureLayout();
    const l = this.layoutL!;
    return l.glyphs.filter((g) => g.line >= this.page * LINES && g.line < (this.page + 1) * LINES).map((g) => g.ch).join('');
  }

  options(): string[] | null {
    return this.state === 'choosing' ? this.choices : null;
  }

  private ensureLayout(): void {
    if (this.layoutL && this.pendingText === null) return;
    const ui = this.ui;
    const boxW = Math.min(ui.w - 16, 520);
    const hasP = !!this.speaker?.portrait;
    this.textW = boxW - 20 - (hasP ? 56 : 0);
    this.layoutL = ui.layout(this.text, 'body', this.textW);
    this.pendingText = null;
    if (this.reveal === 0 || this.state === 'typing') this.reveal = 0;
    this.pauseT = this.layoutL.leadPause;
  }

  private pageCount(): number {
    return Math.max(1, Math.ceil(this.layoutL!.lines / LINES));
  }

  /** Glyph index range of the current page. */
  private pageRange(): [number, number] {
    const g = this.layoutL!.glyphs;
    const a = g.findIndex((x) => x.line >= this.page * LINES);
    let b = g.findIndex((x) => x.line >= (this.page + 1) * LINES);
    if (b < 0) b = g.length;
    return [a < 0 ? g.length : a, b];
  }

  /** Finish typing the page, or go to the next page / choices / close. */
  advance(): void {
    if (this.state === 'done') return;
    this.ensureLayout();
    const [, end] = this.pageRange();
    if (this.state === 'typing') {
      this.reveal = end;
      this.pauseT = 0;
      this.afterPageRevealed();
      return;
    }
    if (this.state === 'waiting') {
      if (this.page < this.pageCount() - 1) {
        this.page++;
        this.reveal = this.pageRange()[0];
        this.state = 'typing';
        this.ui.sfx('ui_move', { volume: 0.35 });
        if (this.ui.host.fast()) {
          this.reveal = this.pageRange()[1];
          this.afterPageRevealed();
        }
      } else this.finish(0);
    }
  }

  /** Pick a choice (debug + input). */
  choose(i: number): boolean {
    if (this.state !== 'choosing' || !this.choices || i < 0 || i >= this.choices.length) return false;
    this.ui.sfx('ui_confirm');
    this.finish(i);
    return true;
  }

  private afterPageRevealed(): void {
    const last = this.page >= this.pageCount() - 1;
    this.state = last && this.choices ? 'choosing' : 'waiting';
  }

  private finish(result: number): void {
    this.result = result;
    this.state = 'done';
    this.finishedToken = this.token;
  }

  /** Close immediately and release any say()/choose() waiting on it (scene changes). */
  forceClose(): void {
    if (this.state !== 'done') this.finish(this.choices ? -1 : 0);
    this.closed = true;
  }

  /** Closed automatically one tick after finishing unless another line arrives. */
  expired(): boolean {
    return this.state === 'done';
  }

  update(dt: number, ui: UI): void {
    if (this.state === 'done') {
      this.closed = true;
      return;
    }
    this.openT += dt;
    this.ensureLayout();
    const inp = ui.input;
    const l = this.layoutL!;
    if (this.state === 'typing') {
      const fast = ui.host.fast();
      const cps = fast ? 1e9 : TEXT_CPS[ui.host.settings().textSpeed] * (inp.down('confirm') || inp.down('cancel') ? 3 : 1);
      const [, end] = this.pageRange();
      if (fast) {
        this.reveal = end;
        this.pauseT = 0;
      } else if (this.pauseT > 0) this.pauseT -= dt;
      else {
        const before = Math.floor(this.reveal);
        this.reveal = Math.min(end, this.reveal + cps * dt);
        const after = Math.floor(this.reveal);
        for (let i = before; i < after && i < l.glyphs.length; i++) {
          const g = l.glyphs[i];
          if (g.ch !== ' ' && this.blip++ % 2 === 0 && this.speaker) {
            try {
              ui.host.audio().voice(this.speaker.voice, this.speaker.pitch * (0.96 + ((i * 7919) % 9) / 100));
            } catch (e) {
              console.warn('[dialogue] voice failed', e);
            }
          }
          if (g.pause > 0) {
            this.reveal = i + 1;
            this.pauseT = g.pause;
            break;
          }
        }
      }
      if (this.reveal >= end) this.afterPageRevealed();
      else if (inp.pressed('confirm') || inp.pressed('cancel') || inp.pointer.pressed) {
        this.reveal = end;
        this.pauseT = 0;
        this.afterPageRevealed();
        return;
      }
      if (this.state === 'typing') return;
      return;
    }
    if (this.state === 'waiting') {
      if (inp.pressed('confirm') || inp.pressed('cancel') || inp.pointer.pressed) {
        ui.sfx('ui_move', { volume: 0.4 });
        this.advance();
      }
      return;
    }
    if (this.state === 'choosing' && this.choices) {
      const n = this.choices.length;
      if (inp.repeat('up')) {
        this.choiceIndex = (this.choiceIndex - 1 + n) % n;
        ui.sfx('ui_move', { volume: 0.5 });
      }
      if (inp.repeat('down')) {
        this.choiceIndex = (this.choiceIndex + 1) % n;
        ui.sfx('ui_move', { volume: 0.5 });
      }
      const b = this.box;
      const moved = ui.pointerMoved();
      for (let i = 0; i < n; i++) {
        if (ui.hover(b.cx, b.cy + 6 + i * 13, b.cw, 13)) {
          if (moved && i !== this.choiceIndex) {
            this.choiceIndex = i;
            ui.sfx('ui_move', { volume: 0.35 });
          }
          if (inp.pointer.pressed) {
            this.choose(i);
            return;
          }
        }
      }
      if (inp.pressed('confirm')) this.choose(this.choiceIndex);
      else if (inp.pressed('cancel') && this.cancelIndex !== null) {
        ui.sfx('ui_cancel');
        this.finish(this.cancelIndex);
      }
    }
  }

  draw(ui: UI): void {
    if (this.state === 'done') return;
    this.ensureLayout();
    const l = this.layoutL!;
    const k = Math.min(1, this.openT / 0.12);
    const ease = 1 - (1 - k) * (1 - k);
    const boxW = Math.min(ui.w - 16, 520);
    const boxH = LINES * LH + 20;
    const x = Math.round((ui.w - boxW) / 2);
    const y = Math.round(ui.h - boxH - 10 + (1 - ease) * 10);
    const sp = this.speaker;
    const accent = sp?.color ?? COLORS.accent;
    ui.panel(x, y, boxW, boxH, { alpha: 0.4 + 0.6 * ease, accent: COLORS.inner });
    let tx = x + 10;
    if (sp?.portrait) {
      const px = x + 8, py = y + Math.round((boxH - 52) / 2);
      ui.rect(px, py, 52, 52, COLORS.ink);
      ui.rect(px + 1, py + 1, 50, 50, '#1b2448');
      ui.image(sp.portrait, px + 2, py + 2, { alpha: ease });
      ui.frame(px, py, 52, 52, accent, 0.9);
      tx = x + 66;
    }
    if (sp?.name) {
      const nw = ui.measure(sp.name) + 14;
      const nx = sp.portrait ? x + 64 : x + 8;
      ui.panel(nx, y - 9, nw, 15, { accent, solid: true, alpha: ease });
      ui.text(sp.name, nx + 7, y - 5, { color: accent });
    }
    const [start] = this.pageRange();
    ui.drawLayout(l, tx, y + 10, { reveal: Math.floor(this.reveal), fromLine: this.page * LINES, toLine: (this.page + 1) * LINES, alpha: ease });
    void start;
    if (this.state === 'waiting') {
      const bob = Math.round(Math.sin(ui.t * 8) * 1.5);
      ui.text('▼', x + boxW - 14, y + boxH - 12 + bob, { color: accent });
    }
    if (this.state === 'choosing' && this.choices) {
      const cw = Math.max(...this.choices.map((c) => ui.measure(c))) + 30;
      const ch = this.choices.length * 13 + 10;
      const cx = x + boxW - cw - 4, cy = y - ch - 6;
      this.box = { x, y, w: boxW, h: boxH, cx, cy, cw };
      ui.panel(cx, cy, cw, ch, { accent });
      this.choices.forEach((c, i) => {
        const ry = cy + 6 + i * 13;
        const sel = i === this.choiceIndex;
        if (sel) {
          ui.rect(cx + 4, ry - 1, cw - 8, 12, accent, 0.18);
          ui.cursor(cx + 14, ry + 1, accent);
        }
        ui.text(c, cx + 17, ry + 1, { color: sel ? '#ffffff' : COLORS.text });
      });
    }
  }
}
