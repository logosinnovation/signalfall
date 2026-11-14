// Ancient ships (side view, facing right): ship_seeder_sentinel and ship_warden_ark.
// The Seeders built to protect life, so their craft are elegant: ivory shells, gold filigree, cyan light and a
// shield halo. The Warden's ark is a lattice of pale struts around a dark keel, one vast magenta iris at the prow.

import type { SpriteSheet } from '../../contracts/art';
import { PAL, circle, ditherPick, ellipse, getPixel, hash2, hline, line, plot, rect, setPixel, vline, alpha } from '../lib/index';
import { type Ctx, type Img, mk, maskOf, ellipseMask, puff, glowPx, seamV, tintEllipse, shipSheet } from './kit';

const IVORY = mk(['#4f4636', '#8a7d62', '#bdb092', '#e2d8bd', '#faf4e2', '#fffdf4'] as const);
const GOLD = mk(['#5e3f12', '#9a6a1e', '#d29d36', '#f2c766', '#ffe7a0'] as const);
const CY = PAL.cyan;
const AM = PAL.amber;
const MG = PAL.magenta;

/** A thick strut: 3 parallel strokes, lit edge toward the upper-left. r = ramp darkest..lightest (5+). */
function strut(img: Img, x0: number, y0: number, x1: number, y1: number, r: readonly (string | number)[], thick = 1): void {
  const steep = Math.abs(y1 - y0) > Math.abs(x1 - x0);
  const dx = steep ? 1 : 0, dy = steep ? 0 : 1;
  const n = r.length;
  for (let k = -thick; k <= thick; k++) {
    const c = k < 0 ? r[n - 2]! : k > 0 ? r[1]! : r[n - 3]!;
    line(img, x0 + dx * k, y0 + dy * k, x1 + dx * k, y1 + dy * k, c);
  }
}

// ================================================================ seeder sentinel

function ringPoints(cx: number, cy: number, rx: number, ry: number, steps: number): { x: number; y: number; front: boolean; a: number }[] {
  const out = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    out.push({ x: Math.round(cx + Math.sin(a) * rx), y: Math.round(cy + Math.cos(a) * ry), front: Math.sin(a) > 0.05 || (Math.sin(a) > -0.05 && Math.cos(a) > 0), a });
  }
  return out;
}

