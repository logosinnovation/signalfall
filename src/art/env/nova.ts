// Nova Galactica: moon surface, landing pad, habitat exterior and interiors, hangar, Station X.

import type { TextureDef } from '../../contracts/art';
import { PAL, createImage, cloneImage, setPixel, hash2, fbm, rect, hline, vline, stamp, bayer, circle } from '../lib/index';
import { T, GLASS, CARPET, SAGE, SAND, DIRT, GRASS, CONC, RUST, ground, tex, wslab, paint, grain, stain, type Img } from './kit';
import { regolithTile, habWallTile, W } from './moon';
import { pavers, type Row } from './earth';

const R = PAL.regolith;
const ST = PAL.steel;
const CY = PAL.cyan;
const AM = PAL.amber;

// ---------------------------------------------------------------- regolith family

function regolithDark(): TextureDef {
  const mkT = (v: number, peb: boolean): Img => {
    const img = ground({ r: R, seed: 701, vseed: v, mid: 1.8, amp: 0.35, cell: 8, oct: 2, relief: 0.1, vamp: 0.25, speck: 0.02, glint: 0.012, dither: 0.1 });
    if (peb) stamp(img, ['.la.', 'lamd', '.mdd', '..ss'], 5, 6, { l: R[4]!, a: R[3]!, m: R[2]!, d: R[0]!, s: R[0]! });
    return img;
  };
  return tex('t_moon_regolith_dark', mkT(1, false), { variants: [mkT(2, true), mkT(3, false), mkT(4, false)] });
}

function crater(): TextureDef {
  const A = regolithTile(50, [{ cx: 7.5, cy: 7.5, r: 4.1, depth: 1.3 }], [{ x: 12, y: 3, size: 0 }]);
  const B = regolithTile(51, [{ cx: 6.5, cy: 7.5, r: 2.8, depth: 1.0 }, { cx: 11.5, cy: 11.5, r: 1.6, depth: 0.8 }]);
  const C = regolithTile(52, [{ cx: 8.5, cy: 8, r: 3.3, depth: 1.15 }], [{ x: 3, y: 12, size: 1 }]);
  return tex('t_moon_crater', A, { variants: [B, C] });
}

function moonPath(): TextureDef {
  const rows: Row[] = [{ y: 0, h: 8, starts: [0, 9] }, { y: 8, h: 8, starts: [4, 12] }];
  const dust = (img: Img, seed: number): Img => { grain(img, seed, 0.02, 0.025, R, [R[2]!, R[3]!]); return img; };
  return tex('t_moon_path', dust(pavers(1, rows, 3, 0, R, R), 5), {
    variants: [dust(pavers(2, rows, 3, 0, R, R), 6), dust(pavers(3, rows, 3, 0, R, R), 7), dust(pavers(4, rows, 3, 0, R, R), 8)],
  });
}

// ---------------------------------------------------------------- landing pad (amber lamp in every lit tile)

function padPlate(seed: number, kind: 'plain' | 'bolts' | 'chevron' | 'scuff', lamp: boolean): { img: Img; em: Img } {
  const img = ground({ r: CONC, seed: 711, vseed: seed, mid: 1.9, amp: 0.2, cell: 8, oct: 2, vamp: 0.15, speck: 0.012, glint: 0.01 });
  hline(img, 0, 15, 0, CONC[3]!); vline(img, 0, 0, 15, CONC[3]!);
  hline(img, 0, 15, 15, CONC[0]!); vline(img, 15, 0, 15, CONC[0]!);
  hline(img, 1, 14, 14, CONC[1]!); vline(img, 14, 1, 14, CONC[1]!);
  if (kind === 'bolts') for (const [x, y] of [[2, 2], [12, 2], [2, 12], [12, 12]] as const) { setPixel(img, x, y, CONC[5]!); setPixel(img, x + 1, y + 1, CONC[0]!); }
  if (kind === 'chevron') stamp(img, ['a....a', '.a..a.', '..aa..'], 5, 10, { a: AM[2]! });
  if (kind === 'scuff') { stamp(img, ['d.d', '.d.'], 3, 11, { d: CONC[1]! }); setPixel(img, 11, 3, CONC[1]!); setPixel(img, 12, 3, CONC[1]!); }
  const em = createImage(T, T);
  if (lamp) {
    // recessed lamp socket (fixed position, identical in all variants so the shared glow mask is valid)
    rect(img, 6, 6, 4, 4, CONC[0]!);
    rect(img, 7, 7, 2, 2, AM[4]!);
    setPixel(img, 7, 7, '#fff3d0');
    hline(img, 6, 9, 9, CONC[3]!); // lit lower lip
    rect(em, 7, 7, 2, 2, AM[3]!);
  }
  return { img, em };
}

