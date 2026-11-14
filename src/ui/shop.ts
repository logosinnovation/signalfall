// openShop: the shared shop UI used by the Nova hub (Okafor), restored colonies (planet) and merchant events (travel).
// Premium buy/sell panel: item icons and descriptions, quantity stepper, animated scrap counter, can't-afford
// feedback (row shake, red price, error sound, keeper line). Mouse, keyboard and gamepad.
// Contract kept from the stub: purchases mutate the live GameState, st.qty is decremented in place, sellRate defaults
// to 0.5 (0 = no selling), and the modal answers the debug hook: options() = stock rows then 'Leave'; choose(i).

import { COLORS, type Co, type Engine, type Modal, type UI } from '../engine';
import { ITEMS, type ItemDef } from '../contracts/gameplay';
import { ROLE_COLOR } from '../contracts/state';
import { addItem, addScrap, count, gs, removeItem, sfxSafe, spendScrap } from '../game';
import { BAD, Floaters, GOLD, GOOD, clip, drawPortrait, fit, keyHint, para, safeIcon, unclip, type Rect } from './kit';

export interface ShopStock {
  /** Item id from ITEMS, or 'fuel' / 'hull' (one jump of fuel / one hull point). */
  id: string;
  /** Price in scrap per unit. */
  price: number;
  /** Units available (default unlimited). */
  qty?: number;
}

export interface ShopOpts {
  title: string;
  stock: ShopStock[];
  /** Fraction of ItemDef.value paid when the player sells (0 = no selling). Default 0.5. */
  sellRate?: number;
  /** Optional speaker id for greeting lines. */
  keeper?: string;
}

interface Line {
  id: string;
  name: string;
  icon: string;
  desc: string;
  price: number;
  /** Units the shop still has (buy) or the player holds (sell). */
  avail: number;
  owned: string;
  kindTag: string;
  disabled?: boolean;
  st?: ShopStock;
  def?: ItemDef;
}

const GREET = ['Take a look. Fair prices, fair trades.', 'Come in. Mind the crates.', 'Scrap talks here.'];
const BOUGHT = ['Pleasure doing business.', 'Good choice.', 'That will serve you well.'];
const SOLD = ['Good stock. Thanks.', 'I can move that.', 'Fair deal.'];
const BROKE = ['Not enough scrap for that.', 'A little short. Come back with more.'];
const GONE = ['That is all gone, sorry.'];
const FULL = ['The hull is already sound.'];

function itemLine(id: string): { name: string; icon: string; desc: string; def?: ItemDef } {
  if (id === 'fuel') return { name: 'Fuel', icon: 'i_fuel', desc: 'One jump of fuel for the ship. Added to the tank right away.' };
  if (id === 'hull') return { name: 'Hull repair', icon: 'i_hull', desc: 'Patches one point of hull damage.' };
  const def = ITEMS.find((i) => i.id === id);
  return { name: def?.name ?? id, icon: def?.icon ?? 'i_sample', desc: def?.desc ?? 'Unknown goods.', def };
}

class ShopModal implements Modal {
  readonly id = 'shop';
  blocking = true;
  closed = false;
  private col: 'buy' | 'sell' = 'buy';
  private idx = { buy: 0, sell: 0 };
  private scroll = { buy: 0, sell: 0 };
  private qty = 1;
  private openT = 0;
  private closeT = -1;
  private shown: number;
  private pop = 0;
  private popColor: string = GOLD;
  private shakeId = '';
  private shakeT = 0;
  private said = '';
  private saidAt = 0;
  private t = 0;
  private floaters = new Floaters();
  private rects: { buy: { r: Rect; i: number }[]; sell: { r: Rect; i: number }[]; tabs: Rect[]; minus: Rect; plus: Rect; max: Rect; act: Rect; leave: Rect; scrap: Rect } = {
    buy: [], sell: [], tabs: [{ x: 0, y: 0, w: 0, h: 0 }, { x: 0, y: 0, w: 0, h: 0 }],
    minus: { x: 0, y: 0, w: 0, h: 0 }, plus: { x: 0, y: 0, w: 0, h: 0 }, max: { x: 0, y: 0, w: 0, h: 0 },
    act: { x: 0, y: 0, w: 0, h: 0 }, leave: { x: 0, y: 0, w: 0, h: 0 }, scrap: { x: 0, y: 0, w: 0, h: 0 },
  };
  private listRects: Record<'buy' | 'sell', Rect> = { buy: { x: 0, y: 0, w: 0, h: 0 }, sell: { x: 0, y: 0, w: 0, h: 0 } };
  private lastUI: UI;
  private seq = 0;

