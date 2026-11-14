// Raider ships (patchwork scavengers, side view, facing right): ship_raider_corvette, ship_raider_gunship.
// Rust-plate hulls with mismatched stolen panels (teal cruiser paint, grey, olive), bolted cargo containers,
// welded seams, smoky stacks, sloppy orange plumes and amber cockpit glass.

import type { SpriteSheet } from '../../contracts/art';
import { PAL, alpha, circle, ditherPick, getPixel, hash2, hline, line, plot, rect, setPixel, vline } from '../lib/index';
import { type Ctx, type Img, shiftDraw, mk, maskOf, ellipseMask, puff, glowPx, seamH, seamV, tintEllipse, shipSheet, RS } from './kit';

export const RUST = mk(['#3a1a12', '#5e2c1a', '#8a3f20', '#b25a2a', '#d4803d', '#eaa860'] as const);
const IRON = mk(['#14131a', '#2a2731', '#443f4c', '#665f68', '#8d8284', '#b3a69f'] as const);
const STOLEN = mk(['#0f2d33', '#1b4d52', '#2b7679', '#46a09b', '#7ccbbd', '#b6ebdc'] as const);
const DRAB = mk(['#1a210f', '#2f3a1c', '#556b2f', '#7f9446', '#a6b868', '#cbd896'] as const);
const ST = PAL.steel, AM = PAL.amber, OR = PAL.orange, RD = PAL.red, INK = PAL.ink;

function flame(c: Ctx, x0: number, y: number, len: number, half: number): void {
  for (let k = 0; k <= len; k++) {
    const x = x0 - k;
    if (x < 0) break;
    const h = Math.max(0, Math.round(half * (1 - k / (len + 1)) ** 0.75));
    for (let yy = y - h; yy <= y + h; yy++) {
      if (k > len - 2 && !ditherPick(x, yy, 0.45, 4)) continue;
      const t = Math.abs(yy - y) / Math.max(1, h), kk = k / len;
      const col = t < 0.25 && kk < 0.5 ? '#ffffff' : t < 0.5 && kk < 0.7 ? AM[4]! : t < 0.8 ? AM[3]! : OR[3]!;
      glowPx(c, x, yy, col, col === '#ffffff' ? AM[4]! : col);
    }
  }
}

/** Dark smoke puffs drifting up-left from (x, y): purely cosmetic, dithered, no glow. */
function smoke(img: Img, x: number, y: number, f: number): void {
  for (let k = 0; k < 5; k++) {
    const yy = y - k * 3 - (f % 2), xx = x - k - Math.round(Math.sin(k + f) * 1);
    const r = 1 + (k > 1 ? 1 : 0);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 0.5 && ditherPick(xx + i, yy + j, 0.9 - k * 0.15, 4)) plot(img, xx + i, yy + j, k < 2 ? IRON[2]! : IRON[1]!, 'empty');
  }
}

function rivets(img: Img, x0: number, x1: number, y: number, step: number, c: number | string): void {
  for (let x = x0; x <= x1; x += step) plot(img, x, y, c, 'clip');
}

// ================================================================ corvette

