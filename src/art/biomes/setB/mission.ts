// Shared mission props (MISSION_PROPS in src/contracts/gameplay.ts). Neutral on purpose: they sit on any biome's ground.

import type { SpriteSheet } from '../../../contracts/art';
import { PAL, polygon, ellipse, shadeSphere, shadeCylinder } from '../../lib/index';
import {
  mk, spr, glo, emp, blob, pole, plate, createImage, setPixel, getPixel, hash2, stamp, rect, hline, vline, line, type Img, type Color,
} from './kit';

const ST = PAL.steel;
const CY = PAL.cyan;
const AM = PAL.amber;
const OR = PAL.orange;
const RD = PAL.red;
const MG = PAL.magenta;
const OL = PAL.olive;
const ROCK = mk(['#2f2a38', '#4a4250', '#6c6068', '#8d7f82', '#aea094', '#cfc2b0'] as const);
const RUSTM = mk(['#3a1a12', '#5e2c1a', '#8a3f20', '#b25a2a', '#d4803d', '#eaa860'] as const);
const SAGE = mk(['#2c3a38', '#425650', '#5c7468', '#7e9a88', '#a4bfa4', '#cde2c4'] as const);
const CANVAS = mk(['#3a3626', '#58503a', '#7a6e4e', '#9c8e66', '#bfae82', '#ded0a4'] as const);
const SOLAR = mk(['#0a1240', '#142066', '#1f3496', '#3452c0', '#6486e2', '#b0c6ff'] as const);
const HUSH = mk(['#1c1b24', '#33323f', '#4d4c5c', '#6c6b7c', '#8f8e9e', '#b8b7c4'] as const);
const SOOT = mk(['#14110f', '#241d1a', '#382d28', '#52433a', '#6e5b4e', '#8f7a68'] as const);

const ink = (c: Color): Color => c;

// ---------------------------------------------------------------- build site

function buildSite(): SpriteSheet {
  const W = 36, H = 22, cx = 17.5, cy = 12, rx = 16, ry = 7.5;
  const vert = (k: number, rxx = rx, ryy = ry): [number, number] => {
    const a = (k * Math.PI) / 3;
    return [Math.round(cx + rxx * Math.cos(a)), Math.round(cy + ryy * Math.sin(a))];
  };
  return spr('prop_build_site', W, H, ({ img, em }, f) => {
    const outer = [0, 1, 2, 3, 4, 5].map((k) => vert(k));
    const inner = [0, 1, 2, 3, 4, 5].map((k) => vert(k, rx - 4, ry - 2.5));
    // slab thickness first (drawn lower), then the plate top
    polygon(img, outer.map(([x, y]) => [x, y + 2] as [number, number]), ST[0]!);
    polygon(img, outer, ST[1]!);
    polygon(img, inner, ST[2]!);
    // light from the upper left: lit upper-left edge of the plate, shaded lower-right
    for (let k = 0; k < 6; k++) {
      const [x0, y0] = outer[k]!, [x1, y1] = outer[(k + 1) % 6]!;
      const lit = (y0 + y1) / 2 < cy;
      line(img, x0, y0 + 1, x1, y1 + 1, lit ? ST[3]! : ST[0]!);
    }
    // the glowing hex outline: six segments, one brighter per frame (a slow chase)
    for (let k = 0; k < 6; k++) {
      const [x0, y0] = outer[k]!, [x1, y1] = outer[(k + 1) % 6]!;
      const hot = (k + f) % 6 < 2;
      const c = hot ? CY[4]! : CY[3]!;
      line(img, x0, y0, x1, y1, c);
      line(em, x0, y0, x1, y1, hot ? CY[3]! : CY[2]!);
    }
    // faint inner hex
    for (let k = 0; k < 6; k++) {
      const [x0, y0] = inner[k]!, [x1, y1] = inner[(k + 1) % 6]!;
      line(img, x0, y0, x1, y1, CY[1]!);
      line(em, x0, y0, x1, y1, CY[0]!);
    }
    // corner studs at the vertices, plus a centre crosshair
    for (const [x, y] of outer) { setPixel(img, x, y, CY[4]!); setPixel(em, x, y, CY[3]!); }
    for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]] as const) { setPixel(img, Math.round(cx) + dx, Math.round(cy) + dy, CY[2]!); setPixel(em, Math.round(cx) + dx, Math.round(cy) + dy, CY[1]!); }
    setPixel(img, Math.round(cx), Math.round(cy), CY[4]!);
  }, { frames: 3, fps: 3, outline: 'full' });
}

// ---------------------------------------------------------------- rubble

