// GAS GIANT biome (set A): floating platform decking, old Seeder plating, peach and violet cloud decks.
// Textures t_gas_* and props prop_gas_*; see CATALOG_biomes_A.md. The liquid is the animated cloud sea of the void.

import type { SpriteSheet, TextureDef } from '../../../contracts/art';
import { setPixel, getPixel as getPx, hash2, hline, vline, line, stamp, shadeSphere, shadeCylinder, ellipse, rect, createImage } from '../../lib/index';
import {
  T, paint, wp, interior, maskOf, tex, mkr, nz, wrapN, sprite, glo, blob, type Img,
} from './kit';

const DECK = mkr(['#2a2442', '#403a5c', '#5c5478', '#7d7498', '#a398b8', '#cfc4d8'] as const);
const SEED = mkr(['#1e2e36', '#324a52', '#4a6a6e', '#6a8e8a', '#94b4a2', '#c6dcc0'] as const);
const BRASS = mkr(['#4a3a1c', '#7a5e28', '#b08a3c', '#d8b45a', '#f0d68a', '#fff0bc'] as const);
const SEA = mkr(['#2e2060', '#54388c', '#8456ac', '#bd78b4', '#eea0a6', '#ffd2b0'] as const);
const PEACH = mkr(['#7a4a78', '#b06a88', '#dc8f94', '#f7b4a0', '#fdd2b4', '#fff0dc'] as const);
const BLOOM = mkr(['#5c1f4e', '#9a3c78', '#d1639a', '#f08cb0', '#ffb8c8', '#ffe0e4'] as const);
const LEAF = mkr(['#1f3a4a', '#2c5c5e', '#3f8470', '#62aa80', '#92cc98', '#c4eab4'] as const);
const WARM = '#f3d2c8';

// ---------------------------------------------------------------- ground (platform decking)

function deckTile(v: number, kind: 'plain' | 'scuff' | 'vent' | 'patch'): Img {
  const img = createImage(T, T);
  for (const py of [0, 8]) for (const px of [0, 8]) {
    const tone = 2.3 + hash2(px, py, 1501) * 0.8;
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      let t = tone + (nz(px + i, py + j, 1502, 8, 2) - 0.5) * 0.8;
      if (j === 0 || i === 0) t += 1.3;
      if (j === 7 || i === 7) t = 0.7;
      else if (j === 6 || i === 6) t -= 0.6;
      if (hash2(px + i, py + j, 1503) < 0.02) t -= 0.7;
      setPixel(img, px + i, py + j, DECK[Math.max(0, Math.min(5, Math.floor(t)))]!);
    }
    setPixel(img, px, py, DECK[5]!);
    setPixel(img, px + 1, py, WARM);
    // two rivets per plate: lit pixel with a dark pixel under-right
    setPixel(img, px + 2, py + 2, DECK[5]!); setPixel(img, px + 3, py + 3, DECK[0]!);
  }
  if (kind === 'scuff') for (let k = 0; k < 7; k++) { setPixel(img, 3 + k, 11 - k, DECK[1]!); setPixel(img, 4 + k, 11 - k, DECK[4]!); }
  if (kind === 'vent') for (let j = 0; j < 4; j++) { hline(img, 10, 14, 2 + j * 1, DECK[j % 2 ? 2 : 0]!); }
  if (kind === 'patch') {
    rect(img, 3, 3, 9, 9, DECK[2]!); hline(img, 3, 11, 3, DECK[4]!); vline(img, 3, 3, 11, DECK[4]!); hline(img, 3, 11, 11, DECK[0]!); vline(img, 11, 3, 11, DECK[0]!);
    for (const [x, y] of [[4, 4], [10, 4], [4, 10], [10, 10]] as const) { setPixel(img, x, y, BRASS[4]!); setPixel(img, x + 1, y + 1, BRASS[1]!); }
  }
  return img;
}
function gasGround(): TextureDef {
  return tex('t_gas_ground', deckTile(1, 'plain'), { variants: [deckTile(2, 'plain'), deckTile(3, 'scuff'), deckTile(4, 'plain'), deckTile(5, 'vent'), deckTile(6, 'patch')] });
}

