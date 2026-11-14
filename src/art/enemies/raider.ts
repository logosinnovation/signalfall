// enemy_raider — a human scavenger with a rifle (not hushed, not rebootable). Character scale 16×24
// (chibi: 10-px head, 8-px body, feet on row 22). Rust cowl, amber goggles, a filter mask, a scrap
// shoulder plate with a red raider slash, olive jacket, and a long rifle held at port arms.
// Attack: shoulders the rifle with a red aiming glint (warning), fires, recoils.

import type { SpriteSheet } from '../../contracts/art';
import { type Color, PAL, RampSet, buildSheet, cloneImage, getPixel, alpha, setPixel, mixOk, shift } from '../lib/index';
import {
  type Frame, GLINT_B, GLINT_S, HURT_RED, SMOKE_B, SMOKE_KEY, anim, canvas, finish, fx, hurtFrames, ink, ln, put, px, type Canvas,
} from './ekit';

const COWL = ['#2a140e', '#5a2a18', '#8c4426', '#b8653a', '#d98f5c'] as const;
const JACKET = ['#1f2112', '#3c4022', '#5c6234', '#82884c', '#a8ad72'] as const;
const MASK = ['#17151d', '#302d38', '#4d4958', '#716b7e'] as const;
const PLATE = ['#2e3240', '#565d70', '#8790a6', '#bcc4d4'] as const;
const PANTS = ['#16141c', '#2c2834', '#45404f', '#615a6c'] as const;
const BOOT = ['#160f0c', '#33231a', '#54392a', '#74513c'] as const;
const WOOD = ['#2a170c', '#5a3518', '#8a5a2c', '#b07c44'] as const;
const GUN = ['#101118', '#262a36', '#434a5c', '#6c758c'] as const;
const LENS = [PAL.amber[1], PAL.amber[2], PAL.amber[3], PAL.amber[4]] as const;

const KEY: Record<string, Color> = {
  J: COWL[0], j: COWL[1], h: COWL[2], H: COWL[3], I: COWL[4],
  Q: JACKET[1], o: JACKET[2], O: JACKET[3], U: JACKET[4],
  m: MASK[1], M: MASK[2], n: MASK[3], G: MASK[0],
  t: PLATE[0], s: PLATE[1], S: PLATE[2], T: PLATE[3], R: PAL.red[2],
  p: PANTS[1], P: PANTS[2], v: BOOT[1], V: BOOT[2],
  b: BOOT[1], B: PAL.amber[2],
  w: WOOD[2], W: WOOD[3], k: GUN[1], g: GUN[2], e: GUN[3],
  A: LENS[3], C: LENS[2], L: PAL.red[3],
};
const GLOWS = ['A', 'C', 'L'];
const K = ink(KEY, GLOWS);
let rsCache: RampSet | undefined;
function RS(): RampSet {
  return rsCache ??= new RampSet([COWL, JACKET, MASK, PLATE, PANTS, BOOT, WOOD, GUN, PAL.amber, PAL.red]);
}

// ---------------------------------------------------------------- parts (down)

const HEAD_D = [
  '...hHHh...',
  '.hHHHHhhj.',
  'hHHhhhhhhj',
  'hHGGGGGGhj',
  'hGACGGACGj',
  'hhnMMMMmhj',
  'jhnMmmMmhj',
  '.jnMMMMmj.',
  '..jjjjjj..',
];
const TORSO_D = [
  'SSSOOOooQQ..',
  'sRsOOoooQQo.',
  '.oOOoooooQo.',
  '.oOooooooQQo',
  '.obbBbbbbbo.',
  '..pPPpppPp..',
];
const HEAD_U = [
  '...hHHh...',
  '.hHHHHhhj.',
  'hHHHhhhhhj',
  'hHhhhhhhhj',
  'hjhhhhhhjj',
  'hhjjjjjjjj',
  'jhhhhhhhjj',
  '.jhhhhhjj.',
  '..jjjjjj..',
];
const TORSO_U = [
  '..QooOOOSSS.',
  '.oQoooOOsRs.',
  '.oQooHhoOOo.',
  'oQQoohhooOo.',
  '.obbbbbbbbo.',
  '..pPpppPPp..',
];
const LEGS: Record<string, string[]> = {
  stand: ['pPp..pPp', 'pPp..pPp', 'pPp..ppp', 'ppp..ppp', 'VVvv.VVvv', 'vvvv.vvvv'],
  stepL: ['pPp..pPp', 'pPp..pPp', 'ppp..ppp', 'VVvv.ppp', 'vvvv.VVvv', '.....vvvv'],
  stepR: ['pPp..pPp', 'pPp..pPp', 'pPp..ppp', 'ppp..VVvv', 'VVvv.vvvv', 'vvvv.....'],
};
function legsAt(cv: Canvas, name: string, y: number): void {
  const L = LEGS[name]!;
  // left leg cols 4-7, right leg cols 9-12 (boots one wider, outward)
  L.forEach((row, j) => {
    const [l, r] = [row.slice(0, row.indexOf('.')), row.slice(row.lastIndexOf('.') + 1)];
    const yy = y + j;
    const lb = l.length === 4 ? 3 : 4;
    for (let i = 0; i < l.length; i++) px(cv, lb + i, yy, l[i]!, K);
    for (let i = 0; i < r.length; i++) px(cv, 9 + i, yy, r[i]!, K);
  });
}

