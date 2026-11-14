// robot_scientist — white and cyan hovering drone with a large scanner lens (GDD 4.3). Hover 0.45.
// 24×24 frames, anchor bottom-centre. Symmetric, so no explicit _left (engine mirrors).
// The egg shell is shaded procedurally (shadeSphere, light upper-left); lens, fins and
// hover emitter are hand-placed. Glow: lens, fin tips, emitter, status lights.

import type { PixelImage, SpriteSheet } from '../../contracts/art';
import {
  PAL, RampSet, buildSheet, hline, plot, shadeSphere, swapRamps, type Color,
} from '../lib/index';
import {
  STEEL_TO_WARM, type Canvas, type Frame, type SwapTable, WARM_STEEL, anim, canvas, finish, fx, hurtFrames, ink, put,
  standbyFrames, swapFrame,
} from './kit';

const S = 24;

/** Dedicated shell and paint ramps (the partner variant swaps these alone). */
export const SCI_SHELL = ['#363c58', '#6f7b9c', '#aab8d2', '#dfe7f3', '#fbfdff'] as const;
export const SCI_TRIM = ['#103348', '#1d6a8a', '#33a3c4', '#7fdcef'] as const;

export const SCI_KEY: Record<string, Color> = {
  '0': SCI_SHELL[0], '1': SCI_SHELL[1], '2': SCI_SHELL[2], '3': SCI_SHELL[3], '4': SCI_SHELL[4],
  t: SCI_TRIM[1], T: SCI_TRIM[2], u: SCI_TRIM[3],
  a: PAL.steel[0], b: PAL.steel[1], c: PAL.steel[2], d: PAL.steel[3],
  k: PAL.ink[2], n: PAL.ink[3], m: PAL.ink[4],
  // glow
  G: PAL.cyan[2], D: PAL.cyan[3], C: PAL.cyan[4], X: '#ffffff', L: PAL.cyan[3], Y: PAL.amber[3],
};
const K = ink(SCI_KEY, ['G', 'D', 'C', 'X', 'L', 'Y']);

/** Partner variant: warm ivory shell and teal-green paint (the lens stays cyan). */
export const SCI_SHELL_ALT = ['#40342f', '#83746a', '#c2b3a3', '#ece3d6', '#fffaf1'] as const;
export const SCI_TRIM_ALT = ['#0e3a2c', '#1b7a58', '#36b083', '#8ee6c2'] as const;
export const SCIENTIST_ALT_SWAP: SwapTable = [
  ...swapRamps(SCI_SHELL, SCI_SHELL_ALT),
  ...swapRamps(SCI_TRIM, SCI_TRIM_ALT),
  ...STEEL_TO_WARM,
];

export const SCI_RAMPS = new RampSet([
  SCI_SHELL, SCI_TRIM, SCI_SHELL_ALT, SCI_TRIM_ALT, PAL.steel, WARM_STEEL, PAL.ink, PAL.cyan, PAL.amber,
]);

interface Pose { look: number; iris: 0 | 1 | 2; field: number; fin: boolean; tilt: number; off?: boolean }

function shell(img: PixelImage, cx: number, cy: number, rx: number, ry: number): void {
  shadeSphere(img, cx, cy, rx, ry, SCI_SHELL.slice(1), { ambient: 0.3, specular: 0.97 });
}

/** Hover emitter + downward field shimmer (glow). */
function emitter(cv: Canvas, cx: number, y: number, field: number): void {
  if (field < 0) { put(cv, ['.abbba.', 'akkkkka', '.kkkkk.'], cx - 3, y, K); return; }
  put(cv, ['.abbba.', 'akDDDka', '.kkkkk.'], cx - 3, y, K);
  const rows = field === 0 ? ['.DCD.', '..G..'] : field === 1 ? ['.DCD.', '.GDG.', '..G..'] : ['.GDG.', '..D..'];
  put(cv, rows, cx - 2, y + 3, K);
}

