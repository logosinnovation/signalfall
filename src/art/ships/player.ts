// ship_player: the Galactic Cruiser Series 3 in combat trim (160x64, side view, facing right).
// Same cream hull, teal livery and brass pin-stripe as prop_cruiser, plus a dorsal twin turret, a ventral
// missile pod, a shield-emitter dish on the keel and a big brass-collared nacelle with a flickering plume.
// ship_player_damaged adds scorching, a breach and venting sparks; ship_player_damage_overlay is the damage alone.

import type { SpriteSheet } from '../../contracts/art';
import {
  PAL, alpha, blit, createImage, getPixel, hash2, hline, line, circle, plot, polygon, rect, setPixel, shadeSphere, vline,
  ditherPick, autoOutline, buildSheet,
} from '../lib/index';
import { type Ctx, type Img, RS, mk, maskOf, ellipseMask, puff, glowPx, glowRect, seamH, seamV, tintEllipse, shipSheet } from './kit';

export const CREAM = mk(['#6f6252', '#a08f78', '#cfbfa4', '#e8dcc4', '#f6eeda', '#fffaee'] as const);
export const TEAL = mk(['#16314a', '#1f4a62', '#2c647a', '#3d8190', '#5ca2a6', '#86c4be'] as const);
const GLASS = mk(['#1f5a78', '#2f86a6', '#5fb4cc', '#9adbe6', '#d8f6fa'] as const);
const ST = PAL.steel, CY = PAL.cyan, AM = PAL.amber, RD = PAL.red, OR = PAL.orange, INK = PAL.ink;
const W = 160, H = 64;
const CW = W - 2, CH = H - 2;
const HUL_Y = 31;

// ---------------------------------------------------------------- engine plume

function plume(c: Ctx, f: number): void {
  const len = [8, 6, 8, 7][f % 4]!;
  const x0 = 8;
  // outer blue body, tapering to the left, with a dithered tip
  for (let k = 0; k <= len; k++) {
    const x = x0 - k;
    if (x < 0) break;
    const half = Math.max(0, Math.round(6 * (1 - k / (len + 1)) ** 0.8 * (1 + 0.18 * Math.sin(k * 1.3 + f))));
    for (let y = HUL_Y - half; y <= HUL_Y + half; y++) {
      const t = Math.abs(y - HUL_Y) / Math.max(1, half);
      const tip = k > len - 3 && !ditherPick(x, y, 0.35 + (len - k) * 0.2, 4);
      if (tip) continue;
      const colr = t < 0.34 ? '#ffffff' : t < 0.62 ? CY[4]! : t < 0.85 ? CY[3]! : CY[2]!;
      glowPx(c, x, y, colr, colr);
    }
  }
}

// ---------------------------------------------------------------- hull

