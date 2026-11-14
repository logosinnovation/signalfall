// Natural props: trees, bushes, flowers, rocks, pots, crystals, hydroponics.

import type { SpriteSheet } from '../../contracts/art';
import { PAL, setPixel, rect, hline, vline, line, polygon, stamp } from '../lib/index';
import { prop } from '../env/kit';
import { blob, pole, GRASS, WOOD, ST, CY, VI, OR, ROCK, bolt } from './pk';

// ---------------------------------------------------------------- trees

function treeRound(): SpriteSheet {
  return prop('prop_tree_round', 32, 42, ({ img }) => {
    // trunk with a root flare
    pole(img, 14, 26, 38, 4, WOOD);
    stamp(img, ['aaaaaa', 'abccdd'], 13, 38, { a: WOOD[2]!, b: WOOD[3]!, c: WOOD[2]!, d: WOOD[1]! });
    hline(img, 12, 19, 39, WOOD[1]!);
    setPixel(img, 12, 39, WOOD[0]!); setPixel(img, 19, 39, WOOD[0]!);
    // bark notch
    setPixel(img, 15, 31, WOOD[1]!); setPixel(img, 15, 32, WOOD[1]!);
    // canopy: five lobes shaded as one mass
    blob(img, [
      { cx: 16, cy: 12.5, rx: 12.5, ry: 11.5 },
      { cx: 8, cy: 18, rx: 7.5, ry: 7 },
      { cx: 24, cy: 18, rx: 7.5, ry: 7 },
      { cx: 16, cy: 21, rx: 11, ry: 6 },
      { cx: 12, cy: 8, rx: 7, ry: 6 },
    ], GRASS, { seed: 11, noise: 0.4, clump: 3, minIndex: 1, maxIndex: 5, ambient: 0.14, gain: 0.85, dither: 0.35 });
    // leaf glints top-left, shadow notch under the canopy on the trunk
    for (const [x, y] of [[9, 7], [12, 4], [17, 5], [6, 12], [11, 11]] as const) { setPixel(img, x, y, GRASS[5]!); setPixel(img, x + 1, y, GRASS[4]!); }
    hline(img, 14, 17, 27, WOOD[0]!);
  }, { outline: 'full' });
}

function treePalm(): SpriteSheet {
  return prop('prop_tree_palm', 32, 48, ({ img }) => {
    // curved trunk: segments leaning right as they rise
    const pts: [number, number][] = [];
    for (let k = 0; k <= 30; k++) { const t = k / 30; pts.push([14 + 3 * t * t * 1.2 + 1 * t, 45 - 31 * t]); }
    pts.forEach(([x, y], k) => {
      const w = k < 6 ? 4 : 3;
      const xi = Math.round(x);
      for (let i = 0; i < w; i++) setPixel(img, xi + i, Math.round(y), i === 0 ? WOOD[4]! : i === w - 1 ? WOOD[1]! : WOOD[3]!);
      if (k % 4 === 0) { setPixel(img, xi, Math.round(y), WOOD[2]!); setPixel(img, xi + w - 1, Math.round(y), WOOD[0]!); }
    });
    stamp(img, ['aabbbb', 'abbccd'], 12, 44, { a: WOOD[3]!, b: WOOD[2]!, c: WOOD[1]!, d: WOOD[0]! });
    // crown centre at about (18, 13)
    const cx = 18, cy = 13;
    // fronds: [angle(deg), length, droop]
    const fronds: [number, number, number][] = [[-170, 12, 7], [-135, 13, 5], [-100, 9, 2], [-60, 11, 3], [-20, 13, 6], [10, 11, 9], [165, 11, 9], [-80, 7, 0]];
    for (const [ang, len, droop] of fronds) {
      const a = (ang * Math.PI) / 180;
      let prev: [number, number] = [cx, cy];
      for (let s = 1; s <= len; s++) {
        const t = s / len;
        const x = cx + Math.cos(a) * s;
        const y = cy + Math.sin(a) * s + droop * t * t;
        const px = Math.round(x), py = Math.round(y);
        const up = Math.sin(a) < -0.5;
        setPixel(img, px, py, up ? GRASS[4]! : GRASS[3]!);
        // leaflets hang below the rib, shorter toward the tip
        const L = Math.max(1, Math.round((1 - t) * 3 + 0.5));
        for (let k = 1; k <= L; k++) setPixel(img, px, py + k, k === L ? GRASS[1]! : GRASS[2]!);
        if (s % 2 === 0) setPixel(img, px, py - 1, GRASS[5]!);
        prev = [x, y];
      }
      void prev;
    }
    // coconuts
    for (const [x, y] of [[17, 14], [19, 15], [18, 16]] as const) { setPixel(img, x, y, WOOD[2]!); setPixel(img, x, y + 1, WOOD[0]!); }
    setPixel(img, 17, 14, WOOD[4]!);
  }, { outline: 'full' });
}

