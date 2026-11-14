// DESERT biome (set A): ochre sand and dunes, rust-banded mesa rock, bubbling quicksand, glowing radiation glass.
// Textures t_desert_* and props prop_desert_*; see CATALOG_biomes_A.md.

import type { SpriteSheet, TextureDef } from '../../../contracts/art';
import { setPixel, getPixel as getPx, hash2, hline, vline, line, stamp, shadeSphere, shadeCylinder, ellipse, rect, col, alpha, createImage } from '../../lib/index';
import {
  T, paint, wp, interior, maskOf, tex, mkr, rippleGround, nz, wrapN, sprite, glo, blob, jitterPts, nearest2, type Img,
} from './kit';

const SANDO = mkr(['#8a5a34', '#b0803f', '#d3a05a', '#e8bb76', '#f6d596', '#fdeab8'] as const);
const DUNE = mkr(['#7a4630', '#a8643a', '#cf8a4a', '#e8ad66', '#f8cf8e', '#feecc0'] as const);
const MESA = mkr(['#3a1814', '#62281c', '#8e4630', '#b8683f', '#d99062', '#f0bc90'] as const);
const CLAY = mkr(['#5e3e32', '#85604a', '#ab855e', '#cca67a', '#e6c898', '#f8e6c0'] as const);
const QS = mkr(['#43291c', '#693f26', '#8e5d33', '#b3803f', '#d3a45e', '#edc986'] as const);
const GLASS = mkr(['#0c3a2c', '#176a48', '#2aa066', '#58d688', '#9cf2b0', '#e2ffe0'] as const);
const BONE = mkr(['#5a4a3e', '#85705c', '#b09a7e', '#d4c4a2', '#ece0c2', '#fbf4e0'] as const);
const CACT = mkr(['#14402c', '#1f6240', '#2f8650', '#4fae62', '#82d27c', '#c0f0a4'] as const);
const WOODD = mkr(['#3a2418', '#5a3a24', '#7e5634', '#a07848', '#c19a64', '#dcbc88'] as const);

// ---------------------------------------------------------------- ground (sand with wind ripples)

const SAND_SEED = 1601;
function sandBase(vseed: number, mid: number): Img {
  return rippleGround({ r: SANDO, seed: SAND_SEED, vseed, mid, amp: 0.4, kx: 1, ky: 3, wave: 0.3, warp: 2.4, bump: 1.8, relief: 0.9, gain: 3.2, vamp: 0.25, speck: 0.02, glint: 0.02, dither: 0.3 });
}
function sandTile(v: number, kind: 'plain' | 'pebbles' | 'tracks' | 'tuft', mid = 2.7): Img {
  const img = sandBase(v, mid);
  if (kind === 'pebbles') {
    stamp(img, ['.ab.', 'abcd', '.dd.'], 5, 6, { a: MESA[5]!, b: MESA[4]!, c: MESA[3]!, d: MESA[1]! });
    stamp(img, ['ab', 'cc'], 11, 10, { a: MESA[4]!, b: MESA[3]!, c: MESA[1]! });
    setPixel(img, 4, 11, SANDO[1]!); setPixel(img, 9, 4, SANDO[1]!);
  } else if (kind === 'tracks') {
    // a lizard trail: tiny paired prints along a wobbling line, plus the tail drag
    for (let k = 0; k < 6; k++) { const x = 2 + k * 2, y = 8 + (k % 2 ? 1 : -1) + (k > 3 ? 1 : 0); setPixel(img, x, y, SANDO[1]!); setPixel(img, x + 1, y + 1, SANDO[4]!); }
    for (let x = 2; x < 13; x++) setPixel(img, x, 9 + (x % 4 < 2 ? 0 : 1) + (x > 8 ? 1 : 0), SANDO[2]!);
  } else if (kind === 'tuft') {
    stamp(img, ['a.b.a', '.aba.', '.abb.', '..c..'], 5, 5, { a: SANDO[5]!, b: SANDO[4]!, c: SANDO[1]! });
    setPixel(img, 7, 9, SANDO[1]!); setPixel(img, 8, 9, SANDO[1]!);
  }
  return img;
}
function desertGround(): TextureDef {
  return tex('t_desert_ground', sandTile(1, 'plain'), { variants: [sandTile(2, 'plain'), sandTile(3, 'pebbles'), sandTile(4, 'plain'), sandTile(5, 'tuft'), sandTile(6, 'tracks')] });
}
function desertGroundAlt(): TextureDef {
  // dune slopes: rust-tinted ramp with broad crest and shadowed lee side
  const mk = (v: number, k: 'plain' | 'rocks'): Img => {
    const img = rippleGround({ r: DUNE, seed: 1620, vseed: v, mid: 2.7, amp: 0.4, kx: 1, ky: 1, wave: 0.6, warp: 1.6, bump: 1.4, relief: 1, gain: 2.6, vamp: 0.25, speck: 0.015, glint: 0.02, dither: 0.35 });
    if (k === 'rocks') stamp(img, ['.ab.', 'abcd', '.dd.'], 6, 6, { a: MESA[5]!, b: MESA[4]!, c: MESA[3]!, d: MESA[1]! });
    return img;
  };
  return tex('t_desert_ground_alt', mk(1, 'plain'), { variants: [mk(2, 'plain'), mk(3, 'rocks'), mk(4, 'plain')] });
}

