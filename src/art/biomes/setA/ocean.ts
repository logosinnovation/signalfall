// OCEAN biome (set A): turquoise lagoon, wet sand, bleached driftwood and pink coral rock.
// Textures t_ocean_* and props prop_ocean_*; see CATALOG_biomes_A.md.

import type { SpriteSheet, TextureDef } from '../../../contracts/art';
import { setPixel, getPixel, hash2, hline, vline, line, stamp, shadeSphere, shadeCylinder, ellipse, rect, bayer, createImage, blit } from '../../lib/index';
import {
  T, paint, wp, interior, maskOf, tex, mkr, rippleGround, nz, wd, wrapN, sprite, glo, blob, type Img,
} from './kit';

const SANDW = mkr(['#554a52', '#7a6c68', '#a39682', '#c8b79a', '#e4d6b8', '#f7eed6'] as const);
const REEF = mkr(['#3a2c4a', '#664b66', '#996d7a', '#c48f8c', '#e6baa2', '#fae4cf'] as const);
const LAGOON = mkr(['#0a4264', '#0e6d8a', '#13a0a6', '#3dcbba', '#8be8cf', '#e2fcee'] as const);
const DRIFT = mkr(['#3a3534', '#5c554e', '#857a69', '#afa389', '#d3c8a8', '#eee5c8'] as const);
const KELP = mkr(['#0d3438', '#165a58', '#1f8268', '#3cae76', '#7ad48a', '#c0f0a8'] as const);
const FIRE = mkr(['#33102e', '#721650', '#c0286a', '#f4587a', '#ff9c8c', '#ffdccc'] as const);
const CORAL = mkr(['#6b1d2c', '#b6384a', '#e86a5e', '#ff9a78', '#ffc8a0', '#ffe8cc'] as const);
const TUBE = mkr(['#2d1d5c', '#4b3394', '#7154c8', '#9c7cf0', '#c4aaff', '#e8dcff'] as const);
const PINK = mkr(['#5c1d4c', '#9a2f78', '#d1509c', '#f27cb8', '#ffa8d0', '#ffd8ec'] as const);
const SHELL = mkr(['#6e5870', '#a48a94', '#d2bdb8', '#ecddd0', '#fbf1e4', '#ffffff'] as const);

// ---------------------------------------------------------------- ground (wet sand)

const SAND_SEED = 1101;
function sandBase(vseed: number, mid: number): Img {
  return rippleGround({ r: SANDW, seed: SAND_SEED, vseed, mid, amp: 0.4, kx: 1, ky: 2, wave: 0.32, warp: 2.6, bump: 1.4, relief: 0.8, gain: 3.2, vamp: 0.25, speck: 0.02, glint: 0.015, dither: 0.3 });
}
function sandTile(vseed: number, kind: 'plain' | 'shell' | 'bits' | 'wet', mid = 2.6): Img {
  const img = sandBase(vseed, mid);
  if (kind === 'shell') {
    stamp(img, ['.ab.', 'abcd', 'ccdd', '.dd.'], 5, 6, { a: SHELL[5]!, b: SHELL[4]!, c: SHELL[3]!, d: REEF[2]! });
    setPixel(img, 9, 10, SANDW[1]!); setPixel(img, 8, 10, SANDW[1]!);
    stamp(img, ['ab', 'cc'], 11, 4, { a: SHELL[4]!, b: SHELL[3]!, c: REEF[3]! });
  } else if (kind === 'bits') {
    for (const [x, y, k] of [[4, 5, 0], [10, 9, 1], [7, 12, 2], [12, 4, 0]] as const) {
      setPixel(img, x, y, [REEF[4]!, CORAL[3]!, SHELL[4]!][k]!); setPixel(img, x + 1, y + 1, SANDW[1]!);
    }
  } else if (kind === 'wet') {
    // crab burrows: dark holes with a lit lip and a little spill of sand
    for (const [x, y] of [[4, 5], [10, 8], [6, 11]] as const) {
      stamp(img, ['.aa.', 'abbc', '.cc.'], x, y, { a: SANDW[4]!, b: SANDW[0]!, c: SANDW[1]! });
    }
  }
  return img;
}
function oceanGround(): TextureDef {
  return tex('t_ocean_ground', sandTile(1, 'plain'), { variants: [sandTile(2, 'plain'), sandTile(3, 'shell'), sandTile(4, 'plain'), sandTile(5, 'bits'), sandTile(6, 'wet')] });
}
function oceanGroundAlt(): TextureDef {
  // pale dry sand with coral gravel: same ripple field, one step lighter, so it blends into the wet sand
  const mk = (v: number, gravel: boolean): Img => {
    const img = sandBase(v, 3.25);
    for (let k = 0; k < (gravel ? 9 : 4); k++) {
      const x = 2 + Math.floor(hash2(k, 1, v + 70) * 12), y = 2 + Math.floor(hash2(k, 2, v + 70) * 12);
      setPixel(img, x, y, hash2(k, 3, v) > 0.5 ? REEF[4]! : REEF[3]!);
      if (gravel) setPixel(img, x + 1, y + 1, SANDW[2]!);
    }
    return img;
  };
  return tex('t_ocean_ground_alt', mk(1, false), { variants: [mk(2, true), mk(3, false), mk(4, true)] });
}