function bushSprite(id: string, berries: boolean): SpriteSheet {
  return prop(id, 16, 16, ({ img }) => {
    blob(img, [{ cx: 8, cy: 8, rx: 6.5, ry: 5.5 }, { cx: 4.5, cy: 10, rx: 4, ry: 3.5 }, { cx: 11.5, cy: 10, rx: 4, ry: 3.5 }],
      GRASS, { seed: 5, noise: 0.35, clump: 2, minIndex: 1, maxIndex: 5, ambient: 0.22, dither: 0.3 });
    if (berries) for (const [x, y] of [[5, 8], [9, 6], [10, 11], [7, 11]] as const) { setPixel(img, x, y, RD()); setPixel(img, x + 1, y + 1, '#8a1b30'); }
    hline(img, 3, 12, 13, GRASS[1]!);
  }, { outline: 'full' });
}
const RD = (): string => '#ff5a5f';

function flowers(): SpriteSheet {
  return prop('prop_flowers', 16, 14, ({ img }) => {
    // leaf bed
    blob(img, [{ cx: 8, cy: 10, rx: 6.5, ry: 2.6 }], GRASS, { seed: 2, noise: 0.3, minIndex: 1, maxIndex: 4, ambient: 0.3 });
    const flower = (x: number, y: number, c: string, hi: string): void => {
      vline(img, x, y + 1, y + 6, GRASS[2]!);
      stamp(img, ['.h.', 'hyh', '.c.'], x - 1, y - 1, { h: hi, y: '#ffd45c', c });
      setPixel(img, x, y - 1, hi);
    };
    flower(4, 4, '#ff8fc8', '#ffd0ea');
    flower(8, 2, '#ffffff', '#ffffff');
    flower(12, 4, '#b894ff', '#e2d2ff');
    flower(6, 6, '#ffd45c', '#fff0b0');
    flower(10, 6, '#ff8fc8', '#ffd0ea');
  }, { outline: 'full' });
}

// ---------------------------------------------------------------- rocks

function rockSprite(id: string, w: number, h: number, big: boolean, r: readonly string[]): SpriteSheet {
  return prop(id, w, h, ({ img }) => {
    const sp = big
      ? [{ cx: 11, cy: 13, rx: 9, ry: 8, rz: 8 }, { cx: 21, cy: 15, rx: 8, ry: 6.5, rz: 6 }, { cx: 16, cy: 8.5, rx: 6.5, ry: 5.5, rz: 7 }]
      : [{ cx: 8, cy: 6.5, rx: 6, ry: 4.5, rz: 5 }, { cx: 11, cy: 8, rx: 3.5, ry: 3, rz: 3 }];
    blob(img, sp, r, { seed: 17, noise: 0.1, minIndex: 1, maxIndex: 5, ambient: 0.18, gain: 0.75, dither: 0 });
    if (big) {
      // facet crack and chips
      line(img, 12, 5, 13, 9, r[0]!); line(img, 13, 9, 11, 12, r[0]!);
      for (const [x, y] of [[8, 6], [9, 5], [16, 4]] as const) setPixel(img, x, y, r[5]!);
    } else { setPixel(img, 6, 3, r[5]!); setPixel(img, 7, 3, r[4]!); }
  }, { outline: 'full' });
}

