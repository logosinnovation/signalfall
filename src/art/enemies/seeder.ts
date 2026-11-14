// enemy_seeder / crew_seeder — an ancient Seeder survey machine. A slender fluted ovoid that floats
// point-down, crowned with three swept fins, two long vanes folded like arms, one ringed eye, and a
// dashed shield halo orbiting its waist (the shield). Old, elegant, unhurried. 32×32, hover 0.3.
// Attack: fins and vanes open, the halo flares and the eye glares (warning), then a lance of light.
// Working colours: ivory shell, gold filigree, cyan eye and halo.

import type { SpriteSheet } from '../../contracts/art';
import { type Color, alpha, cloneImage, col, getPixel, setPixel } from '../lib/index';
import {
  type Dir3, type Frame, type Inks, type MPal, type MachineSpec, GLINT_B, GLINT_S, GUNMETAL, OPTIC_CYAN,
  buildMachine, canvas, finish, fx, glowKey, ln, poly, px, pxc, run, sphere,
} from './ekit';

const IVORY = ['#4f4636', '#8a7d62', '#bdb092', '#e2d8bd', '#faf4e2'] as const;
const GOLD = ['#5e3f12', '#9a6a1e', '#d29d36', '#f2c766'] as const;
/** Hushed Seeders drain to pale ash (bone-old), not the dark slate of the colony machines. */
const ASH = ['#2a2231', '#574d61', '#83798c', '#aca3b2', '#d4cdd8'] as const;
export const SEEDER_PAL: MPal = { shell: IVORY, trim: GOLD, mech: GUNMETAL, optic: OPTIC_CYAN, hushShell: ASH };

interface P { bob: number; ring: number; open: number; hot: boolean; glint: 0 | 1 | 2; beam: number; slump: number; flare: boolean }
const D: P = { bob: 0, ring: 0, open: 0, hot: false, glint: 0, beam: 0, slump: 0, flare: false };
const p = (o: Partial<P>): P => ({ ...D, ...o });

/** Shield halo drawn after the outline: the back half only behind the body, the front half over it. */
function halo(f: Frame, I: Inks, cx: number, cy: number, phase: number, flare: boolean, broken: boolean): Frame {
  const img = cloneImage(f.img), em = cloneImage(f.em);
  const [dim, mid, hot] = I.pal.optic as readonly Color[];
  const N = 56, rx = 13.5, ry = 3.6;
  const seen = new Set<number>();
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2;
    const x = Math.round(cx + rx * Math.cos(t)), y = Math.round(cy + ry * Math.sin(t));
    const key = y * 64 + x;
    if (seen.has(key) || x < 0 || x >= img.w || y < 0 || y >= img.h) continue;
    seen.add(key);
    const back = Math.sin(t) < 0;
    if (back && alpha(getPixel(f.img, x, y)) > 0) continue;
    if (broken && (i % 7 < 3)) continue;
    // dashes, with a bright node orbiting
    const node = (i - phase * 7 + N) % N;
    let c: Color | null = null;
    if (node < 3) c = node === 1 ? hot! : mid!;
    else if (flare) c = i % 2 ? mid! : hot!;
    else if (i % 4 !== 3) c = back ? dim! : mid!;
    if (!c) continue;
    if (broken) c = dim!;
    setPixel(img, x, y, col(c)); setPixel(em, x, y, col(c));
  }
  return { img, em };
}