function seederTile(v: number, kind: 'plain' | 'worn' | 'glyph'): Img {
  // old Seeder plating: embossed diamonds, bevelled, verdigris bronze with brass studs where the diamonds meet
  const img = createImage(T, T);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const u = wrapN(x + y, 8), w = wrapN(x - y, 8);
    const d = Math.min(u, 7 - u, w, 7 - w); // distance to the nearest diamond edge (0 at the groove)
    let t = 3.0 + (nz(x, y, 1510, 8, 2) - 0.5) * 0.7;
    if (d === 0) t = 0.6;
    else if (d === 1) t += (u < 4 && w < 4) || (u >= 4 && w >= 4) ? 0.6 : -0.6; // lit on upper-left slopes
    setPixel(img, x, y, SEED[Math.max(0, Math.min(5, Math.floor(t)))]!);
  }
  for (const [x, y] of [[0, 0], [8, 8]] as const) { setPixel(img, x, y, BRASS[3]!); setPixel(img, wrapN(x + 1, T), wrapN(y + 1, T), BRASS[0]!); }
  if (kind === 'worn') for (let y = 3; y < 12; y++) for (let x = 3; x < 12; x++) if (nz(x, y, 1511, 4, 2) > 0.66) setPixel(img, x, y, BRASS[v % 2 ? 1 : 0]!);
  if (kind === 'glyph') { ellipse(img, 7.5, 7.5, 3.4, 3.4, BRASS[2]!); ellipse(img, 7.5, 7.5, 1.8, 1.8, SEED[1]!); setPixel(img, 7, 7, BRASS[4]!); hline(img, 3, 12, 7, BRASS[3]!, 'clip'); }
  return img;
}
function gasGroundAlt(): TextureDef {
  return tex('t_gas_ground_alt', seederTile(1, 'plain'), { variants: [seederTile(2, 'plain'), seederTile(3, 'worn'), seederTile(4, 'glyph')] });
}

// ---------------------------------------------------------------- path (grating over the cloud deck)

function gratingTile(v: number, kind: 'plain' | 'bent' | 'drift'): Img {
  const img = createImage(T, T);
  // long 2 px bars every 4 px with thin cross rods every 8 rows; the void between them shows a dim cloud glow
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const lx = x % 4;
    if (lx >= 2) {
      const g = nz(x, y, 1520, 8, 2);
      setPixel(img, x, y, SEA[Math.max(0, Math.min(3, Math.floor(0.6 + g * 2.2 + (y % 8 < 4 ? 0 : 0.5))))]!);
    } else {
      setPixel(img, x, y, lx === 0 ? DECK[4]! : DECK[2]!);
    }
    if (y % 8 === 0 && lx >= 2) setPixel(img, x, y, DECK[3]!);
    else if (y % 8 === 1 && lx >= 2) setPixel(img, x, y, DECK[0]!);
  }
  if (kind === 'bent') for (let x = 4; x < 12; x++) { setPixel(img, x, 5, DECK[1]!); setPixel(img, x, 6, DECK[5]!); }
  if (kind === 'drift') for (const [x, y] of [[2, 4], [6, 5], [10, 11], [14, 12]] as const) { setPixel(img, x, y, PEACH[4]!); setPixel(img, x + 1, y, PEACH[3]!); }
  return img;
}
function gasPath(): TextureDef {
  return tex('t_gas_path', gratingTile(1, 'plain'), { variants: [gratingTile(2, 'plain'), gratingTile(3, 'bent'), gratingTile(4, 'drift')] });
}

// ---------------------------------------------------------------- cliff (platform hull side, repeats vertically)