function pad(): TextureDef {
  const a = padPlate(1, 'plain', true);
  return tex('t_moon_pad', a.img, {
    variants: [padPlate(2, 'bolts', true).img, padPlate(3, 'plain', true).img, padPlate(4, 'scuff', true).img],
    emissive: a.em,
  });
}
function padPlain(): TextureDef {
  const a = padPlate(1, 'plain', false).img;
  return tex('t_moon_pad_plain', a, { variants: [padPlate(2, 'bolts', false).img, a, padPlate(3, 'chevron', false).img, padPlate(4, 'scuff', false).img] });
}
function padLine(): TextureDef {
  const img = padPlate(5, 'plain', false).img;
  rect(img, 0, 6, 16, 3, AM[2]!); hline(img, 0, 15, 6, AM[3]!); hline(img, 0, 15, 8, AM[1]!);
  for (let x = 0; x < 16; x++) if (hash2(x, 4, 712) < 0.18) setPixel(img, x, 7, AM[1]!);
  return tex('t_moon_pad_line', img);
}

// ---------------------------------------------------------------- metal walkway

function walkway(seed: number, kind: 'plain' | 'grate' | 'bolts'): Img {
  const img = createImage(T, T, ST[2]!);
  paint(img, ST, (x, y) => 2.0 + (fbm(x, y, 720, 4, 2, T) - 0.5) * 0.6, 0.3);
  // diamond tread: sparse lit diamonds, no dark noise
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const k = (x + y) % 4, k2 = (x - y + 16) % 4;
    if (k === 0 && k2 === 0) setPixel(img, x, y, ST[3]!);
    else if (k === 1 && k2 === 3) setPixel(img, x, y, ST[1]!);
  }
  // edge frame (identical in every variant)
  hline(img, 0, 15, 0, ST[3]!); vline(img, 0, 0, 15, ST[3]!);
  hline(img, 0, 15, 15, ST[0]!); vline(img, 15, 0, 15, ST[0]!);
  if (kind === 'grate') {
    rect(img, 4, 4, 8, 8, PAL.ink[1]!);
    for (let y = 5; y < 12; y += 2) hline(img, 4, 11, y, ST[3]!);
    hline(img, 3, 12, 3, ST[1]!); hline(img, 3, 12, 12, ST[4]!); vline(img, 3, 3, 12, ST[1]!); vline(img, 12, 3, 12, ST[4]!);
  } else if (kind === 'bolts') {
    for (const [x, y] of [[2, 2], [12, 2], [2, 12], [12, 12]] as const) { setPixel(img, x, y, ST[5]!); setPixel(img, x + 1, y + 1, ST[0]!); }
  }
  void seed;
  return img;
}
function metal(): TextureDef {
  return tex('t_moon_metal', walkway(1, 'plain'), { variants: [walkway(2, 'plain'), walkway(3, 'bolts'), walkway(4, 'grate')] });
}

// ---------------------------------------------------------------- habitat wall (lit windows), roof, dome

