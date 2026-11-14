// SIGNALFALL title wordmark, 240×48, transparent (binary alpha), designed to sit over a starfield.
// Chunky custom block letters (authored on a 10×12 grid, drawn at 2×), a chrome-cyan face split
// at the horizon line, a 4-px violet extrusion, a lit top-left bevel and one dark outline.
// Signal motif: the "I" is a broadcast mast whose dot is a beacon throwing arcs, and an amber
// carrier wave runs under the word, strong at the left and decaying into a falling trace.

import type { PixelImage } from '../../contracts/art';
import { PAL, alpha, createImage, getPixel, setPixel, type Color } from '../lib/index';

const GW = 10, GH = 12, SC = 2;

type Glyph = string[];

const G_S: Glyph = [
  '.########.', '##########', '###....###', '###.......', '###.......', '#########.',
  '.#########', '.......###', '.......###', '###....###', '##########', '.########.',
];
const G_G: Glyph = [
  '.########.', '##########', '###....###', '###.......', '###.......', '###..#####',
  '###..#####', '###....###', '###....###', '###....###', '##########', '.########.',
];
const G_A: Glyph = [
  '..######..', '.########.', '###....###', '###....###', '###....###', '##########',
  '##########', '###....###', '###....###', '###....###', '###....###', '###....###',
];
const G_L: Glyph = [
  '###.......', '###.......', '###.......', '###.......', '###.......', '###.......',
  '###.......', '###.......', '###.......', '###.......', '##########', '##########',
];
const G_F: Glyph = [
  '##########', '##########', '###.......', '###.......', '###.......', '########..',
  '########..', '###.......', '###.......', '###.......', '###.......', '###.......',
];
/** The I: a mast (4 wide) with a beacon dot above it. */
const G_I: Glyph = [
  '.##.', '####', '.##.', '....', '####', '####', '####', '####', '####', '####', '####', '####',
];
function glyphN(): Glyph {
  const rows: string[] = [];
  for (let r = 0; r < GH; r++) {
    let s = '';
    const d0 = Math.round((r * 4) / (GH - 1)) + 2;
    for (let c = 0; c < GW; c++) s += c < 3 || c > 6 || (c >= d0 && c <= d0 + 1) ? '#' : '.';
    rows.push(s);
  }
  return rows;
}

const WORD: Glyph[] = [G_S, G_I, G_G, glyphN(), G_A, G_L, G_F, G_A, G_L, G_L];

const FACE_TOP = ['#ffffff', '#e4fbff', '#c8f8ff', '#a2f0ff', '#6fe6ff'] as const;
const FACE_BOT = ['#3fc4e2', '#2fb7d6', '#249cbf', '#1a7f9e', '#156a87'] as const;
const EXTRUDE = [PAL.violet[2], PAL.violet[1], '#2a1652', PAL.violet[0]] as const;
const OUTLINE = '#070918';

