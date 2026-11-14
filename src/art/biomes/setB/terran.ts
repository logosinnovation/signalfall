// Terran (Halcyon-like): green and gold, clear water, mossy cliffs. Ground, cliffs and water reuse the existing
// t_terran_* art (copied under the scheme ids); the rest of the scheme matches it (same grass field and ramps).

import type { SpriteSheet, TextureDef } from '../../../contracts/art';
import {
  T, mk, GRASS_T, GOLD, SAND, DIRT, ground, paint, wp, nz, spots, ip, istamp, spr, glo, emp, blob, pole, tex, aliasTexture,
  createImage, setPixel, hash2, stamp, rect, hline, vline, line, type Img, type Color,
} from './kit';

const MEADOW = mk(['#3f5a24', '#5f7c2c', '#86973a', '#b0aa4c', '#d4c468', '#eee096'] as const);
const CHAR = mk(['#120e10', '#211815', '#34251d', '#4c362a', '#68493a', '#86624c'] as const);
const EMBER = mk(['#6a1a0c', '#b02e10', '#f0601c', '#ff9a30', '#ffd060', '#fff0b0'] as const);
const BARK = mk(['#2a1a12', '#432a1c', '#5e3d27', '#7e5535', '#a07446', '#c29a64'] as const);
const FIR = mk(['#0f2c22', '#16432e', '#1f5c38', '#2e7a42', '#47984c', '#78bd60'] as const);
const LICHEN = mk(['#4a5a2a', '#6e8034', '#92a448', '#b8c862', '#dce48c'] as const);
const STONE = mk(['#2f2a38', '#4a4250', '#6c6068', '#8d7f82', '#aea094', '#cfc2b0'] as const);

const SEED = 801; // the t_terran_grass field, so family members edge-match
const grassBase = (vseed: number): Img =>
  ground({ r: GRASS_T, seed: SEED, vseed, mid: 2.5, amp: 0.6, cell: 8, oct: 2, relief: 0.38, vamp: 0.4, speck: 0.03, glint: 0.025 });

function fallbackGrass(): TextureDef {
  return tex('t_terran_ground', grassBase(1), { variants: [grassBase(2), grassBase(3), grassBase(4)] });
}

// ---------------------------------------------------------------- textures

const terranGround = (): TextureDef => aliasTexture('t_terran_grass', 't_terran_ground', fallbackGrass);
const painted = (r: readonly Color[], seed: number): Img => { const img = createImage(T, T); paint(img, r, (x, y) => 2.4 + (nz(x, y, seed, 8) - 0.5) * 2, 0.4); return img; };
const terranCliff = (): TextureDef => aliasTexture('t_terran_rock', 't_terran_cliff', () => tex('t_terran_cliff', painted(STONE, 850)));
const terranCliffTop = (): TextureDef => aliasTexture('t_terran_rock_top', 't_terran_cliff_top', () => tex('t_terran_cliff_top', ground({ r: STONE, seed: 860, mid: 3.1, amp: 0.4 })));
const terranLiquid = (): TextureDef => aliasTexture('t_terran_water', 't_terran_liquid', () => tex('t_terran_liquid', painted(mk(['#0c3c5e', '#13587f', '#1c7aa0', '#35a0bd', '#74c6d2', '#c2ecee'] as const), 870)));

function meadowGround(): TextureDef {
  const mk2 = (vseed: number, kind: 'plain' | 'seeds' | 'tuft' | 'stones'): Img => {
    const img = ground({ r: MEADOW, seed: SEED, vseed, mid: 2.5, amp: 0.55, cell: 8, oct: 2, relief: 0.3, vamp: 0.4, speck: 0.035, glint: 0.03 });
    if (kind === 'seeds') for (const [x, y] of spots(vseed, 4, 3, 4)) { ip(img, x, y, GOLD[4]!); ip(img, x, y + 1, GOLD[2]!); ip(img, x, y - 1, GOLD[5]!); }
    if (kind === 'tuft') for (const [x, y] of spots(vseed + 4, 2, 4, 6)) istamp(img, ['a.a', 'bab', '.b.'], x - 1, y - 1, { a: GRASS_T[4]!, b: GRASS_T[2]! });
    if (kind === 'stones') { istamp(img, ['ab', 'bc'], 4, 6, { a: STONE[4]!, b: STONE[3]!, c: STONE[1]! }); istamp(img, ['ab', 'bc'], 10, 10, { a: STONE[4]!, b: STONE[3]!, c: STONE[1]! }); }
    return img;
  };
  return tex('t_terran_ground_alt', mk2(1, 'plain'), { variants: [mk2(2, 'plain'), mk2(3, 'seeds'), mk2(4, 'tuft'), mk2(5, 'stones')] });
}