function corvetteBody(c: Ctx, f: number): void {
  const { img } = c;
  const W = 118, H = 54;
  smoke(img, 26, 9, f);
  // smokestacks on the back
  for (const x of [20, 28]) { rect(img, x, 8, 5, 10, IRON[2]!); vline(img, x, 8, 17, IRON[4]!); vline(img, x + 4, 8, 17, IRON[1]!); hline(img, x, x + 4, 8, IRON[5]!); hline(img, x, x + 4, 9, IRON[0]!); }
  // lashed cargo containers on top (teal, drab)
  const box = (x: number, y: number, w: number, h: number, r: readonly (string | number)[]): void => {
    rect(img, x, y, w, h, r[3]!);
    hline(img, x, x + w - 1, y, r[5]!); vline(img, x, y, y + h - 1, r[4]!);
    hline(img, x, x + w - 1, y + h - 1, r[1]!); vline(img, x + w - 1, y, y + h - 1, r[2]!);
    for (let k = 3; k < w - 2; k += 3) vline(img, x + k, y + 1, y + h - 2, r[2]!);
    vline(img, x + 2, y + 1, y + h - 2, r[4]!);
  };
  box(38, 6, 24, 11, STOLEN);
  box(64, 9, 16, 9, DRAB);
  box(46, 1, 14, 6, RUST);
  // cargo straps (dark) and a stencilled mark
  vline(img, 44, 6, 17, IRON[1]!); vline(img, 56, 6, 17, IRON[1]!); vline(img, 70, 9, 17, IRON[1]!);
  rect(img, 50, 10, 4, 3, STOLEN[5]!); plot(img, 51, 11, STOLEN[1]!); plot(img, 52, 11, STOLEN[1]!);
  // missile rack under the belly
  const rack = maskOf(W, H, [[58, 40], [90, 40], [92, 49], [60, 50]]);
  puff(img, rack, IRON, { depth: 3, bias: 0.0, top: 0.1 });
  for (let i = 0; i < 4; i++) { const x = 62 + i * 7; rect(img, x, 43, 5, 5, IRON[0]!); circle(img, x + 2, 45, 1.3, OR[3]!); plot(c.em, x + 2, 45, OR[2]!); hline(img, x, x + 4, 43, IRON[3]!); }
  // hull: blocky wedge of rust plate
  const hull = maskOf(W, H, [[16, 22], [26, 16], [88, 16], [104, 22], [112, 28], [104, 36], [88, 42], [26, 42], [16, 34]]);
  puff(img, hull, RUST, { depth: 9, bias: 0.04, top: 0.3 });
  // welded panels: stolen teal plate, grey plate, drab patch
  const patch = (pts: [number, number][], r: readonly (string | number)[], d = 3): void => {
    const m = maskOf(W, H, pts);
    puff(img, m, r as readonly string[], { depth: d, bias: 0.08, top: 0.25, dither: 0.15 });
  };
  patch([[30, 21], [50, 21], [50, 37], [30, 37]], STOLEN);
  patch([[58, 24], [76, 22], [78, 36], [58, 37]], IRON, 3);
  patch([[80, 19], [92, 19], [96, 26], [80, 26]], DRAB, 2.5);
  rivets(img, 32, 48, 23, 4, STOLEN[5]!); rivets(img, 32, 48, 35, 4, STOLEN[1]!);
  rivets(img, 60, 74, 25, 4, IRON[5]!);
  // weld seams: dotted dark-orange lines with bright sparks
  for (let y = 18; y <= 40; y += 2) { plot(img, 52, y, hash2(y, 1, 3) < 0.5 ? RUST[1]! : RUST[4]!, 'clip'); }
  for (let x = 20; x < 30; x += 2) plot(img, x, 28, RUST[1]!, 'clip');
  seamH(img, 18, 110, 30, RUST[1]!, RUST[4]!);
  // red scavenger chevrons along the lower hull
  for (let k = 0; k < 6; k++) { const x = 28 + k * 5; line(img, x, 40, x + 3, 37, RD[2]!, 'clip'); line(img, x + 1, 40, x + 4, 37, RD[3]!, 'clip'); }
  // dents and soot
  tintEllipse(img, 104, 32, 6, 5, -1, 5); tintEllipse(img, 20, 30, 6, 7, -2, 8);
  // cockpit: amber windscreen with frame bars
  rect(img, 94, 22, 14, 9, IRON[0]!);
  rect(img, 95, 23, 12, 7, AM[2]!); rect(img, 95, 23, 12, 3, AM[3]!); hline(img, 96, 106, 23, AM[4]!);
  rect(c.em, 95, 23, 12, 7, AM[3]!); hline(c.em, 96, 106, 23, AM[4]!);
  vline(img, 99, 22, 30, IRON[2]!); vline(img, 103, 22, 30, IRON[2]!);
  vline(c.em, 99, 22, 30, 0); vline(c.em, 103, 22, 30, 0);
  plot(img, 105, 25, '#fff3d6'); plot(img, 106, 25, '#fff3d6');
  // heavy laser: a long stolen mining barrel on top
  rect(img, 84, 11, 24, 4, IRON[2]!); hline(img, 84, 107, 11, IRON[5]!); hline(img, 84, 107, 14, IRON[0]!);
  rect(img, 104, 10, 6, 6, IRON[1]!); hline(img, 104, 109, 10, IRON[4]!);
  glowPx(c, 109, 12, RD[3]!, RD[3]!); glowPx(c, 109, 13, RD[2]!, RD[2]!);
  rect(img, 80, 13, 6, 5, RUST[2]!); hline(img, 80, 85, 13, RUST[4]!);
  // antenna with a tattered orange flag
  line(img, 70, 9, 70, 2, IRON[4]!);
  const fl = f % 2;
  for (let k = 0; k < 6; k++) { plot(img, 71 + k, 2 + (k % 2 ? fl : 1 - fl), RD[3]!); plot(img, 71 + k, 3 + (k % 2 ? fl : 1 - fl), RD[2]!); }
  // dangling chain
  for (let k = 0; k < 7; k++) plot(img, 40 + (k > 4 ? 1 : 0) + (f % 2 && k > 2 ? 1 : 0), 42 + k, k % 2 ? IRON[3]! : IRON[1]!, 'empty');
  // mismatched engines: big upper, small lower
  rect(img, 10, 18, 9, 9, IRON[2]!); hline(img, 10, 18, 18, IRON[5]!); hline(img, 10, 18, 26, IRON[0]!); vline(img, 10, 18, 26, IRON[4]!);
  rect(img, 8, 20, 3, 5, OR[2]!); rect(c.em, 8, 20, 3, 5, OR[2]!);
  rect(img, 12, 30, 7, 6, IRON[2]!); hline(img, 12, 18, 30, IRON[5]!); hline(img, 12, 18, 35, IRON[0]!);
  rect(img, 10, 31, 3, 4, OR[2]!); rect(c.em, 10, 31, 3, 4, OR[2]!);
  flame(c, 7, 22, [10, 7, 11, 8][f % 4]!, 3);
  flame(c, 9, 33, [7, 9, 6, 8][f % 4]!, 2);
  // nav lights
  if (f % 2 === 0) glowPx(c, 18, 21, RD[3]!, RD[3]!);
  glowPx(c, 100, 40, '#5fb34a', '#5fb34a');
  void alpha; void getPixel; void setPixel; void ellipseMask; void seamV; void RS;
}