// ---------------------------------------------------------------- path (sun-baked flagstones)

const FL = jitterPts(2, 1630, 0.22);
function flagTile(v: number, kind: 'plain' | 'sandy' | 'crack'): Img {
  const img = createImage(T, T);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const n = nearest2(FL, x, y), edge = n.d2 - n.d1;
    let t = 3.0 + hash2(n.i, 2, 1631) * 0.8 + (nz(x, y, 1632, 8, 2) - 0.5) * 0.7 - (n.dx + n.dy) * 0.04;
    if (edge < 1.2) t = 1.0; // sand-filled joint, drawn as shadowed sand below
    else if (edge < 2.1) t += n.dx + n.dy > 0 ? -0.8 : 0.9;
    if (hash2(x, y, 1633 + v * 0) < 0.03) t -= 0.7;
    setPixel(img, x, y, CLAY[Math.max(0, Math.min(5, Math.floor(t)))]!);
    if (edge < 1.2) setPixel(img, x, y, (x + y) % 3 === 0 ? SANDO[2]! : SANDO[1]!);
  }
  if (kind === 'sandy') for (const [x, y] of [[4, 3], [5, 3], [5, 4], [10, 11], [11, 11], [11, 12], [12, 12]] as const) setPixel(img, x, y, SANDO[3]!);
  if (kind === 'crack') for (let k = 0; k < 6; k++) { setPixel(img, 3 + k, 5 + Math.floor(k * 0.5), CLAY[0]!); setPixel(img, 3 + k, 6 + Math.floor(k * 0.5), CLAY[4]!); }
  return img;
}
function desertPath(): TextureDef {
  return tex('t_desert_path', flagTile(1, 'plain'), { variants: [flagTile(2, 'plain'), flagTile(3, 'sandy'), flagTile(4, 'crack')] });
}

// ---------------------------------------------------------------- cliff (banded mesa, repeats vertically)

