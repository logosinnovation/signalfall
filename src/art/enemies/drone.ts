// enemy_drone / crew_drone — survey drone. A flat pod slung between two ducted fans, a slit lens in
// front, a mast on top and a dangling sensor plumb below. Wide and flat so it never reads as the
// Scientist's round companion. 20×16 (pod ~8 px, 18 px across the fans), hover 0.5.
// Ranged: the lens gathers a charge (warning ring), then fires a bolt flash.
// Working colours: light steel pod, orange survey stripe, cyan lens.

import type { SpriteSheet } from '../../contracts/art';
import { PAL } from '../lib/index';
import {
  type Dir3, type Frame, type Inks, type MPal, type MachineSpec, GLINT_B, GLINT_S, GUNMETAL, OPTIC_CYAN,
  buildMachine, canvas, finish, fx, glowKey, ln, oval, px, pxc, run, sphere, type Canvas,
} from './ekit';

const POD = ['#3c4459', '#66708a', '#98a3ba', '#c9d1e0', '#eef2f8'] as const;
export const DRONE_PAL: MPal = {
  shell: POD,
  trim: [PAL.orange[1], PAL.orange[2], PAL.orange[3], PAL.orange[4]],
  mech: GUNMETAL,
  optic: OPTIC_CYAN,
};

interface P { bob: number; spin: number; hot: boolean; glint: 0 | 1 | 2; fire: boolean; tilt: number; slump: number; sway: number }
const D: P = { bob: 0, spin: 0, hot: false, glint: 0, fire: false, tilt: 0, slump: 0, sway: 0 };
const p = (o: Partial<P>): P => ({ ...D, ...o });

/** Ducted fan ring seen from the front (a flat oval rim with a blurred rotor inside). */
function fan(cv: Canvas, I: Inks, cx: number, cy: number, spin: number, far: boolean, dead: boolean): void {
  const k = far ? I.KF : I.K;
  // duct ring: lit trim on top, shell sides, shadowed underside
  oval(cv, cx, cy, 2, 1, 'b', k);
  px(cv, cx - 1, cy - 1, 's', k); px(cv, cx, cy - 1, 'r', k); px(cv, cx + 1, cy - 1, 'q', k);
  px(cv, cx - 2, cy, '4', k); px(cv, cx + 2, cy, '2', k);
  px(cv, cx - 1, cy + 1, '2', k); px(cv, cx, cy + 1, '1', k); px(cv, cx + 1, cy + 1, '1', k);
  // rotor blur
  if (dead) { px(cv, cx, cy, 'a', k); return; }
  if (spin % 2 === 0) { px(cv, cx - 1, cy, '4', k); px(cv, cx, cy, 'b', k); px(cv, cx + 1, cy, '3', k); }
  else { px(cv, cx - 1, cy, 'b', k); px(cv, cx, cy, '4', k); px(cv, cx + 1, cy, 'b', k); }
}

