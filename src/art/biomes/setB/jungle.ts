// Jungle: deep green canopy world, plum mud, murky swamp water, thorn thickets and magenta flowers.

import type { SpriteSheet, TextureDef } from '../../../contracts/art';
import { PAL } from '../../lib/index';
import {
  T, mk, ground, paint, wp, interior, maskOf, tex, nz, at, spots, ip, istamp, spr, glo, emp, blob, pole, liquidTex,
  createImage, setPixel, hash2, fbm, stamp, rect, hline, vline, line, type Img, type Color,
} from './kit';

const MOSS = mk(['#0d2723', '#14392f', '#1d5236', '#2b6f3c', '#418d45', '#7cbc5a'] as const);
const LOAM = mk(['#1a1220', '#2a1d2e', '#3f2c3a', '#573d45', '#725550', '#92705e'] as const);
const TRAIL = mk(['#241c16', '#3a2d20', '#54402b', '#715a38', '#917647', '#b9a064'] as const);
const JROCK = mk(['#0e1b22', '#182e36', '#254751', '#36626b', '#50827f', '#7eaa9a'] as const);
const JWATER = mk(['#061e22', '#0b3235', '#124a45', '#1c6551', '#30855c', '#74bd84'] as const);
const THORN = mk(['#170d16', '#2a1726', '#44243b', '#65354f', '#8a4a66', '#c07f93'] as const);
const BLOOM = mk(['#4a0b44', '#8a1070', '#c2187f', '#ff4fd8', '#ff9bea', '#ffe0f6'] as const);
const BARK = mk(['#1d130f', '#33211a', '#4d332a', '#6a4a3a', '#8a6650', '#ad8a6c'] as const);
const LEAF = mk(['#0c2a24', '#12402f', '#1a5b37', '#2b7d3e', '#4a9f48', '#86cc62'] as const);

const SEED = 1001;
const base = (vseed: number, extra: Record<string, number> = {}): Img =>
  ground({ r: MOSS, seed: SEED, vseed, mid: 2.4, amp: 0.5, cell: 8, oct: 2, relief: 0.22, vamp: 0.4, speck: 0.045, glint: 0.02, ...extra });

// ---------------------------------------------------------------- textures

function leaf(img: Img, x: number, y: number, flip: boolean, c0: Color, c1: Color): void {
  const rows = flip ? ['.bb', 'baa', 'aa.'] : ['bb.', 'aab', '.aa'];
  istamp(img, rows, x, y, { a: c0, b: c1 });
}

function fernBit(img: Img, x: number, y: number, dir: number): void {
  // a small fern frond: rib and paired leaflets, lit on the upper side
  for (let s = 0; s < 6; s++) {
    ip(img, x + dir * s, y - (s >> 1), MOSS[3]!);
    const L = s < 2 || s > 4 ? 1 : 2;
    for (let k = 1; k <= L; k++) { ip(img, x + dir * s, y - (s >> 1) + k, s % 2 ? MOSS[2]! : MOSS[4]!); }
    if (s % 2 === 0) ip(img, x + dir * s, y - (s >> 1) - 1, MOSS[5]!);
  }
}

function jungleGround(): TextureDef {
  const plain = base(1);
  const litter = base(2);
  for (const [x, y] of spots(21, 4, 3, 4)) leaf(litter, x, y, hash2(x, y, 3) > 0.5, LOAM[4]!, LOAM[5]!);
  const ferns = base(3);
  fernBit(ferns, 4, 6, 1); fernBit(ferns, 11, 11, -1);
  const flowers = base(4);
  for (const [x, y] of [[5, 5], [11, 10]] as const) {
    istamp(flowers, ['.m.', 'mhm', '.m.'], x - 1, y - 1, { m: BLOOM[3]!, h: BLOOM[5]! });
    ip(flowers, x - 1, y, BLOOM[2]!); ip(flowers, x, y + 1, BLOOM[2]!);
    ip(flowers, x, y + 2, MOSS[1]!);
  }
  const moss2 = base(5);
  for (const [x, y] of spots(33, 3, 3, 5)) istamp(moss2, ['.aa.', 'abbc', '.cc.'], x - 1, y - 1, { a: MOSS[4]!, b: MOSS[3]!, c: MOSS[1]! });
  return tex('t_jungle_ground', plain, { variants: [moss2, litter, ferns, flowers, plain] });
}