  constructor(private engine: Engine, private opts: ShopOpts) {
    this.shown = gs().ship.scrap;
    this.lastUI = engine.ui;
    this.say(GREET, 0);
  }

  private get sellRate(): number {
    return this.opts.sellRate ?? 0.5;
  }
  private get canSell(): boolean {
    return this.sellRate > 0;
  }

  private say(list: string[], bias = 0): void {
    this.said = list[(this.seq++ + bias + gs().stats.relaysRestored) % list.length] ?? '';
    this.saidAt = this.t;
  }

  buyLines(): Line[] {
    const s = gs();
    return this.opts.stock.map((st) => {
      const l = itemLine(st.id);
      const owned = st.id === 'fuel' ? `${s.ship.fuel}` : st.id === 'hull' ? `${s.ship.hull}/${s.ship.hullMax}` : `${count(st.id)}`;
      const avail = st.qty ?? 99;
      return {
        id: st.id, name: l.name, icon: l.icon, desc: l.desc, price: st.price, avail, owned, def: l.def, st,
        kindTag: st.id === 'fuel' || st.id === 'hull' ? 'SHIP' : (l.def?.kind ?? 'good').toUpperCase(),
        disabled: avail <= 0 || (st.id === 'hull' && s.ship.hull >= s.ship.hullMax),
      };
    });
  }

  sellLines(): Line[] {
    if (!this.canSell) return [];
    const out: Line[] = [];
    for (const def of ITEMS) {
      if (def.kind === 'key' || def.value <= 0) continue;
      const n = count(def.id);
      if (n <= 0) continue;
      out.push({ id: def.id, name: def.name, icon: def.icon, desc: def.desc, price: Math.max(1, Math.floor(def.value * this.sellRate)), avail: n, owned: String(n), kindTag: def.kind.toUpperCase(), def });
    }
    return out;
  }

  private lines(col = this.col): Line[] {
    return col === 'buy' ? this.buyLines() : this.sellLines();
  }

  private cur(): Line | null {
    const l = this.lines();
    return l[Math.max(0, Math.min(l.length - 1, this.idx[this.col]))] ?? null;
  }

  /** Debug / test hook. */
  options(): string[] {
    return [...this.opts.stock.map((st) => `${itemLine(st.id).name} - ${st.price} scrap`), 'Leave'];
  }
  choose(i: number): boolean {
    if (i < 0 || i > this.opts.stock.length) return false;
    if (i === this.opts.stock.length) {
      this.leave();
      return true;
    }
    this.col = 'buy';
    this.idx.buy = i;
    this.qty = 1;
    this.transact();
    return true;
  }

  private leave(): void {
    if (this.closeT >= 0) return;
    this.closeT = 0;
    this.engine.ui.sfx('ui_close');
  }

  private fail(l: Line, why: string[]): void {
    this.shakeId = l.id + this.col;
    this.shakeT = 0.3;
    this.pop = 0.5;
    this.popColor = BAD;
    this.engine.ui.sfx('ui_error');
    this.say(why);
  }