function rubble(): SpriteSheet {
  return spr('prop_rubble', 18, 22, ({ img }) => {
    // a broken stretch of brick wall: jagged top, running-bond courses, fallen blocks at the foot (solid, so it extrudes cleanly)
    const top = [7, 6, 5, 6, 3, 4, 5, 4, 6, 7, 8, 9, 10, 11];
    for (let k = 0; k < top.length; k++) {
      const x = 2 + k;
      for (let y = 3 + top[k]!; y <= 19; y++) {
        const r = Math.floor((y - 3) / 4), y0 = (y - 3) % 4;
        const off = (r % 2) * 3, xx = k + off, bx = Math.floor(xx / 6), x0 = xx % 6;
        const id = r * 7 + bx;
        let i = 3 + Math.floor(hash2(id, 2, 51) * 2.2) - 1;
        if (k >= 10) i -= 1; // shade on the right
        let c: Color;
        if (y0 === 3 || x0 === 5) c = ROCK[1]!; // mortar gap
        else if (y0 === 0 || x0 === 0) c = ROCK[Math.min(5, i + 1)]!;
        else c = ROCK[i]!;
        if (y === 3 + top[k]!) c = ROCK[Math.min(5, i + 2)]!; // freshly broken top edge catches light
        setPixel(img, x, y, c);
      }
    }
    // a hole where bricks fell out, and a crack
    rect(img, 6, 11, 3, 3, ROCK[0]!); hline(img, 6, 8, 11, ROCK[1]!);
    line(img, 12, 8, 11, 13, ROCK[0]!);
    // fallen blocks
    plate(img, 0, 17, 5, 4, ROCK, 3); plate(img, 12, 16, 5, 5, ROCK, 2); plate(img, 14, 19, 3, 2, ROCK, 3);
    for (const [x, y] of [[1, 17], [13, 16]] as const) setPixel(img, x, y, ROCK[5]!);
    // rebar poking out of the broken top, rusted
    line(img, 6, 6, 5, 3, RUSTM[3]!); setPixel(img, 5, 3, RUSTM[5]!); setPixel(img, 7, 6, RUSTM[1]!);
    line(img, 11, 7, 12, 4, RUSTM[3]!); setPixel(img, 12, 4, RUSTM[5]!);
    // dust at the foot
    hline(img, 0, 17, 21, ROCK[0]!);
    for (const x of [3, 9, 16]) setPixel(img, x, 20, ROCK[4]!);
  });
}

// ---------------------------------------------------------------- cache

function cache(): SpriteSheet {
  return spr('prop_cache', 18, 16, ({ img, em }, f) => {
    // olive supply case: lit lid, front with a bevel, a handle, and a glowing amber latch with seam light
    rect(img, 1, 3, 16, 3, OL[4]!);
    hline(img, 1, 16, 3, '#d2e098'); vline(img, 1, 3, 5, OL[4]!);
    rect(img, 1, 6, 16, 9, OL[3]!);
    vline(img, 1, 6, 14, OL[4]!); vline(img, 16, 3, 14, OL[1]!); hline(img, 1, 16, 14, OL[1]!);
    hline(img, 1, 16, 6, OL[2]!);
    // corner brackets
    for (const x of [1, 14]) { rect(img, x, 6, 2, 3, ST[3]!); rect(img, x, 12, 2, 3, ST[2]!); }
    // stencil bars
    for (let k = 0; k < 3; k++) hline(img, 4 + k * 3, 5 + k * 3, 11, OL[1]!);
    // glowing latch plate
    rect(img, 7, 6, 4, 4, AM[1]!);
    for (const [x, y] of [[8, 7], [9, 7], [8, 8], [9, 8]] as const) glo({ img, em }, x, y, AM[4]!, AM[3]!);
    for (let x = 2; x <= 15; x++) if (x < 7 || x > 10) emp({ img, em }, x, 6, f ? AM[2]! : AM[1]!);
    for (let x = 2; x <= 15; x++) if (x < 7 || x > 10) setPixel(img, x, 6, AM[3]!);
    // beacon LED on the lid
    glo({ img, em }, 13, 4, f ? CY[4]! : CY[3]!, f ? CY[3]! : CY[2]!);
    // handle
    hline(img, 6, 11, 2, ST[3]!); vline(img, 6, 2, 3, ST[2]!); vline(img, 11, 2, 3, ST[2]!); hline(img, 6, 11, 1, ST[4]!);
  }, { frames: 2, fps: 2 });
}

// ---------------------------------------------------------------- beacon

