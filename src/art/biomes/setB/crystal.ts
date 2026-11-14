// Crystal: indigo stone, cyan and pink crystal growth, liquid light and resonance scars.

import type { SpriteSheet, TextureDef } from '../../../contracts/art';
import {
  T, mk, ground, paint, wp, nz, spots, ip, istamp, spr, glo, emp, blob, liquidTex, maskOf, tex, heightLight, lambert,
  createImage, setPixel, hash2, stamp, rect, hline, vline, line, type Img, type Color, type PropCtx,
} from './kit';

const INDIGO = mk(['#0b0d2e', '#161948', '#232866', '#363d88', '#5260a8', '#7f8cc8'] as const);
const QUARTZ = mk(['#221446', '#3a2468', '#573a8c', '#7a56ae', '#a07fcc', '#cdb4ec'] as const);
const SLAB = mk(['#10133a', '#1c2254', '#2b3478', '#4150a0', '#6578c4', '#9eb0ec'] as const);
const CYAN = mk(['#0a3a5c', '#116488', '#1c92b4', '#38c4e4', '#7eeaff', '#d4fbff'] as const);
const PINK = mk(['#4e1052', '#841c82', '#bb36b0', '#e864d6', '#ff9ee8', '#ffd8f6'] as const);
const LIGHT = mk(['#152a8c', '#1f4ec0', '#2b84e0', '#3cc4ea', '#86eeff', '#e2ffff'] as const);
const STONE = mk(['#0e1030', '#1a1d46', '#2a2e62', '#40467f', '#5c629c', '#8288bc'] as const);

const SEED = 4001;
// ---------------------------------------------------------------- crystal shapes

interface ShardOpts { lean?: number; tip?: number; hi?: Color; face?: Color[] }
/** A faceted prism: left face lit, middle face mid, right face dark, tip facets, bright left edge. Draws into img (and glow into em). */
export function shard(img: Img, cx: number, baseY: number, w: number, h: number, r: readonly Color[], o: ShardOpts = {}, em?: Img, glowC?: Color): void {
  const tip = o.tip ?? Math.max(3, Math.round(w * 0.9));
  const lean = o.lean ?? 0;
  for (let j = 0; j < h; j++) {
    const y = baseY - (h - 1) + j;
    const prog = 1 - j / (h - 1); // 1 at the tip, 0 at the base
    const half = j < tip ? Math.max(0.5, (w / 2) * ((j + 1) / tip)) : w / 2;
    const xc = cx + lean * prog;
    const x0 = Math.round(xc - half), x1 = Math.round(xc + half) - 1;
    const wd = Math.max(1, x1 - x0 + 1);
    for (let x = x0; x <= x1; x++) {
      const u = (x - x0) / wd;
      let c: Color = u < 0.34 ? r[4]! : u < 0.68 ? r[3]! : r[2]!;
      if (j < tip) { c = u < 0.5 ? (u < 0.17 ? r[5]! : r[4]!) : r[3]!; if (u > 0.82) c = r[2]!; }
      if (x === x0 && j > 1) c = r[5]!;
      if (x === x1 && j > 2) c = r[1]!;
      if (j === h - 1) c = r[1]!;
      setPixel(img, x, y, c);
    }
    // an inner light line along the crystal's axis
    if (em && glowC !== undefined && j > tip * 0.6 && j < h - 2) {
      const xm = Math.round(xc);
      setPixel(img, xm, y, r[5]!); setPixel(em, xm, y, glowC);
    }
  }
}

// ---------------------------------------------------------------- textures