function sentinelBody(c: Ctx, f: number): void {
  const { img, em } = c;
  const W = 128, H = 70, CYY = 35;
  const bob = f % 2;
  const ring = ringPoints(66, CYY, 6, 30, 120);
  // halo, back half (behind the hull): dim
  for (const p of ring) if (!p.front) { plot(img, p.x, p.y, GOLD[1]!); plot(img, p.x + 1, p.y, IVORY[1]!); }
  // long folded vanes: top and bottom, swept back
  const vt = maskOf(W, H, [[36, 31], [5, 3], [24, 8], [62, 27]]);
  puff(img, vt, IVORY, { depth: 3, bias: 0.1, top: 0.2 });
  const vb = maskOf(W, H, [[42, 40], [22, 59], [36, 58], [60, 43]]);
  puff(img, vb, IVORY, { depth: 3, bias: -0.1, top: 0.1 });
  line(img, 9, 5, 50, 28, GOLD[3]!); line(img, 25, 57, 52, 42, GOLD[2]!);
  for (const [x, y] of [[20, 12], [38, 22]] as const) { plot(img, x, y, CY[4]!); plot(em, x, y, CY[3]!); }
  for (const [x, y] of [[30, 54], [44, 47]] as const) { plot(img, x, y, CY[3]!); plot(em, x, y, CY[2]!); }
  // drive halo aft: pulsing cyan ring
  for (let a = 0; a < 360; a += 15) {
    const x = Math.round(20 + Math.sin((a * Math.PI) / 180) * 3), y = Math.round(CYY + Math.cos((a * Math.PI) / 180) * 9);
    glowPx(c, x, y, CY[3]!, CY[3]!); glowPx(c, x - 1, y, CY[1]!, CY[2]!);
  }
  const len = [10, 7, 11, 8][f % 4]!;
  for (let k = 0; k < len; k++) {
    const x = 16 - k, half = Math.max(0, Math.round(4 * (1 - k / len)));
    for (let y = CYY - half; y <= CYY + half; y++) {
      if (k > len - 3 && !ditherPick(x, y, 0.4, 4)) continue;
      const t = Math.abs(y - CYY) / Math.max(1, half);
      glowPx(c, x, y, t < 0.4 ? '#ffffff' : t < 0.8 ? CY[4]! : CY[3]!, t < 0.4 ? CY[4]! : CY[3]!);
    }
  }
  // main hull: a slender fluted almond
  const hull = maskOf(W, H, [[20, 34], [32, 28], [56, 23], [84, 21], [108, 24], [122, 30], [112, 39], [84, 48], [56, 47], [32, 41]]);
  puff(img, hull, IVORY, { depth: 11, bias: 0.12, top: 0.4, gain: 1.1 });
  // flutes: long curved grooves along the hull
  for (const dy of [-6, -2, 3, 7]) {
    for (let x = 30; x < 108; x++) {
      const t = (x - 30) / 78, y = Math.round(CYY + dy * Math.sin(t * Math.PI) * 1.05 + (dy < 0 ? -1 : 1) * 0);
      if (alpha(getPixel(hull, x, y)) > 0 && (x + dy) % 3 !== 0) setPixel(img, x, y, dy < 0 ? IVORY[1]! : IVORY[2]!);
    }
  }
  // gold collars (vertical bands bending with the hull)
  for (const x0 of [44, 78]) {
    for (let y = 22; y <= 48; y++) {
      for (let k = 0; k < 3; k++) {
        const p = getPixel(img, x0 + k, y);
        if (alpha(p) === 0 || alpha(getPixel(hull, x0 + k, y)) === 0) continue;
        const t = (y - 22) / 26;
        setPixel(img, x0 + k, y, k === 0 ? GOLD[3]! : k === 1 ? (t < 0.4 ? GOLD[3]! : GOLD[2]!) : (t < 0.4 ? GOLD[2]! : GOLD[1]!));
      }
    }
    for (const y of [CYY - 5, CYY, CYY + 5]) { if (alpha(getPixel(hull, x0 + 1, y)) > 0) glowPx(c, x0 + 1, y, CY[4]!, CY[3]!); }
  }
  // cyan-lit seam down the spine
  for (let x = 54; x < 76; x += 2) glowPx(c, x, CYY - 1, CY[3]!, CY[2]!);
  // eye: gold bezel, dark lens, cyan iris, bright pupil
  circle(img, 97, CYY, 8, GOLD[1]!); circle(img, 97, CYY, 7, GOLD[3]!); plot(img, 92, CYY - 5, GOLD[4]!); plot(img, 93, CYY - 6, GOLD[4]!);
  circle(img, 97, CYY, 5.3, '#0c2230');
  circle(img, 97, CYY, 4.4, CY[1]!); circle(em, 97, CYY, 4.4, CY[1]!);
  circle(img, 97, CYY, 3.3, CY[3]!); circle(em, 97, CYY, 3.3, CY[3]!);
  circle(img, 97, CYY, 1.8, bob ? '#ffffff' : CY[4]!); circle(em, 97, CYY, 1.8, '#ffffff');
  plot(img, 95, CYY - 3, '#ffffff');
  // crystal lance at the nose
  const lance = maskOf(W, H, [[114, 28], [127, 29], [114, 32]]);
  puff(img, lance, [CY[0]!, CY[1]!, CY[2]!, CY[3]!, CY[4]!, '#ffffff'], { depth: 1.8, bias: 0.2 });
  for (let x = 115; x <= 126; x++) setPixel(em, x, 29, CY[3]!);
  glowPx(c, 127, 29, '#ffffff', '#ffffff');
  tintEllipse(img, 60, 44, 20, 3, -1, 2);
  // halo, front half (over the hull): bright gold/ivory dashes, cyan node
  for (const p of ring) if (p.front) {
    plot(img, p.x, p.y, GOLD[3]!); plot(img, p.x + 1, p.y, GOLD[1]!);
    if (hash2(p.x, p.y, 4) < 0.35) plot(img, p.x - 1, p.y, GOLD[4]!);
  }
  for (const p of ring) if (p.front && Math.abs(p.y - CYY) < 25 && p.y % 6 === 0) glowPx(c, p.x, p.y, CY[4]!, CY[3]!);
  // orbiting node
  const na = (f * Math.PI) / 2 + 0.5;
  const nx = Math.round(66 + Math.sin(na) * 6), ny = Math.round(CYY + Math.cos(na) * 30);
  circle(img, nx, ny, 1.6, CY[4]!); circle(em, nx, ny, 1.6, CY[4]!); glowPx(c, nx, ny, '#ffffff', '#ffffff');
  void ellipse; void ellipseMask; void seamV; void vline; void rect;
}

export function sentinelShip(): SpriteSheet {
  return shipSheet('ship_seeder_sentinel', 130, 72, sentinelBody, { frames: 4, fps: 5, anchorX: 65, anchorY: 36 });
}

// ================================================================ warden ark

