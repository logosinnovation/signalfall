// Barren: slate and rust. Dead rock, iron dust, salt-crusted brine pools, radiation scars and the husks of robot outposts.

import type { SpriteSheet, TextureDef } from '../../../contracts/art';
import { PAL } from '../../lib/index';
import {
  T, RS, mk, ground, paint, wp, nz, spots, ip, istamp, spr, glo, emp, blob, pole, liquidTex, maskOf, tex,
  createImage, setPixel, hash2, stamp, rect, hline, vline, line, type Img, type Color,
} from './kit';

const SLATE = mk(['#1a1c28', '#2b2e40', '#424657', '#5d6073', '#7c7d8d', '#9f9da9'] as const);
const DUST = mk(['#27151a', '#43231f', '#643329', '#874635', '#ab6143', '#cf8559'] as const);
const GRAVEL = mk(['#2d2a30', '#45414a', '#605b64', '#7f7980', '#a09a9a', '#c5bdb6'] as const);
const STRATA = mk(['#12141e', '#222638', '#373b54', '#50556f', '#6f748b', '#9899ab'] as const);
const BRINE = mk(['#0c222a', '#173843', '#25555f', '#397a7f', '#65a39d', '#b4dccd'] as const);
const RAD = mk(['#3a3408', '#685c0e', '#a68f14', '#e2c91f', '#fff04c', '#fffbb4'] as const);
const SCRAP = mk(['#2a2c36', '#454a58', '#666d7f', '#8a92a5', '#b4bccc', '#dce2ec'] as const);
const SALT = '#eef6ee';

const SEED = 2001;
const base = (vseed: number, extra: Record<string, number> = {}): Img =>
  ground({ r: SLATE, seed: SEED, vseed, mid: 2.3, amp: 0.4, cell: 8, oct: 2, relief: 0.12, vamp: 0.35, speck: 0.05, glint: 0.03, ...extra });

// ---------------------------------------------------------------- textures

function pebble(img: Img, x: number, y: number, r: readonly Color[], big = false): void {
  const rows = big ? ['.ab.', 'abbc', 'bccd', '.dd.'] : ['ab', 'bc'];
  istamp(img, rows, x, y, { a: r[4]!, b: r[3]!, c: r[2]!, d: r[1]! });
}

function barrenGround(): TextureDef {
  const plain = base(1);
  const pebbles = base(2);
  for (const [x, y] of spots(41, 4, 3, 4)) pebble(pebbles, x, y, SLATE, hash2(x, y, 5) > 0.55);
  const cracked = base(3);
  for (let k = 0; k < 9; k++) { const x = 4 + k, y = 5 + ((k * 7) % 4 < 2 ? 0 : 1) + (k > 5 ? 2 : 0); ip(cracked, x, y, SLATE[0]!); ip(cracked, x, y + 1, SLATE[4]!); }
  for (let k = 0; k < 4; k++) { ip(cracked, 8 + (k > 2 ? 1 : 0), 7 + k, SLATE[0]!); }
  const scree = base(4);
  for (const [x, y] of spots(43, 7, 2, 3)) { ip(scree, x, y, SLATE[4]!); ip(scree, x + 1, y, SLATE[3]!); ip(scree, x, y + 1, SLATE[1]!); }
  const rusty = base(5);
  for (const [x, y] of spots(45, 3, 3, 5)) istamp(rusty, ['.aa.', 'abbc', '.cc.'], x - 1, y - 1, { a: DUST[4]!, b: DUST[3]!, c: DUST[2]! });
  return tex('t_barren_ground', plain, { variants: [plain, scree, pebbles, cracked, rusty] });
}

