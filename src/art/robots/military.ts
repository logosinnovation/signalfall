// robot_military — olive armored mech with a shoulder cannon (GDD 4.3). The biggest robot.
// 32×32 frames, anchor bottom-centre (feet on row 30, outline row 31).
// The cannon rides the robot's RIGHT shoulder: screen-left facing down, screen-right facing up,
// near side facing right and far side facing left, so _left is authored (not mirrored).
// Glow: amber scanning visor, cannon status light, muzzle flash.

import type { SpriteSheet } from '../../contracts/art';
import { PAL, RampSet, buildSheet, type Color } from '../lib/index';
import { WARM_STEEL, type Canvas, type Frame, type Ink, anim, canvas, finish, fx, hurtFrames, ink, mirror, put, rev, standbyFrames } from './kit';

const S = 32;

/** Dedicated trim ramp (pauldron stripes, knee plates) — the partner variant swaps it. */
export const MIL_TRIM = ['#2e2414', '#5e4b2c', '#9a8052', '#d0b67e'] as const;

export const MIL_KEY: Record<string, Color> = {
  '0': PAL.olive[0], '1': PAL.olive[1], '2': PAL.olive[2], '3': PAL.olive[3], '4': PAL.olive[4],
  s: MIL_TRIM[1], S: MIL_TRIM[2], z: MIL_TRIM[3],
  a: PAL.steel[0], b: PAL.steel[1], c: PAL.steel[2], d: PAL.steel[3], e: PAL.steel[4],
  k: PAL.ink[2], n: PAL.ink[3], m: PAL.ink[4],
  E: PAL.amber[2], F: PAL.amber[3], X: PAL.amber[4], R: PAL.red[3],
};
const GLOW = ['E', 'F', 'X', 'R'];

/** Partner variant: slate-blue trim, cyan visor, warm gunmetal (see robots/index.ts). */
export const MIL_TRIM_ALT = ['#151c30', '#34446a', '#5873a6', '#9db4de'] as const;

export const MIL_RAMPS = new RampSet([PAL.olive, MIL_TRIM, MIL_TRIM_ALT, PAL.steel, WARM_STEEL, PAL.ink, PAL.amber, PAL.cyan, PAL.red]);

function altKey(): Record<string, Color> {
  return {
    ...MIL_KEY,
    s: MIL_TRIM_ALT[1], S: MIL_TRIM_ALT[2], z: MIL_TRIM_ALT[3],
    a: WARM_STEEL[0], b: WARM_STEEL[1], c: WARM_STEEL[2], d: WARM_STEEL[3], e: WARM_STEEL[4],
    E: PAL.cyan[2], F: PAL.cyan[3], X: PAL.cyan[4],
  };
}

function farOf(key: Record<string, Color>): Record<string, Color> {
  const f: Record<string, Color> = {};
  for (const k of Object.keys(key)) f[k] = GLOW.includes(k) ? key[k]! : MIL_RAMPS.step(key[k]!, -1);
  return f;
}

// Active inks (set per variant at the start of militarySheet; generation is synchronous).
let K: Ink = ink(MIL_KEY, GLOW);
let KF: Ink = ink(farOf(MIL_KEY), GLOW);

// ---------------------------------------------------------------- parts (front)

function visor(scan: number, blink: boolean, n: number): string {
  let v = '';
  for (let i = 0; i < n; i++) v += blink ? 'n' : i === scan || i === scan + 1 ? 'X' : i === scan - 1 || i === scan + 2 ? 'F' : 'E';
  return v;
}

/** Hull-style torso: the visor slit is cut into the armour (no separate head). */
function torsoFront(scan: number, blink: boolean): string[] {
  return [
    '..444444444433..',
    '.44333333333322.',
    '4433333333333222',
    '43kkkkkkkkkkkk22',
    `43k${visor(scan * 2, blink, 10)}k22`,
    '43kkkkkkkkkkkk22',
    '4333333333333222',
    '4244444444443212',
    '4243333333332212',
    '4243zSs33zSs2212',
    '4243333333332212',
    '4222222222222212',
    '3222222222222211',
    '.bdcccccccccccb.',
    '.abbbbbbbbbbbba.',
    '..aaaaaaaaaaaa..',
  ];
}

const TORSO_B = [
  '..334444444444..',
  '.23333333333334.',
  '2223333333333334',
  '22bddddddddddc34',
  '22bkkkkkkkkkkc34',
  '22bcccccccccca34',
  '22bkkkkkkkkkkc34',
  '22bcccccccccca34',
  '22bkkkkkkkkkkc34',
  '22baaaaaaaaaaa34',
  '2223333RR3333334',
  '1222222222222223',
  '1122222222222223',
  '.bcccccccccccdb.',
  '.abbbbbbbbbbbba.',
  '..aaaaaaaaaaaa..',
];

const PAULDRON = ['.44443.', '4433332', '4zSSSs2', '4333332', '3322221', '.11111.'];

