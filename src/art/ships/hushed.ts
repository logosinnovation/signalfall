// Hushed warships (side view, facing right; the engine mirrors enemies): ship_hushed_drone, ship_hushed_picket.
// Drained grey-violet shells, near-black violet joints, magenta optics and plumes, scanline-jitter static frames.

import type { SpriteSheet } from '../../contracts/art';
import { PAL, alpha, circle, ellipse, ellipseOutline, getPixel, hline, line, plot, polygon, rect, setPixel, vline, ditherPick } from '../lib/index';
import { type Ctx, shiftDraw, mk, maskOf, ellipseMask, puff, glowPx, seamH, seamV, tintEllipse, shipSheet, jitterRows, RS } from './kit';

export const HUSH = mk(['#1a1422', '#2f2639', '#463b53', '#62566f', '#857a91', '#aaa2b6'] as const);
const JOINT = mk(['#0c0912', '#17121f', '#251d30', '#3c3249'] as const);
const MG = PAL.magenta;

function hushPlume(c: Ctx, x0: number, y: number, len: number, half: number, f: number): void {
  for (let k = 0; k <= len; k++) {
    const x = x0 - k;
    if (x < 0) break;
    const h = Math.max(0, Math.round(half * (1 - k / (len + 1)) ** 0.9));
    for (let yy = y - h; yy <= y + h; yy++) {
      if (k > len - 2 && !ditherPick(x, yy, 0.4, 4)) continue;
      const t = Math.abs(yy - y) / Math.max(1, h);
      const col = t < 0.3 ? MG[4]! : t < 0.7 ? MG[3]! : MG[2]!;
      glowPx(c, x, yy, col, k > len / 2 ? MG[2]! : MG[3]!);
    }
  }
  void f;
}

/** Optic: ringed magenta lens. r = lens radius; hot = flare frame. */
function optic(c: Ctx, cx: number, cy: number, r: number, hot: boolean): void {
  circle(c.img, cx, cy, r + 1.6, JOINT[1]!);
  circle(c.img, cx, cy, r + 0.6, JOINT[3]!);
  circle(c.img, cx, cy, r, MG[2]!);
  circle(c.em, cx, cy, r, MG[2]!);
  circle(c.img, cx, cy, Math.max(0.6, r - 1.4), MG[3]!);
  circle(c.em, cx, cy, Math.max(0.6, r - 1.4), MG[3]!);
  const hr = hot ? r - 2.2 : r - 3;
  if (hr > 0.4) { circle(c.img, cx, cy, hr, MG[4]!); circle(c.em, cx, cy, hr, '#ffffff'); }
  glowPx(c, cx, cy, '#ffffff', '#ffffff');
  plot(c.img, cx - 1, cy - r - 1, HUSH[4]!);
}

// ================================================================ drone

