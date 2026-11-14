// The Phoenix shuttle interior: cool steel, warm cargo-bay accents, deep blue space in the viewport.

import type { TextureDef } from '../../contracts/art';
import { PAL, createImage, setPixel, hash2, rect, hline, vline, stamp, circle, bayer } from '../lib/index';
import { T, tex, slab, ground, type Img } from './kit';

const ST = PAL.steel; // 0 #3a3f52 · 1 #5b6378 · 2 #7a849c · 3 #a9b4c9 · 4 #d6dde9 · 5 #f2f5fb
const CY = PAL.cyan;
const AM = PAL.amber;

const rivet = (img: Img, x: number, y: number): void => { setPixel(img, x, y, ST[4]!); setPixel(img, x + 1, y + 1, ST[0]!); };

// ---------------------------------------------------------------- floor

function floorTile(kind: 'plain' | 'tread' | 'hatch' | 'scuff', seed: number): Img {
  const img = ground({ r: ST, seed: 601, vseed: seed, mid: 2.0, amp: 0.18, cell: 4, oct: 2, vamp: 0.15, speck: 0.02, glint: 0.015 });
  // two plates split at x = 8, bevelled: lit top/left, shaded bottom/right (identical in every variant)
  for (const px of [0, 8]) {
    hline(img, px, px + 6, 0, ST[3]!); vline(img, px, 0, 14, ST[3]!);
    hline(img, px, px + 7, 15, ST[0]!); vline(img, px + 7, 0, 15, ST[0]!);
    hline(img, px + 1, px + 6, 14, ST[1]!); vline(img, px + 6, 1, 14, ST[1]!);
  }
  setPixel(img, 0, 0, ST[4]!); setPixel(img, 8, 0, ST[4]!);
  if (kind === 'tread') {
    // diamond tread, interior only
    for (let y = 3; y < 13; y++) for (let x = 2; x < 14; x++) {
      if (x > 6 && x < 9) continue;
      const k = (x + y) % 4;
      if (k === 0) setPixel(img, x, y, ST[3]!); else if (k === 2 && (x + y) % 8 === 2) setPixel(img, x, y, ST[1]!);
    }
  } else if (kind === 'hatch') {
    slab(img, 2, 3, 12, 10, ST, 2);
    hline(img, 5, 10, 8, ST[0]!); hline(img, 5, 10, 9, ST[4]!);
    rivet(img, 3, 4); rivet(img, 11, 4); rivet(img, 3, 10); rivet(img, 11, 10);
  } else if (kind === 'scuff') {
    // orange hazard corner chip + scuffs
    stamp(img, ['ooo', 'oo.', 'o..'], 9, 2, { o: PAL.orange[3]! });
    stamp(img, ['d.d', '.d.'], 3, 9, { d: ST[1]! });
    setPixel(img, 11, 11, ST[1]!); setPixel(img, 12, 11, ST[1]!);
  }
  return img;
}

function floor(): TextureDef {
  const base = floorTile('plain', 1);
  return tex('t_phx_floor', base, { variants: [base, floorTile('scuff', 2), floorTile('tread', 3), floorTile('hatch', 4)] });
}

// ---------------------------------------------------------------- grate

function grateTile(kind: 'plain' | 'drain'): Img {
  const img = createImage(T, T, PAL.ink[1]!);
  for (let y = 0; y < T; y++) {
    const m = y % 4;
    for (let x = 0; x < T; x++) {
      let c: string = PAL.ink[1]!;
      if (m === 0) c = ST[3]!; else if (m === 1) c = ST[1]!; else if (m === 2) c = PAL.ink[3]!;
      if (x % 8 === 0 && m !== 0) c = ST[2]!; // cross ties
      setPixel(img, x, y, c);
    }
  }
  // warm glow from below through the slots (subtle)
  for (let y = 2; y < T; y += 4) for (let x = 1; x < T; x++) if (x % 8 !== 0 && (x + y) % 3 === 0) setPixel(img, x, y, '#4b3a3a');
  if (kind === 'drain') { rect(img, 5, 5, 6, 6, PAL.ink[0]!); hline(img, 5, 10, 5, ST[1]!); vline(img, 5, 5, 10, ST[1]!); hline(img, 6, 10, 10, ST[3]!); vline(img, 10, 6, 10, ST[3]!); for (const y of [6, 8]) hline(img, 6, 9, y, ST[2]!); }
  return img;
}
function grate(): TextureDef {
  const b = grateTile('plain');
  return tex('t_phx_grate', b, { variants: [b, b, grateTile('drain')] });
}