function beacon(): SpriteSheet {
  return spr('prop_beacon', 14, 30, ({ img, em }, f) => {
    // tripod foot
    line(img, 7, 22, 2, 28, ST[2]!); line(img, 7, 22, 12, 28, ST[1]!); line(img, 8, 22, 12, 28, ST[1]!);
    hline(img, 1, 13, 29, ST[0]!); stamp(img, ['aa', 'ab'], 1, 28, { a: ST[4]!, b: ST[1]! }); stamp(img, ['aa', 'ab'], 11, 28, { a: ST[3]!, b: ST[0]! });
    // mast
    pole(img, 6, 6, 24, 3, ST, 1);
    // light ring: three amber bands that chase
    for (let k = 0; k < 3; k++) {
      const y = 11 + k * 4, on = (k + f) % 3 === 0;
      rect(img, 4, y, 7, 2, ST[1]!);
      hline(img, 4, 10, y, ST[3]!);
      for (let x = 5; x <= 9; x++) glo({ img, em }, x, y + 1, on ? AM[4]! : AM[2]!, on ? AM[3]! : AM[1]!);
    }
    // strobe at the top
    const hot = f === 0;
    for (const [x, y] of [[6, 2], [7, 2], [5, 3], [6, 3], [7, 3], [8, 3], [6, 4], [7, 4]] as const) glo({ img, em }, x, y, hot ? CY[4]! : CY[3]!, hot ? CY[4]! : CY[2]!);
    setPixel(img, 6, 3, '#ffffff');
    if (hot) { emp({ img, em }, 4, 3, CY[2]!); emp({ img, em }, 9, 3, CY[2]!); setPixel(img, 4, 3, CY[3]!); setPixel(img, 9, 3, CY[3]!); }
    hline(img, 5, 8, 5, ST[2]!);
  }, { frames: 2, fps: 2 });
}

// ---------------------------------------------------------------- terminal

function terminal(): SpriteSheet {
  return spr('prop_terminal', 16, 22, ({ img, em }, f) => {
    // pedestal body
    rect(img, 3, 12, 10, 9, ST[2]!);
    vline(img, 3, 12, 20, ST[3]!); vline(img, 12, 12, 20, ST[0]!); hline(img, 3, 12, 20, ST[0]!);
    // slanted keyboard ledge
    rect(img, 2, 12, 12, 3, ST[3]!); hline(img, 2, 13, 12, ST[5]!); hline(img, 2, 13, 14, ST[1]!);
    for (let x = 3; x <= 12; x += 2) setPixel(img, x, 13, ST[0]!);
    // screen housing
    rect(img, 1, 1, 14, 11, ST[1]!);
    hline(img, 1, 14, 1, ST[4]!); vline(img, 1, 1, 10, ST[3]!); hline(img, 1, 14, 11, ST[0]!); vline(img, 14, 1, 11, ST[0]!);
    rect(img, 3, 3, 10, 7, '#06141c');
    // text lines scroll: three states
    for (let k = 0; k < 4; k++) {
      const y = 4 + k * 2 - (f % 3 === 1 ? 1 : 0);
      if (y < 3 || y > 9) continue;
      const len = 3 + ((k * 5 + f * 3) % 6);
      for (let x = 0; x < len; x++) glo({ img, em }, 4 + x, y, k === 1 ? CY[4]! : CY[3]!, CY[2]!);
    }
    // cursor
    if (f !== 2) { setPixel(img, 11, 9, CY[4]!); setPixel(em, 11, 9, CY[3]!); }
    // status LED and foot
    glo({ img, em }, 10, 17, AM[3]!, AM[2]!);
    hline(img, 2, 13, 21, ST[0]!);
  }, { frames: 3, fps: 2 });
}

// ---------------------------------------------------------------- sealed door

function doorSealed(): SpriteSheet {
  return spr('prop_door_sealed', 32, 32, ({ img, em }, f) => {
    // outer frame
    rect(img, 0, 0, 32, 32, ST[1]!);
    hline(img, 0, 31, 0, ST[4]!); vline(img, 0, 0, 31, ST[3]!); hline(img, 0, 31, 31, ST[0]!); vline(img, 31, 0, 31, ST[0]!);
    // door leaves: dark recess, two leaves meeting at the centre
    rect(img, 3, 3, 26, 28, ST[0]!);
    for (const [x0, w, lit] of [[4, 12, true], [16, 12, false]] as const) {
      rect(img, x0, 4, w, 26, ST[2]!);
      vline(img, x0, 4, 29, lit ? ST[4]! : ST[3]!); vline(img, x0 + w - 1, 4, 29, lit ? ST[1]! : ST[0]!);
      hline(img, x0, x0 + w - 1, 4, ST[4]!);
      // horizontal ribs
      for (const y of [9, 15, 21, 27]) { hline(img, x0 + 1, x0 + w - 2, y, ST[1]!); hline(img, x0 + 1, x0 + w - 2, y + 1, ST[3]!); }
    }
    // hazard chevron band across the middle
    for (let x = 4; x < 28; x++) {
      for (let y = 17; y < 21; y++) {
        const on = ((x + y) >> 1) % 2 === 0;
        setPixel(img, x, y, on ? AM[3]! : '#1c1a26');
      }
    }
    hline(img, 4, 27, 16, AM[1]!); hline(img, 4, 27, 21, AM[1]!);
    // centre seam
    vline(img, 15, 4, 29, ST[0]!); vline(img, 16, 4, 29, ST[0]!);
    // lock plate with two red lamps
    rect(img, 12, 8, 8, 6, ST[1]!);
    hline(img, 12, 19, 8, ST[4]!); vline(img, 12, 8, 13, ST[3]!); hline(img, 12, 19, 13, ST[0]!); vline(img, 19, 8, 13, ST[0]!);
    for (const x of [14, 17]) { glo({ img, em }, x, 10, f ? RD[3]! : RD[2]!, f ? RD[3]! : RD[2]!); glo({ img, em }, x, 11, RD[2]!, RD[1]!); }
    // bolts
    for (const [x, y] of [[2, 2], [29, 2], [2, 29], [29, 29]] as const) { setPixel(img, x, y, ST[5]!); setPixel(img, x + 1, y + 1, ST[0]!); }
  }, { frames: 2, fps: 1 });
}

