// Station X and ceremony set pieces: prop_projector_screen, prop_stage, prop_banner_spaceforce, prop_floodlight,
// prop_searchlight, prop_checkpoint. All draw through env/kit prop() (full outline unless stated), light from the upper-left.

import type { SpriteSheet } from '../../contracts/art';
import { circle, ellipse, hash2, hline, line, plot, polygon, rect, shadeSphere, stamp, vline } from '../lib/index';
import { prop, CONC, NAVY, WOOD } from '../env/kit';
import { AM, CY, GN, RD, ST, tube, type Img } from './xkit';

const GOLD = ['#6e5a26', '#957a32', '#bd9c43', '#dcbb5c', '#efd88a', '#faf0b8'] as const;
const SODIUM = ['#7a3a10', '#d9822b', '#ffb040', '#ffd27a', '#fff0c0'] as const;

// ---------------------------------------------------------------- briefing screen

/** A framed wall screen on two feet. The picture is the outer worlds: five planets on orbit arcs, a sweeping scan line. */
export function projectorScreen(): SpriteSheet {
  const W = 68, H = 50;
  return prop('prop_projector_screen', W, H, ({ img, em }, f) => {
    // feet and stand
    for (const x of [8, 56]) { rect(img, x, 42, 5, 6, ST[1]!); hline(img, x, x + 4, 42, ST[4]!); hline(img, x, x + 4, 47, ST[0]!); vline(img, x + 1, 36, 42, ST[3]!); vline(img, x + 2, 36, 42, ST[1]!); }
    // frame: steel, lit top-left, bolted corners
    rect(img, 1, 1, 66, 40, ST[2]!);
    hline(img, 1, 66, 1, ST[5]!); vline(img, 1, 1, 40, ST[4]!);
    hline(img, 1, 66, 40, ST[0]!); vline(img, 66, 1, 40, ST[1]!);
    for (const [x, y] of [[3, 3], [64, 3], [3, 38], [64, 38]] as const) plot(img, x, y, ST[5]!);
    // screen glass
    const sx = 4, sy = 4, sw = 60, sh = 34;
    rect(img, sx, sy, sw, sh, '#0a1230'); rect(em, sx, sy, sw, sh, '#0a1230');
    // star specks
    for (let k = 0; k < 26; k++) { const x = sx + 1 + Math.floor(hash2(k, 3, 7) * (sw - 2)), y = sy + 1 + Math.floor(hash2(k, 4, 7) * (sh - 2)); const c = hash2(k, 5, 7) > 0.7 ? '#dbe6ff' : '#5870b0'; plot(img, x, y, c); plot(em, x, y, c); }
    // orbit arcs around a small sun at the left
    const sunx = sx + 7, suny = sy + 17;
    for (const [r, c] of [[12, '#1e3a78'], [24, '#1e3a78'], [37, '#1e3a78'], [51, '#1e3a78']] as const) {
      for (let a = -60; a <= 60; a += 2) {
        const t = (a * Math.PI) / 180, x = Math.round(sunx + Math.cos(t) * r), y = Math.round(suny + Math.sin(t) * r * 0.62);
        if (x > sx + sw - 2 || y < sy + 1 || y > sy + sh - 2) continue;
        plot(img, x, y, c); plot(em, x, y, c);
      }
    }
    circle(img, sunx, suny, 3, AM[3]!); circle(em, sunx, suny, 3, AM[3]!); plot(img, sunx - 1, suny - 1, AM[4]!); plot(em, sunx - 1, suny - 1, AM[4]!);
    // the outer worlds: [orbit radius, angle, size, light, mid, dark]
    const worlds: [number, number, number, string, string, string][] = [
      [12, -20, 2, '#e8c8a0', '#b88a60', '#6a4a38'], [24, 25, 3, '#9ae0c8', '#3fa088', '#1c5a58'],
      [37, -35, 4, '#f4e0a8', '#d09a50', '#7a5028'], [51, 15, 3, '#a8c8ff', '#5a82d8', '#2a3e88'], [51, -26, 2, '#d8a8f0', '#8a58c0', '#40286a'],
    ];
    for (const [r, ang, s, l, m, d] of worlds) {
      const t = (ang * Math.PI) / 180, x = Math.round(sunx + Math.cos(t) * r), y = Math.round(suny + Math.sin(t) * r * 0.62);
      if (x > sx + sw - 4) continue;
      shadeSphere(img, x, y, s, s, [d, m, l], { minIndex: 0, ambient: 0.25 });
      shadeSphere(em, x, y, s, s, [d, m, l], { minIndex: 0, ambient: 0.25 });
      if (s === 4) { ellipse(img, x, y, 6, 1.3, '#f4e0a8', 'empty'); ellipse(em, x, y, 6, 1.3, '#f4e0a8', 'empty'); }
    }
    // the dark one: Cantor's Deep, marked with a pale ring (a target reticle)
    const cx = sx + 52, cy = sy + 9;
    for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]] as const) { plot(img, cx + dx, cy + dy, '#ff8a3d'); plot(em, cx + dx, cy + dy, '#ff8a3d'); }
    if (f === 0) { plot(img, cx, cy, '#ffc08a'); plot(em, cx, cy, '#ffc08a'); }
    // data readout lines along the bottom, a scan line that moves
    for (let k = 0; k < 4; k++) { const w = 6 + Math.floor(hash2(k, 9, 3) * 12); hline(img, sx + 3 + k * 14, sx + 3 + k * 14 + Math.min(w, 11), sy + sh - 3, '#4a9ac8'); hline(em, sx + 3 + k * 14, sx + 3 + k * 14 + Math.min(w, 11), sy + sh - 3, '#4a9ac8'); }
    const sl = sy + 2 + f * 9;
    for (let x = sx + 1; x < sx + sw - 1; x += 1) if (x % 2 === 0) { plot(em, x, sl, '#3a78b8'); plot(img, x, sl, '#3a78b8'); }
    // tiny logo plate under the glass
    rect(img, 28, 39, 12, 1, GOLD[3]!);
  }, { frames: 2, fps: 0.8, anchorX: 34, pad: 1 });
}