function body(c: Ctx, f: number, damage: boolean): void {
  const { img, em } = c;
  const mid = (a: number, b: number): number => Math.round((a + b) / 2);

  // dorsal fin with comms mast
  const fin = maskOf(CW, CH, [[46, 20], [52, 5], [72, 5], [76, 16]]);
  puff(img, fin, TEAL, { depth: 3, bias: 0.12, top: 0.2 });
  line(img, 53, 6, 74, 6, TEAL[5]!);
  hline(img, 58, 70, 10, TEAL[1]!); hline(img, 58, 70, 11, TEAL[4]!);
  vline(img, 63, 1, 5, ST[4]!); plot(img, 63, 1, RD[3]!);
  if (f % 2 === 0) plot(em, 63, 1, RD[3]!);
  // brass emblem on the fin
  circle(img, 66, 8, 1.2, AM[3]!); plot(img, 65, 7, AM[4]!);

  // keel pod (underneath) with a shield-emitter dish
  const keel = maskOf(CW, CH, [[56, 44], [108, 44], [102, 57], [64, 57]]);
  puff(img, keel, TEAL, { depth: 4, bias: -0.02, top: 0.1 });
  hline(img, 66, 100, 46, TEAL[4]!);
  for (const x of [72, 82, 92]) seamV(img, x, 47, 54, TEAL[0]!, TEAL[3]!);
  // emitter dish: dark bowl, cyan rim, glow
  rect(img, 78, 56, 10, 2, ST[1]!);
  for (let i = 0; i < 6; i++) { glowPx(c, 80 + i, 57, i % 2 ? CY[3]! : CY[4]!, CY[3]!); }
  plot(img, 78, 57, ST[3]!); plot(img, 89, 57, ST[0]!);

  // ventral missile pod forward
  const pod = maskOf(CW, CH, [[112, 43], [140, 40], [142, 48], [116, 50]]);
  puff(img, pod, ST, { depth: 3, bias: 0.05, top: 0.1 });
  for (let i = 0; i < 3; i++) {
    const x = 118 + i * 7;
    rect(img, x, 44, 4, 4, ST[0]!); hline(img, x, x + 3, 44, INK[1]!);
    glowPx(c, x + 1, 46, AM[3]!, AM[3]!); glowPx(c, x + 2, 46, AM[2]!, AM[2]!);
  }
  hline(img, 113, 141, 49, ST[0]!);

  // rear engine nacelle: tapered cylinder, brass collars, cyan core
  const nac = maskOf(CW, CH, [[9, 22], [28, 18], [40, 22], [40, 40], [28, 44], [9, 40]]);
  puff(img, nac, ST, { depth: 6, bias: 0.08, top: 0.25 });
  // collars
  for (const x of [13, 19, 25]) {
    for (let y = 20; y <= 42; y++) {
      const p = getPixel(img, x, y);
      if (alpha(p) === 0) continue;
      const t = (y - 19) / 23;
      setPixel(img, x, y, t < 0.3 ? AM[4]! : t < 0.62 ? AM[3]! : AM[1]!);
      setPixel(img, x + 1, y, t < 0.3 ? AM[3]! : t < 0.62 ? AM[2]! : AM[0]!);
    }
  }
  // nozzle ring
  rect(img, 7, 24, 3, 14, ST[0]!); vline(img, 9, 24, 37, ST[2]!); plot(img, 7, 24, ST[1]!);
  rect(img, 7, 26, 3, 10, CY[2]!); rect(em, 7, 26, 3, 10, CY[2]!);
  vline(img, 7, 28, 33, CY[4]!); vline(em, 7, 28, 33, CY[4]!);
  // heat-vent slits on top of the nacelle
  for (let k = 0; k < 4; k++) { hline(img, 30 + k * 2 > 37 ? 37 : 30 + k * 2, 38, 20 + k, ST[1]!, 'clip'); }

  // main hull
  const hullPts: [number, number][] = [[32, 26], [46, 18], [82, 13], [118, 16], [140, 24], [148, 30], [140, 38], [114, 45], [78, 48], [44, 44], [32, 38]];
  const hull = maskOf(CW, CH, hullPts);
  puff(img, hull, CREAM, { depth: 15, bias: 0.12, top: 0.38, gain: 1.1 });
  // panel seams
  for (const x of [52, 76, 100]) { seamV(img, x, 17, 29, CREAM[1]!, CREAM[4]!); }
  seamH(img, 40, 130, 20, CREAM[1]!, CREAM[4]!);

  // teal livery band with brass pin-stripe, clipped to the hull
  for (let x = 32; x < 148; x++) {
    for (let y = 30; y <= 37; y++) {
      if (alpha(getPixel(hull, x, y)) === 0) continue;
      const k = y - 30;
      setPixel(img, x, y, k === 0 ? TEAL[5]! : k < 4 ? TEAL[3]! : k < 6 ? TEAL[2]! : TEAL[1]!);
    }
    if (alpha(getPixel(hull, x, 38)) > 0) setPixel(img, x, 38, AM[3]!);
    if (alpha(getPixel(hull, x, 39)) > 0 && x > 36) setPixel(img, x, 39, AM[1]!);
  }
  // registry mark and hatch on the band
  rect(img, 96, 41, 11, 5, TEAL[0]!); rect(img, 97, 42, 9, 3, TEAL[2]!); hline(img, 97, 105, 42, TEAL[4]!);
  for (let i = 0; i < 4; i++) plot(img, 99 + i * 2, 44, AM[3]!);
  // belly shadow
  for (let x = 40; x < 130; x++) { const p = getPixel(img, x, 44); if (alpha(p) && getPixel(hull, x, 44)) setPixel(img, x, 44, RS.step(p, -1)); }

  // portholes on the upper deck (warm, emissive), arranged in two rows
  for (let x = 48; x < 112; x += 6) {
    for (const y of [22, 26]) {
      const on = (x * 7 + y * 3 + (f >> 1)) % 11 !== 0;
      const lit = on ? AM[3]! : AM[1]!;
      rect(img, x, y, 4, 3, lit);
      hline(img, x, x + 3, y, on ? AM[4]! : AM[2]!);
      hline(img, x, x + 3, y + 3, CREAM[0]!);
      if (on) { rect(em, x, y, 4, 3, AM[3]!); hline(em, x, x + 3, y, AM[4]!); }
    }
  }

  // forward observation dome: glass shell over a warm lit lounge
  shadeSphere(img, 126, 20, 11, 7, GLASS, { minIndex: 0, ambient: 0.35 });
  rect(img, 120, 21, 12, 3, AM[2]!); rect(img, 121, 21, 10, 2, AM[3]!); hline(img, 122, 129, 21, AM[4]!);
  rect(em, 120, 21, 12, 3, AM[3]!);
  for (let k = 0; k < 5; k++) plot(img, 119 + k, 15 + (k > 2 ? 1 : 0), '#ffffff');
  plot(img, 122, 19, '#dff6ff'); plot(img, 121, 20, '#dff6ff');
  vline(img, 126, 14, 20, CREAM[1]!, 'clip');

  // bridge visor slit at the nose with a cyan glow, sensor mast beyond
  rect(img, 138, 27, 8, 3, INK[1]!); hline(img, 139, 145, 28, CY[3]!); hline(img, 139, 145, 29, CY[1]!);
  hline(em, 139, 145, 28, CY[3]!); hline(em, 140, 144, 29, CY[2]!);
  line(img, 147, 31, 156, 31, ST[3]!); line(img, 148, 32, 154, 32, ST[1]!);
  glowPx(c, 156, 31, CY[4]!, CY[4]!); if (f % 2) glowPx(c, 156, 30, CY[3]!, CY[3]!);

  // dorsal twin turret
  const tur = ellipseMask(CW, CH, 107, 15, 8, 5);
  puff(img, tur, ST, { depth: 4, bias: 0.08, top: 0.3 });
  hline(img, 101, 113, 17, ST[0]!);
  rect(img, 113, 11, 11, 2, ST[2]!); rect(img, 113, 14, 11, 2, ST[2]!);
  hline(img, 113, 123, 11, ST[5]!); hline(img, 113, 123, 14, ST[4]!); hline(img, 113, 123, 13, ST[0]!); hline(img, 113, 123, 16, ST[0]!);
  rect(img, 123, 11, 2, 2, ST[0]!); rect(img, 123, 14, 2, 2, ST[0]!);
  glowPx(c, 124, 11, OR[3]!, OR[3]!); glowPx(c, 124, 14, OR[3]!, OR[3]!);
  circle(img, 107, 14, 1.2, CY[3]!); plot(em, 107, 14, CY[3]!);

  // running lights: green tail-top, red nose-low
  glowPx(c, 36, 41, '#5fb34a', '#5fb34a');
  if (f % 2 === 0) glowPx(c, 146, 36, RD[3]!, RD[3]!);

  if (damage) damageLayer(c, f);
  void mid;
}