function droneBody(c: Ctx, f: number): void {
  const { img } = c;
  const W = 78, H = 46;
  // rear stabiliser fins
  const fin1 = maskOf(W, H, [[10, 15], [16, 4], [28, 6], [26, 15]]);
  puff(img, fin1, HUSH, { depth: 2.5, top: 0.2 });
  const fin2 = maskOf(W, H, [[12, 33], [18, 42], [30, 40], [27, 32]]);
  puff(img, fin2, HUSH, { depth: 2.5, bias: -0.1 });
  seamV(img, 22, 7, 13, JOINT[1]!, HUSH[4]!);
  // dish mast and survey dish on top
  vline(img, 36, 7, 12, HUSH[2]!); vline(img, 37, 7, 12, HUSH[1]!);
  const dish = ellipseMask(W, H, 37, 5, 9, 3.2);
  puff(img, dish, HUSH, { depth: 3, bias: 0.05, top: 0.3 });
  hline(img, 30, 44, 6, JOINT[1]!);
  glowPx(c, 37, 3, MG[3]!, MG[3]!);
  // dangling sensor pod and cables under the belly
  const pod = maskOf(W, H, [[30, 34], [48, 34], [46, 41], [32, 41]]);
  puff(img, pod, HUSH, { depth: 2.5, bias: -0.08 });
  for (let k = 0; k < 4; k++) plot(img, 34 + k * 3, 37, JOINT[1]!);
  const sw = f % 2;
  for (let k = 0; k < 9; k++) plot(img, 20 + k, 31 + Math.round(Math.sin(k * 0.9 + sw) * 1.4 + 3), JOINT[2]!);
  plot(img, 28, 40, MG[2]!);
  // gun under the nose
  rect(img, 56, 31, 14, 3, JOINT[2]!); hline(img, 56, 69, 31, HUSH[4]!); hline(img, 56, 69, 33, JOINT[0]!);
  rect(img, 69, 30, 3, 5, JOINT[1]!);
  glowPx(c, 71, 32, MG[3]!, MG[3]!);
  // main shell
  const shell = ellipseMask(W, H, 37, 23, 26, 15);
  puff(img, shell, HUSH, { depth: 11, bias: 0.12, top: 0.32 });
  // panel seams
  seamH(img, 18, 56, 16, JOINT[1]!, HUSH[4]!);
  seamH(img, 14, 62, 29, JOINT[1]!, HUSH[3]!);
  seamV(img, 34, 17, 28, JOINT[1]!, HUSH[4]!);
  seamV(img, 22, 20, 28, JOINT[1]!, HUSH[4]!);
  // a drained cracked panel and scorch
  line(img, 44, 14, 47, 20, JOINT[0]!); line(img, 47, 20, 45, 24, JOINT[0]!);
  plot(img, 45, 14, HUSH[5]!); plot(img, 48, 20, HUSH[5]!);
  tintEllipse(img, 26, 25, 7, 5, -1, 4);
  // rivet row
  for (let x = 20; x < 54; x += 5) plot(img, x, 21, HUSH[5]!);
  // nose optic housing and lens
  const nose = ellipseMask(W, H, 58, 23, 9, 10);
  puff(img, nose, HUSH, { depth: 4, bias: -0.05, top: 0.1 });
  ellipseOutline(img, 58, 23, 9, 10, JOINT[1]!, 'clip');
  optic(c, 59, 23, 5, f === 2);
  // rear thruster block + magenta plume
  rect(img, 8, 18, 5, 4, JOINT[1]!); rect(img, 8, 25, 5, 4, JOINT[1]!);
  hline(img, 8, 12, 18, HUSH[3]!); hline(img, 8, 12, 25, HUSH[3]!);
  rect(img, 6, 19, 2, 2, MG[2]!); rect(c.em, 6, 19, 2, 2, MG[2]!);
  rect(img, 6, 26, 2, 2, MG[2]!); rect(c.em, 6, 26, 2, 2, MG[2]!);
  const len = [7, 5, 8, 4][f % 4]!;
  hushPlume(c, 5, 20, len + 1, 2, f);
  hushPlume(c, 5, 27, len + 2, 2, f);
}

export function droneShip(): SpriteSheet {
  return shipSheet('ship_hushed_drone', 80, 48, shiftDraw(droneBody, 5), {
    frames: 4, fps: 6, anchorX: 40, anchorY: 24,
    post: (img, em, f) => { if (f === 3) jitterRows(img, em, 14, 34, 3, 2, 1); if (f === 1) jitterRows(img, em, 20, 26, 2, -1, 0); },
  });
}

// ================================================================ picket