/** Jittered-grid cell lookup with wrap: returns the facet id and distance to its seed (periodic Voronoi, 4x4 cells of 4 px). */
function facetAt(x: number, y: number, seed: number): { id: number; d: number } {
  const cs = 4, n = 4;
  let best = 1e9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = Math.floor(x / cs) + i, cy = Math.floor(y / cs) + j;
    const wx = ((cx % n) + n) % n, wy = ((cy % n) + n) % n;
    const px = cx * cs + hash2(wx, wy, seed) * cs, py = cy * cs + hash2(wx, wy, seed + 1) * cs;
    const d = Math.hypot(x + 0.5 - px, y + 0.5 - py);
    if (d < best) { best = d; id = wy * n + wx; }
  }
  return { id, d: best };
}

function facetGround(r: readonly Color[], seed: number, mid: number, spread: number, vseed: number): Img {
  const img = createImage(T, T);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const f = facetAt(x, y, seed);
    const g = facetAt(x - 1, y, seed), h = facetAt(x, y - 1, seed);
    let v = mid + (hash2(f.id, 3, seed + 7) - 0.5) * 2 * spread;
    if (g.id !== f.id || h.id !== f.id) v += 0.0; // facet seam row handled below
    // seam: the right/bottom neighbour belongs to another facet: draw a dark crack, left/top a lit lip
    const rt = facetAt(x + 1, y, seed), bt = facetAt(x, y + 1, seed);
    if (rt.id !== f.id || bt.id !== f.id) v -= 1.1;
    else if (g.id !== f.id || h.id !== f.id) v += 0.9;
    if (hash2(x, y, vseed) < 0.03) v -= 1;
    setPixel(img, x, y, r[Math.max(0, Math.min(r.length - 1, Math.round(v)))]!);
  }
  return img;
}

function crystalGround(): TextureDef {
  const mk2 = (vseed: number, kind: 'plain' | 'shards' | 'dust' | 'seam'): Img => {
    const img = facetGround(INDIGO, SEED, 2.2, 0.8, vseed);
    if (kind === 'shards') for (const [x, y, c] of [[5, 6, CYAN], [10, 9, PINK]] as const) istamp(img, ['.a.', 'aba', 'bcb'].map((r) => r), x - 1, y - 1, { a: c[4]!, b: c[3]!, c: c[1]! });
    if (kind === 'dust') for (const [x, y] of spots(vseed, 6, 2, 3)) { ip(img, x, y, CYAN[3]!); ip(img, x + 1, y, INDIGO[5]!); }
    if (kind === 'seam') for (let k = 0; k < 9; k++) { ip(img, 3 + k, 6 + (k > 3 ? 1 : 0) + (k > 6 ? 1 : 0), CYAN[1]!); ip(img, 3 + k, 7 + (k > 3 ? 1 : 0) + (k > 6 ? 1 : 0), CYAN[3]!); }
    return img;
  };
  return tex('t_crystal_ground', mk2(1, 'plain'), { variants: [mk2(2, 'plain'), mk2(3, 'dust'), mk2(4, 'shards'), mk2(5, 'seam')] });
}

function crystalGroundAlt(): TextureDef {
  const mk2 = (vseed: number, kind: 'plain' | 'grit' | 'geode' | 'veins'): Img => {
    const img = facetGround(QUARTZ, SEED + 20, 2.0, 0.7, vseed);
    if (kind === 'grit') for (const [x, y] of spots(vseed, 7, 2, 3)) { ip(img, x, y, QUARTZ[5]!); ip(img, x + 1, y + 1, QUARTZ[1]!); }
    if (kind === 'geode') istamp(img, ['.aaa.', 'abccb', 'abdcb', '.bbb.'], 5, 5, { a: QUARTZ[1]!, b: QUARTZ[0]!, c: PINK[4]!, d: PINK[3]! });
    if (kind === 'veins') for (let k = 0; k < 10; k++) { ip(img, 3 + k, 9 - (k >> 1), PINK[2]!); ip(img, 3 + k, 8 - (k >> 1), PINK[4]!); }
    return img;
  };
  return tex('t_crystal_ground_alt', mk2(1, 'plain'), { variants: [mk2(2, 'plain'), mk2(3, 'grit'), mk2(4, 'geode'), mk2(5, 'veins')] });
}