// ---------------------------------------------------------------- pot, hydroponics, crystal

function plantPot(): SpriteSheet {
  return prop('prop_plant_pot', 16, 22, ({ img }) => {
    // leaves behind the rim
    const lf = (rows: string[], x: number, y: number): void => stamp(img, rows, x, y, { a: GRASS[5]!, b: GRASS[4]!, c: GRASS[3]!, d: GRASS[2]!, e: GRASS[1]! });
    lf(['..ab.', '.abcd', 'abcde', '.cde.', '..d..'], 1, 1);
    lf(['.ba..', 'dcba.', 'edcba', '.edc.', '..e..'], 8, 3);
    lf(['..a.', '.bc.', '.cde', '..e.'], 6, 1);
    stamp(img, ['b', 'c', 'd'], 8, 8, { b: GRASS[3]!, c: GRASS[2]!, d: GRASS[1]! });
    // terracotta pot: tapered, lit left
    const w0 = 12;
    for (let y = 11; y < 20; y++) {
      const inset = Math.floor((y - 12) / 4);
      const x0 = 2 + Math.max(0, inset), x1 = 2 + w0 - 1 - Math.max(0, inset);
      for (let x = x0; x <= x1; x++) {
        const t = (x - x0) / Math.max(1, x1 - x0);
        setPixel(img, x, y, t < 0.2 ? OR[3]! : t < 0.6 ? OR[2]! : t < 0.88 ? OR[1]! : OR[0]!);
      }
    }
    rect(img, 1, 10, 14, 3, OR[2]!); hline(img, 1, 14, 10, OR[4]!); hline(img, 1, 14, 12, OR[1]!); vline(img, 1, 10, 12, OR[3]!); vline(img, 14, 10, 12, OR[0]!);
    hline(img, 3, 12, 11, OR[3]!);
    hline(img, 4, 11, 20, OR[0]!);
  }, { outline: 'full' });
}

function hydroPlants(): SpriteSheet {
  return prop('prop_hydro_plants', 32, 28, ({ img, em }) => {
    // grow-light bar (emissive magenta-white) on two posts
    pole(img, 2, 3, 24, 2, ST, 1); pole(img, 28, 3, 24, 2, ST, 1);
    rect(img, 2, 2, 28, 4, ST[2]!); hline(img, 2, 29, 2, ST[4]!); hline(img, 2, 29, 5, ST[0]!);
    rect(img, 4, 4, 24, 1, '#ffd8f4'); rect(em, 4, 4, 24, 1, '#ff9ae6');
    for (let x = 6; x < 28; x += 6) { setPixel(img, x, 3, '#ff9ae6'); setPixel(em, x, 3, '#ff7ad8'); }
    // tray: steel box with a dark soil bed
    rect(img, 1, 19, 30, 7, ST[2]!); hline(img, 1, 30, 19, ST[4]!); hline(img, 1, 30, 25, ST[0]!); vline(img, 1, 19, 25, ST[3]!); vline(img, 30, 19, 25, ST[0]!);
    rect(img, 3, 20, 26, 2, '#5b3f30'); hline(img, 3, 28, 20, '#7c573d');
    hline(img, 2, 29, 23, ST[1]!);
    for (const x of [6, 15, 24]) bolt(img, x, 24);
    // plants: four clusters under the light
    const plant = (x: number, h: number, s: number): void => {
      vline(img, x, 20 - h, 20, GRASS[2]!);
      blob(img, [{ cx: x, cy: 20 - h, rx: 3.5, ry: 2.8 }, { cx: x - 2.5, cy: 21 - h, rx: 2.5, ry: 2 }, { cx: x + 2.5, cy: 21 - h, rx: 2.5, ry: 2 }], GRASS, { seed: s, noise: 0.3, minIndex: 1, maxIndex: 5, ambient: 0.3 });
    };
    plant(6, 6, 1); plant(12, 9, 2); plant(19, 7, 3); plant(25, 10, 4);
    for (const [x, y] of [[12, 8], [25, 7]] as const) { setPixel(img, x, y, '#ff5a5f'); setPixel(img, x + 1, y + 1, '#ff9a9a'); }
  }, { outline: 'full' });
}