// ---------------------------------------------------------------- dead lift

function lift(): SpriteSheet {
  return spr('prop_lift', 30, 18, ({ img, em }, f) => {
    // platform: lit top surface and a hazard-striped front lip
    rect(img, 1, 5, 28, 6, ST[2]!);
    hline(img, 1, 28, 5, ST[4]!); vline(img, 1, 5, 10, ST[3]!);
    for (let x = 3; x < 27; x += 4) { hline(img, x, x + 1, 7, ST[1]!); hline(img, x, x + 1, 8, ST[3]!); } // tread slots
    hline(img, 2, 27, 10, ST[1]!);
    for (let x = 1; x < 29; x++) for (let y = 11; y < 15; y++) setPixel(img, x, y, ((x + y) >> 1) % 2 === 0 ? AM[2]! : '#1c1a26');
    hline(img, 1, 28, 11, AM[1]!); hline(img, 1, 28, 15, ST[0]!);
    vline(img, 28, 5, 15, ST[0]!);
    // rail posts with dead (unlit) lamps
    for (const x of [2, 26]) { rect(img, x, 1, 2, 5, ST[1]!); setPixel(img, x, 1, ST[4]!); rect(img, x, 0, 2, 1, ST[0]!); }
    hline(img, 2, 27, 2, ST[3]!); hline(img, 2, 27, 3, ST[0]!);
    // control post: dark screen, one red standby LED blinking slowly
    rect(img, 12, 0, 6, 5, ST[1]!); hline(img, 12, 17, 0, ST[4]!); rect(img, 13, 1, 4, 3, '#0a0c14');
    if (f) { setPixel(img, 14, 2, RD[2]!); setPixel(em, 14, 2, RD[1]!); } else setPixel(img, 14, 2, RD[0]!);
    // shadow of the pit under the platform
    hline(img, 2, 27, 16, ST[0]!);
    hline(img, 4, 25, 17, ST[0]!);
  }, { frames: 2, fps: 1 });
}

// ---------------------------------------------------------------- storm pylon

function stormPylon(): SpriteSheet {
  return spr('prop_storm_pylon', 22, 48, ({ img, em }, f) => {
    // tripod legs and base
    line(img, 11, 30, 4, 46, ST[2]!); line(img, 11, 30, 18, 46, ST[1]!); line(img, 12, 30, 18, 46, ST[1]!); line(img, 10, 30, 4, 46, ST[2]!);
    line(img, 7, 38, 15, 38, ST[1]!);
    hline(img, 2, 19, 47, ST[0]!); stamp(img, ['aaa', 'abb'], 2, 45, { a: ST[4]!, b: ST[1]! }); stamp(img, ['aaa', 'abb'], 17, 45, { a: ST[3]!, b: ST[0]! });
    // mast
    pole(img, 10, 8, 32, 3, ST, 1);
    // instrument box with a cyan screen
    rect(img, 6, 24, 10, 9, ST[2]!); hline(img, 6, 15, 24, ST[4]!); vline(img, 6, 24, 32, ST[3]!); hline(img, 6, 15, 32, ST[0]!); vline(img, 15, 24, 32, ST[0]!);
    rect(img, 8, 26, 6, 4, '#06141c');
    for (let k = 0; k < 3; k++) { const len = 2 + ((k + f) % 3); for (let x = 0; x < len; x++) glo({ img, em }, 9 + x, 27 + (k > 1 ? 0 : 0) + (k === 2 ? 1 : 0) - (k === 1 ? 0 : 0) , CY[3]!, CY[2]!); }
    // small dish angled out
    ellipse(img, 4, 16, 3, 4, ST[4]!); ellipse(img, 4, 16, 2, 3, ST[2]!); vline(img, 6, 15, 17, ST[1]!); hline(img, 6, 10, 16, ST[1]!); setPixel(img, 2, 15, ST[5]!);
    // wind vane near the top and anemometer cups spinning (3 phases)
    hline(img, 6, 15, 7, ST[3]!); hline(img, 6, 15, 8, ST[1]!);
    const ph = f % 3;
    const cups: [number, number][][] = [[[5, 6], [16, 8], [10, 4]], [[6, 8], [15, 6], [10, 5]], [[5, 8], [16, 6], [10, 3]]];
    for (const [x, y] of cups[ph]!) { stamp(img, ['aa', 'ab'], x - 1, y - 1, { a: OR[3]!, b: OR[1]! }); }
    // vane tail
    stamp(img, ['.aaa', 'abbb', '.aaa'], 12, 1, { a: ST[4]!, b: ST[2]! }); vline(img, 10, 1, 9, ST[3]!);
    // lightning rod and a blinking LED
    vline(img, 10, 0, 1, ST[5]!);
    glo({ img, em }, 11, 11, f === 0 ? CY[4]! : CY[3]!, CY[3]!);
    glo({ img, em }, 9, 11, RD[3]!, RD[2]!);
    // guy marks
    for (const y of [14, 20]) { setPixel(img, 9, y, ST[5]!); }
  }, { frames: 3, fps: 4 });
}

