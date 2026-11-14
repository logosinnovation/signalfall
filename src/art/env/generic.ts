// Generic biome textures and puzzle gates: chasm, lava, acid, ice, snow, rubble, metal door, relay base.

import type { TextureDef } from '../../contracts/art';
import { PAL, createImage, setPixel, hash2, fbm, heightLight, lambert, rect, hline, vline, stamp, circle, bayer } from '../lib/index';
import { T, ICE, SNOW, BASALT, CONC, mk, ground, paint, wp, tex, interior, maskOf, type Img } from './kit';

const VOID = mk(['#04050d', '#080a18', '#0d1026', '#141836', '#1f2650', '#2f3a72'] as const);
const LAVA = mk(['#5a1410', '#9a2412', '#e04a18', '#ff8a2a', '#ffc860', '#fff0b0'] as const);
const ACID = mk(['#0f3a1c', '#1b6128', '#33902e', '#6cc238', '#aee858', '#e4ffa0'] as const);
const RK = mk(['#2a2630', '#443e4a', '#625a62', '#827880', '#a39a9c', '#c4bbb4'] as const);
const ST = PAL.steel;

// ---------------------------------------------------------------- chasm

function chasmTile(seed: number): Img {
  const img = createImage(T, T);
  paint(img, VOID, (x, y) => 1.5 + (fbm(x, y, 910, 8, 2, T) - 0.5) * 1.1 + (fbm(x, y, seed, 8, 2, T) - 0.5) * 0.5 * interior(x, y), 0.3);
  for (let k = 0; k < 4; k++) setPixel(img, 2 + Math.floor(hash2(k, 1, seed) * 12), 2 + Math.floor(hash2(k, 2, seed) * 12), VOID[5]!);
  return img;
}
function chasm(): TextureDef {
  return tex('t_chasm', chasmTile(1), { variants: [chasmTile(2), chasmTile(3)] });
}
function chasmEdge(): TextureDef {
  const mkE = (seed: number): Img => {
    const img = chasmTile(seed);
    for (let x = 0; x < T; x++) {
      const depth = 3 + Math.floor(hash2(x >> 1, 7, 911) * 3); // shared jagged lip so variants line up
      for (let y = 0; y < depth; y++) {
        const c = y === 0 ? RK[5]! : y === depth - 1 ? RK[1]! : y < 2 ? RK[4]! : RK[3]!;
        setPixel(img, x, y, hash2(x, y, seed) < 0.12 ? RK[2]! : c);
      }
      if (depth < 5) setPixel(img, x, depth, RK[0]!);
    }
    return img;
  };
  return tex('t_chasm_edge', mkE(1), { variants: [mkE(2)] });
}

// ---------------------------------------------------------------- lava (animated, emissive)

function lavaFrames(): { frames: Img[]; em: Img } {
  const hf = (x: number, y: number): number => fbm(x, y, 902, 8, 2, T) * 3;
  const lit = heightLight(T, T, hf, { strength: 1.0 });
  const flat = lambert(0, 0, 1);
  const N = (x: number, y: number): number => fbm(x, y, 901, 4, 2, T);
  const frames: Img[] = [];
  for (let f = 0; f < 4; f++) {
    const img = createImage(T, T);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const n = N(x, y);
      const pool = n < 0.36, rim = n < 0.4, crack = Math.abs(n - 0.62) < 0.022;
      if (pool || crack) {
        const phase = f / 4 + hash2(x >> 1, y >> 1, 5) * 0.5 + n * 2;
        const heat = 0.5 + 0.5 * Math.sin(phase * Math.PI * 2);
        const base = pool ? 1.8 + (0.36 - n) * 8 : 2.2;
        setPixel(img, x, y, LAVA[Math.max(0, Math.min(5, Math.floor(base + heat * 1.3)))]!);
      } else if (rim) {
        setPixel(img, x, y, (x + y) % 2 === 0 ? LAVA[0]! : BASALT[1]!);
      } else {
        const v = 2.0 + (lit[y * T + x]! - flat) * 5;
        const i = Math.max(0, Math.min(5, Math.floor(v)));
        setPixel(img, x, y, BASALT[hash2(x, y, 903) < 0.04 ? Math.max(0, i - 1) : i]!);
      }
    }
    frames.push(img);
  }
  const em = maskOf(T, T, (x, y) => {
    const n = N(x, y);
    if (n < 0.36) return '#ff7a28';
    if (Math.abs(n - 0.62) < 0.022) return '#ff9a3a';
    if (n < 0.4) return '#b8401c';
    return 0;
  });
  return { frames, em };
}
function lava(): TextureDef {
  const { frames, em } = lavaFrames();
  return tex('t_lava', frames[0]!, { frames, fps: 3, emissive: em });
}