function barrenGroundAlt(): TextureDef {
  const mk2 = (vseed: number, kind: 'plain' | 'rocks' | 'drift'): Img => {
    const img = ground({ r: DUST, seed: SEED, vseed, mid: 2.4, amp: 0.5, cell: 8, oct: 2, relief: 0.25, vamp: 0.35, speck: 0.05, glint: 0.03 });
    if (kind === 'rocks') for (const [x, y] of spots(vseed, 3, 3, 5)) pebble(img, x, y, SLATE, true);
    if (kind === 'drift') for (let k = 0; k < 10; k++) { ip(img, 3 + k, 8 - (k > 5 ? 1 : 0), DUST[5]!); ip(img, 3 + k, 9 - (k > 5 ? 1 : 0), DUST[1]!); }
    return img;
  };
  return tex('t_barren_ground_alt', mk2(1, 'plain'), { variants: [mk2(2, 'plain'), mk2(3, 'rocks'), mk2(4, 'drift')] });
}

function barrenPath(): TextureDef {
  const mk2 = (vseed: number, kind: 'plain' | 'flags' | 'plate' | 'scuff'): Img => {
    const img = ground({ r: GRAVEL, seed: 2010, vseed, mid: 2.45, amp: 0.4, cell: 8, oct: 2, relief: 0.2, vamp: 0.25, speck: 0.05, glint: 0.04 });
    if (kind === 'flags') {
      for (const [x, y, w, h] of [[3, 3, 5, 4], [9, 5, 4, 4], [4, 9, 4, 3], [10, 11, 3, 3]] as const) {
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) ip(img, x + i, y + j, j === 0 || i === 0 ? GRAVEL[4]! : j === h - 1 || i === w - 1 ? GRAVEL[1]! : GRAVEL[3]!);
      }
    } else if (kind === 'plate') {
      for (let j = 0; j < 10; j++) for (let i = 0; i < 10; i++) ip(img, 3 + i, 3 + j, j === 0 || i === 0 ? SCRAP[4]! : j === 9 || i === 9 ? SCRAP[1]! : SCRAP[2]!);
      for (const [x, y] of [[4, 4], [11, 4], [4, 11], [11, 11]] as const) { ip(img, x, y, SCRAP[5]!); ip(img, x + 1, y + 1, SCRAP[0]!); }
      hline(img, 5, 10, 8, SCRAP[1]!); hline(img, 5, 10, 7, SCRAP[3]!);
    } else if (kind === 'scuff') {
      for (let k = 0; k < 9; k++) { ip(img, 3 + k, 10 - (k >> 1), GRAVEL[1]!); ip(img, 3 + k, 9 - (k >> 1), GRAVEL[4]!); }
    }
    return img;
  };
  return tex('t_barren_path', mk2(1, 'plain'), { variants: [mk2(2, 'plain'), mk2(3, 'flags'), mk2(4, 'scuff'), mk2(5, 'plate')] });
}