export function signalfallLogo(): PixelImage {
  const W = 240, H = 48;
  const mask = new Uint8Array(W * H);    // 1 = face (letter), 2 = beacon (lit)
  const gap = 3;
  const total = WORD.reduce((s, g) => s + g[0]!.length * SC, 0) + gap * (WORD.length - 1);
  let x0 = Math.floor((W - total - 4) / 2);
  const top = 10;
  const beacon: { x: number; y: number } = { x: 0, y: 0 };
  for (const g of WORD) {
    const gw = g[0]!.length;
    for (let r = 0; r < GH; r++) for (let c = 0; c < gw; c++) {
      if (g[r]![c] !== '#') continue;
      for (let dy = 0; dy < SC; dy++) for (let dx = 0; dx < SC; dx++) {
        const x = x0 + c * SC + dx, y = top + r * SC + dy;
        mask[y * W + x] = g === G_I && r < 3 ? 2 : 1;
      }
    }
    if (g === G_I) { beacon.x = x0 + 4; beacon.y = top + 3; }
    x0 += gw * SC + gap;
  }
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= W || y >= H ? 0 : mask[y * W + x]!);
  const img = createImage(W, H);
  const put = (x: number, y: number, c: Color): void => { if (x >= 0 && y >= 0 && x < W && y < H) setPixel(img, x, y, c); };

  // 1) extrusion: the letters pushed 4 px down (and 1 px right at depth 3+)
  for (let d = 4; d >= 1; d--) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!at(x, y)) continue;
      put(x + (d >= 3 ? 1 : 0), y + d, EXTRUDE[d - 1]!);
    }
  }
  // 2) face: chrome split at the horizon, lit top-left bevel, shaded bottom-right
  const faceH = GH * SC;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const m = at(x, y);
    if (!m) continue;
    const t = (y - top) / faceH;
    let c: Color;
    if (m === 2) c = PAL.amber[3];
    else if (t < 0.5) c = FACE_TOP[Math.min(4, Math.floor(t * 2 * 5))]!;
    else c = FACE_BOT[Math.min(4, Math.floor((t - 0.5) * 2 * 5))]!;
    const edgeTL = !at(x - 1, y) || !at(x, y - 1);
    const edgeBR = !at(x + 1, y) || !at(x, y + 1);
    if (m === 1 && edgeTL) c = t < 0.5 ? '#ffffff' : '#7fe0f4';
    else if (m === 1 && edgeBR) c = t < 0.5 ? '#58cde6' : '#10546e';
    if (m === 2 && edgeTL) c = PAL.amber[4];
    if (m === 2 && edgeBR) c = PAL.amber[2];
    put(x, y, c);
  }
  // horizon glint: a bright 1-px line just above the split on each letter
  const split = top + Math.floor(faceH / 2) - 1;
  for (let x = 0; x < W; x++) if (at(x, split) === 1 && at(x - 1, split) && at(x + 1, split)) put(x, split, '#ffffff');
  // tiny sparkle on the S
  put(Math.floor((W - total - 4) / 2) + 3, top + 1, '#ffffff');

  // 3) signal arcs from the beacon (two rings each side)
  const bx = beacon.x - 0.5, by = beacon.y - 1;
  for (const [r, c, span] of [[5, PAL.amber[4], 0.75], [8, PAL.amber[3], 0.62], [11, PAL.amber[2], 0.5]] as const) {
    for (let a = -span; a <= span; a += 0.03) {
      const x = Math.round(bx + Math.sin(a) * r * 1.15), y = Math.round(by - 1 - Math.cos(a) * r * 0.75);
      if (!at(x, y) && alpha(getPixel(img, x, y)) === 0) put(x, y, c);
    }
  }

  // 4) carrier wave under the word: strong on the left, decaying, then a falling trace
  const wy = top + faceH + 7;
  const x1 = Math.floor((W - total) / 2), x2 = x1 + total;
  let prev = wy;
  for (let x = x1; x <= x2; x++) {
    const u = (x - x1) / (x2 - x1);
    const amp = 4.4 * Math.pow(1 - u, 1.6);
    let y = Math.round(wy + Math.sin(u * Math.PI * 30) * amp);
    if (u > 0.9) y = wy + Math.round(((u - 0.9) / 0.1) * 3); // the signal falls
    const lo = Math.min(prev, y), hi = Math.max(prev, y);
    for (let yy = lo; yy <= hi; yy++) put(x, yy, u < 0.6 ? PAL.amber[3] : PAL.amber[2]);
    if (u < 0.35) put(x, y, PAL.amber[4]);
    prev = y;
  }
  // dropout dots after the trace ends
  for (const [dx, dy] of [[3, 3], [6, 4], [9, 5]] as const) put(x2 + dx, wy + dy, PAL.amber[1]);

  // 5) one dark outline around everything
  const out = createImage(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = getPixel(img, x, y);
    if (alpha(c) > 0) { setPixel(out, x, y, c); continue; }
    let n = false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      if (alpha(getPixel(img, x + dx, y + dy)) > 0) { n = true; break; }
    }
    if (n) setPixel(out, x, y, OUTLINE);
  }
  return out;
}