// ---------------------------------------------------------------- colony hab

function habSmall(): SpriteSheet {
  return spr('prop_hab_small', 38, 32, ({ img, em }) => {
    // domed roof first (a lit sphere top), then the drum body over its lower half
    shadeSphere(img, 19, 12, 17, 11, SAGE, { minIndex: 1, ambient: 0.2 });
    // roof panel seams
    for (const [x0, y0, x1, y1] of [[19, 1, 19, 12], [11, 3, 7, 12], [27, 3, 31, 12]] as const) line(img, x0, y0, x1, y1, SAGE[1]!);
    // body
    rect(img, 2, 13, 34, 15, SAGE[3]!);
    for (let x = 2; x < 36; x++) {
      const u = (x - 2) / 33;
      const c = u < 0.18 ? SAGE[5]! : u < 0.5 ? SAGE[4]! : u < 0.8 ? SAGE[3]! : u < 0.94 ? SAGE[2]! : SAGE[1]!;
      for (let y = 13; y < 28; y++) setPixel(img, x, y, c);
    }
    // corrugation ribs
    for (let x = 5; x < 35; x += 4) vline(img, x, 14, 27, SAGE[2]!);
    hline(img, 2, 35, 13, SAGE[2]!); hline(img, 2, 35, 14, SAGE[5]!);
    // skirting
    rect(img, 1, 28, 36, 3, SAGE[1]!); hline(img, 1, 36, 28, SAGE[3]!); hline(img, 1, 36, 30, SAGE[0]!);
    // door: airlock with a dark opening and a lit window
    rect(img, 15, 17, 9, 11, SAGE[0]!); rect(img, 16, 18, 7, 10, '#241a12');
    hline(img, 15, 23, 17, ST[4]!); vline(img, 15, 17, 27, ST[3]!); vline(img, 23, 17, 27, ST[0]!);
    rect(img, 18, 19, 3, 3, AM[3]!); for (let y = 19; y < 22; y++) for (let x = 18; x < 21; x++) setPixel(em, x, y, AM[2]!);
    // round warm windows
    for (const x of [6, 29]) {
      rect(img, x, 18, 4, 5, SAGE[0]!);
      rect(img, x + 1, 19, 2, 3, AM[3]!); setPixel(img, x + 1, 19, AM[4]!);
      for (let y = 19; y < 22; y++) for (let xx = x + 1; xx < x + 3; xx++) setPixel(em, xx, y, AM[2]!);
    }
    // roof vent and antenna
    rect(img, 26, 2, 3, 3, ST[3]!); hline(img, 26, 28, 2, ST[5]!); vline(img, 28, 2, 4, ST[1]!);
    vline(img, 12, -0 + 1, 3, ST[4]!); setPixel(img, 12, 1, CY[4]!); setPixel(em, 12, 1, CY[3]!);
    // ladder rungs on the right
    vline(img, 33, 14, 27, ST[1]!); vline(img, 35, 14, 27, ST[1]!);
    for (let y = 15; y < 27; y += 3) hline(img, 33, 35, y, ST[3]!);
  });
}

// ---------------------------------------------------------------- tent

