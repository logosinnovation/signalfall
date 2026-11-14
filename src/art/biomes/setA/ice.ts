// ICE biome (set A): lilac-shadowed snow, packed blue ice, deep cold water, glowing cold vents.
// Textures t_ice_* and props prop_ice_*; see CATALOG_biomes_A.md. (t_ice and t_snow are older shared tiles; these are new ids.)

import type { SpriteSheet, TextureDef } from '../../../contracts/art';
import { setPixel, getPixel as getPx, hash2, hline, vline, line, stamp, shadeSphere, shadeBox, rect, createImage } from '../../lib/index';
import {
  T, paint, wp, interior, maskOf, tex, mkr, rippleGround, nz, wrapN, sprite, glo, blob, prism, type Img,
} from './kit';

const SNOW = mkr(['#7d82bc', '#9ea6d6', '#bdc8e8', '#d8e3f4', '#ecf3fb', '#fafdff'] as const);
const PACK = mkr(['#35508a', '#4f78ae', '#76a4cc', '#9fc8e0', '#c6e4f2', '#eaf8fe'] as const);
const LILAC = mkr(['#262a4c', '#3b4172', '#555c92', '#7479b4', '#9a9cd0', '#c4c4e8'] as const);
const DEEP = mkr(['#0e1a48', '#17306c', '#235a96', '#3a8ac0', '#69b8dc', '#b6e6f2'] as const);
const STEEL = mkr(['#2c3350', '#475170', '#6b7694', '#929fb8', '#bccade', '#e4ecf6'] as const);
const TWIG = mkr(['#2a2238', '#443650', '#64506e', '#8a7690', '#b09ab4', '#d2c2d6'] as const);
const GLOWC = mkr(['#0f5f7a', '#1aa0c0', '#5adcf2', '#9af4ff', '#d6fcff', '#ffffff'] as const);

// ---------------------------------------------------------------- ground (snow)

const SNOW_SEED = 1301;
function snowBase(vseed: number, mid: number): Img {
  return rippleGround({ r: SNOW, seed: SNOW_SEED, vseed, mid, amp: 0.3, kx: 0, ky: 0, wave: 0, warp: 3, bump: 2.2, relief: 0.8, gain: 1.1, vamp: 0.2, speck: 0.0, glint: 0.02, dither: 0 });
}
function snowTile(v: number, kind: 'plain' | 'tracks' | 'pebbles' | 'glint', mid = 3.0): Img {
  const img = snowBase(v, mid);
  if (kind === 'tracks') {
    for (const [x, y] of [[4, 3], [8, 6], [4, 9], [8, 12]] as const) stamp(img, ['aa', 'ab', 'cc'], x, y, { a: SNOW[1]!, b: SNOW[2]!, c: SNOW[5]! });
  } else if (kind === 'pebbles') {
    stamp(img, ['.ab.', 'abcd', '.dd.'], 5, 6, { a: LILAC[5]!, b: LILAC[4]!, c: LILAC[3]!, d: LILAC[1]! });
    stamp(img, ['ab', 'cc'], 11, 10, { a: LILAC[4]!, b: LILAC[3]!, c: LILAC[1]! });
    setPixel(img, 4, 8, SNOW[1]!); setPixel(img, 9, 9, SNOW[1]!);
  } else if (kind === 'glint') {
    for (const [x, y] of [[4, 4], [11, 6], [7, 11], [13, 12]] as const) { setPixel(img, x, y, SNOW[5]!); setPixel(img, x - 1, y, SNOW[4]!); setPixel(img, x + 1, y, SNOW[4]!); setPixel(img, x, y - 1, SNOW[4]!); setPixel(img, x, y + 1, SNOW[4]!); }
  }
  return img;
}
function iceGround(): TextureDef {
  return tex('t_ice_ground', snowTile(1, 'plain'), { variants: [snowTile(2, 'plain'), snowTile(3, 'tracks'), snowTile(4, 'plain'), snowTile(5, 'glint'), snowTile(6, 'pebbles')] });
}
function iceGroundAlt(): TextureDef {
  // wind-scoured rime crust: same snow field, one step bluer and shadowed
  const mk = (v: number, k: 'plain' | 'flakes'): Img => {
    const img = rippleGround({ r: SNOW, seed: SNOW_SEED, vseed: v, mid: 2.4, amp: 0.45, kx: 0, ky: 0, wave: 0, bump: 3.2, relief: 0.9, gain: 2.2, vamp: 0.2, glint: 0.02, dither: 0.2 });
    if (k === 'flakes') for (const [x, y] of [[4, 5], [10, 4], [7, 10], [12, 12]] as const) {
      setPixel(img, x, y, SNOW[5]!); setPixel(img, x - 1, y - 1, SNOW[4]!); setPixel(img, x + 1, y - 1, SNOW[4]!); setPixel(img, x - 1, y + 1, SNOW[4]!); setPixel(img, x + 1, y + 1, SNOW[4]!);
    }
    return img;
  };
  return tex('t_ice_ground_alt', mk(1, 'plain'), { variants: [mk(2, 'flakes'), mk(3, 'plain'), mk(4, 'flakes')] });
}

