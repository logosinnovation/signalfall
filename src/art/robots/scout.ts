// robot_scout — violet winged jet with twin VTOL thrusters (GDD 4.3). It flies: hover 0.9.
// 28×24 frames, anchor bottom-centre. Symmetric front/back, so no explicit _left (engine mirrors).
// Aviation detail: nav lights are green on the robot's right (starboard) and red on its left (port).
// Glow: amber visor eyes, cyan thruster flames, nav lights, tail light.

import type { SpriteSheet } from '../../contracts/art';
import { PAL, RampSet, buildSheet, ramp, swapRamps, type Color } from '../lib/index';
import {
  STEEL_TO_WARM, type Frame, type SwapTable, WARM_STEEL, anim, canvas, finish, fx, hurtFrames, ink, put, standbyFrames, swapFrame,
} from './kit';

const W = 28, H = 24;

/** Wing stripe / trim ramp (dedicated so the partner variant can swap it alone). */
export const SCOUT_TRIM = ramp('#e9e2ff', 4, { baseIndex: 3, step: 0.11, hueShift: 6 });

export const SCOUT_KEY: Record<string, Color> = {
  '0': PAL.violet[0], '1': PAL.violet[1], '2': PAL.violet[2], '3': PAL.violet[3], '4': PAL.violet[4],
  a: PAL.steel[0], b: PAL.steel[1], c: PAL.steel[2], d: PAL.steel[3], e: PAL.steel[4],
  k: PAL.ink[2], n: PAL.ink[3], m: PAL.ink[4],
  E: PAL.amber[3], F: PAL.amber[4],
  w: SCOUT_TRIM[2]!, W: SCOUT_TRIM[3]!, v: SCOUT_TRIM[1]!,
  C: PAL.cyan[4], D: PAL.cyan[3], G: PAL.cyan[2],
  R: PAL.red[3], Q: PAL.green[3], L: PAL.amber[3],
};
const K = ink(SCOUT_KEY, ['E', 'F', 'C', 'D', 'G', 'R', 'Q', 'L']);

/** Partner trim: gold. */
export const SCOUT_TRIM_ALT = ['#5a3510', '#a8661c', '#e5a640', '#ffd98a'] as const;

export const SCOUT_RAMPS = new RampSet([
  PAL.violet, PAL.steel, PAL.ink, PAL.amber, PAL.cyan, PAL.red, PAL.green, SCOUT_TRIM, SCOUT_TRIM_ALT, WARM_STEEL,
]);

/** Partner variant: gold wing trim, green visor and tail light, warm gunmetal. */
export const SCOUT_ALT_SWAP: SwapTable = [
  ...swapRamps(SCOUT_TRIM, SCOUT_TRIM_ALT),
  ...swapRamps([PAL.amber[2], PAL.amber[3], PAL.amber[4]], [PAL.green[2], PAL.green[3], PAL.green[4]]),
  ...STEEL_TO_WARM,
];

// ---------------------------------------------------------------- front / back

const FUSE_FRONT = (blink: boolean): string[] => [
  '....43....',
  '....43....',
  '..444432..',
  '.44444433.',
  '4444444332',
  '4kkkkkkkk2',
  blink ? '4knnnnnnk2' : '4kFEnnEFk2',
  blink ? '3kmmnnmmk2' : '3knEnnEnk2',
  '3kkkkkkkk2',
  '3W333333W2',
  '33W3333W22',
  '.33wWWw22.',
  '..2bccb2..',
  '...2aa2...',
];

const FUSE_BACK = (tail: boolean): string[] => [
  '....34....',
  '....34....',
  '..234444..',
  '.33444444.',
  '2334444444',
  '2333333334',
  '23ddddcb33',
  '23dkkkkb33',
  '23ckmmkb33',
  '23bbbbba33',
  '22W3333W33',
  '.22wWWw33.',
  tail ? '..2LLLL2..' : '..2kkkk2..',
  '...2222...',
];

/** Left half-wing seen from the front (tip at screen-left). 8 wide. */
const WING_L = (nav: string): string[] => [
  `${nav}.......`,
  'Ww......',
  '44Ww....',
  '233Www..',
  '.1223Ww.',
  '...1122w',
  '.....112',
];

/** VTOL nacelle (4 wide), under each wing. */
const NACELLE = ['.dc.', 'dccb', 'dcbb', 'dcba', 'nkkn'];

function flame(len: number, wide: boolean): string[] {
  const rows = [wide ? 'CCCC' : '.CC.', '.CD.', '.DD.', '.DG.', '..G.', '..G.'];
  return rows.slice(0, len);
}

interface Pose { bank: number; flame: number; blink: boolean; nav: boolean; droop?: boolean }

function frameFront(p: Pose, back: boolean): Frame {
  const cv = canvas(W, H);
  // nav lights: front view → robot's right (green) is screen-left. Back view swaps them.
  const navL = p.nav ? (back ? 'R' : 'Q') : 'v';
  const navR = p.nav ? (back ? 'Q' : 'R') : 'v';
  const lY = 5 + p.bank + (p.droop ? 2 : 0), rY = 5 - p.bank + (p.droop ? 2 : 0);
  // nacelles + flames hang under the wings
  if (p.flame > 0) {
    put(cv, flame(p.flame, false), 4, lY + 10, K);
    put(cv, flame(p.flame, false), 20, rY + 10, K);
  }
  put(cv, NACELLE, 4, lY + 5, K);
  put(cv, NACELLE, 20, rY + 5, K);
  put(cv, WING_L(navL), 1, lY, K);
  put(cv, WING_L(navR), 19, rY, K, true);
  put(cv, back ? FUSE_BACK(p.nav) : FUSE_FRONT(p.blink), 9, 1 + (p.droop ? 2 : 0), K);
  return finish(cv, SCOUT_RAMPS);
}