function hullTile(v: number, kind: 'plain' | 'rust' | 'pipe' | 'panel'): Img {
  const img = createImage(T, T);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    let t = 2.6 + (nz(x, y, 1530, 8, 2) - 0.5) * 0.7;
    const gx = x >= 6 && x <= 9; // central girder, 4 px
    if (gx) { t = x === 6 ? 4.2 : x === 9 ? 1.4 : 3.2; }
    else if (x === 5 || x === 10) t = 0.8; // girder shadow lines
    else if (x === 0) t = 4.0; // lit plate edge at the seam
    else if (x === 15) t = 1.2;
    const by = wrapN(y, 8); // cross-braces every 8 rows
    if (by === 0) t = Math.min(t, 1.0); else if (by === 1) t = Math.max(t, 4.1);
    if (hash2(x, y, 1531) < 0.03) t -= 0.7;
    setPixel(img, x, y, DECK[Math.max(0, Math.min(5, Math.floor(t)))]!);
  }
  // rivet rows
  for (const y of [4, 12]) for (const x of [2, 3, 12, 13]) { setPixel(img, x, y, DECK[5]!); setPixel(img, x, y + 1, DECK[0]!); }
  for (const y of [3, 11]) { setPixel(img, 7, y, DECK[5]!); setPixel(img, 8, y, DECK[1]!); }
  if (kind === 'rust') for (let k = 0; k < 8; k++) { setPixel(img, 12, 3 + k, k < 4 ? PEACH[2]! : PEACH[1]!); if (k % 2) setPixel(img, 13, 3 + k, PEACH[0]!); }
  if (kind === 'pipe') { vline(img, 3, 0, 15, BRASS[1]!); vline(img, 2, 0, 15, BRASS[3]!); vline(img, 4, 0, 15, BRASS[0]!); for (const y of [3, 11]) hline(img, 1, 5, y, BRASS[0]!); }
  if (kind === 'panel') { rect(img, 11, 3, 4, 9, DECK[1]!); hline(img, 11, 14, 3, DECK[4]!); setPixel(img, 12, 6, PEACH[3]!); setPixel(img, 12, 7, PEACH[2]!); setPixel(img, 13, 9, DECK[5]!); }
  return img;
}
function gasCliff(): TextureDef {
  return tex('t_gas_cliff', hullTile(1, 'plain'), { variants: [hullTile(2, 'plain'), hullTile(3, 'rust'), hullTile(4, 'pipe'), hullTile(5, 'panel')] });
}
function gasCliffTop(): TextureDef {
  // deck cap: one broad bevelled plate with a brass trim line inset from the edge
  const mk = (v: number, k: 'plain' | 'hatch' | 'stain'): Img => {
    const img = createImage(T, T);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      let t = 3.1 + (nz(x, y, 1540, 8, 2) - 0.5) * 0.8 + (nz(x, y, v + 1541, 8, 2) - 0.5) * 0.3 * interior(x, y);
      if (x === 0 || y === 0) t = 4.6; else if (x === 15 || y === 15) t = 0.8; else if (x === 14 || y === 14) t -= 0.6;
      if (x === 2 && y > 1 && y < 14 || y === 2 && x > 1 && x < 14) t = 2.2; // trim groove
      setPixel(img, x, y, DECK[Math.max(0, Math.min(5, Math.floor(t)))]!);
    }
    for (const [x, y] of [[3, 3], [12, 3], [3, 12], [12, 12]] as const) { setPixel(img, x, y, BRASS[4]!); setPixel(img, x + 1, y + 1, BRASS[0]!); }
    if (k === 'hatch') { ellipse(img, 7.5, 7.5, 3.6, 3.6, DECK[2]!); ellipse(img, 7.5, 7.5, 2.6, 2.6, DECK[3]!); hline(img, 5, 10, 7, DECK[1]!); setPixel(img, 7, 6, DECK[5]!); setPixel(img, 8, 6, DECK[5]!); }
    if (k === 'stain') for (let y = 4; y < 12; y++) for (let x = 4; x < 12; x++) if (Math.hypot(x - 8, y - 8) + (nz(x, y, 1542, 4, 2) - 0.5) * 3 < 3) setPixel(img, x, y, DECK[2]!);
    return img;
  };
  return tex('t_gas_cliff_top', mk(1, 'plain'), { variants: [mk(2, 'plain'), mk(3, 'hatch'), mk(4, 'stain')] });
}

// ---------------------------------------------------------------- liquid (animated cloud sea)