// ---------------------------------------------------------------- path (ice-slab pavers)

function slabTile(v: number, kind: 'plain' | 'crack' | 'snow'): Img {
  const img = createImage(T, T);
  // two rows of staggered slabs, 8 wide x 8 tall each (row 2 shifted by 4), mortar is frosty lilac
  const rows = [{ y: 0, off: 0 }, { y: 8, off: 4 }];
  for (const { y: y0, off } of rows) for (let k = 0; k < 2; k++) {
    const x0 = off + k * 8;
    const tone = 2.3 + hash2(k, y0, 1330) * 1.1;
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      let t = tone;
      if (j === 0 || i === 0) t += 1.2; // lit top / left
      if (j === 7 || i === 7) t = 0.6; // mortar line
      else if (j === 6 || i === 6) t -= 0.7; // shaded lower-right bevel
      t += (nz(x0 + i, y0 + j, 1331, 4, 2) - 0.5) * 0.7;
      const rr = hash2(x0 + i, y0 + j, 1332);
      if (rr < 0.03) t -= 0.8;
      wp(img, x0 + i, y0 + j, PACK[Math.max(0, Math.min(5, Math.floor(t)))]!);
    }
    wp(img, x0, y0, PACK[5]!); // corner glint
  }
  if (kind === 'crack') for (let k = 0; k < 6; k++) { setPixel(img, 3 + k, 2 + Math.floor(k * 0.7), PACK[0]!); setPixel(img, 3 + k, 3 + Math.floor(k * 0.7), PACK[5]!); }
  if (kind === 'snow') for (const [x, y] of [[9, 9], [10, 9], [11, 9], [10, 10], [9, 10], [2, 2], [3, 2]] as const) setPixel(img, x, y, SNOW[4]!);
  return img;
}
function icePath(): TextureDef {
  return tex('t_ice_path', slabTile(1, 'plain'), { variants: [slabTile(2, 'plain'), slabTile(3, 'crack'), slabTile(4, 'snow')] });
}

// ---------------------------------------------------------------- cliff (glacier face, repeats vertically)