const CANNON_POD = ['.4444433.', '443333322', '43kRkkk22', '432222221', '.1111111.'];
/** Barrel raised up and out over the shoulder (artillery rest), muzzle brake at the tip. */
const BARREL_UP = ['.bdb.....', 'bdkdb....', 'bdddcb...', '.bdccb...', '..bdccb..', '...bdccb.', '....bdccb'];
const ANTENNA = ['R', 'c', 'c', 'c', 'b', 'b'];

const ARM = ['.bcb.', '43332', '43332', '43322', '33221', 'bdcba', 'bccba', '.aaa.'];

const LEG = ['.bccb.', '433332', '433322', '4zSSs2', '.bccb.', '.bccb.'];
const FOOT = ['43333322', '33222221', '.111111.'];

// ---------------------------------------------------------------- poses

interface Pose {
  bob: number;        // torso offset (0 or 1 down)
  liftL: number;      // screen-left foot lift (px)
  liftR: number;
  scan: number;       // visor scan position 0..4
  blink: boolean;
  swing: number;      // arm swing (-1..1)
  recoil?: number;    // cannon recoil (px down)
}

function legs(cv: Canvas, p: Pose, k: Ink = K): void {
  const ly = 22 - p.liftL, ry = 22 - p.liftR;
  put(cv, LEG, 9, ly, k); put(cv, FOOT, 8, ly + 6, k);
  put(cv, LEG, 17, ry, k); put(cv, FOOT, 16, ry + 6, k);
  put(cv, ['.aaaa.'.repeat(1)], 13, 21, k);
}

function frameFront(p: Pose): Frame {
  const cv = canvas(S, S);
  const b = p.bob, r = p.recoil ?? 0;
  legs(cv, p);
  put(cv, ANTENNA, 27, 3 + b, K);
  put(cv, torsoFront(p.scan, p.blink), 8, 6 + b, K);
  // arms hang from the pauldrons
  put(cv, ARM, 2, 14 + b + p.swing, K);
  put(cv, ARM, 25, 14 + b - p.swing, K, true);
  put(cv, PAULDRON, 1, 9 + b, K);
  put(cv, PAULDRON, 24, 9 + b, K, true);
  // cannon on the robot's right shoulder = screen-left
  put(cv, BARREL_UP, 1, 1 + b + r, K);
  put(cv, CANNON_POD, 0, 6 + b + r, K);
  return finish(cv, MIL_RAMPS);
}

function frameBack(p: Pose): Frame {
  const cv = canvas(S, S);
  const b = p.bob, r = p.recoil ?? 0;
  legs(cv, p);
  put(cv, ANTENNA, 4, 3 + b, K);
  put(cv, TORSO_B, 8, 6 + b, K);
  put(cv, ARM, 2, 14 + b - p.swing, K);
  put(cv, ARM, 25, 14 + b + p.swing, K, true);
  put(cv, PAULDRON, 1, 9 + b, K);
  put(cv, PAULDRON, 24, 9 + b, K, true);
  // cannon on screen-right, ammo feed running down into the backpack
  put(cv, rev(BARREL_UP), 22, 1 + b + r, K);
  put(cv, rev(CANNON_POD), 23, 6 + b + r, K);
  put(cv, ['ab', 'ab', 'ab'], 22, 10 + b, K);
  return finish(cv, MIL_RAMPS);
}

// ---------------------------------------------------------------- side (facing right)

function torsoSide(scan: number, blink: boolean): string[] {
  return [
    '..444444443..',
    '.44333333332.',
    '4433333333kkk',
    `433333333k${visor(scan, blink, 3)}`,
    '43333333333kk',
    '4333333333322',
    '4222222222222',
    '4244444443212',
    '4243333333212',
    '4243333333212',
    '4222222222212',
    '3222222222211',
    '.bdccccccccb.',
    '.abbbbbbbbba.',
    '..aaaaaaaaa..',
  ];
}
const PACK_S = ['bddc', 'bkkc', 'bccb', 'bkkc', 'bccb', 'bkkb', 'abba', '.aa.'];
const BARREL_S = [
  '.........bddb',
  '........bdcb.',
  '.......dccb.',
  '.....dccb...',
  '...dccb.....',
  '.dccb.......',
  'dcb.........',
];
const POD_S = ['.4444433.', '43kRkkk32', '433333332', '322222221'];
const LEG_S = ['.bccb.', '.43332', '.43322', '.zSSs.', '.bccb.', '.bccb.'];
const FOOT_S = ['4333332.', '33222222', '.1111111'];

