// enemy_brute / crew_brute — heavy loader mech. Hunched cargo chassis, a sunken sensor cab between
// two hazard-striped shoulder rams, long forearms ending in fork clamps that nearly drag on the
// ground, twin exhaust stacks. 32×32, feet on row 30.
// Shockwave: raises both clamps overhead (warning), slams them down, ground ring + dust.
// Working colours: industrial yellow, black-and-yellow hazard stripes, green optics.

import type { SpriteSheet } from '../../contracts/art';
import { PAL } from '../lib/index';
import {
  type Dir3, type Frame, type Inks, type MPal, type MachineSpec, GLINT_B, GLINT_S, GUNMETAL, OPTIC_GREEN, SMOKE_A, SMOKE_B, SMOKE_KEY,
  buildMachine, canvas, finish, fx, glowKey, ln, px, pxc, run, sphere, type Canvas, type Ink,
} from './ekit';

const LOADER = ['#4a3008', '#8a5a12', '#d29a24', '#f6c64a', '#ffe9a0'] as const;
export const BRUTE_PAL: MPal = {
  shell: LOADER,
  trim: [PAL.orange[1], PAL.orange[2], PAL.orange[3], PAL.orange[4]],
  mech: GUNMETAL,
  optic: OPTIC_GREEN,
};

type Arms = 'hang' | 'raise' | 'slam';
interface P { bob: number; ph: number; arms: Arms; swing: number; hot: boolean; glint: 0 | 1 | 2; wave: number; slump: number }
const D: P = { bob: 0, ph: 0, arms: 'hang', swing: 0, hot: false, glint: 0, wave: 0, slump: 0 };
const p = (o: Partial<P>): P => ({ ...D, ...o });

/** Thick limb: parallel 1-px lines, one letter per column (left = lit). */
function limb(cv: Canvas, x0: number, y0: number, x1: number, y1: number, cols: string, k: Ink): void {
  for (let i = 0; i < cols.length; i++) ln(cv, x0 + i, y0, x1 + i, y1, cols[i]!, k);
}

/** Fork clamp (two tines) at (x, y) pointing down; `up` points them up. */
function clamp(cv: Canvas, x: number, y: number, k: Ink, up = false): void {
  const rows = up
    ? ['d..d.', 'd..c.', 'dccbb', '.cbb.']
    : ['.dcc.', 'dccbb', 'd..b.', 'd..b.'];
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') px(cv, x + i, y + j, r[i]!, k); });
}

function stripes(cv: Canvas, x0: number, y0: number, w: number, h: number, k: Ink): void {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    if (((x + y) >> 1) % 2 === 0) pxc(cv, x, y, x < x0 + w / 2 ? '4' : '3', k);
    else pxc(cv, x, y, 'b', k);
  }
}

function legs(cv: Canvas, I: Inks, q: P, xl: number, xr: number): void {
  const lL = q.ph === 1 ? 2 : 0, lR = q.ph === 3 ? 2 : 0;
  for (const [x, l] of [[xl, lL], [xr, lR]] as const) {
    for (let y = 23; y <= 27 - l; y++) { px(cv, x, y, 'd', I.K); px(cv, x + 1, y, 'c', I.K); px(cv, x + 2, y, 'c', I.K); px(cv, x + 3, y, 'b', I.K); }
    run(cv, x - 1, x + 4, 28 - l, '3', I.K); run(cv, x - 1, x + 4, 29 - l, '2', I.K); run(cv, x - 1, x + 4, 30 - l, '1', I.K);
    px(cv, x - 1, 28 - l, '4', I.K);
  }
}

