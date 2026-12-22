// Pixel UI for ship combat ("bridge" layout, our own look):
//   - each ship carries a segmented hull arc cradled under it, with its shield pips and evasion below;
//   - the room chips (system icons + bar pips) float over each hull: click an enemy chip to aim, an own chip to
//     send crew there;
//   - a crew rail of portraits runs down the left edge;
//   - a bottom-centre bridge console holds the five system dials, the reactor ring, the weapon cards and the
//     jump / auto-fire buttons;
//   - pause and the fight clock sit top-centre.
// Layout is computed against ui.w / ui.h every frame; the same layout drives pointer hit-testing.

import type { UI } from '@/engine';
import type { PixelImage } from '../../contracts/art';
import type { ShipSystemId } from '../../contracts/state';
import { ROLE_COLOR, SHIP_SYSTEMS } from '../../contracts/state';
import { ITEMS } from '../../contracts/gameplay';
import {
  type Battle, type CrewSim, type Loot, type ShipSim, type Side, FACTION, SYSTEM_LABEL, canFlee, capacity, effPower, evasion, manning,
  maxLayers, reactorFree, weaponReady,
} from '../../systems/shipcombat/index';
import { RAIL_RESERVE, type CombatView } from './view3d';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const SYS_COLOR: Readonly<Record<ShipSystemId, string>> = {
  shields: '#6fe6ff', engines: '#ffb85c', weapons: '#ff8a3d', sensors: '#9c6bff', bay: '#a6e07a',
};
const SYS_SHORT: Readonly<Record<ShipSystemId, string>> = { shields: 'SHD', engines: 'ENG', weapons: 'WPN', sensors: 'SNS', bay: 'BAY' };
const SYS_ICON: Readonly<Record<ShipSystemId, string>> = {
  shields: 'i_ship_shields', engines: 'i_ship_engines', weapons: 'i_ship_weapons', sensors: 'i_ship_sensors', bay: 'i_ship_bay',
};
/** Keyboard order of the system dials. */
export const POWER_ORDER: readonly ShipSystemId[] = ['shields', 'engines', 'weapons', 'sensors', 'bay'];

const CHIP_W = 26, CHIP_H = 16;
const DIAL_W = 30, DIAL_H = 58;
const CARD_W = 64;
const BTN_W = 56;
const CON_H = 66;
const RAIL_CARD = { w: 44, h: 30, gap: 3 };
/** Crew rail sizes, first that fits: portrait cards, then small tiles so a big crew stays on screen and clickable. */
const RAIL_TIERS = [{ cols: 1, h: RAIL_CARD.h, gap: RAIL_CARD.gap }, { cols: 2, h: 22, gap: 2 }, { cols: 4, h: 10, gap: 1 }] as const;

export interface HullArc {
  cx: number;
  top: number;
  rx: number;
  ry: number;
  half: number;
}

export interface Layout {
  w: number;
  h: number;
  compact: boolean;
  pause: Rect;
  /** Hull / shield read-out block under each ship (tutorial focus). */
  status: Record<Side, Rect>;
  arcs: Record<Side, HullArc>;
  /** Room chips over each hull. */
  rooms: Record<Side, Record<ShipSystemId, Rect>>;
  console: Rect;
  /** System dials (click +1, right-click -1). */
  cols: Record<ShipSystemId, Rect>;
  reactor: Rect;
  cards: Rect[];
  jump: Rect;
  auto: Rect;
  rail: Rect;
  crew: { id: string; r: Rect }[];
}

export type Hit =
  | { kind: 'power'; sys: ShipSystemId }
  | { kind: 'weapon'; i: number }
  | { kind: 'room'; side: Side; sys: ShipSystemId }
  | { kind: 'crew'; id: string }
  | { kind: 'auto' }
  | { kind: 'jump' }
  | { kind: 'pause' }
  | { kind: 'tut_next' }
  | { kind: 'tut_skip' }
  | { kind: 'continue' };

export interface TutorialCard {
  title: string;
  text: string;
  focus: 'pause' | 'power' | 'weapons' | 'auto' | 'status' | 'crew' | 'jump' | null;
}

export interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  t: number;
}

export interface EndInfo {
  title: string;
  sub: string;
  color: string;
  loot: Loot | null;
  /** Seconds the panel has been shown. */
  t: number;
}

export interface HudModel {
  b: Battle;
  view: CombatView;
  paused: boolean;
  selWeapon: number | null;
  selCrew: string | null;
  /** Keyboard focus: system dial. */
  selSys: ShipSystemId;
  /** Keyboard target cursor (enemy room for a weapon, own room for crew). */
  keyRoom: ShipSystemId | null;
  tutorial: { card: TutorialCard; index: number; count: number } | null;
  end: EndInfo | null;
  popups: Popup[];
  banner: { text: string; t: number; color: string } | null;
  time: number;
  /** 48x48 portrait for a crew member, or null (the rail then draws a role badge). */
  portrait: (c: CrewSim) => PixelImage | null;
}

const inside = (r: Rect, x: number, y: number) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
const OFF: Rect = { x: -999, y: -999, w: 0, h: 0 };

