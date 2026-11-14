// npc_biscuit: the family dog. A scruffy ginger mutt with a cream chest, floppy dark ears and a red collar.
// 16x14 frames, anchor bottom-centre (paws on row 12, row 13 holds the outline).
// Anims: idle_{down,up,right} (tail wag), walk_{down,up,right} (4 frames), sit_{down,up,right}, bark_{down,up,right}
// plus wave_down (a hop-bark) so any scene that calls the character anims on him still reads. Left is mirrored by the engine.

import type { PixelImage, SpriteSheet } from '../../contracts/art';
import { PAL, RampSet, autoOutline, buildSheet, createImage, plot, stamp, type AnimFrames, type Color } from '../lib/index';

const W = 16, H = 14;

const FUR = ['#3b2216', '#7d4a2a', '#b9783f', '#dba264', '#f3cf96'] as const;
const CREAM = ['#4d4036', '#a69882', '#cfc2a8', '#f1e8d2'] as const;
const EAR = ['#2c1810', '#4e2c1c', '#6e4028'] as const;
const KEY: Record<string, Color> = {
  '1': FUR[1], '2': FUR[2], '3': FUR[3], '4': FUR[4],
  c: CREAM[3], C: CREAM[2], s: CREAM[1],
  e: EAR[1], E: EAR[2], d: EAR[0],
  k: '#160e14', p: '#e0687a', P: '#b04a5c', r: PAL.red[3], R: PAL.red[2], w: '#ffffff',
};
const RAMPS = new RampSet([FUR, CREAM, EAR, PAL.red, ['#160e14', '#3a2a34']]);

type Pose = { tail: number; bob: number; step: number; mouth: boolean; head: number; hop?: number };

function put(img: PixelImage, rows: readonly string[], x: number, y: number): void {
  for (const r of rows) if (r.length !== rows[0]!.length) console.error('[art] npc_biscuit part has ragged rows', r);
  stamp(img, rows, x, y, KEY);
}

/** A two-pixel-wide leg with a cream paw; `shift` slants the foot, `up` lifts the paw. */
function leg(img: PixelImage, x: number, y0: number, y1: number, shift: number, light: string, dark: string, up = 0): void {
  const n = y1 - y0;
  for (let y = y0; y <= y1 - up; y++) {
    const off = Math.round((shift * (y - y0)) / Math.max(1, n));
    const paw = y >= y1 - up - 0 && y === y1 - up;
    plot(img, x + off, y, KEY[paw ? 'c' : light]!);
    plot(img, x + off + 1, y, KEY[paw ? 'C' : dark]!);
  }
}

// ---------------------------------------------------------------- side (facing right)

const SIDE_BODY = [
  '..........233...',
  '.........23333..',
  '..2......2e33k3.',
  '.223.3.33ee333ck',
  '.2333333333ecccc',
  '.12333333333cpP.',
  '..11233333rcccC.',
  '..11222222rcC...',
];

/** Shorten the torso by two columns (keeps the head where it is) so the tail has room on the left. */
const SIDE_SHORT = SIDE_BODY.map((r, i) => (i < 2 ? r : '..' + r.slice(0, 4) + r.slice(6)));

function side(p: Pose): PixelImage {
  const img = createImage(W, H);
  const dy = p.bob;
  put(img, SIDE_SHORT, 0, 2 + dy - 2 + 0);
  // mouth: closed shows only a cream jaw
  if (!p.mouth) { plot(img, 14, 7 + dy, KEY.C!); plot(img, 13, 7 + dy, KEY.C!); }
  // tail (scruffy): three poses
  const tails: [number, number][][] = [
    [[2, 5], [1, 4], [1, 3], [0, 2]], [[2, 5], [1, 4], [1, 3], [1, 2]], [[2, 5], [1, 5], [0, 4], [0, 3]], [[2, 5], [1, 4], [0, 4], [0, 3]],
  ];
  tails[p.tail % tails.length]!.forEach(([x, y], i) => plot(img, x, y + dy, KEY[i === 3 ? '4' : i === 2 ? '3' : '2']!));
  // legs: far pair darker and behind (drawn first would be covered, so they sit just under the belly)
  const s = p.step;
  const fl = s === 0 ? 1 : s === 2 ? -1 : 0, bl = -fl;
  const lift = (k: number): number => (s === 1 && k === 0 ? 1 : s === 3 && k === 1 ? 1 : 0);
  leg(img, 6, 10 + dy, 12, bl, '1', 'e', lift(1));
  leg(img, 8, 10 + dy, 12, fl, '1', 'e', lift(0));
  leg(img, 4, 10 + dy, 12, -bl, '2', '1', lift(0));
  leg(img, 10, 10 + dy, 12, -fl, '3', '2', lift(1));
  return img;
}

