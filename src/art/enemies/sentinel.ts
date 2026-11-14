// enemy_sentinel / crew_sentinel — security turret. A domed sensor head on a short column, twin
// barrels slung under the visor, standing on a splayed tripod. 24×24 (body ~20 wide), feet on row 22.
// Stationary sweep: idle pans the head and runs a scan dot along the visor slit.
// Attack: barrels charge and the visor flares (warning), twin muzzle flash, recoil + smoke.
// Working colours: slate-blue armour, amber security livery, cyan visor.

import type { SpriteSheet } from '../../contracts/art';
import { PAL, clothRamp } from '../lib/index';
import {
  type Dir3, type Frame, type Inks, type MPal, type MachineSpec, GLINT_B, GLINT_S, GUNMETAL, OPTIC_CYAN, SMOKE_B, SMOKE_KEY,
  buildMachine, canvas, finish, fx, glowKey, ln, px, pxc, run, sphere, type Canvas,
} from './ekit';

export const SENTINEL_PAL: MPal = {
  shell: clothRamp('#4b6aa8'),
  trim: [PAL.amber[1], PAL.amber[2], PAL.amber[3], PAL.amber[4]],
  mech: GUNMETAL,
  optic: OPTIC_CYAN,
};

interface P { bob: number; yaw: number; scan: number; ph: number; hot: boolean; glint: 0 | 1 | 2; charge: boolean; fire: boolean; recoil: number; slump: number }
const D: P = { bob: 0, yaw: 0, scan: 2, ph: 0, hot: false, glint: 0, charge: false, fire: false, recoil: 0, slump: 0 };
const p = (o: Partial<P>): P => ({ ...D, ...o });

function tripodLeg(cv: Canvas, I: Inks, far: boolean, hx: number, hy: number, fx0: number, lift: number): void {
  const k = far ? I.KF : I.K;
  const kx = Math.round((hx + fx0) / 2) + (fx0 < hx ? -1 : fx0 > hx ? 1 : 0);
  const ky = hy + 2 - lift;
  ln(cv, hx, hy, kx, ky, 'd', k);
  ln(cv, kx, ky, fx0, 21 - lift, 'c', k);
  px(cv, kx, ky, '3', k);
  run(cv, fx0 - 1, fx0 + 1, 22 - lift, 'b', k);
  px(cv, fx0 - 1, 22 - lift, 'c', k);
}

function visor(cv: Canvas, I: Inks, x0: number, x1: number, y: number, scan: number, hot: boolean): void {
  const k = hot ? I.KH : I.K;
  run(cv, x0, x1, y, 'k', I.K);
  const n = x1 - x0 + 1;
  const at = x0 + Math.round((scan / 4) * (n - 1));
  for (let x = x0 + 1; x < x1; x++) if ((x - x0) % 2 === 0) px(cv, x, y, 'E', k);
  px(cv, at, y, 'X', k);
  if (at - 1 >= x0) px(cv, at - 1, y, 'F', k);
  if (at + 1 <= x1) px(cv, at + 1, y, 'F', k);
}

function front(q: P, I: Inks, back: boolean): Frame {
  const cv = canvas(24, 24);
  const s = q.slump;
  const hy = 9 + q.bob + s * 2 - q.recoil;
  const yaw = s ? 0 : q.yaw;
  const lL = q.ph === 1 ? 1 : 0, lR = q.ph === 3 ? 1 : 0;
  // tripod: far (centre) leg first, then the two splayed legs
  tripodLeg(cv, I, true, 12, 16, back ? 12 : 12, 0);
  tripodLeg(cv, I, false, 10, 15 + (s ? 1 : 0), 5 - s, lL);
  tripodLeg(cv, I, false, 14, 15 + (s ? 1 : 0), 18 + s, lR);
  // column
  for (let y = 12 + s; y <= 17; y++) { px(cv, 10, y, 'd', I.K); px(cv, 11, y, 'c', I.K); px(cv, 12, y, 'c', I.K); px(cv, 13, y, 'b', I.K); }
  run(cv, 9, 14, 17, 'b', I.K);
  const cx = 11.5 + yaw;
  sphere(cv, cx, hy, 6, 4.5, I.pal.shell);
  if (!back) {
    // barrels slung under the head, pointing at the viewer
    for (const bx of [8 + yaw, 14 + yaw]) {
      px(cv, bx, hy + 4, 'd', I.K); px(cv, bx + 1, hy + 4, 'c', I.K);
      px(cv, bx, hy + 5, 'c', I.K); px(cv, bx + 1, hy + 5, 'b', I.K);
      px(cv, bx, hy + 6, q.charge ? 'F' : 'a', q.charge ? I.KH : I.K); px(cv, bx + 1, hy + 6, q.charge ? 'E' : 'a', I.K);
    }
  }
  // livery stripes on the cheeks
  for (let y = hy - 3; y <= hy + 2; y++) { pxc(cv, Math.round(cx) - 5, y, 'r', I.K); pxc(cv, Math.round(cx) + 5, y, 'q', I.K); }
  pxc(cv, Math.round(cx) - 4, hy - 3, 's', I.K);
  if (!back) {
    run(cv, Math.round(cx) - 4, Math.round(cx) + 4, hy + 1, 'b', I.K, true);
    visor(cv, I, Math.round(cx) - 4, Math.round(cx) + 4, hy, s ? 2 : q.scan, q.hot);
  } else {
    // heat-sink fins and a status lamp
    for (const y of [hy - 1, hy + 1]) run(cv, Math.round(cx) - 3, Math.round(cx) + 3, y, 'k', I.K, true);
    for (const y of [hy, hy + 2]) run(cv, Math.round(cx) - 3, Math.round(cx) + 3, y, 'c', I.K, true);
    px(cv, Math.round(cx), hy - 3, 'E', q.hot ? I.KH : I.K);
  }
  let f = finish(cv, I.rs);
  if (!back) {
    const vx = Math.round(cx) - 4 + Math.round((q.scan / 4) * 8);
    if (q.glint === 1) f = fx(f, GLINT_S, vx - 1, hy - 1, glowKey(I.pal));
    if (q.glint === 2) f = fx(f, GLINT_B, vx - 2, hy - 2, glowKey(I.pal));
    if (q.fire) for (const bx of [8 + yaw, 14 + yaw]) f = fx(f, ['.F.', 'XWX', 'FXF', '.X.'], bx - 1, hy + 5, glowKey(I.pal));
    if (q.recoil) f = fx(f, SMOKE_B, 6 + yaw, hy + 6, SMOKE_KEY, false);
  } else {
    const lx = Math.round(cx);
    if (q.glint === 1) f = fx(f, GLINT_S, lx - 1, hy - 4, glowKey(I.pal));
    if (q.glint === 2) f = fx(f, GLINT_B, lx - 2, hy - 5, glowKey(I.pal));
    if (q.fire) { f = fx(f, ['X'], 6 + yaw, hy + 5, glowKey(I.pal)); f = fx(f, ['X'], 17 + yaw, hy + 5, glowKey(I.pal)); }
  }
  return f;
}

