// MAGMA biome (set A): black basalt, obsidian, cinder, and orange-red glow (animated lava, hot cracks).
// Textures t_magma_* and props prop_magma_*; see CATALOG_biomes_A.md. (t_lava is the older shared lava tile; this is a new id.)

import type { SpriteSheet, TextureDef } from '../../../contracts/art';
import { setPixel, getPixel as getPx, hash2, hline, vline, line, stamp, shadeSphere, shadeCylinder, ellipse, rect, createImage } from '../../lib/index';
import {
  T, paint, wp, interior, maskOf, tex, mkr, rippleGround, nz, wrapN, sprite, glo, blob, jitterPts, nearest2, type Img,
} from './kit';

const BAS = mkr(['#0b090f', '#17121d', '#251d2c', '#382e3d', '#4f424b', '#6e5d5e'] as const);
const LAVA = mkr(['#5a0e0a', '#a8200c', '#e2470f', '#ff7a1c', '#ffb23a', '#ffe58a'] as const);
const CINDER = mkr(['#17121d', '#2b2327', '#43383a', '#5f5250', '#7e706a', '#a2938a'] as const);
const OBS = mkr(['#0a0810', '#15101f', '#241b30', '#372a45', '#503f62', '#7a6590'] as const);
const SULF = mkr(['#5c4e10', '#a08a1c', '#d6bd2a', '#f4de48', '#fff484', '#fffccc'] as const);
const SLAG = mkr(['#1c1212', '#3a2620', '#5e3a2c', '#86503a', '#b0704a', '#d49a6a'] as const);
const IRON = mkr(['#231c1e', '#3d3234', '#5c4c4c', '#7f6c68', '#a89790', '#cfc2b8'] as const);

// ---------------------------------------------------------------- ground (cracked basalt plates)

const PL = jitterPts(3, 1401, 0.32);
function basaltTile(v: number, kind: 'plain' | 'pits' | 'ash' | 'scorch', mid = 3.0): Img {
  const img = createImage(T, T);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const n = nearest2(PL, x, y);
    const edge = n.d2 - n.d1;
    const plate = hash2(n.i, 0, 1402);
    let t = mid - 0.1 + plate * 0.7 + (nz(x, y, 1403, 8, 2) - 0.5) * 0.7 - (n.dx + n.dy) * 0.07; // light from the upper-left
    if (edge < 0.9) t = 0.7; // fissure
    else if (edge < 1.7 && n.dx + n.dy > 0) t -= 0.7; // shaded lower-right lip
    else if (edge < 1.7) t += 0.5; // lit upper-left lip
    const g = hash2(x, y, 1404 + v * 0);
    if (g < 0.03 && edge > 1.7) t -= 0.9; else if (g > 0.985) t += 0.9;
    setPixel(img, x, y, BAS[Math.max(0, Math.min(5, Math.floor(t)))]!);
  }
  // per-variant interior features
  if (kind === 'pits') for (const [x, y] of [[5, 6], [10, 9], [7, 11]] as const) { stamp(img, ['aa.', 'bbc'], x, y, { a: BAS[0]!, b: BAS[1]!, c: BAS[4]! }); }
  if (kind === 'ash') for (let y = 3; y < 13; y++) for (let x = 3; x < 13; x++) {
    const d = Math.hypot(x - 8, y - 8) + (nz(x, y, 1410, 4, 2) - 0.5) * 3.4;
    if (d < 3.4) setPixel(img, x, y, CINDER[d < 2 ? 3 : 2]!);
  }
  if (kind === 'scorch') for (const [x, y] of [[6, 4], [7, 4], [11, 9], [4, 11], [5, 11]] as const) setPixel(img, x, y, BAS[v % 2 ? 4 : 5]!);
  return img;
}
function magmaGround(): TextureDef {
  return tex('t_magma_ground', basaltTile(1, 'plain'), { variants: [basaltTile(2, 'plain'), basaltTile(3, 'pits'), basaltTile(4, 'plain'), basaltTile(5, 'ash'), basaltTile(6, 'scorch')] });
}
function magmaGroundAlt(): TextureDef {
  // cinder flats: ashen gravel, noticeably paler than the plates so the patches read at a glance
  const mk = (v: number, k: 'plain' | 'clinker'): Img => {
    const img = rippleGround({ r: CINDER, seed: 1420, vseed: v, mid: 2.5, amp: 0.45, kx: 0, ky: 0, wave: 0, bump: 2.6, relief: 0.9, gain: 3, vamp: 0.3, speck: 0.03, glint: 0.025, dither: 0.3 });
    if (k === 'clinker') for (const [x, y] of [[4, 5], [10, 4], [7, 11], [12, 10]] as const) { stamp(img, ['ab', 'cc'], x, y, { a: CINDER[5]!, b: CINDER[4]!, c: CINDER[1]! }); }
    return img;
  };
  return tex('t_magma_ground_alt', mk(1, 'plain'), { variants: [mk(2, 'clinker'), mk(3, 'plain'), mk(4, 'clinker')] });
}

