// Toxic: sickly green against bruise purple. Sludge crust, rotted boardwalks, viscous acid, spore pods and glowing fungus.

import type { SpriteSheet, TextureDef } from '../../../contracts/art';
import {
  T, mk, ground, heightLight, lambert, paint, wp, nz, spots, ip, istamp, spr, glo, emp, blob, pole, liquidTex, maskOf, tex,
  createImage, setPixel, hash2, stamp, rect, hline, vline, line, type Img, type Color,
} from './kit';

const PLUM = mk(['#150d1e', '#241633', '#37224a', '#4c3562', '#6a4d7c', '#8f72a0'] as const);
const SLIME = mk(['#1b270f', '#313f18', '#4f6a27', '#7a9c38', '#a8c84e', '#dcf088'] as const);
const BOARD = mk(['#211a1e', '#3a2d33', '#57444a', '#765f62', '#9a8480', '#bfaca2'] as const);
const BRUISE = mk(['#170e22', '#2a1a3c', '#412858', '#5c3a76', '#7c5494', '#a47cb8'] as const);
const ACID = mk(['#16260c', '#27440f', '#406c14', '#6a9c1c', '#a0cc2c', '#d8f65a'] as const);
const SPORE = mk(['#3a5a10', '#6a9a1a', '#a8dc2c', '#d8ff58', '#f0ffa8'] as const);
const VIO = mk(['#2a1050', '#4c1f8a', '#7a3cc8', '#a866f0', '#d2a0ff'] as const);
const DRUM = mk(['#26301a', '#3e4c24', '#5c7030', '#80983e', '#a8c05a', '#d0e48a'] as const);
const RUSTY = mk(['#33160f', '#552514', '#7c3a1d', '#a2552a', '#c87a3c', '#e8a460'] as const);

const SEED = 3001;
/** Sludge crust: plum base with a shared periodic field of olive mould (so every variant edge-matches). */
function crust(vseed: number, o: { mould?: number } = {}): Img {
  const img = ground({ r: PLUM, seed: SEED, vseed, mid: 2.2, amp: 0.5, cell: 8, oct: 2, relief: 0.2, vamp: 0.35, speck: 0.045, glint: 0.025 });
  const th = o.mould ?? 9;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const n = nz(x, y, SEED + 30, 4, 2);
    if (n > th) setPixel(img, x, y, SLIME[n > th + 0.08 ? 2 : 1]!);
  }
  return img;
}

function toxicGround(): TextureDef {
  const plain = crust(1);
  const pods = crust(2);
  for (const [x, y] of spots(71, 2, 4, 6)) istamp(pods, ['..aa..', '.abbba', 'abbbbc', '.bbbc.', '..cc..'], x - 2, y - 2, { a: SLIME[3]!, b: SLIME[2]!, c: SLIME[1]! });
  for (const [x, y] of spots(61, 3, 3, 5)) istamp(pods, ['.aa.', 'abbc', 'bbcc'], x - 1, y - 1, { a: SLIME[4]!, b: SLIME[3]!, c: SLIME[1]! });
  const veins = crust(3);
  for (let k = 0; k < 10; k++) { ip(veins, 3 + k, 6 + ((k * 5) % 7 < 3 ? 0 : 1), PLUM[1]!); ip(veins, 3 + k, 7 + ((k * 5) % 7 < 3 ? 0 : 1), PLUM[4]!); }
  const spots2 = crust(4);
  for (const [x, y] of spots(63, 5, 2, 3)) { ip(spots2, x, y, SLIME[4]!); ip(spots2, x + 1, y, SLIME[2]!); }
  const slick = crust(5);
  for (const [x, y] of spots(65, 2, 3, 6)) istamp(slick, ['.aaa.', 'abbbc', '.ccc.'], x - 2, y - 1, { a: PLUM[4]!, b: PLUM[3]!, c: PLUM[1]! });
  return tex('t_toxic_ground', plain, { variants: [plain, spots2, pods, veins, slick] });
}