function jungleGroundAlt(): TextureDef {
  const mk2 = (vseed: number, kind: 'plain' | 'puddle' | 'roots' | 'leaves'): Img => {
    const img = ground({ r: LOAM, seed: SEED, vseed, mid: 2.6, amp: 0.5, cell: 8, oct: 2, relief: 0.2, vamp: 0.3, speck: 0.04, glint: 0.025 });
    if (kind === 'puddle') {
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        const d = Math.hypot(x - 7.5, y - 8.5) + (nz(x, y, vseed + 4, 4) - 0.5) * 4;
        if (d < 3.2) ip(img, x, y, d < 2 ? LOAM[1]! : LOAM[2]!);
      }
      ip(img, 6, 7, JWATER[3]!); ip(img, 7, 7, JWATER[2]!);
    } else if (kind === 'roots') {
      let y = 4;
      for (let x = 2; x < 14; x++) { if (x % 3 === 0) y += hash2(x, 1, vseed) > 0.5 ? 1 : -1; ip(img, x, y, BARK[3]!); ip(img, x, y + 1, BARK[1]!); ip(img, x, y - 1, BARK[4]!); }
    } else if (kind === 'leaves') {
      for (const [x, y] of spots(vseed, 3, 3, 4)) leaf(img, x, y, hash2(x, y, 9) > 0.5, MOSS[3]!, MOSS[4]!);
    }
    return img;
  };
  return tex('t_jungle_ground_alt', mk2(1, 'plain'), { variants: [mk2(2, 'plain'), mk2(3, 'puddle'), mk2(4, 'roots'), mk2(5, 'leaves')] });
}

function junglePath(): TextureDef {
  const mk2 = (vseed: number, kind: 'plain' | 'stones' | 'roots' | 'leaf'): Img => {
    const img = ground({ r: TRAIL, seed: 1010, vseed, mid: 2.5, amp: 0.45, cell: 8, oct: 2, relief: 0.35, vamp: 0.3, speck: 0.05, glint: 0.03 });
    if (kind === 'stones') {
      for (const [x, y, w] of [[3, 4, 4], [9, 9, 4], [4, 11, 3]] as const) {
        stamp(img, [' ab'.slice(1).padEnd(w, 'b'), 'a'.padEnd(w, 'b')], x, y, { a: TRAIL[5]!, b: TRAIL[3]! });
        hline(img, x, x + w - 1, y + 2, TRAIL[1]!);
      }
    } else if (kind === 'roots') {
      for (let k = 0; k < 10; k++) { const x = 3 + k, y = 7 + (k > 4 ? 1 : 0); ip(img, x, y, BARK[2]!); ip(img, x, y + 1, BARK[0]!); ip(img, x, y - 1, BARK[4]!); }
    } else if (kind === 'leaf') {
      leaf(img, 4, 5, false, LOAM[4]!, LOAM[5]!); leaf(img, 10, 10, true, MOSS[3]!, MOSS[4]!);
    }
    return img;
  };
  return tex('t_jungle_path', mk2(1, 'plain'), { variants: [mk2(2, 'plain'), mk2(3, 'stones'), mk2(4, 'roots'), mk2(5, 'leaf')] });
}