// ---------------------------------------------------------------- path (polished obsidian slabs)

function obsidianTile(v: number, kind: 'plain' | 'sheen' | 'crack'): Img {
  const img = createImage(T, T);
  for (const { y: y0, off } of [{ y: 0, off: 0 }, { y: 8, off: 4 }]) for (let k = 0; k < 2; k++) {
    const x0 = off + k * 8;
    const tone = 2.1 + hash2(k, y0, 1430) * 0.9;
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      let t = tone + (nz(x0 + i, y0 + j, 1431, 4, 2) - 0.5) * 0.6;
      if (j === 0 || i === 0) t += 1.3;
      if (j === 7 || i === 7) t = 0.4;
      else if (j === 6 || i === 6) t -= 0.8;
      // glossy diagonal sheen streak across each slab
      if (j > 0 && i > 0 && j < 6 && i < 6 && (i + j === 6 || i + j === 7)) t += 0.9;
      wp(img, x0 + i, y0 + j, OBS[Math.max(0, Math.min(5, Math.floor(t)))]!);
    }
    wp(img, x0, y0, OBS[5]!);
  }
  if (kind === 'sheen') for (const [x, y] of [[3, 3], [11, 11]] as const) { setPixel(img, x, y, OBS[5]!); setPixel(img, x + 1, y, OBS[4]!); setPixel(img, x, y + 1, OBS[4]!); }
  if (kind === 'crack') for (let k = 0; k < 6; k++) { setPixel(img, 3 + k, 2 + Math.floor(k * 0.6), OBS[0]!); setPixel(img, 3 + k, 3 + Math.floor(k * 0.6), OBS[4]!); }
  return img;
}
function magmaPath(): TextureDef {
  return tex('t_magma_path', obsidianTile(1, 'plain'), { variants: [obsidianTile(2, 'plain'), obsidianTile(3, 'sheen'), obsidianTile(4, 'crack')] });
}

// ---------------------------------------------------------------- cliff (columnar basalt, repeats vertically)

function columnCliff(v: number, kind: 'plain' | 'chip' | 'sulfur' | 'ember'): Img {
  const img = createImage(T, T);
  const edges = [0, 5, 10]; // column boundaries; widths 5, 5, 6 (identical in every variant)
  for (let x = 0; x < T; x++) {
    const ci = x < 5 ? 0 : x < 10 ? 1 : 2;
    const x0 = edges[ci]!, w = ci === 2 ? 6 : 5;
    const u = (x - x0) / (w - 1);
    // each column: lit left face, mid, shaded right face; joints break it every ~7 rows at a column-specific offset
    for (let y = 0; y < T; y++) {
      const jy = wrapN(y + ci * 5, 8);
      let t = u < 0.25 ? 4.2 : u < 0.7 ? 3.2 : 2.1;
      t += (nz(x, y, 1440, 8, 2) - 0.5) * 0.9;
      if (x === x0) t = 0.6; // dark seam between columns
      else if (jy === 0) t = Math.min(t, 1.2); // joint shadow
      else if (jy === 1) t += 0.7; // lit lip under the joint
      if (hash2(x, y, 1441) < 0.04) t -= 0.8;
      setPixel(img, x, y, BAS[Math.max(0, Math.min(5, Math.floor(t)))]!);
    }
  }
  if (kind === 'chip') stamp(img, ['aab', 'abb', 'bbb'], 6, 6, { a: BAS[1]!, b: BAS[0]! });
  if (kind === 'sulfur') for (const [x, y, L] of [[3, 4, 5], [7, 8, 4], [12, 2, 4]] as const) for (let j = 0; j < L; j++) setPixel(img, x, y + j, j === 0 ? SULF[3]! : j % 2 ? SULF[2]! : SULF[1]!);
  if (kind === 'ember') for (let k = 0; k < 7; k++) { const x = 6 + (k % 3 === 2 ? 1 : 0), y = 4 + k; setPixel(img, x, y, LAVA[1]!); }
  return img;
}
function magmaCliff(): TextureDef {
  return tex('t_magma_cliff', columnCliff(1, 'plain'), { variants: [columnCliff(2, 'plain'), columnCliff(3, 'chip'), columnCliff(4, 'sulfur'), columnCliff(5, 'ember')] });
}

