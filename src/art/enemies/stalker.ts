// enemy_stalker — territorial alien predator. Long and low on four bladed, back-jointed legs, a
// bone-plated wine-dark hide, a split jaw of two hooked prongs and a fan of sensory quills along the
// neck that stand up and glow before it charges. Amber eye slits. 24×24, feet on row 22.
// Attack: crouches with quills raised and eyes blazing (warning), then lunges with the jaw open.

import type { SpriteSheet } from '../../contracts/art';
import { PAL, pad } from '../lib/index';
import {
  type Dir3, type Frame, type Inks, type MPal, type MachineSpec, GLINT_S, buildCreature, canvas, finish, fx, ln, px, pxc, run, sphere, type Canvas, type Ink,
} from './ekit';

const HIDE = ['#1c0c16', '#3a1628', '#5e2438', '#84384a', '#a85a62'] as const;
const BONE = ['#4a4038', '#8a7c68', '#c4b498', '#ece0c4'] as const;
const CLAW = ['#120a10', '#2a1a22', '#463240', '#6a5260'] as const;
const EYE = [PAL.amber[2], PAL.amber[3], PAL.amber[4]] as const;
export const STALKER_PAL: MPal = { shell: HIDE, trim: BONE, mech: CLAW, optic: EYE, extra: { L: PAL.red[2], M: PAL.red[3], N: PAL.red[4] }, extraGlow: ['M', 'N'] };

interface P { bob: number; ph: number; crouch: number; lunge: number; quill: number; hot: boolean; glint: boolean; jaw: number; down: number }
const D: P = { bob: 0, ph: 0, crouch: 0, lunge: 0, quill: 0, hot: false, glint: false, jaw: 0, down: 0 };
const p = (o: Partial<P>): P => ({ ...D, ...o });

/** Back-jointed leg: hip → knee (forward) → hock (back) → blade foot. */
function leg(cv: Canvas, k: Ink, hx: number, hy: number, st: number, lift: number, fwd: 1 | -1): void {
  const kx = hx + 2 * fwd, ky = hy + 2;
  const fx0 = hx + st, fy = 22 - lift;
  ln(cv, hx, hy, kx, ky, '2', k);
  ln(cv, kx, ky, fx0 - fwd, fy - 2, '1', k);
  ln(cv, fx0 - fwd, fy - 2, fx0, fy - 1, 'c', k);
  px(cv, fx0, fy, 'd', k); px(cv, fx0 + fwd, fy, 'c', k);
}

function quills(cv: Canvas, I: Inks, x: number, y: number, n: number, up: number, dir: 1 | -1, glow: boolean): void {
  for (let i = 0; i < n; i++) {
    const h = 2 + up + (i === 1 ? 1 : 0);
    const bx = x - i * 2 * dir;
    ln(cv, bx, y, bx - dir * (up ? 0 : 2), y - h, 'r', I.K);
    px(cv, bx - dir * (up ? 0 : 2), y - h - 1, glow ? (i === 1 ? 'N' : 'M') : 's', I.K);
  }
}