// band start rows and the ramp index of each band; the 16 row sequence repeats up any wall
const BANDS: [number, number][] = [[0, 3.2], [3, 4.4], [5, 2.5], [8, 3.5], [10, 2.0], [12, 4.0], [14, 2.8]];
function bandTone(y: number): number {
  let t = BANDS[0]![1];
  for (const [y0, tone] of BANDS) if (y >= y0) t = tone;
  return t;
}
function mesaCliff(v: number, kind: 'plain' | 'groove' | 'hollow' | 'boulder'): Img {
  const img = createImage(T, T);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    // band boundaries wobble with periodic noise (same in every variant); hue-shifted bands read as strata
    const yy = wrapN(y + Math.round((nz(x, y, 1640, 8, 2) - 0.5) * 5), T);
    let t = bandTone(yy) + (nz(x, y, 1641, 4, 2) - 0.5) * 0.5;
    if (BANDS.some(([y0]) => y0 === yy)) t -= 0.8; // dark line at the start of each band
    else if (BANDS.some(([y0]) => y0 + 1 === yy)) t += 0.4;
    if (hash2(x, y, 1642) < 0.02) t -= 0.7;
    setPixel(img, x, y, MESA[Math.max(0, Math.min(5, Math.floor(t)))]!);
  }
  // short erosion grooves at fixed spots: shadow line with a lit lip to its left
  for (const [x, y0, L] of [[4, 0, 4], [11, 7, 5]] as const) for (let y = y0; y < y0 + L; y++) { setPixel(img, x, y, MESA[1]!); setPixel(img, x - 1, y, MESA[4]!); }
  if (kind === 'groove') for (let y = 2; y < 14; y++) { setPixel(img, 7, y, MESA[0]!); setPixel(img, 8, y, MESA[4]!); }
  if (kind === 'hollow') { ellipse(img, 8, 8, 2.6, 2, MESA[0]!); ellipse(img, 8, 8, 1.6, 1.2, '#1f0c0a'); hline(img, 6, 10, 10, MESA[5]!); }
  if (kind === 'boulder') stamp(img, ['.ab.', 'abcd', 'bccd', '.dd.'], 6, 6, { a: SANDO[5]!, b: SANDO[4]!, c: SANDO[3]!, d: SANDO[1]! });
  return img;
}
function desertCliff(): TextureDef {
  return tex('t_desert_cliff', mesaCliff(1, 'plain'), { variants: [mesaCliff(2, 'plain'), mesaCliff(3, 'groove'), mesaCliff(4, 'hollow'), mesaCliff(5, 'boulder')] });
}
function desertCliffTop(): TextureDef {
  const mk = (v: number, k: 'plain' | 'sand' | 'crack'): Img => {
    const img = rippleGround({ r: MESA, seed: 1650, vseed: v, mid: 3.4, amp: 0.4, kx: 0, ky: 0, wave: 0, bump: 2.4, relief: 1, gain: 3, vamp: 0.3, speck: 0.015, glint: 0.02, dither: 0.3 });
    if (k === 'sand') for (let y = 3; y < 13; y++) for (let x = 3; x < 13; x++) if (Math.hypot(x - 8, y - 8) + (nz(x, y, 1651, 4, 2) - 0.5) * 3.4 < 3.4) setPixel(img, x, y, (x + y) % 5 === 0 ? SANDO[4]! : SANDO[3]!);
    if (k === 'crack') for (let i = 0; i < 8; i++) { setPixel(img, 4 + i, 6 + Math.floor(i * 0.5) + (i > 4 ? 1 : 0), MESA[0]!); setPixel(img, 4 + i, 7 + Math.floor(i * 0.5) + (i > 4 ? 1 : 0), MESA[5]!); }
    return img;
  };
  return tex('t_desert_cliff_top', mk(1, 'plain'), { variants: [mk(2, 'plain'), mk(3, 'sand'), mk(4, 'crack')] });
}

// ---------------------------------------------------------------- liquid (quicksand: slow ripples and popping bubbles)

function quicksandFrame(f: number): Img {
  const img = createImage(T, T);
  paint(img, QS, (x, y) => {
    const warp = nz(x, y, 1660, 8, 2) * 3;
    const w = Math.sin(((2 * y + x - f * 4) / 16) * Math.PI * 2 + warp);
    let v = 2.1 + (nz(x, y, 1661, 8, 2) - 0.5) * 0.7 + w * 0.42;
    if (w > 0.9) v += 0.9;
    return v;
  }, 0.12);
  // bubbles: a ring swells, then pops into a dark pit, at fixed spots (phase offset per bubble)
  const spots: [number, number][] = [[4, 4], [11, 7], [6, 12], [13, 13]];
  spots.forEach(([bx, by], k) => {
    const ph = (f + k) % 4;
    if (ph === 1) { setPixel(img, bx, by, QS[4]!); setPixel(img, bx + 1, by, QS[3]!); }
    else if (ph === 2) { for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]] as const) setPixel(img, bx + dx, by + dy, QS[5]!); setPixel(img, bx, by, QS[1]!); }
    else if (ph === 3) { setPixel(img, bx, by, QS[0]!); setPixel(img, bx + 1, by + 1, QS[1]!); setPixel(img, bx - 1, by, QS[4]!); }
  });
  return img;
}
function desertLiquid(): TextureDef {
  const frames = [0, 1, 2, 3].map(quicksandFrame);
  return tex('t_desert_liquid', frames[0]!, { frames, fps: 3 });
}

