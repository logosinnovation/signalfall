// enemy_swarmling / crew_swarmling — micro-bots that hunt in groups. A round tick of a body with one
// big optic, two whip antennae and four needle legs. 12×12 (body 8-10 px), feet on row 10.
// Attack: squats flat with the optic flaring (warning), springs up and bites.
// Working colours: copper shell, teal trim, cyan optic.

import type { SpriteSheet } from '../../contracts/art';
import { PAL, clothRamp } from '../lib/index';
import {
  type Dir3, type Frame, type Inks, type MPal, type MachineSpec, GLINT_S, GUNMETAL, OPTIC_CYAN,
  buildMachine, canvas, finish, fx, glowKey, ln, px, pxc, sphere,
} from './ekit';

export const SWARM_PAL: MPal = {
  shell: clothRamp('#c06a34'),
  trim: [PAL.cyan[0], PAL.cyan[1], PAL.cyan[2], PAL.cyan[3]],
  mech: GUNMETAL,
  optic: OPTIC_CYAN,
};

interface P { bob: number; ph: number; squash: number; leap: number; hot: boolean; glint: 0 | 1 | 2; bite: boolean; slump: number }
const D: P = { bob: 0, ph: 0, squash: 0, leap: 0, hot: false, glint: 0, bite: false, slump: 0 };
const p = (o: Partial<P>): P => ({ ...D, ...o });

function render(d: Dir3, q: P, I: Inks): Frame {
  const cv = canvas(12, 12);
  const s = q.slump;
  const cy = Math.max(4, 5 + q.bob + q.squash - q.leap + s);
  const ry = 3 - (q.squash > 0 ? 1 : 0);
  const side = d === 'right';
  const cx = side ? 5.5 : 5.5;
  // legs: an outer hooked leg and an inner stub per side
  const tuck = q.leap > 0;
  for (const sd of [0, 1] as const) {
    const X = (x: number): number => (sd === 0 ? x : 11 - x);
    const k = side && sd === 1 ? I.KF : I.K;
    if (s >= 1) {
      ln(cv, X(2), cy + 2, X(0) + (sd ? -1 : 1), 10, 'd', k);
      px(cv, X(4), cy + 3, 'c', k);
      continue;
    }
    if (tuck) { px(cv, X(2), cy + 3, 'd', k); px(cv, X(4), cy + 3, 'c', k); continue; }
    const a = (q.ph === 1 && sd === 0) || (q.ph === 3 && sd === 1) ? 1 : 0;
    const st = side ? (q.ph === 1 ? (sd ? 1 : -1) : q.ph === 3 ? (sd ? -1 : 1) : 0) : 0;
    px(cv, X(2), cy + 3, 'd', k);
    ln(cv, Math.min(10, Math.max(1, X(1) + st)), cy + 4, Math.min(10, Math.max(1, X(1) + st)), 10 - a, 'c', k);
    ln(cv, X(4), cy + 3, X(4) - (side ? st : 0), 10 - (1 - a) * (q.ph % 2), 'd', k);
  }
  // antennae
  if (s < 1) {
    const sw = q.ph % 2;
    if (side) {
      ln(cv, 6, cy - 3, 8, Math.max(1, cy - 4 + sw), 'c', I.K); px(cv, 9, Math.max(1, cy - 4 + sw), 'r', I.K);
      ln(cv, 4, cy - 3, 3, Math.max(1, cy - 4), 'c', I.KF);
    } else {
      ln(cv, 4, cy - 3, 3, Math.max(1, cy - 4 + sw), 'c', I.K); px(cv, 2, Math.max(1, cy - 4 + sw), 'r', I.K);
      ln(cv, 7, cy - 3, 8, Math.max(1, cy - 4 + (1 - sw)), 'c', I.K); px(cv, 9, Math.max(1, cy - 4 + (1 - sw)), 'r', I.K);
    }
  } else {
    ln(cv, 4, cy - 2, 2, cy - 1, 'c', I.K); ln(cv, 7, cy - 2, 9, cy - 1, 'c', I.K);
  }
  sphere(cv, cx, cy, 3.5, ry, I.pal.shell);
  // trim belly band
  for (let x = 2; x <= 9; x++) pxc(cv, x, cy + ry, x < 5 ? 'r' : 'q', I.K);
  const k = q.hot ? I.KH : I.K;
  if (d === 'down') {
    // one round optic in a dark socket
    px(cv, 5, cy - 1, 'k', I.K); px(cv, 6, cy - 1, 'k', I.K);
    px(cv, 4, cy, 'k', I.K); px(cv, 5, cy, 'X', k); px(cv, 6, cy, 'F', k); px(cv, 7, cy, 'k', I.K);
    px(cv, 4, cy + 1, 'k', I.K); px(cv, 5, cy + 1, 'F', k); px(cv, 6, cy + 1, 'E', k); px(cv, 7, cy + 1, 'k', I.K);
    px(cv, 5, cy + 2, 'k', I.K); px(cv, 6, cy + 2, 'k', I.K);
    if (q.bite) { px(cv, 4, cy + 2, 'd', I.K); px(cv, 7, cy + 2, 'd', I.K); }
  } else if (d === 'up') {
    pxc(cv, 4, cy, 'k', I.K); pxc(cv, 5, cy, 'c', I.K); pxc(cv, 6, cy, 'k', I.K); pxc(cv, 7, cy, 'c', I.K);
    px(cv, 5, cy + 2, 'E', k); px(cv, 6, cy + 2, 'E', k);
  } else {
    px(cv, 8, cy - 1, 'k', I.K); px(cv, 8, cy, 'X', k); px(cv, 9, cy, 'F', k); px(cv, 8, cy + 1, 'E', k);
    if (q.bite) { px(cv, 9, cy + 2, 'd', I.K); px(cv, 10, cy + 2, 'c', I.K); }
  }
  let f = finish(cv, I.rs);
  const ex = d === 'right' ? 8 : 5;
  if (d === 'up' && q.glint) f = fx(f, GLINT_S, 4, cy + 1, glowKey(I.pal));
  if (d !== 'up' && q.glint === 1) f = fx(f, ['X'], ex + 1, cy - 2, glowKey(I.pal));
  if (d !== 'up' && q.glint === 2) f = fx(f, GLINT_S, ex, cy - 1, glowKey(I.pal));
  if (q.bite) f = fx(f, ['XWX'], d === 'right' ? 8 : 4, d === 'right' ? cy + 2 : cy + 3, glowKey(I.pal));
  return f;
}

export const SWARM_SPEC: MachineSpec<P> = {
  w: 12, h: 12, anchorX: 6, anchorY: 12,
  render,
  idle: [p({}), p({ ph: 1 }), p({ bob: 1 }), p({ ph: 3 }), p({ bob: 1 })],
  idleFps: 7,
  glitchAt: 2,
  move: [p({ ph: 0, bob: -1 }), p({ ph: 1 }), p({ ph: 2, bob: -1 }), p({ ph: 3 })],
  moveFps: 14,
  attack: [p({ squash: 1, hot: true, glint: 1 }), p({ squash: 1, hot: true, glint: 2 }), p({ leap: 2, bite: true, hot: true }), p({ bob: 0 })],
  attackFps: 10,
  attackDirs: ['down', 'up', 'right'],
  die: [p({ squash: 1 }), p({ slump: 1 })],
  sparkAt: [3, 3],
};

export function swarmlingSheet(id: string, mode: 'hushed' | 'crew'): SpriteSheet {
  return buildMachine(id, SWARM_SPEC, SWARM_PAL, mode);
}