function frameSide(p: Pose, cannonNear: boolean): Frame {
  const cv = canvas(S, S);
  const b = p.bob, r = p.recoil ?? 0;
  // stride: near leg forward when liftL, back when liftR
  const st = p.liftL > 0 ? 1 : p.liftR > 0 ? -1 : 0;
  // far leg (darker), behind
  put(cv, LEG_S, 12 - st, 22 - p.liftR, KF);
  put(cv, FOOT_S, 12 - st, 28 - p.liftR, KF);
  // far arm
  put(cv, ARM.slice(1), 13 - p.swing, 15 + b, KF);
  if (!cannonNear) {
    // cannon on the far shoulder: barrel and pod peek over the torso
    put(cv, BARREL_S, 13, 1 + b + r, KF);
    put(cv, POD_S, 9, 6 + b + r, KF);
  }
  put(cv, PACK_S, 6, 10 + b, K);
  put(cv, torsoSide(p.scan, p.blink), 10, 7 + b, K);
  // near leg
  put(cv, LEG_S, 13 + st, 22 - p.liftL, K);
  put(cv, FOOT_S, 13 + st, 28 - p.liftL, K);
  put(cv, ['.aaaaa.'], 12, 21, K);
  if (cannonNear) {
    put(cv, BARREL_S, 13, 1 + b + r, K);
    put(cv, POD_S, 9, 6 + b + r, K);
  }
  put(cv, PAULDRON, 10, 10 + b, K);
  put(cv, ARM, 11 + p.swing, 15 + b, K);
  return finish(cv, MIL_RAMPS);
}

// ---------------------------------------------------------------- sheet

type Dir = 'down' | 'up' | 'right' | 'left';
function render(d: Dir, p: Pose): Frame {
  if (d === 'down') return frameFront(p);
  if (d === 'up') return frameBack(p);
  if (d === 'right') return frameSide(p, true);
  return mirror(frameSide(p, false));
}

const IDLE: Pose[] = [
  { bob: 0, liftL: 0, liftR: 0, scan: 0, blink: false, swing: 0 },
  { bob: 0, liftL: 0, liftR: 0, scan: 2, blink: false, swing: 0 },
  { bob: 1, liftL: 0, liftR: 0, scan: 4, blink: false, swing: 0 },
  { bob: 1, liftL: 0, liftR: 0, scan: 2, blink: true, swing: 0 },
];
const MOVE: Pose[] = [
  { bob: 1, liftL: 0, liftR: 0, scan: 2, blink: false, swing: 0 },
  { bob: 0, liftL: 2, liftR: 0, scan: 2, blink: false, swing: 1 },
  { bob: 1, liftL: 0, liftR: 0, scan: 2, blink: false, swing: 0 },
  { bob: 0, liftL: 0, liftR: 2, scan: 2, blink: false, swing: -1 },
];

const FLASH_KEY: Record<string, Color> = { W: '#ffffff', X: PAL.amber[4], F: PAL.amber[3], E: PAL.orange[3], s: PAL.steel[3], g: PAL.steel[2] };
const MUZZLE_BIG = [
  '..E.X.E..',
  'E..XWX..E',
  '.XXWWWXX.',
  '..XWWWX..',
  '...FXF...',
];
const MUZZLE_SMALL = ['.X.', 'XWX', '.F.'];
const SMOKE = ['.gs.', 'gssg', '.gg.'];

export function militarySheet(id = 'robot_military', alt = false): SpriteSheet {
  const key = alt ? altKey() : MIL_KEY;
  K = ink(key, GLOW);
  KF = ink(farOf(key), GLOW);
  const anims: Record<string, ReturnType<typeof anim>> = {};
  for (const d of ['down', 'up', 'right', 'left'] as const) {
    anims[`idle_${d}`] = anim(IDLE.map((p) => render(d, p)), 3);
    anims[`move_${d}`] = anim(MOVE.map((p) => render(d, p)), 6);
  }
  // Ability (Cannon / Demolish): brace, fire (muzzle flash), recoil + smoke, settle.
  const brace = render('down', { bob: 1, liftL: 0, liftR: 0, scan: 2, blink: false, swing: 0 });
  const fire = fx(render('down', { bob: 1, liftL: 0, liftR: 0, scan: 2, blink: false, swing: 0, recoil: 1 }), MUZZLE_BIG, -2, -1, FLASH_KEY);
  const recoil = fx(fx(render('down', { bob: 0, liftL: 0, liftR: 0, scan: 2, blink: false, swing: 0, recoil: 1 }), MUZZLE_SMALL, 1, 1, FLASH_KEY), SMOKE, 4, 0, FLASH_KEY, false);
  const settle = fx(render('down', IDLE[0]!), ['.g', 'gs'], 4, 0, FLASH_KEY, false);
  anims['ability'] = anim([brace, fire, recoil, settle], 9, false);
  anims['hurt'] = anim(hurtFrames(render('down', IDLE[0]!), MIL_RAMPS), 14, false);
  anims['standby'] = anim(standbyFrames(render('down', { bob: 1, liftL: 0, liftR: 0, scan: 2, blink: false, swing: 1, recoil: 1 }), MIL_RAMPS), 1);
  const sheet = buildSheet(id, anims, { anchorX: 16, anchorY: 32 });
  K = ink(MIL_KEY, GLOW);
  KF = ink(farOf(MIL_KEY), GLOW);
  return sheet;
}