function magmaCliffTop(): TextureDef {
  // column tops seen from above: lit hexagon-ish plates, a step lighter than the ground plates
  const pts = jitterPts(3, 1450, 0.22);
  const mk = (v: number, k: 'plain' | 'cinder' | 'sulfur'): Img => {
    const img = createImage(T, T);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const n = nearest2(pts, x, y), edge = n.d2 - n.d1;
      let t = 3.2 + hash2(n.i, 1, 1451) * 0.6 + (nz(x, y, 1452, 8, 2) - 0.5) * 0.5 - (n.dx + n.dy) * 0.05;
      if (edge < 1.0) t = 0.8; else if (edge < 1.9) t += n.dx + n.dy > 0 ? -0.8 : 0.9;
      if (hash2(x, y, 1453 + v * 0) < 0.03) t -= 0.8;
      setPixel(img, x, y, BAS[Math.max(0, Math.min(5, Math.floor(t)))]!);
    }
    if (k === 'cinder') for (const [x, y] of [[5, 6], [6, 6], [10, 10], [11, 10], [10, 11]] as const) setPixel(img, x, y, CINDER[v % 2 ? 3 : 4]!);
    if (k === 'sulfur') stamp(img, ['.ab.', 'abbc', '.bc.'], 6, 7, { a: SULF[2]!, b: SULF[3]!, c: SULF[1]! });
    return img;
  };
  return tex('t_magma_cliff_top', mk(1, 'plain'), { variants: [mk(2, 'plain'), mk(3, 'cinder'), mk(4, 'sulfur')] });
}

// ---------------------------------------------------------------- liquid (lava with floating crust, animated + emissive)

const LV = jitterPts(3, 1460, 0.28);
function lavaTile(): TextureDef {
  const frames: Img[] = [];
  const crust = (x: number, y: number): { on: boolean; edge: number; n: ReturnType<typeof nearest2> } => {
    const n = nearest2(LV, x, y);
    const own = hash2(n.i, 3, 1461) > 0.34; // about half the cells hold crust, the rest are open lava
    return { on: own && n.d1 < 2.7 + hash2(n.i, 4, 1461) * 1.0 + (nz(x, y, 1462, 4, 2) - 0.5) * 3.6, edge: n.d2 - n.d1, n };
  };
  const glowAt: Img = createImage(T, T);
  for (let f = 0; f < 4; f++) {
    const img = createImage(T, T);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const c = crust(x, y);
      if (c.on) {
        // floating crust slab: lit upper-left lip, hot rim to the lower-right
        let t = 3.3 + (nz(x, y, 1463, 4, 2) - 0.5) * 0.8 - (c.n.dx + c.n.dy) * 0.1;
        if (c.n.d1 > 2.7) t -= 0.8;
        // hot rim where the slab meets open lava: painted red-hot in every frame, so the glow mask is truthful
        setPixel(img, x, y, !crust(x + 1, y).on || !crust(x, y + 1).on ? LAVA[1]! : BAS[Math.max(0, Math.min(5, Math.floor(t)))]!);
      } else {
        // open lava: heat waves travel diagonally, period 16 px over 4 frames
        const heat = 0.5 + 0.5 * Math.sin(((x + 2 * y) / 16) * Math.PI * 2 - (f / 4) * Math.PI * 2 + nz(x, y, 1464, 8, 2) * 6);
        const base = 1.3 + nz(x, y, 1465, 8, 2) * 1.5;
        setPixel(img, x, y, LAVA[Math.max(0, Math.min(5, Math.floor(base + heat * 1.1)))]!);
        if (f === 0) setPixel(glowAt, x, y, '#ff7a28');
      }
    }
    frames.push(img);
  }
  // hot rim around crust: one pixel of dull red glow where crust meets lava, frame-independent
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const c = crust(x, y);
    if (c.on && (!crust(x + 1, y).on || !crust(x, y + 1).on)) setPixel(glowAt, x, y, '#b8401c');
  }
  return tex('t_magma_liquid', frames[0]!, { frames, fps: 3, emissive: glowAt });
}