function crystalPath(): TextureDef {
  const mk2 = (vseed: number, kind: 'plain' | 'chip' | 'inlay' | 'crack'): Img => {
    const img = createImage(T, T);
    // four polished slabs (stagger), bevelled lit top-left, with a thin cyan seam
    const cells: [number, number, number, number][] = [[0, 0, 8, 8], [8, 0, 8, 8], [0, 8, 8, 8], [8, 8, 8, 8]];
    cells.forEach(([x0, y0, w, h], k) => {
      const tone = 2.6 + (hash2(k, 4, 4011) - 0.5) * 0.8;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        let v = tone + (nz(x0 + i, y0 + j, 4012, 8) - 0.5) * 0.5;
        if (j === 0 || i === 0) v += 1.2;
        if (j === h - 1 || i === w - 1) v -= 1.4;
        if ((i + j) === 3 && j > 0 && i > 0) v += 0.4; // soft diagonal sheen
        setPixel(img, x0 + i, y0 + j, SLAB[Math.max(0, Math.min(5, Math.round(v)))]!);
      }
    });
    for (let x = 0; x < T; x++) if (x % 8 !== 7) setPixel(img, x, 7, SLAB[0]!);
    if (kind === 'inlay') { for (let k = 0; k < 8; k++) { ip(img, 4 + k, 4, CYAN[2]!); ip(img, 4 + k, 12, CYAN[2]!); } ip(img, 4, 4, CYAN[4]!); ip(img, 4, 12, CYAN[4]!); }
    if (kind === 'chip') istamp(img, ['.a.', 'abc', 'bcc'], 10, 10, { a: PINK[4]!, b: PINK[3]!, c: PINK[1]! });
    if (kind === 'crack') for (let k = 0; k < 7; k++) { ip(img, 3 + k, 4 + (k >> 1), SLAB[0]!); ip(img, 4 + k, 4 + (k >> 1), SLAB[5]!); }
    return img;
  };
  return tex('t_crystal_path', mk2(1, 'plain'), { variants: [mk2(2, 'plain'), mk2(3, 'inlay'), mk2(4, 'chip'), mk2(5, 'crack')] });
}

function crystalCliffTile(vseed: number, kind: 'plain' | 'glint' | 'pink' | 'fracture'): Img {
  const img = createImage(T, T);
  // faceted columns: boundaries at x = 0, 5, 11 (identical in every variant); left face lit, right face dark
  const cols: [number, number][] = [[0, 5], [5, 6], [11, 5]];
  cols.forEach(([x0, w], k) => {
    for (let x = 0; x < w; x++) for (let y = 0; y < T; y++) {
      const u = x / (w - 1);
      let v = u < 0.3 ? 3.4 : u < 0.7 ? 2.6 : 1.8;
      v += (nz(x0 + x, y, 4021 + k, 8) - 0.5) * 0.9;
      if (x === 0) v = 4.2; if (x === w - 1) v = 1.0;
      if (hash2(x0 + x, y, vseed) < 0.03) v -= 0.8;
      wp(img, x0 + x, y, INDIGO[Math.max(0, Math.min(5, Math.round(v)))]!);
    }
    // horizontal fracture joints (shared rows so columns stack for any height)
    const jy = [4, 11, 7][k]!;
    for (let x = 0; x < w; x++) { wp(img, x0 + x, jy, INDIGO[0]!); wp(img, x0 + x, jy + 1, x === 0 ? INDIGO[5]! : INDIGO[4]!); }
  });
  // cyan veins catch the light; placed per variant so columns do not form a lattice
  const veins: [number, number][] = vseed === 1 ? [[2, 2]] : vseed === 2 ? [[8, 9], [13, 3]] : vseed === 4 ? [[3, 8]] : [];
  for (const [x, y] of veins) { wp(img, x, y, CYAN[3]!); wp(img, x, y + 1, CYAN[1]!); }
  if (kind === 'glint') for (const [x, y] of [[3, 12], [9, 3], [12, 13]] as const) { wp(img, x, y, CYAN[5]!); wp(img, x - 1, y, CYAN[3]!); wp(img, x + 1, y, CYAN[3]!); wp(img, x, y - 1, CYAN[3]!); wp(img, x, y + 1, CYAN[3]!); }
  if (kind === 'pink') for (let k = 0; k < 7; k++) { wp(img, 7, 2 + k, PINK[3]!); wp(img, 8, 2 + k, PINK[1]!); if (k % 3 === 0) wp(img, 6, 2 + k, PINK[4]!); }
  if (kind === 'fracture') for (let k = 0; k < 8; k++) { const x = 8 + (k % 3 === 2 ? 1 : 0); wp(img, x, 3 + k, INDIGO[0]!); wp(img, x + 1, 3 + k, CYAN[2]!); }
  return img;
}
function crystalCliff(): TextureDef {
  const a = crystalCliffTile(1, 'plain');
  return tex('t_crystal_cliff', a, { variants: [a, crystalCliffTile(2, 'plain'), crystalCliffTile(3, 'glint'), crystalCliffTile(4, 'pink'), crystalCliffTile(5, 'fracture')] });
}