function toxicGroundAlt(): TextureDef {
  const mk2 = (vseed: number, kind: 'plain' | 'bubbles' | 'bones' | 'drips'): Img => {
    const img = ground({ r: SLIME, seed: SEED, vseed, mid: 1.9, amp: 0.55, cell: 8, oct: 2, relief: 0.2, vamp: 0.35, speck: 0.05, glint: 0.03 });
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) void 0;
    if (kind === 'bubbles') for (const [x, y] of spots(vseed, 3, 3, 5)) istamp(img, ['.aa.', 'abbc', '.cc.'], x - 1, y - 1, { a: SLIME[5]!, b: SLIME[4]!, c: SLIME[2]! });
    if (kind === 'bones') { line(img, 4, 9, 10, 5, '#cfc4ac'); line(img, 4, 10, 10, 6, '#7c7260'); ip(img, 4, 9, '#efe6d0'); ip(img, 10, 5, '#efe6d0'); ip(img, 3, 8, '#cfc4ac'); }
    if (kind === 'drips') for (const x of [5, 10]) for (let k = 0; k < 4; k++) ip(img, x, 5 + k, k < 3 ? SLIME[4]! : SLIME[5]!);
    return img;
  };
  return tex('t_toxic_ground_alt', mk2(1, 'plain'), { variants: [mk2(2, 'plain'), mk2(3, 'bubbles'), mk2(4, 'bones'), mk2(5, 'drips')] });
}

function toxicPath(): TextureDef {
  const mk2 = (vseed: number, kind: 'plain' | 'nail' | 'slime' | 'split'): Img => {
    const img = createImage(T, T);
    // three planks, 5 px each plus a dark gap row; butt joints offset between rows
    const rows: [number, number][] = [[0, 5], [5, 5], [10, 5]];
    paint(img, BOARD, (x, y) => 2.4 + (nz(x, y, 3011, 8) - 0.5) * 0.9 + (nz(x, y, 3012, 3) - 0.5) * 0.4, 0.3);
    rows.forEach(([y0, h], k) => {
      for (let x = 0; x < T; x++) { setPixel(img, x, y0 + h - 1, BOARD[0]!); setPixel(img, x, y0, BOARD[4]!); }
      const jx = [4, 11, 7][k]! + (vseed % 2 ? 0 : 0);
      for (let y = y0; y < y0 + h; y++) { setPixel(img, jx, y, BOARD[0]!); setPixel(img, (jx + 1) % T, y, BOARD[4]!); }
      // wood grain lines
      for (let x = 1; x < T; x += 3) if (hash2(x, k, 3013) > 0.4) { setPixel(img, x, y0 + 2, BOARD[1]!); setPixel(img, x + 1, y0 + 2, BOARD[1]!); }
    });
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) if (nz(x, y, 3014, 5, 2) > 0.74 && y % 5 !== 4) setPixel(img, x, y, SLIME[nz(x, y, 3014, 5, 2) > 0.8 ? 3 : 2]!);
    if (kind === 'nail') for (const [x, y] of [[2, 2], [13, 7], [8, 12]] as const) { ip(img, x, y, '#cdbf9c'); ip(img, x + 1, y + 1, BOARD[0]!); }
    if (kind === 'slime') for (const [x, y] of [[5, 3], [6, 3], [5, 4]] as const) ip(img, x, y, SLIME[4]!);
    if (kind === 'split') for (let k = 0; k < 5; k++) { ip(img, 3 + k, 6, BOARD[0]!); ip(img, 4 + k, 7, BOARD[4]!); }
    return img;
  };
  return tex('t_toxic_path', mk2(1, 'plain'), { variants: [mk2(2, 'plain'), mk2(3, 'nail'), mk2(4, 'slime'), mk2(5, 'split')] });
}