function cloudFrame(f: number): Img {
  const img = createImage(T, T);
  // two cloud layers drift left at 4 px and 8 px per frame; both loop on the 16 px period in 4 frames
  const far = (x: number, y: number): number => nz(wrapN(x + f * 4, T), y, 1550, 8, 3);
  const near = (x: number, y: number): number => nz(wrapN(x + f * 8, T), y, 1551, 8, 3);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    // deep violet sky with a soft vertical swell
    let v = 0.7 + Math.sin(((y + 3) / 16) * Math.PI * 2) * 0.35 + (nz(x, y, 1552, 8, 2) - 0.5) * 0.8;
    const fh = far(x, y);
    if (fh > 0.5) {
      const lit = fh - far(x + 1, y + 1);
      v = 1.7 + (fh - 0.5) * 3 + lit * 7;
    }
    const nh = near(x, y);
    if (nh > 0.54) {
      const lit = nh - near(x + 1, y + 1);
      v = 3.2 + (nh - 0.54) * 5 + lit * 9;
      if (nh < 0.585 && lit < 0) v = 2.3; // shadowed lower-right rim of the bank
    }
    setPixel(img, x, y, SEA[Math.max(0, Math.min(5, Math.floor(v)))]!);
  }
  return img;
}
function gasLiquid(): TextureDef {
  const frames = [0, 1, 2, 3].map(cloudFrame);
  return tex('t_gas_liquid', frames[0]!, { frames, fps: 2 });
}

// ---------------------------------------------------------------- hazard (ion-charged plating)

function ionPlate(): TextureDef {
  const img = deckTile(9, 'plain');
  // scorched, blued plating
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const p = nz(x, y, 1560, 4, 2);
    if (p > 0.6) { const c = getPx(img, x, y); const idx = DECK.findIndex((k) => k.toLowerCase() === '#' + (c >>> 8).toString(16).padStart(6, '0')); if (idx > 0) setPixel(img, x, y, DECK[idx - 1]!); }
  }
  const em = createImage(T, T);
  // two arcs that cross the tile border at fixed rows / columns so neighbouring tiles join up
  const arc = (pts: readonly (readonly [number, number])[]): void => {
    for (let k = 0; k < pts.length - 1; k++) {
      const [x0, y0] = pts[k]!, [x1, y1] = pts[k + 1]!;
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let i = 0; i <= n; i++) {
        const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n);
        wp(img, x, y, '#f4eeff'); wp(em, x, y, '#e8dcff');
        wp(img, x, y + 1, '#9c6bff'); wp(em, x, y + 1, '#9c6bff');
        wp(img, x + 1, y, '#9c6bff'); wp(em, x + 1, y, '#9c6bff');
      }
    }
  };
  arc([[0, 6], [3, 4], [6, 8], [9, 5], [12, 9], [15, 6]]);
  arc([[7, 0], [9, 3], [6, 6], [8, 10], [5, 13], [7, 15]]);
  const mask = maskOf(T, T, (x, y) => ((em.data[(y * T + x) * 4 + 3] ?? 0) > 0 ? '#c8aaff' : 0));
  return tex('t_gas_hazard', img, { emissive: mask });
}

// ---------------------------------------------------------------- deco (painted markings on the decking)

