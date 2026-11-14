// Earth / Cape Meridian textures: warm late-afternoon gold, teal sea, white academy stone, navy.

import type { TextureDef } from '../../contracts/art';
import {
  createImage, setPixel, hash2, fbm, heightLight, lambert, rect, hline, vline, circle, stamp,
} from '../lib/index';
import {
  T, GRASS, SAND, SEA, STONE, NAVY, CONC, mk, ground, wp, wstamp, wslab, paint, grain, tex, interior, stain, type Img,
} from './kit';

const PLAZA = mk(['#6f7a99', '#98a2bd', '#c0c8dc', '#dfe5f1', '#f2f5fb', '#ffffff'] as const);

// ---------------------------------------------------------------- grass

const GRASS_SEED = 101;

function grassBase(vseed: number, tufts: number): Img {
  const img = ground({ r: GRASS, seed: GRASS_SEED, vseed, mid: 2.5, amp: 0.65, cell: 8, oct: 2, relief: 0.38, vamp: 0.4, speck: 0.03, glint: 0.025 });
  for (let k = 0; k < tufts; k++) {
    const x = Math.floor(hash2(k, 1, vseed + 7) * T), y = Math.floor(hash2(k, 2, vseed + 7) * T);
    wp(img, x, y, GRASS[4]!); wp(img, x, y + 1, GRASS[3]!); wp(img, x + 1, y + 1, GRASS[1]!);
    if (k % 2 === 0) wp(img, x - 1, y + 1, GRASS[3]!);
  }
  return img;
}

function flowerTile(vseed: number, petals: readonly string[], n: number): Img {
  const img = grassBase(vseed, 3);
  const key = (p: string) => ({ p, c: '#ffd45c', s: GRASS[1]! });
  for (let k = 0; k < n; k++) {
    // flowers stay in the interior so the edge continues plain grass
    const x = 3 + Math.floor(hash2(k, 5, vseed) * 9), y = 3 + Math.floor(hash2(k, 6, vseed) * 9);
    const p = petals[k % petals.length]!;
    if (k % 3 === 2) { setPixel(img, x, y, p); setPixel(img, x, y + 1, GRASS[1]!); }
    else stamp(img, ['.p.', 'pcp', '.ps'], x - 1, y - 1, key(p));
  }
  return img;
}

function grass(): TextureDef {
  return tex('t_earth_grass', grassBase(1, 4), {
    variants: [grassBase(2, 3), grassBase(3, 6), grassBase(4, 2), grassBase(5, 4)],
  });
}
function grassFlowers(): TextureDef {
  return tex('t_earth_grass_flowers', flowerTile(11, ['#ffffff', '#ff8fc8'], 4), {
    variants: [flowerTile(12, ['#ffe27a', '#ffffff'], 3), flowerTile(13, ['#c8a8ff', '#ffffff'], 4), grassBase(2, 3)],
  });
}

// ---------------------------------------------------------------- stone path

export interface Row { y: number; h: number; starts: number[] }
export function pavers(vseed: number, rows: readonly Row[], toneBase: number, moss: number, R: readonly string[] = STONE, mossC: readonly string[] = GRASS): Img {
  const img = createImage(T, T, R[0]!);
  rows.forEach((row, ri) => {
    row.starts.forEach((sx, si) => {
      const next = row.starts[(si + 1) % row.starts.length]!;
      const w = ((next - sx + T - 1) % T) + 1;
      const t = hash2(ri * 7 + si, 3, vseed);
      wslab(img, sx, row.y, w, row.h, R, toneBase + (t < 0.3 ? -1 : 0), true);
      // speckle on the stone face
      for (let k = 0; k < 3; k++) {
        const px = sx + 1 + Math.floor(hash2(k, ri * 5 + si, vseed + 2) * Math.max(1, w - 3));
        const py = row.y + 1 + Math.floor(hash2(k, ri * 5 + si, vseed + 3) * Math.max(1, row.h - 3));
        wp(img, px, py, hash2(k, si, vseed) > 0.5 ? R[toneBase - 1]! : R[toneBase + 1]!);
      }
    });
  });
  for (let k = 0; k < moss; k++) {
    const x = 1 + Math.floor(hash2(k, 8, vseed) * 14), y = 1 + Math.floor(hash2(k, 9, vseed) * 14);
    setPixel(img, x, y, mossC[2]!); setPixel(img, x + 1, y, mossC[3]!);
  }
  return img;
}

