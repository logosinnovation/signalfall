// enemy_glider — flying alien wildlife. A ray-like flyer: a narrow body slung between broad violet
// membrane wings with a pale leading edge and pink light-spots near the tips, two small eyes and a
// long whip tail ending in a glowing bead. 24×20, hover 0.8.
// Swoop: it climbs with wings folded high and spots blazing (warning), then dives with wings swept.

import type { SpriteSheet } from '../../contracts/art';
import { PAL, polygon } from '../lib/index';
import {
  type Dir3, type Frame, type Inks, type MPal, type MachineSpec, GLINT_S, buildCreature, canvas, finish, fx, glowKey, ln, px, sphere, type Canvas,
} from './ekit';

const MEMBRANE = ['#1c0f2e', '#3b1f5c', '#5e3696', '#8a5cc8', '#b892ec'] as const;
const EDGE = ['#4a3a5c', '#8a7aa6', '#c8bce0', '#f0eaff'] as const;
const BODY = ['#120a1c', '#2a1a3a', '#46305a', '#66507c'] as const;
const SPOTS = [PAL.magenta[3], '#ff9be8', '#ffe0f8'] as const;
export const GLIDER_PAL: MPal = { shell: MEMBRANE, trim: EDGE, mech: BODY, optic: SPOTS };

interface P { bob: number; w: number; hot: boolean; glint: boolean; dive: number; tail: number; down: number }
const D: P = { bob: 0, w: 0, hot: false, glint: false, dive: 0, tail: 0, down: 0 };
const p = (o: Partial<P>): P => ({ ...D, ...o });

function fill(cv: Canvas, pts: [number, number][], ch: string, I: Inks): void {
  polygon(cv.img, pts, I.key[ch]!);
  polygon(cv.em, pts, 0);
}