export function corvetteShip(): SpriteSheet {
  return shipSheet('ship_raider_corvette', 120, 56, shiftDraw(corvetteBody, 4), { frames: 4, fps: 8, anchorX: 60, anchorY: 28 });
}

// ================================================================ gunship

function gunshipBody(c: Ctx, f: number): void {
  const { img } = c;
  const W = 142, H = 66;
  smoke(img, 22, 12, f);
  // slung cargo pod under the belly, chained
  const pod = maskOf(W, H, [[52, 52], [92, 52], [94, 60], [90, 63], [56, 63], [50, 60]]);
  puff(img, pod, DRAB, { depth: 4, bias: 0.0, top: 0.2 });
  for (let x = 58; x < 90; x += 4) vline(img, x, 53, 62, DRAB[1]!, 'clip');
  hline(img, 52, 92, 53, DRAB[5]!);
  rect(img, 70, 56, 8, 4, DRAB[0]!); rect(img, 71, 57, 6, 2, RD[2]!);
  line(img, 58, 47, 56, 53, IRON[3]!); line(img, 86, 47, 88, 53, IRON[3]!);
  // stacks
  for (const x of [16, 24, 32]) { rect(img, x, 9, 5, 10, IRON[2]!); vline(img, x, 9, 18, IRON[4]!); vline(img, x + 4, 9, 18, IRON[1]!); hline(img, x, x + 4, 9, IRON[5]!); hline(img, x, x + 4, 10, IRON[0]!); }
  // bridge tower
  const tower = maskOf(W, H, [[40, 17], [44, 6], [66, 6], [72, 18]]);
  puff(img, tower, IRON, { depth: 3, bias: 0.06, top: 0.25 });
  rect(img, 46, 9, 18, 5, IRON[0]!); rect(img, 47, 10, 16, 3, AM[2]!); hline(img, 48, 62, 10, AM[4]!); rect(c.em, 47, 10, 16, 3, AM[3]!);
  for (const x of [51, 56, 61]) { vline(img, x, 9, 13, IRON[2]!); vline(c.em, x, 9, 13, 0); }
  line(img, 56, 6, 56, 1, IRON[4]!); plot(img, 56, 1, RD[3]!); if (f % 2) plot(c.em, 56, 1, RD[3]!);
  // ventral twin burst-laser turret
  const vt = ellipseMask(W, H, 100, 52, 8, 5);
  puff(img, vt, IRON, { depth: 4, bias: -0.04, top: 0.1 });
  rect(img, 104, 52, 22, 2, IRON[3]!); rect(img, 104, 56, 22, 2, IRON[3]!); hline(img, 104, 125, 52, IRON[5]!); hline(img, 104, 125, 56, IRON[5]!); hline(img, 104, 125, 55, IRON[0]!);
  glowPx(c, 126, 52, RD[3]!, RD[3]!); glowPx(c, 126, 56, RD[3]!, RD[3]!);
  // main hull: armoured wedge, dark iron with rust
  const hull = maskOf(W, H, [[14, 28], [26, 18], [100, 16], [124, 26], [136, 34], [124, 44], [100, 52], [26, 50], [14, 40]]);
  puff(img, hull, IRON, { depth: 12, bias: 0.1, top: 0.3 });
  // rust-plate armour over the prow and flanks
  const arm = maskOf(W, H, [[84, 20], [118, 26], [130, 34], [118, 42], [84, 46]]);
  puff(img, arm, RUST, { depth: 4, bias: 0.04, top: 0.25 });
  const arm2 = maskOf(W, H, [[28, 22], [74, 20], [74, 30], [28, 32]]);
  puff(img, arm2, RUST, { depth: 3, bias: 0.0, top: 0.2 });
  const patch = maskOf(W, H, [[34, 36], [62, 36], [62, 46], [34, 47]]);
  puff(img, patch, STOLEN, { depth: 3, bias: 0.05, top: 0.2 });
  // warning chevron band (red on dark) along the lower hull
  for (let k = 0; k < 12; k++) { const x = 30 + k * 4; line(img, x, 48, x + 2, 45, RD[2]!, 'clip'); line(img, x + 1, 48, x + 3, 45, RD[3]!, 'clip'); }
  rivets(img, 30, 72, 22, 4, RUST[5]!); rivets(img, 36, 60, 38, 4, STOLEN[5]!); rivets(img, 88, 116, 28, 4, RUST[5]!);
  seamV(img, 78, 19, 47, IRON[0]!, IRON[4]!);
  seamH(img, 18, 120, 33, RUST[1]!, RUST[4]!, );
  for (let y = 22; y <= 44; y += 2) plot(img, 84, y, hash2(y, 4, 9) < 0.5 ? RUST[1]! : RUST[5]!, 'clip');
  tintEllipse(img, 110, 34, 8, 7, -1, 6); tintEllipse(img, 24, 36, 8, 8, -2, 2);
  // hangar mouth on the belly (dim amber)
  rect(img, 40, 48, 12, 3, IRON[0]!); rect(img, 41, 49, 10, 2, AM[1]!); rect(c.em, 41, 49, 10, 2, AM[1]!);
  // prow viewport: thin amber slit
  rect(img, 118, 30, 12, 4, IRON[0]!); hline(img, 119, 129, 31, AM[3]!); hline(img, 119, 129, 32, AM[2]!); hline(c.em, 119, 129, 31, AM[3]!); hline(c.em, 120, 128, 32, AM[2]!);
  // dorsal twin burst lasers, long barrels
  const dt = ellipseMask(W, H, 88, 17, 9, 5);
  puff(img, dt, IRON, { depth: 4, bias: 0.04, top: 0.3 });
  rect(img, 92, 12, 30, 2, IRON[3]!); rect(img, 92, 16, 30, 2, IRON[3]!); hline(img, 92, 121, 12, IRON[5]!); hline(img, 92, 121, 16, IRON[5]!); hline(img, 92, 121, 15, IRON[0]!);
  rect(img, 120, 11, 3, 4, IRON[0]!); rect(img, 120, 15, 3, 4, IRON[0]!);
  glowPx(c, 122, 12, RD[3]!, RD[3]!); glowPx(c, 122, 16, RD[3]!, RD[3]!);
  // missile pods on stub wings
  for (const [x, y] of [[108, 42]] as const) {
    const wing = maskOf(W, H, [[x, y + 8], [x + 24, y + 8], [x + 22, y + 14], [x + 2, y + 14]]);
    puff(img, wing, RUST, { depth: 2, top: 0.2 });
    rect(img, x + 2, y + 2, 18, 6, IRON[1]!); hline(img, x + 2, x + 19, y + 2, IRON[4]!);
    for (let i = 0; i < 3; i++) { circle(img, x + 5 + i * 6, y + 5, 1.5, OR[3]!); plot(c.em, x + 5 + i * 6, y + 5, OR[2]!); }
  }
  // three aft engines, uneven nozzles
  const eng: [number, number, number][] = [[24, 7, 6], [34, 8, 7], [44, 7, 6]];
  eng.forEach(([y, w, h], i) => {
    const ey = 17 + i * 11;
    rect(img, 10, ey, w + 4, h + 2, IRON[2]!); hline(img, 10, 10 + w + 3, ey, IRON[5]!); hline(img, 10, 10 + w + 3, ey + h + 1, IRON[0]!); vline(img, 10, ey, ey + h + 1, IRON[4]!);
    rect(img, 8, ey + 2, 3, h - 2, OR[2]!); rect(c.em, 8, ey + 2, 3, h - 2, OR[2]!);
    flame(c, 7, ey + 1 + Math.floor(h / 2), [11, 8, 12, 9][(f + i) % 4]!, 3);
    void y;
  });
  if (f % 2 === 0) glowPx(c, 14, 29, RD[3]!, RD[3]!);
  void alpha; void getPixel; void setPixel; void RS;
}

export function gunshipShip(): SpriteSheet {
  return shipSheet('ship_raider_gunship', 144, 68, shiftDraw(gunshipBody, 5), { frames: 4, fps: 8, anchorX: 72, anchorY: 34 });
}