function gasDeco(v: number, kind: 'chevron' | 'ring' | 'hatch' | 'cable'): Img {
  const img = deckTile(v + 20, 'plain');
  if (kind === 'chevron') {
    for (let y = 3; y < 13; y++) for (let x = 2; x < 14; x++) {
      const s = wrapN(x + y, 6);
      setPixel(img, x, y, s < 3 ? BRASS[3]! : DECK[0]!);
    }
    hline(img, 2, 13, 3, BRASS[5]!); hline(img, 2, 13, 12, BRASS[0]!);
  } else if (kind === 'ring') {
    ellipse(img, 7.5, 7.5, 5, 5, BRASS[3]!); ellipse(img, 7.5, 7.5, 3.6, 3.6, DECK[2]!); ellipse(img, 7.5, 7.5, 1.6, 1.6, BRASS[2]!);
    setPixel(img, 3, 5, BRASS[5]!);
  } else if (kind === 'hatch') {
    ellipse(img, 7.5, 7.5, 5.2, 5.2, DECK[1]!); ellipse(img, 7.5, 7.5, 4.4, 4.4, DECK[3]!); ellipse(img, 7.5, 7.5, 3, 3, DECK[2]!);
    hline(img, 4, 11, 7, DECK[1]!); hline(img, 4, 11, 8, DECK[4]!); setPixel(img, 6, 5, DECK[5]!); setPixel(img, 7, 5, DECK[5]!);
    setPixel(img, 11, 7, BRASS[3]!); setPixel(img, 11, 8, BRASS[1]!);
  } else {
    // a cable run that stays inside the tile (end caps), so it never reads as a stub cut by the border
    for (let x = 3; x < 13; x++) { const y = 7 + Math.round(Math.sin(x * 0.5) * 1.3); setPixel(img, x, y, BRASS[3]!); setPixel(img, x, y + 1, BRASS[1]!); setPixel(img, x, y + 2, DECK[0]!); }
    for (let x = 3; x < 13; x++) { const y = 4 + Math.round(Math.sin(x * 0.5 + 1) * 1.3); setPixel(img, x, y, DECK[4]!); setPixel(img, x, y + 1, DECK[1]!); }
    for (const [x, y] of [[2, 8], [13, 8], [2, 5], [13, 5]] as const) { setPixel(img, x, y, DECK[5]!); setPixel(img, x + 1, y + 1, DECK[0]!); }
  }
  return img;
}
function gasDecoTex(): TextureDef {
  return tex('t_gas_deco', gasDeco(1, 'chevron'), { variants: [gasDeco(2, 'ring'), gasDeco(3, 'hatch'), gasDeco(4, 'cable')] });
}

// ================================================================ PROPS

function seederSpire(): SpriteSheet {
  return sprite('prop_gas_big', 24, 45, (c) => {
    const { img } = c;
    // flared plinth, tapering shaft in bronze-teal, three brass rings, a needle tip
    const half = (y: number): number => (y > 38 ? 9 : 4.2 + ((y - 8) / 30) * 2.6); // half-width by row
    for (let y = 6; y < 45; y++) {
      const w = y > 40 ? 11 : half(y);
      for (let x = Math.round(12 - w); x < Math.round(12 + w); x++) {
        const u = (x - (12 - w)) / (2 * w);
        const k = u < 0.18 ? 4.3 : u < 0.5 ? 3.2 : u < 0.82 ? 2.3 : 1.4;
        setPixel(img, x, y, SEED[Math.floor(k)]!);
      }
    }
    // plinth top and bottom plates
    rect(img, 1, 41, 22, 3, DECK[3]!); hline(img, 1, 22, 41, DECK[5]!); hline(img, 1, 22, 43, DECK[1]!); hline(img, 1, 22, 44, DECK[0]!);
    for (const x of [3, 8, 15, 20]) { setPixel(img, x, 42, BRASS[4]!); setPixel(img, x + 1, 43, BRASS[0]!); }
    // vertical bevel line down the shaft
    vline(img, 9, 12, 38, SEED[0]!); vline(img, 15, 12, 38, SEED[0]!);
    // brass rings
    for (const y of [14, 24, 34]) { const w = Math.round(half(y)) + 1; hline(img, 12 - w, 11 + w, y, BRASS[4]!); hline(img, 12 - w, 11 + w, y + 1, BRASS[2]!); hline(img, 12 - w, 11 + w, y + 2, BRASS[0]!); }
    // needle tip
    for (let y = 0; y < 7; y++) { const w = y < 2 ? 0 : y < 5 ? 1 : 2; for (let x = 12 - w; x <= 11 + w; x++) setPixel(img, x, y + 1, x < 12 ? BRASS[4]! : BRASS[2]!); }
    // glowing slit windows (peach) on the lit face
    for (const [x, y, L] of [[11, 17, 4], [11, 28, 4]] as const) for (let j = 0; j < L; j++) { glo(c, x, y + j, PEACH[4]!, '#ffc890'); glo(c, x + 1, y + j, PEACH[3]!, '#ff9a70'); }
    glo(c, 12, 1, PEACH[5]!, '#ffe6c0');
    // fins at the base
    stamp(img, ['aab', 'abb', 'bb.'], 0, 37, { a: SEED[3]!, b: SEED[1]! });
    stamp(img, ['baa', 'bba', '.bb'], 21, 37, { a: SEED[2]!, b: SEED[0]! });
  }, { outline: 'full' });
}

