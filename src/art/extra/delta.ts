// sky_delta_centauri: the intergalactic colony ship docked above Nova Galactica.
// 176x72, anchored at its centre (a far-billboard sky body). Long spine, three habitat rings, an observation dome,
// a triple-engine block with cyan glow, docking clamps hanging below, and rows of amber window lights (emissive).
// Two frames: engines and beacons breathe.

import type { SpriteSheet } from '../../contracts/art';
import { ellipse, hline, line, plot, polygon, rect, shadeSphere, vline, setPixel, stamp } from '../lib/index';
import { prop } from '../env/kit';
import { AM, CY, GN, NV, RD, ST, lit, tube, tubeCol, type Img } from './xkit';

const W = 176, H = 72, CYL = 36;

/** One habitat ring seen at a slant: a tall thin ellipse loop with a lit rim, lit windows and a hub strut. */
function ring(img: Img, em: Img, cx: number, ry: number, seed: number): void {
  const rx = 5;
  for (let y = CYL - ry; y <= CYL + ry; y++) {
    const t = (y - CYL) / ry;
    const half = Math.sqrt(Math.max(0, 1 - t * t));
    const xo = Math.round(rx * half), xi = Math.round((rx - 2.6) * half);
    for (let x = -xo; x <= xo; x++) {
      const inner = Math.abs(x) < xi;
      if (inner && Math.abs(t) < 0.92) continue; // hollow middle: see the sky through the ring
      const shade = t < -0.55 ? 4 : t < -0.1 ? 3 : t < 0.4 ? 2 : 1;
      let c = ST[Math.max(0, Math.min(5, shade + (x < 0 ? 1 : x > 1 ? -1 : 0)))]!;
      if (Math.abs(x) >= xo - 0) c = ST[Math.max(0, shade - 1)]!;
      plot(img, cx + x, y, c);
    }
  }
  // window lights along the inner face of the ring
  for (let y = CYL - ry + 3; y <= CYL + ry - 3; y += 2) {
    const t = (y - CYL) / ry, half = Math.sqrt(Math.max(0, 1 - t * t));
    const x = cx + Math.round((5 - 1.2) * half);
    if (!lit(x, y, seed, 0.75)) continue;
    plot(img, x, y, AM[3]!); plot(em, x, y, AM[3]!);
    plot(img, cx - Math.round((5 - 1.2) * half), y, AM[2]!); plot(em, cx - Math.round((5 - 1.2) * half), y, AM[2]!);
  }
  // rim highlight on the upper-left arc
  for (let y = CYL - ry; y < CYL - ry * 0.35; y++) {
    const t = (y - CYL) / ry, half = Math.sqrt(Math.max(0, 1 - t * t));
    plot(img, cx - Math.round(rx * half), y, ST[5]!);
  }
}
const hash2s = (y: number, s: number): boolean => ((y * 7 + s) & 1) === 0;