// ---------------------------------------------------------------- path (driftwood boardwalk)

function plankTile(kind: 'plain' | 'knot' | 'sand'): Img {
  const img = createImage(T, T);
  const joints = [2, 9, 5, 13];
  for (let r = 0; r < 4; r++) {
    const y0 = r * 4, jx = joints[r]!;
    for (let x = 0; x < T; x++) {
      const seg = wd(x, jx) >= 0 ? 0 : 1; // plank after / before the joint
      const tone = 1.7 + hash2(r, seg, 1210) * 1.1;
      for (let j = 0; j < 4; j++) {
        let i: number;
        if (j === 3) i = 0; else if (j === 0) i = tone + 1; else i = tone - (j === 2 ? 0.6 : 0);
        const g = hash2(Math.floor((x + r * 5) / 4), r * 4 + j, 1211);
        if (j > 0 && j < 3 && g < 0.2) i -= 1;
        if (j > 0 && j < 3 && g > 0.9) i += 1;
        setPixel(img, x, y0 + j, DRIFT[Math.max(0, Math.min(5, Math.floor(i)))]!);
      }
    }
    for (let j = 0; j < 3; j++) setPixel(img, jx, y0 + j, DRIFT[0]!);
    setPixel(img, (jx + 2) % T, y0 + 1, DRIFT[5]!); setPixel(img, (jx + T - 2) % T, y0 + 1, DRIFT[1]!);
  }
  if (kind === 'knot') { ellipse(img, 8, 5, 1.6, 1.1, DRIFT[1]!); setPixel(img, 7, 5, DRIFT[3]!); setPixel(img, 8, 4, DRIFT[3]!); }
  if (kind === 'sand') for (const [x, y] of [[5, 1], [6, 1], [6, 2], [7, 2], [4, 6], [5, 6], [6, 6], [5, 7]] as const) setPixel(img, x, y, SANDW[x % 2 ? 4 : 3]!);
  return img;
}
function oceanPath(): TextureDef {
  return tex('t_ocean_path', plankTile('plain'), { variants: [plankTile('plain'), plankTile('knot'), plankTile('sand'), plankTile('plain')] });
}

// ---------------------------------------------------------------- cliff (coral rock, repeats vertically)