// ---------------------------------------------------------------- hazard (glowing hot-rock cracks)

function hotRock(): TextureDef {
  const img = createImage(T, T);
  const em = createImage(T, T);
  // same plate layout as the ground (PL), but the fissures are open and glowing
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const n = nearest2(PL, x, y), edge = n.d2 - n.d1;
    const warp = nz(x, y, 1471, 4, 2);
    // only some plate boundaries are open (decided per pair of plates, so cracks stay connected and tile cleanly)
    const open = hash2(Math.min(n.i, n.i2), Math.max(n.i, n.i2), 1474) > 0.38;
    if (open && edge < 0.5 + warp * 0.45) {
      const c = edge < 0.22 ? LAVA[5]! : edge < 0.45 ? LAVA[4]! : LAVA[3]!;
      setPixel(img, x, y, c); setPixel(em, x, y, c);
    } else if (open && edge < 1.15 + warp * 0.5) {
      // rock heated by the crack: dull red that dithers into basalt
      const hot = (x + y) % 2 === 0;
      setPixel(img, x, y, hot ? LAVA[1]! : BAS[2]!);
      if (hot) setPixel(em, x, y, '#8a2a14');
    } else {
      let t = 2.4 + hash2(n.i, 1, 1402) * 0.6 + (nz(x, y, 1473, 8, 2) - 0.5) * 0.7 - (n.dx + n.dy) * 0.07;
      if (edge < 0.9) t = 0.7;
      setPixel(img, x, y, BAS[Math.max(0, Math.min(5, Math.floor(t)))]!);
    }
  }
  const mask = maskOf(T, T, (x, y) => ((em.data[(y * T + x) * 4 + 3] ?? 0) > 0 ? '#ff7a28' : 0));
  return tex('t_magma_hazard', img, { emissive: mask });
}

// ---------------------------------------------------------------- deco (sulfur, ash, shards on the plates)

function magmaDeco(v: number, kind: 'sulfur' | 'ash' | 'shard' | 'pit'): Img {
  const img = basaltTile(v + 40, 'plain');
  if (kind === 'sulfur') {
    stamp(img, ['..a..', '.aba.', 'abcba', '.bcb.'], 5, 6, { a: SULF[3]!, b: SULF[4]!, c: SULF[5]! });
    stamp(img, ['.a.', 'aba', 'ccc'], 9, 9, { a: SULF[2]!, b: SULF[3]!, c: SULF[0]! });
    stamp(img, ['ab', 'cc'], 3, 10, { a: SULF[3]!, b: SULF[2]!, c: SULF[0]! });
  } else if (kind === 'ash') {
    for (let y = 4; y < 13; y++) for (let x = 3; x < 13; x++) {
      const d = Math.hypot((x - 8) / 1.2, y - 8.5) + (nz(x, y, 1480, 4, 2) - 0.5) * 3;
      if (d < 3.2) setPixel(img, x, y, d < 1.6 ? CINDER[4]! : CINDER[3]!);
      else if (d < 3.9 && x + y > 16) setPixel(img, x, y, CINDER[1]!);
    }
    setPixel(img, 7, 7, CINDER[5]!); setPixel(img, 8, 7, CINDER[5]!);
  } else if (kind === 'shard') {
    stamp(img, ['..a..', '.aab.', '.aab.', 'aabbc', 'abbcc', 'bbccd'], 5, 4, { a: OBS[4]!, b: OBS[3]!, c: OBS[2]!, d: OBS[0]! });
    setPixel(img, 7, 4, OBS[5]!); setPixel(img, 6, 6, OBS[5]!);
  } else {
    // a cold-ringed ember pit: dull red coals inside a ring of black stones
    stamp(img, ['.aabaa.', 'aabccba', 'abcddcb', 'abcddcb', 'aabccba', '.aabaa.'], 4, 5, { a: BAS[4]!, b: BAS[2]!, c: LAVA[1]!, d: LAVA[2]! });
    setPixel(img, 7, 8, LAVA[3]!);
  }
  return img;
}
function deco(): TextureDef {
  return tex('t_magma_deco', magmaDeco(1, 'sulfur'), { variants: [magmaDeco(2, 'ash'), magmaDeco(3, 'shard'), magmaDeco(4, 'pit')] });
}