interface P { bob: number; legs: 'stand' | 'stepL' | 'stepR'; aim: 0 | 1; glint: 0 | 1 | 2; fire: boolean; recoil: boolean }
const D: P = { bob: 0, legs: 'stand', aim: 0, glint: 0, fire: false, recoil: false };
const pp = (o: Partial<P>): P => ({ ...D, ...o });

function rifleDown(cv: Canvas, y0: number): void {
  // port arms: stock low-left, muzzle high-right
  ln(cv, 3, y0 + 16, 5, y0 + 15, 'w', K); px(cv, 3, y0 + 15, 'W', K);
  ln(cv, 6, y0 + 14, 13, y0 + 10, 'k', K);
  ln(cv, 6, y0 + 13, 13, y0 + 9, 'g', K);
  px(cv, 14, y0 + 9, 'e', K); px(cv, 14, y0 + 8, 'k', K);
  px(cv, 9, y0 + 14, 'k', K); px(cv, 9, y0 + 15, 'k', K);
  px(cv, 5, y0 + 14, 'm', K); px(cv, 11, y0 + 11, 'm', K); px(cv, 11, y0 + 12, 'm', K);
}

function frameDown(q: P): Frame {
  const cv = canvas(16, 24);
  const y0 = q.bob;
  legsAt(cv, q.legs, 17);
  put(cv, TORSO_D, 2, 11 + y0, K);
  put(cv, HEAD_D, 3, 2 + y0, K);
  if (q.aim) {
    // shouldered, barrel pointed at the viewer: a dark muzzle ring at the chest
    put(cv, ['.ggk.', 'gkkkg', 'gkLkg', '.gkg.', '..w..'], 6, 10 + y0, K);
    px(cv, 5, 12 + y0, 'm', K); px(cv, 10, 12 + y0, 'm', K);
  } else rifleDown(cv, y0);
  let f = finish(cv, RS());
  const gk = { W: '#ffffff', X: PAL.red[4], F: PAL.red[3] };
  if (q.glint === 1) f = fx(f, GLINT_S, 7, 11 + y0, gk);
  if (q.glint === 2) f = fx(f, GLINT_B, 6, 10 + y0, gk);
  if (q.fire) f = fx(f, ['.X.X.', 'XFWFX', '.WWW.', 'X.F.X'], 6, 13 + y0, { W: '#ffffff', X: PAL.amber[4], F: PAL.amber[3] });
  if (q.recoil) f = fx(f, SMOKE_B, 9, 13 + y0, SMOKE_KEY, false);
  return f;
}

function frameUp(q: P): Frame {
  const cv = canvas(16, 24);
  const y0 = q.bob;
  legsAt(cv, q.legs, 17);
  put(cv, TORSO_U, 2, 11 + y0, K);
  // rifle slung across the back
  ln(cv, 3, y0 + 9, 12, y0 + 15, 'g', K); ln(cv, 3, y0 + 10, 11, y0 + 15, 'k', K);
  px(cv, 12, y0 + 16, 'w', K); px(cv, 13, y0 + 16, 'W', K);
  put(cv, HEAD_U, 3, 2 + y0, K);
  return finish(cv, RS());
}

// ---------------------------------------------------------------- side (facing right)

const HEAD_R = [
  '..hHHHh...',
  '.hHHHHhhj.',
  'hHHhhhhhGj',
  'hHhhhhhGCA',
  'hHhhhhhGGj',
  'jhhhhhnMMj',
  'jhhhhnMmMm',
  '.jhhhjnMm.',
  '..jjjjjj..',
];
const TORSO_R = [
  '.QSSSOOo..',
  '.QsRsOOo..',
  '.QQoOOoo..',
  '.QQoOooo..',
  '..bbbBbb..',
  '..pPPPp...',
];
const LEGS_R: Record<string, string[]> = {
  stand: ['.pPp.', '.pPp.', '.pPp.', '.ppp.', '.VVvv', '.vvvv'],
  stepL: ['.pPpp.', 'pPp.Pp', 'pP...Pp', 'pp...pp', 'Vv...VVv', 'vv...vvv'],
  stepR: ['.pPpp.', '.pPPp.', '.pPp..', '.ppVVv', '.VVvvv', '.vvvv.'],
};