function side(q: P, I: Inks): Frame {
  const cv = canvas(24, 24);
  const s = q.slump;
  const hy = 9 + q.bob + s * 2;
  const hx = 10 - q.recoil;
  const lA = q.ph === 1 ? 1 : 0, lB = q.ph === 3 ? 1 : 0;
  tripodLeg(cv, I, true, 12, 16, 13, 0);
  tripodLeg(cv, I, false, 9, 15, 4 - s, lB);
  for (let y = 12 + s; y <= 17; y++) { px(cv, 9, y, 'd', I.K); px(cv, 10, y, 'c', I.K); px(cv, 11, y, 'c', I.K); px(cv, 12, y, 'b', I.K); }
  // barrels pointing right (droop to the ground when slumped)
  const by = hy + 2;
  if (s) {
    ln(cv, hx + 4, by, hx + 8, by + 4, 'c', I.K); ln(cv, hx + 4, by + 1, hx + 7, by + 5, 'b', I.K);
  } else {
    run(cv, hx + 4, hx + 11, by, 'd', I.K); run(cv, hx + 4, hx + 11, by + 1, 'b', I.K);
    run(cv, hx + 4, hx + 10, by + 2, 'c', I.K); run(cv, hx + 4, hx + 10, by + 3, 'a', I.K);
    px(cv, hx + 12, by, 'c', I.K); px(cv, hx + 12, by + 1, q.charge ? 'F' : 'a', q.charge ? I.KH : I.K);
    px(cv, hx + 11, by + 3, q.charge ? 'E' : 'a', I.K);
  }
  sphere(cv, hx + 0.5, hy, 5.5, 4.5, I.pal.shell);
  for (let y = hy - 3; y <= hy + 3; y++) pxc(cv, hx - 2, y, 'r', I.K);
  pxc(cv, hx - 1, hy - 4, 's', I.K);
  // visor wraps the front
  const k = q.hot ? I.KH : I.K;
  run(cv, hx + 3, hx + 5, hy - 1, 'k', I.K, true);
  px(cv, hx + 4, hy - 1, s ? 'E' : 'X', k); px(cv, hx + 5, hy - 1, 'F', k); px(cv, hx + 3, hy - 1, 'E', k);
  tripodLeg(cv, I, false, 12, 15, 17 + s, lA);
  let f = finish(cv, I.rs);
  if (q.glint === 1) f = fx(f, GLINT_S, hx + 3, hy - 2, glowKey(I.pal));
  if (q.glint === 2) f = fx(f, GLINT_B, hx + 2, hy - 3, glowKey(I.pal));
  if (q.fire) f = fx(f, ['.X', 'FW', 'XW', '.X'], hx + 11, by - 1, glowKey(I.pal));
  if (q.recoil) f = fx(f, SMOKE_B, hx + 11, by - 4, SMOKE_KEY, false);
  return f;
}

function render(d: Dir3, q: P, I: Inks): Frame {
  return d === 'right' ? side(q, I) : front(q, I, d === 'up');
}

export const SENTINEL_SPEC: MachineSpec<P> = {
  w: 24, h: 24, anchorX: 12, anchorY: 24,
  render,
  // the sweep: pan left → right → left, scan dot leading the turn
  idle: [
    p({ yaw: -1, scan: 0 }), p({ yaw: -1, scan: 1 }), p({ yaw: 0, scan: 2 }), p({ yaw: 1, scan: 3 }),
    p({ yaw: 1, scan: 4 }), p({ yaw: 1, scan: 3 }), p({ yaw: 0, scan: 2 }), p({ yaw: -1, scan: 1 }),
  ],
  idleFps: 6,
  glitchAt: 5,
  move: [p({ ph: 0 }), p({ ph: 1, bob: -1 }), p({ ph: 2 }), p({ ph: 3, bob: -1 })],
  moveFps: 7,
  attack: [
    p({ hot: true, glint: 1, charge: true }),
    p({ hot: true, glint: 2, charge: true }),
    p({ hot: true, fire: true }),
    p({ recoil: 1 }),
  ],
  attackFps: 7,
  attackDirs: ['down', 'up', 'right'],
  die: [p({ slump: 1 }), p({ slump: 2 })],
  sparkAt: [9, 6],
};

export function sentinelSheet(id: string, mode: 'hushed' | 'crew'): SpriteSheet {
  return buildMachine(id, SENTINEL_SPEC, SENTINEL_PAL, mode);
}