const CLIFF_SEED = 1130;
function reefCliff(v: number, kind: 'plain' | 'coral' | 'algae' | 'barnacle'): Img {
  const img = createImage(T, T);
  const hf = (x: number, y: number): number => {
    const xx = wrapN(x, T), yy = wrapN(y, T);
    return Math.sin(((yy * 2) / 16) * Math.PI * 2 + nz(xx, yy, CLIFF_SEED, 8, 2) * 3.2) * 0.6 + nz(xx, yy, CLIFF_SEED + 1, 4, 2) * 1.2;
  };
  const lit = (x: number, y: number): number => 0.5 - ((hf(x + 1, y) - hf(x - 1, y)) * 0.5 + (hf(x, y + 1) - hf(x, y - 1)) * 0.5) * 0.9;
  paint(img, REEF, (x, y) => 2.7 + (lit(x, y) - 0.5) * 3.4 + (nz(x, y, v + 40, 8, 2) - 0.5) * 0.5 * interior(x, y), 0.4);
  // porous pits shared by every variant (field based), each with a lit lower-right lip
  const pit = (x: number, y: number): boolean => nz(wrapN(x, T), wrapN(y, T), CLIFF_SEED + 9, 4, 2) < 0.2;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) if (pit(x, y)) { setPixel(img, x, y, REEF[0]!); if (!pit(x + 1, y + 1) && !pit(x + 1, y)) setPixel(img, wrapN(x + 1, T), wrapN(y + 1, T), REEF[4]!); }
  // strata lips: lit edge over a shadow line at fixed rows
  for (const y of [4, 11]) for (let x = 0; x < T; x++) if (hash2(x, y, 1135) > 0.32 && !pit(x, y)) { setPixel(img, x, y, REEF[4]!); setPixel(img, x, y + 1, REEF[1]!); }
  if (kind === 'coral') {
    for (const [x, y] of [[5, 8], [9, 7], [7, 6]] as const) { vline(img, x, y, y + 3, CORAL[2]!); setPixel(img, x, y - 1, CORAL[4]!); setPixel(img, x - 1, y, CORAL[3]!); setPixel(img, x + 1, y + 1, CORAL[1]!); }
  } else if (kind === 'algae') {
    for (const x of [4, 7, 11]) { const L = 3 + Math.floor(hash2(x, 1, 5) * 4); for (let j = 0; j < L; j++) setPixel(img, x, 6 + j, j === L - 1 ? KELP[4]! : KELP[j % 2 ? 2 : 3]!); }
  } else if (kind === 'barnacle') {
    for (const [x, y] of [[4, 7], [5, 8], [9, 6], [10, 9], [7, 9], [11, 7]] as const) { setPixel(img, x, y, SHELL[3]!); setPixel(img, x + 1, y + 1, REEF[1]!); }
  }
  return img;
}
function oceanCliff(): TextureDef {
  return tex('t_ocean_cliff', reefCliff(1, 'plain'), { variants: [reefCliff(2, 'plain'), reefCliff(3, 'coral'), reefCliff(4, 'algae'), reefCliff(5, 'barnacle')] });
}

function reefTop(v: number, kind: 'plain' | 'pool' | 'coral'): Img {
  const img = rippleGround({ r: REEF, seed: 1150, vseed: v, mid: 3.1, amp: 0.4, kx: 0, ky: 0, wave: 0, bump: 2.2, relief: 1.2, gain: 4, vamp: 0.3, speck: 0.03, glint: 0.025, dither: 0.3 });
  if (kind === 'pool') {
    // tide pool: irregular basin, shadowed upper-left wall, bright lower-right lip
    for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) {
      const d = Math.hypot((x - 8) / 1.3, y - 8) + (nz(x, y, 1160, 4, 2) - 0.5) * 3.2;
      if (d < 3.6) {
        const wall = d > 2.3 && (x < 8 || y < 8);
        setPixel(img, x, y, wall ? LAGOON[1]! : d < 1.7 ? LAGOON[3]! : LAGOON[2]!);
      } else if (d < 4.4) setPixel(img, x, y, x + y > 15 ? REEF[4]! : REEF[1]!);
    }
    setPixel(img, 9, 8, LAGOON[4]!);
  } else if (kind === 'coral') {
    for (const [x, y, c] of [[4, 5, 0], [10, 9, 1], [7, 11, 2]] as const) {
      const r = [CORAL, PINK, TUBE][c]!;
      stamp(img, ['.a.', 'aba', '.c.'], x - 1, y - 1, { a: r[3]!, b: r[4]!, c: r[1]! });
    }
  }
  return img;
}
function oceanCliffTop(): TextureDef {
  return tex('t_ocean_cliff_top', reefTop(1, 'plain'), { variants: [reefTop(2, 'plain'), reefTop(3, 'pool'), reefTop(4, 'coral')] });
}