// ---------------------------------------------------------------- walls (16x32)

function wallBase(): Img {
  const img = createImage(T, 32, ST[2]!);
  hline(img, 0, 15, 0, ST[4]!); hline(img, 0, 15, 1, ST[3]!); hline(img, 0, 15, 2, ST[1]!);
  // upper panel 3..14: lit left edge, seam right
  vline(img, 0, 3, 27, ST[3]!); vline(img, 15, 3, 27, ST[1]!);
  for (let y = 3; y < 15; y++) for (let x = 1; x < 15; x++) if (y > 11 && bayer(x, y, 4) < 0.4) setPixel(img, x, y, ST[1]!);
  hline(img, 0, 15, 15, ST[1]!); hline(img, 0, 15, 16, ST[4]!);
  // lower panel 17..26 slightly darker
  for (let y = 17; y < 27; y++) for (let x = 1; x < 15; x++) setPixel(img, x, y, y > 24 ? ST[1]! : ST[2]!);
  // kick plate 27..31 with dark base
  hline(img, 0, 15, 27, ST[0]!);
  for (let y = 28; y < 32; y++) for (let x = 0; x < T; x++) setPixel(img, x, y, y > 29 ? PAL.ink[3]! : ST[1]!);
  hline(img, 0, 15, 28, ST[3]!);
  // hazard ticks on the kick plate
  for (let x = 1; x < 16; x += 4) { setPixel(img, x, 29, AM[3]!); setPixel(img, x + 1, 29, AM[2]!); }
  rivet(img, 2, 4); rivet(img, 12, 4); rivet(img, 2, 12); rivet(img, 12, 12);
  return img;
}

function phxWall(kind: 'plain' | 'pipes' | 'hatch' | 'vent'): Img {
  const img = wallBase();
  if (kind === 'pipes') {
    for (const y of [6, 9]) {
      hline(img, 0, 15, y, ST[4]!); hline(img, 0, 15, y + 1, ST[2]!); hline(img, 0, 15, y + 2, ST[0]!);
    }
    for (const x of [4, 11]) { vline(img, x, 5, 12, ST[1]!); vline(img, x + 1, 5, 12, ST[0]!); }
    hline(img, 0, 15, 9, ST[4]!);
    hline(img, 0, 15, 6, AM[3]!); hline(img, 0, 15, 7, AM[2]!); hline(img, 0, 15, 8, AM[0]!);
  } else if (kind === 'hatch') {
    slab(img, 3, 19, 10, 7, ST, 2);
    hline(img, 5, 10, 22, ST[0]!); hline(img, 5, 10, 23, ST[4]!);
    setPixel(img, 4, 20, ST[4]!); setPixel(img, 11, 20, ST[4]!);
    stamp(img, ['aa', 'a.'], 4, 5, { a: PAL.orange[3]! });
  } else if (kind === 'vent') {
    rect(img, 3, 4, 10, 8, ST[1]!);
    for (let k = 0; k < 4; k++) { hline(img, 4, 11, 5 + k * 2, PAL.ink[3]!); hline(img, 4, 11, 6 + k * 2, ST[3]!); }
    hline(img, 3, 12, 4, ST[3]!); vline(img, 3, 4, 11, ST[3]!); hline(img, 3, 12, 11, ST[0]!); vline(img, 12, 4, 11, ST[0]!);
  }
  return img;
}

function wall(): TextureDef {
  const plain = phxWall('plain');
  return tex('t_phx_wall', plain, { variants: [plain, phxWall('pipes'), plain, phxWall('hatch'), phxWall('vent')] });
}

