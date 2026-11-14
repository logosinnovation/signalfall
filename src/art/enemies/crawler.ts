// enemy_crawler / crew_crawler — maintenance crawler. A low beetle dome on four jointed legs with a
// pair of service mandibles and a bent sensor whip. 16×16, feet on row 14.
// Melee lunge: rears up with mandibles spread and optics flaring (warning), then snaps forward.
// Working colours: teal shell, safety-orange stripe, green optics.

import type { SpriteSheet } from '../../contracts/art';
import { PAL, clothRamp } from '../lib/index';
import {
  type Dir3, type Frame, type Inks, type MPal, type MachineSpec, GLINT_B, GLINT_S, GUNMETAL, OPTIC_GREEN,
  buildMachine, canvas, finish, fx, glowKey, ln, px, pxc, run, sphere, type Canvas,
} from './ekit';

export const CRAWLER_PAL: MPal = {
  shell: clothRamp('#2a8f8a'),
  trim: [PAL.orange[1], PAL.orange[2], PAL.orange[3], PAL.orange[4]],
  mech: GUNMETAL,
  optic: OPTIC_GREEN,
};

interface P {
  bob: number;
  ph: number;          // gait phase 0..3
  claw: 'c' | 'o' | 'w' | 's'; // closed, open, wide (rearing), snap
  rear: number;        // body raised (px) — wind-up
  lunge: number;       // body thrust forward/down (px) — strike
  hot: boolean;
  glint: 0 | 1 | 2;
  slump: number;       // 0..2 powered-down collapse
  ant: number;         // antenna sway -1..1
}
const D: P = { bob: 0, ph: 0, claw: 'c', rear: 0, lunge: 0, hot: false, glint: 0, slump: 0, ant: 0 };
const p = (o: Partial<P>): P => ({ ...D, ...o });

/** Leg from hip through knee to foot (upper segment lighter). */
function leg(cv: Canvas, I: Inks, far: boolean, hip: [number, number], knee: [number, number], foot: [number, number]): void {
  const k = far ? I.KF : I.K;
  ln(cv, hip[0], hip[1], knee[0], knee[1], 'd', k);
  ln(cv, knee[0], knee[1], foot[0], foot[1], 'c', k);
  px(cv, knee[0], knee[1], '3', k);
  px(cv, foot[0], foot[1], 'd', k);
}

function lift(ph: number, side: 0 | 1, pair: 0 | 1): number {
  // diagonal gait: (L-back, R-front) lift on ph 1, (L-front, R-back) on ph 3
  if (ph === 1) return (side === 0) === (pair === 0) ? 1 : 0;
  if (ph === 3) return (side === 0) === (pair === 1) ? 1 : 0;
  return 0;
}