function barrenCliffTile(vseed: number, kind: 'plain' | 'streak' | 'crack' | 'plate'): Img {
  const img = createImage(T, T);
  // stacked slate slabs: three bands (5/6/5 px) with offset vertical joints; rust runs down from the joints
  paint(img, STRATA, (x, y) => 2.3 + (nz(x, y, 2021, 8) - 0.5) * 1.4 + (nz(x, y, 2022, 3) - 0.5) * 0.5, 0.4);
  const bands: [number, number][] = [[0, 5], [5, 6], [11, 5]];
  bands.forEach(([y0, h], b) => {
    for (let x = 0; x < T; x++) { wp(img, x, y0, STRATA[4]!); wp(img, x, y0 + h - 1, STRATA[0]!); }
    const j = 2 + Math.floor(hash2(b, vseed, 2024) * 5) + b * 2;
    for (const jx of [j, (j + 7 + b) % 14 + 1]) for (let y = y0 + 1; y < y0 + h - 1; y++) { wp(img, jx, y, STRATA[1]!); wp(img, jx - 1, y, STRATA[4]!); }
  });
  // rust seeps: placed per variant, and not in every one
  const seeps: [number, number, number][][] = [[[3, 1, 4], [10, 6, 3]], [], [[7, 12, 3]], [[12, 0, 4]], [[5, 6, 5]]];
  for (const [x, y, n] of seeps[vseed % seeps.length]!) for (let k = 0; k < n; k++) { wp(img, x, y + k, k < 2 ? DUST[3]! : DUST[2]!); if (k === 0) wp(img, x + 1, y, DUST[4]!); }
  if (kind === 'streak') for (let k = 0; k < 8; k++) { wp(img, 13, 6 + k, k < 3 ? DUST[4]! : DUST[2]!); wp(img, 14, 6 + k, DUST[1]!); }
  if (kind === 'crack') for (let k = 0; k < 9; k++) { const x = 9 + (k % 4 === 3 ? 1 : 0); wp(img, x, 5 + k, STRATA[0]!); wp(img, x + 1, 5 + k, STRATA[3]!); }
  if (kind === 'plate') { rect(img, 5, 6, 6, 4, SCRAP[2]!); hline(img, 5, 10, 6, SCRAP[4]!); hline(img, 5, 10, 9, SCRAP[0]!); for (const [x, y] of [[6, 7], [9, 7]] as const) setPixel(img, x, y, SCRAP[5]!); }
  return img;
}
function barrenCliff(): TextureDef {
  const a = barrenCliffTile(1, 'plain');
  return tex('t_barren_cliff', a, { variants: [a, barrenCliffTile(2, 'plain'), barrenCliffTile(3, 'streak'), barrenCliffTile(4, 'crack'), barrenCliffTile(5, 'plate')] });
}

function barrenCliffTop(): TextureDef {
  const mk2 = (vseed: number, kind: 'plain' | 'slab' | 'rust' | 'chips'): Img => {
    const img = ground({ r: SLATE, seed: 2030, vseed, mid: 3.0, amp: 0.45, cell: 8, oct: 2, relief: 0.35, vamp: 0.3, speck: 0.05, glint: 0.04 });
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) if (nz(x, y, 2031, 5, 2) > 0.8) setPixel(img, x, y, DUST[nz(x, y, 2031, 5, 2) > 0.86 ? 3 : 2]!);
    if (kind === 'slab') { for (let i = 0; i < 8; i++) { ip(img, 4 + i, 6, SLATE[5]!); ip(img, 4 + i, 10, SLATE[1]!); } vline(img, 4, 7, 9, SLATE[4]!); vline(img, 11, 7, 9, SLATE[1]!); }
    if (kind === 'chips') for (const [x, y] of spots(vseed, 5, 2, 3)) { ip(img, x, y, SLATE[5]!); ip(img, x + 1, y + 1, SLATE[1]!); }
    if (kind === 'rust') istamp(img, ['.aaa.', 'abbbc', '.ccc.'], 5, 6, { a: DUST[4]!, b: DUST[3]!, c: DUST[1]! });
    return img;
  };
  return tex('t_barren_cliff_top', mk2(1, 'plain'), { variants: [mk2(2, 'plain'), mk2(3, 'slab'), mk2(4, 'chips'), mk2(5, 'rust')] });
}

function barrenLiquid(): TextureDef {
  return liquidTex('t_barren_liquid', {
    r: BRINE, seed: 2040, base: 1.9, amp: 0.4, kx: 2, ky: 1, step: 4, crest: 0.86, crestLift: 0.9, warp: 2.6,
    overlay: (img, f) => {
      // salt crust flecks on the surface, fixed; a drifting rust film
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        if (hash2(x, y, 2041) > 0.985) setPixel(img, x, y, SALT);
      }
      for (const [x, y] of [[4, 3], [12, 9]] as const) { wp(img, x, y, BRINE[5]!); if ((f + x) % 4 === 0) { wp(img, x + 1, y, SALT); wp(img, x, y - 1, BRINE[4]!); } }
    },
  });
}