function crystalCliffTop(): TextureDef {
  const mk2 = (vseed: number, kind: 'plain' | 'cluster' | 'pink' | 'seam'): Img => {
    const img = facetGround(STONE, 4030, 2.6, 0.9, vseed);
    if (kind === 'cluster') for (const [x, y] of [[6, 9], [9, 7]] as const) istamp(img, ['.a.', 'aba', 'bbc'], x - 1, y - 1, { a: CYAN[4]!, b: CYAN[3]!, c: CYAN[1]! });
    if (kind === 'pink') istamp(img, ['..a..', '.aba.', 'abbbc', 'bbccc'], 5, 6, { a: PINK[4]!, b: PINK[3]!, c: PINK[1]! });
    if (kind === 'seam') for (let k = 0; k < 9; k++) { ip(img, 3 + k, 8 - (k >> 2), CYAN[1]!); ip(img, 3 + k, 9 - (k >> 2), CYAN[3]!); }
    return img;
  };
  return tex('t_crystal_cliff_top', mk2(1, 'plain'), { variants: [mk2(2, 'plain'), mk2(3, 'cluster'), mk2(4, 'pink'), mk2(5, 'seam')] });
}

function crystalLiquid(): TextureDef {
  const em = maskOf(T, T, () => '#2f78c0');
  return liquidTex('t_crystal_liquid', {
    r: LIGHT, seed: 4040, base: 2.0, amp: 0.4, kx: 2, ky: 1, step: 4, crest: 0.78, crestLift: 1.2, warp: 3.4,
    overlay: (img, f) => {
      // motes of light drifting with the current; a few pink sparks
      for (const [x, y, k] of [[3, 4, 0], [9, 2, 1], [13, 8, 2], [5, 12, 3], [11, 13, 1]] as const) {
        const xx = x + ((f + k) % 4) , yy = y;
        wp(img, xx, yy, LIGHT[5]!); wp(img, xx - 1, yy, LIGHT[4]!);
      }
      wp(img, 7 + (f % 2), 7, PINK[4]!); wp(img, 14, 5 + (f % 3), PINK[3]!);
    },
  }, em);
}