/** Deep space with a few stars and a glass sheen; opaque so it works with any engine. */
function viewport(open: boolean): { img: Img; em: Img } {
  const img = wallBase();
  const em = createImage(T, 32);
  // frame: window area x 2..13, y 4..25
  const x0 = 2, x1 = 13, y0 = 4, y1 = 25;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (open) { img.data[(y * T + x) * 4 + 3] = 0; continue; }
    const t = (y - y0) / (y1 - y0);
    const c = t < 0.5 ? '#0a1236' : '#0d1a4a';
    setPixel(img, x, y, c);
    const h = hash2(x, y, 41);
    if (h > 0.965) { setPixel(img, x, y, '#cfe0ff'); setPixel(em, x, y, '#9fc0ff'); }
    else if (h > 0.94) setPixel(img, x, y, '#4a64b0');
  }
  if (!open) {
    // glass sheen: two diagonal streaks, upper left
    for (let k = 0; k < 6; k++) { setPixel(img, x0 + 2 + k, y0 + 7 - k, '#27428a'); setPixel(img, x0 + 3 + k, y0 + 7 - k, '#1a2f6c'); }
    for (let k = 0; k < 3; k++) setPixel(img, x0 + 2 + k, y0 + 11 - k, '#27428a');
  }
  // bevelled frame: lit top/left, shaded bottom/right; dark inner reveal
  hline(img, x0 - 1, x1 + 1, y0 - 1, ST[0]!); vline(img, x0 - 1, y0 - 1, y1 + 1, ST[0]!);
  hline(img, x0 - 1, x1 + 1, y1 + 1, ST[4]!); vline(img, x1 + 1, y0 - 1, y1 + 1, ST[4]!);
  hline(img, x0 - 2, x1 + 2, y0 - 2, ST[4]!); vline(img, x0 - 2, y0 - 2, y1 + 2, ST[4]!);
  hline(img, x0 - 2, x1 + 2, y1 + 2, ST[1]!); vline(img, x1 + 2, y0 - 2, y1 + 2, ST[1]!);
  for (const [x, y] of [[0, 3], [14, 3], [0, 25], [14, 25]] as const) { setPixel(img, x, y, ST[4]!); setPixel(img, x + (x === 0 ? 0 : 0), y + 1, ST[0]!); }
  return { img, em };
}

function wallWindow(): TextureDef {
  const v = viewport(false);
  return tex('t_phx_wall_window', v.img, { emissive: v.em });
}
// ---------------------------------------------------------------- charging pad

function padTile(lit: boolean): { img: Img; em: Img } {
  const img = ground({ r: ST, seed: 611, vseed: 612, mid: 1.4, amp: 0.15, cell: 4, oct: 2, speck: 0.02 });
  hline(img, 0, 15, 0, ST[2]!); vline(img, 0, 0, 15, ST[2]!); hline(img, 0, 15, 15, ST[0]!); vline(img, 15, 0, 15, ST[0]!);
  // recessed disc
  circle(img, 7.5, 7.5, 6.4, ST[0]!);
  circle(img, 7.5, 7.5, 5.6, ST[1]!);
  const ring = lit ? CY[3]! : CY[0]!;
  const ringHi = lit ? CY[4]! : '#16495e';
  const em = createImage(T, T);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const d = Math.hypot(x - 7.5, y - 7.5);
    if (d > 4.3 && d < 5.35) {
      setPixel(img, x, y, (x + y) % 5 === 0 ? ringHi : ring);
      if (lit) setPixel(em, x, y, (x + y) % 5 === 0 ? CY[4]! : CY[3]!);
    } else if (d <= 4.3) setPixel(img, x, y, ST[1]!);
  }
  // charge bolt
  const bolt = lit ? AM[4]! : ST[2]!;
  stamp(img, ['..bb', '.bb.', 'bbbb', '..bb.', '.b..'].map((r) => r.slice(0, 4)), 6, 5, { b: bolt });
  if (lit) stamp(em, ['..bb', '.bb.', 'bbbb', '..bb', '.b..'], 6, 5, { b: AM[3]! });
  // lit rim highlights top-left of the disc
  setPixel(img, 3, 4, ST[3]!); setPixel(img, 4, 3, ST[3]!);
  return { img, em };
}

function pad(lit: boolean): TextureDef {
  const p = padTile(lit);
  return lit ? tex('t_phx_pad_lit', p.img, { emissive: p.em }) : tex('t_phx_pad', p.img);
}

// ---------------------------------------------------------------- hazard stripe

function stripe(): TextureDef {
  const mkS = (seed: number): Img => {
    const img = createImage(T, T);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const k = (x + y) % 8;
      let c: string = k < 4 ? AM[2]! : PAL.ink[2]!;
      if (k === 0) c = AM[3]!; else if (k === 4) c = '#2a2c3c';
      const h = hash2(x, y, seed);
      if (k < 4 && h < 0.04) c = AM[1]!; // wear
      if (k >= 4 && h > 0.96) c = '#34384a';
      setPixel(img, x, y, c);
    }
    return img;
  };
  return tex('t_phx_stripe', mkS(1), { variants: [mkS(2)] });
}

export function installPhx(define: (id: string, f: () => TextureDef) => void): void {
  define('t_phx_floor', floor);
  define('t_phx_grate', grate);
  define('t_phx_wall', wall);
  define('t_phx_wall_window', wallWindow);
  define('t_phx_pad', () => pad(false));
  define('t_phx_pad_lit', () => pad(true));
  define('t_phx_stripe', stripe);
}