// ---------------------------------------------------------------- liquid (lagoon, animated caustics)

function lagoonFrame(f: number): Img {
  const img = createImage(T, T);
  const ph = (f * Math.PI) / 2;
  paint(img, LAGOON, (x, y) => {
    const w1 = nz(x, y, 1170, 8, 2) * 2.4, w2 = nz(x, y, 1171, 8, 2) * 2.4;
    const a = Math.sin(((2 * x + y) / 16) * Math.PI * 2 + w1 + ph);
    const b = Math.sin(((x - 2 * y) / 16) * Math.PI * 2 + w2 - ph);
    const c = 1 - Math.abs(a + b) * 0.5;
    // soft swell tone plus thin bright caustic filaments (hard threshold, no dither: reads clean at 1x)
    return 2.35 + (a + b) * 0.16 + (nz(x, y, 1172, 8, 2) - 0.5) * 0.4 + (c > 0.95 ? 1.7 : c > 0.86 ? 0.8 : 0);
  }, 0);
  for (let k = 0; k < 4; k++) if ((k + f) % 4 === 0) setPixel(img, Math.floor(hash2(k, 1, 1173) * T), Math.floor(hash2(k, 2, 1173) * T), LAGOON[4]!);
  return img;
}
function oceanLiquid(): TextureDef {
  const frames = [0, 1, 2, 3].map(lagoonFrame);
  return tex('t_ocean_liquid', frames[0]!, { frames, fps: 3 });
}

// ---------------------------------------------------------------- hazard (fire coral thicket)

function fireCoral(): TextureDef {
  const img = createImage(T, T);
  paint(img, REEF, (x, y) => 0.75 + (nz(x, y, 1180, 8, 2) - 0.5) * 1.4, 0.3);
  const em = createImage(T, T);
  const GLOW = ['#ff4f88', '#ff7a90', '#ffb0a0'] as const;
  // branches: base x, base y, height, lean. Wrapped, so crowns cross tile edges cleanly.
  const stems: [number, number, number, number][] = [[3, 8, 6, 1], [9, 5, 5, -1], [13, 13, 6, -1], [6, 14, 5, 1], [11, 10, 4, 1], [1, 15, 5, -1]];
  stems.forEach(([bx, by, h, lean], k) => {
    for (let j = 0; j < h; j++) {
      const x = bx + Math.floor((j * lean) / 2), y = by - j;
      wp(img, x, y, FIRE[3]!); wp(img, x + 1, y, FIRE[1]!); wp(img, x - 1, y, FIRE[2]!);
      if (j === 0) { wp(img, x - 1, y + 1, FIRE[0]!); wp(img, x, y + 1, FIRE[0]!); wp(img, x + 1, y + 1, FIRE[0]!); }
    }
    const tx = bx + Math.floor(((h - 1) * lean) / 2), ty = by - h + 1;
    for (const [dx, dy] of [[-1, -1], [1, -1], [0, -2]] as const) {
      wp(img, tx + dx, ty + dy, FIRE[4]!); wp(em, tx + dx, ty + dy, GLOW[(k + dx + 3) % 3]!);
    }
    wp(img, tx, ty, FIRE[5]!); wp(em, tx, ty, GLOW[2]!);
    wp(img, bx + Math.floor((Math.floor(h / 2) * lean) / 2) + 2, by - Math.floor(h / 2), FIRE[3]!);
  });
  // dim glowing polyps scattered on the bare rock
  for (const [x, y] of [[1, 3], [14, 8], [5, 2], [8, 12], [15, 5]] as const) { setPixel(img, x, y, FIRE[3]!); setPixel(em, x, y, GLOW[0]!); }
  const mask = maskOf(T, T, (x, y) => (em.data[(y * T + x) * 4 + 3]! > 0 ? '#ff6a96' : 0));
  return tex('t_ocean_hazard', img, { emissive: mask });
}