function toxicCliffTile(vseed: number, kind: 'plain' | 'drip' | 'pustule' | 'crack'): Img {
  const img = createImage(T, T);
  // slumped, bulbous bruise-coloured rock: lumps with sagging horizontal folds, lit from the upper left; period 16 everywhere
  const hf = (x: number, y: number): number => nz(x, y, 3021, 8, 3) * 5 + Math.sin(((y + nz(x, y, 3022, 8, 2) * 5) / 16) * Math.PI * 4) * 0.5;
  const lit = heightLight(T, T, hf, { strength: 1.4 });
  const flat = lambert(0, 0, 1);
  paint(img, BRUISE, (x, y) => 2.4 + (lit[y * T + x]! - flat) * 3.6 + (nz(x, y, 3023, 4) - 0.5) * 0.5 + (hash2(x, y, vseed) < 0.035 ? -1 : 0), 0.4);
  // seepage: sickly green runs from fixed ledges (shared), longer ones in the drip variant
  const seeps: [number, number, number][] = vseed === 2 ? [[3, 2, 4]] : vseed === 1 ? [[11, 8, 5]] : vseed === 4 ? [[4, 7, 3]] : [];
  for (const [x, y, n] of seeps) for (let k = 0; k < n; k++) { wp(img, x, y + k, k === n - 1 ? SLIME[5]! : k < 2 ? SLIME[3]! : SLIME[2]!); wp(img, x + 1, y + k, SLIME[1]!); }
  if (kind === 'drip') for (let k = 0; k < 9; k++) { wp(img, 7, 4 + k, k > 6 ? SLIME[5]! : SLIME[3]!); wp(img, 8, 4 + k, SLIME[1]!); }
  if (kind === 'pustule') for (const [x, y] of [[5, 6], [10, 3]] as const) stamp(img, ['.aa.', 'abbc', '.cc.'], x, y, { a: SLIME[5]!, b: SLIME[4]!, c: SLIME[2]! });
  if (kind === 'crack') for (let k = 0; k < 8; k++) { const x = 9 + (k % 4 === 3 ? 1 : 0); wp(img, x, 5 + k, BRUISE[0]!); wp(img, x + 1, 5 + k, BRUISE[4]!); }
  return img;
}
function toxicCliff(): TextureDef {
  const a = toxicCliffTile(1, 'plain');
  return tex('t_toxic_cliff', a, { variants: [a, toxicCliffTile(2, 'plain'), toxicCliffTile(3, 'drip'), toxicCliffTile(4, 'pustule'), toxicCliffTile(5, 'crack')] });
}

function toxicCliffTop(): TextureDef {
  const mk2 = (vseed: number, kind: 'plain' | 'crust' | 'pods' | 'crack'): Img => {
    const img = ground({ r: BRUISE, seed: 3030, vseed, mid: 2.9, amp: 0.5, cell: 8, oct: 2, relief: 0.5, vamp: 0.3, speck: 0.05, glint: 0.04 });
    
    if (kind === 'crust') for (const [x, y] of spots(vseed, 3, 3, 5)) istamp(img, ['.aa.', 'abbc', '.cc.'], x - 1, y - 1, { a: SLIME[4]!, b: SLIME[3]!, c: SLIME[1]! });
    if (kind === 'pods') for (const [x, y] of [[5, 6], [10, 9]] as const) istamp(img, ['.a.', 'abc', '.c.'], x, y, { a: SPORE[3]!, b: SPORE[2]!, c: SPORE[0]! });
    if (kind === 'crack') for (let k = 0; k < 9; k++) { ip(img, 3 + k, 7 + (k > 4 ? 1 : 0), BRUISE[0]!); ip(img, 3 + k, 8 + (k > 4 ? 1 : 0), BRUISE[4]!); }
    return img;
  };
  return tex('t_toxic_cliff_top', mk2(1, 'plain'), { variants: [mk2(2, 'plain'), mk2(3, 'crust'), mk2(4, 'pods'), mk2(5, 'crack')] });
}

function toxicLiquid(): TextureDef {
  const bubbles: [number, number][] = [[3, 4], [11, 3], [7, 11], [13, 12]];
  const em = maskOf(T, T, () => '#2f6a1c');
  return liquidTex('t_toxic_liquid', {
    r: ACID, seed: 3040, base: 2.3, amp: 0.35, kx: 1, ky: 1, step: 4, crest: 0.86, crestLift: 0.8, warp: 3.0,
    overlay: (img, f) => {
      // purple scum film: slow, stays put; bubbles swell and burst
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const n = nz(x, y, 3041, 6, 2); if (n > 0.76) setPixel(img, x, y, ACID[n > 0.82 ? 0 : 1]!); }
      bubbles.forEach(([bx, by], k) => {
        const ph = (f + k) % 4;
        if (ph === 1) { setPixel(img, bx, by, ACID[5]!); setPixel(img, bx + 1, by, ACID[4]!); }
        else if (ph === 2) { setPixel(img, bx, by, SPORE[4]!); setPixel(img, bx - 1, by, ACID[4]!); setPixel(img, bx + 1, by, ACID[4]!); setPixel(img, bx, by - 1, ACID[5]!); setPixel(img, bx, by + 1, ACID[2]!); }
        else if (ph === 3) { setPixel(img, bx - 1, by - 1, ACID[3]!); setPixel(img, bx + 1, by + 1, ACID[3]!); }
      });
    },
  }, em);
}

