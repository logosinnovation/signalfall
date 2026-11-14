// Standing structures: lamps, masts, dishes, towers, fences, flag, podium.

import type { SpriteSheet } from '../../contracts/art';
import { createImage, setPixel, rect, hline, vline, line, polygon, stamp, ellipse, circle, shadeSphere } from '../lib/index';
import { prop, NAVY, WOOD, CONC } from '../env/kit';
import { pole, box, bolt, plate, ST, CY, AM, INK, RD, W } from './pk';

const SODIUM = '#ffb040';

// ---------------------------------------------------------------- lamps

function lampPost(): SpriteSheet {
  return prop('prop_lamp_post', 16, 42, ({ img, em }) => {
    // fluted base, slender shaft, lantern head
    stamp(img, ['..aaaa..', '.abbbbc.', 'abbbbbcd', 'aabbbccd'], 4, 36, { a: NAVY[4]!, b: NAVY[3]!, c: NAVY[2]!, d: NAVY[1]! });
    pole(img, 7, 14, 36, 2, NAVY, 1);
    hline(img, 6, 9, 30, NAVY[4]!); hline(img, 6, 9, 31, NAVY[1]!);
    hline(img, 6, 9, 20, NAVY[4]!); hline(img, 6, 9, 21, NAVY[1]!);
    // lantern: cap, glass, base plate
    polygon(img, [[8, 1], [3, 6], [12, 6]], NAVY[3]!);
    line(img, 8, 1, 3, 6, NAVY[5]!); line(img, 8, 2, 12, 6, NAVY[1]!);
    hline(img, 3, 12, 6, NAVY[4]!);
    rect(img, 4, 7, 8, 8, AM[3]!);
    rect(img, 5, 8, 6, 6, AM[4]!); rect(img, 7, 9, 2, 4, '#fff6dc');
    vline(img, 4, 7, 14, NAVY[3]!); vline(img, 11, 7, 14, NAVY[1]!); vline(img, 8, 7, 14, AM[2]!);
    hline(img, 3, 12, 15, NAVY[2]!); hline(img, 4, 11, 16, NAVY[1]!);
    rect(em, 5, 8, 6, 6, AM[3]!); rect(em, 7, 9, 2, 4, AM[4]!);
  });
}

function streetlightMoon(): SpriteSheet {
  return prop('prop_streetlight_moon', 20, 50, ({ img, em }) => {
    // white composite pole with a cold-light arm
    plate(img, 5, 45, 8, 3, W, 2);
    pole(img, 8, 8, 45, 3, W, 1);
    hline(img, 8, 10, 40, W[4]!); hline(img, 8, 10, 41, W[0]!);
    hline(img, 8, 10, 24, W[4]!); hline(img, 8, 10, 25, W[0]!);
    // arm and head
    rect(img, 8, 5, 9, 3, W[3]!); hline(img, 8, 16, 5, W[4]!); hline(img, 8, 16, 7, W[1]!);
    rect(img, 12, 8, 6, 3, ST[1]!); hline(img, 12, 17, 8, ST[3]!); hline(img, 12, 17, 10, ST[0]!);
    rect(img, 13, 10, 4, 2, CY[4]!); rect(em, 13, 10, 4, 2, CY[3]!);
    setPixel(img, 13, 10, '#ffffff');
    bolt(img, 9, 43, W[4]!, W[1]!);
  });
}

// ---------------------------------------------------------------- masts, dish, towers

function antenna(): SpriteSheet {
  return prop('prop_antenna', 18, 52, ({ img, em }, f) => {
    // lattice mast with an X brace every 8 px
    for (let y = 8; y < 46; y++) { setPixel(img, 5, y, ST[3]!); setPixel(img, 10, y, ST[1]!); }
    for (let y = 8; y < 44; y += 8) {
      line(img, 6, y, 9, y + 7, ST[2]!); line(img, 9, y, 6, y + 7, ST[1]!);
      hline(img, 5, 10, y, ST[4]!);
    }
    plate(img, 3, 45, 10, 3, ST, 2);
    // whip, crossbars, beacon
    vline(img, 7, 1, 8, ST[4]!); vline(img, 8, 3, 8, ST[2]!);
    hline(img, 3, 12, 12, ST[3]!); hline(img, 4, 11, 13, ST[1]!);
    rect(img, 7, 0, 2, 2, f === 0 ? RD[3]! : RD[1]!);
    if (f === 0) { rect(em, 7, 0, 2, 2, RD[3]!); setPixel(img, 7, 0, RD[4]!); }
  }, { frames: 2, fps: 1.5, pad: 1 });
}