const CLIFF_SEED = 1340;
function glacier(v: number, kind: 'plain' | 'crack' | 'stone' | 'icicle'): Img {
  const img = createImage(T, T);
  paint(img, PACK, (x, y) => {
    // vertical streaks (column tone, constant in y so it repeats up any wall) plus slow horizontal strata
    const streak = nz(x, 0, CLIFF_SEED, 2, 1) * 1.0;
    const strata = Math.sin(((y * 2) / 16) * Math.PI * 2 + nz(x, y, CLIFF_SEED + 1, 8, 2) * 2.4) * 0.35;
    return 1.9 + streak + strata + (nz(x, y, v + 50, 8, 2) - 0.5) * 0.35 * interior(x, y);
  }, 0.3);
  // lilac sediment bands at fixed rows (same in every variant)
  for (const y of [5, 13]) for (let x = 0; x < T; x++) {
    const c = hash2(x, y, 1345) > 0.35 ? LILAC[3]! : LILAC[2]!;
    setPixel(img, x, y, c); if (hash2(x, y + 1, 1345) > 0.5) setPixel(img, x, y + 1, LILAC[1]!);
  }
  // glassy highlights: short vertical glints at fixed columns
  for (const [x, y, L] of [[3, 7, 3], [9, 1, 3], [13, 9, 2], [6, 14, 2]] as const) for (let j = 0; j < L; j++) setPixel(img, x, y + j, j === 0 ? PACK[5]! : PACK[4]!);
  if (kind === 'crack') for (let k = 0; k < 9; k++) { const x = 7 + (k % 4 === 3 ? 1 : 0) - (k > 6 ? 1 : 0); setPixel(img, x, 3 + k, PACK[0]!); setPixel(img, x + 1, 3 + k, PACK[5]!); }
  if (kind === 'stone') stamp(img, ['.ab.', 'abcd', 'bccd', '.dd.'], 6, 7, { a: LILAC[4]!, b: LILAC[3]!, c: LILAC[2]!, d: LILAC[0]! });
  if (kind === 'icicle') for (const [x, L] of [[4, 4], [8, 6], [11, 3]] as const) for (let j = 0; j < L; j++) { setPixel(img, x, 6 + j, j === L - 1 ? PACK[5]! : PACK[4]!); if (j < L - 2) setPixel(img, x + 1, 6 + j, PACK[1]!); }
  return img;
}
function iceCliff(): TextureDef {
  return tex('t_ice_cliff', glacier(1, 'plain'), { variants: [glacier(2, 'plain'), glacier(3, 'crack'), glacier(4, 'stone'), glacier(5, 'icicle')] });
}
function iceCliffTop(): TextureDef {
  const mk = (v: number, k: 'plain' | 'rock' | 'ice'): Img => {
    const img = rippleGround({ r: SNOW, seed: 1350, vseed: v, mid: 3.4, amp: 0.3, kx: 0, ky: 0, wave: 0, warp: 3, bump: 2.2, relief: 0.8, gain: 1.25, vamp: 0.2, glint: 0.02, dither: 0.2 });
    if (k === 'rock') stamp(img, ['.ab.', 'abcd', '.dd.'], 6, 6, { a: LILAC[5]!, b: LILAC[4]!, c: LILAC[3]!, d: LILAC[1]! });
    if (k === 'ice') for (let y = 4; y < 12; y++) for (let x = 3; x < 13; x++) if (Math.hypot((x - 8) / 1.4, y - 8) + (nz(x, y, 1351, 4, 2) - 0.5) * 2.4 < 2.7) setPixel(img, x, y, (x + y) % 5 === 0 ? PACK[5]! : PACK[4]!);
    return img;
  };
  return tex('t_ice_cliff_top', mk(1, 'plain'), { variants: [mk(2, 'plain'), mk(3, 'rock'), mk(4, 'ice')] });
}

// ---------------------------------------------------------------- liquid (icy water with drifting floes)