// ---------------------------------------------------------------- acid (animated, emissive)

function acid(): TextureDef {
  const frames: Img[] = [];
  const bubbles: [number, number][] = [[3, 4], [11, 3], [7, 11], [13, 12]];
  for (let f = 0; f < 4; f++) {
    const img = createImage(T, T);
    paint(img, ACID, (x, y) => {
      const warp = fbm(x, y, 921, 8, 2, T) * 3.4;
      const w = Math.sin(((x * 2 + y - f * 4) / 16) * Math.PI * 2 + warp);
      let v = 1.5 + fbm(x, y, 922, 8, 2, T) * 0.9 + w * 0.15;
      if (w > 0.9 && fbm(x, y, 923, 4, 2, T) > 0.5) v += 1.4;
      return v;
    }, 0.5);
    bubbles.forEach(([bx, by], k) => {
      const ph = (f + k) % 4;
      // a bubble swells and pops: dark ring, bright ring, then nothing
      if (ph === 1) { setPixel(img, bx, by, ACID[4]!); setPixel(img, bx + 1, by, ACID[3]!); }
      else if (ph === 2) { setPixel(img, bx, by, ACID[5]!); setPixel(img, bx + 1, by + 1, ACID[3]!); setPixel(img, bx - 1, by, ACID[3]!); }
    });
    frames.push(img);
  }
  // a dim, even glow: the pool lights its surroundings
  const em = maskOf(T, T, () => '#2c7426');
  return tex('t_acid', frames[0]!, { frames, fps: 3, emissive: em });
}

// ---------------------------------------------------------------- ice, snow

function iceTile(seed: number, kind: 'plain' | 'cracks' | 'frost'): Img {
  // frozen-lake plates: jittered cells in narrow, cool tones with pale hairline cracks between them
  const img = createImage(T, T);
  // plate centres are fixed (shared by every variant, so edges match); only tone varies per variant
  const pts = ([[3.5, 4], [11.5, 6.5], [6.5, 12.5]] as const).map(([x, y], i) => ({ x, y, t: 2.8 + hash2(i, seed, 931) * 0.8 }));
  const wd = (a: number, b: number): number => { let d = a - b; if (d > 8) d -= 16; if (d < -8) d += 16; return d; };
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    let d1 = 1e9, d2 = 1e9, bi = 0;
    pts.forEach((p, i) => { const d = Math.hypot(wd(x, p.x), wd(y, p.y)); if (d < d1) { d2 = d1; d1 = d; bi = i; } else if (d < d2) d2 = d; });
    const p = pts[bi]!;
    let v = p.t + (fbm(x, y, 933, 8, 2, T) - 0.5) * 0.7 + (-wd(x, p.x) - wd(y, p.y)) * 0.03;
    if (d2 - d1 < 0.8) v = 4.4; // hairline crack, pale
    else if (d2 - d1 < 1.5) v -= 0.4;
    setPixel(img, x, y, ICE[Math.max(0, Math.min(5, Math.floor(v)))]!);
  }
  const gx = 2 + Math.floor(hash2(seed, 1, 5) * 7), gy = 9 + Math.floor(hash2(seed, 2, 5) * 4);
  if (kind === 'cracks') for (let k = 0; k < 5; k++) { setPixel(img, gx + k, gy - Math.floor(k / 2), ICE[5]!); setPixel(img, gx + k, gy - Math.floor(k / 2) + 1, ICE[1]!); }
  if (kind === 'frost') for (const [x, y] of [[4, 4], [10, 7], [6, 11]] as const) { setPixel(img, x, y, ICE[5]!); setPixel(img, x + 1, y, ICE[4]!); setPixel(img, x, y + 1, ICE[4]!); }
  return img;
}
function ice(): TextureDef {
  return tex('t_ice', iceTile(1, 'plain'), { variants: [iceTile(2, 'plain'), iceTile(3, 'cracks'), iceTile(4, 'frost')] });
}