// ---------------------------------------------------------------- hazard (radiation glass)

function radGlass(): TextureDef {
  const img = sandBase(7, 2.1);
  const em = createImage(T, T);
  // scorched, glazed sand first
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) if (nz(x, y, 1670, 4, 2) > 0.6) setPixel(img, x, y, SANDO[0]!);
  // fused glass slabs: big periodic blobs, lit upper-left, faceted by a second field, bright cores
  const field = (x: number, y: number): number => nz(wrapN(x, T), wrapN(y, T), 1671, 8, 2);
  const glass = (x: number, y: number): boolean => field(x, y) > 0.4;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    if (!glass(x, y)) continue;
    const h = field(x, y);
    const lit = h - field(x + 1, y + 1);
    const facet = nz(x, y, 1672, 4, 2);
    let k = 2.2 + (h - 0.4) * 5 + (facet - 0.5) * 1.6;
    if (lit > 0.015) k += 1; else if (lit < -0.015) k -= 1;
    const c = GLASS[Math.max(1, Math.min(5, Math.floor(k)))]!;
    setPixel(img, x, y, c); setPixel(em, x, y, c);
  }
  // dark glazed rim on the sand side of every slab (not glowing), so slabs read as raised
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    if (glass(x, y)) continue;
    if (glass(x + 1, y) || glass(x, y + 1) || glass(x - 1, y) || glass(x, y - 1)) setPixel(img, x, y, (x + y) % 2 ? GLASS[0]! : SANDO[0]!);
  }
  for (const [x, y] of [[3, 3], [11, 5], [6, 11], [13, 12]] as const) if (glass(x, y)) { setPixel(img, x, y, GLASS[5]!); setPixel(em, x, y, GLASS[5]!); }
  const mask = maskOf(T, T, (x, y) => ((em.data[(y * T + x) * 4 + 3] ?? 0) > 0 ? '#6cf0a0' : 0));
  return tex('t_desert_hazard', img, { emissive: mask });
}

// ---------------------------------------------------------------- deco (cracked clay, pebbles, bones)

function desertDeco(v: number, kind: 'clay' | 'stones' | 'skull' | 'cactus'): Img {
  const img = sandBase(v + 30, 2.7);
  if (kind === 'clay') {
    const pts = jitterPts(2, 1680 + v, 0.2);
    for (let y = 3; y < 13; y++) for (let x = 3; x < 13; x++) {
      const n = nearest2(pts.map(([px, py]) => [px, py] as [number, number]), x, y);
      if (Math.hypot(x - 8, y - 8) + (nz(x, y, 1681, 4, 2) - 0.5) * 3 > 5.2) continue;
      const edge = n.d2 - n.d1;
      setPixel(img, x, y, edge < 0.9 ? CLAY[0]! : n.dx + n.dy < 0 ? CLAY[4]! : CLAY[3]!);
    }
  } else if (kind === 'stones') {
    for (const [x, y, k] of [[4, 5, 0], [9, 4, 1], [7, 9, 1], [11, 11, 0], [3, 11, 1]] as const) stamp(img, k ? ['ab', 'cc'] : ['.ab.', 'abcd', '.dd.'], x, y, { a: MESA[5]!, b: MESA[4]!, c: MESA[3]!, d: MESA[1]! });
  } else if (kind === 'skull') {
    stamp(img, ['.aaaa.', 'abbbba', 'abcbcb', 'abbbbb', '.bddb.', '..ee..'], 5, 4, { a: BONE[5]!, b: BONE[4]!, c: BONE[0]!, d: BONE[2]!, e: BONE[1]! });
    stamp(img, ['ab', 'cc'], 4, 12, { a: BONE[5]!, b: BONE[4]!, c: BONE[2]! });
  } else {
    // a tiny seedling cactus with a shadow
    stamp(img, ['.a.', 'aba', '.b.', '.b.', 'ccc'], 7, 5, { a: CACT[4]!, b: CACT[3]!, c: SANDO[1]! });
    setPixel(img, 8, 5, '#ff8fb8');
  }
  return img;
}
function desertDecoTex(): TextureDef {
  return tex('t_desert_deco', desertDeco(1, 'clay'), { variants: [desertDeco(2, 'stones'), desertDeco(3, 'skull'), desertDeco(4, 'cactus')] });
}