function toxicHazard(): TextureDef {
  const img = createImage(T, T);
  paint(img, PLUM, (x, y) => 1.2 + (nz(x, y, 3050, 8) - 0.5) * 1.0, 0.3);
  const em = createImage(T, T);
  // four puffball pods: a lit cap with violet freckles, a pale stalk and a dark base
  const pods: [number, number, number][] = [[4, 4, 2], [11, 5, 2], [7, 11, 2], [14, 13, 1], [1, 9, 1]];
  for (const [x, y, r] of pods) {
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const d = Math.hypot(i + 0.2, j + 0.4);
      if (d > r + 0.4) continue;
      const lit = (-i - j) / (2 * r + 1);
      wp(img, x + i, y + j, lit > 0.25 ? SPORE[3]! : lit > -0.15 ? SPORE[2]! : lit > -0.45 ? SPORE[1]! : SPORE[0]!);
    }
    wp(img, x - 1, y - 1, SPORE[4]!);
    wp(img, x + 1, y, VIO[2]!); wp(img, x, y + 1, VIO[1]!);
    for (let i = -r; i <= r; i++) wp(img, x + i, y + r + 1, PLUM[0]!);
  }
  // spores drifting above: glowing specks
  for (const [x, y, c] of [[7, 3, 4], [13, 8, 3], [1, 8, 3], [6, 8, 4], [14, 13, 4], [10, 14, 3], [3, 1, 3]] as [number, number, number][]) {
    wp(img, x, y, SPORE[c]!); setPixel(em, x, y, SPORE[2]!);
  }
  // the pods glow faintly from within
  for (const [x, y, r] of pods) for (let j = -r; j <= 0; j++) for (let i = -r; i <= 0; i++) if (Math.hypot(i + 0.2, j + 0.4) <= r + 0.4 && (i + j) % 2 === 0) setPixel(em, ((x + i) % T + T) % T, ((y + j) % T + T) % T, SPORE[1]!);
  return tex('t_toxic_hazard', img, { emissive: em });
}

function toxicDeco(): TextureDef {
  const mk2 = (vseed: number, kind: 'shrooms' | 'pool' | 'goo' | 'skull'): Img => {
    const img = crust(vseed + 20);
    if (kind === 'shrooms') {
      for (const [x, y, big] of [[5, 7, true], [10, 10, false], [9, 5, false]] as const) {
        if (big) istamp(img, ['.aaa.', 'abbbc', 'cdddc', '..e..', '..e..'], x - 2, y - 2, { a: VIO[4]!, b: VIO[3]!, c: VIO[1]!, d: VIO[2]!, e: '#cfc4d8' });
        else istamp(img, ['.aa.', 'abbc', '.e..'], x - 1, y - 1, { a: VIO[4]!, b: VIO[3]!, c: VIO[1]!, e: '#cfc4d8' });
      }
      ip(img, 5, 5, SPORE[4]!); ip(img, 6, 6, SPORE[3]!);
    } else if (kind === 'pool') {
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        const d = Math.hypot(x - 7.5, y - 8.5) + (nz(x, y, vseed + 4, 4) - 0.5) * 3.5;
        if (d < 4.4) ip(img, x, y, d < 3.4 ? ACID[2]! : ACID[1]!);
      }
      ip(img, 6, 7, ACID[5]!); ip(img, 7, 7, ACID[4]!); ip(img, 9, 10, ACID[3]!);
    } else if (kind === 'goo') {
      istamp(img, ['..aa...', '.abba..', 'abbbba.', '.bbbcb.', '..cb...'], 4, 5, { a: SLIME[5]!, b: SLIME[4]!, c: SLIME[2]! });
      ip(img, 5, 11, SLIME[4]!); ip(img, 5, 12, SLIME[3]!);
    } else {
      istamp(img, ['.aaaa.', 'abbbba', 'abcbca', 'abbbba', '.abba.', '..dd..'], 5, 4, { a: '#e6dcc4', b: '#c9bea4', c: PLUM[0]!, d: '#8d8470' });
      ip(img, 6, 6, '#f6f0dc'); ip(img, 7, 5, '#f6f0dc');
    }
    return img;
  };
  return tex('t_toxic_deco', mk2(1, 'shrooms'), { variants: [mk2(2, 'pool'), mk2(3, 'goo'), mk2(4, 'skull'), mk2(5, 'shrooms')] });
}