function habWallLit(kind: 'plain' | 'vent' | 'stencil'): { img: Img; em: Img } {
  const { img, em } = habWallTile('plain');
  const out = cloneImage(img);
  // ribbon window in the upper panel: rows 4..12, two panes split by a mullion
  const pane = (x0: number, x1: number, silhouette: boolean): void => {
    for (let y = 5; y <= 11; y++) for (let x = x0; x <= x1; x++) {
      const t = (y - 5) / 6;
      const c = t < 0.34 ? AM[4]! : t < 0.72 ? AM[3]! : AM[2]!;
      setPixel(out, x, y, c);
      setPixel(em, x, y, c);
    }
    if (silhouette) {
      // potted plant silhouette on the sill, inside the glow
      for (const [x, y] of [[x0 + 2, 11], [x0 + 3, 11], [x0 + 2, 10], [x0 + 3, 10], [x0 + 1, 9], [x0 + 4, 9], [x0 + 2, 8], [x0 + 3, 9]] as const) { setPixel(out, x, y, AM[1]!); setPixel(em, x, y, AM[2]!); }
    } else {
      hline(out, x0, x1, 8, AM[2]!); hline(em, x0, x1, 8, AM[3]!); // a shelf
    }
  };
  pane(2, 6, true);
  pane(9, 13, false);
  // frame: dark housing around the panes, lit sill
  hline(out, 1, 14, 4, W[0]!); hline(out, 1, 14, 12, W[4]!); vline(out, 1, 4, 12, W[0]!); vline(out, 14, 4, 12, W[3]!);
  vline(out, 7, 5, 11, W[2]!); vline(out, 8, 5, 11, W[1]!);
  // remove the old panel seam bleeding into the window row
  if (kind === 'vent') {
    rect(out, 4, 21, 8, 4, W[2]!);
    for (let k = 0; k < 2; k++) { hline(out, 5, 10, 21 + k * 2, W[0]!); hline(out, 5, 10, 22 + k * 2, W[4]!); }
  } else if (kind === 'stencil') {
    stamp(out, ['.ooo.', 'o...o', 'o.oo.', 'o...o', '.ooo.'].map((s) => s.replace(/o/g, 'n')), 5, 21, { n: '#3a4778' });
  }
  return { img: out, em };
}

function habLit(): TextureDef {
  const a = habWallLit('plain');
  return tex('t_hab_wall_lit', a.img, { variants: [habWallLit('plain').img, habWallLit('vent').img, a.img, habWallLit('stencil').img], emissive: a.em });
}

function roofTile(kind: 'plain' | 'solar' | 'vent' | 'hatch', seed: number): Img {
  const img = createImage(T, T, W[3]!);
  paint(img, W, (x, y) => 3.0 + (fbm(x, y, 730, 8, 2, T) - 0.5) * 0.7, 0.3);
  grain(img, seed, 0.03, 0.03, W, [W[3]!]);
  // panel seams at the tile border, quarter seams at 8
  hline(img, 0, 15, 0, W[4]!); vline(img, 0, 0, 15, W[4]!);
  hline(img, 0, 15, 15, W[1]!); vline(img, 15, 0, 15, W[1]!);
  hline(img, 1, 14, 14, W[2]!); vline(img, 14, 1, 14, W[2]!);
  if (kind === 'solar') {
    for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) {
      const gx = (x - 2) % 5, gy = (y - 2) % 5;
      const line = gx === 4 || gy === 4;
      setPixel(img, x, y, line ? PAL.ink[3]! : ((x + y) % 7 === 0 ? CY[2]! : '#27407a'));
    }
    hline(img, 2, 13, 2, '#4a69b8'); vline(img, 2, 2, 13, '#3a58a6');
  } else if (kind === 'vent') {
    circle(img, 7.5, 7.5, 5, W[1]!); circle(img, 7.5, 7.5, 4, W[2]!);
    for (let k = -3; k <= 3; k += 2) hline(img, 5 + Math.abs(k) / 2 | 0, 10 - (Math.abs(k) / 2 | 0), 7 + k, W[0]!);
    setPixel(img, 4, 5, W[4]!); setPixel(img, 5, 4, W[4]!);
  } else if (kind === 'hatch') {
    rect(img, 3, 3, 10, 10, W[2]!); hline(img, 3, 12, 3, W[4]!); vline(img, 3, 3, 12, W[4]!); hline(img, 3, 12, 12, W[0]!); vline(img, 12, 3, 12, W[0]!);
    hline(img, 6, 9, 7, W[0]!); hline(img, 6, 9, 8, W[4]!);
    stamp(img, ['aa', 'a.'], 4, 4, { a: PAL.orange[3]! });
  }
  return img;
}
function habRoof(): TextureDef {
  const a = roofTile('plain', 1);
  return tex('t_hab_roof', a, { variants: [a, roofTile('plain', 2), roofTile('solar', 3), roofTile('vent', 4), roofTile('hatch', 5)] });
}