function terranPath(): TextureDef {
  const mk2 = (vseed: number, kind: 'plain' | 'pebbles' | 'ruts' | 'grass'): Img => {
    const img = ground({ r: DIRT, seed: 840, vseed, mid: 3.0, amp: 0.4, cell: 8, oct: 2, relief: 0.25, vamp: 0.3, speck: 0.04, glint: 0.03 });
    if (kind === 'pebbles') { istamp(img, ['la.', 'amd', '.dd'], 4, 5, { l: DIRT[5]!, a: DIRT[4]!, m: DIRT[3]!, d: DIRT[1]! }); istamp(img, ['am', 'md'], 10, 10, { a: DIRT[4]!, m: DIRT[3]!, d: DIRT[1]! }); }
    if (kind === 'ruts') for (let k = 0; k < 10; k++) { ip(img, 3 + k, 5, DIRT[1]!); ip(img, 3 + k, 6, DIRT[4]!); ip(img, 3 + k, 11, DIRT[1]!); ip(img, 3 + k, 12, DIRT[4]!); }
    if (kind === 'grass') for (const [x, y] of [[4, 9], [10, 5]] as const) istamp(img, ['a.a', 'bab'], x - 1, y - 1, { a: GRASS_T[4]!, b: GRASS_T[2]! });
    return img;
  };
  return tex('t_terran_path', mk2(1, 'plain'), { variants: [mk2(2, 'plain'), mk2(3, 'pebbles'), mk2(4, 'ruts'), mk2(5, 'grass')] });
}

function terranHazard(): TextureDef {
  const img = createImage(T, T);
  paint(img, CHAR, (x, y) => 2.0 + (nz(x, y, 4801, 8) - 0.5) * 1.2, 0.3);
  const em = createImage(T, T);
  const put = (x: number, y: number, c: Color, g?: Color): void => { wp(img, x, y, c); if (g !== undefined) setPixel(em, ((x % T) + T) % T, ((y % T) + T) % T, g); };
  // scorched ground split by glowing embers: wrapped crack strokes with a lit core
  const strokes: [number, number][][] = [
    [[0, 4], [3, 5], [5, 8], [9, 9], [12, 12], [16, 12]],
    [[7, 0], [8, 3], [10, 5]],
    [[2, 15], [4, 12], [3, 9]],
    [[12, 6], [14, 7], [16, 6]],
  ];
  for (const seg of strokes) for (let i = 0; i + 1 < seg.length; i++) {
    const [x0, y0] = seg[i]!, [x1, y1] = seg[i + 1]!;
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let k = 0; k <= n; k++) {
      const x = Math.round(x0 + ((x1 - x0) * k) / n), y = Math.round(y0 + ((y1 - y0) * k) / n);
      put(x, y + 1, CHAR[0]!); put(x, y - 1, CHAR[4]!);
      put(x, y, hash2(x, y, 4802) > 0.5 ? EMBER[3]! : EMBER[2]!, EMBER[2]!);
    }
  }
  // a few bright embers and ash flecks
  for (const [x, y] of [[5, 8], [10, 5], [3, 9], [12, 12], [8, 3]] as const) put(x, y, EMBER[4]!, EMBER[3]!);
  for (const [x, y] of spots(4803, 9, 1, 3)) { const c = (img.data[(y * T + x) * 4 + 3]! > 0) ? CHAR[5]! : CHAR[4]!; if (em.data[(y * T + x) * 4 + 3] === 0) wp(img, x, y, c); }
  return tex('t_terran_hazard', img, { emissive: em });
}