function barrenHazard(): TextureDef {
  const img = createImage(T, T);
  paint(img, SLATE, (x, y) => 1.3 + (nz(x, y, 2050, 8) - 0.5) * 1.0, 0.3);
  const em = createImage(T, T);
  const glowPx = (x: number, y: number, c: Color, g: Color): void => { wp(img, x, y, c); setPixel(em, ((x % T) + T) % T, ((y % T) + T) % T, g); };
  // two short glowing fissures that run off the tile edge, well away from the stencil
  for (const seg of [[[0, 2], [2, 2], [3, 3], [4, 3]], [[11, 15], [12, 14], [13, 14], [15, 13]]] as [number, number][][]) {
    for (let i = 0; i + 1 < seg.length; i++) {
      const [x0, y0] = seg[i]!, [x1, y1] = seg[i + 1]!;
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let k = 0; k <= n; k++) {
        const x = Math.round(x0 + ((x1 - x0) * k) / n), y = Math.round(y0 + ((y1 - y0) * k) / n);
        wp(img, x, y + 1, SLATE[0]!); glowPx(x, y, RAD[2]!, RAD[1]!);
      }
    }
  }
  // trefoil warning stencil: three 60-degree blades around a hub, lit on the upper-left
  const cx = 7.5, cy = 8, ang0 = [-90, 30, 150];
  for (let y = 2; y < 15; y++) for (let x = 2; x < 14; x++) {
    const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy), ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    const inBlade = ang0.some((a) => { const d = Math.abs((((ang - a) % 360) + 540) % 360 - 180); return 180 - d < 28; });
    if (r < 1.7) glowPx(x, y, RAD[5]!, RAD[4]!);
    else if (inBlade && r > 2.6 && r < 5.7) glowPx(x, y, dx + dy < -0.5 ? RAD[4]! : dx + dy > 2.5 ? RAD[2]! : RAD[3]!, RAD[3]!);
  }
  // soot ring around the stencil, a few chipped pixels
  for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) { const r = Math.hypot(x - cx, y - cy); if (r > 5.9 && r < 6.8 && hash2(x, y, 2051) > 0.6) wp(img, x, y, SLATE[0]!); }
  return tex('t_barren_hazard', img, { emissive: em });
}

function barrenDeco(): TextureDef {
  const mk2 = (vseed: number, kind: 'hatch' | 'cable' | 'splash' | 'crater' | 'bones'): Img => {
    const img = base(vseed + 10);
    if (kind === 'hatch') {
      for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) ip(img, 4 + i, 4 + j, j === 0 || i === 0 ? SCRAP[4]! : j === 7 || i === 7 ? SCRAP[1]! : SCRAP[2]!);
      rect(img, 6, 6, 4, 4, SCRAP[1]!); hline(img, 6, 9, 6, SCRAP[0]!); setPixel(img, 7, 8, SCRAP[4]!); setPixel(img, 8, 8, SCRAP[3]!);
    } else if (kind === 'cable') {
      let y = 6;
      for (let x = 2; x < 14; x++) { if (x === 6 || x === 10) y += 1; ip(img, x, y, '#6a3f2a'); ip(img, x, y - 1, '#a0613c'); ip(img, x, y + 1, SLATE[0]!); }
      for (const x of [5, 11]) { ip(img, x, 8, SCRAP[4]!); ip(img, x + 1, 8, SCRAP[2]!); }
    } else if (kind === 'splash') {
      istamp(img, ['..aa...', '.abbba.', 'abbcbba', '.bbcbb.', '..acb..', '...a...'], 4, 4, { a: DUST[4]!, b: DUST[3]!, c: DUST[2]! });
    } else if (kind === 'crater') {
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        const d = Math.hypot(x - 7.5, y - 8);
        if (d < 4.5) ip(img, x, y, (x - 7.5) + (y - 8) < -1 ? SLATE[1]! : SLATE[3]!); // far wall dark, near rim lit
        if (d >= 4.5 && d < 5.4 && (x - 7.5) + (y - 8) < 0) ip(img, x, y, SLATE[5]!);
      }
      ip(img, 7, 8, SLATE[0]!); ip(img, 8, 8, SLATE[0]!); ip(img, 8, 9, SLATE[2]!);
    } else {
      // bleached robot bones: a strut and a gear
      line(img, 4, 10, 11, 6, SCRAP[3]!); line(img, 4, 11, 11, 7, SCRAP[1]!);
      ip(img, 4, 10, SCRAP[5]!); ip(img, 11, 6, SCRAP[5]!);
      istamp(img, ['.a.', 'aba', '.a.'], 9, 9, { a: SCRAP[3]!, b: SCRAP[1]! });
    }
    return img;
  };
  return tex('t_barren_deco', mk2(1, 'hatch'), { variants: [mk2(2, 'cable'), mk2(3, 'splash'), mk2(4, 'crater'), mk2(5, 'bones')] });
}