  private transact(): void {
    const l = this.cur();
    if (!l) return;
    const s = gs();
    const n = Math.max(1, Math.min(this.qty, l.avail));
    const total = l.price * n;
    if (this.col === 'buy') {
      const st = l.st!;
      if ((st.qty ?? 1) <= 0) return this.fail(l, GONE);
      if (st.id === 'hull' && s.ship.hull >= s.ship.hullMax) return this.fail(l, FULL);
      let units = n;
      if (st.id === 'hull') units = Math.min(units, s.ship.hullMax - s.ship.hull);
      if (st.qty !== undefined) units = Math.min(units, st.qty);
      const cost = l.price * units;
      if (!spendScrap(cost)) return this.fail(l, BROKE);
      if (st.qty !== undefined) st.qty -= units;
      if (st.id === 'fuel') s.ship.fuel += units;
      else if (st.id === 'hull') s.ship.hull = Math.min(s.ship.hullMax, s.ship.hull + units);
      else addItem(st.id, units, { silent: true });
      this.engine.ui.sfx('ui_confirm');
      sfxSafe('pickup');
      this.pop = 0.5;
      this.popColor = BAD;
      const r = this.rects.scrap;
      this.floaters.add(`-${cost}`, r.x + r.w / 2, r.y + 2, BAD);
      this.say(BOUGHT);
      this.qty = 1;
    } else {
      if (removeItem(l.id, n) < 1) return;
      addScrap(total);
      this.engine.ui.sfx('ui_confirm');
      sfxSafe('pickup');
      this.pop = 0.5;
      this.popColor = GOOD;
      const r = this.rects.scrap;
      this.floaters.add(`+${total}`, r.x + r.w / 2, r.y + 2, GOOD);
      this.say(SOLD);
      this.qty = 1;
    }
  }

  private clampQty(): void {
    const l = this.cur();
    const max = l ? (this.col === 'buy' ? Math.max(1, l.avail) : l.avail) : 1;
    this.qty = Math.max(1, Math.min(max, this.qty));
  }

  private maxQty(): number {
    const l = this.cur();
    if (!l) return 1;
    if (this.col === 'sell') return Math.max(1, l.avail);
    const afford = Math.floor(gs().ship.scrap / Math.max(1, l.price));
    let cap = Math.min(l.avail, Math.max(1, afford));
    if (l.id === 'hull') cap = Math.min(cap, Math.max(1, gs().ship.hullMax - gs().ship.hull));
    return Math.max(1, cap);
  }

  private setCol(c: 'buy' | 'sell'): void {
    if (c === this.col || (c === 'sell' && !this.canSell)) return;
    this.col = c;
    this.qty = 1;
    this.engine.ui.sfx('ui_tab');
  }

  private select(col: 'buy' | 'sell', i: number, ui: UI, quiet = false): void {
    if (this.idx[col] === i && this.col === col) return;
    this.idx[col] = i;
    this.col = col;
    this.qty = 1;
    if (!quiet) ui.sfx('ui_move', { volume: 0.4 });
  }