// ---------------------------------------------------------------- props

function bigFungus(): SpriteSheet {
  return spr('prop_toxic_big', 30, 44, ({ img }) => {
    // stalk: pale bruise-lilac, spotted, flared at the base
    pole(img, 12, 20, 40, 7, PLUM, 1);
    stamp(img, ['aaabbbbbbbaaa', 'abbbcccccccbba', 'bccdddddddddcb'], 8, 38, { a: PLUM[4]!, b: PLUM[3]!, c: PLUM[2]!, d: PLUM[1]! });
    for (const [x, y] of [[14, 27], [16, 33], [13, 36]] as const) { setPixel(img, x, y, SLIME[3]!); setPixel(img, x + 1, y, SLIME[2]!); }
    // gill underside
    rect(img, 3, 17, 24, 4, VIO[1]!);
    for (let x = 3; x < 27; x += 2) { setPixel(img, x, 18, VIO[2]!); setPixel(img, x + 1, 19, VIO[0]!); }
    hline(img, 4, 25, 20, VIO[0]!);
    // cap: a wide dome, sickly green fading to bruise at the rim
    blob(img, [{ cx: 15, cy: 11, rx: 14, ry: 9.5, rz: 11 }, { cx: 7, cy: 14, rx: 6, ry: 5 }, { cx: 23, cy: 14, rx: 6, ry: 5 }], SLIME, { seed: 41, noise: 0.18, clump: 4, minIndex: 1, maxIndex: 5, ambient: 0.1, gain: 0.9, dither: 0.2 });
    // violet freckles
    for (const [x, y] of [[9, 7], [15, 5], [20, 9], [6, 12], [13, 11], [22, 14], [17, 14]] as const) {
      setPixel(img, x, y, VIO[4]!); setPixel(img, x + 1, y, VIO[3]!); setPixel(img, x, y + 1, VIO[2]!); setPixel(img, x + 1, y + 1, VIO[1]!);
    }
    // pustule on the crown and drips off the rim
    stamp(img, ['.aa.', 'abbc'], 13, 2, { a: SPORE[4]!, b: SPORE[3]!, c: SPORE[1]! });
    for (const [x, n] of [[5, 4], [11, 3], [19, 5], [24, 3]] as const) for (let k = 0; k < n; k++) setPixel(img, x, 20 + k, k === n - 1 ? SLIME[5]! : SLIME[3]!);
  });
}

function smallPod(): SpriteSheet {
  return spr('prop_toxic_small', 13, 12, ({ img }) => {
    blob(img, [{ cx: 6, cy: 7, rx: 5.5, ry: 4.6, rz: 5 }, { cx: 3.5, cy: 8.5, rx: 3, ry: 2.6 }, { cx: 9, cy: 8.5, rx: 3, ry: 2.6 }], PLUM, { seed: 12, noise: 0.15, minIndex: 1, maxIndex: 5, ambient: 0.16, gain: 0.8, dither: 0 });
    for (const [x, y, c] of [[5, 4, SLIME[5]!], [6, 4, SLIME[4]!], [5, 5, SLIME[4]!], [6, 5, SLIME[2]!], [8, 7, SLIME[4]!], [9, 7, SLIME[2]!], [3, 8, SLIME[3]!]] as [number, number, Color][]) setPixel(img, x, y, c);
    setPixel(img, 3, 5, PLUM[5]!); setPixel(img, 4, 5, PLUM[5]!);
  });
}