function crystalHazard(): TextureDef {
  const img = createImage(T, T);
  paint(img, INDIGO, (x, y) => 1.5 + (nz(x, y, 4050, 8) - 0.5) * 1.0, 0.3);
  const em = createImage(T, T);
  const put = (x: number, y: number, c: Color, g: Color): void => { wp(img, x, y, c); setPixel(em, ((x % T) + T) % T, ((y % T) + T) % T, g); };
  const cx = 7.5, cy = 7.5;
  // concentric resonance rings: pink inner, cyan middle, faint violet outer; radial gaps give a dashed, vibrating look
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const dash = Math.sin(ang * 6) > -0.35;
    if (r < 1.4) put(x, y, PINK[5]!, PINK[4]!);
    else if (r > 2.4 && r < 3.4 && dash) put(x, y, PINK[3]!, PINK[2]!);
    else if (r > 4.6 && r < 5.6 && Math.sin(ang * 6 + 1) > -0.2) put(x, y, CYAN[4]!, CYAN[3]!);
    else if (r > 6.8 && r < 7.6 && Math.sin(ang * 6 + 2) > 0.1) put(x, y, SLAB[4]!, SLAB[3]!);
  }
  // cracks fan out between the rings
  for (const [x0, y0, x1, y1] of [[3, 3, 1, 1], [12, 3, 14, 1], [3, 12, 1, 14], [12, 12, 14, 14]] as const) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let k = 0; k <= n; k++) { const x = Math.round(x0 + ((x1 - x0) * k) / n), y = Math.round(y0 + ((y1 - y0) * k) / n); wp(img, x, y, INDIGO[0]!); wp(img, x + 1, y + 1, CYAN[2]!); }
  }
  return tex('t_crystal_hazard', img, { emissive: em });
}

function crystalDeco(): TextureDef {
  const mk2 = (vseed: number, kind: 'spikes' | 'pool' | 'geode' | 'dust'): Img => {
    const img = facetGround(INDIGO, SEED, 2.2, 0.8, vseed + 10);
    if (kind === 'spikes') {
      for (const [x, y, c, h] of [[5, 11, CYAN, 6], [9, 10, PINK, 4], [12, 11, CYAN, 3]] as [number, number, readonly Color[], number][]) shard(img, x, y, 3, h, c, { tip: 2 });
    } else if (kind === 'pool') {
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const d = Math.hypot(x - 7.5, y - 8.5) + (nz(x, y, vseed + 4, 4) - 0.5) * 3; if (d < 3.6) ip(img, x, y, d < 2.4 ? LIGHT[3]! : LIGHT[2]!); }
      ip(img, 6, 7, LIGHT[5]!); ip(img, 7, 7, LIGHT[4]!);
    } else if (kind === 'geode') {
      istamp(img, ['..aaa..', '.abbba.', 'abcdcba', 'abdddba', '.abbba.'], 4, 5, { a: INDIGO[1]!, b: INDIGO[4]!, c: PINK[4]!, d: PINK[3]! });
      ip(img, 7, 7, PINK[5]!);
    } else {
      for (const [x, y] of spots(vseed, 8, 2, 3)) { ip(img, x, y, CYAN[4]!); ip(img, x + 1, y, CYAN[2]!); }
      istamp(img, ['.aa.', 'abbc'], 6, 8, { a: QUARTZ[5]!, b: QUARTZ[4]!, c: QUARTZ[2]! });
    }
    return img;
  };
  return tex('t_crystal_deco', mk2(1, 'spikes'), { variants: [mk2(2, 'pool'), mk2(3, 'geode'), mk2(4, 'dust'), mk2(5, 'spikes')] });
}

// ---------------------------------------------------------------- props