// ================================================================ PROPS

/** A ragged glowing lava vein: polyline of points, colour pixel + glow pixel. */
function vein(c: { img: Img; em: Img }, pts: readonly (readonly [number, number])[], core = true): void {
  for (let k = 0; k < pts.length - 1; k++) {
    const [x0, y0] = pts[k]!, [x1, y1] = pts[k + 1]!;
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n);
      glo(c as never, x, y, core && k % 2 === 0 ? LAVA[5]! : LAVA[4]!, '#ff8a30');
    }
  }
}

function bigCinder(): SpriteSheet {
  return sprite('prop_magma_big', 32, 45, (c) => {
    const { img } = c;
    blob(img, [
      { cx: 16, cy: 30, rx: 13, ry: 13, rz: 10 },
      { cx: 10, cy: 22, rx: 7.5, ry: 14, rz: 8 },
      { cx: 21.5, cy: 18, rx: 6.5, ry: 14.5, rz: 8 },
      { cx: 15, cy: 12, rx: 4.5, ry: 11, rz: 6 },
      { cx: 26, cy: 38, rx: 5, ry: 6, rz: 4 },
      { cx: 5, cy: 39, rx: 5, ry: 5, rz: 4 },
    ], BAS, { seed: 31, noise: 0.18, clump: 3, minIndex: 1, maxIndex: 5, ambient: 0.1, gain: 0.85, dither: 0.25 });
    // glowing fissures
    vein(c, [[15, 3], [14, 8], [16, 13], [14, 18], [16, 24], [15, 30], [17, 36], [16, 41]]);
    vein(c, [[14, 18], [10, 21], [9, 27]], false);
    vein(c, [[16, 24], [21, 26], [23, 31]], false);
    vein(c, [[22, 8], [21, 12], [22, 16]], false);
    // molten crown and a skirt of slag at the foot
    glo(c, 14, 2, LAVA[4]!, '#ffb23a'); glo(c, 16, 2, LAVA[4]!, '#ffb23a'); glo(c, 15, 1, LAVA[5]!, '#ffe58a');
    for (const x of [5, 8, 12, 17, 21, 25]) glo(c, x, 43, LAVA[3]!, '#ff7a28');
    hline(img, 3, 28, 44, LAVA[1]!);
    for (const x of [4, 9, 13, 19, 24, 27]) setPixel(c.em, x, 44, '#b8401c');
    // chips of light on the rock
    for (const [x, y] of [[8, 14], [19, 10], [24, 20], [6, 30]] as const) setPixel(img, x, y, BAS[5]!);
  }, { outline: 'full' });
}

function smallBasalt(): SpriteSheet {
  return sprite('prop_magma_small', 16, 13, (c) => {
    const { img } = c;
    blob(img, [{ cx: 7.5, cy: 8, rx: 6.5, ry: 4.8, rz: 5 }, { cx: 11.5, cy: 9.5, rx: 3.5, ry: 3, rz: 3 }], BAS, { seed: 7, noise: 0.16, minIndex: 1, maxIndex: 5, ambient: 0.12, gain: 0.85, dither: 0 });
    vein(c, [[6, 5], [8, 7], [7, 9], [9, 11]], false);
    glo(c, 11, 8, LAVA[4]!, '#ff9a3a'); glo(c, 12, 9, LAVA[3]!, '#ff7a28');
    hline(img, 4, 12, 12, BAS[1]!);
  }, { outline: 'full' });
}