// ───────────────────────────── layout ─────────────────────────────
export function computeLayout(ui: UI, m: HudModel): Layout {
  const W = ui.w, H = ui.h, M = 6;
  const compact = W < 560;
  const pause = { x: Math.round(W / 2 - 30), y: 4, w: 60, h: 14 };

  // bridge console
  const nW = Math.max(1, Math.min(4, m.b.player.weapons.length || 1));
  const sysW = POWER_ORDER.length * DIAL_W + (POWER_ORDER.length - 1) * 3;
  const reactorW = 60;
  const cardsW = nW * CARD_W + (nW - 1) * 3;
  const pad = 6, sep = 8;
  const full = pad + sysW + sep + reactorW + sep + cardsW + sep + BTN_W + pad;
  const oneRow = full <= W - 2 * M;
  const conW = oneRow ? full : pad + sysW + sep + reactorW + sep + BTN_W + pad;
  const console = { x: Math.round(W / 2 - conW / 2), y: H - CON_H - M, w: conW, h: CON_H };
  let x = console.x + pad;
  const top = console.y + 4;
  const cols = {} as Record<ShipSystemId, Rect>;
  POWER_ORDER.forEach((k, i) => (cols[k] = { x: x + i * (DIAL_W + 3), y: top, w: DIAL_W, h: DIAL_H }));
  x += sysW + sep;
  const reactor = { x, y: top, w: reactorW, h: DIAL_H };
  x += reactorW + sep;
  const cards: Rect[] = [];
  if (oneRow) {
    for (let i = 0; i < nW; i++) cards.push({ x: x + i * (CARD_W + 3), y: top, w: CARD_W, h: DIAL_H });
    x += cardsW + sep;
  } else {
    const cw = Math.min(CARD_W, Math.floor((W - 2 * M - (nW - 1) * 3) / nW));
    const rowW = nW * cw + (nW - 1) * 3;
    const cx0 = Math.round(W / 2 - rowW / 2);
    for (let i = 0; i < nW; i++) cards.push({ x: cx0 + i * (cw + 3), y: console.y - 44, w: cw, h: 40 });
  }
  const jump = { x, y: top, w: BTN_W, h: 28 };
  const auto = { x, y: top + 31, w: BTN_W, h: 27 };

  // crew rail
  const railTop = 30;
  const aboard = m.b.player.crew;
  // the rail ends above whatever reaches into its strip at the bottom (console, or the weapon row of a narrow window)
  const below = [console, ...cards].filter((r) => r.x < M + RAIL_CARD.w + 2).map((r) => r.y);
  const railH = Math.min(H, ...below) - M - railTop;
  const rows = (cols: number) => Math.ceil(aboard.length / cols);
  const tier = RAIL_TIERS.find((t) => rows(t.cols) * (t.h + t.gap) <= railH) ?? RAIL_TIERS[2];
  const pitch = Math.min(tier.h + tier.gap, railH / Math.max(1, rows(tier.cols)));
  const tileW = (RAIL_CARD.w - (tier.cols - 1) * tier.gap) / tier.cols;
  const crew = aboard.map((c, i) => ({
    id: c.id,
    r: { x: Math.round(M + (i % tier.cols) * (tileW + tier.gap)), y: Math.round(railTop + Math.floor(i / tier.cols) * pitch), w: Math.floor(tileW), h: Math.max(1, Math.floor(pitch) - tier.gap) },
  }));
  const rail = { x: M - 2, y: railTop - 12, w: RAIL_CARD.w + 4, h: Math.round(12 + rows(tier.cols) * pitch + 2) };

  // hull arcs, read-outs and room chips
  const status = {} as Record<Side, Rect>;
  const arcs = {} as Record<Side, HullArc>;
  const rooms = { player: {}, enemy: {} } as Record<Side, Record<ShipSystemId, Rect>>;
  const lowest = Math.min(console.y, cards[0]?.y ?? console.y) - 44;
  for (const side of ['player', 'enemy'] as Side[]) {
    const s = m.view.shipScreen(side);
    const ok = Number.isFinite(s.cx) && Number.isFinite(s.cy);
    const span = Math.max(s.w * 0.86, 116);
    const half = 0.95;
    const ry = 8;
    const arcTop = Math.min(Math.round(s.cy + s.h / 2 + 4), lowest);
    arcs[side] = { cx: Math.round(s.cx), top: arcTop, rx: span / 2 / Math.sin(half), ry, half };
    status[side] = ok ? { x: Math.round(s.cx - span / 2), y: arcTop - 2, w: Math.round(span), h: ry + 40 } : OFF;
    for (const k of SHIP_SYSTEMS) {
      const c = m.view.chipSpot(side, k);
      rooms[side][k] = ok && Number.isFinite(c.x) && Number.isFinite(c.y) ? { x: Math.round(c.x - CHIP_W / 2), y: Math.round(c.y - CHIP_H / 2), w: CHIP_W, h: CHIP_H } : OFF;
    }
  }
  return { w: W, h: H, compact, pause, status, arcs, rooms, console, cols, reactor, cards, jump, auto, rail, crew };
}

export function hitTest(L: Layout, m: HudModel, x: number, y: number): Hit | null {
  if (m.end) return m.end.t > 0.6 ? { kind: 'continue' } : null;
  if (m.tutorial) {
    const t = tutorialRects(L, m.tutorial.card.focus, lastTutLines);
    if (inside(t.skip, x, y)) return { kind: 'tut_skip' };
    return { kind: 'tut_next' };
  }
  if (inside(L.pause, x, y)) return { kind: 'pause' };
  if (inside(L.jump, x, y)) return { kind: 'jump' };
  if (inside(L.auto, x, y)) return { kind: 'auto' };
  for (const k of POWER_ORDER) if (inside(L.cols[k], x, y)) return { kind: 'power', sys: k };
  for (let i = 0; i < L.cards.length; i++) if (inside(L.cards[i], x, y) && i < m.b.player.weapons.length) return { kind: 'weapon', i };
  for (const c of L.crew) if (inside(c.r, x, y)) return { kind: 'crew', id: c.id };
  for (const side of ['enemy', 'player'] as Side[]) {
    const s = side === 'player' ? m.b.player : m.b.enemy;
    for (const k of SHIP_SYSTEMS) if (s.rooms[k].level > 0 && inside(grow(L.rooms[side][k], 2), x, y)) return { kind: 'room', side, sys: k };
  }
  return null;
}

const grow = (r: Rect, d: number): Rect => ({ x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d });

// ───────────────────────────── drawing helpers ─────────────────────────────
/** Segmented ring: n segments from angle a0 sweeping `sweep` (screen angles, clockwise), 1-px dots. */
function ring(ui: UI, cx: number, cy: number, r: number, n: number, a0: number, sweep: number, colorOf: (i: number) => string | null, thick = 2): void {
  if (n <= 0) return;
  const segA = sweep / n;
  const gapA = Math.min(0.22, segA * 0.3, 1.6 / r);
  const steps = Math.max(2, Math.ceil(r * (segA - gapA)));
  for (let i = 0; i < n; i++) {
    const col = colorOf(i);
    if (!col) continue;
    const s0 = a0 + i * segA + gapA / 2, s1 = a0 + (i + 1) * segA - gapA / 2;
    let lx = NaN, ly = NaN;
    for (let j = 0; j <= steps; j++) {
      const a = s0 + ((s1 - s0) * j) / steps;
      const ca = Math.cos(a), sa = Math.sin(a);
      const px = Math.round(cx + ca * r), py = Math.round(cy + sa * r);
      if (px === lx && py === ly) continue;
      lx = px;
      ly = py;
      for (let t = 0; t < thick; t++) ui.rect(Math.round(cx + ca * (r - t)), Math.round(cy + sa * (r - t)), 1, 1, col);
    }
  }
}

function shipColor(s: ShipSim): string {
  return s.faction === 'player' ? '#6fe6ff' : FACTION[s.faction].color;
}

function crewColor(c: CrewSim): string {
  if (c.kind === 'crew') return '#a9b4c9';
  if (c.role) return ROLE_COLOR[c.role];
  return c.kind === 'player' || c.kind === 'partner' ? '#f2f5fb' : '#ff8a3d';
}