function frontBack(q: P, I: Inks, back: boolean): Frame {
  const cv = canvas(16, 16);
  const s = q.slump;
  const by = 8 + q.bob - q.rear + q.lunge + Math.min(1, s);
  // legs (both sides, symmetric) — splay out flat when slumped
  for (const side of [0, 1] as const) {
    const X = (x: number): number => (side === 0 ? x : 15 - x);
    const l0 = lift(q.ph, side, 0), l1 = lift(q.ph, side, 1);
    if (s >= 2) {
      leg(cv, I, false, [X(4), by], [X(2), by + 1], [X(1), 14]);
      leg(cv, I, false, [X(5), by + 2], [X(3), by + 3], [X(2), 14]);
      continue;
    }
    // outer leg: a chunky two-pixel limb flaring out from the shoulder, then planting straight down
    leg(cv, I, false, [X(3), by + 1], [X(1), by + 1 - l0 + s], [X(1), 13 - l0]);
    ln(cv, X(2), by + 2, X(2), 13 - l0, 'd', I.K);
    // inner leg: darker, tucked under the belly so it reads as depth, not a second comb tooth
    leg(cv, I, true, [X(5), by + 3], [X(5), by + 4 - l1 + s], [X(4), 14 - l1]);
  }
  // sensor whip (left of crown facing down, right facing up)
  const ax = back ? 15 - 6 : 6;
  const tipx = back ? 15 - (4 + q.ant) : 4 + q.ant;
  if (s < 2) {
    ln(cv, ax, by - 4, back ? ax + 1 : ax - 1, by - 5, 'c', I.K);
    ln(cv, back ? ax + 1 : ax - 1, by - 5, tipx, Math.max(1, by - 6), 'b', I.K);
  } else {
    ln(cv, ax, by - 4, back ? ax + 2 : ax - 2, by - 3, 'b', I.K);
  }
  // dome
  sphere(cv, 7.5, by, 5, 4, I.pal.shell);
  // safety stripe across the crown (lit half lighter)
  for (let x = 3; x <= 12; x++) pxc(cv, x, by - 2, x < 7 ? 's' : 'r', I.K);
  for (let x = 3; x <= 12; x++) pxc(cv, x, by - 1, x < 6 ? 'r' : 'q', I.K);
  if (!back) {
    // face plate + mandibles
    run(cv, 4, 11, by + 2, 'k', I.K);
    run(cv, 5, 10, by + 3, 'b', I.K);
    const my = by + 3;
    if (q.claw === 'c') { px(cv, 5, my + 1, 'd', I.K); px(cv, 6, my + 2, 'c', I.K); px(cv, 10, my + 1, 'd', I.K); px(cv, 9, my + 2, 'c', I.K); }
    if (q.claw === 'o') { px(cv, 4, my + 1, 'd', I.K); px(cv, 4, my + 2, 'c', I.K); px(cv, 11, my + 1, 'd', I.K); px(cv, 11, my + 2, 'c', I.K); }
    if (q.claw === 'w') { px(cv, 3, my, 'd', I.K); px(cv, 2, my - 1, 'd', I.K); px(cv, 12, my, 'd', I.K); px(cv, 13, my - 1, 'd', I.K); px(cv, 3, my + 1, 'c', I.K); px(cv, 12, my + 1, 'c', I.K); }
    if (q.claw === 's') { px(cv, 6, my + 1, 'd', I.K); px(cv, 7, my + 2, 'c', I.K); px(cv, 9, my + 1, 'd', I.K); px(cv, 8, my + 2, 'c', I.K); }
    if (q.claw === 'c' && s >= 1) { /* drooping handled by slump offset */ }
    // optics
    const k = q.hot ? I.KH : I.K;
    px(cv, 5, by + 2, 'F', k); px(cv, 6, by + 2, 'X', k);
    px(cv, 9, by + 2, 'X', k); px(cv, 10, by + 2, 'F', k);
  } else {
    // vent grille + tail lamp
    run(cv, 5, 10, by + 1, 'k', I.K, true);
    run(cv, 5, 10, by + 2, 'c', I.K, true);
    run(cv, 6, 9, by + 3, 'k', I.K, true);
    const kb = q.hot ? I.KH : I.K;
    px(cv, 7, by + 3, 'E', kb); px(cv, 8, by + 3, 'E', kb);
  }
  if (s < 2) px(cv, back ? 15 - tipx : tipx, Math.max(1, by - 6), 'E', I.K);
  let f = finish(cv, I.rs);
  f = warn(f, q, I, back ? [8, by + 3] : [9, by + 0]);
  if (q.claw === 's' && !back) f = fx(f, ['F.F', '.W.'], 6, by + 4, glowKey(I.pal));
  return f;
}

function warn(f: Frame, q: P, I: Inks, at: [number, number]): Frame {
  if (q.glint === 1) return fx(f, GLINT_S, at[0] - 1, at[1] - 1, glowKey(I.pal));
  if (q.glint === 2) return fx(f, GLINT_B, at[0] - 2, at[1] - 2, glowKey(I.pal));
  return f;
}