function path(): TextureDef {
  const R1: Row[] = [{ y: 0, h: 8, starts: [0, 7] }, { y: 8, h: 8, starts: [3, 11] }];
  const img = pavers(1, R1, 2, 0);
  return tex('t_earth_path', img, { variants: [pavers(2, R1, 2, 2), pavers(3, R1, 2, 0), pavers(4, R1, 2, 3)] });
}

// ---------------------------------------------------------------- plaza (polished academy tile)

function plazaTile(kind: 'plain' | 'medal' | 'inlay'): Img {
  const img = createImage(T, T, PLAZA[0]!);
  for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
    const x = tx * 8, y = ty * 8;
    const r = PLAZA;
    const base = 2;
    rect(img, x + 1, y + 1, 7, 7, r[base]!);
    hline(img, x + 1, x + 7, y + 1, r[base + 1]!);
    vline(img, x + 1, y + 1, y + 7, r[base + 1]!);
    hline(img, x + 1, x + 7, y + 7, r[base - 1]!);
    vline(img, x + 7, y + 1, y + 7, r[base - 1]!);
    // polished gloss: short diagonal sheen at the upper left, faint
    for (let k = 0; k < 3; k++) setPixel(img, x + 2 + k, y + 4 - k, r[base + 2]!);
    if (kind === 'inlay' && tx === ty) {
      // navy inset with a pale star: stays inside the cell so every variant keeps the same edges
      rect(img, x + 2, y + 2, 5, 5, NAVY[2]!); hline(img, x + 2, x + 6, y + 2, NAVY[3]!); vline(img, x + 2, y + 2, y + 6, NAVY[3]!);
      hline(img, x + 2, x + 6, y + 6, NAVY[1]!); vline(img, x + 6, y + 2, y + 6, NAVY[1]!);
      setPixel(img, x + 4, y + 4, PLAZA[5]!); setPixel(img, x + 3, y + 4, NAVY[4]!); setPixel(img, x + 5, y + 4, NAVY[4]!); setPixel(img, x + 4, y + 3, NAVY[4]!); setPixel(img, x + 4, y + 5, NAVY[4]!);
    }
  }
  // grout lines at x = 0 and y = 0 read as the lit joint
  hline(img, 0, 15, 0, PLAZA[1]!); vline(img, 0, 0, 15, PLAZA[1]!);
  hline(img, 0, 15, 8, PLAZA[1]!); vline(img, 8, 0, 15, PLAZA[1]!);
  if (kind === 'medal') {
    circle(img, 7.5, 7.5, 5.2, NAVY[2]!);
    circle(img, 7.5, 7.5, 4.2, PLAZA[3]!);
    circle(img, 7.5, 7.5, 2.4, NAVY[3]!);
    // compass star
    for (const [dx, dy] of [[0, -4], [0, 3], [-4, 0], [3, 0]] as const) setPixel(img, 7 + dx + (dx > 0 ? 1 : 0), 7 + dy + (dy > 0 ? 1 : 0), NAVY[3]!);
    setPixel(img, 7, 7, PLAZA[5]!); setPixel(img, 8, 7, PLAZA[4]!); setPixel(img, 7, 8, PLAZA[4]!); setPixel(img, 8, 8, PLAZA[3]!);
    hline(img, 5, 10, 2, PLAZA[4]!);
  }
  return img;
}

function plaza(): TextureDef {
  const plain = plazaTile('plain');
  return tex('t_earth_plaza', plain, { variants: [plain, plain, plain, plazaTile('inlay'), plain, plain, plain, plain, plazaTile('medal'), plain] });
}

// ---------------------------------------------------------------- sand

function sandTile(vseed: number, shells: boolean): Img {
  const img = createImage(T, T);
  const hf = (x: number, y: number): number => Math.sin(((x + y * 2) / 16) * Math.PI * 2 + fbm(x, y, 202, 8, 2, T) * 4) * 0.5 + fbm(x, y, 203, 4, 2, T) * 0.4;
  const lit = heightLight(T, T, hf, { strength: 1.1 });
  const flat = lambert(0, 0, 1);
  paint(img, SAND, (x, y) => {
    let v = 2.55 + (lit[y * T + x]! - flat) * 3.4 + (fbm(x, y, vseed, 8, 2, T) - 0.5) * 0.5 * interior(x, y);
    const g = hash2(x, y, vseed + 77);
    if (g < 0.03) v -= 1; else if (g > 0.975) v += 1;
    return v;
  }, 0.4);
  if (shells) {
    stamp(img, ['.ab.', 'abcd', '.cdd'], 5, 6, { a: SAND[5]!, b: '#ffd8d0', c: '#e8a0a8', d: SAND[1]! });
    setPixel(img, 11, 11, SAND[5]!); setPixel(img, 12, 11, SAND[1]!);
  }
  return img;
}