// ---------------------------------------------------------------- graduation stage

/** A low stage platform seen from the front: carpeted top, navy skirt with gold trim, centre steps, footlights. */
export function stage(): SpriteSheet {
  const W = 120, H = 30;
  return prop('prop_stage', W, H, ({ img, em }) => {
    // top surface (3/4 view): warm wood boards, lit upper-left
    polygon(img, [[4, 4], [115, 4], [119, 14], [0, 14]], WOOD[3]!);
    for (let y = 4; y < 14; y++) for (let x = 0; x < 120; x++) {
      if (!img.data[(y * 120 + x) * 4 + 3]) continue;
      // planks run left to right: a dark seam every third row, butt joints staggered per plank
      const row = y - 4, plank = Math.floor(row / 3);
      let c: string = row % 3 === 2 ? WOOD[1]! : row === 0 ? WOOD[5]! : (x + plank * 17) % 29 < 14 ? WOOD[3]! : WOOD[4]!;
      if ((x + plank * 17) % 29 === 0 && row % 3 !== 2) c = WOOD[2]!;
      plot(img, x, y, c);
    }
    hline(img, 4, 115, 4, WOOD[5]!);
    // carpet runner to the podium
    polygon(img, [[50, 4], [70, 4], [74, 14], [46, 14]], NAVY[2]!);
    line(img, 50, 4, 46, 14, GOLD[3]!); line(img, 70, 4, 74, 14, GOLD[1]!);
    // front face: navy skirt with a gold rail and pleat shadows
    rect(img, 0, 14, 120, 12, NAVY[2]!);
    hline(img, 0, 119, 14, GOLD[4]!); hline(img, 0, 119, 15, GOLD[2]!); hline(img, 0, 119, 16, GOLD[0]!);
    for (let x = 3; x < 120; x += 6) { vline(img, x, 17, 25, NAVY[1]!); vline(img, x - 1, 17, 25, NAVY[3]!); }
    hline(img, 0, 119, 25, NAVY[0]!); hline(img, 0, 119, 26, GOLD[1]!); hline(img, 0, 119, 27, GOLD[0]!);
    // centre steps
    for (let k = 0; k < 3; k++) { const y = 18 + k * 3, x0 = 46 - k * 2, x1 = 73 + k * 2; rect(img, x0, y, x1 - x0 + 1, 3, k % 2 ? CONC[3]! : CONC[4]!); hline(img, x0, x1, y, CONC[5]!); hline(img, x0, x1, y + 2, CONC[1]!); }
    // footlights along the lip: warm bulbs, glowing
    for (let x = 8; x < 120; x += 12) { if (x > 40 && x < 80) continue; plot(img, x, 13, AM[4]!); plot(em, x, 13, AM[3]!); plot(img, x + 1, 13, AM[3]!); plot(em, x + 1, 13, AM[3]!); }
  }, { anchorX: 60, pad: 1 });
}