// ---------------------------------------------------------------- props

function stratify(img: Img, x0: number, y0: number, x1: number, y1: number, every: number, seed: number): void {
  // darken a thin band across the rock every few rows, offset per column group, for layered strata
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = img.data[(y * img.w + x) * 4 + 3]!;
    if (px === 0) continue;
    if ((y + ((x / 5) | 0) * 2 + seed) % every === 0) {
      const i = (y * img.w + x) * 4;
      const c = ((img.data[i]! << 24) | (img.data[i + 1]! << 16) | (img.data[i + 2]! << 8) | 255) >>> 0;
      const d = RS.step(c, -1);
      img.data[i] = (d >>> 24) & 255; img.data[i + 1] = (d >>> 16) & 255; img.data[i + 2] = (d >>> 8) & 255;
    }
  }
}

function bigSpire(): SpriteSheet {
  return spr('prop_barren_big', 30, 44, (c) => {
    const { img } = c;
    blob(img, [
      { cx: 14, cy: 36, rx: 12, ry: 7, rz: 9 }, { cx: 12, cy: 24, rx: 8, ry: 14, rz: 9 }, { cx: 19, cy: 26, rx: 6.5, ry: 11, rz: 7 },
      { cx: 11, cy: 11, rx: 5, ry: 9, rz: 6 },
    ], STRATA, { seed: 17, noise: 0.1, minIndex: 1, maxIndex: 5, ambient: 0.14, gain: 0.8, dither: 0 });
    stratify(img, 0, 0, 29, 43, 5, 1);
    // rust stain running down the lit face, a bright chipped edge, and a crack
    for (let k = 0; k < 9; k++) { setPixel(img, 9, 14 + k, k < 3 ? DUST[4]! : DUST[3]!); }
    for (let k = 0; k < 6; k++) { setPixel(img, 15, 24 + k, DUST[3]!); setPixel(img, 16, 24 + k, DUST[2]!); }
    line(img, 13, 3, 14, 9, STRATA[0]!); line(img, 14, 9, 12, 15, STRATA[0]!);
    for (const [x, y] of [[9, 4], [8, 8], [11, 2]] as const) setPixel(img, x, y, STRATA[5]!);
    // loose scree at the foot
    stamp(img, ['.ab.', 'abbc'], 2, 39, { a: SLATE[4]!, b: SLATE[3]!, c: SLATE[1]! });
    stamp(img, ['ab.', 'bbc'], 25, 40, { a: SLATE[4]!, b: SLATE[3]!, c: SLATE[1]! });
  });
}

function smallBoulder(): SpriteSheet {
  return spr('prop_barren_small', 14, 11, ({ img }) => {
    blob(img, [{ cx: 6.5, cy: 6.5, rx: 6, ry: 4.3, rz: 5 }, { cx: 10, cy: 7.5, rx: 3.5, ry: 3, rz: 3 }], SLATE, { seed: 9, noise: 0.12, minIndex: 1, maxIndex: 5, ambient: 0.16, gain: 0.8, dither: 0 });
    for (const [x, y] of [[3, 7], [4, 8], [8, 8], [9, 9]] as const) setPixel(img, x, y, DUST[3]!);
    setPixel(img, 3, 3, SLATE[5]!); setPixel(img, 4, 3, SLATE[4]!);
    line(img, 7, 3, 8, 6, SLATE[1]!);
  });
}