// ---------------------------------------------------------------- deco (beach wrack, blends into the ground)

function wrack(v: number, kind: 'star' | 'kelp' | 'shells' | 'urchin'): Img {
  const img = sandBase(v + 20, 2.6);
  if (kind === 'star') {
    stamp(img, ['...a...', '..aba..', 'aabbbaa', '.abcba.', '..abba..', '.aa.aa.', '.a...a.'], 4, 4, { a: CORAL[2]!, b: CORAL[3]!, c: CORAL[5]! });
    stamp(img, ['.dd', 'dd.'], 11, 11, { d: SANDW[1]! });
    stamp(img, ['ab', 'cc'], 2, 11, { a: SHELL[4]!, b: SHELL[3]!, c: REEF[3]! });
  } else if (kind === 'kelp') {
    // a tangled mat of kelp ribbons with two air bladders
    const strands: [number, number, number][] = [[3, 9, 1], [6, 6, -1], [8, 10, 1], [4, 4, 1]];
    for (const [x0, y0, dir] of strands) for (let k = 0; k < 7; k++) {
      const x = x0 + k * (dir > 0 ? 1 : 0.6), y = y0 + Math.round(Math.sin(k * 0.8 + x0) * 1.3);
      setPixel(img, x, y, k < 4 ? KELP[3]! : KELP[2]!); setPixel(img, x, y + 1, KELP[1]!);
    }
    stamp(img, ['ab', 'cd'], 7, 8, { a: KELP[5]!, b: KELP[4]!, c: KELP[3]!, d: KELP[1]! });
    stamp(img, ['ab', 'cd'], 11, 6, { a: KELP[5]!, b: KELP[4]!, c: KELP[3]!, d: KELP[1]! });
    for (const [x, y] of [[5, 10], [6, 11], [10, 11]] as const) setPixel(img, x, y, KELP[0]!);
  } else if (kind === 'shells') {
    stamp(img, ['.ab.', 'abcd', 'ccdd'], 3, 4, { a: SHELL[5]!, b: SHELL[4]!, c: SHELL[3]!, d: REEF[2]! });
    stamp(img, ['ab', 'cc'], 10, 8, { a: SHELL[4]!, b: SHELL[3]!, c: REEF[3]! });
    stamp(img, ['.ab.', 'abcd'], 4, 11, { a: SHELL[5]!, b: SHELL[4]!, c: SHELL[3]!, d: REEF[2]! });
  } else {
    stamp(img, ['.d.d.', 'dabad', '.bbb.', 'dbbbd', '.d.d.'], 6, 5, { a: TUBE[4]!, b: TUBE[2]!, d: TUBE[0]! });
    setPixel(img, 7, 6, TUBE[5]!);
  }
  return img;
}
function oceanDeco(): TextureDef {
  return tex('t_ocean_deco', wrack(1, 'star'), { variants: [wrack(2, 'kelp'), wrack(3, 'shells'), wrack(4, 'urchin')] });
}

// ================================================================ PROPS

function reefRock(img: Img, spheres: Parameters<typeof blob>[1], seed: number): void {
  blob(img, spheres, REEF, { seed, noise: 0.16, clump: 4, minIndex: 1, maxIndex: 5, ambient: 0.16, gain: 0.8, dither: 0.3 });
}