function jungleCliffTile(vseed: number, kind: 'plain' | 'vines' | 'bloom' | 'crack'): Img {
  const img = createImage(T, T);
  // vertical basalt-like columns with horizontal ledges; every field has period 16 so it stacks for any height
  paint(img, JROCK, (x, y) => {
    const col = Math.sin((x / 16) * Math.PI * 2 * 3 + nz(x, y, 1021, 8) * 2.2);
    const v = 2.2 + col * 0.75 + (nz(x, y, 1022, 4) - 0.5) * 0.9;
    return v + (hash2(x, y, vseed) < 0.04 ? -1 : 0);
  }, 0.4);
  // broken ledges: runs of 3-5 px that step up or down between segments (same in every variant)
  for (const [y0, xs] of [[5, [0, 4, 9, 13]], [12, [2, 6, 11, 14]]] as const) {
    xs.forEach((x0, k) => {
      const run = 3 + ((x0 + y0) % 3), y = y0 + (hash2(x0, y0, 1023) > 0.5 ? 1 : 0);
      for (let i = 0; i < run; i++) { wp(img, x0 + i, y, JROCK[4]!); wp(img, x0 + i, y + 1, JROCK[1]!); if (i === 0) wp(img, x0, y, JROCK[5]!); }
      if (k % 2 === 0) { wp(img, x0 + 1, y, MOSS[3]!); wp(img, x0 + 2, y, MOSS[4]!); wp(img, x0 + 1, y + 1, MOSS[2]!); }
    });
  }
  if (kind === 'vines' || kind === 'bloom') {
    // a hanging vine: wavering strand with leaves on both sides
    const x0 = kind === 'vines' ? 5 : 10;
    for (let y = 0; y < T; y++) {
      const x = x0 + (y % 8 < 3 ? 0 : y % 8 < 6 ? 1 : 0);
      wp(img, x, y, MOSS[2]!);
      if (y % 4 === 1) { wp(img, x - 1, y, MOSS[4]!); wp(img, x - 2, y + 1, MOSS[3]!); }
      if (y % 4 === 3) { wp(img, x + 1, y, MOSS[3]!); wp(img, x + 2, y + 1, MOSS[4]!); }
    }
    if (kind === 'bloom') for (const [x, y] of [[x0 - 1, 4], [x0 + 2, 11]] as const) { wp(img, x, y, BLOOM[3]!); wp(img, x + 1, y, BLOOM[2]!); wp(img, x, y + 1, BLOOM[2]!); wp(img, x, y, BLOOM[4]!); }
  }
  if (kind === 'crack') for (let k = 0; k < 10; k++) { const x = 8 + (k % 4 === 3 ? 1 : 0); setPixel(img, x, 2 + k, JROCK[0]!); setPixel(img, x + 1, 2 + k, JROCK[4]!); }
  return img;
}
function jungleCliff(): TextureDef {
  const a = jungleCliffTile(1, 'plain');
  return tex('t_jungle_cliff', a, { variants: [a, jungleCliffTile(2, 'plain'), jungleCliffTile(3, 'vines'), jungleCliffTile(4, 'bloom'), jungleCliffTile(5, 'crack')] });
}

function jungleCliffTop(): TextureDef {
  const mk2 = (vseed: number, kind: 'plain' | 'stone' | 'roots' | 'bloom'): Img => {
    const img = ground({ r: MOSS, seed: 1030, vseed, mid: 3.0, amp: 0.45, cell: 8, oct: 2, relief: 0.15, vamp: 0.3, speck: 0.05, glint: 0.04 });
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const n = nz(x, y, 1031, 5, 2);
      if (n > 0.9) setPixel(img, x, y, JROCK[3]!); // rock showing through the moss (shared field)
    }
    if (kind === 'roots') for (let k = 0; k < 9; k++) { ip(img, 3 + k, 8 + (k > 4 ? 1 : 0), BARK[3]!); ip(img, 3 + k, 9 + (k > 4 ? 1 : 0), BARK[1]!); }
    if (kind === 'bloom') for (const [x, y] of [[5, 5], [10, 10]] as const) istamp(img, ['.m.', 'mhm', '.m.'], x - 1, y - 1, { m: BLOOM[3]!, h: BLOOM[5]! });
    if (kind === 'stone') { istamp(img, ['.aaa.', 'abbbc', '.ccc.'], 5, 6, { a: JROCK[5]!, b: JROCK[4]!, c: JROCK[2]! }); istamp(img, ['ab', 'bc'], 11, 11, { a: JROCK[4]!, b: JROCK[3]!, c: JROCK[1]! }); }
    return img;
  };
  return tex('t_jungle_cliff_top', mk2(1, 'plain'), { variants: [mk2(2, 'plain'), mk2(3, 'stone'), mk2(4, 'roots'), mk2(5, 'bloom')] });
}