function plantScrub(): SpriteSheet {
  return spr('prop_barren_plant', 14, 14, ({ img }) => {
    // dead scrub: grey twigs fanning out of a root knot, with rust lichen
    const tw = ['#3a3846', '#5a5666', '#7c7888', '#a29fa8'];
    const branches: [number, number, number, number][] = [[7, 12, 2, 3], [7, 12, 5, 1], [7, 12, 8, 0], [7, 12, 11, 2], [7, 12, 12, 6], [7, 12, 1, 7], [5, 7, 2, 5], [9, 6, 11, 4]];
    for (const [x0, y0, x1, y1] of branches) line(img, x0, y0 + 0, x1, y1, tw[2]!);
    for (const [x0, y0, x1, y1] of branches) line(img, x0 + 1, y0 + 1, x1 + 1, y1 + 1, tw[0]!);
    for (const [x0, y0, x1, y1] of branches) line(img, x0, y0, x1, y1, tw[2]!);
    for (const [x, y] of [[2, 3], [5, 1], [8, 0], [11, 2]] as const) setPixel(img, x, y, tw[3]!);
    stamp(img, ['aab', 'abb'], 5, 11, { a: DUST[3]!, b: DUST[1]! });
    for (const [x, y] of [[3, 4], [10, 3], [6, 6], [11, 7]] as const) setPixel(img, x, y, DUST[5]!);
    hline(img, 4, 10, 13, SLATE[0]!);
  });
}

function clusterShards(): SpriteSheet {
  return spr('prop_barren_cluster', 20, 14, ({ img }) => {
    const shard = (x: number, y: number, w: number, h: number, lean: number): void => {
      for (let j = 0; j < h; j++) {
        const t = j / h;
        const x0 = x + Math.round(lean * (1 - t) * 2), ww = Math.max(2, Math.round(w * (0.45 + 0.55 * t)));
        for (let i = 0; i < ww; i++) {
          const u = i / Math.max(1, ww - 1);
          setPixel(img, x0 + i, y + j, u < 0.25 ? SLATE[5]! : u < 0.6 ? SLATE[4]! : u < 0.85 ? SLATE[3]! : SLATE[1]!);
        }
        if (j > 1) setPixel(img, x0 + ww - 1, y + j, STRATA[1]!);
      }
    };
    shard(10, 1, 5, 12, 0); shard(4, 4, 5, 9, -1); shard(15, 5, 4, 8, 1); shard(7, 9, 4, 4, 0);
    for (const [x, y] of [[11, 5], [11, 6], [5, 8]] as const) setPixel(img, x, y, DUST[3]!);
    stamp(img, ['ab', 'bc'], 1, 11, { a: SLATE[4]!, b: SLATE[3]!, c: SLATE[1]! });
    stamp(img, ['ab', 'bc'], 17, 11, { a: SLATE[4]!, b: SLATE[3]!, c: SLATE[1]! });
    hline(img, 2, 18, 13, STRATA[0]!);
  });
}