  update(dt: number, ui: UI): void {
    this.lastUI = ui;
    this.t += dt;
    this.openT += dt;
    this.pop = Math.max(0, this.pop - dt);
    this.shakeT = Math.max(0, this.shakeT - dt);
    this.floaters.update(dt);
    // animated counter
    const target = gs().ship.scrap;
    if (this.shown !== target) {
      const d = target - this.shown;
      const step = Math.sign(d) * Math.max(1, Math.abs(d) * Math.min(1, dt * 9));
      this.shown = Math.abs(d) <= Math.abs(step) || this.engine.fast ? target : this.shown + step;
    }
    if (this.closeT >= 0) {
      this.closeT += dt;
      if (this.closeT >= 0.12 || this.engine.fast) this.closed = true;
      return;
    }
    const inp = ui.input;
    const moved = ui.pointerMoved();
    const lines = this.lines();
    const n = lines.length;
    this.idx.buy = Math.max(0, Math.min(Math.max(0, this.buyLines().length - 1), this.idx.buy));
    this.idx.sell = Math.max(0, Math.min(Math.max(0, this.sellLines().length - 1), this.idx.sell));
    const i = this.idx[this.col];
    if (inp.repeat('up') && n) {
      this.idx[this.col] = (i + n - 1) % n;
      this.qty = 1;
      ui.sfx('ui_move', { volume: 0.5 });
    }
    if (inp.repeat('down') && n) {
      this.idx[this.col] = (i + 1) % n;
      this.qty = 1;
      ui.sfx('ui_move', { volume: 0.5 });
    }
    if (inp.repeat('left')) {
      this.qty--;
      this.clampQty();
      ui.sfx('ui_move', { volume: 0.5, pitch: 0.95 });
    }
    if (inp.repeat('right')) {
      this.qty++;
      this.clampQty();
      ui.sfx('ui_move', { volume: 0.5, pitch: 1.1 });
    }
    if (inp.pressed('skillA') || inp.pressed('skillB') || (inp.pressed('menu') && !inp.pressed('cancel'))) this.setCol(this.col === 'buy' ? 'sell' : 'buy');
    if (inp.pressed('dash') || inp.pressed('assist')) {
      this.qty = this.maxQty();
      ui.sfx('ui_move', { volume: 0.6, pitch: 1.2 });
    }
    if (inp.pressed('confirm')) this.transact();
    else if (inp.pressed('cancel') || inp.pointer.rightPressed) {
      this.leave();
      return;
    }
    // pointer
    const p = inp.pointer;
    const hit = (r: Rect) => ui.hover(r.x, r.y, r.w, r.h);
    for (const col of ['buy', 'sell'] as const) {
      for (const { r, i: ri } of this.rects[col]) {
        if (!hit(r)) continue;
        if (moved) this.select(col, ri, ui);
        if (p.pressed) {
          this.select(col, ri, ui, true);
          this.transact();
        }
      }
      const lr = this.listRects[col];
      if (p.wheel && hit(lr)) {
        const total = this.lines(col).length;
        this.scroll[col] = Math.max(0, Math.min(Math.max(0, total - 1), this.scroll[col] + Math.sign(p.wheel)));
      }
    }
    if (p.pressed) {
      if (hit(this.rects.tabs[0])) this.setCol('buy');
      else if (hit(this.rects.tabs[1])) this.setCol('sell');
      else if (hit(this.rects.minus)) {
        this.qty--;
        this.clampQty();
        ui.sfx('ui_move', { volume: 0.5 });
      } else if (hit(this.rects.plus)) {
        this.qty++;
        this.clampQty();
        ui.sfx('ui_move', { volume: 0.5, pitch: 1.1 });
      } else if (hit(this.rects.max)) {
        this.qty = this.maxQty();
        ui.sfx('ui_move', { volume: 0.6, pitch: 1.2 });
      } else if (hit(this.rects.act)) this.transact();
      else if (hit(this.rects.leave)) {
        this.leave();
        return;
      }
    }
    this.clampQty();
    inp.consume('confirm', 'cancel', 'menu', 'interact');
  }