function frameRight(q: P): Frame {
  const cv = canvas(16, 24);
  const y0 = q.bob;
  const x0 = q.recoil ? -1 : 0;
  const L = LEGS_R[q.legs]!;
  L.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] !== '.') px(cv, 3 + i + x0, 17 + j, row[i]!, K); });
  put(cv, TORSO_R, 2 + x0, 11 + y0, K);
  put(cv, HEAD_R, 3 + x0, 2 + y0, K);
  if (q.aim) {
    // shouldered and level at eye height
    const ry = 9 + y0;
    ln(cv, 6 + x0, ry + 2, 7 + x0, ry + 1, 'w', K); px(cv, 5 + x0, ry + 3, 'W', K);
    ln(cv, 8 + x0, ry + 1, 14 + x0, ry + 1, 'g', K); ln(cv, 8 + x0, ry + 2, 13 + x0, ry + 2, 'k', K);
    px(cv, 10 + x0, ry, 'k', K); px(cv, 11 + x0, ry, 'L', K);
    px(cv, 9 + x0, ry + 3, 'k', K);
    px(cv, 8 + x0, ry + 3, 'm', K); px(cv, 12 + x0, ry + 3, 'm', K);
  } else {
    // held low across the hip, muzzle forward
    const ry = 13 + y0;
    ln(cv, 3 + x0, ry + 1, 5 + x0, ry, 'w', K);
    ln(cv, 6 + x0, ry, 13 + x0, ry - 2, 'g', K); ln(cv, 6 + x0, ry + 1, 13 + x0, ry - 1, 'k', K);
    px(cv, 9 + x0, ry + 1, 'k', K); px(cv, 9 + x0, ry + 2, 'k', K);
    px(cv, 6 + x0, ry + 1, 'm', K); px(cv, 11 + x0, ry, 'm', K);
  }
  let f = finish(cv, RS());
  const gk = { W: '#ffffff', X: PAL.red[4], F: PAL.red[3] };
  if (q.glint === 1) f = fx(f, GLINT_S, 10 + x0, 8 + y0, gk);
  if (q.glint === 2) f = fx(f, GLINT_B, 9 + x0, 7 + y0, gk);
  if (q.fire) f = fx(f, ['X.', 'WX', 'WF', 'X.'], 14, 8 + y0, { W: '#ffffff', X: PAL.amber[4], F: PAL.amber[3] });
  if (q.recoil) f = fx(f, SMOKE_B, 11, 6 + y0, SMOKE_KEY, false);
  return f;
}

// ---------------------------------------------------------------- death

const LYING = [
  '..............',
  '.hHHj.........',
  'hHGAjOOoQQ.vV.',
  'hhMmjOoooQpppv',
  '.jjjbbbbbpppvv',
];
function frameDead(): Frame {
  const cv = canvas(16, 24);
  put(cv, LYING, 1, 17, K);
  ln(cv, 4, 22, 13, 22, 'g', K); px(cv, 3, 22, 'w', K); px(cv, 2, 22, 'W', K);
  return finish(cv, RS());
}
function frameKneel(): Frame {
  const cv = canvas(16, 24);
  put(cv, ['pPp..pPp.', 'ppVv.VVvv', 'vvvv.vvvv'], 4, 20, K);
  put(cv, TORSO_D, 2, 14, K);
  put(cv, HEAD_D.map((r) => r.replace(/[AC]/g, 'G')), 3, 6, K);
  ln(cv, 2, 21, 12, 22, 'g', K);
  return finish(cv, RS());
}

/** Darken the glow for a dead body (goggles go dull). */
function dull(f: Frame): Frame {
  const img = cloneImage(f.img);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    if (alpha(getPixel(f.em, x, y)) > 0) setPixel(img, x, y, mixOk(getPixel(f.img, x, y), MASK[1], 0.6));
  }
  return { img, em: canvas(16, 24).em };
}

export function raiderSheet(id: string): SpriteSheet {
  const down = (q: P): Frame => frameDown(q), up = (q: P): Frame => frameUp(q), right = (q: P): Frame => frameRight(q);
  const idleP = [pp({}), pp({ bob: 1 })];
  const walkP = [pp({ legs: 'stepL' }), pp({ bob: -1, legs: 'stepR' }), pp({ legs: 'stepL' }), pp({ bob: -1 })];
  const walkD = [pp({ legs: 'stepL' }), pp({ bob: -1 }), pp({ legs: 'stepR' }), pp({ bob: -1 })];
  const atkP = [pp({ aim: 1, glint: 1 }), pp({ aim: 1, glint: 2 }), pp({ aim: 1, fire: true }), pp({ aim: 1, recoil: true })];
  const base = down(pp({}));
  const stagger: Frame = { img: shift(hurtFrames(base, RS(), HURT_RED)[1]!.img, -1, 0), em: base.em };
  const anims = {
    idle_down: anim(idleP.map(down), 2),
    idle_up: anim(idleP.map(up), 2),
    idle_right: anim(idleP.map(right), 2),
    move_down: anim(walkD.map(down), 8),
    move_up: anim(walkD.map(up), 8),
    move_right: anim(walkP.map(right), 8),
    attack: anim(atkP.map(down), 7, false),
    attack_right: anim(atkP.map(right), 7, false),
    hurt: anim(hurtFrames(base, RS(), HURT_RED), 14, false),
    die: anim([stagger, dull(frameKneel()), dull(frameDead())], 6, false),
  };
  return buildSheet(id, anims, { anchorX: 8, anchorY: 24 });
}