export function deltaSheet(): SpriteSheet {
  return prop('sky_delta_centauri', W, H, ({ img, em }, f) => {
    const pulse = f % 2;
    // ---- rings first (the spine passes in front of them)
    ring(img, em, 76, 31, 5);
    ring(img, em, 104, 29, 11);
    ring(img, em, 130, 25, 17);
    // ---- docking clamps hanging below the belly, amber work lights on their tips
    for (const cx of [62, 120]) {
      polygon(img, [[cx - 3, CYL + 7], [cx + 3, CYL + 7], [cx + 2, 67], [cx - 2, 67]], ST[2]!);
      vline(img, cx - 3, CYL + 8, 66, ST[4]!); vline(img, cx + 2, CYL + 8, 66, ST[0]!);
      rect(img, cx - 5, 66, 11, 3, ST[1]!); hline(img, cx - 5, cx + 5, 66, ST[3]!); hline(img, cx - 5, cx + 5, 68, ST[0]!);
      for (let y = CYL + 12; y < 64; y += 5) hline(img, cx - 2, cx + 1, y, ST[0]!);
      for (const dx of [-5, 5]) { plot(img, cx + dx, 67, AM[4]!); plot(em, cx + dx, 67, AM[3]!); }
    }
    // ---- engine block: three bells on a stout aft frame, glowing cyan
    rect(img, 28, 22, 14, 28, ST[1]!);
    tube(img, 28, 41, () => 22, () => 49, ST);
    for (let x = 28; x <= 41; x += 3) vline(img, x, 23, 48, ST[0]!);
    for (const cy of [24, 36, 48]) {
      polygon(img, [[26, cy - 2], [14, cy - 5], [14, cy + 5], [26, cy + 2]], ST[2]!);
      for (let x = 14; x <= 26; x++) {
        const hh = 5 - Math.round(((x - 14) / 12) * 3);
        tubeCol(img, x, cy - hh, cy + hh, ST, 0.3);
      }
      hline(img, 14, 14, cy - 5, ST[5]!); vline(img, 14, cy - 5, cy + 5, ST[0]!);
      // plume: a hot core shortening and lengthening with the pulse
      const len = 12 + pulse * 3;
      for (let k = 0; k < len; k++) {
        const x = 13 - k;
        if (x < 0) break;
        const hh = Math.max(0, 4 - Math.floor(k / 3));
        const c = k < 2 ? '#ffffff' : k < 5 ? CY[4]! : k < 9 ? CY[3]! : CY[2]!;
        for (let y = -hh; y <= hh; y++) {
          if (Math.abs(y) === hh && k > 1 && (k + y) % 2) continue;
          setPixel(img, x, cy + y, c); setPixel(em, x, cy + y, k < 5 ? CY[4]! : CY[3]!);
        }
      }
    }
    // ---- tank farm and spine
    tube(img, 42, 64, () => 26, () => 46, ST);
    for (let x = 46; x <= 62; x += 8) { vline(img, x, 26, 46, ST[0]!); vline(img, x + 1, 26, 46, ST[4]!); }
    const top = (x: number): number => (x < 66 ? 26 : x < 90 ? 27 : x < 150 ? 28 : 28 + Math.round(((x - 150) / 12) * 3));
    const bot = (x: number): number => (x < 66 ? 46 : x < 90 ? 45 : x < 150 ? 44 : 44 - Math.round(((x - 150) / 12) * 3));
    tube(img, 65, 160, top, bot, ST);
    // dorsal navy livery stripe and panel seams
    for (let x = 66; x < 150; x++) { setPixel(img, x, top(x) + 2, NV[3]!); setPixel(img, x, top(x) + 3, NV[2]!); setPixel(img, x, top(x) + 4, NV[1]!); }
    for (let x = 70; x < 158; x += 9) { vline(img, x, top(x) + 1, bot(x) - 1, ST[1]!); vline(img, x + 1, top(x) + 1, bot(x) - 1, ST[4]!); }
    // window decks: two rows, a few dark
    for (const [y, seed] of [[33, 3], [38, 9]] as const) {
      for (let x = 68; x < 156; x += 3) {
        if (!lit(x, y, seed, 0.78)) continue;
        plot(img, x, y, AM[3]!); plot(em, x, y, AM[3]!);
        if (hash2s(x, seed)) { plot(img, x + 1, y, AM[2]!); plot(em, x + 1, y, AM[2]!); }
      }
    }
    // delta emblem: an open amber triangle on the hull side
    line(img, 112, 41, 118, 30, AM[3]!); line(img, 118, 30, 124, 41, AM[3]!); hline(img, 112, 124, 41, AM[3]!);
    line(img, 114, 38, 118, 33, AM[2]!); line(img, 118, 33, 122, 38, AM[2]!);
    for (const [x, y] of [[112, 41], [118, 30], [124, 41], [118, 41]] as const) plot(em, x, y, AM[3]!);
    for (let x = 113; x < 124; x++) plot(em, x, 41, AM[2]!);
    // ---- observation dome and bow
    shadeSphere(img, 162, CYL, 12, 9, [NV[0]!, NV[1]!, NV[2]!, CY[2]!, CY[3]!, CY[4]!], { minIndex: 1, ambient: 0.3 });
    for (let x = 156; x < 170; x += 2) { plot(img, x, CYL + 1, AM[3]!); plot(em, x, CYL + 1, AM[3]!); }
    stamp(img, ['.ww.', 'w...'], 154, 28, { w: '#ffffff' });
    // ---- mast with a pulsing red beacon, nav lights
    vline(img, 92, 14, 27, ST[3]!); hline(img, 89, 95, 18, ST[3]!); ellipse(img, 92, 13, 2, 1, ST[4]!);
    plot(img, 92, 11, RD[3]!); if (pulse) { plot(em, 92, 11, RD[3]!); plot(em, 92, 12, RD[2]!); }
    plot(img, 28, 22, RD[3]!); plot(em, 28, 22, RD[3]!);
    plot(img, 28, 49, GN[3]!); plot(em, 28, 49, GN[3]!);
  }, { frames: 2, fps: 1.2, outline: 'selective', pad: 1, anchorX: W / 2, anchorY: H / 2 });
}
