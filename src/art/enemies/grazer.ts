// enemy_grazer — passive alien wildlife. A plump six-legged browser with a domed sage hide, a crest
// of peach sail-fronds along the spine, a drooping prehensile snout and glowing aqua spots on its
// flanks. 24×24, feet on row 22. Flees; when cornered it rears, flares its fronds and spots
// (warning), then shoves forward.

import type { SpriteSheet } from '../../contracts/art';
import {
  type Dir3, type Frame, type Inks, type MPal, type MachineSpec, GLINT_S, buildCreature, canvas, finish, fx, glowKey, ln, poly, px, pxc, sphere,
} from './ekit';

const HIDE = ['#1e2b22', '#3a5444', '#5a7e62', '#83a684', '#b4cfa6'] as const;
const FROND = ['#5a2a24', '#a0574a', '#e08a72', '#ffc2a4'] as const;
const HOOF = ['#17141a', '#2e2a30', '#4a4448', '#6e6668'] as const;
const SPOT = ['#3fb8a8', '#7ff0dc', '#d2fff4'] as const;
export const GRAZER_PAL: MPal = { shell: HIDE, trim: FROND, mech: HOOF, optic: SPOT };

interface P { bob: number; ph: number; rear: number; shove: number; flare: boolean; glint: boolean; down: number; chew: number }
const D: P = { bob: 0, ph: 0, rear: 0, shove: 0, flare: false, glint: false, down: 0, chew: 0 };
const p = (o: Partial<P>): P => ({ ...D, ...o });