function canister(img: Img, x: number, y: number, w: number, h: number, body: readonly string[], band: readonly string[]): void {
  shadeCylinder(img, x, y, w, h, body, { minIndex: 1, ambient: 0.26 });
  // domed top and base ring
  hline(img, x + 1, x + w - 2, y, body[5]!); hline(img, x, x + w - 1, y + h - 1, body[1]!);
  hline(img, x, x + w - 1, y + 3, band[3]!); hline(img, x, x + w - 1, y + 4, band[1]!);
  setPixel(img, x, y + 3, band[5]!);
}

function smallTank(): SpriteSheet {
  return sprite('prop_gas_small', 14, 15, (c) => {
    const { img } = c;
    canister(img, 3, 3, 8, 12, DECK, BRASS);
    // valve wheel on top
    rect(img, 6, 1, 2, 2, BRASS[2]!); hline(img, 4, 9, 0, BRASS[4]!); setPixel(img, 4, 0, BRASS[3]!); setPixel(img, 9, 0, BRASS[1]!);
    // a status lamp
    glo(c, 5, 8, PEACH[4]!, '#ff9a70');
    setPixel(img, 9, 9, DECK[0]!);
  }, { outline: 'full' });
}

function skyBladder(): SpriteSheet {
  return sprite('prop_gas_plant', 18, 28, (c) => {
    const { img } = c;
    // anchor roots clamped to the deck, a curved stalk, and a buoyant bladder with a leafy collar
    for (let k = 0; k < 14; k++) {
      const x = 8 + Math.round(Math.sin(k * 0.38) * 2), y = 26 - k;
      setPixel(img, x, y, LEAF[3]!); setPixel(img, x + 1, y, LEAF[2]!); setPixel(img, x + 2, y, LEAF[1]!);
    }
    shadeSphere(img, 9, 8, 6.2, 6.8, BLOOM, { minIndex: 1, ambient: 0.28 });
    // veins on the bladder
    for (const [x1, y1] of [[9, 3], [5, 6], [13, 6]] as const) line(img, x1, y1, 9, 13, BLOOM[1]!, 'clip');
    setPixel(img, 6, 4, BLOOM[5]!); setPixel(img, 7, 3, BLOOM[5]!); setPixel(img, 6, 5, BLOOM[4]!);
    // collar leaves
    stamp(img, ['aa.....aa', '.abbbbba.'], 4, 13, { a: LEAF[4]!, b: LEAF[2]! });
    stamp(img, ['.aa', 'aab'], 1, 18, { a: LEAF[4]!, b: LEAF[2]! });
    stamp(img, ['aa.', 'baa'], 14, 20, { a: LEAF[4]!, b: LEAF[2]! });
    // clamp plate on the deck
    stamp(img, ['.aaaaaa.', 'bbbbbbbb'], 5, 26, { a: DECK[4]!, b: DECK[2]! });
    setPixel(img, 6, 26, BRASS[4]!); setPixel(img, 11, 26, BRASS[4]!);
  }, { outline: 'full' });
}

function tankStack(): SpriteSheet {
  return sprite('prop_gas_cluster', 24, 19, (c) => {
    const { img } = c;
    canister(img, 1, 4, 7, 15, SEED, BRASS);
    canister(img, 9, 7, 7, 12, DECK, BRASS);
    canister(img, 16, 2, 7, 17, SEED, BRASS);
    // pipe manifold across the bases and lamps
    rect(img, 2, 17, 21, 2, BRASS[2]!); hline(img, 2, 22, 17, BRASS[4]!); hline(img, 2, 22, 18, BRASS[0]!);
    glo(c, 4, 9, PEACH[4]!, '#ff9a70'); glo(c, 19, 7, PEACH[5]!, '#ffc890');
    vline(img, 12, 5, 7, DECK[4]!); setPixel(img, 12, 5, BRASS[4]!);
  }, { outline: 'full' });
}