// ---------------------------------------------------------------- damage

/** Scorch marks, a breach with fire glow, torn plating and venting sparks. Draws over the finished ship. */
function damageLayer(c: Ctx, f: number): void {
  const { img, em } = c;
  tintEllipse(img, 70, 33, 22, 12, -2, 3);
  tintEllipse(img, 128, 30, 12, 9, -2, 5);
  tintEllipse(img, 24, 28, 9, 9, -2, 7);
  // breach on the upper deck: jagged dark hole, charred rim, orange glow
  const hole: [number, number][] = [[84, 20], [89, 19], [92, 23], [95, 22], [94, 27], [89, 29], [85, 26], [82, 24]];
  polygon(img, [[82, 18], [90, 17], [94, 21], [97, 21], [97, 28], [90, 31], [84, 28], [80, 24]], INK[2]!);
  polygon(img, hole, INK[0]!);
  for (const [x, y] of [[85, 25], [88, 27], [91, 25], [90, 22]] as const) { glowPx(c, x, y, OR[2]!, OR[2]!); }
  glowPx(c, 88, 26, AM[3]!, AM[3]!);
  if (f % 2) { glowPx(c, 91, 24, AM[4]!, AM[4]!); glowPx(c, 86, 24, OR[3]!, OR[3]!); }
  // torn plate hanging off the hull
  polygon(img, [[96, 29], [101, 30], [103, 35], [98, 33]], CREAM[1]!);
  line(img, 96, 29, 101, 30, CREAM[3]!);
  // dead windows near the breach
  for (const x of [78, 96]) { rect(img, x, 26, 4, 3, INK[2]!); rect(em, x, 26, 4, 3, 0); }
  // nacelle fire: orange flicker on the casing
  glowPx(c, 22, 19 + (f % 2), OR[3]!, OR[3]!); glowPx(c, 23, 18, AM[3]!, AM[3]!);
  // sparks drifting up
  const sx = [[88, 15], [91, 12], [86, 13], [92, 16]];
  for (let k = 0; k < 3; k++) {
    const [bx, by] = sx[(k + f) % 4]!;
    glowPx(c, bx + (hash2(k, f, 11) < 0.5 ? 0 : 1), by - ((f + k) % 3), AM[4]!, AM[4]!);
  }
  // smoke trail wisps (dark, behind)
  for (let k = 0; k < 5; k++) { plot(img, 90 + k * 2 + (f % 2), 10 - k, INK[3]!, 'empty'); }
}