function jungleLiquid(): TextureDef {
  const pads: [number, number, boolean][] = [[4, 5, false], [11, 11, false]];
  return liquidTex('t_jungle_liquid', {
    r: JWATER, seed: 1040, base: 1.7, amp: 0.55, kx: 1, ky: 2, step: 4, crest: 0.84, crestLift: 0.9, warp: 3.2,
    overlay: (img, f) => {
      // duckweed flecks fixed in place; lily pads bob one pixel
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) if (hash2(x, y, 1041) > 0.972) setPixel(img, x, y, JWATER[4]!);
      pads.forEach(([x, y, flower], k) => {
        const by = y + ((f + k * 2) % 4 === 1 ? 0 : 0);
        stamp(img, ['.aab.', 'acccb', '.ccb.'], x - 2, by - 1, { a: MOSS[5]!, b: MOSS[2]!, c: MOSS[4]! });
        setPixel(img, x, by, JWATER[2]!);
        if (flower) { setPixel(img, x + 1, by - 1, BLOOM[4]!); setPixel(img, x + 2, by - 1, BLOOM[3]!); setPixel(img, x + 1, by - 2, BLOOM[3]!); }
      });
      // a ring ripple expanding from a fixed spot
      const rr = [0, 1, 2, 2][f]!;
      if (rr > 0) for (const [dx, dy] of [[rr, 0], [-rr, 0], [0, rr - 1], [0, -(rr - 1)]] as const) wp(img, 7 + dx, 4 + dy, JWATER[4]!);
    },
  });
}