function terranDeco(): TextureDef {
  const mk2 = (vseed: number, kind: 'blooms' | 'clover' | 'shrooms' | 'dandelion'): Img => {
    const img = grassBase(vseed + 10);
    if (kind === 'blooms') {
      for (const [x, y, c, hi] of [[4, 5, '#ff8fc8', '#ffd0ea'], [9, 4, '#ffffff', '#ffffff'], [6, 10, '#b894ff', '#e2d2ff'], [11, 9, '#ffd45c', '#fff0b0'], [3, 11, '#ffd45c', '#fff0b0']] as const) {
        ip(img, x, y, hi); ip(img, x - 1, y, c); ip(img, x + 1, y, c); ip(img, x, y - 1, c); ip(img, x, y + 1, GRASS_T[1]!);
      }
    } else if (kind === 'clover') {
      for (const [x, y] of [[4, 5], [10, 9], [6, 12], [11, 4]] as const) istamp(img, ['.a.', 'aba', '.a.'], x - 1, y - 1, { a: GRASS_T[4]!, b: GRASS_T[2]! });
      ip(img, 4, 5, '#ffffff');
    } else if (kind === 'shrooms') {
      for (const [x, y] of [[5, 8], [10, 6]] as const) istamp(img, ['.aa.', 'abbc', '..d.'], x - 1, y - 1, { a: '#ff7a5c', b: '#e8523c', c: '#a82c30', d: '#f0e8d2' });
      ip(img, 5, 7, '#ffffff'); ip(img, 10, 5, '#ffffff');
    } else {
      for (const [x, y] of [[5, 6], [10, 10]] as const) { ip(img, x, y, '#fff6c8'); ip(img, x, y - 1, '#ffd45c'); ip(img, x - 1, y, '#ffd45c'); ip(img, x + 1, y, '#ffd45c'); ip(img, x, y + 1, GRASS_T[1]!); ip(img, x, y + 2, GRASS_T[1]!); }
    }
    return img;
  };
  return tex('t_terran_deco', mk2(1, 'blooms'), { variants: [mk2(2, 'clover'), mk2(3, 'shrooms'), mk2(4, 'dandelion'), mk2(5, 'blooms')] });
}

// ---------------------------------------------------------------- props

function bigFir(): SpriteSheet {
  return spr('prop_terran_big', 28, 46, ({ img }) => {
    // trunk and root flare
    pole(img, 12, 34, 43, 4, BARK, 1);
    stamp(img, ['aabbbbaa', 'abcccccb'], 10, 42, { a: BARK[3]!, b: BARK[2]!, c: BARK[1]! });
    // four tiers of needles, wide at the bottom: each tier a blob so it shades as one mass
    const tiers: [number, number, number, number][] = [[14, 33, 12.5, 6.5], [14, 26, 10.5, 6], [14, 19, 8.5, 5.5], [14, 12, 6, 5]];
    for (const [cx, cy, rx, ry] of tiers) blob(img, [{ cx, cy, rx, ry, rz: ry + 2 }], FIR, { seed: 3 + cy, noise: 0.3, clump: 3, minIndex: 1, maxIndex: 5, ambient: 0.1, gain: 0.9, dither: 0.25 });
    blob(img, [{ cx: 14, cy: 5.5, rx: 3.5, ry: 4.8, rz: 4 }], FIR, { seed: 9, noise: 0.2, minIndex: 1, maxIndex: 5, ambient: 0.1, dither: 0 });
    // shadow under each tier, lit tips on the left
    for (const [cx, cy, rx, ry] of tiers) { hline(img, Math.round(cx - rx * 0.7), Math.round(cx + rx * 0.7), Math.round(cy + ry) - 1, FIR[0]!); setPixel(img, Math.round(cx - rx) + 1, Math.round(cy + 2), FIR[5]!); }
    // a few cones
    for (const [x, y] of [[8, 30], [19, 24], [11, 17]] as const) { setPixel(img, x, y, BARK[4]!); setPixel(img, x, y + 1, BARK[2]!); }
  });
}