// ---------------------------------------------------------------- Space Force banner

/** A tall hanging banner: crossbar and finials, navy cloth, gold fringe, white orbital arc and an amber four-point star. */
export function banner(): SpriteSheet {
  const W = 38, H = 62;
  return prop('prop_banner_spaceforce', W, H, ({ img, em }, f) => {
    // crossbar with gilded finials
    rect(img, 2, 2, 34, 3, GOLD[2]!); hline(img, 2, 35, 2, GOLD[5]!); hline(img, 2, 35, 4, GOLD[0]!);
    for (const x of [1, 36]) { circle(img, x, 3, 2, GOLD[3]!); plot(img, x - 1, 2, GOLD[5]!); }
    // two hanging cords
    vline(img, 6, 0, 5, ST[3]!); vline(img, 31, 0, 5, ST[3]!);
    // cloth with a gentle sway
    const sway = f === 0 ? 0 : 1;
    for (let y = 6; y < 56; y++) {
      const t = (y - 6) / 50, off = 0;
      for (let x = 4; x < 34; x++) {
        const u = (x - 4) / 29;
        const fold = Math.sin(u * Math.PI * 5 + sway * 0.7) * 0.5 + 0.5;
        const c = u < 0.06 ? NAVY[4]! : u > 0.94 ? NAVY[1]! : fold > 0.7 ? NAVY[3]! : fold < 0.25 ? NAVY[1]! : NAVY[2]!;
        plot(img, x + off, y, c);
      }
    }
    // swallow-tail bottom and gold fringe
    hline(img, 4, 33, 56, GOLD[3]!); hline(img, 4, 33, 57, GOLD[1]!);
    for (let x = 4; x < 34; x += 2) { plot(img, x, 58, GOLD[2]!); plot(img, x, 59, GOLD[0]!); }
    // gold side trim
    vline(img, 4, 6, 56, GOLD[2]!); vline(img, 33, 6, 56, GOLD[1]!);
    // emblem: white orbital arc crossing an amber four-point star (matches the flag)
    for (let a = 145; a <= 395; a += 4) {
      const r = (a * Math.PI) / 180;
      plot(img, Math.round(19 + Math.cos(r) * 11), Math.round(28 + Math.sin(r) * 5 - 0.5), '#f2f5fb');
    }
    stamp(img, ['....a....', '....a....', '...aba...', '..aabaa..', 'aaabbbaaa', '..aabaa..', '...aba...', '....a....', '....a....'], 15, 18, { a: AM[3]!, b: AM[4]! });
    for (let y = 18; y < 27; y++) for (let x = 15; x < 24; x++) if (img.data[(y * W + x) * 4 + 3] && (x === 19 || y === 22)) plot(em, x, y, AM[2]!);
    // two small stripes under the emblem
    hline(img, 10, 28, 40, GOLD[3]!); hline(img, 12, 26, 43, GOLD[2]!); hline(img, 14, 24, 46, GOLD[1]!);
  }, { frames: 2, fps: 0.9, anchorX: 19, pad: 1 });
}