function dish(): SpriteSheet {
  return prop('prop_dish', 32, 34, ({ img, em }) => {
    // pedestal
    pole(img, 14, 20, 29, 4, ST, 1);
    box(img, 9, 28, 14, 5, 2, ST);
    // dish: rim ellipse, concave interior (lit from the lower right because it faces away from the light)
    ellipse(img, 15, 12, 12, 10, ST[3]!);
    shadeSphere(img, 15, 12, 11, 9, [ST[0]!, ST[1]!, ST[2]!, ST[3]!, ST[4]!, ST[5]!], { light: [0.5, 0.6, 0.62], ambient: 0.25, minIndex: 1, maxIndex: 4 });
    // rim highlight upper-left, shadow lower-right
    for (let a = 200; a < 290; a += 6) { const r = (a * Math.PI) / 180; setPixel(img, Math.round(15 + Math.cos(r) * 11.5), Math.round(12 + Math.sin(r) * 9.7), ST[5]!); }
    for (let a = 20; a < 110; a += 6) { const r = (a * Math.PI) / 180; setPixel(img, Math.round(15 + Math.cos(r) * 11.5), Math.round(12 + Math.sin(r) * 9.7), ST[0]!); }
    // feed arm and receiver
    line(img, 15, 12, 22, 4, ST[4]!); line(img, 16, 12, 23, 5, ST[2]!);
    rect(img, 22, 2, 3, 3, ST[3]!); setPixel(img, 23, 3, CY[4]!); setPixel(em, 23, 3, CY[3]!);
    setPixel(img, 15, 12, ST[0]!);
  });
}

function relayTower(): SpriteSheet {
  return prop('prop_relay_tower', 34, 84, ({ img, em }, f) => {
    const pulse = [0, 1, 2, 1][f]!;
    const cx = 16;
    const half = (y: number): number => (y < 30 ? 2 : 2 + ((y - 30) / 48) * 8.5); // half-width at row y
    for (let y = 10; y < 79; y++) {
      const hw = Math.round(half(y));
      setPixel(img, cx - hw, y, ST[4]!); setPixel(img, cx - hw + 1, y, ST[3]!);
      setPixel(img, cx + hw - 1, y, ST[1]!); setPixel(img, cx + hw, y, ST[0]!);
    }
    // X-bracing every 10 rows and horizontal struts
    for (let y = 32; y < 76; y += 10) {
      const h0 = Math.round(half(y)), h1 = Math.round(half(y + 10));
      line(img, cx - h0 + 1, y, cx + h1 - 1, y + 10, ST[2]!); line(img, cx + h0 - 1, y, cx - h1 + 1, y + 10, ST[1]!);
      hline(img, cx - h0, cx + h0, y, ST[3]!);
    }
    // base footing
    plate(img, 3, 76, 26, 4, ST, 2); bolt(img, 5, 77); bolt(img, 24, 77);
    // equipment platform with cyan lights
    plate(img, 9, 28, 14, 3, ST, 3);
    // array: crossbars and a small dish
    hline(img, 8, 24, 16, ST[3]!); hline(img, 8, 24, 17, ST[1]!);
    hline(img, 11, 21, 21, ST[3]!); hline(img, 11, 21, 22, ST[1]!);
    ellipse(img, 7, 19, 3, 3, ST[3]!); ellipse(img, 7, 19, 2, 2, ST[1]!); setPixel(img, 6, 18, ST[5]!);
    // whip mast and beacon
    vline(img, 16, 3, 10, ST[4]!); vline(img, 17, 5, 10, ST[2]!);
    const bc = [CY[3]!, CY[4]!, '#ffffff'][pulse]!;
    rect(img, 15, 0, 3, 3, bc); rect(em, 15, 0, 3, 3, pulse === 2 ? CY[4]! : CY[3]!);
    // ring lights, brighter on the pulse peak
    for (const [x, y] of [[10, 29], [14, 29], [18, 29], [21, 29]] as const) { setPixel(img, x, y, pulse ? CY[4]! : CY[2]!); setPixel(em, x, y, CY[3]!); }
    for (const [x, y] of [[8, 16], [24, 16], [11, 21], [21, 21]] as const) { setPixel(img, x, y, CY[3]!); setPixel(em, x, y, CY[2]!); }
  }, { frames: 4, fps: 3, pad: 1 });
}