// ================================================================ PROPS

/** Shift each opaque pixel of ramp r by `delta(y)` steps (strata banding over a shaded form). */
function bandShift(img: Img, r: readonly string[], delta: (y: number) => number): void {
  const lut = new Map<number, number>();
  r.forEach((c, i) => lut.set(col(c), i));
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const p = getPx(img, x, y);
    if (alpha(p) === 0) continue;
    const i = lut.get(p);
    if (i === undefined) continue;
    setPixel(img, x, y, r[Math.max(1, Math.min(r.length - 1, i + delta(y)))]!);
  }
}

function hoodoo(): SpriteSheet {
  return sprite('prop_desert_big', 32, 45, ({ img }) => {
    // three eroded pillars of different height, each with a wider caprock; strata bands recolour them
    blob(img, [
      { cx: 16, cy: 28, rx: 6, ry: 17, rz: 6 },
      { cx: 16, cy: 9, rx: 10.5, ry: 5, rz: 6 },
      { cx: 16, cy: 40, rx: 12, ry: 4.5, rz: 4 },
      { cx: 5, cy: 35, rx: 4.5, ry: 8.5, rz: 5 },
      { cx: 5, cy: 26.5, rx: 6.5, ry: 3.5, rz: 4 },
      { cx: 26.5, cy: 33, rx: 4.5, ry: 10, rz: 5 },
      { cx: 26.5, cy: 21.5, rx: 6, ry: 3.2, rz: 4 },
    ], MESA, { seed: 41, noise: 0.12, clump: 4, minIndex: 1, maxIndex: 5, ambient: 0.16, gain: 0.85, dither: 0.2 });
    bandShift(img, MESA, (y) => (y % 9 < 2 ? -1 : y % 9 < 4 ? 1 : y % 13 === 0 ? -1 : 0));
    // caprock underside shadow, a sand skirt, wind-carved hollows
    hline(img, 6, 26, 14, MESA[1]!); hline(img, 1, 11, 30, MESA[1]!); hline(img, 21, 31, 27, MESA[1]!);
    for (const [x, y] of [[14, 20], [17, 25], [4, 38], [27, 32]] as const) { setPixel(img, x, y, MESA[0]!); setPixel(img, x + 1, y + 1, MESA[4]!); }
    hline(img, 2, 30, 41, SANDO[3]!); hline(img, 1, 31, 42, SANDO[2]!); hline(img, 1, 31, 43, SANDO[1]!);
    for (let x = 3; x < 30; x += 4) setPixel(img, x, 41, SANDO[5]!);
    for (const x of [6, 14, 22]) setPixel(img, x, 42, SANDO[4]!);
  }, { outline: 'full' });
}

function sandRock(): SpriteSheet {
  return sprite('prop_desert_small', 16, 12, ({ img }) => {
    blob(img, [{ cx: 7.5, cy: 7, rx: 6.5, ry: 4.4, rz: 5 }, { cx: 11.5, cy: 8.5, rx: 3.5, ry: 2.8, rz: 3 }], MESA, { seed: 12, noise: 0.14, minIndex: 1, maxIndex: 5, ambient: 0.18, gain: 0.85, dither: 0 });
    bandShift(img, MESA, (y) => (y % 5 === 2 ? 1 : y % 5 === 4 ? -1 : 0));
    hline(img, 3, 12, 11, SANDO[2]!); hline(img, 5, 10, 10, SANDO[4]!); setPixel(img, 3, 10, SANDO[3]!); setPixel(img, 13, 10, SANDO[2]!);
  }, { outline: 'full' });
}