function render(d: Dir3, q: P, I: Inks): Frame {
  const cv = canvas(32, 32);
  const s = q.slump;
  const side = d === 'right', back = d === 'up';
  const cx = 15.5, cy = 13 + q.bob + s * 4;
  const o = q.open;
  // vanes (folded arms) from the shoulders, swinging out when open
  if (s < 2) {
    const vy = cy - 4;
    if (!side) {
      poly(cv, [[10, vy], [8 - o, vy + 4], [7 - o * 2, vy + 10], [8 - o * 2, vy + 13]], 'r', I.K);
      poly(cv, [[21, vy], [23 + o, vy + 4], [24 + o * 2, vy + 10], [23 + o * 2, vy + 13]], 'q', I.K);
    } else {
      poly(cv, [[12, vy], [9 - o, vy + 5], [8 - o * 2, vy + 11]], 'q', I.KF);
    }
  } else {
    poly(cv, [[10, cy - 2], [5, cy + 3], [3, cy + 4]], 'q', I.K);
    poly(cv, [[21, cy - 2], [26, cy + 3], [28, cy + 4]], 'q', I.K);
  }
  // tail spike
  const ty = cy + 8;
  if (s < 2) {
    const tl = s ? 2 : 5;
    ln(cv, 15, ty, 15, ty + tl, '2', I.K); ln(cv, 16, ty, 16, ty + tl - 1, '1', I.K);
    px(cv, 15, ty + tl + 1, 'r', I.K);
  }
  // fins (crown): centre spire + two swept petals
  const fy = cy - 8;
  const sx = side ? 1 : 0;
  ln(cv, 15 + sx, fy, 15 + sx, Math.max(1, fy - 4 + s), 's', I.K); ln(cv, 16 + sx, fy, 16 + sx, Math.max(2, fy - 3 + s), 'q', I.K);
  poly(cv, [[12, fy + 2], [10 - o, fy - 1 + s], [9 - o * 2, fy - 3 + s * 2]], 'r', I.K);
  poly(cv, [[19, fy + 2], [21 + o, fy - 1 + s], [22 + o * 2, fy - 3 + s * 2]], 'q', I.K);
  // body: slender fluted ovoid
  sphere(cv, cx, cy, 5, 8, I.pal.shell, { ambient: 0.3 });
  // gold collar and waist band
  for (let x = 10; x <= 21; x++) { pxc(cv, x, cy - 6, x < 15 ? 's' : 'r', I.K); pxc(cv, x, cy + 5, x < 15 ? 'r' : 'q', I.K); }
  // flutes
  for (let y = cy - 4; y <= cy + 4; y++) { pxc(cv, 12, y, '2', I.K); pxc(cv, 19, y, '1', I.K); }
  const k = q.hot ? I.KH : I.K;
  if (!back) {
    const ex = side ? 18 : 15, ey = cy - 1;
    // ringed eye: gold bezel, dark socket, iris
    run(cv, ex - 1, ex + 2, ey - 2, 'r', I.K, true); run(cv, ex - 1, ex + 2, ey + 2, 'q', I.K, true);
    for (const yy of [ey - 1, ey, ey + 1]) { pxc(cv, ex - 2, yy, 'r', I.K); pxc(cv, ex + 3, yy, 'q', I.K); }
    for (let yy = ey - 1; yy <= ey + 1; yy++) for (let xx = ex - 1; xx <= ex + 2; xx++) px(cv, xx, yy, 'k', I.K);
    if (s < 2) {
      px(cv, ex, ey, 'X', k); px(cv, ex + 1, ey, 'F', k); px(cv, ex, ey - 1, 'F', k); px(cv, ex + 1, ey + 1, 'E', k);
      px(cv, ex - 1, ey, 'E', k); px(cv, ex + 2, ey, 'E', k);
    } else {
      px(cv, ex, ey, 'E', k);
    }
  } else {
    // glyph seam down the back
    for (let y = cy - 5; y <= cy + 4; y++) pxc(cv, 16, y, 'q', I.K);
    px(cv, 16, cy - 3, 'E', I.K); px(cv, 16, cy, 'E', I.K); px(cv, 16, cy + 3, 'E', I.K);
  }
  let f = finish(cv, I.rs);
  f = halo(f, I, cx, cy + 3, q.ring, q.flare, s > 0);
  if (!back) {
    const ex = side ? 18 : 15, ey = cy - 1;
    if (q.glint === 1) f = fx(f, GLINT_S, ex - 1, ey - 1, glowKey(I.pal));
    if (q.glint === 2) f = fx(f, GLINT_B, ex - 2, ey - 2, glowKey(I.pal));
    if (q.beam) {
      const rows: string[] = [];
      if (side) {
        const len = 31 - (ex + 3);
        rows.push('F'.repeat(len), (q.beam === 2 ? 'W' : 'X').repeat(len), 'F'.repeat(len));
        f = fx(f, rows, ex + 3, ey - 1, glowKey(I.pal));
      } else {
        for (let y = ey + 2; y < 31; y++) rows.push(q.beam === 2 ? 'FWX' : '.X.');
        f = fx(f, rows, ex - 1, ey + 2, glowKey(I.pal));
      }
    }
  }
  return f;
}

export const SEEDER_SPEC: MachineSpec<P> = {
  w: 32, h: 32, anchorX: 16, anchorY: 32, hover: 0.3,
  render,
  idle: [p({ ring: 0 }), p({ ring: 1, bob: -1 }), p({ ring: 2, bob: -1 }), p({ ring: 3 }), p({ ring: 4, bob: 1 }), p({ ring: 5, bob: 1 }), p({ ring: 6 }), p({ ring: 7 })],
  idleFps: 5,
  glitchAt: 5,
  move: [p({ ring: 0, bob: -1 }), p({ ring: 2 }), p({ ring: 4, bob: 1 }), p({ ring: 6 })],
  moveFps: 6,
  attack: [
    p({ open: 1, hot: true, glint: 1, flare: true, ring: 1 }),
    p({ open: 2, hot: true, glint: 2, flare: true, ring: 3, bob: -1 }),
    p({ open: 2, hot: true, beam: 2, ring: 5 }),
    p({ open: 1, beam: 1, ring: 7 }),
  ],
  attackFps: 6,
  attackDirs: ['down', 'right'],
  die: [p({ slump: 1, open: 1 }), p({ slump: 2 })],
  sparkAt: [13, 9],
};

export function seederSheet(id: string, mode: 'hushed' | 'crew'): SpriteSheet {
  return buildMachine(id, SEEDER_SPEC, SEEDER_PAL, mode);
}
