// Canvas2D pixel UI. The virtual canvas is always 360 px tall (pixel-perfect integer scale at 720/1080/1440p,
// nearest-neighbour otherwise). Width follows the aspect ratio (640 at 16:9), so lay out against ui.w / ui.h
// (anchor to edges or the center).
//
// Holds: drawing primitives (glass panels, text with markup, images, bars), a modal stack that consumes input
// top-down, and built-in HUD pieces (toasts, area banner, objective tracker, prompts, screen cover/flash).

import type { ArtLibrary, PixelImage } from '../../contracts/art';
import type { AudioAPI, SfxId } from '../../contracts/audio';
import type { Input } from '../core/input';
import { fxRandom } from '../core/rng';
import type { Settings } from '../core/settings';
import { getFonts, type BitmapFont, type FontName } from './font';
import { layoutRich, resolveColor, substitute, type RichLayout } from './markup';

export const UI_MIN_H = 360;

export const COLORS = {
  glass: 'rgba(11,14,31,0.88)',
  glassSolid: '#0b0e1f',
  edge: '#a9b4c9',
  edgeHi: '#d6dde9',
  inner: '#2fb7d6',
  text: '#f2f5fb',
  dim: '#a9b4c9',
  muted: '#7a849c',
  accent: '#6fe6ff',
  amber: '#ffb85c',
  red: '#ff5a5f',
  ink: '#141420',
  navy: '#1b2448',
};

export interface Modal {
  readonly id: string;
  /** Blocks input to everything below (default true). */
  blocking?: boolean;
  closed: boolean;
  update(dt: number, ui: UI): void;
  draw(ui: UI): void;
  /** Debug/test: pick option i. Returns true if handled. */
  choose?(i: number): boolean;
  /** Debug/test: advance (finish typewriter / next page). */
  advance?(): void;
  /** Options currently offered (for the debug hook). */
  options?(): string[] | null;
  /** Lets a modal that is no longer on top close itself (e.g. a finished dialogue under a menu). */
  expired?(): boolean;
  onClose?(): void;
}

export interface UIHost {
  input: Input;
  audio(): AudioAPI;
  art(): ArtLibrary;
  settings(): Readonly<Settings>;
  textVar(key: string): string | undefined;
  fast(): boolean;
  warnOnce(key: string, msg: string): void;
}

export interface TextOpts {
  font?: FontName;
  color?: string;
  align?: 'left' | 'center' | 'right';
  /** Drop shadow (true = ink color). */
  shadow?: boolean | string;
  /** Wrap width in px (0 = none). */
  maxWidth?: number;
  alpha?: number;
  /** Parse markup (default true). */
  markup?: boolean;
}

export type CoverKind = 'fade' | 'iris' | 'dissolve';

interface Toast {
  text: string;
  icon?: string;
  t: number;
  dur: number;
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export class UI {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  /** Virtual size. */
  w = 640;
  h = 360;
  /** Device pixels per virtual pixel (integer at 720/1080/1440p). */
  scale = 1;
  private dpr = 1;
  readonly fonts: Record<FontName, BitmapFont>;
  readonly modals: Modal[] = [];
  /** Seconds since start (animation clock; advances in update). */
  t = 0;
  hudVisible = true;
  objective: string | null = null;
  /** Objective sub-line (distance, counter). */
  objectiveDetail: string | null = null;
  cover: { kind: CoverKind; amount: number; color: string; cx: number; cy: number } | null = null;
  private flashC = '#ffffff';
  private flashT = 0;
  private flashDur = 0;
  private toasts: Toast[] = [];
  private bannerState: { title: string; sub: string; t: number; dur: number } | null = null;
  private layoutCache = new Map<string, RichLayout>();
  private imgCache = new WeakMap<PixelImage, HTMLCanvasElement>();
  private prevPointer = { x: -1, y: -1 };
  /** UI rectangles (x, y, w, h quads) drawn this frame / the last complete frame (pointer-over-UI tests). */
  private hotNow: number[] = [];
  private hot: number[] = [];

  constructor(readonly root: HTMLElement, readonly host: UIHost) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'ui';
    // inline styles override index.html's 100% stretch so the integer scale stays crisp
    Object.assign(this.canvas.style, { position: 'absolute', left: '0px', top: '0px', imageRendering: 'pixelated', pointerEvents: 'none' });
    root.appendChild(this.canvas);
    const ctx = this.canvas.getContext('2d', { alpha: true });
    if (!ctx) throw new Error('2D canvas unavailable');
    this.ctx = ctx;
    this.fonts = getFonts();
    host.input.pointerMap = (cx, cy) => [(cx * this.dpr) / this.scale, (cy * this.dpr) / this.scale];
    host.input.overUI = (x, y) => this.overUI(x, y);
  }