function domeTile(kind: 'plain' | 'glare' | 'crack'): Img {
  const img = createImage(T, T);
  paint(img, GLASS, (x, y) => 2.6 + (fbm(x, y, 740, 8, 2, T) - 0.5) * 0.7 - (y / 16) * 0.35, 0.4);
  // lattice: steel frame on the top and left border, shaded one on bottom/right
  hline(img, 0, 15, 0, ST[3]!); vline(img, 0, 0, 15, ST[3]!);
  hline(img, 0, 15, 15, ST[1]!); vline(img, 15, 0, 15, ST[1]!);
  hline(img, 1, 14, 1, ST[4]!); vline(img, 1, 1, 14, ST[4]!);
  hline(img, 1, 14, 14, GLASS[0]!); vline(img, 14, 1, 14, GLASS[0]!);
  if (kind === 'glare') {
    const o = 0;
    for (let k = 0; k < 6; k++) { setPixel(img, 3 + k + o, 11 - k, GLASS[5]!); setPixel(img, 4 + k + o, 11 - k, GLASS[4]!); }
    for (let k = 0; k < 3; k++) setPixel(img, 7 + k, 12 - k, GLASS[4]!);
  } else if (kind === 'crack') {
    for (const [x, y] of [[8, 4], [7, 5], [7, 6], [6, 7], [6, 8], [5, 9], [8, 6], [9, 7]] as const) setPixel(img, x, y, GLASS[5]!);
    setPixel(img, 7, 7, GLASS[0]!);
  }
  return img;
}
function dome(): TextureDef {
  return tex('t_dome_glass', domeTile('plain'), { variants: [domeTile('glare'), domeTile('plain'), domeTile('plain'), domeTile('glare'), domeTile('crack')] });
}

// ---------------------------------------------------------------- interiors

function messTile(seed: number, kind: 'plain' | 'stain' | 'scuff'): Img {
  const img = createImage(T, T);
  const CREAM = SAND, TEAL = SAGE;
  for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
    const r = (tx + ty) % 2 === 0 ? CREAM : TEAL;
    const b = (tx + ty) % 2 === 0 ? 3 : 2.6;
    const x = tx * 8, y = ty * 8;
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      let k = Math.floor(b + (hash2(x + i, y + j, seed) - 0.5) * 0.7 + 0.0);
      if (j === 0 || i === 0) k += 1;
      if (j === 7 || i === 7) k -= 1;
      setPixel(img, x + i, y + j, r[Math.max(0, Math.min(5, k))]!);
    }
  }
  if (kind === 'stain') stain(img, 8, 8, 3.2, seed, SAND[1]!, SAND[2]!);
  if (kind === 'scuff') { stamp(img, ['d.d', '.d.'], 3, 3, { d: SAND[1]! }); setPixel(img, 11, 11, SAND[1]!); }
  return img;
}
function messFloor(): TextureDef {
  const a = messTile(1, 'plain');
  return tex('t_int_floor_tile', a, { variants: [a, messTile(2, 'scuff'), messTile(3, 'plain'), messTile(4, 'stain')] });
}