// ---------------------------------------------------------------- sheets

function draw(damage: boolean): (c: Ctx, f: number) => void {
  return (c, f) => {
    body(c, f, damage);
    plume(c, f);
  };
}

export function playerShip(): SpriteSheet {
  return shipSheet('ship_player', W, H, draw(false), { frames: 4, fps: 8, anchorX: 80, anchorY: 32 });
}

export function playerShipDamaged(): SpriteSheet {
  return shipSheet('ship_player_damaged', W, H, draw(true), { frames: 4, fps: 8, anchorX: 80, anchorY: 32 });
}

/** The damage alone (scorch, breach, sparks) on transparent pixels: composite over ship_player for finer states. */
export function playerDamageOverlay(): SpriteSheet {
  const frames: Img[] = [], ems: Img[] = [];
  for (let f = 0; f < 4; f++) {
    const base: Ctx = { img: createImage(CW, CH), em: createImage(CW, CH) };
    body(base, f, false); plume(base, f);
    const dmg: Ctx = { img: createImage(CW, CH), em: createImage(CW, CH) };
    body(dmg, f, true); plume(dmg, f);
    const img = createImage(W, H), em = createImage(W, H);
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      const a = getPixel(base.img, x, y), b = getPixel(dmg.img, x, y);
      if (alpha(b) > 0 && a !== b) { setPixel(img, x + 1, y + 1, b); const e = getPixel(dmg.em, x, y); if (alpha(e) > 0) setPixel(em, x + 1, y + 1, e); }
    }
    frames.push(img); ems.push(em);
  }
  void autoOutline; void blit; void ellipseMask; void glowRect; void seamH;
  return buildSheet('ship_player_damage_overlay', { idle_down: { frames, emissive: ems, fps: 8, loop: true } }, { anchorX: 80, anchorY: 32 });
}