function tent(): SpriteSheet {
  return spr('prop_tent', 26, 20, ({ img, em }) => {
    // A-frame: left slope lit, right slope in shade, a dark doorway in the front gable
    polygon(img, [[13, 1], [1, 18], [25, 18]], CANVAS[3]!);
    polygon(img, [[13, 1], [13, 18], [25, 18]], CANVAS[2]!);
    // lit left edge and ridge line
    line(img, 13, 1, 1, 18, CANVAS[5]!); line(img, 13, 2, 2, 18, CANVAS[4]!);
    line(img, 13, 1, 25, 18, CANVAS[1]!);
    vline(img, 13, 2, 17, CANVAS[3]!);
    // door opening: a dark triangle with a lit interior edge
    polygon(img, [[13, 7], [9, 18], [17, 18]], '#1c1710');
    line(img, 13, 7, 9, 18, CANVAS[4]!); line(img, 13, 7, 17, 18, CANVAS[1]!);
    // door flap pulled aside, tied back
    polygon(img, [[17, 18], [14, 11], [20, 18]], CANVAS[2]!);
    line(img, 14, 11, 17, 18, CANVAS[0]!);
    // patches and stitching
    rect(img, 4, 13, 4, 3, RUSTM[3]!); hline(img, 4, 7, 13, RUSTM[5]!); hline(img, 4, 7, 15, RUSTM[1]!);
    for (const x of [4, 6]) setPixel(img, x, 14, CANVAS[0]!);
    rect(img, 19, 12, 3, 3, SAGE[3]!); hline(img, 19, 21, 14, SAGE[1]!);
    // ground ropes and pegs
    line(img, 1, 18, 0, 19, CANVAS[4]!); line(img, 25, 18, 25, 19, CANVAS[1]!);
    setPixel(img, 0, 19, ST[3]!); setPixel(img, 25, 19, ST[1]!);
    // a small lantern glow inside the door
    glo({ img, em }, 12, 15, AM[4]!, AM[3]!); glo({ img, em }, 13, 15, AM[3]!, AM[2]!); setPixel(img, 12, 14, AM[2]!);
    hline(img, 1, 25, 19, CANVAS[0]!);
  });
}

// ---------------------------------------------------------------- solar array

function solar(): SpriteSheet {
  return spr('prop_solar', 34, 22, ({ img, em }) => {
    // three tilted panels on a rail, each a parallelogram of cells with a glint
    const panel = (x0: number, y0: number, w: number, h: number): void => {
      for (let j = 0; j < h; j++) {
        const sk = Math.round((1 - j / (h - 1)) * 2); // skew to the right as it rises: a tilted panel
        for (let i = 0; i < w; i++) {
          const x = x0 + i + sk, y = y0 + j;
          let c: Color = SOLAR[2]!;
          if (j % 4 === 0) c = SOLAR[3]!;
          if (Math.abs(i - j * 0.7 - 2) < 1.4) c = SOLAR[Math.min(5, (j % 4 === 0 ? 4 : 3))]!; // diagonal sheen
          if (i % 5 === 4 || j % 4 === 3) c = SOLAR[0]!; // cell gaps
          if (j === 0) c = SOLAR[5]!;
          if (i === 0) c = SOLAR[4]!;
          if (i === w - 1 || j === h - 1) c = SOLAR[0]!;
          setPixel(img, x, y, c);
        }
      }
      hline(img, x0, x0 + w - 1, y0 + h, ST[3]!);
    };
        panel(1, 2, 10, 11); panel(12, 2, 10, 11); panel(23, 2, 10, 11);
    // glints
    for (const [x, y] of [[3, 4], [14, 4], [25, 4]] as const) { setPixel(img, x, y, '#ffffff'); }
    // support rail and legs
    rect(img, 1, 14, 32, 2, ST[2]!); hline(img, 1, 32, 14, ST[4]!); hline(img, 1, 32, 15, ST[0]!);
    for (const x of [3, 15, 27]) { rect(img, x, 16, 2, 5, ST[1]!); setPixel(img, x, 16, ST[3]!); hline(img, x - 1, x + 2, 21, ST[0]!); }
    // junction box with a small green status light
    rect(img, 16, 12, 4, 3, ST[3]!); setPixel(img, 17, 13, ST[0]!);
    void em;
  });
}

// ---------------------------------------------------------------- keycard

function keycard(): SpriteSheet {
  return spr('prop_keycard', 10, 13, ({ img, em }, f) => {
    // a card standing slightly tilted: white-steel body, magenta band, amber chip, with a sparkle
    polygon(img, [[2, 2], [8, 1], [8, 11], [2, 12]], ST[4]!);
    line(img, 2, 2, 8, 1, ST[5]!); line(img, 2, 2, 2, 12, ST[5]!);
    line(img, 8, 1, 8, 11, ST[2]!); line(img, 2, 12, 8, 11, ST[2]!);
    // band
    for (let y = 8; y <= 9; y++) for (let x = 3; x <= 7; x++) glo({ img, em }, x, y, MG[3]!, MG[2]!);
    // chip
    rect(img, 4, 3, 3, 3, AM[3]!); setPixel(img, 4, 3, AM[4]!); setPixel(img, 5, 4, AM[1]!);
    setPixel(em, 5, 4, AM[2]!); setPixel(em, 4, 3, AM[3]!);
    // sparkle (alternates between two shapes)
    const sx = f ? 1 : 9, sy = f ? 3 : 2;
    for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
      const c = dx === 0 && dy === 0 ? '#ffffff' : CY[4]!;
      if (sx + dx >= 0 && sx + dx < 10) { setPixel(img, sx + dx, sy + dy, c); setPixel(em, sx + dx, sy + dy, CY[3]!); }
    }
  }, { frames: 2, fps: 3 });
}