function front(q: P, I: Inks, back: boolean): Frame {
  const cv = canvas(32, 32);
  const s = q.slump;
  const lean = q.arms === 'raise' ? -1 : q.arms === 'slam' ? 2 : 0;
  const ty = 15 + q.bob + lean + s * 2;
  legs(cv, I, q, 9, 19);
  // exhaust stacks behind the shoulders
  for (const x of [10, 20]) {
    for (let y = ty - 10; y <= ty - 5; y++) { px(cv, x, y, 'd', I.K); px(cv, x + 1, y, 'b', I.K); }
    run(cv, x, x + 1, ty - 11, 'a', I.K);
  }
  // chassis
  sphere(cv, 15.5, ty, 9, 7, I.pal.shell);
  run(cv, 9, 22, ty + 6, '1', I.K, true);
  // pelvis
  run(cv, 11, 20, ty + 7, 'c', I.K); run(cv, 11, 20, ty + 8, 'b', I.K);
  if (!back) {
    // sunken cab: dark glass, two optics, grille below
    run(cv, 12, 19, ty - 4, '1', I.K, true);
    run(cv, 12, 19, ty - 3, 'k', I.K); run(cv, 12, 19, ty - 2, 'k', I.K);
    const k = q.hot ? I.KH : I.K;
    px(cv, 13, ty - 3, 'F', k); px(cv, 14, ty - 3, 'X', k); px(cv, 14, ty - 2, 'E', k);
    px(cv, 17, ty - 3, 'X', k); px(cv, 18, ty - 3, 'F', k); px(cv, 17, ty - 2, 'E', k);
    for (const y of [ty + 1, ty + 3]) run(cv, 12, 19, y, 'b', I.K, true);
    for (const y of [ty + 2]) run(cv, 12, 19, y, 'c', I.K, true);
  } else {
    // radiator + spine
    for (let y = ty - 3; y <= ty + 3; y += 2) run(cv, 11, 20, y, 'k', I.K, true);
    for (let y = ty - 2; y <= ty + 4; y += 2) run(cv, 11, 20, y, 'c', I.K, true);
    px(cv, 15, ty - 5, 'E', I.K); px(cv, 16, ty - 5, 'E', I.K);
  }
  // forearms in front of the chassis (dark seam on the inner edge), under the shoulder rams
  const sy = ty - 3 + (q.arms === 'raise' ? -1 : 0);
  const sw = q.swing;
  if (q.arms === 'hang') {
    const yL = 23 - Math.max(0, sw) + s, yR = 23 - Math.max(0, -sw) + s;
    limb(cv, 1, sy + 2, 1, yL - 1, '4332a', I.K);
    limb(cv, 26, sy + 2, 26, yR - 1, 'a4322', I.K);
    clamp(cv, 1, yL, I.K);
    clamp(cv, 26, yR, I.K);
  }
  if (q.arms === 'slam') {
    limb(cv, 1, sy + 2, 1, 25, '4332a', I.K);
    limb(cv, 26, sy + 2, 26, 25, 'a4322', I.K);
    clamp(cv, 1, 26, I.K); clamp(cv, 26, 26, I.K);
  }
  if (q.arms === 'raise') {
    limb(cv, 1, sy, 2, 5, '4332a', I.K);
    limb(cv, 26, sy, 25, 5, 'a4322', I.K);
    clamp(cv, 2, 1, I.K, true);
    clamp(cv, 25, 1, I.K, true);
  }
  // shoulder rams with hazard stripes
  sphere(cv, 5.5, sy, 4.5, 4, I.pal.shell);
  sphere(cv, 25.5, sy, 4.5, 4, I.pal.shell);
  stripes(cv, 2, sy - 1, 7, 2, I.K);
  stripes(cv, 23, sy - 1, 7, 2, I.K);
  let f = finish(cv, I.rs);
  if (!back) {
    if (q.glint === 1) f = fx(f, GLINT_S, 13, ty - 4, glowKey(I.pal));
    if (q.glint === 2) { f = fx(f, GLINT_B, 12, ty - 5, glowKey(I.pal)); f = fx(f, GLINT_B, 15, ty - 5, glowKey(I.pal)); }
  }
  if (q.wave) f = shock(f, I, q.wave);
  return f;
}

/** Ground shockwave: glowing arcs + dust thrown out to both sides. */
function shock(f: Frame, I: Inks, w: number): Frame {
  const gk = glowKey(I.pal);
  if (w === 1) {
    f = fx(f, ['X.F.X..........X.F.X', '.FXWXF........FXWXF.'], 6, 29, gk);
    f = fx(f, SMOKE_A, 0, 24, SMOKE_KEY, false);
    f = fx(f, SMOKE_A, 28, 24, SMOKE_KEY, false);
  } else {
    f = fx(f, ['F......................F', '.X....................X.'], 4, 29, gk);
    f = fx(f, SMOKE_B, 0, 21, SMOKE_KEY, false);
    f = fx(f, SMOKE_B, 28, 21, SMOKE_KEY, false);
  }
  return f;
}