function iceWaterFrame(f: number): Img {
  const img = createImage(T, T);
  paint(img, DEEP, (x, y) => {
    const warp = nz(x, y, 1360, 8, 2) * 3.2;
    const w = Math.sin(((2 * y - x - f * 4) / 16) * Math.PI * 2 + warp);
    let v = 1.7 + nz(x, y, 1361, 8, 2) * 0.9 + w * 0.22;
    if (w > 0.86 && nz(x, y, 1362, 4, 2) > 0.5) v += 1.3;
    return v;
  }, 0.4);
  // floes drift 4 px per frame to the right (wrapping), so the 4-frame loop closes
  const floes: [number, number, number, number][] = [[3, 4, 7, 3], [11, 12, 3, 2]];
  for (const [fx, fy, fw, fh] of floes) {
    const ox = fx + f * 4;
    for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) {
      const edge = i === 0 || i === fw - 1 || j === 0 || j === fh - 1;
      if ((i === 0 || i === fw - 1) && (j === 0 || j === fh - 1)) continue;
      const c = j === 0 ? PACK[5]! : i === 0 ? PACK[4]! : edge ? PACK[2]! : j === fh - 1 ? PACK[2]! : PACK[4]!;
      wp(img, ox + i, fy + j, c);
    }
    wp(img, ox + 1, fy + fh, DEEP[0]!); wp(img, ox + 2, fy + fh, DEEP[0]!); wp(img, ox + 3, fy + fh, DEEP[1]!);
  }
  return img;
}
function iceLiquid(): TextureDef {
  const frames = [0, 1, 2, 3].map(iceWaterFrame);
  return tex('t_ice_liquid', frames[0]!, { frames, fps: 3 });
}

// ---------------------------------------------------------------- hazard (cold vent field)

function coldVent(): TextureDef {
  const img = createImage(T, T);
  const em = createImage(T, T);
  paint(img, LILAC, (x, y) => 1.5 + (nz(x, y, 1370, 8, 2) - 0.5) * 1.5 + (nz(x, y, 1371, 4, 2) - 0.5) * 0.6, 0.3);
  // rime ring: frost thrown out around the vent
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const d = Math.hypot(x - 7.5, y - 7.5) + (nz(x, y, 1372, 4, 2) - 0.5) * 3;
    if (d < 7.2 && d > 3.6) setPixel(img, x, y, d < 5.4 ? SNOW[3]! : (x + y) % 2 ? SNOW[2]! : LILAC[3]!);
  }
  // the vent: dark throat, bright glowing core, ice teeth around the lip
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const d = Math.hypot((x - 7.5) / 1.15, y - 7.5);
    if (d < 3.4) {
      const c = d < 1.2 ? GLOWC[5]! : d < 2.2 ? GLOWC[3]! : GLOWC[1]!;
      setPixel(img, x, y, c); setPixel(em, x, y, c);
    } else if (d < 4.3) setPixel(img, x, y, x + y < 14 ? PACK[5]! : PACK[1]!);
  }
  // cracks reaching out, glowing and dim at their ends (wrapped across the tile border)
  const cracks: [number, number, number, number][] = [[10, 6, 1, -1], [5, 9, -1, 1], [9, 10, 1, 1], [6, 5, -1, -1]];
  for (const [x0, y0, dx, dy] of cracks) {
    for (let k = 0; k < 6; k++) {
      const x = x0 + dx * k + (k % 3 === 2 ? dx : 0), y = y0 + dy * k;
      wp(img, x, y, k < 3 ? GLOWC[3]! : GLOWC[1]!); wp(em, x, y, k < 3 ? GLOWC[3]! : GLOWC[1]!);
      wp(img, x + 1, y, LILAC[0]!);
    }
  }
  for (const [x, y] of [[2, 2], [13, 3], [3, 13], [13, 13]] as const) { setPixel(img, x, y, SNOW[5]!); setPixel(img, x + 1, y, SNOW[3]!); }
  const mask = maskOf(T, T, (x, y) => ((em.data[(y * T + x) * 4 + 3] ?? 0) > 0 ? '#8ef0ff' : 0));
  return tex('t_ice_hazard', img, { emissive: mask });
}

// ---------------------------------------------------------------- deco (frost features on snow)