function carpetTile(seed: number, kind: 'plain' | 'rug'): Img {
  const img = createImage(T, T);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    // 2px woven weave: alternating light/dark nubs, very low contrast
    let i = 2 + (fbm(x, y, 750, 8, 2, T) - 0.5) * 0.5;
    const wv = ((x >> 1) + (y >> 1)) % 2 === 0;
    i += wv ? 0.16 : -0.05;
    if (hash2(x, y, seed) < 0.03) i -= 0.7;
    setPixel(img, x, y, CARPET[Math.max(0, Math.min(5, Math.floor(i)))]!);
  }
  if (kind === 'rug') {
    // woven diamond motif in warm amber, interior
    for (let y = 3; y < 13; y++) for (let x = 3; x < 13; x++) {
      const d = Math.abs(x - 7.5) + Math.abs(y - 7.5);
      if (d > 4 && d < 5.2) setPixel(img, x, y, AM[2]!);
      else if (d < 1.6) setPixel(img, x, y, AM[3]!);
    }
  }
  return img;
}
function carpet(): TextureDef {
  const a = carpetTile(1, 'plain');
  return tex('t_int_floor_carpet', a, { variants: [carpetTile(2, 'plain'), a, carpetTile(3, 'plain'), carpetTile(4, 'rug')] });
}

function labTile(seed: number, kind: 'plain' | 'drain' | 'scuff'): Img {
  const img = createImage(T, T);
  for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
    const x = tx * 8, y = ty * 8;
    rect(img, x, y, 8, 8, W[3]!);
    hline(img, x, x + 7, y, W[4]!); vline(img, x, y, y + 7, W[4]!);
    hline(img, x + 1, x + 7, y + 7, W[2]!); vline(img, x + 7, y + 1, y + 7, W[2]!);
    // cyan grout line along the lower/right joint
    hline(img, x, x + 7, y + 7, CY[1]!); vline(img, x + 7, y, y + 7, CY[1]!);
    for (let k = 0; k < 3; k++) setPixel(img, x + 2 + k, y + 4 - k, W[4]!);
    if (hash2(tx, ty, seed) < 0.35) for (let j = 1; j < 7; j++) for (let i = 1; i < 7; i++) if (bayer(i, j, 2) < 0.25) setPixel(img, x + i, y + j, W[2]!);
  }
  if (kind === 'drain') { circle(img, 7.5, 7.5, 3.2, W[1]!); circle(img, 7.5, 7.5, 2.4, PAL.ink[3]!); setPixel(img, 7, 7, ST[2]!); setPixel(img, 8, 8, ST[2]!); setPixel(img, 4, 4, W[4]!); }
  if (kind === 'scuff') { stamp(img, ['d.d', '.d.'], 11, 3, { d: W[1]! }); setPixel(img, 3, 12, W[1]!); }
  return img;
}
function labFloor(): TextureDef {
  const a = labTile(1, 'plain');
  return tex('t_int_floor_lab', a, { variants: [a, labTile(2, 'scuff'), labTile(3, 'plain'), labTile(4, 'drain')] });
}