function debrisScrap(): SpriteSheet {
  return spr('prop_barren_debris', 24, 15, ({ img }) => {
    // an outpost robot's torn-off hull plate, a gear and a bent arm
    for (let j = 0; j < 7; j++) for (let i = 0; i < 12; i++) {
      const x = 2 + i + (j > 3 ? 1 : 0), y = 6 + j;
      setPixel(img, x, y, j === 0 ? SCRAP[4]! : i === 0 ? SCRAP[4]! : j === 6 ? SCRAP[0]! : i === 11 ? SCRAP[1]! : (i + j) % 7 === 0 ? SCRAP[3]! : SCRAP[2]!);
    }
    stamp(img, ['aab', 'abb', 'bbb'], 2, 6, { a: DUST[4]!, b: DUST[2]! });
    stamp(img, ['bb', 'bb'], 10, 11, { b: DUST[3]! });
    for (const [x, y] of [[5, 8], [10, 8]] as const) { setPixel(img, x, y, SCRAP[5]!); setPixel(img, x + 1, y + 1, SCRAP[0]!); }
    hline(img, 4, 11, 9, SCRAP[1]!);
    // gear
    stamp(img, ['.a.a.', 'abbba', '.bcb.', 'abbba', '.a.a.'], 15, 3, { a: SCRAP[4]!, b: SCRAP[3]!, c: SCRAP[0]! });
    setPixel(img, 17, 5, SCRAP[0]!);
    // bent arm with a claw
    line(img, 14, 12, 19, 9, SCRAP[3]!); line(img, 14, 13, 19, 10, SCRAP[1]!); line(img, 19, 9, 21, 12, SCRAP[3]!); line(img, 19, 10, 21, 13, SCRAP[1]!);
    setPixel(img, 21, 13, SCRAP[4]!); setPixel(img, 22, 12, SCRAP[2]!);
    // loose cable and scorch
    stamp(img, ['aab', '..b'], 1, 13, { a: '#a0613c', b: SCRAP[0]! });
    hline(img, 3, 22, 14, SCRAP[0]!);
  });
}

function lightMast(): SpriteSheet {
  // outpost floodlight: slate mast with an amber lamp head
  return spr('prop_barren_light', 14, 34, ({ img, em }, f) => {
    pole(img, 6, 8, 32, 3, SCRAP, 1);
    stamp(img, ['aaaaaaa', 'abbbbbc'], 3, 31, { a: SCRAP[4]!, b: SCRAP[2]!, c: SCRAP[0]! });
    line(img, 3, 30, 6, 22, SCRAP[2]!); line(img, 10, 30, 8, 22, SCRAP[1]!);
    // lamp head
    rect(img, 2, 3, 10, 6, SCRAP[2]!);
    hline(img, 2, 11, 3, SCRAP[4]!); vline(img, 2, 3, 8, SCRAP[4]!); hline(img, 2, 11, 8, SCRAP[0]!); vline(img, 11, 3, 8, SCRAP[1]!);
    for (let x = 3; x <= 10; x++) glo({ img, em }, x, 5 + 0, x < 5 ? '#ffe2a8' : '#ffb85c', f ? '#ffb85c' : '#ffcf80');
    for (let x = 3; x <= 10; x++) glo({ img, em }, x, 6, '#ffb85c', '#d9822b');
    hline(img, 3, 10, 4, SCRAP[1]!);
    rect(img, 4, 1, 6, 2, SCRAP[3]!); hline(img, 4, 9, 1, SCRAP[5]!);
    // rust at the foot
    for (const [x, y] of [[6, 27], [6, 28], [7, 29]] as const) setPixel(img, x, y, DUST[3]!);
    emp({ img, em }, 1, 7, '#ffb85c'); setPixel(img, 1, 7, '#ffb85c'); emp({ img, em }, 12, 7, '#ffb85c'); setPixel(img, 12, 7, '#d9822b');
  }, { frames: 2, fps: 1 });
}

export function installBarren(defT: (id: string, f: () => TextureDef) => void, defS: (id: string, f: () => SpriteSheet) => void): void {
  defT('t_barren_ground', barrenGround);
  defT('t_barren_ground_alt', barrenGroundAlt);
  defT('t_barren_path', barrenPath);
  defT('t_barren_cliff', barrenCliff);
  defT('t_barren_cliff_top', barrenCliffTop);
  defT('t_barren_liquid', barrenLiquid);
  defT('t_barren_hazard', barrenHazard);
  defT('t_barren_deco', barrenDeco);
  defS('prop_barren_big', bigSpire);
  defS('prop_barren_small', smallBoulder);
  defS('prop_barren_plant', plantScrub);
  defS('prop_barren_cluster', clusterShards);
  defS('prop_barren_debris', debrisScrap);
  defS('prop_barren_light', lightMast);
}

void PAL; void maskOf; void vline;