// ---------------------------------------------------------------- side (facing right)

const SIDE_FIN = [
  '43....',
  '443...',
  '4443..',
  '44443.',
];

const SIDE_BODY = (blink: boolean): string[] => [
  '..344444444444kkk....',
  '.34444444444444kFEk..',
  blink ? '3444444444444kknnnk.' : '3444444444444kkEEnkk.',
  '33WW33333333333kkk443',
  '233WW3333333333333332',
  '22333333333333333322.',
  '.122222222222222221..',
];

/** Near wing in profile: swept back and down from the shoulder. */
const SIDE_WING = [
  '......WWw',
  '...WWw334',
  'Www33322.',
  '1122211..',
];

const SIDE_NACELLE = ['dccb', 'dcbb', 'dcba', 'nkkn'];

function frameSide(p: Pose, boost: number): Frame {
  const cv = canvas(W, H);
  const b = p.droop ? 2 : 0;
  const tilt = p.bank; // nose dip while moving (0 or 1)
  // far nacelle (darker, behind), its flame
  if (p.flame > 0) put(cv, flame(p.flame, false), 14, 14 + b, K);
  put(cv, ['abba', 'abba', 'aaaa', 'kkkk'], 14, 10 + b, K);
  // rear jet exhaust (horizontal flame when moving / boosting)
  if (boost > 0) {
    const f = ['..GDC', '.GDCC', '..GDC'];
    const len = Math.min(5, 2 + boost);
    put(cv, f.map((r) => r.slice(5 - len)), 6 - len, 8 + b, K);
  }
  put(cv, SIDE_FIN, 6, 1 + b, K);
  const body = SIDE_BODY(p.blink);
  // nose dip: rows shift right half down by `tilt`
  put(cv, body.map((r) => r.slice(0, 11)), 6, 5 + b, K);
  put(cv, body.map((r) => r.slice(11)), 17, 5 + b + tilt, K);
  put(cv, ['kk', 'kk'], 6, 11 + b, K); // tail-end nozzle shadow
  put(cv, SIDE_WING, 7, 10 + b, K);
  if (p.flame > 0) put(cv, flame(p.flame, false), 10, 14 + b, K);
  put(cv, SIDE_NACELLE, 10, 10 + b, K);
  // nav light on the near wing tip (robot's right when facing right = green)
  if (p.nav) put(cv, ['Q'], 7, 12 + b, K);
  return finish(cv, SCOUT_RAMPS);
}

// ---------------------------------------------------------------- sheet

type Dir = 'down' | 'up' | 'right';
function render(d: Dir, p: Pose, boost = 0): Frame {
  if (d === 'down') return frameFront(p, false);
  if (d === 'up') return frameFront(p, true);
  return frameSide(p, boost);
}

const IDLE: Pose[] = [
  { bank: 0, flame: 4, blink: false, nav: true },
  { bank: 0, flame: 3, blink: false, nav: true },
  { bank: 0, flame: 5, blink: false, nav: false },
  { bank: 0, flame: 3, blink: true, nav: false },
];
const MOVE: Pose[] = [
  { bank: 1, flame: 5, blink: false, nav: true },
  { bank: 1, flame: 6, blink: false, nav: true },
  { bank: -1, flame: 5, blink: false, nav: false },
  { bank: -1, flame: 6, blink: false, nav: false },
];

const RING_KEY: Record<string, Color> = { C: PAL.cyan[4], D: PAL.cyan[3], G: PAL.cyan[2], W: '#ffffff' };
// Recon ping: signal arcs radiating from the tail-fin antenna.
const PING_A = ['.D....D.', 'D......D', 'D......D', '.D....D.'];
const PING_B = [
  '..G..........G..',
  '.G............G.',
  'G..D........D..G',
  'G..D........D..G',
  '.G............G.',
  '..G..........G..',
];

export function scoutSheet(id = 'robot_scout', swap?: SwapTable): SpriteSheet {
  const R = (d: Dir, p: Pose, boost = 0): Frame => swapFrame(render(d, p, boost), swap);
  const anims: Record<string, ReturnType<typeof anim>> = {};
  for (const d of ['down', 'up', 'right'] as const) {
    anims[`idle_${d}`] = anim(IDLE.map((p) => R(d, p, d === 'right' ? 1 : 0)), 6);
    anims[`move_${d}`] = anim(MOVE.map((p, i) => R(d, { ...p, bank: d === 'right' ? (i % 2) : p.bank }, d === 'right' ? 2 + (i % 2) : 0)), 10);
  }
  // Ability (Tether / Recon): wings fold for a burst, thrusters flare, then a recon ping ripples out.
  const tuck: Pose = { bank: 0, flame: 2, blink: false, nav: true, droop: true };
  const flare: Pose = { bank: 0, flame: 6, blink: false, nav: true };
  const f0 = R('down', tuck);
  const f1 = fx(R('down', flare), ['W', 'C'], 13, 0, RING_KEY);
  const f2 = fx(R('down', flare), PING_A, 10, 0, RING_KEY);
  const f3 = fx(R('down', IDLE[0]!), PING_B, 6, 0, RING_KEY);
  anims['ability'] = anim([f0, f1, f2, f3], 10, false);
  anims['hurt'] = anim(hurtFrames(R('down', IDLE[0]!), SCOUT_RAMPS), 14, false);
  anims['standby'] = anim(standbyFrames(R('down', { bank: 0, flame: 0, blink: false, nav: false, droop: true }), SCOUT_RAMPS), 1);
  return buildSheet(id, anims, { anchorX: 14, anchorY: 24, hover: 0.9 });
}

