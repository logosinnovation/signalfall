// Galactic Cruiser Series 3 interior: cozy. Warm wood, teal consoles, amber floor lights, stars in the portholes.

import type { TextureDef } from '../../contracts/art';
import { PAL, createImage, setPixel, hash2, fbm, rect, hline, vline, stamp, circle } from '../lib/index';
import { T, WOOD, CARPET, PLUM, SAGE, mk, tex, grain, ground, type Img } from './kit';

const DECK = mk(['#242230', '#37344a', '#4d4960', '#665f78', '#837b94', '#a39cb3'] as const);
const AM = PAL.amber;
const CREAM = mk(['#8a7a68', '#b19f86', '#d2c0a4', '#e8d9bd', '#f6ebd4', '#fff8e8'] as const);

// ---------------------------------------------------------------- floors

function deckTile(seed: number, kind: 'plain' | 'bolts' | 'scuff'): { img: Img; em: Img } {
  const img = ground({ r: DECK, seed: 810, vseed: seed, mid: 2.2, amp: 0.2, cell: 8, oct: 2, vamp: 0.15, speck: 0.012, glint: 0.012 });
  const em = createImage(T, T);
  // plate bevel (shared)
  hline(img, 0, 15, 0, DECK[4]!); vline(img, 0, 0, 15, DECK[4]!);
  hline(img, 0, 15, 15, DECK[0]!); vline(img, 15, 0, 15, DECK[0]!);
  hline(img, 1, 14, 14, DECK[1]!); vline(img, 14, 1, 14, DECK[1]!);
  // amber guide light inlaid in the left edge, shared by all variants
  for (let y = 4; y <= 11; y++) { setPixel(img, 0, y, AM[3]!); setPixel(img, 1, y, AM[1]!); setPixel(em, 0, y, AM[3]!); }
  if (kind === 'bolts') for (const [x, y] of [[4, 3], [11, 3], [4, 12], [11, 12]] as const) { setPixel(img, x, y, DECK[5]!); setPixel(img, x + 1, y + 1, DECK[0]!); }
  if (kind === 'scuff') { stamp(img, ['d.d', '.d.'], 6, 7, { d: DECK[1]! }); setPixel(img, 11, 4, DECK[1]!); setPixel(img, 12, 4, DECK[1]!); }
  return { img, em };
}
function shipFloor(): TextureDef {
  const a = deckTile(1, 'plain');
  return tex('t_ship_floor', a.img, { variants: [deckTile(2, 'plain').img, deckTile(3, 'bolts').img, deckTile(4, 'scuff').img], emissive: a.em });
}

/** Wooden plank floor tinted by a ramp: rooms get their own colour. */
function planks(r: readonly string[], seed: number, kind: 'plain' | 'knot' | 'rug'): Img {
  const img = createImage(T, T);
  for (let row = 0; row < 4; row++) {
    const y0 = row * 4;
    const joint = Math.floor(hash2(row, 1, 820) * 12) + 2; // same in every variant: edges match
    for (let y = 0; y < 4; y++) for (let x = 0; x < T; x++) {
      const plank = x < joint ? 0 : 1;
      let i = 2.3 + (hash2(row, plank, 821 + seed % 2) - 0.5) * 0.6 + (fbm(x + row * 7, y0, 822, 8, 2, T) - 0.5) * 0.35;
      if (y === 0) i += 0.55; // lit top edge of each plank
      if (y === 3) i -= 0.9; // groove
      if (x === joint) i -= 0.9;
      if (y === 1 && hash2(x, row, seed) > 0.9) i -= 0.4; // grain
      setPixel(img, x, y0 + y, r[Math.max(0, Math.min(5, Math.floor(i)))]!);
    }
  }
  if (kind === 'knot') { setPixel(img, 7, 5, r[1]!); setPixel(img, 8, 5, r[1]!); setPixel(img, 7, 6, r[2]!); }
  if (kind === 'rug') for (let y = 3; y < 13; y++) for (let x = 3; x < 13; x++) {
    const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
    if (d > 3.6 && d < 4.7) setPixel(img, x, y, AM[2]!); else if (d <= 3.6) setPixel(img, x, y, r[hash2(x, y, seed) > 0.85 ? 4 : 3]!);
  }
  return img;
}
function roomFloor(id: string, r: readonly string[]): () => TextureDef {
  return () => tex(id, planks(r, 1, 'plain'), { variants: [planks(r, 2, 'plain'), planks(r, 3, 'knot'), planks(r, 4, 'plain'), planks(r, 6, 'plain'), planks(r, 7, 'knot'), planks(r, 8, 'plain'), planks(r, 9, 'plain'), planks(r, 5, 'rug')] });
}