function frostDeco(v: number, kind: 'shards' | 'flower' | 'buried' | 'drift'): Img {
  const img = snowBase(v + 30, 3.0);
  if (kind === 'shards') {
    for (const [x, base, h, w] of [[4, 11, 5, 3], [7, 12, 7, 3], [10, 11, 4, 3]] as const) prism(img, x, base, w, h, PACK, 2, 0.5);
    setPixel(img, 7, 6, PACK[5]!);
    hline(img, 3, 12, 12, SNOW[1]!);
  } else if (kind === 'flower') {
    // a six-armed frost flower
    const c: [number, number][] = [[8, 8], [8, 5], [8, 11], [5, 8], [11, 8], [6, 6], [10, 6], [6, 10], [10, 10]];
    for (const [x, y] of c) setPixel(img, x, y, SNOW[5]!);
    for (const [x, y] of [[8, 6], [8, 7], [8, 9], [8, 10], [6, 8], [7, 8], [9, 8], [10, 8]] as const) setPixel(img, x, y, PACK[4]!);
    setPixel(img, 8, 8, PACK[2]!);
  } else if (kind === 'buried') {
    stamp(img, ['..aab..', '.abbcc.', 'abbcccd', 'bcccddd'], 4, 7, { a: LILAC[5]!, b: LILAC[4]!, c: LILAC[3]!, d: LILAC[1]! });
    for (let x = 3; x < 12; x++) setPixel(img, x, 11, SNOW[5]!);
    hline(img, 4, 11, 12, SNOW[2]!);
  } else {
    // wind-sculpted drift ridge
    for (let x = 2; x < 14; x++) { const y = 7 + Math.round(Math.sin(x * 0.5) * 1.5); setPixel(img, x, y, SNOW[5]!); setPixel(img, x, y + 1, SNOW[4]!); setPixel(img, x, y + 2, SNOW[1]!); }
  }
  return img;
}
function iceDeco(): TextureDef {
  return tex('t_ice_deco', frostDeco(1, 'shards'), { variants: [frostDeco(2, 'flower'), frostDeco(3, 'buried'), frostDeco(4, 'drift')] });
}

// ================================================================ PROPS

function bigSpire(): SpriteSheet {
  return sprite('prop_ice_big', 32, 46, (c) => {
    const { img } = c;
    // snow drift base first, crystals rise out of it
    blob(img, [{ cx: 16, cy: 42, rx: 15, ry: 3.6, rz: 3 }], SNOW, { seed: 5, noise: 0.1, minIndex: 1, maxIndex: 5, ambient: 0.3, gain: 0.9, dither: 0 });
    // back crystals, then the big spire, then front crystals
    prism(img, 4, 41, 7, 18, PACK, 4, 0.3);
    prism(img, 22, 41, 8, 22, PACK, 4, 0.5);
    prism(img, 11, 42, 11, 40, PACK, 7, 0.4);
    prism(img, 16, 42, 6, 16, PACK, 3, 0.4);
    // lilac sediment bands frozen inside the big crystal, and bright internal glints
    for (const y of [20, 30]) for (let x = 12; x < 21; x++) if (hash2(x, y, 7) > 0.4) setPixel(img, x, y, LILAC[3]!);
    for (const [x, y, L] of [[13, 8, 6], [14, 24, 4], [24, 22, 3], [6, 30, 3]] as const) for (let j = 0; j < L; j++) setPixel(img, x, y + j, PACK[5]!);
    // snow dusting on the lit shoulders, then the drift lip over the feet
    for (const [x, y] of [[12, 6], [13, 5], [15, 3], [14, 4], [23, 17], [24, 16], [5, 24], [6, 23]] as const) setPixel(img, x, y, SNOW[5]!);
    hline(img, 2, 29, 42, SNOW[4]!); hline(img, 4, 27, 41, SNOW[5]!);
    for (const x of [9, 15, 20, 26]) setPixel(img, x, 42, SNOW[2]!);
  }, { outline: 'full' });
}