// hull ghost (recent damage shows white, then drains)
const ghost: Record<Side, { b: Battle | null; v: number }> = { player: { b: null, v: 0 }, enemy: { b: null, v: 0 } };

// ───────────────────────────── drawing ─────────────────────────────
export function drawHud(ui: UI, L: Layout, m: HudModel): void {
  const b = m.b;
  drawShipLabel(ui, L, m, 'player');
  drawShipLabel(ui, L, m, 'enemy');
  drawHullArc(ui, L, b.player, b.enemy, 'player', m);
  drawHullArc(ui, L, b.enemy, b.player, 'enemy', m);
  drawChips(ui, L, m, 'enemy');
  drawChips(ui, L, m, 'player');
  drawRail(ui, L, m);
  drawConsole(ui, L, m);
  drawPause(ui, L.pause, m);
  drawPopups(ui, m);
  drawOrderHint(ui, L, m);
  if (m.banner) drawBanner(ui, L, m.banner);
  if (m.paused && !m.tutorial && !m.end) {
    ui.text('PAUSED', L.w / 2, L.pause.y + L.pause.h + 10, { font: 'big', align: 'center', color: '#c8f8ff', shadow: true, alpha: 0.75 + 0.25 * Math.sin(m.time * 4) });
    // corner ticks instead of a full frame
    const c = '#6fe6ff';
    for (const [x0, y0, dx, dy] of [[1, 1, 1, 1], [L.w - 2, 1, -1, 1], [1, L.h - 2, 1, -1], [L.w - 2, L.h - 2, -1, -1]] as const) {
      ui.rect(dx > 0 ? x0 : x0 - 13, y0, 14, 1, c, 0.7);
      ui.rect(x0, dy > 0 ? y0 : y0 - 13, 1, 14, c, 0.7);
    }
  }
  if (!m.tutorial && !m.end) drawHover(ui, L, m);
  if (m.tutorial) drawTutorial(ui, L, m);
  if (m.end) drawEnd(ui, L, m.end);
}

function drawShipLabel(ui: UI, L: Layout, m: HudModel, side: Side): void {
  const s = side === 'player' ? m.b.player : m.b.enemy;
  const box = m.view.shipBox(side);
  if (!Number.isFinite(box.x) || m.view.shipState(side) === 'gone') return;
  const y = Math.max(22, Math.round(box.y - 12));
  const col = side === 'player' ? '#c8f8ff' : shipColor(s);
  const name = s.name.toUpperCase();
  const w = ui.measure(name, 'small');
  const cx = Math.round(box.x + box.w / 2);
  ui.rect(cx - w / 2 - 10, y + 2, 6, 1, col, 0.6);
  ui.rect(cx + w / 2 + 4, y + 2, 6, 1, col, 0.6);
  ui.text(name, cx, y, { font: 'small', align: 'center', color: col, shadow: true });
  void L;
}

function drawHullArc(ui: UI, L: Layout, s: ShipSim, foe: ShipSim, side: Side, m: HudModel): void {
  const a = L.arcs[side];
  const st = L.status[side];
  if (st === OFF || m.view.shipState(side) === 'gone') return;
  const g = ghost[side];
  if (g.b !== m.b) {
    g.b = m.b;
    g.v = s.hull;
  }
  if (g.v < s.hull) g.v = s.hull;
  else g.v = Math.max(s.hull, g.v - 6 * (1 / 60));
  const n = Math.max(1, s.hullMax);
  const frac = s.hull / s.hullMax;
  const low = frac < 0.34;
  const lit = low ? (Math.sin(m.time * 10) > 0 ? '#ff5a5f' : '#c42a3c') : frac < 0.6 ? '#ffb85c' : '#a6e07a';
  const lit2 = low ? '#ff9a9e' : frac < 0.6 ? '#ffe2a8' : '#d8f7b0';
  const denom = 1 - Math.cos(a.half);
  const pitch = (2 * a.rx * Math.sin(a.half)) / n;
  const segW = Math.max(1, Math.floor(pitch) - 1);
  // fill direction: from the ship's tail toward its nose
  for (let i = 0; i < n; i++) {
    const idx = side === 'player' ? i : n - 1 - i;
    const th = -a.half + ((idx + 0.5) / n) * 2 * a.half;
    const x = Math.round(a.cx + a.rx * Math.sin(th) - segW / 2);
    const y = Math.round(a.top + a.ry - (a.ry * (1 - Math.cos(th))) / denom);
    let col = '#1b2140';
    let hi: string | null = null;
    if (i < Math.ceil(s.hull)) {
      col = lit;
      hi = lit2;
    } else if (i < Math.ceil(g.v)) col = '#f2f5fb';
    ui.rect(x, y, segW, 5, col);
    if (hi) ui.rect(x, y, segW, 1, hi);
    else ui.rect(x, y + 4, segW, 1, '#2a3150');
  }
  // read-out
  const cy = a.top + a.ry + 8;
  const hullTxt = `${Math.ceil(s.hull)}`;
  const tw = ui.measure(hullTxt, 'body');
  ui.text(hullTxt, a.cx - 2, cy, { font: 'body', align: 'right', color: lit, shadow: true });
  ui.text(`/${s.hullMax} HULL`, a.cx, cy + 2, { font: 'small', color: '#7a849c' });
  void tw;
  // shield pips
  const ml = Math.floor(capacity(s.rooms.shields) / 2);
  const cur = maxLayers(s);
  const pw = 9;
  let px = Math.round(a.cx - (ml * pw) / 2);
  const py = cy + 12;
  for (let i = 0; i < ml; i++) {
    const on = i < s.shields;
    const powered = i < cur;
    const c = on ? '#6fe6ff' : powered ? '#1a7f9e' : '#3a4058';
    ui.rect(px + 2, py, 4, 1, c);
    ui.rect(px + 1, py + 1, 6, 3, c);
    ui.rect(px + 2, py + 4, 4, 1, c);
    if (on) ui.rect(px + 2, py + 1, 2, 1, '#e8fdff');
    if (!on && powered && i === s.shields) ui.rect(px + 1, py + 6, Math.round(6 * s.shieldT), 1, '#c8f8ff');
    px += pw;
  }
  if (ml === 0) ui.text('NO SHIELDS', a.cx, py, { font: 'small', align: 'center', color: '#5b6378' });
  const ev = Math.round(evasion(s, foe) * 100);
  ui.text(`EVADE ${ev}%`, a.cx, py + 9, { font: 'small', align: 'center', color: SYS_COLOR.engines });
  if (side === 'enemy' && s.escaping) {
    const w = 70, x = Math.round(a.cx - w / 2), y = py + 18;
    ui.bar(x, y, w, 4, s.flee, 1, '#ff5a5f');
    if (Math.sin(m.time * 8) > -0.3) ui.text('ESCAPING!', a.cx, y + 6, { font: 'small', align: 'center', color: '#ff5a5f' });
  }
}