function coralBranch(img: Img, x: number, y: number, h: number, lean: number, r: readonly string[]): void {
  for (let j = 0; j < h; j++) {
    const px = x + Math.round((j * lean) / 3), py = y - j;
    setPixel(img, px, py, r[3]!); setPixel(img, px + 1, py, r[1]!);
    if (j > 1 && j % 3 === 0) { setPixel(img, px - 1, py - 1, r[4]!); setPixel(img, px - 1, py, r[2]!); }
    if (j > 2 && j % 3 === 1) { setPixel(img, px + 2, py - 1, r[3]!); setPixel(img, px + 2, py, r[1]!); }
  }
  const tx = x + Math.round(((h - 1) * lean) / 3);
  setPixel(img, tx, y - h, r[5]!); setPixel(img, tx - 1, y - h + 1, r[4]!);
}

function bigArch(): SpriteSheet {
  return sprite('prop_ocean_big', 32, 44, ({ img }) => {
    reefRock(img, [
      { cx: 7.5, cy: 29, rx: 6.5, ry: 14.5, rz: 7 },
      { cx: 25.5, cy: 31, rx: 6.5, ry: 12.5, rz: 7 },
      { cx: 16.5, cy: 13.5, rx: 13.5, ry: 7.5, rz: 8 },
      { cx: 7.5, cy: 40, rx: 8, ry: 3.5, rz: 3 },
      { cx: 25.5, cy: 40.5, rx: 7, ry: 3, rz: 3 },
    ], 21);
    // sand drifted at the feet
    hline(img, 1, 14, 41, SANDW[3]!); hline(img, 19, 31, 41, SANDW[3]!);
    hline(img, 1, 31, 42, SANDW[2]!); hline(img, 1, 31, 43, SANDW[1]!);
    for (let x = 2; x < 31; x += 3) setPixel(img, x, 41, SANDW[4]!);
    for (const [x, y] of [[7, 22], [10, 30], [24, 26], [27, 35], [15, 8], [20, 12], [5, 35], [13, 12]] as const) { setPixel(img, x, y, REEF[0]!); setPixel(img, x + 1, y + 1, REEF[4]!); }
    coralBranch(img, 8, 10, 6, -1, CORAL);
    coralBranch(img, 12, 8, 7, 0, PINK);
    coralBranch(img, 17, 7, 8, 1, CORAL);
    coralBranch(img, 22, 9, 6, 1, TUBE);
    coralBranch(img, 26, 12, 4, 1, PINK);
    for (let j = 0; j < 5; j++) { setPixel(img, 28 + (j > 2 ? 1 : 0), 24 - j, PINK[3]!); setPixel(img, 27 - (j % 2), 24 - j, PINK[2]!); }
    for (const x of [4, 6]) for (let j = 0; j < 5; j++) setPixel(img, x, 24 + j, j === 4 ? KELP[4]! : KELP[j % 2 ? 2 : 3]!);
  }, { outline: 'full' });
}

function smallClam(): SpriteSheet {
  return sprite('prop_ocean_small', 16, 13, (c) => {
    const { img } = c;
    shadeSphere(img, 8, 9.5, 7, 3.2, SHELL, { minIndex: 1, ambient: 0.3 });
    ellipse(img, 8, 8, 5, 1.5, '#e08a9e');
    ellipse(img, 8, 8, 3.6, 0.8, '#ff9fb8');
    glo(c, 8, 8, '#ffffff', '#ffffff'); glo(c, 9, 8, '#e8f8ff', '#bfe9ff');
    // upper shell: shaded dome, only its upper half is kept
    const dome = createImage(16, 13);
    shadeSphere(dome, 8, 7, 7, 5.6, SHELL, { minIndex: 1, ambient: 0.22 });
    for (let y = 0; y < 7; y++) for (let x = 0; x < 16; x++) {
      const px = getPixel(dome, x, y);
      if ((px & 255) > 0) setPixel(img, x, y, px);
    }
    // ridges radiating from the hinge, then the shadowed lip
    for (const [x1, y1] of [[8, 1], [5, 2], [11, 2], [3, 4], [13, 4]] as const) line(img, x1, y1, 8 + Math.round((x1 - 8) * 0.55), 6, SHELL[1]!, 'clip');
    hline(img, 2, 13, 7, SHELL[0]!);
    hline(img, 3, 12, 11, SHELL[1]!);
  }, { outline: 'full' });
}