// ---------------------------------------------------------------- footprint trail

function tracks(): SpriteSheet {
  return spr('prop_tracks', 32, 15, ({ img }) => {
    // Boot prints heading up the screen, alternating left and right foot. Each print is a broad sole and a separate
    // heel (so it reads as a boot at 1x): near-black upper-left wall, warm mid floor, bright lower-right rim.
    const key = { d: '#1f1612', m: '#43342c', n: '#5a463a', r: '#cdb89c', R: '#e6d6bc' };
    const left = ['.ddd.', 'dmnnr', 'dmnnr', 'dmnnr', '.mnnr', '..mrR', '.....', '.ddd.', 'dmmrR', '..rR.'];
    const right = ['.ddd.', 'dnnmr', 'dnnmr', 'dnnmr', 'dnnmr', '.mmrR', '.....', '.ddd.', 'dmmrR', '.rR..'];
    [[1, 5, left], [9, 0, right], [17, 5, left], [25, 0, right]].forEach(([x, y, rows]) => stamp(img, rows as string[], x as number, y as number, key));
  }, { outline: 'none' });
}

// ---------------------------------------------------------------- nest (hushed charging cradle)

function nest(): SpriteSheet {
  return spr('prop_nest', 30, 26, ({ img, em }, f) => {
    // base disc: low ellipse with a ring of dim sockets
    ellipse(img, 15, 21, 13, 4, HUSH[1]!);
    ellipse(img, 15, 20, 13, 4, HUSH[2]!);
    ellipse(img, 15, 20, 10, 3, HUSH[1]!);
    for (let x = 4; x <= 26; x += 2) { const t = (x - 15) / 11; const y = 20 + Math.round(Math.sqrt(Math.max(0, 1 - t * t)) * 3); setPixel(img, x, y, HUSH[3]!); }
    hline(img, 4, 8, 17, HUSH[4]!); hline(img, 9, 12, 16, HUSH[4]!);
    // four ribs arching up from the base to hold the core
    const rib = (x0: number, x1: number, lit: boolean): void => {
      for (let k = 0; k <= 16; k++) {
        const t = k / 16, y = 21 - k, x = Math.round(x0 + (x1 - x0) * Math.sin(t * Math.PI * 0.5) * 1.0 + (7.5 - (7.5 * t)) * 0);
        setPixel(img, x, y, lit ? HUSH[4]! : HUSH[2]!); setPixel(img, x + 1, y, lit ? HUSH[3]! : HUSH[1]!);
      }
    };
    rib(4, 11, true); rib(26, 19, false);
    // inner magenta core: a hovering orb with a hot centre and static jitter on one frame
    const hot = f !== 1;
    const cx = 15, cy = 11;
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
      const d = Math.hypot(x, y * 1.05);
      if (d > 4.3) continue;
      const c = d < 1.4 ? '#ffe9fb' : d < 2.6 ? MG[4]! : d < 3.6 ? MG[3]! : MG[2]!;
      const jy = (f === 2 && (y % 2 === 0)) ? 1 : 0;
      glo({ img, em }, cx + x + jy, cy + y, c, d < 2.6 ? MG[3]! : MG[2]!);
    }
    if (!hot) for (let x = 11; x <= 19; x++) { setPixel(img, x, 11, HUSH[5]!); emp({ img, em }, x, 11, MG[4]!); }
    // cage crown and cables trailing off the base
    stamp(img, ['aaaaa', 'abbba'], 13, 5, { a: HUSH[4]!, b: HUSH[2]! });
    line(img, 3, 22, 0, 24, HUSH[1]!); line(img, 27, 22, 29, 24, HUSH[1]!);
    for (const [x, y] of [[0, 24], [29, 24]] as const) setPixel(img, x, y, MG[3]!);
    emp({ img, em }, 0, 24, MG[2]!); emp({ img, em }, 29, 24, MG[2]!);
    // grey static flecks that appear on odd frames
    if (f === 2) for (const [x, y] of [[7, 8], [23, 14], [10, 15]] as const) setPixel(img, x, y, HUSH[5]!);
    hline(img, 3, 27, 24, HUSH[0]!);
  }, { frames: 3, fps: 4 });
}

// ---------------------------------------------------------------- crashed drone wreck