function cinderBloom(): SpriteSheet {
  return sprite('prop_magma_plant', 16, 24, (c) => {
    const { img } = c;
    // charred stalks (black, ridged) that open into glowing ember-petals
    const stalk = (x0: number, y0: number, lean: number, h: number): void => {
      for (let k = 0; k < h; k++) {
        const x = x0 + Math.round((lean * k) / h * 2), y = y0 - k;
        setPixel(img, x, y, BAS[4]!); setPixel(img, x + 1, y, BAS[2]!); if (k % 3 === 1) setPixel(img, x + 2, y, BAS[1]!);
      }
    };
    stalk(5, 22, -1, 14); stalk(8, 22, 0, 17); stalk(11, 22, 1, 12);
    // petals
    const bloom = (cx: number, cy: number, r: number): void => {
      for (const [dx, dy, k] of [[0, -1, 5], [-1, 0, 4], [1, 0, 4], [0, 0, 5], [-2, 1, 3], [2, 1, 3], [0, 1, 3], [-1, -2, 4], [1, -2, 4]] as const) {
        if (Math.abs(dx) > r || Math.abs(dy) > r + 1) continue;
        glo(c, cx + dx, cy + dy, LAVA[k]!, k > 3 ? '#ffb23a' : '#ff7a28');
      }
    };
    bloom(4, 8, 2); bloom(8, 4, 2); bloom(12, 10, 2);
    // ember seeds drifting off
    glo(c, 2, 4, LAVA[4]!, '#ffb23a'); glo(c, 13, 5, LAVA[3]!, '#ff7a28'); glo(c, 10, 1, LAVA[5]!, '#ffe58a');
    // cinder mound
    stamp(img, ['.aaaabbbbb.', 'aabbbbbbbbb'], 3, 22, { a: CINDER[4]!, b: CINDER[2]! });
    setPixel(img, 6, 23, LAVA[1]!);
  }, { outline: 'full' });
}

function columnCluster(): SpriteSheet {
  return sprite('prop_magma_cluster', 24, 24, ({ img }) => {
    // hexagonal basalt columns: chamfered lit top face, lit left facet, shaded right facet, joint cracks
    const col = (x: number, base: number, w: number, h: number): void => {
      const top = base - h;
      for (let i = 0; i < w; i++) for (let y = top; y <= base; y++) {
        const k = i === 0 ? 5 : i < w - 2 ? 4 : i === w - 1 ? 2 : 3;
        setPixel(img, x + i, y, BAS[y > base - 1 ? 2 : k]!);
      }
      for (let i = 1; i < w - 1; i++) { setPixel(img, x + i, top, BAS[5]!); setPixel(img, x + i, top + 1, BAS[4]!); }
      setPixel(img, x, top, 0); setPixel(img, x + w - 1, top, 0); // chamfer the corners
      for (let y = top + 5; y < base; y += 5) { hline(img, x, x + w - 1, y, BAS[2]!); hline(img, x, x + w - 2, y + 1, BAS[4]!); }
      vline(img, x + w - 1, top + 2, base, BAS[1]!);
    };
    col(1, 21, 6, 12); col(7, 23, 6, 19); col(13, 21, 5, 10); col(17, 23, 6, 15);
    hline(img, 0, 23, 23, CINDER[2]!); hline(img, 2, 22, 22, CINDER[3]!);
    setPixel(img, 9, 11, LAVA[1]!); setPixel(img, 19, 14, LAVA[1]!); setPixel(img, 3, 16, LAVA[1]!);
  }, { outline: 'full' });
}