function spineCactus(): SpriteSheet {
  return sprite('prop_desert_plant', 18, 28, ({ img }) => {
    // trunk with two arms, ribbed and shaded as cylinders
    shadeCylinder(img, 6, 6, 6, 21, CACT, { minIndex: 1, ambient: 0.28 });
    shadeCylinder(img, 1, 11, 4, 8, CACT, { minIndex: 1, ambient: 0.28 });
    stamp(img, ['aaaa', 'a...'], 1, 18, { a: CACT[2]! });
    shadeCylinder(img, 1, 17, 4, 3, CACT, { minIndex: 1, ambient: 0.28 });
    rect(img, 4, 17, 3, 3, CACT[2]!);
    shadeCylinder(img, 13, 8, 4, 7, CACT, { minIndex: 1, ambient: 0.28 });
    rect(img, 11, 14, 3, 3, CACT[2]!); rect(img, 13, 14, 4, 3, CACT[2]!);
    // rounded tops
    for (const [x, y, w] of [[6, 5, 6], [1, 10, 4], [13, 7, 4]] as const) { hline(img, x + 1, x + w - 2, y, CACT[4]!); }
    // ribs and spines
    for (const x of [8, 10]) vline(img, x, 8, 26, CACT[1]!);
    for (const [x, y] of [[7, 9], [11, 12], [7, 16], [11, 19], [8, 22], [2, 13], [15, 10], [10, 25]] as const) { setPixel(img, x, y, '#f4ecc8'); setPixel(img, x + 1, y - 1, '#f4ecc8'); }
    // flower and sand mound
    stamp(img, ['.a.', 'aba', '.a.'], 7, 3, { a: '#ff8fb8', b: '#ffe08a' });
    stamp(img, ['.aaaaaaa.', 'bbbbbbbbb'], 4, 26, { a: SANDO[4]!, b: SANDO[2]! });
  }, { outline: 'full' });
}

function agaveCluster(): SpriteSheet {
  return sprite('prop_desert_cluster', 24, 15, ({ img }) => {
    // two rosettes of fleshy leaves fanning out of a sand mound, one in bloom
    const rosette = (cx: number, base: number, n: number, len: number): void => {
      for (let k = 0; k < n; k++) {
        const a = -Math.PI * 0.95 + (k / (n - 1)) * Math.PI * 0.9;
        for (let s = 0; s <= len; s++) {
          const x = Math.round(cx + Math.cos(a) * s * 1.05), y = Math.round(base + Math.sin(a) * s * 0.95);
          const t = s / len;
          const lit = Math.cos(a) < -0.2;
          setPixel(img, x, y, t > 0.85 ? CACT[5]! : lit ? CACT[4]! : t < 0.3 ? CACT[2]! : CACT[3]!);
          setPixel(img, x + 1, y, lit ? CACT[3]! : CACT[1]!);
          if (s < len - 1) setPixel(img, x, y + 1, CACT[2]!);
        }
      }
    };
    rosette(7, 12, 7, 8); rosette(17, 12, 5, 6);
    // flower spike on the left rosette
    vline(img, 7, 1, 7, CACT[3]!); for (const y of [1, 2, 3]) { setPixel(img, 6, y, '#ffd45c'); setPixel(img, 8, y, '#ff9a5c'); }
    hline(img, 1, 22, 13, SANDO[3]!); hline(img, 3, 20, 14, SANDO[2]!); setPixel(img, 10, 13, SANDO[5]!); setPixel(img, 15, 13, SANDO[4]!);
  }, { outline: 'full' });
}

