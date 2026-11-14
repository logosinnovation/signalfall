// Furniture and equipment: crates, barrels, consoles, seating, bunks, lockers, displays, cargo.

import type { SpriteSheet } from '../../contracts/art';
import { setPixel, hash2, rect, hline, vline, line, circle, ellipse, shadeCylinder } from '../lib/index';
import { prop, WOOD, CARPET, mk } from '../env/kit';
import { pole, box, bolt, plate, ST, CY, AM, OR, INK, OL, W } from './pk';

const TEAL = CARPET;

// ---------------------------------------------------------------- crate, barrel, cargo

function crate(): SpriteSheet {
  return prop('prop_crate', 16, 16, ({ img }) => {
    box(img, 1, 2, 14, 13, 4, WOOD);
    // front planks and a diagonal brace
    for (const y of [8, 11]) hline(img, 2, 13, y, WOOD[1]!);
    line(img, 3, 13, 12, 6, WOOD[1]!); line(img, 3, 12, 12, 5, WOOD[4]!);
    // steel corner brackets
    for (const [x, y] of [[1, 6], [13, 6], [1, 13], [13, 13]] as const) { rect(img, x, y, 2, 2, ST[3]!); setPixel(img, x, y, ST[5]!); }
    // stencil mark on the top
    hline(img, 5, 10, 3, OR[2]!);
    bolt(img, 3, 4, ST[4]!, ST[1]!);
  });
}

function barrel(): SpriteSheet {
  return prop('prop_barrel', 16, 20, ({ img }) => {
    shadeCylinder(img, 2, 5, 12, 13, OR, { minIndex: 1, ambient: 0.22 });
    // rounded top and bottom silhouette
    ellipse(img, 7.5, 5, 5.7, 2.4, OR[3]!);
    ellipse(img, 7.5, 5, 4.2, 1.5, OR[2]!);
    hline(img, 5, 9, 4, OR[4]!);
    // rolling hoops
    for (const y of [8, 14]) { hline(img, 2, 13, y, OR[1]!); hline(img, 2, 13, y + 1, OR[0]!); setPixel(img, 3, y, OR[3]!); }
    // hazard label band
    hline(img, 3, 12, 11, AM[3]!); hline(img, 3, 12, 12, AM[2]!); for (let x = 4; x < 12; x += 3) { setPixel(img, x, 11, INK[2]!); setPixel(img, x, 12, INK[2]!); }
    hline(img, 3, 12, 18, OR[0]!);
    hline(img, 4, 11, 17, OR[1]!);
  });
}

function cargoStack(): SpriteSheet {
  return prop('prop_cargo_stack', 34, 34, ({ img }) => {
    const container = (x: number, y: number, w: number, h: number, r: readonly string[], label: boolean): void => {
      box(img, x, y, w, h, 4, r);
      // vertical ribs on the front face
      for (let i = x + 3; i < x + w - 2; i += 3) { vline(img, i, y + 6, y + h - 2, r[2]!); vline(img, i + 1, y + 6, y + h - 2, r[1]!); }
      // frame rails
      hline(img, x, x + w - 1, y + 5, r[4]!); hline(img, x, x + w - 1, y + h - 1, r[0]!);
      if (label) { rect(img, x + 4, y + 8, 6, 3, W[3]!); hline(img, x + 5, x + 8, y + 9, INK[2]!); }
    };
    const BLUE = mk(['#10243e', '#1a4468', '#2a6f96', '#44a0bc', '#7ad0dc', '#c0f0f2'] as const);
    container(1, 15, 15, 17, OR, true);
    container(17, 15, 16, 17, BLUE, false);
    container(5, 1, 22, 14, OL, true);
    // lashing bar
    vline(img, 16, 16, 30, ST[1]!);
    setPixel(img, 16, 16, ST[4]!);
  });
}

// ---------------------------------------------------------------- console, screen wall

function consoleProp(): SpriteSheet {
  return prop('prop_console', 18, 24, ({ img, em }, f) => {
    // desk body
    box(img, 1, 14, 16, 9, 3, ST);
    // keyboard strip with a few lit keys
    rect(img, 3, 16, 12, 3, INK[2]!);
    for (let x = 4; x < 14; x += 2) setPixel(img, x, 17, ST[3]!);
    for (const [x, y, c] of [[5, 16, AM[3]!], [9, 18, CY[3]!], [12, 16, CY[3]!]] as const) { setPixel(img, x, y, c); setPixel(em, x, y, c); }
    // screen housing (tilted back): dark bezel with a teal display
    rect(img, 2, 1, 14, 12, ST[2]!); hline(img, 2, 15, 1, ST[4]!); vline(img, 2, 1, 12, ST[3]!); hline(img, 2, 15, 12, ST[0]!); vline(img, 15, 1, 12, ST[0]!);
    rect(img, 3, 2, 12, 9, INK[1]!);
    // display content: header bar, text lines, blinking cursor, moving scan line
    rect(img, 4, 3, 10, 7, CY[1]!); rect(em, 4, 3, 10, 7, CY[1]!);
    hline(img, 4, 13, 3, CY[3]!); hline(em, 4, 13, 3, CY[3]!);
    for (const [y, len] of [[5, 7], [7, 5], [9, 6]] as const) { hline(img, 5, 4 + len, y, CY[4]!); hline(em, 5, 4 + len, y, CY[3]!); }
    const sy = 4 + f * 2;
    hline(img, 4, 13, sy, CY[2]!); hline(em, 4, 13, sy, CY[2]!);
    if (f === 1) { setPixel(img, 12, 9, '#ffffff'); setPixel(em, 12, 9, CY[4]!); }
    bolt(img, 3, 21, ST[4]!, ST[0]!); bolt(img, 13, 21, ST[4]!, ST[0]!);
  }, { frames: 3, fps: 2 });
}