/** Big scanner lens, centre (cx, cy). iris 0..2 = pupil size (pulse). */
function lens(cv: Canvas, cx: number, cy: number, iris: number, off: boolean): void {
  const rows = [
    '..bbbb..',
    '.bkGGkb.',
    'bkGDDGkb',
    'bGDCCDGb',
    'bGDCCDGb',
    'bkGDDGka',
    '.akGGka.',
    '..aaaa..',
  ];
  put(cv, rows, cx - 4, cy - 4, K);
  // iris (dark pupil ring), pulses with the sweep
  if (iris === 0) put(cv, ['nn', 'nn'], cx - 1, cy - 1, K);
  else if (iris === 1) put(cv, ['.nn.', 'nCXn', 'nXCn', '.nn.'], cx - 2, cy - 2, K);
  else put(cv, ['nX', 'Xn'], cx - 1, cy - 1, K);
  put(cv, ['X'], cx - 3, cy - 2, K); // glint upper-left
  if (off) put(cv, rows.map((r) => r.replace(/[GDCX]/g, 'n')), cx - 4, cy - 4, K);
}

function frameDown(p: Pose, back: boolean): Frame {
  const cv = canvas(S, S);
  const cx = 11.5, cy = 9 + p.tilt;
  // side fins (behind the shell)
  const fin = p.fin ? 'L' : 't';
  put(cv, [`${fin}.`, 'Tt', 'Tt', '.t'], 2, 7 + p.tilt, K);
  put(cv, [`.${fin}`, 'tt', 'tt', 't.'], 20, 7 + p.tilt, K);
  put(cv, ['3T', '2t'], 3, 9 + p.tilt, K);
  put(cv, ['T2', 't1'], 19, 9 + p.tilt, K);
  // antenna nub
  put(cv, ['.D.', 'dcb'], 10, 1 + p.tilt, K);
  shell(cv.img, cx, cy, 7.5, 7);
  // equator seam + cyan paint band
  for (let x = 5; x <= 18; x++) {
    const y = 13 + p.tilt;
    plot(cv.img, x, y, x < 8 ? SCI_TRIM[2] : x > 15 ? SCI_TRIM[1] : SCI_TRIM[2]);
    plot(cv.img, x, y + 1, SCI_SHELL[1]);
  }
  hline(cv.img, 6, 17, 15 + p.tilt, SCI_SHELL[1]);
  if (!back) {
    lens(cv, 12, 8 + p.tilt + p.look, p.iris, !!p.off);
    put(cv, ['Y'], 7, 13 + p.tilt, K);
  } else {
    // back: vent grille and a ring of status lights
    put(cv, ['.bbbbbb.', 'bkkkkkka', 'bcccccca', 'bkkkkkka', '.aaaaaa.'], 8, 5 + p.tilt, K);
    put(cv, p.fin ? ['L.L.L'] : ['t.L.t'], 10, 11 + p.tilt, K);
  }
  emitter(cv, 12, 16 + p.tilt, p.field);
  return finish(cv, SCI_RAMPS);
}

function frameSide(p: Pose): Frame {
  const cv = canvas(S, S);
  const cx = 9.5, cy = 9 + p.tilt;
  // rear fin (near side), antenna
  put(cv, ['.D.', 'dcb'], 8, 1 + p.tilt, K);
  shell(cv.img, cx, cy, 7, 7);
  for (let x = 3; x <= 16; x++) plot(cv.img, x, 13 + p.tilt, x > 13 ? SCI_TRIM[1] : SCI_TRIM[2]);
  hline(cv.img, 4, 15, 15 + p.tilt, SCI_SHELL[1]);
  const fin = p.fin ? 'L' : 't';
  put(cv, [`${fin}TT.`, '.Ttt', '..tt'], 2, 7 + p.tilt, K);
  // lens barrel sticking out of the front (right)
  const ly = 6 + p.tilt + p.look;
  put(cv, ['.bbbk..', 'bcccbkk', 'bccbkGD', 'bccbkDC', 'bccbkDC', 'bccbkGD', 'abbakkk', '.aaak..'], 14, ly - 1, K);
  put(cv, p.iris === 1 ? ['X', 'C'] : p.iris === 2 ? ['C', 'X'] : ['D', 'C'], 20, ly + 1, K);
  if (p.off) put(cv, ['nn', 'nn', 'nn', 'nn'], 19, ly + 1, K);
  put(cv, ['Y'], 5, 13 + p.tilt, K);
  emitter(cv, 9, 16 + p.tilt, p.field);
  return finish(cv, SCI_RAMPS);
}