function picketBody(c: Ctx, f: number): void {
  const { img } = c;
  const W = 110, H = 50, CYY = 25;
  // ventral fin and dorsal fin (swept)
  const dfin = maskOf(W, H, [[26, 20], [40, 3], [64, 3], [70, 20]]);
  puff(img, dfin, HUSH, { depth: 3, bias: 0.1, top: 0.25 });
  const vfin = maskOf(W, H, [[34, 30], [46, 46], [70, 46], [68, 30]]);
  puff(img, vfin, HUSH, { depth: 3, bias: -0.12, top: 0.1 });
  seamH(img, 44, 62, 8, JOINT[1]!, HUSH[4]!);
  seamH(img, 50, 66, 40, JOINT[1]!, HUSH[3]!);
  for (let k = 0; k < 4; k++) { plot(img, 46 + k * 5, 5, MG[1]!); plot(c.em, 46 + k * 5, 5, MG[1]!); }
  // long dorsal ion cannon
  rect(img, 70, 12, 28, 4, JOINT[2]!); hline(img, 70, 97, 12, HUSH[4]!); hline(img, 70, 97, 15, JOINT[0]!);
  rect(img, 94, 11, 6, 6, JOINT[1]!); hline(img, 94, 99, 11, HUSH[3]!);
  glowPx(c, 99, 13, MG[4]!, MG[4]!); glowPx(c, 99, 14, MG[3]!, MG[3]!);
  // main spindle hull
  const hull = maskOf(W, H, [[18, 22], [34, 18], [84, 18], [100, 22], [104, 25], [100, 28], [84, 32], [34, 32], [18, 28]]);
  puff(img, hull, HUSH, { depth: 7, bias: 0.12, top: 0.3 });
  seamV(img, 40, 19, 30, JOINT[1]!, HUSH[4]!); seamV(img, 62, 19, 30, JOINT[1]!, HUSH[4]!); seamV(img, 80, 19, 30, JOINT[1]!, HUSH[4]!);
  seamH(img, 22, 98, 26, JOINT[1]!, HUSH[3]!);
  // hush ring: a dashed magenta hoop round the waist (front arc over the hull)
  for (let a = -90; a <= 90; a += 12) {
    const y = Math.round(CYY + Math.sin((a * Math.PI) / 180) * 17), x = Math.round(54 + Math.cos((a * Math.PI) / 180) * 3);
    if ((a / 12) % 2 === 0) { glowPx(c, x, y, MG[3]!, MG[2]!); }
  }
  for (let a = -90; a <= 90; a += 12) {
    const y = Math.round(CYY + Math.sin((a * Math.PI) / 180) * 17), x = Math.round(54 + Math.cos((a * Math.PI) / 180) * 3);
    if (Math.abs((a / 12) % 2) === 1) plot(img, x, y, MG[1]!);
  }
  // hammerhead prow with three optics
  const prow = maskOf(W, H, [[90, 12], [102, 10], [106, 14], [106, 36], [102, 40], [90, 38]]);
  puff(img, prow, HUSH, { depth: 3.5, bias: -0.04, top: 0.15 });
  vline(img, 93, 13, 37, JOINT[1]!);
  for (const y of [17, 25, 33]) optic(c, 100, y, y === 25 ? 3 : 2, f === 2);
  // ventral drained cannon
  rect(img, 62, 33, 26, 3, JOINT[2]!); hline(img, 62, 87, 33, HUSH[3]!);
  rect(img, 86, 32, 4, 5, JOINT[1]!); glowPx(c, 89, 34, MG[3]!, MG[3]!);
  // rear nozzle fan and plumes
  for (const y of [18, 25, 32]) {
    rect(img, 12, y - 2, 8, 5, JOINT[1]!); hline(img, 12, 19, y - 2, HUSH[3]!); hline(img, 12, 19, y + 2, JOINT[0]!);
    rect(img, 10, y - 1, 2, 3, MG[2]!); rect(c.em, 10, y - 1, 2, 3, MG[3]!);
  }
  const len = [8, 5, 9, 6][f % 4]!;
  hushPlume(c, 9, 18, len - 1, 2, f);
  hushPlume(c, 9, 25, len + 2, 3, f);
  hushPlume(c, 9, 32, len - 1, 2, f);
  // antenna array aft and a hanging cable
  line(img, 30, 18, 24, 8, HUSH[3]!); plot(img, 24, 7, MG[3]!); plot(c.em, 24, 7, MG[3]!);
  for (let k = 0; k < 8; k++) plot(img, 74 + k, 33 + 2 + Math.round(Math.sin(k * 0.8 + (f % 2)) * 1.2), JOINT[2]!);
  tintEllipse(img, 70, 25, 10, 5, -1, 9);
  void RS; void alpha; void getPixel; void setPixel; void polygon; void ellipse;
}

export function picketShip(): SpriteSheet {
  return shipSheet('ship_hushed_picket', 112, 52, shiftDraw(picketBody, 3), {
    frames: 4, fps: 6, anchorX: 56, anchorY: 26,
    post: (img, em, f) => { if (f === 3) jitterRows(img, em, 8, 44, 3, 2, 1); if (f === 1) jitterRows(img, em, 22, 30, 2, -1, 0); },
  });
}