function wreck(): SpriteSheet {
  return spr('prop_wreck', 32, 20, ({ img, em }, f) => {
    // scorched ground mark first
    blob(img, [{ cx: 16, cy: 17, rx: 14, ry: 2.4 }], SOOT, { seed: 4, noise: 0.2, minIndex: 0, maxIndex: 3, ambient: 0.4, gain: 0.4 });
    // bent rotor arms: a thick two-tone strut each, ending in a motor pod with a snapped blade
    const arm = (pts: [number, number][], lit: Color, shade: Color): void => {
      for (let i = 0; i + 1 < pts.length; i++) { line(img, pts[i]![0], pts[i]![1], pts[i + 1]![0], pts[i + 1]![1], lit); line(img, pts[i]![0], pts[i]![1] + 1, pts[i + 1]![0], pts[i + 1]![1] + 1, shade); }
    };
    arm([[19, 10], [24, 6], [28, 8]], ST[3]!, ST[1]!);
    arm([[8, 11], [4, 14], [3, 17]], ST[2]!, ST[0]!);
    // motor pods
    rect(img, 26, 8, 4, 3, ST[2]!); hline(img, 26, 29, 8, ST[4]!); hline(img, 26, 29, 10, ST[0]!);
    rect(img, 1, 17, 4, 2, ST[1]!); hline(img, 1, 4, 17, ST[3]!);
    // snapped blades
    line(img, 23, 5, 31, 3, ST[4]!); line(img, 23, 6, 28, 5, ST[1]!);
    line(img, 0, 15, 5, 16, ST[3]!);
    // body: a dented gunmetal shell
    shadeSphere(img, 13, 12, 8, 6.5, [ST[0]!, ST[1]!, ST[2]!, ST[3]!], { minIndex: 0, ambient: 0.14 });
    setPixel(img, 9, 8, ST[5]!); setPixel(img, 10, 7, ST[4]!); setPixel(img, 8, 9, ST[4]!);
    // panel seam, rivets, a dent
    for (let k = 0; k < 11; k++) setPixel(img, 7 + k, 15 - Math.round(Math.sin((k / 10) * Math.PI) * 4), ST[0]!);
    for (const [x, y] of [[8, 14], [12, 17], [17, 13]] as const) setPixel(img, x, y, ST[4]!);
    ellipse(img, 16, 9, 2, 1, ST[1]!);
    // torn hatch showing wiring
    rect(img, 15, 13, 4, 3, '#0c0a10'); setPixel(img, 16, 14, OR[3]!); setPixel(img, 17, 15, CY[2]!); setPixel(img, 18, 14, RD[3]!);
    // lens: dark ring, cracked pane, one dim glint
    ellipse(img, 10, 11, 3, 3, ST[0]!); ellipse(img, 10, 11, 2, 2, '#06141c');
    setPixel(img, 9, 10, CY[1]!); setPixel(img, 10, 11, CY[2]!); line(img, 8, 9, 12, 13, ST[4]!);
    // burn on the lower right
    for (const [x, y] of [[17, 15], [18, 16], [16, 17], [19, 14], [15, 18]] as const) setPixel(img, x, y, SOOT[2]!);
    // landing skid
    line(img, 10, 18, 19, 18, ST[1]!); line(img, 10, 19, 19, 19, ST[0]!);
    // sparks that come and go, and a smoke curl
    if (f === 0) { glo({ img, em }, 27, 6, CY[4]!, CY[3]!); setPixel(img, 28, 5, '#ffffff'); setPixel(em, 28, 5, CY[4]!); }
    else { glo({ img, em }, 8, 8, CY[4]!, CY[3]!); setPixel(img, 7, 7, '#ffffff'); setPixel(em, 7, 7, CY[4]!); glo({ img, em }, 3, 14, CY[3]!, CY[2]!); }
    hline(img, 2, 29, 19, SOOT[0]!);
  }, { frames: 2, fps: 2 });
}

export const MISSION_ART: readonly (readonly [string, () => SpriteSheet])[] = [
  ['prop_build_site', buildSite], ['prop_rubble', rubble], ['prop_cache', cache], ['prop_beacon', beacon], ['prop_terminal', terminal],
  ['prop_door_sealed', doorSealed], ['prop_lift', lift], ['prop_storm_pylon', stormPylon], ['prop_hab_small', habSmall], ['prop_tent', tent],
  ['prop_solar', solar], ['prop_keycard', keycard], ['prop_tracks', tracks], ['prop_nest', nest], ['prop_wreck', wreck],
];

export function installMission(defS: (id: string, f: () => SpriteSheet) => void): void {
  for (const [id, f] of MISSION_ART) defS(id, f);
}

void getPixel; void hash2; void ink; void createImage; void blob; void shadeCylinder; void pole; void OR; void RD; void OL; void MG;
export type { Img };