function render(d: Dir3, q: P, I: Inks): Frame {
  const cv = canvas(20, 16);
  const s = q.slump;
  const y0 = 8 + q.bob + (s ? s + 1 : 0);
  const k = q.hot ? I.KH : I.K;
  if (d === 'right') {
    const O = 2;
    // fans fore and aft (the far one darker, behind)
    fan(cv, I, O + 4 - q.tilt, y0 - 1 + (s ? 1 : 0), q.spin + 1, true, s > 0);
    // plumb
    if (!s) { ln(cv, O + 7, y0 + 3, O + 7 + q.sway, y0 + 5, 'c', I.K); px(cv, O + 7 + q.sway, y0 + 6, 'r', I.K); }
    // mast
    if (!s) { ln(cv, O + 6, y0 - 3, O + 5, y0 - 5, 'c', I.K); px(cv, O + 5, y0 - 6, 'E', I.K); }
    sphere(cv, O + 8, y0 + (s ? 1 : 0), 4.5, 2.5, I.pal.shell);
    for (let x = O + 4; x <= O + 12; x++) pxc(cv, x, y0, x < O + 8 ? 's' : 'r', I.K);
    // nose lens
    px(cv, O + 12, y0 - 1 + (s ? 1 : 0), 'k', I.K); px(cv, O + 12, y0 + (s ? 1 : 0), 'k', I.K);
    px(cv, O + 13, y0 - 1 + (s ? 1 : 0), 'F', k); px(cv, O + 13, y0 + (s ? 1 : 0), 'X', k);
    fan(cv, I, O + 11 + q.tilt, y0 + 2 + (s ? 1 : 0), q.spin, false, s > 0);
    let f = finish(cv, I.rs);
    if (q.glint === 1) f = fx(f, GLINT_S, O + 13, y0 - 2, glowKey(I.pal));
    if (q.glint === 2) f = fx(f, GLINT_B, O + 12, y0 - 3, glowKey(I.pal));
    if (q.fire) f = fx(f, ['.F.', 'XWX', '.F.'], O + 13, y0 - 2, glowKey(I.pal));
    return f;
  }
  const back = d === 'up';
  const tl = s ? 1 : 0;
  // struts out to the fan pods
  run(cv, 4, 15, y0 - 1 + tl, 'c', I.K);
  run(cv, 5, 14, y0 + tl, 'b', I.K);
  // mast + plumb
  if (!s) {
    const mx = back ? 11 : 8;
    ln(cv, mx, y0 - 3, mx, y0 - 5, 'c', I.K); px(cv, mx, y0 - 6, 'E', I.K); px(cv, mx + (back ? 1 : -1), y0 - 5, 'b', I.K);
    ln(cv, 9, y0 + 3, 9 + q.sway, y0 + 5, 'c', I.K); px(cv, 9 + q.sway, y0 + 6, 'r', I.K);
  }
  sphere(cv, 9.5, y0, 3.5, 3, I.pal.shell);
  // stripe across the crown
  for (let x = 6; x <= 13; x++) pxc(cv, x, y0 - 2, x < 9 ? 's' : 'r', I.K);
  fan(cv, I, 3, y0 - 1 + q.tilt + tl, q.spin, false, s > 0);
  fan(cv, I, 16, y0 - 1 - q.tilt + tl, q.spin + 1, false, s > 0);
  if (!back) {
    run(cv, 7, 12, y0 + 1, 'k', I.K);
    px(cv, 8, y0 + 1, 'F', k); px(cv, 9, y0 + 1, 'X', k); px(cv, 10, y0 + 1, 'X', k); px(cv, 11, y0 + 1, 'F', k);
  } else {
    run(cv, 8, 11, y0, 'k', I.K, true); run(cv, 8, 11, y0 + 1, 'c', I.K, true);
    px(cv, 9, y0 + 2, 'E', I.K); px(cv, 10, y0 + 2, 'E', I.K);
  }
  let f = finish(cv, I.rs);
  if (!back) {
    if (q.glint === 1) f = fx(f, GLINT_S, 8, y0, glowKey(I.pal));
    if (q.glint === 2) f = fx(f, GLINT_B, 7, y0 - 1, glowKey(I.pal));
    if (q.fire) f = fx(f, ['F.X.F', '.XWX.', '..W..', '..X..'], 7, y0 + 1, glowKey(I.pal));
  }
  return f;
}

export const DRONE_SPEC: MachineSpec<P> = {
  w: 20, h: 16, anchorX: 10, anchorY: 16, hover: 0.5,
  render,
  idle: [p({ spin: 0 }), p({ spin: 1, bob: -1 }), p({ spin: 0, bob: -1, sway: 1 }), p({ spin: 1, sway: 1 }), p({ spin: 0 }), p({ spin: 1, sway: -1 })],
  idleFps: 8,
  glitchAt: 3,
  move: [p({ spin: 0, tilt: 1 }), p({ spin: 1, tilt: 1, bob: -1, sway: -1 }), p({ spin: 0, tilt: 1, sway: -1 }), p({ spin: 1, tilt: 1, bob: -1 })],
  moveFps: 12,
  attack: [
    p({ hot: true, glint: 1, spin: 0 }),
    p({ hot: true, glint: 2, spin: 1, bob: -1 }),
    p({ hot: true, fire: true, spin: 0 }),
    p({ spin: 1 }),
  ],
  attackFps: 7,
  attackDirs: ['down', 'right'],
  die: [p({ tilt: 1, slump: 1 }), p({ slump: 2 })],
  sparkAt: [7, 4],
};

export function droneSheet(id: string, mode: 'hushed' | 'crew'): SpriteSheet {
  return buildMachine(id, DRONE_SPEC, DRONE_PAL, mode);
}