type Dir = 'down' | 'up' | 'right';
function render(d: Dir, p: Pose): Frame {
  return d === 'right' ? frameSide(p) : frameDown(p, d === 'up');
}

const IDLE: Pose[] = [
  { look: 0, iris: 0, field: 0, fin: true, tilt: 0 },
  { look: 0, iris: 1, field: 1, fin: true, tilt: 0 },
  { look: 0, iris: 2, field: 2, fin: false, tilt: 0 },
  { look: 0, iris: 1, field: 1, fin: false, tilt: 0 },
];
const MOVE: Pose[] = [
  { look: 1, iris: 0, field: 2, fin: true, tilt: 1 },
  { look: 1, iris: 1, field: 1, fin: true, tilt: 1 },
  { look: 1, iris: 0, field: 2, fin: false, tilt: 1 },
  { look: 1, iris: 1, field: 0, fin: false, tilt: 1 },
];

const BEAM_KEY: Record<string, Color> = { G: PAL.cyan[2], D: PAL.cyan[3], C: PAL.cyan[4], X: '#ffffff' };
// Scan beam fanning down from the lens to the ground (drawn after the outline: pure light).
const BEAM_A = ['..XX..', '.CDDC.', 'D.GG.D'];
const BEAM_B = [
  '...XX...',
  '..CXXC..',
  '.D.CC.D.',
  'D..DD..D',
  '...GG...',
];
const BEAM_C = [
  '.G..D..G.',
  'G.......G',
  '.........',
  'G.......G',
  '.G..D..G.',
];

export function scientistSheet(id = 'robot_scientist', swap?: SwapTable): SpriteSheet {
  const R = (d: Dir, p: Pose): Frame => swapFrame(render(d, p), swap);
  const anims: Record<string, ReturnType<typeof anim>> = {};
  for (const d of ['down', 'up', 'right'] as const) {
    anims[`idle_${d}`] = anim(IDLE.map((p) => R(d, p)), 5);
    anims[`move_${d}`] = anim(MOVE.map((p) => R(d, p)), 8);
  }
  // Ability (Weather / Experiment / Analyze): lens charges, scan beam sweeps down, pulse ring.
  const charge = R('down', { look: 0, iris: 1, field: 2, fin: true, tilt: 0 });
  const f0 = fx(charge, ['X'], 12, 8, BEAM_KEY);
  const f1 = fx(charge, BEAM_A, 9, 12, BEAM_KEY);
  const f2 = fx(charge, BEAM_B, 8, 12, BEAM_KEY);
  const f3 = fx(R('down', IDLE[0]!), BEAM_C, 7, 4, BEAM_KEY);
  anims['ability'] = anim([f0, f1, f2, f3], 9, false);
  anims['hurt'] = anim(hurtFrames(R('down', IDLE[0]!), SCI_RAMPS), 14, false);
  anims['standby'] = anim(standbyFrames(R('down', { look: 1, iris: 0, field: -1, fin: false, tilt: 2 }), SCI_RAMPS), 1);
  return buildSheet(id, anims, { anchorX: 12, anchorY: 24, hover: 0.45 });
}