function plantReed(): SpriteSheet {
  return spr('prop_toxic_plant', 14, 22, ({ img }) => {
    // three tendrils topped with bulbs, bending in different directions
    const tendril = (x0: number, h: number, lean: number): void => {
      for (let k = 0; k < h; k++) {
        const t = k / h, x = Math.round(x0 + lean * t * t * 3), y = 20 - k;
        setPixel(img, x, y, SLIME[2]!); setPixel(img, x + 1, y, SLIME[1]!); if (k % 3 === 1) setPixel(img, x - 1, y, SLIME[4]!);
        if (k === h - 1) {
          stamp(img, ['.aa.', 'abbc', 'abbc', '.cc.'], x - 1, y - 3, { a: VIO[4]!, b: VIO[3]!, c: VIO[1]! });
          setPixel(img, x, y - 2, SPORE[4]!);
        }
      }
    };
    tendril(3, 11, -1); tendril(6, 17, 0.6); tendril(10, 13, 1.4);
    stamp(img, ['abbbbbbbb', 'bccccccdd'], 2, 19, { a: SLIME[4]!, b: SLIME[3]!, c: SLIME[2]!, d: SLIME[1]! });
  });
}

function clusterShrooms(): SpriteSheet {
  return spr('prop_toxic_cluster', 22, 17, ({ img }) => {
    const cap = (x: number, y: number, w: number, hi: Color, mid: Color, lo: Color, spot: Color): void => {
      for (let j = 0; j < Math.ceil(w / 2) + 1; j++) {
        const half = Math.round(Math.sqrt(Math.max(0, (w / 2) * (w / 2) - (w / 2 - 0.5 - j * 1.1) * (w / 2 - 0.5 - j * 1.1))));
        const ww = Math.min(w, half * 2);
        for (let i = 0; i < ww; i++) setPixel(img, x - (ww >> 1) + i, y + j, i < ww * 0.3 ? hi : i < ww * 0.75 ? mid : lo);
      }
      setPixel(img, x - 1, y + 1, spot); setPixel(img, x + 1, y + 2, spot);
    };
    const stem = (x: number, y0: number, y1: number): void => { vline(img, x, y0, y1, '#c9bcd4'); vline(img, x + 1, y0, y1, '#8d7fa0'); };
    stem(5, 8, 14); cap(5, 4, 9, VIO[4]!, VIO[3]!, VIO[1]!, SPORE[3]!);
    stem(12, 5, 14); cap(12, 1, 11, VIO[4]!, VIO[3]!, VIO[2]!, SPORE[3]!);
    stem(17, 9, 14); cap(17, 6, 7, SLIME[4]!, SLIME[3]!, SLIME[1]!, VIO[3]!);
    blob(img, [{ cx: 11, cy: 15, rx: 9.5, ry: 2.2 }], SLIME, { seed: 3, noise: 0.3, minIndex: 1, maxIndex: 4, ambient: 0.3 });
  });
}

function debrisDrum(): SpriteSheet {
  return spr('prop_toxic_debris', 24, 15, ({ img }) => {
    // ooze puddle first, then a toppled drum (lit from above) leaking into it
    blob(img, [{ cx: 16, cy: 12, rx: 7.5, ry: 2.4 }, { cx: 20, cy: 11.5, rx: 3.5, ry: 1.9 }], ACID, { seed: 8, noise: 0.3, minIndex: 1, maxIndex: 5, ambient: 0.35, gain: 0.5 });
    // cylinder body, shaded top to bottom
    for (let x = 5; x <= 16; x++) for (let y = 3; y <= 11; y++) {
      const t = (y - 3) / 8;
      setPixel(img, x, y, t < 0.12 ? DRUM[5]! : t < 0.34 ? DRUM[4]! : t < 0.62 ? DRUM[3]! : t < 0.86 ? DRUM[2]! : DRUM[1]!);
    }
    // hoops and a hazard band
    for (const x of [6, 15]) vline(img, x, 3, 11, DRUM[1]!);
    for (const x of [7, 16]) vline(img, x, 3, 10, DRUM[4]!);
    hline(img, 9, 13, 6, RUSTY[3]!); hline(img, 9, 13, 7, RUSTY[1]!);
    // the open end faces us at the left: an ellipse with inner rim and a dark mouth
    for (let y = 2; y <= 12; y++) for (let x = 1; x <= 6; x++) {
      const d = Math.hypot((x - 4) / 2.6, (y - 7) / 5);
      if (d > 1) continue;
      setPixel(img, x, y, d > 0.82 ? DRUM[4]! : d > 0.6 ? DRUM[2]! : '#10180a');
    }
    setPixel(img, 3, 4, DRUM[5]!); setPixel(img, 2, 5, DRUM[5]!);
    // rust streaks and goo spilling from the mouth, running along the ground
    stamp(img, ['aab', 'abb'], 10, 8, { a: RUSTY[3]!, b: RUSTY[1]! });
    stamp(img, ['ab', 'bb'], 7, 9, { a: RUSTY[4]!, b: RUSTY[2]! });
    for (let k = 0; k < 4; k++) setPixel(img, 4 - k, 10 + Math.min(2, k), ACID[5 - Math.min(3, k)]!);
    setPixel(img, 17, 6, SPORE[3]!); setPixel(img, 18, 5, SPORE[2]!);
    hline(img, 5, 16, 12, DRUM[0]!);
  });
}