function snowBoulder(): SpriteSheet {
  return sprite('prop_ice_small', 16, 13, ({ img }) => {
    blob(img, [{ cx: 8, cy: 8, rx: 6.5, ry: 4.8, rz: 5 }, { cx: 11.5, cy: 9, rx: 3.5, ry: 3, rz: 3 }], LILAC, { seed: 3, noise: 0.14, minIndex: 1, maxIndex: 5, ambient: 0.2, gain: 0.8, dither: 0 });
    // snow cap on the lit top, snow lip on the ground
    blob(img, [{ cx: 7.5, cy: 5, rx: 5.5, ry: 2.6, rz: 3 }], SNOW, { seed: 4, noise: 0.1, minIndex: 2, maxIndex: 5, ambient: 0.35, gain: 0.8, dither: 0 });
    hline(img, 2, 13, 12, SNOW[4]!); hline(img, 4, 11, 11, SNOW[5]!);
    setPixel(img, 3, 11, SNOW[3]!); setPixel(img, 13, 11, SNOW[2]!);
  }, { outline: 'full' });
}

function rimeShrub(): SpriteSheet {
  return sprite('prop_ice_plant', 18, 26, ({ img }) => {
    // a bare, gnarled shrub: trunk forks into twigs, every upward face dusted with rime
    const twig = (x0: number, y0: number, dx: number, len: number): void => {
      for (let k = 0; k < len; k++) {
        const x = x0 + Math.round(dx * k * 0.6), y = y0 - k;
        setPixel(img, x, y, TWIG[3]!); setPixel(img, x + 1, y, TWIG[1]!);
        if (k % 3 === 1) setPixel(img, x - (dx > 0 ? 0 : 1), y - 1, SNOW[5]!);
      }
    };
    for (let y = 18; y < 25; y++) { setPixel(img, 8, y, TWIG[3]!); setPixel(img, 9, y, TWIG[2]!); setPixel(img, 10, y, TWIG[1]!); }
    twig(8, 18, -1, 10); twig(9, 18, 1, 11); twig(9, 20, 0, 12); twig(8, 21, -2, 7); twig(10, 21, 2, 6);
    // side twigs with snow clumps
    for (const [x, y] of [[3, 12], [14, 11], [6, 8], [11, 6], [4, 17], [14, 17], [9, 5]] as const) {
      setPixel(img, x, y, SNOW[5]!); setPixel(img, x + 1, y, SNOW[4]!); setPixel(img, x, y + 1, SNOW[2]!);
    }
    // frost-berries glow faintly is for the light prop; here just rime crystals
    stamp(img, ['.aaaaaaaaa.', 'aabbbbbbbaa'], 3, 24, { a: SNOW[4]!, b: SNOW[2]! });
  }, { outline: 'full' });
}

function iceCluster(): SpriteSheet {
  return sprite('prop_ice_cluster', 24, 20, ({ img }) => {
    blob(img, [{ cx: 12, cy: 17, rx: 11.5, ry: 2.6, rz: 3 }], SNOW, { seed: 8, noise: 0.1, minIndex: 1, maxIndex: 5, ambient: 0.3, dither: 0 });
    prism(img, 2, 17, 5, 9, PACK, 2, 0.4);
    prism(img, 7, 18, 6, 15, PACK, 3, 0.4);
    prism(img, 13, 18, 5, 11, PACK, 3, 0.5);
    prism(img, 17, 17, 5, 7, PACK, 2, 0.4);
    for (const [x, y, L] of [[9, 5, 4], [14, 9, 3], [3, 11, 2]] as const) for (let j = 0; j < L; j++) setPixel(img, x, y + j, PACK[5]!);
    hline(img, 1, 22, 18, SNOW[4]!); hline(img, 3, 20, 19, SNOW[2]!);
  }, { outline: 'full' });
}