function drawChips(ui: UI, L: Layout, m: HudModel, side: Side): void {
  const b = m.b;
  const s = side === 'player' ? b.player : b.enemy;
  const sensors = effPower(b.player, 'sensors');
  const seeInside = side === 'player' || sensors > 0;
  const targeting = side === 'enemy' && m.selWeapon !== null;
  const moving = side === 'player' && m.selCrew !== null;
  const shooter = side === 'enemy' ? b.player : b.enemy;
  const R = L.rooms[side];
  if (m.view.shipState(side) !== 'live') return;
  const fade = targeting || moving ? 1 : 0.62;
  for (const k of SHIP_SYSTEMS) {
    const r = R[k];
    const room = s.rooms[k];
    if (room.level <= 0 || r === OFF) continue;
    const down = capacity(room) === 0;
    const ion = room.ion > 0;
    const hovered = ui.hover(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
    const keyed = m.keyRoom === k && (targeting || moving);
    ui.rect(r.x + 1, r.y, r.w - 2, r.h, down ? '#2a0d16' : '#0b1024', 0.8 * fade);
    ui.rect(r.x, r.y + 1, r.w, r.h - 2, down ? '#2a0d16' : '#0b1024', 0.8 * fade);
    if (room.damage > 0 && Math.sin(m.time * 7) > 0) ui.rect(r.x + 1, r.y + 1, r.w - 2, r.h - 2, '#c42a3c', 0.25);
    let edge = SYS_COLOR[k];
    if (room.damage > 0) edge = '#ff5a5f';
    if (ion) edge = Math.sin(m.time * 14) > 0 ? '#6fe6ff' : '#2fb7d6';
    // rounded frame
    const vis = room.damage > 0 || hovered || keyed ? 1 : fade + 0.2;
    const ea = 0.85 * vis;
    ui.rect(r.x + 1, r.y, r.w - 2, 1, edge, ea);
    ui.rect(r.x + 1, r.y + r.h - 1, r.w - 2, 1, edge, ea);
    ui.rect(r.x, r.y + 1, 1, r.h - 2, edge, ea);
    ui.rect(r.x + r.w - 1, r.y + 1, 1, r.h - 2, edge, ea);
    ui.icon(SYS_ICON[k], r.x + 2, r.y + 2, 1, (seeInside ? 1 : 0.6) * vis);
    // bar pips: 2 columns x 4 rows on the right
    const pips = Math.min(8, room.level);
    for (let i = 0; i < pips; i++) {
      let col = '#2a3150';
      if (i >= room.level - room.damage) col = '#ff5a5f';
      else if (!seeInside) col = '#5b6378';
      else if (i < effPower(s, k)) col = SYS_COLOR[k];
      else if (ion && i < room.power) col = '#2fb7d6';
      const cx = r.x + 16 + (i >= 4 ? 4 : 0), cy = r.y + r.h - 4 - (i % 4) * 3;
      ui.rect(cx, cy, 3, 2, col);
    }
    if (room.damage > 0 && room.repair > 0) ui.rect(r.x + 2, r.y + r.h - 2, Math.round((r.w - 4) * room.repair), 1, '#a6e07a');
    if ((targeting || moving) && (hovered || keyed)) {
      const c = targeting ? '#ff5a5f' : '#a6e07a';
      const p = Math.sin(m.time * 10) > 0 ? 3 : 2;
      reticle(ui, { x: r.x - p, y: r.y - p, w: r.w + 2 * p, h: r.h + 2 * p }, c);
    }
    // aimed-at markers
    const aimers = shooter.weapons.map((w, i) => ({ w, i })).filter((x) => x.w.target === k);
    if (aimers.length) {
      const col = side === 'enemy' ? '#ff5a5f' : '#ff4fd8';
      reticle(ui, { x: r.x - 2, y: r.y - 2, w: r.w + 4, h: r.h + 4 }, col);
      if (side === 'enemy') ui.text(aimers.map((a) => a.i + 1).join(' '), r.x + r.w / 2, r.y - 9, { font: 'small', align: 'center', color: '#ffb3b3', shadow: true });
    }
  }
  if (!seeInside) return;
  // crew pips over own chips (walking crew glide between chips)
  if (side === 'player') {
    const count = new Map<ShipSystemId, number>();
    for (const c of s.crew) {
      const dst = R[c.dest];
      if (dst === OFF) continue;
      const n = count.get(c.dest) ?? 0;
      count.set(c.dest, n + 1);
      let x = dst.x + 2 + (n % 5) * 5, y = dst.y - 5 - Math.floor(n / 5) * 5;
      if (c.dest !== c.room && c.walk > 0) {
        const src = R[c.room];
        const k = 1 - Math.max(0, Math.min(1, c.walk / 1.2));
        x = Math.round(src.x + 2 + (x - src.x - 2) * k);
        y = Math.round(src.y - 5 + (y - src.y + 5) * k);
      }
      const sel = m.selCrew === c.id;
      if (sel) ui.frame(x - 1, y - 1, 6, 6, Math.sin(m.time * 12) > 0 ? '#ffffff' : '#a6e07a');
      ui.rect(x, y, 4, 4, '#05060b');
      ui.rect(x + 1, y + 1, 2, 2, c.down ? '#ff5a5f' : crewColor(c));
    }
  }
}

function reticle(ui: UI, r: Rect, col: string): void {
  for (const [x0, y0, dx, dy] of [[r.x, r.y, 1, 1], [r.x + r.w - 1, r.y, -1, 1], [r.x, r.y + r.h - 1, 1, -1], [r.x + r.w - 1, r.y + r.h - 1, -1, -1]] as const) {
    ui.rect(dx > 0 ? x0 : x0 - 3, y0, 4, 1, col);
    ui.rect(x0, dy > 0 ? y0 : y0 - 3, 1, 4, col);
  }
}

function drawRail(ui: UI, L: Layout, m: HudModel): void {
  const s = m.b.player;
  if (!L.crew.length) return;
  ui.text('CREW', L.rail.x + 3, L.rail.y + 2, { font: 'small', color: '#7a849c' });
  for (const { id, r } of L.crew) {
    const c = s.crew.find((x) => x.id === id);
    if (!c) continue;
    const sel = m.selCrew === id;
    const hov = ui.hover(r.x, r.y, r.w, r.h);
    const col = crewColor(c);
    if (r.w < RAIL_CARD.w) {
      drawTile(ui, r, c, m, sel, hov);
      continue;
    }
    ui.panel(r.x, r.y, r.w, r.h, { accent: sel ? '#a6e07a' : hov ? col : undefined, solid: true });
    const img = m.portrait(c);
    if (img) ui.image(img, r.x + 2, r.y + 3, { sx: 12, sy: 6, sw: 24, sh: 24, alpha: c.down ? 0.4 : 1 });
    else {
      ui.rect(r.x + 2, r.y + 3, 24, 24, '#141a33');
      ui.text(c.name.slice(0, 1).toUpperCase(), r.x + 14, r.y + 10, { font: 'big', align: 'center', color: col });
    }
    ui.rect(r.x + 2, r.y + 27, 24, 1, col);
    // station icon + hp bar
    ui.icon(SYS_ICON[c.dest], r.x + 29, r.y + 3, 1, c.dest !== c.room ? 0.5 + 0.5 * Math.abs(Math.sin(m.time * 6)) : 1);
    const hpCol = c.hp < c.hpMax * 0.4 ? '#ff5a5f' : '#a6e07a';
    ui.rect(r.x + 29, r.y + 17, 13, 3, '#1b2140');
    ui.rect(r.x + 29, r.y + 17, Math.round((13 * Math.max(0, c.hp)) / c.hpMax), 3, hpCol);
    if (manning(s, c.room) > 0 && c.room === c.dest && !c.down) ui.rect(r.x + 34, r.y + 22, 3, 3, SYS_COLOR[c.room]);
    if (c.down) {
      ui.rect(r.x + 2, r.y + 12, 24, 7, '#3a0d16', 0.85);
      ui.text('DOWN', r.x + 14, r.y + 13, { font: 'small', align: 'center', color: '#ff5a5f' });
    }
    if (sel) ui.frame(r.x - 1, r.y - 1, r.w + 2, r.h + 2, Math.sin(m.time * 10) > 0 ? '#a6e07a' : '#ffffff');
  }
}

/** Small rail tile for a big crew: face (or a color chip), the station's color on top, health below. */
function drawTile(ui: UI, r: Rect, c: CrewSim, m: HudModel, sel: boolean, hov: boolean): void {
  ui.rect(r.x, r.y, r.w, r.h, hov ? '#1b2448' : '#0b1024', 0.9);
  const face = { x: r.x + 1, y: r.y + 2, w: r.w - 2, h: r.h - 5 };
  const img = r.w >= 16 ? m.portrait(c) : null;
  if (img) ui.image(img, face.x, face.y, { sx: 24 - Math.floor(face.w / 2), sy: 8, sw: face.w, sh: face.h, alpha: c.down ? 0.4 : 1 });
  else if (face.h > 0) ui.rect(face.x, face.y, face.w, face.h, crewColor(c), c.down ? 0.3 : 0.7);
  ui.rect(r.x, r.y, r.w, 1, SYS_COLOR[c.dest], c.dest !== c.room ? 0.5 + 0.5 * Math.abs(Math.sin(m.time * 6)) : 1);
  ui.rect(r.x, r.y + r.h - 2, r.w, 2, '#1b2140');
  ui.rect(r.x, r.y + r.h - 2, Math.round((r.w * Math.max(0, c.hp)) / c.hpMax), 2, c.down || c.hp < c.hpMax * 0.4 ? '#ff5a5f' : '#a6e07a');
  if (sel) ui.frame(r.x - 1, r.y - 1, r.w + 2, r.h + 2, Math.sin(m.time * 10) > 0 ? '#a6e07a' : '#ffffff');
}

/** While a room is highlighted for an order: the keys that move, confirm and cancel it. */
function drawOrderHint(ui: UI, L: Layout, m: HudModel): void {
  if (!m.keyRoom || m.tutorial || m.end) return;
  const c = m.b.player.crew.find((x) => x.id === m.selCrew);
  const room = SYSTEM_LABEL[m.keyRoom].toUpperCase();
  const order = m.selWeapon !== null ? `AIM ${m.selWeapon + 1} AT ${room}` : c ? `SEND ${c.name.toUpperCase()} TO ${room}` : null;
  if (!order) return;
  const key = ui.input.glyph('confirm') + (ui.input.lastDevice === 'gamepad' ? '' : ' / SPACE');
  const text = `◀▶ ROOM   [${key}] ${order}   [${ui.input.glyph('cancel')}] CANCEL`;
  const w = ui.measure(text, 'small') + 12;
  const y = Math.min(L.console.y, L.cards[0]?.y ?? L.console.y) - 17;
  const col = m.selWeapon !== null ? '#ff5a5f' : '#a6e07a';
  ui.rect(L.w / 2 - w / 2, y, w, 11, '#0b1024', 0.85);
  ui.rect(L.w / 2 - w / 2, y + 10, w, 1, col);
  ui.text(text, L.w / 2, y + 3, { font: 'small', align: 'center', color: '#ffe2a8' });
}

function drawConsole(ui: UI, L: Layout, m: HudModel): void {
  const s = m.b.player;
  const c = L.console;
  ui.panel(c.x, c.y, c.w, c.h, { solid: true });
  // top lip with a centre notch
  ui.rect(c.x + 8, c.y - 1, c.w - 16, 1, '#2fb7d6', 0.55);
  // system dials
  for (const k of POWER_ORDER) {
    const r = L.cols[k];
    const room = s.rooms[k];
    const sel = m.selSys === k;
    const hov = ui.hover(r.x, r.y, r.w, r.h);
    if (sel || hov) ui.rect(r.x, r.y, r.w, r.h, '#1b2448', 0.8);
    const cx = r.x + r.w / 2, cy = r.y + 16;
    const lv = room.level;
    const eff = effPower(s, k);
    const ion = room.ion > 0;
    if (lv <= 0) ring(ui, cx, cy, 12, 1, (3 * Math.PI) / 4, (3 * Math.PI) / 2, () => '#1b2140');
    else ring(ui, cx, cy, 12, lv, (3 * Math.PI) / 4, (3 * Math.PI) / 2, (i) => {
      if (i >= lv - room.damage) return Math.sin(m.time * 8) > -0.5 ? '#ff5a5f' : '#8a1f2c';
      if (i < eff) return SYS_COLOR[k];
      if (ion && i < room.power) return Math.sin(m.time * 14) > 0 ? '#6fe6ff' : '#1a7f9e';
      return '#2a3150';
    });
    ui.icon(SYS_ICON[k], Math.round(cx - 6), cy - 6, 1, lv > 0 ? 1 : 0.4);
    ui.text(SYS_SHORT[k], cx, r.y + 32, { font: 'small', align: 'center', color: sel ? '#ffffff' : SYS_COLOR[k] });
    ui.text(lv > 0 ? `${room.power}/${capacity(room)}` : '--', cx, r.y + 41, { font: 'small', align: 'center', color: room.damage > 0 ? '#ff5a5f' : '#a9b4c9' });
    if (manning(s, k) > 0) ui.rect(cx - 1, r.y + 51, 3, 3, '#a6e07a');
    if (sel) {
      ui.rect(r.x + 3, r.y + r.h - 2, r.w - 6, 1, '#6fe6ff');
      ui.rect(cx - 1, r.y - 2, 3, 1, '#6fe6ff');
    }
  }
  // reactor ring
  const R = L.reactor;
  const free = reactorFree(s);
  const n = Math.min(s.reactor, 16);
  const rcx = R.x + R.w / 2, rcy = R.y + 25;
  const pulse = free > 0 ? 0.5 + 0.5 * Math.sin(m.time * 3) : 0;
  ring(ui, rcx, rcy, 23, 1, 0, Math.PI * 2, () => '#141a33', 1);
  ring(ui, rcx, rcy, 21, n, (2 * Math.PI) / 3, (5 * Math.PI) / 3, (i) => (i < free ? (pulse > 0.5 && i === free - 1 ? '#fff4d6' : '#ffe2a8') : '#5a4a2e'), 3);
  ui.text(String(free), rcx, rcy - 7, { font: 'big', align: 'center', color: free > 0 ? '#ffe2a8' : '#7a849c', shadow: true });
  ui.text('FREE', rcx, rcy + 7, { font: 'small', align: 'center', color: '#7a849c' });
  ui.text('REACTOR', rcx, R.y + R.h - 7, { font: 'small', align: 'center', color: '#ffb85c' });
  drawCards(ui, L, m);
  drawButtons(ui, L, m);
}

function drawCards(ui: UI, L: Layout, m: HudModel): void {
  const s = m.b.player;
  L.cards.forEach((r0, i) => {
    const w = s.weapons[i];
    if (!w) {
      ui.panel(r0.x, r0.y, r0.w, r0.h, { alpha: 0.5 });
      ui.text('EMPTY', r0.x + r0.w / 2, r0.y + r0.h / 2 - 3, { font: 'small', align: 'center', color: '#3a4058' });
      return;
    }
    const sel = m.selWeapon === i;
    const r = sel ? { ...r0, y: r0.y - 3 } : r0;
    const ready = weaponReady(w);
    const hov = ui.hover(r0.x, r0.y, r0.w, r0.h);
    ui.panel(r.x, r.y, r.w, r.h, { accent: sel ? '#ff5a5f' : ready ? '#ffb85c' : hov ? '#6fe6ff' : undefined, solid: true });
    ui.text(`${i + 1}`, r.x + 4, r.y + 4, { font: 'small', color: sel ? '#ff5a5f' : '#7a849c' });
    ui.text(w.def.name.toUpperCase(), r.x + 11, r.y + 4, { font: 'small', color: w.powered ? '#f2f5fb' : '#5b6378', maxWidth: r.w - 13 });
    for (let p = 0; p < w.def.power; p++) ui.rect(r.x + r.w - 6 - p * 5, r.y + 13, 4, 2, w.powered ? SYS_COLOR.weapons : '#3a4058');
    const tall = r.h >= 50;
    const barY = tall ? r.y + 20 : r.y + 16;
    // charge bar with a hot tip
    const bw = r.w - 10;
    ui.rect(r.x + 5, barY, bw, 5, '#141a33');
    const fill = Math.round((bw * Math.min(w.charge, w.def.charge)) / w.def.charge);
    ui.rect(r.x + 5, barY, fill, 5, ready ? '#ffe2a8' : '#ff8a3d');
    if (fill > 0 && !ready) ui.rect(r.x + 5 + fill - 1, barY, 1, 5, '#fff4d6');
    if (ready && Math.sin(m.time * 6) > 0) ui.rect(r.x + 5, barY, bw, 1, '#ffffff', 0.6);
    let status = '';
    let col = '#7a849c';
    if (!w.powered) {
      status = 'NO POWER';
      col = '#ff5a5f';
    } else if (w.target) {
      status = `▶ ${SYSTEM_LABEL[w.target].toUpperCase()}`;
      col = '#ff5a5f';
    } else if (ready) {
      status = sel ? 'PICK A ROOM' : 'READY';
      col = Math.sin(m.time * 6) > 0 ? '#ffe2a8' : '#ffb85c';
    } else status = sel ? 'PICK A ROOM' : 'CHARGING';
    ui.text(status, r.x + 5, barY + 8, { font: 'small', color: col, maxWidth: r.w - 8 });
    if (tall) {
      const kindTxt = w.def.kind === 'missile' ? 'PIERCES SHIELD' : w.def.kind === 'ion' ? 'ION' : w.def.kind === 'beam' ? 'BEAM' : `${w.def.shots}x${w.def.damage} DMG`;
      ui.text(kindTxt, r.x + 5, barY + 17, { font: 'small', color: '#5b6378', maxWidth: r.w - 24 });
      if (w.auto) ui.text('AUTO', r.x + r.w - 4, barY + 17, { font: 'small', align: 'right', color: '#a6e07a' });
    }
  });
}

function drawButtons(ui: UI, L: Layout, m: HudModel): void {
  const s = m.b.player;
  const ready = canFlee(m.b);
  const j = L.jump;
  const jam = m.b.fleeJammed;
  const hovJ = ui.hover(j.x, j.y, j.w, j.h);
  ui.panel(j.x, j.y, j.w, j.h, { accent: ready ? (Math.sin(m.time * 6) > 0 ? '#c8f8ff' : '#2fb7d6') : hovJ ? '#2fb7d6' : undefined, solid: true });
  // drive ring
  const rcx = j.x + 10, rcy = j.y + 14;
  const segs = 10;
  const lit = jam ? 0 : Math.floor(s.flee * segs + 1e-6);
  ring(ui, rcx, rcy, 7, segs, -Math.PI / 2, Math.PI * 2, (i) => (jam ? '#5a1040' : i < lit ? (ready ? '#c8f8ff' : '#2fb7d6') : '#1b2140'), 2);
  ui.text('JUMP', j.x + 20, j.y + 5, { font: 'small', color: ready ? '#c8f8ff' : jam ? '#ff4fd8' : '#a9b4c9' });
  ui.text(jam ? 'JAMMED' : ready ? 'SHIFT' : `${Math.floor(s.flee * 100)}%`, j.x + 20, j.y + 15, { font: 'small', color: jam ? '#ff4fd8' : '#7a849c' });
  const a = L.auto;
  const on = s.weapons.length > 0 && s.weapons.every((w) => w.auto);
  const hovA = ui.hover(a.x, a.y, a.w, a.h);
  ui.panel(a.x, a.y, a.w, a.h, { accent: on ? '#a6e07a' : hovA ? '#6fe6ff' : undefined, solid: true });
  ui.rect(a.x + 5, a.y + 9, 7, 7, on ? '#a6e07a' : '#2a3150');
  ui.rect(a.x + 6, a.y + 10, 5, 5, on ? '#d8f7b0' : '#141a33');
  ui.text('AUTO', a.x + 16, a.y + 5, { font: 'small', color: on ? '#a6e07a' : '#a9b4c9' });
  ui.text(on ? 'ON  Q' : 'OFF Q', a.x + 16, a.y + 14, { font: 'small', color: on ? '#a6e07a' : '#5b6378' });
}

function drawPause(ui: UI, r: Rect, m: HudModel): void {
  const hov = ui.hover(r.x, r.y, r.w, r.h);
  ui.panel(r.x, r.y, r.w, r.h, { accent: m.paused ? '#ffb85c' : hov ? '#6fe6ff' : undefined, solid: true });
  const t = `${Math.floor(m.b.t / 60)}:${String(Math.floor(m.b.t % 60)).padStart(2, '0')}`;
  if (m.paused) {
    ui.rect(r.x + 6, r.y + 4, 1, 6, '#ffb85c');
    ui.rect(r.x + 7, r.y + 5, 1, 4, '#ffb85c');
    ui.rect(r.x + 8, r.y + 6, 1, 2, '#ffb85c');
  } else {
    ui.rect(r.x + 5, r.y + 4, 2, 6, '#d6dde9');
    ui.rect(r.x + 8, r.y + 4, 2, 6, '#d6dde9');
  }
  ui.text(t, r.x + r.w - 5, r.y + 4, { font: 'small', align: 'right', color: m.paused ? '#ffb85c' : '#d6dde9' });
}

function drawPopups(ui: UI, m: HudModel): void {
  for (const p of m.popups) {
    const a = Math.max(0, Math.min(1, 1.6 - p.t));
    const pop = p.t < 0.12 ? 1 + (0.12 - p.t) * 4 : 1;
    ui.text(p.text, p.x, p.y - p.t * 14 - (pop - 1) * 6, { font: pop > 1.2 ? 'body' : 'small', align: 'center', color: p.color, alpha: a, shadow: true });
  }
}

function drawBanner(ui: UI, L: Layout, bn: { text: string; t: number; color: string }): void {
  const a = Math.max(0, Math.min(1, bn.t < 0.2 ? bn.t / 0.2 : 2.6 - bn.t));
  if (a <= 0) return;
  const w = ui.measure(bn.text, 'body') + 24;
  const y = L.pause.y + L.pause.h + 30;
  ui.panel(L.w / 2 - w / 2, y, w, 17, { accent: bn.color, alpha: a, solid: true });
  ui.text(bn.text, L.w / 2, y + 4, { align: 'center', color: bn.color, alpha: a });
}

function drawHover(ui: UI, L: Layout, m: HudModel): void {
  const p = ui.input.pointer;
  if (!p.inside) return;
  const h = hitTest(L, m, p.x, p.y);
  if (!h) return;
  const b = m.b;
  let tip = '';
  if (h.kind === 'room') {
    const s = h.side === 'player' ? b.player : b.enemy;
    const r = s.rooms[h.sys];
    if (r.level <= 0) return;
    const see = h.side === 'player' || effPower(b.player, 'sensors') > 0;
    tip = `{c:${SYS_COLOR[h.sys]}}${SYSTEM_LABEL[h.sys]}{/c} ${capacity(r)}/${r.level}`;
    if (see) tip += `  power ${effPower(s, h.sys)}`;
    else tip += '  (no sensors)';
    if (r.damage > 0) tip += '  {c:red}damaged{/c}';
    if (r.ion > 0) tip += '  {c:cyan}ionized{/c}';
    if (m.selWeapon !== null && h.side === 'enemy') tip += '{br}Click to fire here';
    else if (m.selCrew !== null && h.side === 'player') tip += '{br}Click to send crew here';
    else if (h.side === 'enemy') tip += '{br}Pick a weapon (1-4), then click';
  } else if (h.kind === 'weapon') {
    const w = b.player.weapons[h.i];
    if (!w) return;
    tip = `{c:amber}${w.def.name}{/c}  ${w.def.power} power{br}${w.def.desc}`;
  } else if (h.kind === 'crew') {
    const c = b.player.crew.find((x) => x.id === h.id);
    if (!c) return;
    tip = `${c.name}  ${Math.ceil(c.hp)} hp{br}At ${SYSTEM_LABEL[c.dest]}. Click, then click a room on your ship.`;
  } else if (h.kind === 'power') {
    const r = b.player.rooms[h.sys];
    tip = `{c:${SYS_COLOR[h.sys]}}${SYSTEM_LABEL[h.sys]}{/c} ${r.power}/${capacity(r)}{br}Click: +1   Right-click: -1   (W/S){br}${SYS_HELP[h.sys]}`;
  } else return;
  const tx = Math.min(p.x + 10, L.w - 176);
  const ty = p.y > L.h - 110 ? p.y - 48 : p.y + 12;
  ui.tooltip(tip, tx, ty, 170);
}

const SYS_HELP: Readonly<Record<ShipSystemId, string>> = {
  shields: '2 bars = 1 shield layer.',
  engines: 'Dodge shots, charge the jump drive.',
  weapons: 'Feeds your weapons, left to right.',
  sensors: 'See inside the enemy. Better aim.',
  bay: 'Heals crew inside. 2 bars: repair drones.',
};

// ───────────────────────────── tutorial ─────────────────────────────
function tutorialRects(L: Layout, focus: TutorialCard['focus'] = null, textLines = 4): { panel: Rect; next: Rect; skip: Rect } {
  const w = Math.min(300, L.w - 16), h = 21 + textLines * 11 + 24;
  // console focus -> near the top; otherwise just above the console
  const atTop = focus !== 'pause';
  const consoleTop = Math.min(L.console.y, L.cards[0]?.y ?? L.console.y);
  const y = atTop ? 24 : Math.max(24, consoleTop - h - 6);
  const panel = { x: Math.round(L.w / 2 - w / 2), y: Math.round(y), w, h };
  return {
    panel,
    next: { x: panel.x + panel.w - 76, y: panel.y + h - 18, w: 70, h: 14 },
    skip: { x: panel.x + 6, y: panel.y + h - 18, w: 70, h: 14 },
  };
}

/** Line count of the tutorial text as last drawn (hit-testing has no UI handle to measure with). */
let lastTutLines = 4;
function tutorialLines(ui: UI, L: Layout, card: TutorialCard): number {
  lastTutLines = ui.layout(card.text, 'body', Math.min(300, L.w - 16) - 16).lines;
  return lastTutLines;
}

function union(rs: Rect[]): Rect | null {
  const v = rs.filter((r) => r !== OFF);
  if (!v.length) return null;
  const x0 = Math.min(...v.map((r) => r.x)), y0 = Math.min(...v.map((r) => r.y));
  const x1 = Math.max(...v.map((r) => r.x + r.w)), y1 = Math.max(...v.map((r) => r.y + r.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function focusRect(L: Layout, f: TutorialCard['focus']): Rect | null {
  switch (f) {
    case 'pause': return L.pause;
    case 'power': return union([...POWER_ORDER.map((k) => L.cols[k]), L.reactor]);
    case 'weapons': return union(L.cards);
    case 'status': return L.status.player === OFF ? null : L.status.player;
    case 'crew': return L.crew.length ? L.rail : null;
    case 'jump': return L.jump;
    case 'auto': return L.auto;
    default: return null;
  }
}

function drawTutorial(ui: UI, L: Layout, m: HudModel): void {
  const t = m.tutorial!;
  const f = focusRect(L, t.card.focus);
  if (f) {
    const pulse = 2 + Math.round(Math.sin(m.time * 6) * 1.5);
    ui.frame(f.x - pulse, f.y - pulse, f.w + pulse * 2, f.h + pulse * 2, '#ffe2a8');
    ui.frame(f.x - pulse - 1, f.y - pulse - 1, f.w + pulse * 2 + 2, f.h + pulse * 2 + 2, '#ffb85c', 0.5);
  }
  if (t.card.focus === 'weapons') {
    const e = union(SHIP_SYSTEMS.map((k) => L.rooms.enemy[k]));
    if (e) reticle(ui, { x: e.x - 4, y: e.y - 4, w: e.w + 8, h: e.h + 8 }, Math.sin(m.time * 6) > 0 ? '#ff5a5f' : '#ffb3b3');
  }
  const R = tutorialRects(L, t.card.focus, tutorialLines(ui, L, t.card));
  const p = R.panel;
  ui.panel(p.x, p.y, p.w, p.h, { accent: '#ffb85c', solid: true });
  ui.text(t.card.title, p.x + 8, p.y + 6, { color: '#ffb85c' });
  ui.text(`${t.index + 1}/${t.count}`, p.x + p.w - 8, p.y + 7, { font: 'small', align: 'right', color: '#7a849c' });
  ui.text(t.card.text, p.x + 8, p.y + 21, { maxWidth: p.w - 16 });
  const last = t.index === t.count - 1;
  ui.text(last ? 'BEGIN [SPACE] ▶' : 'NEXT [SPACE] ▶', R.next.x + R.next.w, R.next.y + 4, { font: 'small', align: 'right', color: Math.sin(m.time * 5) > -0.2 ? '#ffe2a8' : '#ffb85c' });
  ui.text('SKIP [X]', R.skip.x, R.skip.y + 4, { font: 'small', color: '#7a849c' });
}

// ───────────────────────────── end panel ─────────────────────────────
function drawEnd(ui: UI, L: Layout, e: EndInfo): void {
  const k = Math.min(1, e.t / 0.25);
  ui.rect(0, 0, L.w, L.h, '#05060b', 0.45 * k);
  const lines: { icon?: string; text: string; color?: string }[] = [];
  if (e.loot) {
    if (e.loot.scrap) lines.push({ icon: 'i_scrap', text: `+${e.loot.scrap} scrap`, color: '#ffe2a8' });
    if (e.loot.fuel) lines.push({ icon: 'i_fuel', text: `+${e.loot.fuel} fuel`, color: '#6fe6ff' });
    for (const [id, n] of Object.entries(e.loot.items)) {
      const def = ITEMS.find((x) => x.id === id);
      lines.push({ icon: def?.icon, text: `+${n} ${def?.name ?? id}` });
    }
    if (e.loot.crew) lines.push({ text: `{c:#a6e07a}${e.loot.crew.name}{/c}, a hushed robot, rebooted and joined your crew!` });
  }
  const w = Math.min(300, L.w - 16);
  const subLines = ui.layout(e.sub, 'body', w - 16).lines;
  const rows = lines.map((ln) => {
    const tw = w - (ln.icon ? 40 : 28);
    const n = ui.layout(ln.text, 'body', tw).lines;
    return { ...ln, tw, h: Math.max(ln.icon ? 17 : 0, n * 11 + 3) };
  });
  const listTop = 36 + subLines * 11 + 6;
  const h = listTop + rows.reduce((a, r) => a + r.h, 0) + 20;
  const x = Math.round(L.w / 2 - w / 2), y = Math.max(4, Math.round(L.h / 2 - h / 2 - 20 + (1 - k) * 10));
  ui.panel(x, y, w, h, { accent: e.color, solid: true, alpha: k });
  ui.text(e.title, L.w / 2, y + 8, { font: 'big', align: 'center', color: e.color, shadow: true, alpha: k });
  ui.text(e.sub, L.w / 2, y + 32, { align: 'center', maxWidth: w - 16, color: '#d6dde9', alpha: k });
  let ly = y + listTop;
  for (const ln of rows) {
    if (ln.icon) ui.icon(ln.icon, x + 12, ly, 1, k);
    ui.text(ln.text, x + (ln.icon ? 32 : 14), ly + (ln.icon ? 4 : 0), { color: ln.color ?? '#f2f5fb', alpha: k, maxWidth: ln.tw });
    ly += ln.h;
  }
  if (e.t > 0.6) ui.text('CONTINUE [SPACE] ▶', x + w - 8, y + h - 11, { font: 'small', align: 'right', color: Math.sin(e.t * 5) > -0.2 ? '#ffe2a8' : '#ffb85c' });
}

/** Unused-import guard for RAIL_RESERVE (the rail width must fit inside the view's reserve). */
export const RAIL_FITS = RAIL_CARD.w + 6 <= RAIL_RESERVE;