function wagonWheel(): SpriteSheet {
  return sprite('prop_desert_debris', 28, 17, ({ img }) => {
    // a bleached cart wheel leaning on a half-buried crate, with a skull in front
    // crate
    stamp(img, ['aaaaaaaaaa', 'abbbbbbbbc', 'abddbbddbc', 'abbbbbbbbc', 'abbbbbbbbc', 'cccccccccc'], 14, 7, { a: WOODD[4]!, b: WOODD[3]!, c: WOODD[1]!, d: WOODD[2]! });
    line(img, 15, 8, 22, 11, WOODD[1]!); line(img, 22, 8, 15, 11, WOODD[1]!);
    // wheel: rim ring plus spokes
    for (let a = 0; a < 40; a++) {
      const t = (a / 40) * Math.PI * 2;
      const x = Math.round(8 + Math.cos(t) * 6.2), y = Math.round(8 + Math.sin(t) * 6.2);
      setPixel(img, x, y, Math.cos(t) < 0 && Math.sin(t) < 0.3 ? WOODD[5]! : Math.cos(t) > 0.4 || Math.sin(t) > 0.5 ? WOODD[1]! : WOODD[3]!);
    }
    for (const [dx, dy] of [[5, 0], [-5, 0], [0, 5], [0, -5], [3, 3], [-3, -3], [3, -3], [-3, 3]] as const) line(img, 8, 8, 8 + dx, 8 + dy, WOODD[2]!);
    rect(img, 7, 7, 3, 3, WOODD[4]!); setPixel(img, 8, 8, WOODD[0]!);
    // sand drifted over the lower half, skull in front
    for (let x = 0; x < 28; x++) { const h = 2 + Math.round(Math.sin(x * 0.35) * 0.9); for (let j = 0; j < h; j++) setPixel(img, x, 16 - j, j === h - 1 ? SANDO[4]! : j === 0 ? SANDO[1]! : SANDO[3]!); }
    stamp(img, ['.aaa.', 'abbba', 'acbcb', '.bbb.', '.d.d.'], 22, 10, { a: BONE[5]!, b: BONE[4]!, c: BONE[0]!, d: BONE[2]! });
  }, { outline: 'full' });
}

function sunLantern(): SpriteSheet {
  return sprite('prop_desert_light', 14, 28, (c) => {
    const { img } = c;
    // squat adobe pillar with a flat cap, an amber niche and a hanging rag
    for (let y = 9; y < 27; y++) for (let x = 3; x < 11; x++) {
      const u = (x - 3) / 7;
      setPixel(img, x, y, CLAY[u < 0.15 ? 4 : u < 0.55 ? 3 : u < 0.85 ? 2 : 1]!);
    }
    for (let y = 9; y < 27; y += 5) hline(img, 3, 10, y, CLAY[1]!);
    stamp(img, ['aaaaaaaaaa', 'bbbbbbbbbb'], 2, 7, { a: CLAY[5]!, b: CLAY[2]! });
    stamp(img, ['aaaaaaaaaa', 'bbbbbbbbbb'], 2, 26, { a: SANDO[4]!, b: SANDO[2]! });
    // glowing niche with a sun mark
    rect(img, 5, 12, 4, 6, '#3a1c10');
    for (let y = 13; y < 17; y++) for (let x = 6; x < 8; x++) glo(c, x, y, y < 15 ? '#ffe4a0' : '#ffb85c', y < 15 ? '#ffe4a0' : '#ffa040');
    glo(c, 5, 15, '#ffb85c', '#ff9a30'); glo(c, 8, 15, '#ffb85c', '#ff9a30');
    // flame tip above the cap
    glo(c, 6, 5, '#ffb85c', '#ffa040'); glo(c, 7, 5, '#ffe4a0', '#ffe4a0'); glo(c, 6, 4, '#ffe4a0', '#ffe4a0'); glo(c, 7, 6, '#ff8a3d', '#ff8a3d'); glo(c, 6, 6, '#ff8a3d', '#ff8a3d');
    // rag tied at the cap corner
    for (let k = 0; k < 6; k++) { setPixel(img, 11, 9 + k, k % 2 ? '#c42a3c' : '#ff5a5f'); if (k > 2) setPixel(img, 12, 9 + k, '#6b1022'); }
  }, { outline: 'full' });
}

export function installDesert(defTex: (id: string, f: () => TextureDef) => void, defSpr: (id: string, f: () => SpriteSheet) => void): void {
  defTex('t_desert_ground', desertGround);
  defTex('t_desert_ground_alt', desertGroundAlt);
  defTex('t_desert_path', desertPath);
  defTex('t_desert_cliff', desertCliff);
  defTex('t_desert_cliff_top', desertCliffTop);
  defTex('t_desert_liquid', desertLiquid);
  defTex('t_desert_hazard', radGlass);
  defTex('t_desert_deco', desertDecoTex);
  defSpr('prop_desert_big', hoodoo);
  defSpr('prop_desert_small', sandRock);
  defSpr('prop_desert_plant', spineCactus);
  defSpr('prop_desert_cluster', agaveCluster);
  defSpr('prop_desert_debris', wagonWheel);
  defSpr('prop_desert_light', sunLantern);
}
void interior; void shadeSphere; void vline;