// ---------------------------------------------------------------- floodlight, searchlight

/** A galvanised mast with a four-lamp bank, sodium glow on the lamps. */
export function floodlight(): SpriteSheet {
  const W = 20, H = 52;
  return prop('prop_floodlight', W, H, ({ img, em }) => {
    // mast, base plate
    tube(img, 9, 11, () => 14, () => 46, ST);
    for (let y = 18; y < 46; y += 7) { hline(img, 9, 11, y, ST[4]!); hline(img, 9, 11, y + 1, ST[0]!); }
    rect(img, 5, 46, 10, 3, ST[2]!); hline(img, 5, 14, 46, ST[4]!); hline(img, 5, 14, 48, ST[0]!);
    for (const x of [6, 13]) plot(img, x, 47, ST[5]!);
    // lamp frame
    rect(img, 1, 3, 18, 12, ST[1]!); hline(img, 1, 18, 3, ST[4]!); vline(img, 1, 3, 14, ST[3]!); hline(img, 1, 18, 14, ST[0]!); vline(img, 18, 3, 14, ST[0]!);
    // 2x2 lamp lenses, glowing
    for (const [x, y] of [[3, 5], [11, 5], [3, 10], [11, 10]] as const) {
      rect(img, x, y, 6, 4, SODIUM[3]!); rect(img, x + 1, y + 1, 4, 2, SODIUM[4]!); hline(img, x, x + 5, y + 3, SODIUM[1]!);
      rect(em, x, y, 6, 4, SODIUM[2]!); rect(em, x + 1, y + 1, 4, 2, SODIUM[3]!);
    }
    rect(img, 8, 15, 4, 2, ST[0]!);
  }, { anchorX: 10, pad: 1 });
}

/** The lamp head of a watchtower searchlight, facing right: a big drum with a hot lens and a rear cooling fin. */
export function searchlight(): SpriteSheet {
  const W = 24, H = 18;
  return prop('prop_searchlight', W, H, ({ img, em }, f) => {
    // yoke and bracket
    rect(img, 9, 11, 6, 5, ST[1]!); hline(img, 9, 14, 11, ST[3]!); hline(img, 9, 14, 15, ST[0]!);
    rect(img, 7, 15, 10, 2, ST[2]!); hline(img, 7, 16, 15, ST[4]!);
    // drum body, lit from the top
    tube(img, 3, 16, (x) => 3 + (x < 6 ? 1 : 0), (x) => 12 - (x < 6 ? 1 : 0), ST);
    for (const x of [6, 10]) { vline(img, x, 4, 11, ST[0]!); vline(img, x + 1, 4, 11, ST[4]!); }
    // rear fin
    polygon(img, [[0, 5], [3, 4], [3, 11], [0, 10]], ST[1]!); hline(img, 0, 3, 5, ST[4]!);
    // bezel and lens
    ellipse(img, 17, 8, 3, 5, ST[2]!); ellipse(img, 18, 8, 3, 5, ST[0]!);
    ellipse(img, 18, 8, 2, 4, '#fff2c8'); rect(em, 17, 5, 4, 6, '#fff2c8');
    ellipse(em, 18, 8, 2, 4, '#fff8dc');
    plot(img, 17, 6, '#ffffff'); plot(img, 17, 7, '#ffffff');
    // a spill of light that breathes
    if (f) { plot(em, 21, 8, '#ffd27a'); plot(em, 22, 8, '#ffd27a'); plot(em, 21, 7, '#ffd27a'); plot(em, 21, 9, '#ffd27a'); }
    else { plot(em, 21, 8, '#ffd27a'); }
    plot(img, 5, 7, RD[3]!); plot(em, 5, 7, RD[3]!);
  }, { frames: 2, fps: 1.5, anchorX: 12, pad: 1 });
}