function screenWall(): SpriteSheet {
  return prop('prop_screen_wall', 52, 36, ({ img, em }, f) => {
    // wide wall display: steel frame, dark glass, a radar disc, bar graphs and a scrolling trace
    plate(img, 0, 0, 50, 32, ST, 1);
    rect(img, 2, 2, 46, 28, INK[1]!);
    rect(em, 2, 2, 46, 28, '#0c2a3a');
    hline(img, 2, 47, 2, INK[3]!);
    // grid
    for (let x = 6; x < 46; x += 8) { vline(img, x, 3, 29, INK[4]!); vline(em, x, 3, 29, '#12485e'); }
    for (let y = 7; y < 29; y += 7) { hline(img, 3, 46, y, INK[4]!); hline(em, 3, 46, y, '#12485e'); }
    // radar disc at left with a sweeping arm
    circle(img, 14, 16, 10, CY[0]!); circle(em, 14, 16, 10, CY[0]!);
    for (let a = 0; a < 360; a += 10) { const r = (a * Math.PI) / 180; const x = Math.round(14 + Math.cos(r) * 10), y = Math.round(16 + Math.sin(r) * 10); setPixel(img, x, y, CY[2]!); setPixel(em, x, y, CY[2]!); }
    circle(img, 14, 16, 5, CY[0]!);
    for (let a = 0; a < 360; a += 15) { const r = (a * Math.PI) / 180; const x = Math.round(14 + Math.cos(r) * 5), y = Math.round(16 + Math.sin(r) * 5); setPixel(img, x, y, CY[1]!); setPixel(em, x, y, CY[1]!); }
    const ang = (f * 100 * Math.PI) / 180 - 0.6;
    for (let r = 0; r <= 10; r++) { const x = Math.round(14 + Math.cos(ang) * r), y = Math.round(16 + Math.sin(ang) * r); setPixel(img, x, y, r > 6 ? CY[4]! : CY[3]!); setPixel(em, x, y, r > 6 ? CY[4]! : CY[3]!); }
    for (const [x, y] of [[19, 11], [10, 21], [17, 20]] as const) { const on = (x + f) % 3 !== 0; setPixel(img, x, y, on ? AM[3]! : AM[1]!); if (on) setPixel(em, x, y, AM[3]!); }
    // bar graph
    for (let k = 0; k < 6; k++) {
      const h = 3 + Math.floor(hash2(k, 1, 7) * 6) + (f + k) % 3;
      rect(img, 29 + k * 3, 29 - h, 2, h, k % 2 ? CY[3]! : CY[2]!); rect(em, 29 + k * 3, 29 - h, 2, h, k % 2 ? CY[3]! : CY[2]!);
    }
    // trace
    for (let x = 28; x < 47; x++) { const y = 9 + Math.round(Math.sin((x + f * 4) * 0.55) * 2.4); setPixel(img, x, y, AM[3]!); setPixel(em, x, y, AM[3]!); }
    // glass glare, upper left
    for (let k = 0; k < 6; k++) setPixel(img, 3 + k, 8 - k, '#1c3a52');
    for (const [x, y] of [[1, 1], [48, 1], [1, 30], [48, 30]] as const) setPixel(img, x, y, ST[4]!);
  }, { frames: 3, fps: 2, pad: 1 });
}

// ---------------------------------------------------------------- seating, tables, beds

function chair(): SpriteSheet {
  return prop('prop_chair', 14, 18, ({ img }) => {
    // swivel chair seen from the front: backrest, cushion, post and five-star base
    const T = TEAL;
    rect(img, 3, 1, 8, 7, T[3]!); hline(img, 3, 10, 1, T[5]!); vline(img, 3, 1, 7, T[4]!); hline(img, 3, 10, 7, T[1]!); vline(img, 10, 1, 7, T[2]!);
    hline(img, 4, 9, 3, T[4]!);
    box(img, 2, 8, 10, 5, 2, T);
    pole(img, 6, 13, 15, 2, ST, 1);
    hline(img, 2, 11, 16, ST[2]!); hline(img, 3, 10, 15, ST[1]!);
    setPixel(img, 2, 16, ST[0]!); setPixel(img, 11, 16, ST[0]!); setPixel(img, 6, 16, ST[4]!);
  });
}