function sand(): TextureDef {
  return tex('t_earth_sand', sandTile(1, false), { variants: [sandTile(2, false), sandTile(3, true), sandTile(4, false)] });
}

// ---------------------------------------------------------------- sea (animated, 4 frames)

function seaFrame(f: number): Img {
  const img = createImage(T, T);
  const sparks: [number, number][] = [];
  for (let k = 0; k < 7; k++) sparks.push([Math.floor(hash2(k, 1, 61) * T), Math.floor(hash2(k, 2, 61) * T)]);
  paint(img, SEA, (x, y) => {
    const warp = fbm(x, y, 301, 8, 2, T) * 3.6;
    // phase moves 2 px per frame in y: after 4 frames the pattern repeats (period 8 px in y)
    const w = Math.sin(((y * 2 + x - f * 4) / 16) * Math.PI * 2 + warp);
    const broken = fbm(x, y, 303, 4, 2, T);
    let v = 2.2 + fbm(x, y, 302, 8, 2, T) * 0.9 + w * 0.22;
    if (w > 0.8 && broken > 0.42) v = 3.15 + (w > 0.95 && broken > 0.5 ? 1 : 0);
    else if (w < -0.85) v -= 0.55;
    return v;
  }, 0.5);
  sparks.forEach(([x, y], k) => {
    if (k % 4 === f) { setPixel(img, x, y, SEA[5]!); setPixel(img, (x + 1) % T, y, SEA[4]!); }
  });
  return img;
}

function sea(): TextureDef {
  const frames = [0, 1, 2, 3].map(seaFrame);
  return tex('t_earth_sea', frames[0]!, { frames, fps: 3 });
}

// ---------------------------------------------------------------- academy wall (16x16, repeats vertically)

function wallTile(vseed: number, kind: 'plain' | 'stain' | 'ivy'): Img {
  const img = createImage(T, T, STONE[1]!);
  const rows: Row[] = [{ y: 0, h: 8, starts: [0, 10] }, { y: 8, h: 8, starts: [5, 13] }];
  rows.forEach((row, ri) => row.starts.forEach((sx, si) => {
    const next = row.starts[(si + 1) % row.starts.length]!;
    const w = ((next - sx + T - 1) % T) + 1;
    const t = hash2(ri * 3 + si, 4, vseed);
    wslab(img, sx, row.y, w, row.h, STONE, t < 0.4 ? 2 : 3, true);
  }));
  grain(img, vseed + 50, 0.025, 0.02, STONE, [STONE[2]!, STONE[3]!]);
  if (kind === 'stain') {
    for (let y = 2; y < 13; y++) { const x = 6 + Math.floor(hash2(y, 1, vseed) * 2); if (hash2(y, 2, vseed) > 0.2) setPixel(img, x, y, STONE[2]!); if (y > 6) setPixel(img, x + 1, y, STONE[2]!); }
  }
  if (kind === 'ivy') {
    wstamp(img, ['.g.', 'ghg', '.gg', 'g..'], 9, 9, { g: GRASS[2]!, h: GRASS[3]! });
    wstamp(img, ['g.', 'gh', '.g'], 10, 4, { g: GRASS[1]!, h: GRASS[3]! });
  }
  return img;
}

function wallWhite(): TextureDef {
  const plain = wallTile(1, 'plain');
  return tex('t_earth_wall_white', plain, { variants: [wallTile(2, 'plain'), plain, wallTile(3, 'stain'), wallTile(4, 'ivy')] });
}

// ---------------------------------------------------------------- navy roof tiles

function roofTile(vseed: number, moss: boolean): Img {
  const img = createImage(T, T);
  const N = NAVY;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const r = Math.floor(y / 4), v = y % 4;
    const ox = (r % 2) * 4;
    const u = (x + ox) % 8;
    const tone = hash2(Math.floor((x + ox) / 8), r, vseed);
    const i = tone > 0.82 ? 3.1 : 2.4;
    let c = N[Math.floor(i)]!;
    if (v === 0) c = N[Math.min(5, Math.floor(i) + 1)]!;
    else if (v === 3) c = N[Math.max(0, Math.floor(i) - 1)]!;
    if (v === 3 && (u === 0 || u === 7)) c = N[Math.max(0, Math.floor(i) - 1)]!;
    if (v === 2 && (u === 0 || u === 7)) c = N[Math.max(0, Math.floor(i) - 1)]!;
    if (u === 0 && v < 3) c = N[Math.min(5, Math.floor(i) + 1)]!;
    setPixel(img, x, y, c);
  }
  if (moss) { stamp(img, ['mn', '.m'], 9, 6, { m: GRASS[1]!, n: GRASS[2]! }); setPixel(img, 4, 11, GRASS[1]!); }
  return img;
}