function watchtower(): SpriteSheet {
  return prop('prop_watchtower', 36, 70, ({ img, em }) => {
    // four legs (front pair read, rear pair hidden) with cross braces
    for (let y = 30; y < 67; y++) {
      const inset = Math.floor((y - 30) / 12);
      const lx = 7 - inset * 1, rx = 27 + inset * 1;
      vline(img, lx, y, y, ST[3]!); setPixel(img, lx + 1, y, ST[1]!);
      setPixel(img, rx, y, ST[1]!); setPixel(img, rx + 1, y, ST[0]!);
    }
    for (let y = 31; y < 65; y += 12) {
      line(img, 8, y, 27, y + 12, ST[2]!); line(img, 27, y, 8, y + 12, ST[1]!);
      hline(img, 7, 28, y, ST[3]!);
    }
    // ladder on the front
    vline(img, 16, 31, 66, ST[1]!); vline(img, 19, 31, 66, ST[1]!);
    for (let y = 33; y < 66; y += 3) hline(img, 16, 19, y, ST[2]!);
    plate(img, 3, 66, 30, 3, CONC, 2);
    // cabin: concrete box with a sodium-lit window strip
    box(img, 4, 14, 28, 16, 3, CONC);
    rect(img, 7, 20, 22, 5, INK[1]!);
    rect(img, 8, 21, 20, 3, SODIUM); rect(em, 8, 21, 20, 3, SODIUM);
    hline(img, 8, 27, 21, '#ffd990');
    for (const x of [14, 21]) vline(img, x, 20, 24, CONC[2]!);
    hline(img, 6, 29, 25, CONC[4]!);
    // overhanging roof with a hazard edge
    rect(img, 1, 10, 34, 4, CONC[3]!); hline(img, 1, 34, 10, CONC[5]!); hline(img, 1, 34, 13, CONC[0]!);
    for (let x = 2; x < 33; x += 4) { setPixel(img, x, 12, RD[2]!); setPixel(img, x + 1, 12, RD[2]!); }
    // searchlight on the roof: housing + emissive cone start
    rect(img, 22, 5, 8, 5, ST[2]!); hline(img, 22, 29, 5, ST[4]!); hline(img, 22, 29, 9, ST[0]!);
    rect(img, 29, 6, 2, 3, '#fff0c0'); rect(em, 29, 6, 2, 3, '#ffd070');
    pole(img, 25, 9, 10, 3, ST, 1);
    // strobe
    rect(img, 6, 6, 3, 3, RD[3]!); setPixel(img, 7, 7, RD[4]!); rect(em, 6, 6, 3, 3, RD[3]!);
    vline(img, 7, 9, 9, ST[1]!);
  });
}

function pylon(): SpriteSheet {
  return prop('prop_pylon', 16, 34, ({ img, em }, f) => {
    const glowI = [0, 1, 2, 1][f]!;
    // tapered body: dark steel with bands, a lit left edge
    for (let y = 8; y < 30; y++) {
      const w = 6 + Math.floor((y - 8) / 7) * 1;
      const x0 = 8 - Math.floor(w / 2);
      for (let i = 0; i < w; i++) setPixel(img, x0 + i, y, i === 0 ? ST[3]! : i === 1 ? ST[2]! : i >= w - 1 ? ST[0]! : ST[1]!);
    }
    for (const y of [12, 19, 26]) { hline(img, 5, 11, y, ST[4]!); hline(img, 5, 11, y + 1, ST[0]!); }
    plate(img, 3, 29, 10, 3, ST, 2);
    // orb on top, emissive
    shadeSphere(img, 8, 5, 3, 3, [CY[0]!, CY[1]!, CY[2]!, CY[3]!, CY[4]!], { ambient: 0.35, minIndex: 1 });
    setPixel(img, 7, 4, '#ffffff');
    circle(em, 8, 5, 2.6, [CY[2]!, CY[3]!, CY[4]!][glowI]!);
    // slot light down the body
    vline(img, 8, 14, 17, CY[3]!); vline(em, 8, 14, 17, CY[2]!);
  }, { frames: 4, fps: 2 });
}