function bigSpire(): SpriteSheet {
  return spr('prop_crystal_big', 30, 44, ({ img, em }) => {
    // rock base
    blob(img, [{ cx: 15, cy: 38, rx: 13, ry: 5, rz: 5 }, { cx: 8, cy: 39, rx: 6, ry: 3.4 }, { cx: 23, cy: 39, rx: 6, ry: 3.4 }], STONE, { seed: 4, noise: 0.12, minIndex: 1, maxIndex: 5, ambient: 0.2, dither: 0 });
    // back spires first, the great one last
    shard(img, 7, 40, 6, 22, PINK, { lean: -2, tip: 5 }, em, PINK[2]!);
    shard(img, 23, 40, 6, 17, CYAN, { lean: 2, tip: 5 }, em, CYAN[3]!);
    shard(img, 15, 41, 10, 40, CYAN, { lean: 0, tip: 9 }, em, CYAN[3]!);
    shard(img, 12, 41, 4, 12, PINK, { lean: -1, tip: 3 });
    // facet cuts across the great spire and sparkles
    for (const [y, x0, x1] of [[16, 11, 19], [24, 10, 20], [32, 10, 20]] as const) { hline(img, x0, x1, y, CYAN[1]!); hline(img, x0, x1 - 2, y + 1, CYAN[4]!); }
    for (const y of [11, 20, 28]) { setPixel(img, 20, y, CYAN[2]!); }
    for (const [x, y] of [[13, 7], [14, 12], [17, 5]] as const) setPixel(img, x, y, CYAN[5]!);
    hline(img, 4, 26, 41, STONE[0]!);
  });
}

function smallShard(): SpriteSheet {
  return spr('prop_crystal_small', 12, 16, ({ img, em }) => {
    stamp(img, ['.ab.', 'abbc'], 3, 13, { a: STONE[4]!, b: STONE[3]!, c: STONE[1]! });
    shard(img, 6, 14, 6, 13, CYAN, { lean: 0.5, tip: 4 }, em, CYAN[3]!);
    shard(img, 3, 14, 3, 6, PINK, { lean: -1, tip: 2 });
  });
}

function plantBloom(): SpriteSheet {
  return spr('prop_crystal_plant', 16, 16, ({ img, em }) => {
    // a spray of thin pink needles from a stone knot, a cyan one in front
    stamp(img, ['.aab.', 'abbbc'], 5, 13, { a: STONE[4]!, b: STONE[3]!, c: STONE[1]! });
    const needle = (x: number, h: number, lean: number, r: readonly Color[]): void => {
      for (let k = 0; k < h; k++) {
        const t = k / h, xx = Math.round(x + lean * t), yy = 13 - k;
        setPixel(img, xx, yy, k > h - 3 ? r[5]! : r[3]!); setPixel(img, xx + 1, yy, r[1]!);
        if (k > h - 4) setPixel(em, xx, yy, r[2]!);
      }
    };
    needle(3, 8, -2.5, PINK); needle(6, 11, -1, PINK); needle(9, 10, 1.5, PINK); needle(11, 7, 3, PINK);
    needle(7, 6, 0, CYAN);
    // lit tips
    for (const [x, y] of [[0, 5], [5, 2], [10, 3], [14, 6]] as const) { setPixel(img, x, y, PINK[5]!); setPixel(em, x, y, PINK[3]!); }
  });
}

function clusterGeode(): SpriteSheet {
  return spr('prop_crystal_cluster', 22, 15, ({ img, em }) => {
    blob(img, [{ cx: 11, cy: 12, rx: 10, ry: 3 }], STONE, { seed: 7, noise: 0.15, minIndex: 1, maxIndex: 5, ambient: 0.3 });
    shard(img, 4, 13, 3, 8, PINK, { lean: -1.5, tip: 2 });
    shard(img, 8, 13, 4, 11, CYAN, { lean: -0.5, tip: 3 }, em, CYAN[3]!);
    shard(img, 12, 13, 4, 13, CYAN, { lean: 0.5, tip: 3 }, em, CYAN[3]!);
    shard(img, 16, 13, 3, 9, PINK, { lean: 1, tip: 2 });
    shard(img, 19, 13, 3, 6, CYAN, { lean: 2, tip: 2 });
    hline(img, 2, 20, 14, STONE[0]!);
  });
}

