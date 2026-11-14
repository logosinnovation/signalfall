// Terran world (Halcyon): green and gold, clear water, mossy cliffs, and the colony's own floors and walls.

import type { TextureDef } from '../../contracts/art';
import { PAL, createImage, setPixel, hash2, fbm, heightLight, lambert, rect, hline, vline, stamp, bayer } from '../lib/index';
import { T, GRASS_T, GOLD, SAND, DIRT, mk, ground, paint, grain, wp, wslab, tex, interior, type Img } from './kit';

const ROCK = mk(['#2f2a38', '#4a4250', '#6c6068', '#8d7f82', '#aea094', '#cfc2b0'] as const);
const WATER = mk(['#0c3c5e', '#13587f', '#1c7aa0', '#35a0bd', '#74c6d2', '#c2ecee'] as const);
const SHALLOW = mk(['#2a8a96', '#43a9ae', '#6cc6bc', '#98dccb', '#c8efd8', '#eefcee'] as const);
const COLONY = mk(['#4a463f', '#6a6559', '#8c8573', '#aea68f', '#cbc3a9', '#e6dfc6'] as const);
const PANEL = mk(['#3b4a4c', '#566b6a', '#76908a', '#9bb5a8', '#c1d6c4', '#e2f0dc'] as const);

// ---------------------------------------------------------------- grass family

const SEED = 801;
function grassT(vseed: number, kind: 'plain' | 'clover' | 'flowers'): Img {
  const img = ground({ r: GRASS_T, seed: SEED, vseed, mid: 2.5, amp: 0.6, cell: 8, oct: 2, relief: 0.38, vamp: 0.4, speck: 0.03, glint: 0.025 });
  for (let k = 0; k < 3; k++) {
    const x = Math.floor(hash2(k, 1, vseed + 9) * T), y = Math.floor(hash2(k, 2, vseed + 9) * T);
    wp(img, x, y, GRASS_T[4]!); wp(img, x, y + 1, GRASS_T[3]!); wp(img, x + 1, y + 1, GRASS_T[1]!);
  }
  if (kind === 'clover') for (const [x, y] of [[4, 5], [10, 9], [6, 12]] as const) stamp(img, ['.a.', 'aba', '.a.'], x - 1, y - 1, { a: GRASS_T[4]!, b: GRASS_T[2]! });
  if (kind === 'flowers') for (const [x, y, c] of [[4, 4, '#ffffff'], [10, 7, '#ffd45c'], [6, 11, '#ff9ad0']] as const) { setPixel(img, x, y, c); setPixel(img, x, y + 1, GRASS_T[1]!); }
  return img;
}
function terranGrass(): TextureDef {
  return tex('t_terran_grass', grassT(1, 'plain'), { variants: [grassT(2, 'plain'), grassT(3, 'clover'), grassT(4, 'plain'), grassT(5, 'plain'), grassT(6, 'flowers')] });
}

// ---------------------------------------------------------------- dirt, rock

function dirtTile(vseed: number, kind: 'plain' | 'pebbles' | 'roots'): Img {
  const img = ground({ r: DIRT, seed: 840, vseed, mid: 2.3, amp: 0.45, cell: 8, oct: 2, relief: 0.28, vamp: 0.3, speck: 0.04, glint: 0.025 });
  if (kind === 'pebbles') {
    stamp(img, ['la.', 'amd', '.dd'], 4, 5, { l: DIRT[5]!, a: DIRT[4]!, m: DIRT[3]!, d: DIRT[1]! });
    stamp(img, ['am', 'md'], 10, 10, { a: DIRT[4]!, m: DIRT[3]!, d: DIRT[1]! });
  } else if (kind === 'roots') {
    for (let k = 0; k < 8; k++) setPixel(img, 3 + k, 6 + (k > 3 ? 1 : 0), DIRT[0]!);
    for (let k = 0; k < 5; k++) setPixel(img, 7 + (k > 2 ? 1 : 0), 7 + k, DIRT[1]!);
  }
  return img;
}
function terranDirt(): TextureDef {
  return tex('t_terran_dirt', dirtTile(1, 'plain'), { variants: [dirtTile(2, 'plain'), dirtTile(3, 'pebbles'), dirtTile(4, 'roots')] });
}