  /** Declare a clickable/opaque UI area for this frame (panels do this automatically). Left clicks inside it never
   *  count as 'fire' (Input.pointerFire). */
  markHot(x: number, y: number, w: number, h: number): void {
    if (this.hotNow.length < 1024) this.hotNow.push(x, y, w, h);
  }

  /** Is this virtual point over UI: an open blocking modal, or a panel / markHot area of the last frame? */
  overUI(x: number, y: number): boolean {
    if (this.blocking) return true;
    const h = this.hot;
    for (let i = 0; i < h.length; i += 4) if (x >= h[i] && y >= h[i + 1] && x < h[i] + h[i + 2] && y < h[i + 1] + h[i + 3]) return true;
    return false;
  }

  get input(): Input {
    return this.host.input;
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    this.dpr = dpr;
    const devW = Math.max(1, Math.round(cssW * dpr));
    const devH = Math.max(1, Math.round(cssH * dpr));
    // Always exactly 360 virtual px tall; width follows the aspect ratio. Pixel-perfect at exact multiples
    // (720/1080/1440 device px); nearest-neighbour scaling otherwise.
    const s = devH / UI_MIN_H;
    const vh = UI_MIN_H;
    const vw = Math.max(1, Math.round(devW / s));
    this.scale = s;
    this.w = vw;
    this.h = vh;
    this.canvas.width = vw;
    this.canvas.height = vh;
    this.canvas.style.width = `${(vw * s) / dpr}px`;
    this.canvas.style.height = `${cssH}px`;
    this.ctx.imageSmoothingEnabled = false;
  }

  /** CSS px -> virtual px. */
  fromCss(x: number, y: number): { x: number; y: number } {
    return { x: (x * this.dpr) / this.scale, y: (y * this.dpr) / this.scale };
  }

  sfx(id: SfxId, opts?: { volume?: number; pitch?: number }): void {
    try {
      this.host.audio().sfx(id, opts);
    } catch (e) {
      console.warn('[ui] sfx failed', e);
    }
  }

  // ---------------- modal stack ----------------
  push<M extends Modal>(m: M): M {
    this.modals.push(m);
    return m;
  }
  /** Close the top modal, or the one with this id. */
  pop(id?: string): void {
    const i = id ? this.modals.findIndex((m) => m.id === id) : this.modals.length - 1;
    if (i < 0) return;
    const [m] = this.modals.splice(i, 1);
    m.closed = true;
    m.onClose?.();
  }
  top(): Modal | null {
    for (let i = this.modals.length - 1; i >= 0; i--) if (!this.modals[i].closed) return this.modals[i];
    return null;
  }
  has(id: string): boolean {
    return this.modals.some((m) => m.id === id && !m.closed);
  }
  get blocking(): boolean {
    return this.modals.some((m) => !m.closed && m.blocking !== false);
  }