function side(q: P, I: Inks): Frame {
  const cv = canvas(32, 32);
  const s = q.slump;
  const lean = q.arms === 'raise' ? -1 : q.arms === 'slam' ? 2 : 0;
  const ty = 15 + q.bob + lean + s * 2;
  const st = q.ph === 1 ? 2 : q.ph === 3 ? -2 : 0;
  // far leg + far arm (darker)
  for (let y = 23; y <= 27; y++) { px(cv, 15 - st, y, 'c', I.KF); px(cv, 16 - st, y, 'c', I.KF); px(cv, 17 - st, y, 'b', I.KF); }
  run(cv, 14 - st, 19 - st, 28, '2', I.KF); run(cv, 14 - st, 19 - st, 29, '1', I.KF); run(cv, 14 - st, 19 - st, 30, '1', I.KF);
  if (q.arms === 'hang') { limb(cv, 12, ty, 11 - s + q.swing, 23 + s, '322', I.KF); clamp(cv, 10 - s + q.swing, 23 + s, I.KF); }
  // exhaust stacks at the back
  for (const x of [7, 10]) {
    for (let y = ty - 11; y <= ty - 4; y++) { px(cv, x, y, 'd', I.K); px(cv, x + 1, y, 'b', I.K); }
    run(cv, x, x + 1, ty - 12, 'a', I.K);
  }
  sphere(cv, 13.5, ty, 8.5, 7, I.pal.shell);
  for (let y = ty - 3; y <= ty + 3; y += 2) run(cv, 7, 11, y, 'b', I.K, true);
  // cab at the front
  const cx = 20;
  sphere(cv, cx + 1, ty - 3, 3.5, 3, I.pal.shell);
  run(cv, cx + 2, cx + 4, ty - 3, 'k', I.K); run(cv, cx + 2, cx + 4, ty - 2, 'k', I.K);
  const k = q.hot ? I.KH : I.K;
  px(cv, cx + 3, ty - 3, 'X', k); px(cv, cx + 4, ty - 3, 'F', k); px(cv, cx + 3, ty - 2, 'E', k);
  // near leg
  for (let y = 23; y <= 27; y++) { px(cv, 12 + st, y, 'd', I.K); px(cv, 13 + st, y, 'c', I.K); px(cv, 14 + st, y, 'c', I.K); px(cv, 15 + st, y, 'b', I.K); }
  run(cv, 11 + st, 17 + st, 28, '3', I.K); run(cv, 11 + st, 17 + st, 29, '2', I.K); run(cv, 11 + st, 17 + st, 30, '1', I.K);
  // shoulder ram + near arm
  const sy = ty - 3 + (q.arms === 'raise' ? -1 : 0);
  sphere(cv, 15, sy, 4.5, 4, I.pal.shell);
  stripes(cv, 11, sy - 1, 9, 2, I.K);
  if (q.arms === 'hang') { limb(cv, 14, sy + 2, 16 + s - q.swing, 22 + s, 'a433a', I.K); clamp(cv, 16 + s - q.swing, 23 + s, I.K); }
  if (q.arms === 'raise') { limb(cv, 13, sy - 2, 12, 5, 'a433a', I.K); clamp(cv, 12, 1, I.K, true); }
  if (q.arms === 'slam') { limb(cv, 15, sy + 1, 23, 25, 'a433a', I.K); clamp(cv, 24, 26, I.K); }
  let f = finish(cv, I.rs);
  if (q.glint === 1) f = fx(f, GLINT_S, cx + 2, ty - 4, glowKey(I.pal));
  if (q.glint === 2) f = fx(f, GLINT_B, cx + 1, ty - 5, glowKey(I.pal));
  if (q.wave) f = shock(f, I, q.wave);
  return f;
}

function render(d: Dir3, q: P, I: Inks): Frame {
  return d === 'right' ? side(q, I) : front(q, I, d === 'up');
}

export const BRUTE_SPEC: MachineSpec<P> = {
  w: 32, h: 32, anchorX: 16, anchorY: 32,
  render,
  idle: [p({}), p({ bob: 1 }), p({ bob: 1 }), p({}), p({ swing: 1 }), p({})],
  idleFps: 4,
  glitchAt: 3,
  move: [p({ ph: 0, bob: 1 }), p({ ph: 1, swing: 1 }), p({ ph: 2, bob: 1 }), p({ ph: 3, swing: -1 })],
  moveFps: 5,
  attack: [
    p({ arms: 'raise', hot: true, glint: 1 }),
    p({ arms: 'raise', hot: true, glint: 2, bob: -1 }),
    p({ arms: 'slam', hot: true, wave: 1 }),
    p({ arms: 'slam', wave: 2 }),
  ],
  attackFps: 5,
  attackDirs: ['down', 'up', 'right'],
  die: [p({ slump: 1, swing: 1 }), p({ slump: 2 })],
  sparkAt: [13, 9],
};

export function bruteSheet(id: string, mode: 'hushed' | 'crew'): SpriteSheet {
  return buildMachine(id, BRUTE_SPEC, BRUTE_PAL, mode);
}