function side(q: P, I: Inks): Frame {
  const cv = canvas(16, 16);
  const s = q.slump;
  const by = 8 + q.bob - q.rear + s;
  const bx = 7 - (q.rear > 0 ? 1 : 0);
  // far legs (darker), then near legs
  const hips = [bx - 3, bx + 2];
  hips.forEach((hx, i) => {
    const l = q.ph === 1 ? (i % 2) : q.ph === 3 ? 1 - (i % 2) : 0;
    const st = q.ph === 1 ? (i % 2 ? 1 : -1) : q.ph === 3 ? (i % 2 ? -1 : 1) : 0;
    if (s >= 2) leg(cv, I, true, [hx + 1, by + 2], [hx + 2, by + 3], [hx + 3, 14]);
    else leg(cv, I, true, [hx + 1, by + 2], [hx + 2 - st, by - 1 + s], [hx + 2 - st, 14 - (1 - l)]);
  });
  // whip from the rear crown
  if (s < 2) {
    ln(cv, bx - 3, by - 3, Math.max(2, bx - 5), Math.max(2, by - 5), 'c', I.K);
    px(cv, Math.max(1, bx - 6 + q.ant), Math.max(1, by - 6), 'E', I.K);
  }
  sphere(cv, bx + 0.5, by, 5.5, 3.5, I.pal.shell);
  for (let x = bx - 4; x <= bx + 4; x++) pxc(cv, x, by - 2, x < bx ? 's' : 'r', I.K);
  for (let x = bx - 5; x <= bx + 4; x++) pxc(cv, x, by - 1, x < bx - 1 ? 'r' : 'q', I.K);
  // head plate at the front
  px(cv, bx + 5, by + 1, 'k', I.K); px(cv, bx + 4, by + 1, 'k', I.K); px(cv, bx + 4, by + 2, 'b', I.K); px(cv, bx + 5, by + 2, 'b', I.K);
  // mandible forward
  const mx = bx + 6, my = by + 2;
  if (q.claw === 'c' || s > 0) { px(cv, mx, my, 'd', I.K); px(cv, mx + 1, my + 1, 'c', I.K); }
  if (q.claw === 'o') { px(cv, mx, my - 1, 'd', I.K); px(cv, mx + 1, my - 1, 'c', I.K); px(cv, mx, my + 1, 'd', I.K); px(cv, mx + 1, my + 1, 'c', I.K); }
  if (q.claw === 'w') { px(cv, mx, my - 2, 'd', I.K); px(cv, mx, my - 3, 'c', I.K); px(cv, mx, my + 1, 'd', I.K); px(cv, mx + 1, my + 2, 'c', I.K); }
  if (q.claw === 's') { px(cv, mx, my, 'd', I.K); px(cv, mx + 1, my, 'c', I.K); }
  hips.forEach((hx, i) => {
    const l = q.ph === 1 ? 1 - (i % 2) : q.ph === 3 ? (i % 2) : 0;
    const st = q.ph === 1 ? (i % 2 ? -1 : 1) : q.ph === 3 ? (i % 2 ? 1 : -1) : 0;
    if (s >= 2) leg(cv, I, false, [hx, by + 2], [hx - 1, by + 3], [hx - 2, 14]);
    else leg(cv, I, false, [hx, by + 2], [hx - 1 + st, by + s], [hx - 1 + st, 14 - l]);
  });
  const k = q.hot ? I.KH : I.K;
  px(cv, bx + 5, by + 1, 'X', k); px(cv, bx + 4, by + 1, 'F', k);
  let f = finish(cv, I.rs);
  f = warn(f, q, I, [bx + 5, by + 1]);
  if (q.claw === 's') f = fx(f, ['F', 'W', 'F'], mx + 1, my - 1, glowKey(I.pal));
  return f;
}

function render(d: Dir3, q: P, I: Inks): Frame {
  if (d === 'right') return side(q, I);
  return frontBack(q, I, d === 'up');
}

export const CRAWLER_SPEC: MachineSpec<P> = {
  w: 16, h: 16, anchorX: 8, anchorY: 16,
  render,
  idle: [p({}), p({ ant: 1 }), p({ bob: 1, ant: 1 }), p({ bob: 1 }), p({ ant: -1 }), p({})],
  idleFps: 5,
  glitchAt: 3,
  move: [p({ ph: 0 }), p({ ph: 1, bob: -1, claw: 'o' }), p({ ph: 2 }), p({ ph: 3, bob: -1, claw: 'o' })],
  moveFps: 10,
  attack: [
    p({ rear: 1, claw: 'w', hot: true, glint: 1 }),
    p({ rear: 2, claw: 'w', hot: true, glint: 2 }),
    p({ lunge: 1, claw: 's', hot: true }),
    p({ lunge: 1, claw: 'o' }),
  ],
  attackFps: 8,
  attackDirs: ['down', 'up', 'right'],
  die: [p({ slump: 1, claw: 'o' }), p({ slump: 2, claw: 'c' })],
  sparkAt: [5, 4],
};

export function crawlerSheet(id: string, mode: 'hushed' | 'crew'): SpriteSheet {
  return buildMachine(id, CRAWLER_SPEC, CRAWLER_PAL, mode);
}