/** Wrapped Bresenham line. */
function wline(img: Img, x0: number, y0: number, x1: number, y1: number, c: Color): void {
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy, x = x0, y = y0;
  for (;;) {
    wp(img, x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
}

function jungleHazard(): TextureDef {
  const img = createImage(T, T);
  paint(img, THORN, (x, y) => 0.7 + (nz(x, y, 1050, 8) - 0.5) * 1.1, 0.25);
  // four fat vines wrapping the tile: shadow below, body, lit edge on top
  const strokes: [number, number, number, number][] = [[-2, 4, 5, 7], [5, 7, 11, 3], [11, 3, 18, 5], [2, 15, 8, 11], [8, 11, 14, 14], [14, 14, 18, 12], [6, 0, 7, 4]];
  for (const [a, b, c, d] of strokes) wline(img, a, b + 2, c, d + 2, THORN[0]!);
  for (const [a, b, c, d] of strokes) wline(img, a, b + 1, c, d + 1, THORN[2]!);
  for (const [a, b, c, d] of strokes) wline(img, a, b, c, d, THORN[3]!);
  for (const [a, b, c, d] of strokes) wline(img, a, b - 1, c, d - 1, THORN[4]!);
  // thorns: a few bone barbs, each a clear 2-px spike
  for (const [x, y, dx] of [[3, 5, -1], [8, 4, 1], [13, 3, 1], [4, 12, -1], [11, 12, 1]] as const) {
    wp(img, x, y - 1, '#d8c8a8'); wp(img, x + dx, y - 2, '#f4ead0'); wp(img, x, y, THORN[1]!);
  }
  // buds: two magenta pods that glow
  const em = createImage(T, T);
  for (const [x, y] of [[7, 9], [13, 8]] as const) {
    for (const [dx, dy, c] of [[0, 0, BLOOM[3]!], [1, 0, BLOOM[2]!], [0, 1, BLOOM[2]!], [1, 1, BLOOM[1]!], [0, -1, BLOOM[4]!]] as [number, number, Color][]) {
      wp(img, x + dx, y + dy, c);
      setPixel(em, ((x + dx) % T + T) % T, ((y + dy) % T + T) % T, BLOOM[2]!);
    }
  }
  return tex('t_jungle_hazard', img, { emissive: em });
}

function jungleDeco(): TextureDef {
  const mk2 = (vseed: number, kind: 'bloom' | 'fern' | 'shroom' | 'pile'): Img => {
    const img = base(vseed + 10);
    if (kind === 'bloom') {
      istamp(img, ['..aa..', '.abba.', 'abcdba', '.abba.', '..aa..'].map((r) => r.replace(/a/g, 'a')), 4, 4, { a: MOSS[3]!, b: BLOOM[2]!, c: BLOOM[3]!, d: BLOOM[5]! });
      istamp(img, ['.m.', 'mhm', '.m.'], 10, 9, { m: BLOOM[3]!, h: BLOOM[5]! });
      istamp(img, ['.m.', 'mhm', '.m.'], 3, 10, { m: BLOOM[2]!, h: BLOOM[4]! });
    } else if (kind === 'fern') {
      fernBit(img, 3, 9, 1); fernBit(img, 12, 9, -1); fernBit(img, 7, 6, 1);
    } else if (kind === 'shroom') {
      for (const [x, y] of [[5, 6], [10, 9]] as const) {
        istamp(img, ['.aaa.', 'abbbc', '..d..', '..d..'], x - 2, y - 2, { a: BLOOM[4]!, b: BLOOM[3]!, c: BLOOM[1]!, d: '#e8dcc0' });
      }
    } else {
      leaf(img, 5, 5, false, LOAM[4]!, LOAM[5]!); leaf(img, 8, 7, true, LOAM[3]!, LOAM[4]!); leaf(img, 6, 9, true, MOSS[3]!, MOSS[4]!);
      leaf(img, 10, 10, false, LOAM[4]!, LOAM[5]!);
    }
    return img;
  };
  return tex('t_jungle_deco', mk2(1, 'bloom'), { variants: [mk2(2, 'fern'), mk2(3, 'shroom'), mk2(4, 'pile'), mk2(5, 'bloom')] });
}

// ---------------------------------------------------------------- props

/** Hanging vine: a wavering strand with leaves. */
function vine(img: Img, x: number, y0: number, len: number, seed: number): void {
  for (let k = 0; k < len; k++) {
    const y = y0 + k;
    const xx = x + (k % 6 < 3 ? 0 : 1);
    setPixel(img, xx, y, LEAF[2]!);
    if (k % 3 === 1) { setPixel(img, xx - 1, y, LEAF[4]!); }
    if (k % 3 === 2 && hash2(k, seed, 4) > 0.3) setPixel(img, xx + 1, y, LEAF[3]!);
  }
}

function bigTree(): SpriteSheet {
  return spr('prop_jungle_big', 30, 46, ({ img }) => {
    // buttress roots and trunk
    pole(img, 12, 20, 40, 7, BARK, 1);
    stamp(img, ['aaaabbbbbbbaaaa', 'abbbccccccccbba', 'bccddddddddddcb'].map((r) => r), 7, 38, { a: BARK[2]!, b: BARK[3]!, c: BARK[2]!, d: BARK[1]! });
    stamp(img, ['.ab', 'abb', 'abb'], 5, 40, { a: BARK[3]!, b: BARK[2]! });
    stamp(img, ['ba.', 'bba', 'bba'], 21, 40, { a: BARK[1]!, b: BARK[2]! });
    hline(img, 8, 21, 42, BARK[0]!);
    for (const y of [26, 31, 35]) { setPixel(img, 14, y, BARK[1]!); setPixel(img, 15, y + 1, BARK[1]!); }
    // layered canopy
    blob(img, [
      { cx: 15, cy: 11, rx: 13, ry: 9.5 }, { cx: 7, cy: 17, rx: 7, ry: 6 }, { cx: 23, cy: 17, rx: 7, ry: 6 },
      { cx: 15, cy: 20, rx: 11, ry: 5.5 }, { cx: 10, cy: 7, rx: 7, ry: 5.5 },
    ], LEAF, { seed: 31, noise: 0.4, clump: 3, minIndex: 1, maxIndex: 5, ambient: 0.04, gain: 0.95, dither: 0.3 });
    // hanging vines along the underside
    for (const [x, y, n] of [[4, 20, 9], [9, 24, 7], [20, 25, 10], [25, 21, 8], [14, 26, 4]] as const) vine(img, x, y, n, x);
    // magenta blossoms scattered over the crown
    for (const [x, y] of [[8, 8], [14, 5], [21, 10], [5, 15], [17, 17], [24, 16], [11, 13]] as const) {
      setPixel(img, x, y, BLOOM[4]!); setPixel(img, x + 1, y, BLOOM[3]!); setPixel(img, x, y + 1, BLOOM[2]!); setPixel(img, x + 1, y + 1, BLOOM[1]!);
    }
  });
}

function smallRock(): SpriteSheet {
  return spr('prop_jungle_small', 14, 12, ({ img }) => {
    blob(img, [{ cx: 6.5, cy: 7, rx: 6, ry: 4.5, rz: 5 }, { cx: 9.5, cy: 8, rx: 3.6, ry: 3, rz: 3 }], JROCK, { seed: 5, noise: 0.12, minIndex: 1, maxIndex: 5, ambient: 0.2, gain: 0.75, dither: 0 });
    // moss cap and a bloom
    for (const [x, y] of [[3, 3], [4, 3], [5, 3], [6, 3], [4, 2], [5, 2], [7, 4], [2, 4]] as const) setPixel(img, x, y, (x + y) % 2 ? MOSS[4]! : MOSS[3]!);
    setPixel(img, 5, 2, MOSS[5]!);
    setPixel(img, 9, 3, BLOOM[3]!); setPixel(img, 10, 3, BLOOM[2]!); setPixel(img, 9, 2, BLOOM[4]!); setPixel(img, 9, 4, MOSS[2]!);
  });
}

function plantFern(): SpriteSheet {
  return spr('prop_jungle_plant', 16, 16, ({ img }) => {
    const cx = 8, cy = 14;
    const fronds: [number, number, number, number][] = [[-1, -0.9, 8, 3], [1, -0.9, 8, 3], [-0.4, -1.1, 10, 1], [0.5, -1.1, 9, 1], [-1.2, -0.3, 6, 4], [1.2, -0.3, 6, 4]];
    for (const [dx, dy, len, droop] of fronds) {
      for (let s = 1; s <= len; s++) {
        const t = s / len;
        const x = Math.round(cx + dx * s * 0.8), y = Math.round(cy + dy * s * 0.8 + droop * t * t);
        setPixel(img, x, y, LEAF[3]!);
        const L = s < 3 ? 1 : s > len - 2 ? 1 : 2;
        for (let k = 1; k <= L; k++) setPixel(img, x, y + k, k === L ? LEAF[1]! : LEAF[2]!);
        if (s % 2 === 0) setPixel(img, x, y - 1, LEAF[5]!);
      }
    }
    // flower spike at the heart
    vline(img, 8, 5, 12, LEAF[2]!);
    stamp(img, ['.h.', 'mhm', '.m.'], 7, 3, { m: BLOOM[3]!, h: BLOOM[5]! });
    setPixel(img, 6, 4, BLOOM[2]!); setPixel(img, 10, 4, BLOOM[2]!);
  });
}

function clusterBlooms(): SpriteSheet {
  return spr('prop_jungle_cluster', 22, 18, ({ img }) => {
    // low leaf bed
    blob(img, [{ cx: 11, cy: 13.5, rx: 10, ry: 3.6 }, { cx: 6, cy: 12, rx: 5, ry: 3 }, { cx: 16, cy: 12, rx: 5, ry: 3 }], LEAF, { seed: 14, noise: 0.35, clump: 2, minIndex: 1, maxIndex: 5, ambient: 0.25, dither: 0.2 });
    const orchid = (x: number, y: number, hi: Color, mid: Color, lo: Color, stem: number): void => {
      vline(img, x, y + 2, y + 2 + stem, LEAF[2]!);
      stamp(img, ['hmh', 'mym', '.l.'], x - 1, y, { h: hi, m: mid, l: lo, y: '#ffe9a0' });
      setPixel(img, x, y - 1, hi);
    };
    orchid(4, 3, BLOOM[5]!, BLOOM[3]!, BLOOM[1]!, 9);
    orchid(9, 1, BLOOM[4]!, BLOOM[2]!, BLOOM[0]!, 11);
    orchid(14, 3, BLOOM[5]!, BLOOM[3]!, BLOOM[1]!, 9);
    orchid(18, 5, BLOOM[4]!, BLOOM[2]!, BLOOM[0]!, 7);
    orchid(11, 5, '#ffffff', BLOOM[4]!, BLOOM[2]!, 7);
  });
}

function debrisLog(): SpriteSheet {
  return spr('prop_jungle_debris', 24, 12, ({ img }) => {
    // fallen log lit from the upper left, mossy on top, with a cut end showing rings
    for (let x = 4; x < 22; x++) {
      for (let y = 4; y < 11; y++) {
        const t = (y - 4) / 6;
        setPixel(img, x, y, t < 0.18 ? BARK[5]! : t < 0.45 ? BARK[4]! : t < 0.72 ? BARK[3]! : t < 0.9 ? BARK[2]! : BARK[1]!);
      }
    }
    for (const x of [8, 12, 15, 19]) { setPixel(img, x, 6, BARK[1]!); setPixel(img, x, 7, BARK[2]!); setPixel(img, x + 1, 8, BARK[1]!); }
    // end cap
    rect(img, 1, 3, 4, 8, BARK[4]!); stamp(img, ['bbbb', 'bcbd', 'bcdd', 'bbcd', 'bbdd', 'bddd', 'cddd', 'dddd'].map((r) => r), 1, 3, { b: BARK[5]!, c: BARK[3]!, d: BARK[2]! });
    setPixel(img, 2, 5, BARK[1]!); setPixel(img, 3, 6, BARK[1]!);
    // moss on top, a branch stub, a bloom
    for (let x = 6; x < 21; x++) if (hash2(x, 3, 77) > 0.25) { setPixel(img, x, 3, MOSS[4]!); setPixel(img, x, 4, x % 2 ? MOSS[3]! : MOSS[2]!); }
    stamp(img, ['mm', 'mm'], 11, 2, { m: MOSS[5]! });
    stamp(img, ['.bb', 'bbb'], 18, 1, { b: MOSS[4]! });
    setPixel(img, 14, 2, BLOOM[3]!); setPixel(img, 15, 2, BLOOM[2]!); setPixel(img, 14, 1, BLOOM[4]!);
    // contact line
    hline(img, 4, 21, 11, BARK[0]!);
  });
}

function lightBloom(): SpriteSheet {
  // a tall stalk carrying a glowing bulb: the jungle's lantern
  return spr('prop_jungle_light', 16, 30, ({ img, em }, f) => {
    pole(img, 7, 10, 28, 2, LEAF, 1);
    stamp(img, ['aab.baa', 'abbbbba', '.cccdc.'], 4, 26, { a: LEAF[4]!, b: LEAF[3]!, c: LEAF[2]!, d: LEAF[1]! });
    stamp(img, ['.ba', 'bb.', 'b..'], 3, 20, { a: LEAF[4]!, b: LEAF[3]! });
    stamp(img, ['ab.', '.bb', '..b'], 10, 17, { a: LEAF[4]!, b: LEAF[3]! });
    // sepals around the bulb
    stamp(img, ['b.bb.b', 'bb..bb'], 4, 9, { b: LEAF[2]! });
    // bulb
    const glow: Color = f === 0 ? BLOOM[4]! : BLOOM[3]!;
    for (const [x, y, c] of [
      [7, 4, BLOOM[5]!], [8, 4, BLOOM[5]!],
      [6, 5, BLOOM[4]!], [7, 5, BLOOM[5]!], [8, 5, BLOOM[4]!], [9, 5, BLOOM[3]!],
      [5, 6, BLOOM[4]!], [6, 6, BLOOM[4]!], [7, 6, glow], [8, 6, BLOOM[3]!], [9, 6, BLOOM[2]!], [10, 6, BLOOM[2]!],
      [5, 7, BLOOM[3]!], [6, 7, BLOOM[3]!], [7, 7, BLOOM[3]!], [8, 7, BLOOM[2]!], [9, 7, BLOOM[2]!], [10, 7, BLOOM[1]!],
      [6, 8, BLOOM[2]!], [7, 8, BLOOM[2]!], [8, 8, BLOOM[1]!], [9, 8, BLOOM[1]!],
    ] as [number, number, Color][]) glo({ img, em }, x, y, c, f === 0 ? BLOOM[3]! : BLOOM[4]!);
    // a few drifting spores
    emp({ img, em }, 3, 3 + f, BLOOM[4]!); setPixel(img, 3, 3 + f, BLOOM[4]!);
    setPixel(img, 12, 2 - f + 1, BLOOM[3]!); emp({ img, em }, 12, 2 - f + 1, BLOOM[3]!);
  }, { frames: 2, fps: 2 });
}

export function installJungle(defT: (id: string, f: () => TextureDef) => void, defS: (id: string, f: () => SpriteSheet) => void): void {
  defT('t_jungle_ground', jungleGround);
  defT('t_jungle_ground_alt', jungleGroundAlt);
  defT('t_jungle_path', junglePath);
  defT('t_jungle_cliff', jungleCliff);
  defT('t_jungle_cliff_top', jungleCliffTop);
  defT('t_jungle_liquid', jungleLiquid);
  defT('t_jungle_hazard', jungleHazard);
  defT('t_jungle_deco', jungleDeco);
  defS('prop_jungle_big', bigTree);
  defS('prop_jungle_small', smallRock);
  defS('prop_jungle_plant', plantFern);
  defS('prop_jungle_cluster', clusterBlooms);
  defS('prop_jungle_debris', debrisLog);
  defS('prop_jungle_light', lightBloom);
}

void PAL; void at; void interior; void maskOf; void fbm; void line; void hline;