/** Cliff face: horizontal strata with vertical fissures; period 16 in both axes so it repeats up any wall. */
function cliffTile(vseed: number, kind: 'plain' | 'moss' | 'fissure'): Img {
  const img = createImage(T, T);
  const hf = (x: number, y: number): number => {
    const strata = Math.sin((y / 16) * Math.PI * 2 * 2 + fbm(x, y, 850, 8, 2, T) * 3) * 0.6;
    return strata + fbm(x, y, 851, 4, 2, T) * 1.2;
  };
  const lit = heightLight(T, T, hf, { strength: 1.3 });
  const flat = lambert(0, 0, 1);
  paint(img, ROCK, (x, y) => {
    let v = 2.5 + (lit[y * T + x]! - flat) * 5 + (fbm(x, y, vseed, 8, 2, T) - 0.5) * 0.4 * interior(x, y);
    if (hash2(x, y, vseed + 4) < 0.03) v -= 1;
    return v;
  }, 0.4);
  // strata lines: a lit lip with a shadow underneath, at fixed rows (identical in every variant)
  for (const y of [5, 12]) for (let x = 0; x < T; x++) { if (hash2(x, y, 852) > 0.3) { setPixel(img, x, y, ROCK[3]!); setPixel(img, x, y + 1, ROCK[1]!); } }
  if (kind === 'fissure') for (let k = 0; k < 9; k++) { setPixel(img, 7 + (k % 5 === 4 ? 1 : 0), 3 + k, ROCK[0]!); setPixel(img, 8 + (k % 5 === 4 ? 1 : 0), 3 + k, ROCK[4]!); }
  if (kind === 'moss') { stamp(img, ['mnm', 'mmn', '.m.'], 8, 5, { m: GRASS_T[1]!, n: GRASS_T[2]! }); stamp(img, ['nm', 'mm'], 3, 9, { m: GRASS_T[1]!, n: GRASS_T[3]! }); }
  return img;
}
function terranRock(): TextureDef {
  const a = cliffTile(1, 'plain');
  return tex('t_terran_rock', a, { variants: [a, cliffTile(2, 'plain'), cliffTile(3, 'fissure'), cliffTile(4, 'moss')] });
}

function rockTop(vseed: number, kind: 'plain' | 'moss' | 'grass'): Img {
  const img = ground({ r: ROCK, seed: 860, vseed, mid: 3.1, amp: 0.4, cell: 8, oct: 2, relief: 0.5, vamp: 0.3, speck: 0.03, glint: 0.025 });
  if (kind !== 'plain') {
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      if (interior(x, y) < 0.3) continue;
      const n = fbm(x, y, vseed + 61, 4, 2, T);
      if (n > (kind === 'moss' ? 0.66 : 0.6)) setPixel(img, x, y, n > 0.74 ? GRASS_T[2]! : hash2(x, y, vseed) > 0.8 ? GRASS_T[4]! : GRASS_T[3]!);
    }
  }
  return img;
}
function terranRockTop(): TextureDef {
  return tex('t_terran_rock_top', rockTop(1, 'plain'), { variants: [rockTop(2, 'plain'), rockTop(3, 'moss'), rockTop(4, 'grass')] });
}

// ---------------------------------------------------------------- water (animated)

function waterFrame(r: readonly string[], f: number, seed: number, crest: number, base: number): Img {
  const img = createImage(T, T);
  const sparks: [number, number][] = [];
  for (let k = 0; k < 5; k++) sparks.push([Math.floor(hash2(k, 1, seed) * T), Math.floor(hash2(k, 2, seed) * T)]);
  paint(img, r, (x, y) => {
    const warp = fbm(x, y, seed + 1, 8, 2, T) * 3.6;
    const w = Math.sin(((y * 2 - x - f * 4) / 16) * Math.PI * 2 + warp);
    const broken = fbm(x, y, seed + 3, 4, 2, T);
    let v = base + fbm(x, y, seed + 2, 8, 2, T) * 0.8 + w * 0.2;
    if (w > crest && broken > 0.45) v += 1.0 + (w > 0.96 && broken > 0.55 ? 0.9 : 0);
    else if (w < -0.85) v -= 0.5;
    return v;
  }, 0.5);
  sparks.forEach(([x, y], k) => { if (k % 4 === f) setPixel(img, x, y, r[5]!); });
  return img;
}
function terranWater(): TextureDef {
  const frames = [0, 1, 2, 3].map((f) => waterFrame(WATER, f, 870, 0.82, 1.9));
  return tex('t_terran_water', frames[0]!, { frames, fps: 3 });
}
function terranShallows(): TextureDef {
  const frames = [0, 1, 2, 3].map((f) => {
    const img = waterFrame(SHALLOW, f, 880, 0.88, 1.8);
    // sandy bed showing through: warm flecks that do not move
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) if (hash2(x, y, 881) > 0.975) setPixel(img, x, y, SAND[3]!);
    return img;
  });
  return tex('t_terran_shallows', frames[0]!, { frames, fps: 3 });
}

// ---------------------------------------------------------------- tall grass (encounter grass)