function debrisShards(): SpriteSheet {
  return spr('prop_crystal_debris', 22, 11, ({ img }) => {
    // fallen, snapped crystals lying on their sides, plus chipped stone
    const lying = (x: number, y: number, len: number, w: number, r: readonly Color[]): void => {
      for (let i = 0; i < len; i++) {
        const half = i > len - 4 ? Math.max(0, w - (i - (len - 4)) - 1) : w;
        for (let j = -half; j <= half; j++) setPixel(img, x + i, y + j, j < 0 ? r[4]! : j === 0 ? r[3]! : r[2]!);
        setPixel(img, x + i, y + half, r[1]!);
      }
      setPixel(img, x, y - w, r[5]!);
    };
    lying(2, 6, 11, 2, CYAN); lying(9, 4, 9, 1, PINK); lying(5, 8, 8, 1, PINK);
    stamp(img, ['.ab.', 'abbc'], 16, 5, { a: STONE[4]!, b: STONE[3]!, c: STONE[1]! });
    stamp(img, ['ab', 'bc'], 1, 8, { a: STONE[4]!, b: STONE[3]!, c: STONE[1]! });
    for (const [x, y] of [[14, 8], [19, 8], [4, 3]] as const) setPixel(img, x, y, CYAN[5]!);
    hline(img, 1, 20, 10, STONE[0]!);
  });
}

function lightLantern(): SpriteSheet {
  return spr('prop_crystal_light', 14, 30, ({ img, em }, f) => {
    // stone plinth
    stamp(img, ['aaaaaaaa', 'abbbbbbc', 'abbbbbcc', 'bccccccd'], 3, 24, { a: STONE[5]!, b: STONE[3]!, c: STONE[2]!, d: STONE[1]! });
    stamp(img, ['abbbbc', 'bccccd'], 4, 22, { a: STONE[4]!, b: STONE[3]!, c: STONE[2]!, d: STONE[1]! });
    // slim cyan crystal on top; the whole prism glows
    shard(img, 7, 22, 7, 21, CYAN, { tip: 9 });
    for (let j = 0; j < 20; j++) {
      const y = 22 - 20 + j;
      const half = j < 9 ? (3.5 * (j + 1)) / 9 : 3.5;
      for (let x = Math.round(7 - half); x < Math.round(7 + half); x++) setPixel(em, x, y, j % 2 === f ? CYAN[3]! : CYAN[2]!);
    }
    // bright core
    for (let y = 8; y < 19; y++) { setPixel(img, 7, y, CYAN[5]!); setPixel(em, 7, y, CYAN[4]!); }
    setPixel(img, 6, 5, CYAN[5]!); setPixel(img, 7, 3, CYAN[5]!);
    // two pink motes
    for (const [x, y] of [[2, 9 + f], [12, 13 - f]] as const) { setPixel(img, x, y, PINK[4]!); setPixel(em, x, y, PINK[3]!); }
  }, { frames: 2, fps: 2 });
}

export function installCrystal(defT: (id: string, f: () => TextureDef) => void, defS: (id: string, f: () => SpriteSheet) => void): void {
  defT('t_crystal_ground', crystalGround);
  defT('t_crystal_ground_alt', crystalGroundAlt);
  defT('t_crystal_path', crystalPath);
  defT('t_crystal_cliff', crystalCliff);
  defT('t_crystal_cliff_top', crystalCliffTop);
  defT('t_crystal_liquid', crystalLiquid);
  defT('t_crystal_hazard', crystalHazard);
  defT('t_crystal_deco', crystalDeco);
  defS('prop_crystal_big', bigSpire);
  defS('prop_crystal_small', smallShard);
  defS('prop_crystal_plant', plantBloom);
  defS('prop_crystal_cluster', clusterGeode);
  defS('prop_crystal_debris', debrisShards);
  defS('prop_crystal_light', lightLantern);
}

void heightLight; void lambert; void rect; void vline; void line; void glo; void emp; void hash2;
export type { PropCtx };