// ---------------------------------------------------------------- walls (16x32)

function shipWallBase(): { img: Img; em: Img } {
  const img = createImage(T, 32);
  const em = createImage(T, 32);
  // upper: warm cream bulkhead with a soft gradient and a vertical seam
  for (let y = 0; y < 17; y++) for (let x = 0; x < T; x++) setPixel(img, x, y, CREAM[y < 2 ? 4 : y < 12 ? 3 : 2]!);
  hline(img, 0, 15, 0, CREAM[5]!);
  vline(img, 15, 1, 16, CREAM[1]!); vline(img, 0, 1, 16, CREAM[4]!);
  grain(img, 31, 0.02, 0.02, CREAM, [CREAM[3]!]);
  // teal trim rail
  hline(img, 0, 15, 17, CARPET[4]!); hline(img, 0, 15, 18, CARPET[3]!); hline(img, 0, 15, 19, CARPET[1]!);
  // wooden wainscot
  for (let y = 20; y < 29; y++) for (let x = 0; x < T; x++) {
    let i = 2.4 + (hash2(Math.floor(x / 4), 5, 11) - 0.5) * 0.5 + (y === 20 ? 0.6 : 0);
    if (x % 4 === 3) i -= 0.9; if (x % 4 === 0 && y > 20) i += 0.3;
    if ((x + y * 3) % 11 === 0) i -= 0.4;
    setPixel(img, x, y, WOOD[Math.max(0, Math.min(5, Math.floor(i)))]!);
  }
  // brass kick plate
  hline(img, 0, 15, 29, AM[3]!); hline(img, 0, 15, 30, AM[2]!); hline(img, 0, 15, 31, AM[0]!);
  return { img, em };
}
function shipWall(kind: 'plain' | 'vent' | 'frame' | 'lamp'): { img: Img; em: Img } {
  const { img, em } = shipWallBase();
  if (kind === 'vent') {
    rect(img, 4, 5, 8, 6, CREAM[1]!);
    for (let k = 0; k < 3; k++) { hline(img, 5, 10, 6 + k * 2, CREAM[0]!); hline(img, 5, 10, 7 + k * 2, CREAM[4]!); }
    hline(img, 4, 11, 5, CREAM[0]!); vline(img, 4, 5, 10, CREAM[0]!);
  } else if (kind === 'frame') {
    // small framed star chart
    rect(img, 4, 3, 8, 9, WOOD[3]!); hline(img, 4, 11, 3, WOOD[4]!); vline(img, 4, 3, 11, WOOD[4]!); hline(img, 4, 11, 11, WOOD[1]!); vline(img, 11, 3, 11, WOOD[1]!);
    rect(img, 5, 4, 6, 7, '#1b2448');
    for (const [x, y] of [[6, 5], [9, 6], [7, 8], [9, 9], [6, 10]] as const) setPixel(img, x, y, '#cfe0ff');
    setPixel(img, 8, 7, AM[3]!);
  } else if (kind === 'lamp') {
    // warm wall sconce: emissive
    rect(img, 6, 5, 4, 5, WOOD[3]!); hline(img, 6, 9, 5, WOOD[5]!);
    rect(img, 7, 6, 2, 3, AM[4]!); setPixel(img, 7, 6, '#fff3d0');
    rect(em, 7, 6, 2, 3, AM[3]!);
    hline(img, 5, 10, 10, AM[2]!);
  }
  return { img, em };
}
function shipWallDef(): TextureDef {
  const a = shipWall('plain');
  return tex('t_ship_wall', a.img, { variants: [a.img, shipWall('vent').img, a.img, shipWall('frame').img] });
}
function shipWallLamp(): TextureDef {
  const l = shipWall('lamp');
  return tex('t_ship_wall_lamp', l.img, { emissive: l.em });
}