function kelpPlant(): SpriteSheet {
  return sprite('prop_ocean_plant', 16, 26, ({ img }) => {
    const fronds: [number, number, number, number, number][] = [[4, 24, 1.6, 0.0, 20], [8, 25, 2.1, 1.7, 24], [12, 24, 1.5, 3.1, 18]];
    for (const [bx, by, amp, ph, len] of fronds) {
      for (let t = 0; t <= len; t++) {
        const x = Math.round(bx + Math.sin(t * 0.33 + ph) * amp * Math.min(1, t / 6)), y = by - t;
        const g = t / len;
        setPixel(img, x, y, g > 0.85 ? KELP[4]! : g < 0.35 ? KELP[1]! : g < 0.7 ? KELP[2]! : KELP[3]!);
        setPixel(img, x + 1, y, g < 0.5 ? KELP[0]! : KELP[1]!);
        if (t > 4 && t % 5 === 0) { setPixel(img, x - 1, y, KELP[4]!); setPixel(img, x - 1, y - 1, KELP[3]!); setPixel(img, x - 2, y - 1, KELP[3]!); }
        if (t > 3 && t % 5 === 2) { setPixel(img, x + 2, y, KELP[2]!); setPixel(img, x + 3, y - 1, KELP[3]!); }
      }
    }
    for (const [x, y] of [[7, 10], [13, 12], [4, 8]] as const) stamp(img, ['ab', 'cd'], x, y, { a: KELP[5]!, b: KELP[4]!, c: KELP[3]!, d: KELP[1]! });
    stamp(img, ['.aaabbaaa.', 'aabbbbbbaa'], 3, 24, { a: SANDW[3]!, b: SANDW[2]! });
    setPixel(img, 4, 24, SHELL[4]!); setPixel(img, 10, 25, SANDW[1]!);
  }, { outline: 'full' });
}

function tubeCluster(): SpriteSheet {
  return sprite('prop_ocean_cluster', 24, 20, ({ img }) => {
    shadeSphere(img, 7, 14, 6.5, 5.5, CORAL, { minIndex: 1, ambient: 0.22 });
    for (const [x, y] of [[4, 11], [5, 12], [6, 12], [8, 11], [9, 12], [10, 13], [5, 15], [7, 15], [8, 16], [10, 16], [3, 14]] as const) setPixel(img, x, y, CORAL[1]!);
    for (const [x, y] of [[4, 10], [6, 11], [8, 10]] as const) setPixel(img, x, y, CORAL[5]!);
    const tubes: [number, number, number, readonly string[]][] = [[13, 4, 4, TUBE], [17, 8, 3, PINK], [20, 6, 3, TUBE], [14, 11, 3, PINK]];
    for (const [x, top, w, r] of tubes) {
      shadeCylinder(img, x, top, w, 19 - top, r, { minIndex: 1, ambient: 0.3 });
      hline(img, x, x + w - 1, top, r[5]!);
      setPixel(img, x + 1, top + 1, r[0]!); if (w > 3) setPixel(img, x + 2, top + 1, r[0]!);
    }
    hline(img, 0, 23, 19, SANDW[2]!); hline(img, 2, 21, 18, SANDW[3]!);
    setPixel(img, 3, 18, SHELL[4]!); setPixel(img, 18, 18, SHELL[3]!);
  }, { outline: 'full' });
}