function lightGlowcap(): SpriteSheet {
  return spr('prop_toxic_light', 16, 30, ({ img, em }, f) => {
    // a thin stalk that arches over and hangs a luminous bulb
    for (let k = 0; k < 24; k++) {
      const t = k / 23;
      const x = Math.round(4 + (t < 0.7 ? t * 2 : 1.4 + (t - 0.7) * 20)), y = 28 - k - (t > 0.7 ? 0 : 0);
      void x; void y;
    }
    pole(img, 4, 8, 28, 2, PLUM, 1);
    // arch
    stamp(img, ['.aaaa', 'ab..b', 'b...b'], 4, 5, { a: PLUM[4]!, b: PLUM[2]! });
    vline(img, 9, 7, 9, PLUM[2]!);
    stamp(img, ['aabbbbb', 'abccccd'], 1, 27, { a: SLIME[4]!, b: SLIME[3]!, c: SLIME[2]!, d: SLIME[1]! });
    stamp(img, ['ab', 'b.'], 6, 20, { a: SLIME[4]!, b: SLIME[3]! });
    // hanging bulb
    const c0: Color = f ? SPORE[3]! : SPORE[2]!;
    for (const [x, y, c, g] of [
      [8, 9, SPORE[4]!, SPORE[3]!], [9, 9, SPORE[4]!, SPORE[3]!], [10, 9, SPORE[3]!, SPORE[2]!],
      [7, 10, SPORE[4]!, SPORE[3]!], [8, 10, c0, SPORE[3]!], [9, 10, SPORE[3]!, SPORE[2]!], [10, 10, SPORE[2]!, SPORE[2]!], [11, 10, SPORE[1]!, SPORE[1]!],
      [7, 11, SPORE[3]!, SPORE[2]!], [8, 11, SPORE[3]!, SPORE[2]!], [9, 11, SPORE[2]!, SPORE[2]!], [10, 11, SPORE[2]!, SPORE[1]!], [11, 11, SPORE[1]!, SPORE[1]!],
      [8, 12, SPORE[2]!, SPORE[1]!], [9, 12, SPORE[1]!, SPORE[1]!], [10, 12, SPORE[1]!, SPORE[0]!],
      [9, 13, SPORE[1]!, SPORE[0]!],
    ] as [number, number, Color, Color][]) glo({ img, em }, x, y, c, g);
    // drifting spores
    const dy = f * 1;
    for (const [x, y] of [[13, 15 + dy], [5, 14 - dy], [12, 20 + dy]] as const) { setPixel(img, x, y, SPORE[3]!); emp({ img, em }, x, y, SPORE[2]!); }
  }, { frames: 2, fps: 2 });
}

export function installToxic(defT: (id: string, f: () => TextureDef) => void, defS: (id: string, f: () => SpriteSheet) => void): void {
  defT('t_toxic_ground', toxicGround);
  defT('t_toxic_ground_alt', toxicGroundAlt);
  defT('t_toxic_path', toxicPath);
  defT('t_toxic_cliff', toxicCliff);
  defT('t_toxic_cliff_top', toxicCliffTop);
  defT('t_toxic_liquid', toxicLiquid);
  defT('t_toxic_hazard', toxicHazard);
  defT('t_toxic_deco', toxicDeco);
  defS('prop_toxic_big', bigFungus);
  defS('prop_toxic_small', smallPod);
  defS('prop_toxic_plant', plantReed);
  defS('prop_toxic_cluster', clusterShrooms);
  defS('prop_toxic_debris', debrisDrum);
  defS('prop_toxic_light', lightGlowcap);
}