function smallStone(): SpriteSheet {
  return spr('prop_terran_small', 14, 11, ({ img }) => {
    blob(img, [{ cx: 6.5, cy: 6.5, rx: 6, ry: 4.3, rz: 5 }, { cx: 10, cy: 7.8, rx: 3.3, ry: 2.8, rz: 3 }], STONE, { seed: 21, noise: 0.1, minIndex: 1, maxIndex: 5, ambient: 0.16, gain: 0.8, dither: 0 });
    // lichen patches and a grass tuft at the foot
    for (const [x, y, c] of [[3, 4, LICHEN[3]!], [4, 4, LICHEN[2]!], [4, 5, LICHEN[1]!], [8, 3, LICHEN[3]!], [9, 4, LICHEN[2]!], [7, 6, LICHEN[2]!]] as [number, number, Color][]) setPixel(img, x, y, c);
    setPixel(img, 3, 3, LICHEN[4]!);
    stamp(img, ['a.a.b', 'bab.a', '.bab.'], 1, 8, { a: GRASS_T[4]!, b: GRASS_T[2]! });
  });
}

function plantFlowers(): SpriteSheet {
  return spr('prop_terran_plant', 16, 16, ({ img }) => {
    // fern fronds and wild stalks with gold seed heads and blue flowers
    const fr = (x0: number, dx: number, len: number): void => {
      for (let s = 0; s <= len; s++) {
        const t = s / len, x = Math.round(x0 + dx * s), y = Math.round(14 - s * 0.9 + 3 * t * t);
        setPixel(img, x, y, GRASS_T[3]!);
        const L = s > len - 2 || s < 2 ? 1 : 2;
        for (let k = 1; k <= L; k++) setPixel(img, x, y + k, k === L ? GRASS_T[1]! : GRASS_T[2]!);
        if (s % 2 === 0) setPixel(img, x, y - 1, GRASS_T[5]!);
      }
    };
    fr(7, -0.9, 7); fr(8, 0.9, 7); fr(7, -0.35, 8); fr(8, 0.35, 8);
    const stalk = (x: number, h: number, c1: Color, c2: Color): void => {
      vline(img, x, 14 - h, 13, GRASS_T[2]!);
      stamp(img, ['.a.', 'aba', '.a.'], x - 1, 13 - h - 2, { a: c1, b: c2 });
    };
    stalk(4, 9, '#9ab4ff', '#fff6c8'); stalk(11, 10, '#ffd45c', '#fff6c8'); stalk(8, 11, '#ff9ad0', '#ffffff');
    hline(img, 4, 11, 14, GRASS_T[0]!);
  });
}

function clusterReeds(): SpriteSheet {
  return spr('prop_terran_cluster', 20, 20, ({ img }) => {
    // reed stems with brown cattail spikes and gold-tipped grass
    const stem = (x: number, h: number, lean: number, spike: boolean): void => {
      for (let k = 0; k < h; k++) {
        const x1 = Math.round(x + lean * (k / h)), y = 18 - k;
        setPixel(img, x1, y, k > h - 3 && !spike ? GOLD[4]! : GRASS_T[3]!); setPixel(img, x1 + 1, y, GRASS_T[1]!);
        if (k === h - 1 && spike) { stamp(img, ['a', 'b', 'b', 'c'], x1, y - 1, { a: BARK[4]!, b: BARK[3]!, c: BARK[1]! }); setPixel(img, x1, y - 2, GRASS_T[4]!); }
      }
    };
    stem(3, 9, -1, false); stem(6, 15, -1, true); stem(9, 12, 0, false); stem(12, 16, 1, true); stem(15, 10, 1.5, false); stem(10, 8, 2, true);
    blob(img, [{ cx: 10, cy: 17, rx: 9, ry: 2.4 }], GRASS_T, { seed: 17, noise: 0.35, minIndex: 1, maxIndex: 4, ambient: 0.3 });
  });
}