// ---------------------------------------------------------------- checkpoint booth

/** A concrete guard booth with a lit slit window, a hazard-striped barrier arm and a sign, ground-anchored. */
export function checkpoint(): SpriteSheet {
  const W = 56, H = 40;
  return prop('prop_checkpoint', W, H, ({ img, em }, f) => {
    // barrier arm and post on the left, hazard stripes
    rect(img, 1, 22, 5, 14, ST[1]!); hline(img, 1, 5, 22, ST[4]!); vline(img, 1, 22, 35, ST[3]!); hline(img, 1, 5, 35, ST[0]!);
    for (let x = 3; x < 22; x++) {
      const stripe = Math.floor((x - 3) / 3) % 2 === 0;
      plot(img, x, 18 + (x < 5 ? 2 : 0), stripe ? RD[3]! : '#f2f5fb'); plot(img, x, 19 + (x < 5 ? 2 : 0), stripe ? RD[2]! : ST[4]!); plot(img, x, 20 + (x < 5 ? 2 : 0), stripe ? RD[1]! : ST[2]!);
    }
    // the booth: concrete box, roof overhang
    rect(img, 22, 8, 32, 28, CONC[2]!);
    for (let y = 8; y < 36; y++) { plot(img, 22, y, CONC[4]!); plot(img, 23, y, CONC[3]!); plot(img, 53, y, CONC[0]!); plot(img, 52, y, CONC[1]!); }
    hline(img, 22, 53, 35, CONC[0]!); hline(img, 22, 53, 34, CONC[1]!);
    for (let y = 12; y < 34; y += 6) hline(img, 24, 51, y + 6, CONC[1]!);
    rect(img, 19, 3, 38, 6, CONC[4]!); hline(img, 19, 56, 3, CONC[5]!); hline(img, 19, 56, 8, CONC[0]!); hline(img, 19, 56, 7, CONC[1]!);
    // roof beacon, pulsing red
    rect(img, 36, 0, 4, 3, ST[2]!); plot(img, 37, 1, RD[3]!); plot(img, 38, 1, f ? RD[4]! : RD[3]!); plot(em, 37, 1, f ? RD[4]! : RD[3]!); plot(em, 38, 1, RD[3]!);
    // wide lit window (sodium), frame and a sill
    rect(img, 27, 13, 22, 9, ST[0]!); rect(img, 28, 14, 20, 7, SODIUM[2]!); rect(img, 29, 15, 18, 5, SODIUM[3]!); hline(img, 28, 47, 14, SODIUM[1]!);
    rect(em, 28, 14, 20, 7, SODIUM[1]!); rect(em, 29, 15, 18, 5, SODIUM[2]!);
    // a silhouette of a guard in the window (shoulders, head, cap), bobbing between frames
    const by = f ? 1 : 0;
    rect(img, 36, 18 + by, 6, 2 - by, '#3a2a1a'); ellipse(img, 39, 16 + by, 1.5, 1.7, '#4a3220'); hline(img, 37, 41, 14 + by, '#1b2448');
    hline(img, 26, 49, 22, ST[3]!); hline(img, 26, 49, 23, ST[0]!);
    // door and sign
    rect(img, 30, 26, 8, 9, CONC[1]!); vline(img, 30, 26, 34, CONC[3]!); plot(img, 36, 31, AM[3]!);
    rect(img, 41, 26, 10, 6, NAVY[1]!); hline(img, 41, 50, 26, NAVY[3]!); hline(img, 43, 48, 28, '#f2f5fb'); hline(img, 43, 46, 30, AM[3]!);
    plot(em, 44, 28, '#f2f5fb'); plot(em, 45, 28, '#f2f5fb');
    // lamp over the door
    plot(img, 34, 24, GN[3]!); plot(em, 34, 24, GN[3]!); plot(img, 34, 25, CY[1]!);
  }, { frames: 2, fps: 1, anchorX: 28, pad: 1 });
}
export type { Img };