function table(): SpriteSheet {
  return prop('prop_table', 34, 22, ({ img, em }) => {
    // legs first, then the top with a lit rim
    for (const x of [3, 28]) { pole(img, x, 13, 19, 3, WOOD, 1); }
    box(img, 1, 3, 32, 13, 8, WOOD);
    // plank seams across the top
    for (const x of [9, 17, 25]) vline(img, x, 4, 9, WOOD[3]!);
    hline(img, 2, 31, 4, WOOD[5]!);
    // props on the table: a mug, a plate, a datapad
    rect(img, 6, 5, 3, 3, TEAL[4]!); hline(img, 6, 8, 5, TEAL[5]!); setPixel(img, 9, 6, TEAL[3]!);
    ellipse(img, 16, 7, 3.5, 1.6, W[3]!); ellipse(img, 16, 7, 2.2, 1, W[2]!);
    rect(img, 23, 5, 5, 4, ST[1]!); rect(img, 24, 6, 3, 2, CY[3]!); rect(em, 24, 6, 3, 2, CY[2]!);
  });
}

function bench(): SpriteSheet {
  return prop('prop_bench', 34, 18, ({ img }) => {
    for (const x of [3, 28]) { rect(img, x, 9, 3, 7, ST[2]!); vline(img, x, 9, 15, ST[4]!); vline(img, x + 2, 9, 15, ST[0]!); hline(img, x - 1, x + 3, 16, ST[1]!); }
    box(img, 1, 3, 32, 8, 4, WOOD);
    hline(img, 2, 31, 4, WOOD[5]!);
    for (const x of [11, 22]) vline(img, x, 4, 6, WOOD[3]!);
    hline(img, 2, 31, 10, WOOD[0]!);
  });
}

function bunk(): SpriteSheet {
  return prop('prop_bunk', 34, 30, ({ img }) => {
    // posts
    for (const x of [1, 30]) pole(img, x, 1, 27, 3, WOOD, 1);
    // lower bunk (amber blanket), upper bunk (teal blanket)
    const bed = (y: number, blanket: readonly string[]): void => {
      rect(img, 4, y + 5, 26, 3, WOOD[2]!); hline(img, 4, 29, y + 5, WOOD[4]!); hline(img, 4, 29, y + 7, WOOD[0]!); // frame board
      box(img, 4, y, 26, 6, 3, blanket);
      for (const x of [14, 18, 22]) vline(img, x, y + 1, y + 4, blanket[1]!);
      rect(img, 5, y + 1, 7, 3, W[3]!); hline(img, 5, 11, y + 1, W[4]!); hline(img, 5, 11, y + 3, W[1]!); // pillow
    };
    bed(15, mk(['#4a2408', '#8a4b12', '#d9822b', '#ffb85c', '#ffe2a8', '#fff4d0'] as const));
    bed(3, TEAL);
    // ladder at the right end, feet
    for (let y = 6; y < 24; y += 3) hline(img, 30, 32, y, WOOD[4]!);
    vline(img, 32, 5, 25, WOOD[2]!);
    rect(img, 1, 27, 3, 2, WOOD[0]!); rect(img, 30, 27, 3, 2, WOOD[0]!);
  });
}

function locker(): SpriteSheet {
  return prop('prop_locker', 16, 32, ({ img, em }) => {
    box(img, 2, 1, 12, 30, 3, ST);
    // door seam, vents, handle, number plate and a status LED
    vline(img, 8, 6, 29, ST[0]!);
    for (let k = 0; k < 3; k++) { hline(img, 4, 6, 7 + k * 2, ST[0]!); hline(img, 4, 6, 8 + k * 2, ST[4]!); hline(img, 10, 12, 7 + k * 2, ST[0]!); hline(img, 10, 12, 8 + k * 2, ST[4]!); }
    rect(img, 4, 16, 2, 4, ST[4]!); rect(img, 10, 16, 2, 4, ST[4]!);
    vline(img, 5, 16, 19, ST[1]!); vline(img, 11, 16, 19, ST[1]!);
    rect(img, 4, 22, 3, 2, CY[3]!); setPixel(img, 4, 22, CY[4]!);
    setPixel(img, 11, 23, OR[3]!); setPixel(em, 11, 23, OR[3]!); setPixel(em, 5, 22, CY[3]!);
    // cyan service band
    hline(img, 2, 13, 27, CY[2]!); hline(img, 2, 13, 28, CY[1]!);
    hline(img, 2, 13, 30, ST[0]!);
  });
}

export function installInterior(define: (id: string, f: () => SpriteSheet) => void): void {
  define('prop_crate', crate);
  define('prop_barrel', barrel);
  define('prop_cargo_stack', cargoStack);
  define('prop_console', consoleProp);
  define('prop_screen_wall', screenWall);
  define('prop_chair', chair);
  define('prop_table', table);
  define('prop_bench', bench);
  define('prop_bunk', bunk);
  define('prop_locker', locker);
}