const ARK = mk(['#080b1c', '#10162e', '#1b2548', '#2b3a6c', '#47609e', '#7a93d0'] as const);
const STRUT = mk(['#3a4668', '#65759f', '#9aa9cf', '#cbd6ee', '#eef3ff', '#ffffff'] as const);

function arkBody(c: Ctx, f: number): void {
  const { img, em } = c;
  const W = 198, H = 94, CYY = 47;
  // ---- root cables trailing below the lower truss
  for (let k = 0; k < 4; k++) {
    const x0 = 70 + k * 22;
    for (let j = 0; j < 12; j++) {
      const x = x0 + Math.round(Math.sin(j * 0.7 + k + (f % 2) * 0.8) * 2), y = 80 + j;
      if (y < H) plot(img, x, y, j % 4 === 3 ? MG[2]! : ARK[2]!);
    }
    plot(img, x0, 91, MG[3]!); plot(em, x0, 91, MG[2]!);
  }
  // ---- keel: the dark spindle hull
  const keel = maskOf(W, H, [[26, 47], [44, 34], [100, 28], [150, 30], [180, 38], [196, 47], [180, 56], [150, 64], [100, 66], [44, 60]]);
  puff(img, keel, ARK, { depth: 14, bias: 0.12, top: 0.35, gain: 1.1 });
  // hull plating: ribs and rivets
  for (let x = 50; x < 170; x += 12) seamV(img, x, 33 + Math.abs(x - 110) / 12, 60 - Math.abs(x - 110) / 12, ARK[0]!, ARK[4]!);
  for (let x = 46; x < 175; x += 6) { plot(img, x, 37, ARK[5]!, 'clip'); plot(img, x, 57, ARK[2]!, 'clip'); }
  line(img, 40, 47, 184, 47, ARK[1]!, 'clip');
  // ---- lattice cage: top and bottom chords with diagonal bracing (hexagon-ish bays)
  const chordTop = (x: number): number => Math.round(18 + Math.pow(Math.abs(x - 108) / 84, 2) * 12);
  const chordBot = (x: number): number => Math.round(CYY * 2 - chordTop(x));
  const nodes: number[] = [];
  for (let x = 30; x <= 186; x += 13) nodes.push(x);
  for (let i = 0; i < nodes.length - 1; i++) {
    const xa = nodes[i]!, xb = nodes[i + 1]!, xm = Math.round((xa + xb) / 2);
    // top chord segment and bottom chord segment
    strut(img, xa, chordTop(xa), xb, chordTop(xb), STRUT, 1);
    strut(img, xa, chordBot(xa), xb, chordBot(xb), STRUT, 1);
    // diagonals down to the keel, in a zigzag (V pattern)
    const topK = 33 + Math.abs(xm - 108) / 12, botK = CYY * 2 - topK;
    const kTop = (x: number): number => 32 + Math.abs(x - 108) / 12;
    // X bracing: each bay is crossed by two diagonals, with a dim post at each node
    strut(img, xa, chordTop(xa), xb, kTop(xb), STRUT, 0);
    strut(img, xb, chordTop(xb), xa, kTop(xa), STRUT, 0);
    strut(img, xa, chordBot(xa), xb, CYY * 2 - kTop(xb), STRUT, 0);
    strut(img, xb, chordBot(xb), xa, CYY * 2 - kTop(xa), STRUT, 0);
    vline(img, xa, chordTop(xa) + 2, kTop(xa), STRUT[1]!); vline(img, xa, CYY * 2 - kTop(xa), chordBot(xa) - 2, STRUT[1]!);
    void xm; void topK; void botK;
  }
  // nodes: gold sockets with cyan relay beads (one lit per frame in sequence)
  nodes.forEach((x, i) => {
    for (const y of [chordTop(x), chordBot(x)]) {
      circle(img, x, y, 2.2, GOLD[2]!); plot(img, x - 1, y - 1, GOLD[4]!); plot(img, x + 1, y + 1, GOLD[0]!);
      const lit = (i + (y > CYY ? 2 : 0)) % 4 === f % 4;
      glowPx(c, x, y, lit ? '#ffffff' : CY[3]!, lit ? CY[4]! : CY[1]!);
    }
  });
  // vertical end-struts: the ark's stern frame and its prow frame
  strut(img, 30, chordTop(30), 30, chordBot(30), STRUT, 1);
  strut(img, 186, chordTop(186) + 2, 186, chordBot(186) - 2, STRUT, 1);
  // ---- weapon bays on the keel: dark hatches with magenta lances
  for (const [x, y] of [[62, 38], [86, 36], [62, 56], [86, 58], [124, 38], [124, 56]] as const) {
    rect(img, x, y, 8, 4, ARK[0]!); hline(img, x, x + 7, y, ARK[4]!);
    rect(img, x + 1, y + 1, 6, 2, MG[1]!);
    const hot = (x + y + f * 5) % 3 === 0;
    rect(em, x + 2, y + 1, 4, 2, hot ? MG[3]! : MG[2]!); rect(img, x + 2, y + 1, 4, 2, hot ? MG[3]! : MG[2]!);
  }
  // ---- the Warden's eye: gold bezel, striated magenta iris, slit pupil
  const ex = 156, ey = CYY;
  circle(img, ex, ey, 14, ARK[0]!); circle(img, ex, ey, 13, GOLD[1]!); circle(img, ex, ey, 12, GOLD[3]!);
  for (let a = 0; a < 360; a += 30) { const x = Math.round(ex + Math.cos((a * Math.PI) / 180) * 12.5), y = Math.round(ey + Math.sin((a * Math.PI) / 180) * 12.5); plot(img, x, y, GOLD[0]!); }
  circle(img, ex, ey, 10, ARK[0]!);
  circle(img, ex, ey, 9, MG[1]!); circle(em, ex, ey, 9, MG[1]!);
  for (let a = 0; a < 360; a += 15) {
    const r1 = 4, r2 = 8.5 - (a % 30 === 0 ? 0 : 1.5);
    const cs = Math.cos((a * Math.PI) / 180), sn = Math.sin((a * Math.PI) / 180);
    line(img, Math.round(ex + cs * r1), Math.round(ey + sn * r1), Math.round(ex + cs * r2), Math.round(ey + sn * r2), (a % 30 === 0 ? MG[3]! : MG[2]!));
    line(em, Math.round(ex + cs * r1), Math.round(ey + sn * r1), Math.round(ex + cs * r2), Math.round(ey + sn * r2), (a % 30 === 0 ? MG[3]! : MG[2]!));
  }
  // slit pupil breathes between frames
  const pw = [1, 2, 2, 1][f % 4]!;
  for (let y = ey - 6; y <= ey + 6; y++) for (let x = ex - pw; x <= ex + pw - (pw > 1 ? 1 : 0); x++) {
    if ((x - ex) * (x - ex) / (pw * pw + 0.5) + (y - ey) * (y - ey) / 40 <= 1) { setPixel(img, x, y, '#14000f'); setPixel(em, x, y, 0); }
  }
  plot(img, ex - 5, ey - 5, '#ffffff'); plot(img, ex - 4, ey - 6, MG[4]!); plot(em, ex - 5, ey - 5, '#ffffff');
  // ---- prow blade
  const blade = maskOf(W, H, [[190, 44], [197, 47], [190, 50]]);
  puff(img, blade, STRUT, { depth: 1.6, bias: 0.1 });
  glowPx(c, 197, 47, '#ffffff', '#ffffff');
  // ---- engine cluster aft: three heavy nozzles, cold violet-cyan plumes
  for (const y of [34, 47, 60]) {
    rect(img, 14, y - 5, 16, 11, ARK[2]!); hline(img, 14, 29, y - 5, ARK[5]!); hline(img, 14, 29, y + 5, ARK[0]!); vline(img, 14, y - 5, y + 5, ARK[4]!);
    for (const x of [19, 24]) vline(img, x, y - 4, y + 4, GOLD[2]!);
    rect(img, 11, y - 3, 4, 7, CY[2]!); rect(em, 11, y - 3, 4, 7, CY[2]!);
    const len = [9, 6, 10, 7][(f + (y > 40 ? 1 : 0) + (y > 55 ? 1 : 0)) % 4]!;
    for (let k = 0; k <= len; k++) {
      const x = 10 - k; if (x < 0) break;
      const half = Math.max(0, Math.round(3 * (1 - k / (len + 1))));
      for (let yy = y - half; yy <= y + half; yy++) {
        if (k > len - 2 && !ditherPick(x, yy, 0.4, 4)) continue;
        const t = Math.abs(yy - y) / Math.max(1, half);
        glowPx(c, x, yy, t < 0.4 ? '#ffffff' : t < 0.75 ? CY[4]! : CY[3]!, t < 0.4 ? CY[4]! : CY[3]!);
      }
    }
  }
  tintEllipse(img, 70, 47, 22, 6, -1, 3);
  void ellipse; void ellipseMask; void hash2;
}

export function arkShip(): SpriteSheet {
  return shipSheet('ship_warden_ark', 200, 96, arkBody, { frames: 4, fps: 4, anchorX: 100, anchorY: 48 });
}