function frozenCrate(): SpriteSheet {
  return sprite('prop_ice_debris', 28, 16, ({ img }) => {
    // half-buried supply crate, tilted lid, with a snow drift over one side and a bent pole
    shadeBox(img, 3, 3, 14, 11, 3, STEEL);
    for (const x of [6, 12]) vline(img, x, 6, 12, STEEL[1]!);
    hline(img, 4, 15, 9, STEEL[1]!);
    stamp(img, ['aa', 'aa'], 9, 10, { a: '#ffb85c' }); // amber stencil dot
    // a bent signal pole and a broken panel shard
    line(img, 21, 14, 23, 3, STEEL[3]!); line(img, 22, 14, 24, 3, STEEL[1]!);
    stamp(img, ['aab', 'abb', 'bbb'], 19, 6, { a: PACK[4]!, b: PACK[2]! });
    // snow drift swallowing the base
    blob(img, [{ cx: 9, cy: 14, rx: 10, ry: 3, rz: 3 }, { cx: 21, cy: 14.5, rx: 6, ry: 2.2, rz: 2 }], SNOW, { seed: 6, noise: 0.1, minIndex: 1, maxIndex: 5, ambient: 0.3, dither: 0 });
    hline(img, 2, 26, 15, SNOW[2]!);
  }, { outline: 'full' });
}

function auroraLamp(): SpriteSheet {
  return sprite('prop_ice_light', 14, 30, (c) => {
    const { img } = c;
    // steel mast with a frosted cage and an icicle fringe
    rect(img, 6, 11, 3, 18, STEEL[2]!); vline(img, 6, 11, 28, STEEL[4]!); vline(img, 8, 11, 28, STEEL[1]!);
    stamp(img, ['aaaaa', 'bbbbb'], 5, 28, { a: SNOW[4]!, b: SNOW[2]! });
    rect(img, 3, 10, 9, 2, STEEL[3]!); hline(img, 3, 11, 10, STEEL[5]!); hline(img, 3, 11, 11, STEEL[1]!);
    // glowing crystal lamp
    prism(img, 4, 10, 7, 9, GLOWC, 3, 0.4);
    for (let y = 1; y < 10; y++) for (let x = 4; x < 11; x++) if ((img.data[(y * img.w + x) * 4 + 3] ?? 0) > 0) setPixel(c.em, x, y, getPx(img, x, y));
    setPixel(img, 6, 3, '#ffffff'); setPixel(c.em, 6, 3, '#ffffff');
    // frame ribs over the glass (not glowing) and hanging icicles
    vline(img, 4, 3, 9, STEEL[2]!); vline(img, 10, 3, 9, STEEL[1]!);
    setPixel(c.em, 4, 5, 0); setPixel(c.em, 10, 5, 0);
    for (const [x, L] of [[4, 2], [7, 3], [10, 2]] as const) for (let j = 0; j < L; j++) setPixel(img, x, 12 + j, j === L - 1 ? PACK[5]! : PACK[3]!);
  }, { outline: 'full' });
}

export function installIce(defTex: (id: string, f: () => TextureDef) => void, defSpr: (id: string, f: () => SpriteSheet) => void): void {
  defTex('t_ice_ground', iceGround);
  defTex('t_ice_ground_alt', iceGroundAlt);
  defTex('t_ice_path', icePath);
  defTex('t_ice_cliff', iceCliff);
  defTex('t_ice_cliff_top', iceCliffTop);
  defTex('t_ice_liquid', iceLiquid);
  defTex('t_ice_hazard', coldVent);
  defTex('t_ice_deco', iceDeco);
  defSpr('prop_ice_big', bigSpire);
  defSpr('prop_ice_small', snowBoulder);
  defSpr('prop_ice_plant', rimeShrub);
  defSpr('prop_ice_cluster', iceCluster);
  defSpr('prop_ice_debris', frozenCrate);
  defSpr('prop_ice_light', auroraLamp);
}
void shadeSphere; void wrapN;