function roof(): TextureDef {
  return tex('t_earth_roof', roofTile(1, false), { variants: [roofTile(2, false), roofTile(3, false), roofTile(4, true)] });
}

// ---------------------------------------------------------------- hedge

function hedgeTile(vseed: number, berries: boolean): Img {
  const img = createImage(T, T);
  const G = GRASS;
  const hf = (x: number, y: number): number => fbm(x, y, 401, 4, 3, T) * 5 + fbm(x, y, 402, 2, 2, T) * 1.2;
  const lit = heightLight(T, T, hf, { strength: 1.2 });
  const flat = lambert(0, 0, 1);
  paint(img, G, (x, y) => {
    let v = 1.5 + (lit[y * T + x]! - flat) * 4 + (fbm(x, y, 403, 8, 2, T) - 0.5) * 0.8;
    if (hash2(x, y, vseed) < 0.07) v += 1.2;
    return v;
  }, 0.5);
  if (berries) {
    for (const [x, y] of [[4, 5], [10, 9], [6, 12]] as const) { setPixel(img, x, y, '#ff5a5f'); setPixel(img, x, y + 1, '#8a1b30'); }
  }
  return img;
}

function hedge(): TextureDef {
  return tex('t_earth_hedge', hedgeTile(1, false), { variants: [hedgeTile(2, false), hedgeTile(3, true), hedgeTile(4, false)] });
}

// ---------------------------------------------------------------- launchpad

function padTile(kind: 'plain' | 'plate' | 'stain' | 'ring' | 'stripe'): Img {
  const img = ground({ r: CONC, seed: 501, vseed: 510 + kind.length, mid: 2.5, amp: 0.3, cell: 4, oct: 2, relief: 0.08, vamp: 0.25, speck: 0.03, glint: 0.02 });
  // expansion joint along the bottom and right edge (shared by all variants)
  hline(img, 0, 15, 15, CONC[1]!); vline(img, 15, 0, 15, CONC[1]!);
  if (kind === 'plate') {
    rect(img, 4, 4, 8, 8, CONC[3]!); hline(img, 4, 11, 4, CONC[4]!); vline(img, 4, 4, 11, CONC[4]!); hline(img, 4, 11, 11, CONC[1]!); vline(img, 11, 4, 11, CONC[1]!);
    for (const [x, y] of [[5, 5], [10, 5], [5, 10], [10, 10]] as const) { setPixel(img, x, y, CONC[5]!); setPixel(img, x + (x > 7 ? 0 : 0), y + 0, CONC[5]!); }
    for (let k = 0; k < 4; k++) hline(img, 6, 9, 6 + k * 1, k % 2 ? CONC[2]! : CONC[3]!);
  } else if (kind === 'stain') {
    stain(img, 8, 8, 3.6, 520, CONC[1]!, CONC[2]!);
  } else if (kind === 'ring') {
    // small amber corner marker
    stamp(img, ['aaa', 'a..', 'a..'], 2, 2, { a: '#e6b030' });
  } else if (kind === 'stripe') {
    rect(img, 0, 6, 16, 3, '#e8b73a'); hline(img, 0, 15, 6, '#ffd870'); hline(img, 0, 15, 8, '#b4832a');
    for (let x = 0; x < 16; x++) if (hash2(x, 3, 522) < 0.2) setPixel(img, x, 7, '#c99a30');
  }
  return img;
}

function launchpad(): TextureDef {
  const plain = padTile('plain');
  return tex('t_earth_launchpad', plain, { variants: [plain, padTile('stain'), padTile('plate'), padTile('ring')] });
}
function launchpadStripe(): TextureDef {
  return tex('t_earth_launchpad_stripe', padTile('stripe'));
}

export function installEarth(define: (id: string, f: () => TextureDef) => void): void {
  define('t_earth_grass', grass);
  define('t_earth_grass_flowers', grassFlowers);
  define('t_earth_path', path);
  define('t_earth_plaza', plaza);
  define('t_earth_sand', sand);
  define('t_earth_sea', sea);
  define('t_earth_wall_white', wallWhite);
  define('t_earth_roof', roof);
  define('t_earth_hedge', hedge);
  define('t_earth_launchpad', launchpad);
  define('t_earth_launchpad_stripe', launchpadStripe);
}