  draw(ui: UI): void {
    this.lastUI = ui;
    const closing = this.closeT >= 0 ? Math.min(1, this.closeT / 0.12) : 0;
    const k0 = Math.min(1, this.openT / 0.16);
    const k = Math.max(0, (1 - (1 - k0) * (1 - k0)) * (1 - closing));
    const s = gs();
    const ac = s.player.role ? ROLE_COLOR[s.player.role] : COLORS.amber;
    ui.rect(0, 0, ui.w, ui.h, '#05060b', 0.6 * k);
    const pw = Math.min(ui.w - 16, 540), ph = Math.min(ui.h - 16, 320);
    const px = Math.round((ui.w - pw) / 2), py = Math.round((ui.h - ph) / 2 + (1 - k) * 12);
    ui.panel(px, py, pw, ph, { accent: ac, alpha: Math.max(0.05, k) });
    // header: title + scrap counter
    ui.text(fit(ui, this.opts.title, pw - 150), px + 12, py + 7, { color: GOLD, shadow: true, markup: false });
    const sw = 92, sx = px + pw - sw - 10, sy = py + 4;
    this.rects.scrap = { x: sx, y: sy, w: sw, h: 15 };
    ui.rect(sx, sy, sw, 15, '#0b0e1f', 0.9);
    ui.frame(sx, sy, sw, 15, this.pop > 0 ? this.popColor : COLORS.edge, this.pop > 0 ? 1 : 0.7);
    safeIcon(ui, 'i_scrap', sx + 3, sy + 1);
    const bump = this.pop > 0 ? Math.round(Math.sin((1 - this.pop / 0.5) * Math.PI) * -2) : 0;
    ui.text(String(Math.round(this.shown)), sx + sw - 5, sy + 4 + bump, { align: 'right', color: this.pop > 0 ? this.popColor : GOLD, shadow: true });
    ui.rect(px + 8, py + 22, pw - 16, 1, ac, 0.45);
    // keeper strip
    let y = py + 27;
    const spk = this.opts.keeper ? this.engine.speaker(this.opts.keeper) : null;
    let tx = px + 12;
    if (spk?.portrait) {
      drawPortrait(ui, this.engine, { speaker: this.opts.keeper }, px + 12, y + 2, 1, GOLD);
      tx = px + 12 + 56;
      ui.text(spk.name, tx, y + 3, { font: 'small', color: GOLD });
      const l = ui.layout(this.said, 'body', pw - 90);
      ui.drawLayout(l, tx, y + 14, { reveal: Math.floor((this.t - this.saidAt) * 60) });
      y += 56;
    } else {
      const l = ui.layout(this.said, 'body', pw - 40);
      ui.drawLayout(l, tx, y + 3, { reveal: Math.floor((this.t - this.saidAt) * 60) });
      y += 18;
    }
    // columns
    const bodyTop = y;
    const detailH = 62;
    const bodyBottom = py + ph - 22 - detailH - 4;
    const inner = pw - 24;
    const gap = 8;
    const both = this.canSell;
    const cw = both ? Math.floor((inner - gap) / 2) : inner;
    const cols: { id: 'buy' | 'sell'; x: number; label: string }[] = [{ id: 'buy', x: px + 12, label: 'BUY' }];
    if (both) cols.push({ id: 'sell', x: px + 12 + cw + gap, label: 'SELL' });
    this.rects.buy = [];
    this.rects.sell = [];
    for (const col of cols) {
      const lines = this.lines(col.id);
      const act = this.col === col.id;
      const tab = { x: col.x, y: bodyTop, w: cw, h: 13 };
      this.rects.tabs[col.id === 'buy' ? 0 : 1] = tab;
      ui.rect(tab.x, tab.y, tab.w, tab.h, act ? ac : '#262b40', act ? 0.9 : 0.8);
      ui.text(col.label, tab.x + 6, tab.y + 3, { color: act ? COLORS.ink : COLORS.dim });
      ui.text(`${lines.length} item${lines.length === 1 ? '' : 's'}`, tab.x + tab.w - 6, tab.y + 4, { font: 'small', align: 'right', color: act ? COLORS.ink : COLORS.muted });
      const lr = { x: col.x, y: bodyTop + 15, w: cw, h: bodyBottom - bodyTop - 15 };
      this.listRects[col.id] = lr;
      ui.markHot(lr.x, lr.y, lr.w, lr.h);
      const rowH = 16;
      const vis = Math.max(1, Math.floor(lr.h / rowH));
      let sc = this.scroll[col.id];
      const sel = Math.max(0, Math.min(lines.length - 1, this.idx[col.id]));
      if (sel < sc) sc = sel;
      if (sel >= sc + vis) sc = sel - vis + 1;
      sc = Math.max(0, Math.min(Math.max(0, lines.length - vis), sc));
      this.scroll[col.id] = sc;
      ui.rect(lr.x, lr.y, lr.w, lr.h, '#05060b', 0.35);
      clip(ui, lr);
      if (!lines.length) ui.text(col.id === 'buy' ? 'Nothing for sale.' : 'Nothing the shop wants.', lr.x + 8, lr.y + 6, { color: COLORS.muted });
      for (let r = 0; r < vis; r++) {
        const i = r + sc;
        const l = lines[i];
        if (!l) break;
        const ry = lr.y + r * rowH;
        const rr = { x: lr.x, y: ry, w: lr.w, h: rowH };
        this.rects[col.id].push({ r: rr, i });
        const selected = i === sel && act;
        const shake = this.shakeT > 0 && this.shakeId === l.id + col.id ? Math.round(Math.sin(this.shakeT * 70) * 2) : 0;
        const x0 = lr.x + shake;
        if (i === sel) ui.rect(x0 + 1, ry, lr.w - 2, rowH - 1, ac, selected ? 0.2 : 0.08);
        if (selected) {
          ui.rect(x0 + 1, ry, 2, rowH - 1, ac);
          ui.cursor(x0 + 12, ry + 4, ac);
        }
        const dim = !!l.disabled;
        safeIcon(ui, l.icon, x0 + 14, ry + 2, 1, dim ? 0.4 : 1);
        const cost = col.id === 'buy' ? l.price * (selected ? Math.min(this.qty, Math.max(1, l.avail)) : 1) : l.price;
        const afford = col.id === 'sell' || s.ship.scrap >= cost;
        const priceTxt = `${l.price}`;
        const pcol = dim ? COLORS.muted : afford ? GOLD : BAD;
        const pw2 = ui.font('body').measure(priceTxt) + 14;
        const qtxt = col.id === 'buy' ? (l.st?.qty !== undefined ? `${l.st.qty} left` : '') : `x${l.avail}`;
        const qw = qtxt ? ui.font('small').measure(qtxt) + 6 : 0;
        ui.text(fit(ui, l.name, lr.w - 38 - pw2 - qw), x0 + 31, ry + 4, { color: dim ? COLORS.muted : selected ? '#ffffff' : COLORS.text, markup: false });
        if (qtxt) ui.text(qtxt, x0 + lr.w - 8 - pw2, ry + 5, { font: 'small', align: 'right', color: l.st?.qty === 0 ? BAD : COLORS.dim });
        ui.text(priceTxt, x0 + lr.w - 18, ry + 4, { align: 'right', color: pcol });
        safeIcon(ui, 'i_scrap', x0 + lr.w - 16, ry + 2, 1, 0.7);
      }
      unclip(ui);
      if (lines.length > vis) {
        const th = Math.max(8, Math.round((lr.h * vis) / lines.length));
        const ty = lr.y + Math.round((sc / (lines.length - vis)) * (lr.h - th));
        ui.rect(lr.x + lr.w - 2, lr.y, 1, lr.h, '#262b40', 0.8);
        ui.rect(lr.x + lr.w - 2, ty, 1, th, ac);
      }
      ui.frame(lr.x - 1, lr.y - 1, lr.w + 2, lr.h + 2, act ? ac : '#3a3f55', act ? 0.8 : 0.5);
    }
    // detail strip
    const dy = bodyBottom + 4;
    const dx = px + 12, dw = inner;
    ui.rect(dx, dy, dw, detailH, '#05060b', 0.45);
    ui.frame(dx, dy, dw, detailH, '#3a3f55', 0.7);
    const l = this.cur();
    if (l) {
      const n = Math.max(1, Math.min(this.qty, this.col === 'buy' ? Math.max(1, l.avail) : l.avail));
      const total = l.price * n;
      ui.rect(dx + 5, dy + 5, 28, 28, '#0b0e1f', 0.9);
      ui.frame(dx + 5, dy + 5, 28, 28, ac, 0.7);
      safeIcon(ui, l.icon, dx + 5 + 2, dy + 5 + 2, 2);
      ui.text(fit(ui, l.name, 150), dx + 40, dy + 5, { color: '#ffffff', shadow: true, markup: false });
      ui.text(`${l.kindTag}   OWNED ${l.owned}`, dx + 40, dy + 18, { font: 'small', color: COLORS.muted });
      para(ui, l.desc, dx + 40, dy + 28, dw - 40 - 190, 3, COLORS.dim);
      // quantity stepper
      const qx = dx + dw - 180, qy = dy + 6;
      ui.text('QTY', qx, qy + 3, { font: 'small', color: COLORS.muted });
      const btn = (r: Rect, label: string, hot: boolean) => {
        const hov = ui.hover(r.x, r.y, r.w, r.h);
        ui.rect(r.x, r.y, r.w, r.h, hot || hov ? ac : '#262b40', hot || hov ? 0.9 : 0.9);
        ui.text(label, r.x + r.w / 2, r.y + 3, { align: 'center', color: hot || hov ? COLORS.ink : COLORS.text });
      };
      this.rects.minus = { x: qx + 22, y: qy, w: 13, h: 13 };
      this.rects.plus = { x: qx + 62, y: qy, w: 13, h: 13 };
      this.rects.max = { x: qx + 80, y: qy, w: 26, h: 13 };
      btn(this.rects.minus, '-', false);
      ui.text(String(n), qx + 49, qy + 3, { align: 'center', color: '#ffffff' });
      btn(this.rects.plus, '+', false);
      btn(this.rects.max, 'MAX', false);
      // total + action
      const afford = this.col === 'sell' || s.ship.scrap >= total;
      ui.text(this.col === 'buy' ? 'TOTAL' : 'YOU GET', qx, qy + 20, { font: 'small', color: COLORS.muted });
      ui.text(String(total), qx + 106, qy + 19, { align: 'right', color: afford ? GOLD : BAD });
      this.rects.act = { x: qx, y: qy + 33, w: 106, h: 15 };
      const a = this.rects.act;
      const dis = !!l.disabled;
      const hov = ui.hover(a.x, a.y, a.w, a.h);
      ui.rect(a.x, a.y, a.w, a.h, dis ? '#262b40' : afford ? (hov ? '#ffffff' : ac) : '#6b1022', 0.95);
      ui.text(dis ? (l.id === 'hull' && l.avail > 0 ? 'HULL FULL' : 'SOLD OUT') : this.col === 'buy' ? (afford ? 'BUY' : 'NEED SCRAP') : 'SELL', a.x + a.w / 2, a.y + 4, { align: 'center', color: dis ? COLORS.muted : afford ? COLORS.ink : '#ffb3b3' });
    } else {
      this.rects.act = { x: 0, y: 0, w: 0, h: 0 };
      this.rects.minus = this.rects.plus = this.rects.max = this.rects.act;
      ui.text('Nothing selected.', dx + 8, dy + 8, { color: COLORS.muted });
    }
    // footer
    const fy = py + ph - 16;
    ui.rect(px + 8, fy - 3, pw - 16, 1, ac, 0.3);
    let x = px + 12;
    const g = ui.input.glyph.bind(ui.input);
    x += keyHint(ui, x, fy + 1, g('confirm'), this.col === 'buy' ? 'Buy' : 'Sell', k);
    x += keyHint(ui, x, fy + 1, '< >', 'Quantity', k);
    if (this.canSell) x += keyHint(ui, x, fy + 1, g('menu') + '/' + g('skillA'), 'Buy / Sell', k);
    x += keyHint(ui, x, fy + 1, g('dash'), 'Max', k);
    const lv = { x: px + pw - 62, y: fy - 1, w: 52, h: 13 };
    this.rects.leave = lv;
    const hov = ui.hover(lv.x, lv.y, lv.w, lv.h);
    ui.rect(lv.x, lv.y, lv.w, lv.h, hov ? '#ffffff' : '#262b40', 0.95);
    ui.text(`${g('cancel')} Leave`, lv.x + lv.w / 2, lv.y + 3, { align: 'center', color: hov ? COLORS.ink : COLORS.text });
    this.floaters.draw(ui);
  }
}

/** Run the shop until the player leaves. Applies purchases to the live GameState. */
export function* openShop(engine: Engine, opts: ShopOpts): Co<void> {
  if (engine.ui.has('shop')) return;
  const m = new ShopModal(engine, opts);
  engine.ui.sfx('ui_open');
  engine.ui.push(m);
  yield { until: () => m.closed };
  // a scene change pops modals without our close path: nothing else to clean up
}