function render(d: Dir3, q: P, I: Inks): Frame {
  const cv = canvas(d === 'right' ? 32 : 24, 24);
  const dn = q.down;
  const k = q.hot ? I.KH : I.K;
  const glowQ = q.quill > 0;
  if (d === 'right') {
    const bx = 14 + q.lunge, by = 14 + q.bob + q.crouch + dn * 2;
    const s1 = q.ph === 1 ? 2 : q.ph === 3 ? -2 : 0;
    if (dn < 2) {
      leg(cv, I.KF, bx - 5, by + 1, -2 - s1, 0, 1);
      leg(cv, I.KF, bx + 4, by + 1, 2 + s1, 0, 1);
    }
    // tail
    ln(cv, bx - 7, by - 1, bx - 9, by - 3 + dn, '2', I.K); px(cv, bx - 10, by - 4 + dn, 'r', I.K);
    sphere(cv, bx, by, 7.5, 3.5, I.pal.shell);
    // bone plates along the back
    for (let x = bx - 5; x <= bx + 4; x += 3) { pxc(cv, x, by - 3, 's', I.K); pxc(cv, x + 1, by - 3, 'r', I.K); pxc(cv, x, by - 2, 'q', I.K); }
    // head + split jaw
    const hx = bx + 8, hy = by - 2 + (q.crouch ? 1 : 0);
    sphere(cv, hx, hy, 3, 2.5, I.pal.shell);
    pxc(cv, hx - 1, hy - 2, 's', I.K); pxc(cv, hx, hy - 2, 'r', I.K);
    const j = q.jaw;
    ln(cv, hx + 2, hy - 1, hx + 5, hy - 1 - j, 'r', I.K); px(cv, hx + 5, hy - j, 'q', I.K);
    ln(cv, hx + 2, hy + 1, hx + 5, hy + 1 + j, 'q', I.K); px(cv, hx + 5, hy + j, 'q', I.K);
    px(cv, hx + 1, hy - 1, 'X', k); px(cv, hx, hy - 1, 'F', k);
    quills(cv, I, hx - 3, hy - 2, 3, q.quill, 1, glowQ);
    if (dn < 2) {
      leg(cv, I.K, bx - 4, by + 2, -2 + s1, q.ph === 3 ? 1 : 0, 1);
      leg(cv, I.K, bx + 5, by + 2, 2 - s1, q.ph === 1 ? 1 : 0, 1);
    } else {
      ln(cv, bx - 4, by + 2, bx - 7, by + 3, 'c', I.K); ln(cv, bx + 5, by + 2, bx + 8, by + 3, 'c', I.K);
    }
    let f = finish(cv, I.rs);
    if (q.glint) f = fx(f, GLINT_S, hx, hy - 2, { W: '#ffffff', X: PAL.amber[4], F: PAL.amber[3] });
    return f;
  }
  const back = d === 'up';
  const cx = 11.5, by = 13 + q.bob + q.crouch + Math.min(1, q.lunge) + dn * 2;
  // legs splayed wide (front pair forward, hind pair out)
  for (const sd of [0, 1] as const) {
    const X = (x: number): number => (sd === 0 ? x : 23 - x);
    const l = (q.ph === 1 && sd === 0) || (q.ph === 3 && sd === 1) ? 1 : 0;
    if (dn >= 2) { ln(cv, X(6), by + 1, X(2), by + 2, 'c', I.K); continue; }
    // front leg: one bold bent limb per side (thick shoulder, knee out, blade foot), not a comb of parallel strokes
    const kk = I.K;
    ln(cv, X(7), by, X(4), by + 2, '3', kk); ln(cv, X(7), by + 1, X(4), by + 3, '1', kk); px(cv, X(5), by + 2, '3', kk); px(cv, X(6), by + 2, '1', kk);
    ln(cv, X(4), by + 2, X(3), 21 - l, '2', kk); px(cv, X(3), 22 - l, 'd', kk); px(cv, X(2), 22 - l, 'c', kk);
    // hind leg: a darker, shorter stub tucked behind so the pair never reads as two teeth
    ln(cv, X(8), by + 3, X(8), 21 - (1 - l) * (q.ph % 2), '1', I.KF); px(cv, X(8), 22 - (1 - l) * (q.ph % 2), 'd', I.KF);
  }
  sphere(cv, cx, by, 5, 4, I.pal.shell);
  for (let y = by - 3; y <= by + 2; y += 2) { pxc(cv, 11, y, 's', I.K); pxc(cv, 12, y, 'r', I.K); }
  if (!back) {
    const hy = by + (dn >= 2 ? 2 : 3);
    sphere(cv, cx, hy, 3.5, 2.5, I.pal.shell);
    pxc(cv, 10, hy - 2, 's', I.K); pxc(cv, 13, hy - 2, 'r', I.K);
    // eye slits
    px(cv, 9, hy - 1, 'F', k); px(cv, 10, hy - 1, 'X', k); px(cv, 13, hy - 1, 'X', k); px(cv, 14, hy - 1, 'F', k);
    // split jaw prongs
    const j = q.jaw;
    const jl = Math.min(4, 21 - hy);
    ln(cv, 10, hy + 2, 9 - j, hy + jl, 'q', I.K); ln(cv, 13, hy + 2, 14 + j, hy + jl, 'q', I.K);
    px(cv, 10 - j, hy + jl, 'r', I.K); px(cv, 13 + j, hy + jl, 'r', I.K);
    if (j) run(cv, 11, 12, hy + 2, 'L', I.K);
  } else {
    ln(cv, 11, by + 4, 11, by + 7 - dn, '2', I.K); ln(cv, 12, by + 4, 12, by + 6 - dn, '1', I.K);
  }
  // neck crest: three broad swept bone spikes (centre tallest) that stand and glow before a charge
  if (dn < 2) {
    const qy = by - 2;
    const spike = (x0: number, h: number, lean: number): void => {
      for (let r = 0; r < h; r++) {
        const sh = Math.round((lean * r) / Math.max(1, h - 1));
        const w = r < h - 2 ? 2 : 1;
        px(cv, x0 + sh, qy - r, r < 1 ? 'q' : 's', I.K);
        if (w === 2) px(cv, x0 + sh + 1, qy - r, r < 1 ? 'q' : 'r', I.K);
      }
      const sh = lean;
      px(cv, x0 + sh, qy - h, glowQ ? 'N' : 's', I.K);
    };
    spike(7, 4 + q.quill, -2); spike(11, 6 + q.quill, 0); spike(15, 4 + q.quill, 2);
  }

  let f = finish(cv, I.rs);
  if (q.glint && !back) {
    const gk = { W: '#ffffff', X: PAL.amber[4], F: PAL.amber[3] };
    f = fx(f, GLINT_S, 9, by + 1, gk); f = fx(f, GLINT_S, 12, by + 1, gk);
  }
  // front/back are authored on 24 px; centre them in the 32-px frame the side view needs
  return { img: pad(f.img, 32, 24, 4, 0), em: pad(f.em, 32, 24, 4, 0) };
}

export const STALKER_SPEC: MachineSpec<P> = {
  w: 32, h: 24, anchorX: 16, anchorY: 24,
  render,
  idle: [p({}), p({ bob: 1 }), p({ bob: 1, jaw: 1 }), p({}), p({ quill: 1 }), p({})],
  idleFps: 4,
  move: [p({ ph: 0 }), p({ ph: 1, bob: -1 }), p({ ph: 2 }), p({ ph: 3, bob: -1 })],
  moveFps: 10,
  attack: [p({ crouch: 1, quill: 1, hot: true, glint: true }), p({ crouch: 2, quill: 2, hot: true, glint: true }), p({ lunge: 3, jaw: 2, quill: 1, hot: true }), p({ lunge: 1, jaw: 1 })],
  attackFps: 8,
  attackDirs: ['down', 'up', 'right'],
  die: [p({ jaw: 2, bob: -1 }), p({ crouch: 2, jaw: 1 }), p({ down: 2, jaw: 1 }), p({ down: 2 })],
};

export function stalkerSheet(id: string): SpriteSheet {
  return buildCreature(id, STALKER_SPEC, STALKER_PAL);
}