function ventStack(): SpriteSheet {
  return prop('prop_vent', 16, 18, ({ img }) => {
    box(img, 2, 5, 12, 11, 3, ST);
    // louvre grille on the front face
    for (let k = 0; k < 4; k++) { hline(img, 4, 11, 9 + k * 2, INK[1]!); hline(img, 4, 11, 10 + k * 2, ST[3]!); }
    // top cap with a collar
    rect(img, 4, 2, 8, 3, ST[2]!); hline(img, 4, 11, 2, ST[5]!); hline(img, 4, 11, 4, ST[0]!);
    bolt(img, 3, 6);
  });
}

// ---------------------------------------------------------------- signs, fences

function signPost(): SpriteSheet {
  return prop('prop_sign_post', 18, 26, ({ img }) => {
    pole(img, 8, 4, 23, 3, WOOD, 1);
    stamp(img, ['aaa'], 8, 23, { a: WOOD[1]! });
    // two boards: one pointing right, one left; each carries three tick marks instead of text
    const board = (y: number, right: boolean): void => {
      const pts: [number, number][] = right ? [[2, y], [12, y], [15, y + 2], [12, y + 5], [2, y + 5]] : [[5, y], [15, y], [15, y + 5], [5, y + 5], [2, y + 2]];
      polygon(img, pts, WOOD[3]!);
      hline(img, right ? 2 : 5, right ? 12 : 15, y, WOOD[5]!);
      hline(img, right ? 2 : 5, right ? 12 : 15, y + 5, WOOD[1]!);
      for (let k = 0; k < 3; k++) hline(img, (right ? 4 : 7) + k * 2, (right ? 4 : 7) + k * 2 + 1, y + 2, WOOD[0]!);
      setPixel(img, 9, y + 1, WOOD[5]!);
    };
    board(3, true); board(10, false);
    setPixel(img, 9, 8, ST[3]!); setPixel(img, 9, 15, ST[3]!);
  });
}

function fence(): SpriteSheet {
  return prop('prop_fence', 16, 16, ({ img }) => {
    // two rails behind four pointed pickets (3 px wide, 1 px gap), white-washed wood
    hline(img, 0, 15, 5, W[2]!); hline(img, 0, 15, 6, W[0]!);
    hline(img, 0, 15, 10, W[2]!); hline(img, 0, 15, 11, W[0]!);
    for (let k = 0; k < 4; k++) {
      const x = k * 4;
      polygon(img, [[x + 1, 1], [x + 2, 3], [x + 2, 13], [x, 13], [x, 3]], W[3]!);
      vline(img, x, 3, 13, W[4]!); vline(img, x + 2, 3, 13, W[1]!);
      setPixel(img, x + 1, 1, W[4]!); setPixel(img, x + 1, 2, W[4]!);
      setPixel(img, x + 1, 5, W[1]!); setPixel(img, x + 1, 10, W[1]!);
      hline(img, x, x + 2, 13, W[0]!);
    }
  }, { outline: 'full' });
}

function razorwire(): SpriteSheet {
  return prop('prop_razorwire', 16, 18, ({ img }) => {
    // short posts near the segment ends, a concertina of rings, a taut barbed strand below
    for (const x of [1, 13]) { pole(img, x, 8, 16, 2, ST, 1); setPixel(img, x, 8, ST[4]!); }
    hline(img, 2, 13, 13, ST[2]!); hline(img, 2, 13, 9, ST[1]!);
    for (let x = 4; x < 13; x += 4) { setPixel(img, x, 12, ST[4]!); setPixel(img, x + 1, 14, ST[4]!); setPixel(img, x + 1, 13, ST[4]!); }
    for (const cx of [3.6, 8, 12.4]) {
      const cy = 4.6;
      for (let a = 0; a < 360; a += 12) {
        const r = (a * Math.PI) / 180;
        const x = Math.round(cx + Math.cos(r) * 2.7), y = Math.round(cy + Math.sin(r) * 2.9);
        const lit = Math.cos(r) + Math.sin(r) < -0.3;
        const dark = Math.cos(r) + Math.sin(r) > 0.6;
        setPixel(img, x, y, lit ? ST[4]! : dark ? ST[0]! : ST[2]!);
      }
      setPixel(img, Math.round(cx + 2.7), Math.round(cy - 2.4), ST[4]!); // barb
    }
  }, { outline: 'full' });
}