function snowTile(seed: number, kind: 'plain' | 'tracks' | 'rocks'): Img {
  const img = ground({ r: SNOW, seed: 940, vseed: seed, mid: 3.2, amp: 0.4, cell: 8, oct: 2, relief: 0.12, vamp: 0.25, glint: 0.02, dither: 0 });
  if (kind === 'tracks') for (const [x, y] of [[4, 4], [5, 7], [4, 10]] as const) { stamp(img, ['dd', 'dl'], x, y, { d: SNOW[1]!, l: SNOW[5]! }); }
  if (kind === 'rocks') stamp(img, ['.la.', 'lamd', '.mdd'], 5, 6, { l: SNOW[5]!, a: ICE[3]!, m: ICE[1]!, d: ICE[0]! });
  return img;
}
function snow(): TextureDef {
  return tex('t_snow', snowTile(1, 'plain'), { variants: [snowTile(2, 'plain'), snowTile(3, 'tracks'), snowTile(4, 'rocks')] });
}

// ---------------------------------------------------------------- rubble (a pile of broken stone that blocks the way)

function rubbleTile(seed: number, kind: 'plain' | 'slab'): Img {
  const img = createImage(T, T);
  const pts: { x: number; y: number; t: number }[] = [];
  for (let gy = 0; gy < 3; gy++) for (let gx = 0; gx < 3; gx++) {
    pts.push({ x: gx * 5.33 + 1 + hash2(gx, gy, seed) * 3.2, y: gy * 5.33 + 1 + hash2(gx, gy, seed + 1) * 3.2, t: 1.7 + hash2(gx, gy, seed + 2) * 2.0 });
  }
  const wrapD = (a: number, b: number): number => { let d = a - b; if (d > 8) d -= 16; if (d < -8) d += 16; return d; };
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    let d1 = 1e9, d2 = 1e9, bi = 0;
    pts.forEach((p, i) => { const dx = wrapD(x, p.x), dy = wrapD(y, p.y); const d = Math.hypot(dx, dy * 1.1); if (d < d1) { d2 = d1; d1 = d; bi = i; } else if (d < d2) d2 = d; });
    const p = pts[bi]!;
    const dx = wrapD(x, p.x), dy = wrapD(y, p.y);
    let v = p.t + (-dx - dy) * 0.16;
    if (d2 - d1 < 1.1) v = 0.4; // crevice between chunks
    else if (d2 - d1 < 1.9 && dx + dy > 0) v -= 0.8; // chunk shaded rim lower-right
    if (hash2(x, y, seed + 9) < 0.05) v -= 0.6;
    setPixel(img, x, y, RK[Math.max(0, Math.min(5, Math.floor(v)))]!);
  }
  if (kind === 'slab') { /* a few pale dust specks on top */ for (const [x, y] of [[4, 5], [10, 9]] as const) setPixel(img, x, y, RK[5]!); }
  return img;
}
function rubble(): TextureDef {
  return tex('t_rubble', rubbleTile(1, 'plain'), { variants: [rubbleTile(2, 'plain'), rubbleTile(3, 'slab')] });
}

// ---------------------------------------------------------------- metal door (16x32)