function intWall(kind: 'plain' | 'board' | 'socket'): Img {
  const img = createImage(T, 32);
  const CREAM = ['#8a8070', '#b3a890', '#d4c9b0', '#e8dfca', '#f6efde'] as const;
  // upper wall: warm cream, soft vertical gradient
  for (let y = 0; y < 18; y++) for (let x = 0; x < T; x++) setPixel(img, x, y, CREAM[y < 3 ? 3 : y > 14 ? 2 : 3]!);
  hline(img, 0, 15, 0, CREAM[4]!);
  // dado rail
  hline(img, 0, 15, 18, ST[4]!); hline(img, 0, 15, 19, ST[3]!); hline(img, 0, 15, 20, ST[1]!);
  // wainscot: teal panels
  for (let y = 21; y < 29; y++) for (let x = 0; x < T; x++) setPixel(img, x, y, y % 4 === 1 && x % 8 > 0 && x % 8 < 7 ? GLASS[2]! : GLASS[1]!);
  for (let x = 0; x < T; x += 8) { vline(img, x, 21, 28, GLASS[3]!); vline(img, x + 7, 21, 28, GLASS[0]!); }
  hline(img, 0, 15, 21, GLASS[3]!);
  // skirting: navy
  for (let y = 29; y < 32; y++) hline(img, 0, 15, y, y === 29 ? '#3a4778' : PAL.ink[3]!);
  // wall lamp-free; subtle grain
  grain(img, 91, 0.02, 0.02, CREAM, [CREAM[3]!]);
  if (kind === 'board') {
    rect(img, 3, 4, 10, 9, '#8e6b45'); hline(img, 3, 12, 4, '#b58c5c'); vline(img, 3, 4, 12, '#b58c5c'); hline(img, 3, 12, 12, '#5e3a22'); vline(img, 12, 4, 12, '#5e3a22');
    rect(img, 4, 5, 8, 7, '#c9b28a');
    rect(img, 5, 6, 3, 3, '#f6efde'); rect(img, 9, 6, 2, 4, '#9ad8e6'); rect(img, 5, 10, 4, 1, '#f6efde');
    setPixel(img, 6, 6, '#ff5a5f'); setPixel(img, 10, 6, '#ff5a5f');
  } else if (kind === 'socket') {
    rect(img, 6, 22, 4, 5, ST[3]!); hline(img, 6, 9, 22, ST[4]!); hline(img, 6, 9, 26, ST[1]!);
    setPixel(img, 7, 23, PAL.ink[3]!); setPixel(img, 8, 23, PAL.ink[3]!); setPixel(img, 7, 25, PAL.ink[3]!); setPixel(img, 8, 25, PAL.ink[3]!);
  }
  return img;
}
function intWalls(): TextureDef {
  const a = intWall('plain');
  return tex('t_int_wall', a, { variants: [a, a, intWall('board'), intWall('socket')] });
}

function soilTile(seed: number, kind: 'plain' | 'sprouts' | 'rows'): Img {
  const img = ground({ r: DIRT, seed: 760, vseed: seed, mid: 1.55, amp: 0.45, cell: 4, oct: 2, relief: 0.6, vamp: 0.3, speck: 0.05, glint: 0.04 });
  // moisture gleam
  for (let k = 0; k < 3; k++) { const x = Math.floor(hash2(k, 1, seed) * 14) + 1, y = Math.floor(hash2(k, 2, seed) * 14) + 1; setPixel(img, x, y, '#8a6c5c'); }
  if (kind === 'sprouts') {
    for (const [x, y] of [[4, 5], [11, 6], [7, 11]] as const) { stamp(img, ['g.g', '.g.', '.s.'], x - 1, y - 1, { g: GRASS[4]!, s: GRASS[2]! }); setPixel(img, x, y - 2, GRASS[5]!); }
  } else if (kind === 'rows') {
    for (const y of [4, 11]) { hline(img, 0, 15, y, DIRT[0]!); hline(img, 0, 15, y + 1, DIRT[3]!); }
  }
  return img;
}
function soil(): TextureDef {
  const a = soilTile(1, 'plain');
  return tex('t_int_soil', a, { variants: [soilTile(2, 'plain'), a, soilTile(3, 'sprouts'), soilTile(4, 'rows')] });
}

// ---------------------------------------------------------------- hangar and Station X