function render(d: Dir3, q: P, I: Inks): Frame {
  const cv = canvas(24, 24);
  const dn = q.down;
  const k = q.flare ? I.KH : I.K;
  if (d === 'right') {
    const bx = 10 + q.shove, by = 14 + q.bob - q.rear + dn;
    // far legs
    for (const [i, hx] of [[0, bx - 6], [1, bx - 1], [2, bx + 4]] as const) {
      const st = q.ph === 1 ? (i % 2 ? 1 : -1) : q.ph === 3 ? (i % 2 ? -1 : 1) : 0;
      if (dn >= 2) continue;
      ln(cv, hx + 1, by + 3, hx + 1 - st, 21, '2', I.KF); ln(cv, hx + 2, by + 3, hx + 2 - st, 21, '1', I.KF);
      px(cv, hx + 1 - st, 22, 'b', I.KF); px(cv, hx + 2 - st, 22, 'a', I.KF);
    }
    // sail fronds along the spine (raised when flared)
    const fr = q.flare ? 2 : 0;
    for (let i = 0; i < 5; i++) {
      const x = bx - 5 + i * 2, h = 3 + (i === 2 ? 1 : 0) + fr - (dn >= 2 ? 2 : 0);
      ln(cv, x, by - 4, x - 1, Math.max(1, by - 4 - h), i % 2 ? 'r' : 's', I.K);
    }
    sphere(cv, bx, by, 8, 5, I.pal.shell);
    // belly
    for (let x = bx - 6; x <= bx + 6; x++) pxc(cv, x, by + 4, 'q', I.K);
    // head + snout
    const hx = bx + 7, hy = by - 1 + (q.rear ? -1 : 0);
    sphere(cv, hx, hy, 3, 2.5, I.pal.shell);
    px(cv, hx + 1, hy - 1, 'a', I.K);
    const sw = q.chew;
    poly(cv, [[hx + 2, hy + 1], [hx + 3, hy + 3], [hx + 3 + sw, hy + 5 - q.rear]], '2', I.K);
    px(cv, hx + 3 + sw, hy + 6 - q.rear, 'r', I.K);
    // spots
    for (const [sx, sy] of [[-4, -1], [-1, 0], [2, -1], [-3, 2], [1, 2], [4, 1]] as const) pxc(cv, bx + sx, by + sy, sx === -1 ? 'X' : 'F', k);
    // near legs
    for (const [i, hx2] of [[0, bx - 6], [1, bx - 1], [2, bx + 4]] as const) {
      const st = q.ph === 1 ? (i % 2 ? -1 : 1) : q.ph === 3 ? (i % 2 ? 1 : -1) : 0;
      if (dn >= 2) { ln(cv, hx2, by + 3, hx2 - 2, by + 4, 'c', I.K); continue; }
      const lift = i === 2 && q.rear ? 2 : 0;
      ln(cv, hx2, by + 3, hx2 + st, 21 - lift, '3', I.K); ln(cv, hx2 + 1, by + 3, hx2 + 1 + st, 21 - lift, '2', I.K);
      px(cv, hx2 + st, 22 - lift, 'c', I.K); px(cv, hx2 + st + 1, 22 - lift, 'b', I.K);
    }
    let f = finish(cv, I.rs);
    if (q.glint) f = fx(f, GLINT_S, bx - 2, by - 1, glowKey(I.pal));
    return f;
  }
  const back = d === 'up';
  const cx = 11.5, by = 14 + q.bob - q.rear + q.shove + dn;
  // legs: an outer and an inner pair, short and thick
  for (const sd of [0, 1] as const) {
    const X = (x: number): number => (sd === 0 ? x : 23 - x);
    [5, 8].forEach((lx, i) => {
      if (dn >= 2) { px(cv, X(lx - 1), 22, '2', I.K); px(cv, X(lx), 22, '1', I.K); return; }
      const l = q.ph % 2 === 1 && ((q.ph === 1) === ((i + sd) % 2 === 0)) ? 1 : 0;
      const a = sd === 0 ? '3' : '2', b = sd === 0 ? '2' : '1';
      ln(cv, X(lx), by + 3, X(lx), 21 - l, a, I.K); ln(cv, X(lx + 1), by + 3, X(lx + 1), 21 - l, b, I.K);
      px(cv, X(lx), 22 - l, 'c', I.K); px(cv, X(lx + 1), 22 - l, 'b', I.K);
    });
  }
  const fr = q.flare ? 2 : 0;
  for (let i = 0; i < 5; i++) {
    const x = 7 + i * 2 + (i > 2 ? 1 : 0);
    const h = 3 + (i === 2 ? 2 : i === 1 || i === 3 ? 1 : 0) + fr - (dn >= 2 ? 2 : 0);
    ln(cv, x, by - 4, x + (i < 2 ? -1 : i > 2 ? 1 : 0), Math.max(1, by - 4 - h), i % 2 ? 'r' : 's', I.K);
  }
  sphere(cv, cx, by - 1, 8, 5.5, I.pal.shell);
  for (const [sx, sy] of [[-6, 0], [-5, 3], [5, 0], [6, 2], [-3, -3], [3, -3]] as const) pxc(cv, Math.round(cx + sx), by + sy, 'F', k);
  if (!back) {
    // face: two dark eyes, snout hanging to the ground
    const hy = by + 2;
    sphere(cv, cx, hy, 4, 3, I.pal.shell);
    for (let x = 8; x <= 15; x++) pxc(cv, x, hy - 3, '1', I.K);
    px(cv, 9, hy - 1, 'a', I.K); px(cv, 14, hy - 1, 'a', I.K); px(cv, 9, hy - 2, 'a', I.K); px(cv, 14, hy - 2, 'a', I.K);
    px(cv, 10, hy - 2, '4', I.K);
    const sw = q.chew;
    const tip = Math.min(21, hy + 6 - q.rear);
    ln(cv, 11, hy + 2, 11 + sw, tip - 1, '2', I.K); ln(cv, 12, hy + 2, 12 + sw, tip - 2, '1', I.K);
    px(cv, 11 + sw, tip, 'r', I.K);
  } else {
    // stubby tail
    px(cv, 11, by + 6, '2', I.K); px(cv, 12, by + 6, '1', I.K); px(cv, 11, by + 7, '1', I.K);
  }
  let f = finish(cv, I.rs);
  if (q.glint && !back) f = fx(f, GLINT_S, 4, by - 1, glowKey(I.pal));
  if (q.glint && !back) f = fx(f, GLINT_S, 17, by - 1, glowKey(I.pal));
  return f;
}

export const GRAZER_SPEC: MachineSpec<P> = {
  w: 24, h: 24, anchorX: 12, anchorY: 24,
  render,
  idle: [p({}), p({ chew: 1 }), p({ bob: 1, chew: 1 }), p({ bob: 1 }), p({}), p({ chew: -1 })],
  idleFps: 3,
  move: [p({ ph: 0 }), p({ ph: 1, bob: -1 }), p({ ph: 2 }), p({ ph: 3, bob: -1 })],
  moveFps: 8,
  attack: [p({ rear: 2, flare: true, glint: true }), p({ rear: 3, flare: true, glint: true }), p({ shove: 2, flare: true }), p({ shove: 1 })],
  attackFps: 6,
  attackDirs: ['down', 'right'],
  die: [p({ rear: 1 }), p({ down: 1 }), p({ down: 2 }), p({ down: 2 })],
};

export function grazerSheet(id: string): SpriteSheet {
  return buildCreature(id, GRAZER_SPEC, GRAZER_PAL);
}