function crystal(): SpriteSheet {
  return prop('prop_crystal', 18, 30, ({ img, em }, f) => {
    const pulse = [0, 1, 2, 1][f]!;
    // rocky mound the crystals grow from
    blob(img, [{ cx: 8, cy: 24, rx: 7.2, ry: 3.2, rz: 3 }], ROCK, { seed: 4, noise: 0.1, minIndex: 1, maxIndex: 5, ambient: 0.2, gain: 0.8, dither: 0 });
    // each prism: pointed top, lit left facet, darker right facet; cx is the facet split
    const prism = (pts: [number, number][], split: number, lit: string, dark: string, edge: string): void => {
      polygon(img, pts, dark);
      polygon(img, pts.map(([x, y]) => [Math.min(x, split), y] as [number, number]), lit);
      for (let i = 0; i < pts.length - 2; i++) { const [x0, y0] = pts[i]!, [x1, y1] = pts[i + 1]!; if (x1 <= split) line(img, x0, y0, x1, y1, edge); }
    };
    prism([[3, 25], [2, 15], [4, 10], [7, 15], [7, 25]], 5, VI[3]!, VI[2]!, VI[4]!);
    prism([[9, 25], [9, 17], [12, 13], [14, 18], [14, 25]], 11, VI[3]!, VI[2]!, VI[4]!);
    const main: [number, number][] = [[8, 0], [5, 7], [5, 24], [12, 24], [12, 8]];
    polygon(img, main, CY[1]!);
    polygon(img, [[8, 0], [5, 7], [5, 24], [8, 24], [8, 6]], CY[3]!);
    polygon(img, [[8, 0], [8, 6], [8, 24], [12, 24], [12, 8]], CY[2]!);
    line(img, 8, 0, 5, 7, CY[4]!); line(img, 5, 7, 5, 23, CY[4]!);
    line(img, 8, 0, 12, 8, CY[3]!);
    line(img, 8, 6, 8, 23, CY[1]!);
    // glowing core (emissive, pulses)
    const cc = [CY[3]!, CY[4]!, '#ffffff'][pulse]!;
    vline(img, 7, 10, 20, cc); vline(em, 7, 10, 20, CY[4]!);
    vline(img, 9, 12, 19, CY[4]!); vline(em, 9, 12, 19, CY[3]!);
    if (pulse === 2) { setPixel(em, 6, 15, CY[3]!); setPixel(em, 10, 15, CY[3]!); setPixel(img, 6, 15, CY[4]!); setPixel(img, 10, 15, CY[4]!); }
    setPixel(em, 4, 14, VI[3]!); setPixel(em, 11, 19, VI[3]!); setPixel(img, 4, 14, VI[4]!); setPixel(img, 11, 19, VI[4]!);
  }, { frames: 4, fps: 3, outline: 'full', pad: 1 });
}

export function installNature(define: (id: string, f: () => SpriteSheet) => void): void {
  define('prop_tree_round', treeRound);
  define('prop_tree_palm', treePalm);
  define('prop_bush', () => bushSprite('prop_bush', false));
  define('prop_bush_berries', () => bushSprite('prop_bush_berries', true));
  define('prop_flowers', flowers);
  define('prop_rock_small', () => rockSprite('prop_rock_small', 16, 13, false, ROCK));
  define('prop_rock_big', () => rockSprite('prop_rock_big', 32, 24, true, ROCK));
  define('prop_rock_small_moon', () => rockSprite('prop_rock_small_moon', 16, 13, false, PAL.regolith));
  define('prop_rock_big_moon', () => rockSprite('prop_rock_big_moon', 32, 24, true, PAL.regolith));
  define('prop_plant_pot', plantPot);
  define('prop_hydro_plants', hydroPlants);
  define('prop_crystal', crystal);
}