function hangarTile(seed: number, kind: 'plain' | 'drain' | 'oil' | 'tire'): Img {
  const img = ground({ r: CONC, seed: 770, vseed: seed, mid: 2.1, amp: 0.2, cell: 8, oct: 2, relief: 0.1, vamp: 0.2, speck: 0.015, glint: 0.015 });
  // epoxy sheen: faint lit band along the top edge; expansion joint along the bottom/right
  hline(img, 0, 15, 15, CONC[1]!); vline(img, 15, 0, 15, CONC[1]!);
  hline(img, 0, 15, 0, CONC[3]!);
  if (kind === 'drain') { rect(img, 4, 5, 8, 6, PAL.ink[1]!); for (let x = 5; x < 12; x += 2) vline(img, x, 5, 10, ST[2]!); hline(img, 3, 12, 4, ST[1]!); hline(img, 3, 12, 11, ST[3]!); }
  else if (kind === 'oil') stain(img, 8, 8, 4, seed, CONC[1]!, CONC[2]!);
  else if (kind === 'tire') for (let x = 2; x < 14; x++) { if ((x + (hash2(x, 1, seed) > 0.8 ? 1 : 0)) % 2 === 0) { setPixel(img, x, 5, CONC[1]!); setPixel(img, x, 10, CONC[1]!); } }
  return img;
}
function hangar(): TextureDef {
  const a = hangarTile(1, 'plain');
  return tex('t_hangar_floor', a, { variants: [a, hangarTile(2, 'plain'), hangarTile(3, 'drain'), hangarTile(4, 'oil'), hangarTile(5, 'tire')] });
}
function hangarLine(): TextureDef {
  const img = hangarTile(6, 'plain');
  rect(img, 0, 6, 16, 3, AM[2]!); hline(img, 0, 15, 6, AM[3]!); hline(img, 0, 15, 8, AM[1]!);
  for (let x = 0; x < 16; x++) if (hash2(x, 8, 771) < 0.22) setPixel(img, x, 7, AM[1]!);
  return tex('t_hangar_floor_line', img);
}

function concreteTile(seed: number, kind: 'plain' | 'crack' | 'rust' | 'patch'): Img {
  const img = ground({ r: CONC, seed: 780, vseed: seed, mid: 1.8, amp: 0.35, cell: 8, oct: 2, relief: 0.04, vamp: 0.3, speck: 0.03, glint: 0.015, dither: 0.1 });
  if (kind === 'crack') {
    let x = 3, y = 1;
    for (let k = 0; k < 13; k++) { setPixel(img, x, y, CONC[0]!); setPixel(img, x + 1, y, CONC[3]!); y++; if (hash2(k, 1, seed) > 0.45) x += hash2(k, 2, seed) > 0.5 ? 1 : -1; if (y > 14) break; }
  } else if (kind === 'rust') {
    for (let y = 2; y < 15; y++) { const x = 6 + (hash2(y, 4, seed) > 0.6 ? 1 : 0); setPixel(img, x, y, y < 6 ? RUST[2]! : RUST[1]!); if (y > 5 && hash2(y, 5, seed) > 0.4) setPixel(img, x + 1, y, RUST[1]!); }
    setPixel(img, 6, 1, RUST[3]!);
  } else if (kind === 'patch') {
    slab(img, 3, 4, 9, 7);
  }
  return img;
}
function slab(img: Img, x: number, y: number, w: number, h: number): void {
  wslab(img, x, y, w, h, CONC, 2, true);
  grain(img, 5, 0.06, 0.04, CONC, [CONC[2]!]);
}
function concrete(): TextureDef {
  const a = concreteTile(1, 'plain');
  return tex('t_concrete', a, { variants: [a, concreteTile(2, 'plain'), concreteTile(3, 'crack'), concreteTile(4, 'rust'), concreteTile(5, 'patch')] });
}