  /** One fixed tick: the top modal gets input; a blocking top hides input from the world. */
  update(dt: number): void {
    this.t += dt;
    const top0 = this.top();
    for (const m of this.modals) if (!m.closed && m !== top0 && m.expired?.()) m.closed = true;
    for (let i = this.modals.length - 1; i >= 0; i--) {
      if (this.modals[i].closed) {
        const [m] = this.modals.splice(i, 1);
        m.onClose?.();
      }
    }
    const top = this.top();
    if (top) {
      try {
        top.update(dt, this);
      } catch (e) {
        console.error(`[ui] modal "${top.id}" update threw`, e);
        top.closed = true;
      }
      if (top.blocking !== false || this.modals.some((m) => !m.closed && m.blocking !== false)) this.input.consumeAll();
    }
    for (const t of this.toasts) t.t += dt;
    this.toasts = this.toasts.filter((t) => t.t < t.dur);
    if (this.bannerState) {
      this.bannerState.t += dt;
      if (this.bannerState.t >= this.bannerState.dur) this.bannerState = null;
    }
    if (this.flashT > 0) this.flashT = Math.max(0, this.flashT - dt);
  }

  /** Draw the whole UI frame. sceneDraw draws the scene's HUD layer first. */
  draw(sceneDraw: ((ui: UI) => void) | null): void {
    const ctx = this.ctx;
    this.hotNow = [];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.imageSmoothingEnabled = false;
    if (sceneDraw) {
      try {
        sceneDraw(this);
      } catch (e) {
        console.error('[ui] scene drawUI threw', e);
      }
    }
    ctx.globalAlpha = 1;
    if (this.hudVisible) {
      this.drawObjective();
      this.drawBanner();
    }
    this.drawToasts();
    for (const m of this.modals) {
      if (m.closed) continue;
      try {
        m.draw(this);
      } catch (e) {
        console.error(`[ui] modal "${m.id}" draw threw`, e);
        m.closed = true;
      }
      ctx.globalAlpha = 1;
    }
    if (this.flashT > 0) {
      ctx.globalAlpha = Math.min(1, this.flashT / this.flashDur);
      ctx.fillStyle = this.flashC;
      ctx.fillRect(0, 0, this.w, this.h);
      ctx.globalAlpha = 1;
    }
    this.drawCover();
    this.hot = this.hotNow;
  }

  // ---------------- primitives ----------------
  rect(x: number, y: number, w: number, h: number, color: string, alpha = 1): void {
    const ctx = this.ctx;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    ctx.globalAlpha = 1;
  }

  /** 1-px outline. */
  frame(x: number, y: number, w: number, h: number, color: string, alpha = 1): void {
    x = Math.round(x);
    y = Math.round(y);
    w = Math.round(w);
    h = Math.round(h);
    this.rect(x, y, w, 1, color, alpha);
    this.rect(x, y + h - 1, w, 1, color, alpha);
    this.rect(x, y + 1, 1, h - 2, color, alpha);
    this.rect(x + w - 1, y + 1, 1, h - 2, color, alpha);
  }