function door(open: boolean): { img: Img; em: Img } {
  const img = createImage(T, 32);
  const em = createImage(T, 32);
  // frame
  rect(img, 0, 0, T, 32, ST[1]!);
  hline(img, 0, 15, 0, ST[4]!); hline(img, 0, 15, 1, ST[3]!);
  vline(img, 0, 0, 31, ST[3]!); vline(img, 15, 0, 31, ST[0]!);
  // door leaves 2..13
  for (let y = 3; y < 31; y++) for (let x = 2; x < 14; x++) setPixel(img, x, y, open ? PAL.ink[1]! : (x < 8 ? ST[2]! : ST[1]!));
  if (!open) {
    for (let y = 3; y < 31; y++) { setPixel(img, 2, y, ST[3]!); setPixel(img, 7, y, ST[0]!); setPixel(img, 8, y, ST[3]!); setPixel(img, 13, y, ST[0]!); }
    // hazard band
    for (let y = 8; y < 12; y++) for (let x = 3; x < 13; x++) { if (x === 7 || x === 8) continue; setPixel(img, x, y, (x + y) % 6 < 3 ? PAL.amber[2]! : PAL.ink[2]!); }
    hline(img, 3, 12, 7, ST[0]!); hline(img, 3, 12, 12, ST[4]!);
    // lock panel with a red lamp (emissive)
    rect(img, 9, 17, 4, 6, ST[0]!); hline(img, 9, 12, 17, ST[3]!);
    rect(img, 10, 18, 2, 2, PAL.red[3]!); rect(em, 10, 18, 2, 2, PAL.red[3]!);
    setPixel(img, 10, 21, ST[2]!); setPixel(img, 11, 21, ST[2]!);
    // rivets
    for (const [x, y] of [[3, 4], [12, 4], [3, 28], [12, 28]] as const) { setPixel(img, x, y, ST[4]!); }
  } else {
    // open: dark corridor beyond, door leaves retracted into the frame edges
    for (let y = 3; y < 31; y++) { setPixel(img, 2, y, ST[0]!); setPixel(img, 13, y, ST[0]!); for (let x = 3; x < 13; x++) setPixel(img, x, y, y > 25 ? PAL.ink[2]! : PAL.ink[1]!); }
    rect(img, 11, 18, 2, 2, PAL.green[3]!); rect(em, 11, 18, 2, 2, PAL.green[4]!);
    rect(img, 2, 3, 2, 28, ST[2]!); rect(img, 12, 3, 2, 28, ST[1]!);
  }
  // threshold
  hline(img, 0, 15, 31, ST[0]!);
  return { img, em };
}

// ---------------------------------------------------------------- relay base

function relayBase(lit: boolean): { img: Img; em: Img } {
  const img = ground({ r: CONC, seed: 950, vseed: 951, mid: 1.4, amp: 0.2, cell: 8, oct: 2, speck: 0.02 });
  hline(img, 0, 15, 0, CONC[3]!); vline(img, 0, 0, 15, CONC[3]!); hline(img, 0, 15, 15, CONC[0]!); vline(img, 15, 0, 15, CONC[0]!);
  const trace = lit ? PAL.cyan[3]! : PAL.cyan[0]!;
  const traceHi = lit ? PAL.cyan[4]! : '#16495e';
  const em = createImage(T, T);
  const put = (x: number, y: number, hi = false): void => { setPixel(img, x, y, hi ? traceHi : trace); if (lit) setPixel(em, x, y, hi ? PAL.cyan[4]! : PAL.cyan[3]!); };
  // ring r = 5.4 plus four spokes with end nodes
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const d = Math.hypot(x - 7.5, y - 7.5); if (d > 4.8 && d < 5.7) put(x, y, (x + y) % 6 === 0); }
  for (const k of [0, 1, 2]) { put(7, k, false); put(8, k, false); put(7, 15 - k, false); put(8, 15 - k, false); put(k, 7); put(k, 8); put(15 - k, 7); put(15 - k, 8); }
  rect(img, 6, 6, 4, 4, CONC[0]!); rect(img, 7, 7, 2, 2, lit ? PAL.cyan[4]! : CONC[3]!);
  if (lit) rect(em, 7, 7, 2, 2, PAL.cyan[4]!);
  void circle; void bayer; void wp;
  return { img, em };
}

export function installGeneric(define: (id: string, f: () => TextureDef) => void): void {
  define('t_chasm', chasm);
  define('t_chasm_edge', chasmEdge);
  define('t_lava', lava);
  define('t_acid', acid);
  define('t_ice', ice);
  define('t_snow', snow);
  define('t_rubble', rubble);
  define('t_metal_door', () => { const d = door(false); return tex('t_metal_door', d.img, { emissive: d.em }); });
  define('t_metal_door_open', () => { const d = door(true); return tex('t_metal_door_open', d.img, { emissive: d.em }); });
  define('t_relay_base', () => tex('t_relay_base', relayBase(false).img));
  define('t_relay_base_lit', () => { const r = relayBase(true); return tex('t_relay_base_lit', r.img, { emissive: r.em }); });
}