function tallTile(vseed: number, seedheads: boolean): Img {
  const img = createImage(T, T, GRASS_T[0]!);
  paint(img, GRASS_T, (x, y) => 0.9 + (fbm(x, y, 890, 8, 2, T) - 0.5) * 0.9, 0.3);
  const blades: { x: number; y: number; h: number; lean: number }[] = [];
  for (let k = 0; k < 16; k++) blades.push({ x: k, y: Math.floor(hash2(k, 2, vseed) * T), h: 5 + Math.floor(hash2(k, 3, vseed) * 4), lean: hash2(k, 4, vseed) > 0.5 ? 1 : -1 });
  blades.sort((a, b) => a.y - b.y);
  for (const b of blades) {
    for (let j = 0; j < b.h; j++) {
      const t = j / (b.h - 1);
      const x = b.x + (j > b.h - 3 ? b.lean : 0);
      const y = b.y - j;
      const c = j === b.h - 1 ? GRASS_T[5]! : t > 0.6 ? GRASS_T[4]! : t > 0.25 ? GRASS_T[3]! : GRASS_T[2]!;
      wp(img, x, y, c);
      // shadow on the right of the lower stem
      if (j < b.h - 2) wp(img, x + 1, y, GRASS_T[1]!);
    }
  }
  if (seedheads) for (const [x, y] of [[4, 3], [11, 9]] as const) { setPixel(img, x, y, GOLD[3]!); setPixel(img, x, y + 1, GOLD[2]!); setPixel(img, x, y - 1, GOLD[4]!); }
  return img;
}
function terranTall(): TextureDef {
  return tex('t_terran_tallgrass', tallTile(1, false), { variants: [tallTile(2, false), tallTile(3, true), tallTile(4, false)] });
}

// ---------------------------------------------------------------- colony

function colonyFloorTile(seed: number, kind: 'plain' | 'plate' | 'moss'): Img {
  const img = createImage(T, T);
  for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
    const t = hash2(tx, ty, 895);
    wslab(img, tx * 8, ty * 8, 8, 8, COLONY, t > 0.7 ? 3 : 2, true);
  }
  grain(img, seed, 0.03, 0.03, COLONY, [COLONY[2]!, COLONY[3]!]);
  if (kind === 'plate') { rect(img, 3, 3, 10, 10, COLONY[3]!); hline(img, 3, 12, 3, COLONY[5]!); vline(img, 3, 3, 12, COLONY[5]!); hline(img, 3, 12, 12, COLONY[1]!); vline(img, 12, 3, 12, COLONY[1]!); stamp(img, ['aa', 'a.'], 5, 5, { a: PAL.orange[3]! }); }
  if (kind === 'moss') { stamp(img, ['mn', '.m'], 7, 7, { m: GRASS_T[1]!, n: GRASS_T[3]! }); setPixel(img, 8, 15, GRASS_T[2]!); setPixel(img, 0, 8, GRASS_T[2]!); }
  void bayer;
  return img;
}
function colonyFloor(): TextureDef {
  const a = colonyFloorTile(1, 'plain');
  return tex('t_colony_floor', a, { variants: [a, colonyFloorTile(2, 'plain'), colonyFloorTile(3, 'plate'), colonyFloorTile(4, 'moss')] });
}

function colonyWallTile(seed: number, kind: 'plain' | 'patch' | 'rust'): Img {
  const img = createImage(T, T);
  // vertical corrugation, 4 px period: lit rib, body, body, shaded rib
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const m = x % 4;
    let i = m === 0 ? 3.2 : m === 3 ? 1.4 : 2.3;
    i += (fbm(x, y, 897, 8, 2, T) - 0.5) * 0.6;
    if (hash2(x, y, seed) < 0.03) i -= 0.7;
    setPixel(img, x, y, PANEL[Math.max(0, Math.min(5, Math.floor(i)))]!);
  }
  if (kind === 'patch') { rect(img, 3, 4, 9, 8, PANEL[2]!); hline(img, 3, 11, 4, PANEL[4]!); vline(img, 3, 4, 11, PANEL[3]!); hline(img, 3, 11, 11, PANEL[0]!); vline(img, 11, 4, 11, PANEL[1]!); for (const [x, y] of [[4, 5], [10, 5], [4, 10], [10, 10]] as const) setPixel(img, x, y, PANEL[4]!); }
  if (kind === 'rust') for (let y = 0; y < T; y++) { const x = 5 + (hash2(y, 3, seed) > 0.7 ? 1 : 0); setPixel(img, x, y, y < 6 ? '#b25a2a' : '#8a3f20'); if (y > 8) setPixel(img, x + 1, y, '#5e2c1a'); }
  return img;
}
function colonyWall(): TextureDef {
  const a = colonyWallTile(1, 'plain');
  return tex('t_colony_wall', a, { variants: [a, colonyWallTile(2, 'plain'), colonyWallTile(5, 'plain'), colonyWallTile(3, 'patch'), colonyWallTile(6, 'plain'), colonyWallTile(4, 'rust')] });
}

export function installTerran(define: (id: string, f: () => TextureDef) => void): void {
  define('t_terran_grass', terranGrass);
  define('t_terran_dirt', terranDirt);
  define('t_terran_rock', terranRock);
  define('t_terran_rock_top', terranRockTop);
  define('t_terran_water', terranWater);
  define('t_terran_shallows', terranShallows);
  define('t_terran_tallgrass', terranTall);
  define('t_colony_floor', colonyFloor);
  define('t_colony_wall', colonyWall);
}