// ---------------------------------------------------------------- flag and podium

function flag(): SpriteSheet {
  return prop('prop_flag_spaceforce', 26, 46, ({ img }, f) => {
    // pole and gilded finial
    pole(img, 2, 5, 43, 2, ST, 1);
    shadeSphere(img, 3, 3, 2, 2, [AM[0]!, AM[1]!, AM[2]!, AM[3]!, AM[4]!], { minIndex: 1, ambient: 0.3 });
    plate(img, 1, 43, 4, 2, ST, 2);
    // flag: navy field with an original emblem (a white orbital arc crossing a four-point amber star)
    const W_ = 19, H_ = 13;
    const fl = createImage(W_, H_);
    rect(fl, 0, 0, W_, H_, NAVY[2]!);
    hline(fl, 0, W_ - 1, 0, NAVY[3]!); hline(fl, 0, W_ - 1, H_ - 1, NAVY[0]!);
    // arc: elliptical ring, front half only
    for (let a = 150; a <= 390; a += 5) { const r = (a * Math.PI) / 180; setPixel(fl, Math.round(9 + Math.cos(r) * 7), Math.round(6.5 + Math.sin(r) * 3.4 - 0.5), '#f2f5fb'); }
    // star
    stamp(fl, ['..a..', '..a..', 'aabaa', '..a..', '..a..'], 7, 2, { a: AM[3]!, b: AM[4]! });
    // gold hem on the right edge
    vline(fl, W_ - 1, 0, H_ - 1, AM[2]!);
    // wave: shift each column vertically and darken the falling side
    const dx = f === 0 ? 0 : 2;
    for (let x = 0; x < W_; x++) {
      const wv = Math.sin(((x + dx) / 19) * Math.PI * 2.2) * (x / W_) * 1.8;
      const off = Math.round(wv);
      const slope = Math.cos(((x + dx) / 19) * Math.PI * 2.2);
      for (let y = 0; y < H_; y++) {
        const c = fl.data.slice((y * W_ + x) * 4, (y * W_ + x) * 4 + 4);
        if (c[3] === 0) continue;
        let col = (c[0]! << 24 | c[1]! << 16 | c[2]! << 8 | 255) >>> 0;
        if (slope < -0.35 && x > 2) col = (((col >>> 24) * 0.78) << 24 | ((col >>> 16 & 255) * 0.78) << 16 | ((col >>> 8 & 255) * 0.82) << 8 | 255) >>> 0;
        setPixel(img, 5 + x, 6 + y + off, col);
      }
    }
  }, { frames: 2, fps: 1.6 });
}

function podium(): SpriteSheet {
  return prop('prop_podium', 18, 22, ({ img }) => {
    // navy lectern with a sloped lit top and a gold seal
    box(img, 2, 8, 14, 13, 0, NAVY);
    polygon(img, [[1, 8], [16, 8], [14, 4], [3, 4]], NAVY[4]!);
    hline(img, 3, 14, 4, NAVY[5]!); line(img, 1, 8, 3, 4, NAVY[5]!);
    hline(img, 1, 16, 8, NAVY[1]!);
    circle(img, 8.5, 14, 3.2, AM[2]!); circle(img, 8.5, 14, 2.2, NAVY[2]!);
    setPixel(img, 8, 13, AM[4]!); setPixel(img, 9, 14, AM[3]!); setPixel(img, 8, 15, AM[3]!); setPixel(img, 7, 14, AM[3]!); setPixel(img, 9, 13, AM[3]!);
    hline(img, 4, 13, 19, NAVY[0]!);
    hline(img, 3, 14, 20, NAVY[4]!);
  });
}

export function installStructures(define: (id: string, f: () => SpriteSheet) => void): void {
  define('prop_lamp_post', lampPost);
  define('prop_streetlight_moon', streetlightMoon);
  define('prop_antenna', antenna);
  define('prop_dish', dish);
  define('prop_relay_tower', relayTower);
  define('prop_watchtower', watchtower);
  define('prop_pylon', pylon);
  define('prop_vent', ventStack);
  define('prop_sign_post', signPost);
  define('prop_fence', fence);
  define('prop_razorwire', razorwire);
  define('prop_flag_spaceforce', flag);
  define('prop_podium', podium);
}