function render(d: Dir3, q: P, I: Inks): Frame {
  const cv = canvas(24, 20);
  const k = q.hot ? I.KH : I.K;
  const dn = q.down;
  if (d === 'right') {
    const by = 10 + q.bob + q.dive + dn * 2, bx = 12;
    const w = dn ? -1 : q.w;
    // far wing (behind)
    ln(cv, bx - 1, by - 1, bx - 4, Math.max(2, by - 2 - w * 2), '2', I.KF); ln(cv, bx - 4, Math.max(2, by - 2 - w * 2), bx - 7, Math.max(2, by - 1 - w * 3), '1', I.KF);
    // tail
    const t = q.tail;
    ln(cv, bx - 5, by, bx - 9, by + t, 'c', I.K); ln(cv, bx - 9, by + t, bx - 10, by - t, 'b', I.K);
    px(cv, bx - 11, by - t, 'F', k);
    // body
    sphere(cv, bx, by, 5, 2, [BODY[0], BODY[1], BODY[2], BODY[3], EDGE[2]]);
    // head + eye
    px(cv, bx + 5, by, '1', I.K); px(cv, bx + 6, by, '2', I.K); px(cv, bx + 4, by - 1, 'X', k);
    // near wing: membrane triangle seen edge-on
    const wy = Math.max(2, by - 2 - w * 4);
    fill(cv, [[bx - 2, by - 1], [bx + 2, by - 1], [bx - 4, wy]], '3', I);
    ln(cv, bx + 2, by - 1, bx - 4, wy, 's', I.K);
    px(cv, bx - 3, Math.max(2, by - 2 - w * 3), 'F', k);
    let f = finish(cv, I.rs);
    if (q.glint) f = fx(f, GLINT_S, bx + 3, by - 2, glowKey(I.pal));
    return f;
  }
  const back = d === 'up';
  const cy = 10 + q.bob + q.dive + dn * 2;
  const w = dn ? -1 : q.w;
  const tip = cy + 1 - w * 2 - (w === 2 ? 2 : 0), span = q.w === 2 ? 7 : q.dive ? 8 : 10;
  // tail (behind the body: up the screen when facing down)
  const t = q.tail;
  if (!back) { const ty = Math.max(1, cy - 8); ln(cv, 12, cy - 4, 12 + t, cy - 6, 'c', I.K); ln(cv, 12 + t, cy - 6, 12 - t, ty + 1, 'b', I.K); px(cv, 12 - t, ty, 'F', k); }
  // wings
  for (const sd of [0, 1] as const) {
    const X = (x: number): number => (sd === 0 ? x : 23 - x);
    const root0: [number, number] = [X(10), cy - 2], root1: [number, number] = [X(10), cy + 3];
    const tp: [number, number] = [X(11 - span), tip];
    fill(cv, [root0, tp, root1], sd === 0 ? '3' : '2', I);
    // inner shade band
    fill(cv, [[X(10), cy], [X(11 - Math.round(span * 0.6)), Math.round((cy + tip) / 2) + 1], [X(10), cy + 3]], sd === 0 ? '2' : '1', I);
    ln(cv, root0[0], root0[1], tp[0], tp[1], sd === 0 ? 's' : 'r', I.K);
    // light spots near the tip
    const sx = X(11 - span + 3), sy = tip + (cy - tip > 0 ? 1 : cy - tip < 0 ? -1 : 0) + 1;
    px(cv, sx, sy, 'F', k); px(cv, X(11 - span + 5), Math.round((sy + cy) / 2) + 1, 'E', k);
  }
  // body
  sphere(cv, 11.5, cy, 2.5, 4, [BODY[0], BODY[1], BODY[2], BODY[3], EDGE[2]]);
  if (!back) {
    px(cv, 10, cy + 2, 'X', k); px(cv, 13, cy + 2, 'X', k);
    px(cv, 11, cy + 4, 'c', I.K); px(cv, 12, cy + 4, 'b', I.K);
  } else {
    const ty = Math.min(18, cy + 8); ln(cv, 12, cy + 4, 12 + t, Math.min(ty - 1, cy + 6), 'c', I.K); ln(cv, 12 + t, Math.min(ty - 1, cy + 6), 12 - t, ty - 1, 'b', I.K); px(cv, 12 - t, ty, 'F', k);
    px(cv, 11, cy - 2, 'E', k); px(cv, 12, cy - 2, 'E', k);
  }
  let f = finish(cv, I.rs);
  if (q.glint && !back) { f = fx(f, GLINT_S, 9, cy + 1, glowKey(I.pal)); f = fx(f, GLINT_S, 12, cy + 1, glowKey(I.pal)); }
  return f;
}

export const GLIDER_SPEC: MachineSpec<P> = {
  w: 24, h: 20, anchorX: 12, anchorY: 20, hover: 0.8,
  render,
  idle: [p({ w: 0 }), p({ w: 1, bob: -1, tail: 1 }), p({ w: 1, bob: -1, tail: 1 }), p({ w: 0 }), p({ w: -1, bob: 1, tail: -1 }), p({ w: -1, bob: 1, tail: -1 })],
  idleFps: 6,
  move: [p({ w: 1, bob: -1, tail: 1 }), p({ w: 0 }), p({ w: -1, bob: 1, tail: -1 }), p({ w: 0 })],
  moveFps: 9,
  attack: [p({ w: 2, bob: -2, hot: true, glint: true }), p({ w: 2, bob: -3, hot: true, glint: true, tail: 1 }), p({ w: -1, dive: 3, hot: true, tail: -1 }), p({ w: 0, dive: 1 })],
  attackFps: 7,
  attackDirs: ['down', 'up', 'right'],
  die: [p({ w: 1, hot: true }), p({ w: -1, dive: 2 }), p({ down: 1 }), p({ down: 2 })],
};

export function gliderSheet(id: string): SpriteSheet {
  return buildCreature(id, GLIDER_SPEC, GLIDER_PAL);
}