function sideSit(p: Pose): PixelImage {
  const img = createImage(W, H);
  const hy = p.head;
  put(img, [
    '...........233..',
    '..........23333.',
    '..........2e33k3',
    '.........2ee333c',
    '.....2....ee33cc',
    '...2333...e3cccp',
    '..223333.rcccccP',
    '.12333333rccC.C.',
    '.12333333cccC...',
    '.1223333ccCs....',
    '.1122233cC......',
  ], 0, hy);
  if (!p.mouth) { plot(img, 14, 7 + hy, KEY.C!); plot(img, 15, 7 + hy, KEY.C!); }
  // haunch, hind paw forward on the ground, straight front legs
  put(img, ['.22.', '1111'], 4, 11);
  put(img, ['.cc.', '.CC.'], 9, 11);
  const tl: [number, number][][] = [[[3, 11], [2, 11], [1, 11], [0, 10]], [[3, 11], [2, 11], [1, 11], [0, 11]], [[3, 11], [2, 10], [1, 10], [0, 9]]];
  tl[p.tail % 3]!.forEach(([x, y], i) => plot(img, x, y, KEY[i === 3 ? '4' : i === 2 ? '3' : '2']!));
  return img;
}

// ---------------------------------------------------------------- front (facing the camera)

const FRONT_HEAD = [
  '.....233332.....',
  '...dd2333332dd..',
  '...ee2k33k2ee...',
  '...eE23cc32Ee...',
  '....e.2ckkc2.e..',
  '.....13cccc31...',
];

function front(p: Pose): PixelImage {
  const img = createImage(W, H);
  const dy = p.bob, hy = p.head;
  // tail tip peeking out behind the hip, wagging between two spots
  const tx = [[12, 8], [13, 7], [12, 7], [13, 8]][p.tail % 4]!;
  plot(img, tx[0]!, tx[1]! + dy, KEY['2']!); plot(img, tx[0]! - 1, tx[1]! + 1 + dy, KEY['1']!);
  // haunches behind the front legs
  put(img, ['.2333332.', '123333321'], 4, 9 + dy);
  // chest and cream bib
  put(img, ['.2333332.', '.23ccc32.', '.1.cCc.1.'].slice(0, 2), 3, 7 + dy);
  put(img, ['23ccc32'], 4, 8 + dy);
  put(img, ['..cCc..'], 4, 9 + dy);
  // front legs
  const s = p.step;
  const lA = s === 1 ? 1 : 0, lB = s === 3 ? 1 : 0;
  leg(img, 5, 10 + dy, 12, 0, 'c', 'C', lA);
  leg(img, 9, 10 + dy, 12, 0, 'c', 'C', lB);
  plot(img, 5, 12 + dy - lA + 0, KEY.c!);
  // head over everything; the red collar sits under it
  put(img, FRONT_HEAD, 0, 1 + hy + dy);
  put(img, ['.rrrrrr.'], 4, 7 + hy + dy);
  if (p.mouth) { plot(img, 7, 7 + hy + dy - 1, KEY.P!); plot(img, 8, 7 + hy + dy - 1, KEY.p!); plot(img, 8, 7 + hy + dy, KEY.p!); }
  return img;
}

function frontSit(p: Pose): PixelImage {
  const img = createImage(W, H);
  const tx = [[11, 11], [12, 10], [11, 10], [12, 11]][p.tail % 4]!;
  plot(img, tx[0]!, tx[1]!, KEY['2']!); plot(img, tx[0]! + 1, tx[1]!, KEY['3']!); plot(img, tx[0]! - 1, tx[1]!, KEY['1']!);
  put(img, ['.233332.', '23333332', '12333321', '11222211'], 4, 8);
  put(img, ['.c..c.'], 5, 9);
  put(img, ['.cc..cc.', '.CC..CC.'], 4, 11);
  put(img, ['23ccc32'], 4, 8);
  put(img, FRONT_HEAD, 0, 2 + p.head);
  put(img, ['.rrrrrr.'], 4, 8 + p.head);
  if (p.mouth) { plot(img, 7, 8 + p.head - 1, KEY.P!); plot(img, 8, 8 + p.head - 1, KEY.p!); plot(img, 8, 8 + p.head, KEY.p!); }
  return img;
}