function bunkerWall(kind: 'plain' | 'rust' | 'stencil' | 'light'): { img: Img; em: Img } {
  const img = createImage(T, 32);
  const em = createImage(T, 32);
  for (let y = 0; y < 32; y++) for (let x = 0; x < T; x++) {
    let i = 2 + (fbm(x, y % 16, 790, 8, 2, T) - 0.5) * 1.1;
    i -= (y > 24 ? (y - 24) * 0.08 : 0); // grime at the foot
    const g = hash2(x, y, 7);
    if (g < 0.035) i -= 1; else if (g > 0.975) i += 1;
    setPixel(img, x, y, CONC[Math.max(0, Math.min(5, Math.floor(i)))]!);
  }
  // slab seams: horizontal at 0, 16; vertical at 0
  for (const y of [0, 16]) { hline(img, 0, 15, y, CONC[4]!); hline(img, 0, 15, y + 1, CONC[3]!); hline(img, 0, 15, y + 15, CONC[0]!); }
  vline(img, 0, 0, 31, CONC[3]!); vline(img, 15, 0, 31, CONC[1]!);
  // formwork tie holes
  for (const [x, y] of [[2, 4], [12, 4], [2, 20], [12, 20]] as const) { setPixel(img, x, y, CONC[0]!); setPixel(img, x + 1, y, CONC[0]!); setPixel(img, x, y + 1, CONC[1]!); setPixel(img, x + 1, y + 1, CONC[3]!); }
  // top cap: lit ledge
  hline(img, 0, 15, 0, CONC[5]!);
  if (kind === 'rust') for (let y = 2; y < 31; y++) { const x = 5 + (y > 14 ? 1 : 0) + (hash2(y, 3, 9) > 0.7 ? 1 : 0); setPixel(img, x, y, y < 10 ? RUST[2]! : RUST[1]!); if (hash2(y, 4, 9) > 0.55) setPixel(img, x + 1, y, RUST[1]!); }
  if (kind === 'stencil') {
    for (let k = 0; k < 3; k++) stamp(img, ['r..', '.r.', '..r', '.r.', 'r..'].map((s) => s.replace(/r/g, 'x')), 2 + k * 4, 24, { x: PAL.red[2]! });
  }
  if (kind === 'light') {
    // caged work lamp, emissive sodium
    rect(img, 6, 10, 5, 3, CONC[0]!);
    rect(img, 7, 11, 3, 1, '#ffd070'); setPixel(img, 8, 11, '#fff0c0');
    rect(em, 7, 11, 3, 1, '#ffb040');
    hline(img, 5, 11, 9, CONC[4]!); hline(img, 5, 11, 13, CONC[0]!);
  }
  return { img, em };
}
function stationWall(): TextureDef {
  const a = bunkerWall('plain');
  const vs = [bunkerWall('plain'), bunkerWall('rust'), bunkerWall('stencil'), bunkerWall('plain')];
  void vs;
  return tex('t_stationx_wall', a.img, { variants: [bunkerWall('rust').img, a.img, bunkerWall('stencil').img, bunkerWall('plain').img] });
}
function stationWallLight(): TextureDef {
  const l = bunkerWall('light');
  return tex('t_stationx_wall_lamp', l.img, { emissive: l.em });
}

function warning(): TextureDef {
  const mkS = (seed: number): Img => {
    const img = createImage(T, T);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const k = (x - y + 16) % 8;
      let c: string = k < 4 ? PAL.red[2]! : '#d9d6e4';
      if (k === 0) c = PAL.red[3]!; else if (k === 4) c = '#eceaf4';
      if (hash2(x, y, seed) < 0.03) c = k < 4 ? PAL.red[1]! : '#b4b0c6';
      setPixel(img, x, y, c);
    }
    return img;
  };
  return tex('t_warning_stripe', mkS(1), { variants: [mkS(2)] });
}

export function installNova(define: (id: string, f: () => TextureDef) => void): void {
  define('t_moon_regolith_dark', regolithDark);
  define('t_moon_crater', crater);
  define('t_moon_path', moonPath);
  define('t_moon_pad', pad);
  define('t_moon_pad_plain', padPlain);
  define('t_moon_pad_line', padLine);
  define('t_moon_metal', metal);
  define('t_hab_wall_lit', habLit);
  define('t_hab_roof', habRoof);
  define('t_dome_glass', dome);
  define('t_int_floor_tile', messFloor);
  define('t_int_floor_carpet', carpet);
  define('t_int_floor_lab', labFloor);
  define('t_int_wall', intWalls);
  define('t_int_soil', soil);
  define('t_hangar_floor', hangar);
  define('t_hangar_floor_line', hangarLine);
  define('t_concrete', concrete);
  define('t_stationx_wall', stationWall);
  define('t_stationx_wall_lamp', stationWallLight);
  define('t_warning_stripe', warning);
}