function twistedGirders(): SpriteSheet {
  return sprite('prop_gas_debris', 28, 15, (c) => {
    const { img } = c;
    // a fallen girder and a buckled plating sheet; one cut end still warm
    for (let k = 0; k < 22; k++) { const x = 3 + k, y = 10 - Math.floor(Math.sin(k * 0.3) * 2.2); setPixel(img, x, y - 1, DECK[5]!); setPixel(img, x, y, DECK[4]!); setPixel(img, x, y + 1, DECK[3]!); setPixel(img, x, y + 2, DECK[1]!); }
    for (let k = 0; k < 22; k += 4) { setPixel(img, 3 + k, 11, DECK[0]!); }
    // buckled sheet
    stamp(img, ['..aaaaab', '.aaaaabb', 'aaaabbbb', 'abbbbbb.', 'bbbbb...'], 12, 3, { a: SEED[4]!, b: SEED[2]! });
    line(img, 14, 5, 19, 5, SEED[1]!); setPixel(img, 13, 6, BRASS[3]!); setPixel(img, 18, 4, BRASS[3]!);
    // cut end with a warm glow
    stamp(img, ['ab', 'ba'], 1, 9, { a: DECK[4]!, b: DECK[1]! });
    glo(c, 2, 11, PEACH[4]!, '#ff9a70'); glo(c, 3, 11, PEACH[3]!, '#ff9a70');
    // loose studs
    for (const x of [8, 18, 24]) { setPixel(img, x, 13, BRASS[3]!); setPixel(img, x + 1, 13, BRASS[1]!); }
    hline(img, 2, 25, 14, DECK[0]!);
  }, { outline: 'full' });
}

function seederLamp(): SpriteSheet {
  return sprite('prop_gas_light', 12, 30, (c) => {
    const { img } = c;
    shadeCylinder(img, 4, 12, 3, 17, SEED, { minIndex: 1, ambient: 0.28 });
    stamp(img, ['.aaaaa.', 'bbbbbbb'], 2, 28, { a: DECK[4]!, b: DECK[2]! });
    // brass cage with a peach orb, two fins and a finial
    rect(img, 2, 10, 7, 2, BRASS[3]!); hline(img, 2, 8, 10, BRASS[5]!); hline(img, 2, 8, 11, BRASS[1]!);
    shadeSphere(img, 5.5, 6.5, 3.8, 3.8, PEACH, { minIndex: 1, ambient: 0.5 });
    for (let y = 2; y < 11; y++) for (let x = 1; x < 10; x++) if ((img.data[(y * img.w + x) * 4 + 3] ?? 0) > 0 && y < 10) setPixel(c.em, x, y, getPx(img, x, y));
    vline(img, 2, 3, 9, BRASS[2]!); vline(img, 9, 3, 9, BRASS[1]!); setPixel(c.em, 2, 5, 0); setPixel(c.em, 9, 5, 0);
    setPixel(img, 5, 1, BRASS[5]!); setPixel(img, 6, 1, BRASS[3]!); setPixel(img, 5, 0, BRASS[4]!);
    setPixel(c.em, 4, 5, '#ffffff'); setPixel(img, 4, 5, '#ffffff');
  }, { outline: 'full' });
}

export function installGas(defTex: (id: string, f: () => TextureDef) => void, defSpr: (id: string, f: () => SpriteSheet) => void): void {
  defTex('t_gas_ground', gasGround);
  defTex('t_gas_ground_alt', gasGroundAlt);
  defTex('t_gas_path', gasPath);
  defTex('t_gas_cliff', gasCliff);
  defTex('t_gas_cliff_top', gasCliffTop);
  defTex('t_gas_liquid', gasLiquid);
  defTex('t_gas_hazard', ionPlate);
  defTex('t_gas_deco', gasDecoTex);
  defSpr('prop_gas_big', seederSpire);
  defSpr('prop_gas_small', smallTank);
  defSpr('prop_gas_plant', skyBladder);
  defSpr('prop_gas_cluster', tankStack);
  defSpr('prop_gas_debris', twistedGirders);
  defSpr('prop_gas_light', seederLamp);
}
void paint; void vline; void blob; void ellipse;