  /**
   * Glass panel: deep-navy glass, 1-px light edge, 1-px cyan inner line, notched corners.
   * accent recolors the inner line (role colors, selection).
   */
  panel(x: number, y: number, w: number, h: number, opts: { accent?: string; alpha?: number; title?: string; solid?: boolean } = {}): void {
    const ctx = this.ctx;
    this.markHot(x, y, w, h);
    x = Math.round(x);
    y = Math.round(y);
    w = Math.round(w);
    h = Math.round(h);
    const a = opts.alpha ?? 1;
    ctx.globalAlpha = a;
    ctx.fillStyle = opts.solid ? COLORS.glassSolid : COLORS.glass;
    ctx.fillRect(x + 2, y, w - 4, 1);
    ctx.fillRect(x + 1, y + 1, w - 2, 1);
    ctx.fillRect(x, y + 2, w, h - 4);
    ctx.fillRect(x + 1, y + h - 2, w - 2, 1);
    ctx.fillRect(x + 2, y + h - 1, w - 4, 1);
    // edge
    ctx.fillStyle = COLORS.edgeHi;
    ctx.fillRect(x + 2, y, w - 4, 1);
    ctx.fillRect(x, y + 2, 1, h - 4);
    ctx.fillRect(x + 1, y + 1, 1, 1);
    ctx.fillStyle = COLORS.edge;
    ctx.fillRect(x + 2, y + h - 1, w - 4, 1);
    ctx.fillRect(x + w - 1, y + 2, 1, h - 4);
    ctx.fillRect(x + w - 2, y + 1, 1, 1);
    ctx.fillRect(x + 1, y + h - 2, 1, 1);
    ctx.fillRect(x + w - 2, y + h - 2, 1, 1);
    // inner line
    ctx.globalAlpha = a * 0.75;
    ctx.fillStyle = opts.accent ?? COLORS.inner;
    ctx.fillRect(x + 3, y + 2, w - 6, 1);
    ctx.fillRect(x + 3, y + h - 3, w - 6, 1);
    ctx.fillRect(x + 2, y + 3, 1, h - 6);
    ctx.fillRect(x + w - 3, y + 3, 1, h - 6);
    // sheen
    ctx.globalAlpha = a * 0.06;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + 3, y + 3, w - 6, Math.min(6, h - 6));
    ctx.globalAlpha = 1;
    if (opts.title) {
      const f = this.fonts.small;
      const tw = f.measure(opts.title.toUpperCase());
      this.rect(x + 8, y - 3, tw + 8, 7, COLORS.glassSolid, a);
      this.rect(x + 8, y - 3, 1, 7, opts.accent ?? COLORS.inner, a);
      this.rect(x + 8 + tw + 7, y - 3, 1, 7, opts.accent ?? COLORS.inner, a);
      ctx.globalAlpha = a;
      f.draw(ctx, opts.title.toUpperCase(), x + 12, y - 2, opts.accent ?? COLORS.accent);
      ctx.globalAlpha = 1;
    }
  }

  // ---------------- text ----------------
  font(name: FontName = 'body'): BitmapFont {
    return this.fonts[name];
  }

  /** Lay out (cached) text with markup + {player}/{robot}/{partner} substitution. */
  layout(text: string, font: FontName = 'body', maxWidth = 0, color: string = COLORS.text, markup = true): RichLayout {
    const sub = substitute(text, (k) => this.host.textVar(k));
    const key = `${font}|${maxWidth}|${color}|${markup ? 1 : 0}|${sub}`;
    let l = this.layoutCache.get(key);
    if (!l) {
      l = layoutRich(sub, this.fonts[font], maxWidth, color, !markup);
      if (this.layoutCache.size > 400) this.layoutCache.clear();
      this.layoutCache.set(key, l);
    }
    return l;
  }

  /** Width of text in px (markup-aware). */
  measure(text: string, font: FontName = 'body'): number {
    return this.layout(text, font).width;
  }

  /** Draw text; returns its size. y is the top of the first line. */
  text(text: string, x: number, y: number, opts: TextOpts = {}): { w: number; h: number } {
    const fontName = opts.font ?? 'body';
    const font = this.fonts[fontName];
    const color = opts.color ? resolveColor(opts.color) : COLORS.text;
    const l = this.layout(text, fontName, opts.maxWidth ?? 0, color, opts.markup ?? true);
    this.drawLayout(l, x, y, { font: fontName, align: opts.align, shadow: opts.shadow, alpha: opts.alpha });
    return { w: l.width, h: l.lines * font.lineHeight };
  }

  /** Draw a laid-out text block. reveal = number of glyphs visible; lines [from, to) for paging. */
  drawLayout(l: RichLayout, x: number, y: number, o: { font?: FontName; align?: 'left' | 'center' | 'right'; shadow?: boolean | string; alpha?: number; reveal?: number; fromLine?: number; toLine?: number } = {}): void {
    const font = this.fonts[o.font ?? 'body'];
    const ctx = this.ctx;
    const from = o.fromLine ?? 0, to = o.toLine ?? l.lines;
    const reveal = o.reveal ?? Infinity;
    const shadow = o.shadow ? (typeof o.shadow === 'string' ? o.shadow : COLORS.ink) : null;
    ctx.globalAlpha = o.alpha ?? 1;
    const t = this.t;
    for (const g of l.glyphs) {
      if (g.i >= reveal) break;
      if (g.line < from || g.line >= to || g.ch === ' ') continue;
      let gx = x + g.x;
      if (o.align === 'center') gx -= Math.floor(l.lineWidths[g.line] / 2);
      else if (o.align === 'right') gx -= l.lineWidths[g.line];
      let gy = y + (g.line - from) * font.lineHeight;
      if (g.wave) gy += Math.round(Math.sin(t * 7 + g.i * 0.55) * 1.5 * font.scale);
      if (g.shake) {
        gx += Math.round((fxRandom() - 0.5) * 2) * font.scale;
        gy += Math.round((fxRandom() - 0.5) * 2) * font.scale;
      }
      if (shadow) font.drawChar(ctx, g.ch, gx + font.scale, gy + font.scale, shadow);
      font.drawChar(ctx, g.ch, gx, gy, g.color);
    }
    ctx.globalAlpha = 1;
  }

  // ---------------- images ----------------
  private canvasOf(img: PixelImage): HTMLCanvasElement {
    let c = this.imgCache.get(img);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = img.w;
    c.height = img.h;
    const ctx = c.getContext('2d')!;
    const id = ctx.createImageData(img.w, img.h);
    id.data.set(img.data);
    ctx.putImageData(id, 0, 0);
    this.imgCache.set(img, c);
    return c;
  }

  /** Draw a PixelImage at integer scale. Optional source rect (sx, sy, sw, sh) for sheets. */
  image(img: PixelImage, x: number, y: number, o: { scale?: number; flipX?: boolean; alpha?: number; sx?: number; sy?: number; sw?: number; sh?: number } = {}): void {
    const c = this.canvasOf(img);
    const s = o.scale ?? 1;
    const sx = o.sx ?? 0, sy = o.sy ?? 0, sw = o.sw ?? img.w, sh = o.sh ?? img.h;
    const ctx = this.ctx;
    ctx.globalAlpha = o.alpha ?? 1;
    if (o.flipX) {
      ctx.save();
      ctx.translate(Math.round(x) + sw * s, Math.round(y));
      ctx.scale(-1, 1);
      ctx.drawImage(c, sx, sy, sw, sh, 0, 0, sw * s, sh * s);
      ctx.restore();
    } else ctx.drawImage(c, sx, sy, sw, sh, Math.round(x), Math.round(y), sw * s, sh * s);
    ctx.globalAlpha = 1;
  }

  /** Draw an art icon by id (magenta square + one warning if missing). */
  icon(id: string, x: number, y: number, scale = 1, alpha = 1): void {
    let img: PixelImage | undefined;
    try {
      img = this.host.art().icon(id)?.image;
    } catch {
      img = undefined;
    }
    if (!img) {
      this.host.warnOnce(`icon:${id}`, `[ui] missing icon "${id}"`);
      this.rect(x, y, 12 * scale, 12 * scale, '#ff00dc', alpha);
      return;
    }
    this.image(img, x, y, { scale, alpha });
  }

  /** Horizontal bar (health, energy, progress). */
  bar(x: number, y: number, w: number, h: number, value: number, max: number, color: string, o: { back?: string; ghost?: number; segments?: number } = {}): void {
    const k = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
    this.rect(x, y, w, h, COLORS.ink);
    this.rect(x + 1, y + 1, w - 2, h - 2, o.back ?? '#262b40');
    if (o.ghost !== undefined) {
      const g = Math.max(0, Math.min(1, o.ghost / max));
      this.rect(x + 1, y + 1, Math.round((w - 2) * g), h - 2, '#ffffff', 0.35);
    }
    const fw = Math.round((w - 2) * k);
    this.rect(x + 1, y + 1, fw, h - 2, color);
    if (h > 3) this.rect(x + 1, y + 1, fw, 1, '#ffffff', 0.3);
    if (o.segments && o.segments > 1)
      for (let i = 1; i < o.segments; i++) this.rect(x + 1 + Math.round(((w - 2) * i) / o.segments), y + 1, 1, h - 2, COLORS.ink, 0.6);
  }

  /** Bouncing selection cursor (▶) whose tip ends at x. */
  cursor(x: number, y: number, color: string = COLORS.accent): void {
    const bounce = Math.round(Math.sin(this.t * 9) * 1.5 + 1.5);
    this.fonts.body.drawChar(this.ctx, '▶', x - 5 - bounce, y, color);
  }

  /** Interaction prompt: [key] label, centered on x with its bottom at y. */
  prompt(x: number, y: number, key: string, label: string, alpha = 1): void {
    const f = this.fonts.body;
    const kf = this.fonts.small;
    const kw = kf.measure(key) + 6;
    const lw = this.measure(label);
    const w = kw + lw + 12;
    const h = 15;
    const bob = Math.round(Math.sin(this.t * 4) * 1);
    const px = Math.round(x - w / 2), py = Math.round(y - h + bob);
    this.panel(px, py, w, h, { alpha });
    this.rect(px + 4, py + 3, kw, 9, COLORS.edgeHi, alpha);
    this.rect(px + 4, py + 11, kw, 1, COLORS.muted, alpha);
    this.ctx.globalAlpha = alpha;
    kf.draw(this.ctx, key, px + 7, py + 5, COLORS.ink);
    this.ctx.globalAlpha = 1;
    this.text(label, px + kw + 8, py + 3, { alpha, color: COLORS.text });
    void f;
  }

  /** Small tooltip panel near (x, y), kept on screen. */
  tooltip(text: string, x: number, y: number, maxWidth = 180): void {
    const l = this.layout(text, 'body', maxWidth);
    const w = l.width + 12, h = l.lines * 11 + 9;
    const px = Math.max(2, Math.min(this.w - w - 2, Math.round(x)));
    const py = Math.max(2, Math.min(this.h - h - 2, Math.round(y)));
    this.panel(px, py, w, h, { solid: true });
    this.drawLayout(l, px + 6, py + 5);
  }

  // ---------------- HUD pieces ----------------
  toast(text: string, icon?: string, dur = 2.8): void {
    this.toasts.push({ text, icon, t: 0, dur });
    if (this.toasts.length > 5) this.toasts.shift();
  }

  /** Big centered area title. */
  banner(title: string, subtitle = '', dur = 3): void {
    this.bannerState = { title, sub: subtitle, t: 0, dur: this.host.fast() ? Math.min(dur, 0.5) : dur };
  }
  get bannerShowing(): { title: string; subtitle: string } | null {
    return this.bannerState ? { title: this.bannerState.title, subtitle: this.bannerState.sub } : null;
  }

  flash(color = '#ffffff', sec = 0.25): void {
    this.flashC = color;
    this.flashT = this.flashDur = Math.max(0.01, sec);
  }

  private drawToasts(): void {
    let y = 8;
    for (const t of this.toasts) {
      const l = this.layout(t.text, 'body', 200);
      const w = l.width + (t.icon ? 28 : 14), h = Math.max(19, l.lines * 11 + 8);
      const inK = Math.min(1, t.t / 0.18), outK = Math.min(1, (t.dur - t.t) / 0.3);
      const k = Math.min(inK, outK);
      const ease = 1 - (1 - k) * (1 - k);
      const x = this.w - 8 - w + Math.round((1 - ease) * (w + 12));
      this.panel(x, y, w, h, { alpha: Math.max(0.2, k) });
      let tx = x + 7;
      if (t.icon) {
        this.icon(t.icon, x + 5, y + Math.floor((h - 12) / 2), 1, k);
        tx += 14;
      }
      this.drawLayout(l, tx, y + 5, { alpha: k });
      y += h + 3;
    }
  }

  private drawBanner(): void {
    const b = this.bannerState;
    if (!b) return;
    const inK = Math.min(1, b.t / 0.4), outK = Math.min(1, (b.dur - b.t) / 0.6);
    const k = Math.max(0, Math.min(inK, outK));
    const cy = Math.round(this.h * 0.2);
    const tl = this.layout(b.title, 'big');
    const lineW = Math.round((tl.width + 60) * (0.4 + 0.6 * inK));
    const cx = Math.round(this.w / 2);
    this.rect(cx - lineW / 2, cy - 6, lineW, 1, COLORS.accent, k * 0.9);
    this.rect(cx - lineW / 2 + 10, cy - 4, lineW - 20, 1, COLORS.accent, k * 0.35);
    this.drawLayout(tl, cx, cy, { font: 'big', align: 'center', shadow: true, alpha: k });
    if (b.sub) {
      const sl = this.layout(b.sub.toUpperCase(), 'small');
      this.drawLayout(sl, cx, cy + 26, { font: 'small', align: 'center', alpha: k, shadow: true });
    }
    this.rect(cx - lineW / 2, cy + (b.sub ? 37 : 26), lineW, 1, COLORS.accent, k * 0.9);
  }

  private drawObjective(): void {
    if (!this.objective) return;
    const l = this.layout(this.objective, 'body', 190);
    const w = Math.max(l.width, 70) + 16;
    const h = l.lines * 11 + 18 + (this.objectiveDetail ? 9 : 0);
    const x = 8, y = 8;
    this.panel(x, y, w, h, { accent: COLORS.amber });
    this.fonts.small.draw(this.ctx, 'OBJECTIVE', x + 8, y + 5, COLORS.amber);
    this.rect(x + 8 + this.fonts.small.measure('OBJECTIVE') + 4, y + 7, 3, 1, COLORS.amber);
    this.drawLayout(l, x + 8, y + 13);
    if (this.objectiveDetail) this.text(this.objectiveDetail, x + 8, y + 14 + l.lines * 11, { font: 'small', color: COLORS.dim });
  }

  private drawCover(): void {
    const c = this.cover;
    if (!c || c.amount <= 0) return;
    const ctx = this.ctx;
    const a = Math.min(1, c.amount);
    ctx.fillStyle = c.color;
    if (c.kind === 'fade' || a >= 1) {
      ctx.globalAlpha = c.kind === 'fade' ? a : 1;
      ctx.fillRect(0, 0, this.w, this.h);
      ctx.globalAlpha = 1;
      return;
    }
    if (c.kind === 'iris') {
      // stepped circle, scanline spans: pixel-crisp
      const maxR = Math.hypot(Math.max(c.cx, this.w - c.cx), Math.max(c.cy, this.h - c.cy)) + 2;
      const r = maxR * (1 - a);
      const r2 = r * r;
      ctx.beginPath();
      for (let y = 0; y < this.h; y += 2) {
        const dy = y + 1 - c.cy;
        if (dy * dy >= r2) {
          ctx.rect(0, y, this.w, 2);
          continue;
        }
        const dx = Math.floor(Math.sqrt(r2 - dy * dy) / 2) * 2;
        const l = Math.round(c.cx - dx), rr = Math.round(c.cx + dx);
        if (l > 0) ctx.rect(0, y, l, 2);
        if (rr < this.w) ctx.rect(rr, y, this.w - rr, 2);
      }
      ctx.fill();
      return;
    }
    // dissolve: ordered-dither cells
    const cell = 6;
    ctx.beginPath();
    for (let y = 0, j = 0; y < this.h; y += cell, j++)
      for (let x = 0, i = 0; x < this.w; x += cell, i++) {
        const th = (BAYER4[(j & 3) * 4 + (i & 3)] + 0.5) / 16;
        if (th < a) ctx.rect(x, y, cell, cell);
      }
    ctx.fill();
  }

  /** True if the pointer moved this tick (menus switch to pointer hover). */
  pointerMoved(): boolean {
    const p = this.input.pointer;
    const moved = p.x !== this.prevPointer.x || p.y !== this.prevPointer.y;
    this.prevPointer = { x: p.x, y: p.y };
    return moved && p.moved;
  }

  /** Hit test against the pointer in virtual coordinates. */
  hover(x: number, y: number, w: number, h: number): boolean {
    const p = this.input.pointer;
    return p.x >= x && p.y >= y && p.x < x + w && p.y < y + h;
  }
}