// ---------------------------------------------------------------- back (facing away)

const BACK_HEAD = [
  '.....233332.....',
  '...dd2333332dd..',
  '...ee2333332ee..',
  '...eE2333332Ee..',
  '....e.23332.e...',
  '.....1.rrr.1....',
];

function back(p: Pose): PixelImage {
  const img = createImage(W, H);
  const dy = p.bob;
  put(img, ['.23333332.', '2333333321', '2333333321', '1233333311', '.12222211.'], 3, 7 + dy);
  put(img, ['23', '12'], 3, 11 + dy);
  const s = p.step;
  const lA = s === 1 ? 1 : 0, lB = s === 3 ? 1 : 0;
  leg(img, 5, 11 + dy, 12, 0, '2', '1', lA);
  leg(img, 9, 11 + dy, 12, 0, '2', '1', lB);
  put(img, BACK_HEAD, 0, 1 + p.head + dy);
  // tail up over the rump, wagging left and right
  const tx = [[8, 6], [9, 6], [8, 6], [7, 6]][p.tail % 4]!;
  plot(img, tx[0]!, tx[1]! + dy, KEY['3']!); plot(img, tx[0]!, tx[1]! + 1 + dy, KEY['2']!);
  plot(img, tx[0]! + (p.tail % 4 === 1 ? 1 : p.tail % 4 === 3 ? -1 : 0), tx[1]! - 1 + dy, KEY['4']!);
  return img;
}

function backSit(p: Pose): PixelImage {
  const img = createImage(W, H);
  put(img, ['.23333332.', '2333333321', '2333333321', '1233333311', '1122222211'], 3, 8);
  put(img, ['.cc..cc.', '.CC..CC.'], 4, 11);
  put(img, BACK_HEAD, 0, 2 + p.head);
  const tx = [[8, 9], [9, 9], [8, 9], [7, 9]][p.tail % 4]!;
  plot(img, tx[0]!, tx[1]!, KEY['3']!); plot(img, tx[0]!, tx[1]! + 1, KEY['2']!);
  return img;
}

// ---------------------------------------------------------------- sheet

function fin(img: PixelImage): PixelImage { return autoOutline(img, { ramps: RAMPS }); }

const P = (o: Partial<Pose> = {}): Pose => ({ tail: 0, bob: 0, step: 0, mouth: false, head: 0, ...o });

function seq(fn: (p: Pose) => PixelImage, poses: Pose[], fps: number, loop = true): AnimFrames {
  return { frames: poses.map((p) => fin(fn(p))), fps, loop };
}

export function biscuitSheet(): SpriteSheet {
  const idleP = [P({ tail: 0 }), P({ tail: 1 }), P({ tail: 2 }), P({ tail: 3 }), P({ tail: 1, bob: 1 }), P({ tail: 0 })];
  const walkP = [0, 1, 2, 3].map((s) => P({ step: s, tail: s, bob: s % 2 === 1 ? -1 : 0 }));
  const sitP = [P({ tail: 0 }), P({ tail: 1 }), P({ tail: 2 }), P({ tail: 3 })];
  const barkP = [P({ head: 0 }), P({ head: -1, mouth: true }), P({ head: 0, mouth: true, bob: -1 }), P({ head: 0 })];
  const hopP = [P({ bob: 0 }), P({ bob: -1, mouth: true, tail: 1 }), P({ bob: -2, mouth: true, tail: 3 }), P({ bob: -1, tail: 2 }), P({ bob: 0, tail: 0 })];
  const anims: Record<string, AnimFrames> = {
    idle_down: seq(front, idleP, 5), idle_up: seq(back, idleP, 5), idle_right: seq(side, idleP, 5),
    walk_down: seq(front, walkP, 9), walk_up: seq(back, walkP, 9), walk_right: seq(side, walkP, 9),
    sit_down: seq(frontSit, sitP, 5), sit_up: seq(backSit, sitP, 5), sit_right: seq(sideSit, sitP, 5),
    bark_down: seq(front, barkP, 8, false), bark_up: seq(back, barkP, 8, false), bark_right: seq(side, barkP, 8, false),
    wave_down: seq(front, hopP, 9),
  };
  return buildSheet('npc_biscuit', anims, { anchorX: 8, anchorY: 13 });
}