function porthole(): TextureDef {
  const { img, em } = shipWallBase();
  // round porthole, 12 px, centred at (8, 9)
  const cx = 7.5, cy = 9.5;
  circle(img, cx, cy, 6.6, AM[3]!);
  circle(img, cx, cy, 5.6, AM[1]!);
  for (let y = 2; y < 18; y++) for (let x = 2; x < 14; x++) {
    const d = Math.hypot(x - cx, y - cy);
    if (d > 5.0) continue;
    const t = (y - 4) / 12;
    setPixel(img, x, y, t < 0.5 ? '#0a1236' : '#0d1a4a');
    const h = hash2(x, y, 55);
    if (h > 0.9) { setPixel(img, x, y, '#cfe0ff'); setPixel(em, x, y, '#9fc0ff'); }
    else if (h > 0.84) setPixel(img, x, y, '#4a64b0');
  }
  // glass sheen upper-left
  for (let k = 0; k < 3; k++) { setPixel(img, 4 + k, 7 - k, '#27428a'); setPixel(img, 5 + k, 7 - k, '#1a2f6c'); }
  // lit upper-left brass rim, shaded lower-right
  for (let y = 0; y < 20; y++) for (let x = 0; x < T; x++) {
    const d = Math.hypot(x - cx, y - cy);
    if (d > 5.0 && d < 6.7) setPixel(img, x, y, (x - cx) + (y - cy) < 0 ? AM[4]! : AM[1]!);
  }
  // bolts
  for (const [x, y] of [[1, 3], [14, 3], [1, 15], [14, 15]] as const) setPixel(img, x, y, AM[4]!);
  return tex('t_ship_wall_window', img, { emissive: em });
}

function shipWood(): TextureDef {
  const mkW = (seed: number, kind: 'plain' | 'knot' | 'nail'): Img => {
    const img = createImage(T, T);
    for (let row = 0; row < 4; row++) {
      const joint = [3, 11, 7, 14][row]!;
      for (let y = 0; y < 4; y++) for (let x = 0; x < T; x++) {
        const plank = x < joint ? 0 : 1;
        let i = 2.5 + (hash2(row, plank, 830 + seed % 3) - 0.5) * 0.6;
        if (y === 0) i += 0.6; if (y === 3) i -= 1;
        if (x === joint) i -= 1;
        if (y === 1 && hash2(x + 3 * row, row, seed + 20) > 0.86) i -= 0.5;
        if (y === 2 && hash2(x * 2, row, seed + 21) > 0.9) i += 0.4;
        setPixel(img, x, row * 4 + y, WOOD[Math.max(0, Math.min(5, Math.floor(i)))]!);
      }
    }
    if (kind === 'knot') { stamp(img, ['.bb.', 'bccb', '.bb.'], 5, 5, { b: WOOD[1]!, c: WOOD[0]! }); }
    if (kind === 'nail') for (const [x, y] of [[2, 1], [13, 1], [2, 9], [13, 9]] as const) setPixel(img, x, y, WOOD[5]!);
    return img;
  };
  return tex('t_ship_wood', mkW(1, 'plain'), { variants: [mkW(2, 'plain'), mkW(3, 'knot'), mkW(4, 'nail')] });
}

export function installShip(define: (id: string, f: () => TextureDef) => void): void {
  define('t_ship_floor', shipFloor);
  define('t_ship_floor_room', roomFloor('t_ship_floor_room', WOOD));
  define('t_ship_floor_room_teal', roomFloor('t_ship_floor_room_teal', CARPET));
  define('t_ship_floor_room_plum', roomFloor('t_ship_floor_room_plum', PLUM));
  define('t_ship_floor_room_sage', roomFloor('t_ship_floor_room_sage', SAGE));
  define('t_ship_wall', shipWallDef);
  define('t_ship_wall_lamp', shipWallLamp);
  define('t_ship_wall_window', porthole);
  define('t_ship_wood', shipWood);
}