function debrisLogs(): SpriteSheet {
  return spr('prop_terran_debris', 24, 14, ({ img }) => {
    // a small stack of split logs with the cut ends toward the viewer, and a chopping stump
    const logEnd = (cx: number, cy: number, r: number): void => {
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
        const d = Math.hypot(x + 0.2, y + 0.2);
        if (d > r + 0.3) continue;
        const ring = Math.round(d) % 2 === 0;
        setPixel(img, cx + x, cy + y, d > r - 0.6 ? BARK[2]! : ring ? BARK[5]! : BARK[4]!);
      }
      setPixel(img, cx, cy, BARK[3]!);
    };
    // body of the bottom logs (side view, lit on top)
    for (let x = 2; x < 15; x++) for (let y = 8; y < 13; y++) setPixel(img, x, y, y === 8 ? BARK[4]! : y < 11 ? BARK[3]! : BARK[1]!);
    for (const x of [5, 9, 12]) { setPixel(img, x, 9, BARK[1]!); setPixel(img, x + 1, 10, BARK[2]!); }
    for (let x = 4; x < 14; x++) for (let y = 4; y < 8; y++) setPixel(img, x, y, y === 4 ? BARK[5]! : y < 6 ? BARK[4]! : BARK[3]!);
    logEnd(3, 10, 2); logEnd(5, 5, 2);
    // stump
    for (let y = 6; y < 13; y++) for (let x = 16; x < 22; x++) setPixel(img, x, y, x < 18 ? BARK[4]! : x < 20 ? BARK[3]! : BARK[1]!);
    for (let x = 16; x < 22; x++) { setPixel(img, x, 5, BARK[5]!); setPixel(img, x, 6, BARK[4]!); }
    stamp(img, ['bbbbbb', 'bcdcdb', 'bbbbbb'], 16, 4, { b: BARK[5]!, c: BARK[3]!, d: BARK[4]! });
    // wood chips and moss
    for (const [x, y] of [[14, 13], [15, 12], [23, 12]] as const) setPixel(img, x, y, BARK[5]!);
    stamp(img, ['mm', 'mn'], 9, 3, { m: GRASS_T[3]!, n: GRASS_T[2]! });
    hline(img, 2, 22, 13, BARK[0]!);
  });
}

function lightLantern(): SpriteSheet {
  return spr('prop_terran_light', 12, 32, ({ img, em }, f) => {
    // wooden post with a cross-arm and a hanging lantern
    pole(img, 3, 6, 30, 3, BARK, 1);
    stamp(img, ['aaaaa', 'abbbc'], 1, 29, { a: BARK[4]!, b: BARK[3]!, c: BARK[1]! });
    stamp(img, ['aaaaaaaaaa', 'bbbbbbbbbc'], 1, 4, { a: BARK[5]!, b: BARK[3]!, c: BARK[1]! });
    line(img, 4, 7, 2, 5, BARK[2]!); line(img, 4, 7, 6, 5, BARK[2]!);
    // hanging lantern: frame, glass and flame
    vline(img, 8, 6, 8, BARK[1]!);
    rect(img, 6, 9, 5, 7, BARK[1]!);
    hline(img, 6, 10, 9, BARK[4]!); hline(img, 6, 10, 15, BARK[0]!);
    for (let y = 10; y <= 14; y++) for (let x = 7; x <= 9; x++) glo({ img, em }, x, y, y < 12 ? '#ffe2a8' : '#ffb85c', f ? '#ffc870' : '#ffb85c');
    glo({ img, em }, 8, 11 + f, '#fff4d0', '#ffe2a8');
    setPixel(img, 10, 10, '#ffb85c'); setPixel(em, 10, 11, '#d9822b');
  }, { frames: 2, fps: 2 });
}

export function installTerran(defT: (id: string, f: () => TextureDef) => void, defS: (id: string, f: () => SpriteSheet) => void): void {
  defT('t_terran_ground', terranGround);
  defT('t_terran_ground_alt', meadowGround);
  defT('t_terran_path', terranPath);
  defT('t_terran_cliff', terranCliff);
  defT('t_terran_cliff_top', terranCliffTop);
  defT('t_terran_liquid', terranLiquid);
  defT('t_terran_hazard', terranHazard);
  defT('t_terran_deco', terranDeco);
  defS('prop_terran_big', bigFir);
  defS('prop_terran_small', smallStone);
  defS('prop_terran_plant', plantFlowers);
  defS('prop_terran_cluster', clusterReeds);
  defS('prop_terran_debris', debrisLogs);
  defS('prop_terran_light', lightLantern);
}

void SAND; void emp; void blob;