function shipRibs(): SpriteSheet {
  return sprite('prop_ocean_debris', 28, 16, ({ img }) => {
    // wreck ribs rising from a sand drift: tall curved arcs, a keel plank and a spar
    for (let x = 0; x < 28; x++) { const h = Math.round(2.5 + Math.sin(x * 0.28) * 1.2); for (let j = 0; j < h; j++) setPixel(img, x, 15 - j, j === h - 1 ? SANDW[4]! : j === 0 ? SANDW[1]! : SANDW[3]!); }
    rect(img, 1, 12, 26, 2, DRIFT[2]!); hline(img, 1, 26, 12, DRIFT[4]!); hline(img, 1, 26, 14, DRIFT[1]!);
    for (const x of [6, 12, 18, 24]) setPixel(img, x, 12, DRIFT[0]!);
    const ribs: [number, number][] = [[3, 12], [9, 14], [15, 13], [21, 10]];
    for (const [x0, h] of ribs) {
      let px = x0;
      for (let t = 0; t <= h; t++) {
        const th = (t / h) * 1.35;
        const x = Math.round(x0 + 6 * (1 - Math.cos(th))), y = 12 - Math.round(Math.sin(th) * h * 0.98);
        setPixel(img, x, y, DRIFT[5]!); setPixel(img, x + 1, y, DRIFT[3]!); setPixel(img, x + 2, y, DRIFT[1]!);
        if (x !== px) { setPixel(img, x, y + 1, DRIFT[4]!); setPixel(img, x + 1, y + 1, DRIFT[2]!); }
        px = x;
      }
    }
    line(img, 22, 11, 27, 7, DRIFT[3]!); line(img, 22, 12, 27, 8, DRIFT[1]!);
    for (const [x, y] of [[2, 12], [3, 11], [25, 12]] as const) setPixel(img, x, y, KELP[3]!);
  }, { outline: 'full' });
}

function floatLantern(): SpriteSheet {
  const GLASS = ['#0a4a58', '#157a84', '#2fb7b0', '#7ae8d4', '#d8fff2'] as const;
  return sprite('prop_ocean_light', 14, 30, (c) => {
    const { img } = c;
    shadeCylinder(img, 3, 8, 3, 21, DRIFT, { minIndex: 1, ambient: 0.28 });
    stamp(img, ['aab', 'ccc'], 2, 28, { a: SANDW[4]!, b: SANDW[3]!, c: SANDW[2]! });
    for (let i = 0; i < 8; i++) { setPixel(img, 5 + i, 8 - Math.floor(i / 5), DRIFT[3]!); setPixel(img, 5 + i, 9 - Math.floor(i / 5), DRIFT[1]!); }
    setPixel(img, 4, 7, DRIFT[4]!);
    vline(img, 10, 10, 11, SANDW[3]!);
    shadeSphere(img, 10, 15, 3.6, 3.9, GLASS, { minIndex: 0, ambient: 0.4 });
    for (let y = 10; y < 21; y++) for (let x = 6; x < 16; x++) if ((img.data[(y * img.w + x) * 4 + 3] ?? 0) > 0 && y > 11) setPixel(c.em, x, y, getPixel(img, x, y));
    // net: sparse rope pixels over the glass (not glowing)
    for (const [x, y] of [[8, 13], [12, 13], [9, 16], [11, 16], [10, 18]] as const) { setPixel(img, x, y, '#4a7a70'); setPixel(c.em, x, y, 0); }
    setPixel(img, 9, 13, '#f0fff8'); setPixel(img, 8, 14, '#d8fff2');
  }, { outline: 'full' });
}

export function installOcean(defTex: (id: string, f: () => TextureDef) => void, defSpr: (id: string, f: () => SpriteSheet) => void): void {
  defTex('t_ocean_ground', oceanGround);
  defTex('t_ocean_ground_alt', oceanGroundAlt);
  defTex('t_ocean_path', oceanPath);
  defTex('t_ocean_cliff', oceanCliff);
  defTex('t_ocean_cliff_top', oceanCliffTop);
  defTex('t_ocean_liquid', oceanLiquid);
  defTex('t_ocean_hazard', fireCoral);
  defTex('t_ocean_deco', oceanDeco);
  defSpr('prop_ocean_big', bigArch);
  defSpr('prop_ocean_small', smallClam);
  defSpr('prop_ocean_plant', kelpPlant);
  defSpr('prop_ocean_cluster', tubeCluster);
  defSpr('prop_ocean_debris', shipRibs);
  defSpr('prop_ocean_light', floatLantern);
}
void blit;