function slagHeap(): SpriteSheet {
  return sprite('prop_magma_debris', 28, 15, (c) => {
    const { img } = c;
    // charred slag chunks around a melted hull plate; red-hot seams in the clinker
    blob(img, [{ cx: 8, cy: 11, rx: 7.5, ry: 3.8, rz: 4 }, { cx: 21, cy: 11.5, rx: 6, ry: 3.2, rz: 3 }, { cx: 14.5, cy: 12.5, rx: 6, ry: 2.4, rz: 2 }], BAS, { seed: 9, noise: 0.22, clump: 3, minIndex: 1, maxIndex: 5, ambient: 0.1, gain: 0.8, dither: 0.2 });
    // the plate: bent steel sheet standing in the heap, with rivets and a scorch
    for (let k = 0; k < 10; k++) { const x = 8 + k, y = 9 - Math.floor(k * 0.6); setPixel(img, x, y, IRON[5]!); setPixel(img, x, y + 1, IRON[4]!); setPixel(img, x, y + 2, IRON[3]!); setPixel(img, x, y + 3, IRON[1]!); }
    setPixel(img, 10, 8, IRON[1]!); setPixel(img, 14, 6, IRON[1]!); setPixel(img, 13, 7, IRON[0]!); setPixel(img, 14, 7, IRON[0]!);
    vline(img, 4, 3, 9, IRON[3]!); vline(img, 5, 3, 9, IRON[1]!); setPixel(img, 4, 3, IRON[5]!);
    for (const [x, y, k] of [[6, 12, 3], [7, 12, 4], [8, 13, 3], [18, 11, 3], [19, 12, 4], [22, 12, 3], [23, 12, 3], [13, 13, 3], [14, 13, 4]] as const) glo(c, x, y, LAVA[k]!, '#ff7a28');
    glo(c, 21, 9, LAVA[4]!, '#ffb23a');
    hline(img, 1, 26, 14, BAS[1]!);
  }, { outline: 'full' });
}

function lavaBrazier(): SpriteSheet {
  return sprite('prop_magma_light', 14, 28, (c, f) => {
    const { img } = c;
    // basalt pedestal, iron bowl, flame
    shadeCylinder(img, 5, 14, 4, 13, BAS, { minIndex: 1, ambient: 0.3 });
    stamp(img, ['aaaaaa', 'bbbbbb'], 4, 26, { a: BAS[3]!, b: BAS[1]! });
    stamp(img, ['aaaaaaaaaa', '.bbbbbbbb.', '..cccccc..'], 2, 11, { a: IRON[5]!, b: IRON[3]!, c: IRON[1]! });
    setPixel(img, 2, 11, IRON[4]!);
    // flame, three flicker frames; the bowl never changes so the glow mask stays stable under it
    const FL: string[][] = [
      ['...a...', '..abb..', '..bcb..', '.bccdb.', '.bcddb.', 'bccdddb', 'bcdddcb', '.bbccb.'],
      ['....a..', '...abb.', '..bcb..', '.bccdb.', '.bcddb.', 'bccdddb', 'bcdddcb', '.bbccb.'],
      ['..a....', '.bba...', '..bcb..', '.bccdb.', '.bcddb.', 'bccdddb', 'bcdddcb', '.bbccb.'],
    ];
    const rows = FL[f % 3]!;
    const keys: Record<string, [string, string]> = { a: [LAVA[4]!, '#ffb23a'], b: [LAVA[2]!, '#e2470f'], c: [LAVA[3]!, '#ff9a30'], d: [LAVA[5]!, '#ffe58a'] };
    rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const k = keys[row[i]!]; if (k) glo(c, 4 + i, 3 + j, k[0], k[1]); } });
    if (f === 1) glo(c, 11, 2, LAVA[4]!, '#ffb23a');
    if (f === 2) glo(c, 3, 3, LAVA[4]!, '#ffb23a');
  }, { outline: 'full', frames: 3, fps: 6 });
}

export function installMagma(defTex: (id: string, f: () => TextureDef) => void, defSpr: (id: string, f: () => SpriteSheet) => void): void {
  defTex('t_magma_ground', magmaGround);
  defTex('t_magma_ground_alt', magmaGroundAlt);
  defTex('t_magma_path', magmaPath);
  defTex('t_magma_cliff', magmaCliff);
  defTex('t_magma_cliff_top', magmaCliffTop);
  defTex('t_magma_liquid', lavaTile);
  defTex('t_magma_hazard', hotRock);
  defTex('t_magma_deco', deco);
  defSpr('prop_magma_big', bigCinder);
  defSpr('prop_magma_small', smallBasalt);
  defSpr('prop_magma_plant', cinderBloom);
  defSpr('prop_magma_cluster', columnCluster);
  defSpr('prop_magma_debris', slagHeap);
  defSpr('prop_magma_light', lavaBrazier);
}
void getPx; void line; void shadeSphere; void ellipse; void rect; void paint; void interior; void blob;
