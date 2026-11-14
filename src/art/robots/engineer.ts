// robot_engineer — quality-bar reference sprite (GDD 4.3: orange boxy bot on treads, wrench arm).
// 24×24 frames, anchor bottom-centre. idle_{down,up,left,right} (4 f) and move_{dir} (4 f).
// The wrench is in the robot's RIGHT hand, so it sits screen-left when facing down,
// screen-right facing up, in FRONT of the body facing right and BEHIND it facing left
// (left is therefore authored explicitly, not mirrored).
// Technique: hand-authored ASCII parts (stamp) composed per frame, then one auto-outline
// pass with hue-matched dark shades. Emissive pixels are stamped into a parallel mask.

import type { PixelImage, SpriteSheet } from '../../contracts/art';
import {
  PAL, RampSet, autoOutline, blit, buildSheet, createImage, flipX, stamp, swapRamps, type Color,
} from '../lib/index';
import { STEEL_TO_WARM, type SwapTable, WARM_STEEL, anim, fx, hurtFrames, standbyFrames, swapFrame } from './kit';

const F = 24;

/** Palette keys used by every part below. */
export const ENGINEER_KEY: Record<string, Color> = {
  // orange shell (role color)
  '1': PAL.orange[1], '2': PAL.orange[2], '3': PAL.orange[3], '4': PAL.orange[4],
  // steel
  a: PAL.steel[0], b: PAL.steel[1], c: PAL.steel[2], d: PAL.steel[3], e: PAL.steel[4],
  // visor / dark recesses
  k: PAL.ink[2], n: PAL.ink[3], m: PAL.ink[4],
  // eyes (emissive)
  E: PAL.cyan[3], F: PAL.cyan[4],
  // hazard stripe, lights
  A: PAL.amber[3], L: PAL.amber[3], Y: PAL.amber[4], B: PAL.amber[2],
  // tread rubber + lugs
  r: '#2b2b3b', l: PAL.steel[1], g: '#1d1d29',
};
/** Keys that glow (copied into the emissive mask). */
const GLOW = new Set(['E', 'F', 'L', 'Y']);

const RAMPS = new RampSet([
  PAL.orange, PAL.steel, PAL.ink, PAL.cyan, PAL.amber, ['#141420', '#1d1d29', '#2b2b3b', PAL.steel[1]],
  WARM_STEEL, PAL.green,
]);

/** Partner variant: green optics and warm gunmetal. */
export const ENGINEER_ALT_SWAP: SwapTable = [
  ...swapRamps([PAL.cyan[2], PAL.cyan[3], PAL.cyan[4]], [PAL.green[2], PAL.green[3], PAL.green[4]]),
  ...STEEL_TO_WARM,
];

interface Canvas { img: PixelImage; em: PixelImage }

function put(cv: Canvas, rows: readonly string[], x: number, y: number, key: Record<string, Color> = ENGINEER_KEY): void {
  stamp(cv.img, rows, x, y, key);
  // Glow keys copy into the mask; every other key CLEARS it, so a part stamped over a
  // light correctly hides that light.
  const emKey: Record<string, Color> = {};
  for (const k of Object.keys(key)) emKey[k] = GLOW.has(k) ? key[k]! : 0;
  stamp(cv.em, rows, x, y, emKey);
}

// ---------------------------------------------------------------- parts

function bodyFront(blink: boolean): string[] {
  return [
    '.4444444444.',
    '444444444443',
    '444444444443',
    '333333333332',
    '3kkkkkkkkk32',
    blink ? '3kmnnnnnnk32' : '3kmFEnFEnk32',
    blink ? '3knFEnFEnk32' : '3knEEnEEnk32',
    '3kkkkkkkkk32',
    '333333333332',
    '3AAkkAAkkA22',
    '3AkkAAkkAA22',
    '222222222221',
  ];
}

function bodyBack(): string[] {
  return [
    '.4444444444.',
    '444444444443',
    '444444444443',
    '333333333332',
    '3ddddddddd32',
    '3dcccccccb32',
    '3dkkkkkkkb32',
    '3dcccccccb32',
    '3dkkkkkkkb32',
    '3bbbbbbbbb32',
    '3L3333333L22',
    '222222222221',
  ];
}

function bodySide(blink: boolean): string[] {
  return [
    '.444444444.',
    '44444444443',
    '44444444443',
    '333333kkkk2',
    blink ? '33333kmnnk2' : '33333kmFEk2',
    blink ? '33333knFEk2' : '33333knEEk2',
    '333333kkkk2',
    '33333333332',
    '3AAkkAAkkA2',
    '3AkkAAkkAA2',
    '22222222221',
  ];
}

function antenna(on: boolean): string[] {
  return on ? ['YL', 'LB', 'd.', 'd.', 'b.'] : ['BB', 'B2', 'd.', 'd.', 'b.'];
}

/** Tread seen end-on (down/up views). phase 0..3 scrolls the lugs. */
function treadEnd(phase: number): string[] {
  const rows = ['.ddd.', 'dcccb'];
  for (let i = 0; i < 6; i++) {
    const p = (i + phase) % 4;
    const c = p === 0 ? 'l' : 'r';
    rows.push(i === 5 ? `.${c}${c}${c}.` : `${c}${c}${c}${c}${c}`);
  }
  return rows;
}

/** Tread seen from the side (14 wide). Top run moves forward, bottom run backward. */
function treadSide(phase: number): string[] {
  const run = (dir: number): string => {
    let s = '';
    for (let i = 0; i < 14; i++) s += ((i - dir * phase) % 4 + 4) % 4 === 0 ? 'l' : 'r'; // period 4 = 4 frames
    return s;
  };
  const top = run(1), bot = run(-1);
  // Wheel hubs rotate by alternating the lit spoke.
  const hubA = phase % 2 === 0 ? 'dc' : 'cd';
  return [
    '..dddddddddd..',
    '.dccccccccccb.',
    top,
    `rg${hubA}gg${hubA}gg${hubA}gr`.slice(0, 14),
    'rgcbggcbggcbgr',
    'rggggggggggggr',
    bot,
    '.' + bot.slice(1, 13) + '.',
  ];
}

const WRENCH_HEAD = ['e..c', 'd..b', 'dccb', '.cb.'];
const WRENCH_HANDLE = ['db'];
const HAND = ['4443', '3332', '.22.'];
const CLAW = ['cd.', 'bcc', 'b.c', 'a.b'];

// ---------------------------------------------------------------- frames

interface Pose { bob: number; phase: number; blink: boolean; light: boolean; sway: number; wrench?: 'up' | 'swing' }

/** Wrench lying on its side, jaw opening to the left (ability swing). */
const WRENCH_FLAT = [
  'eddc.......',
  '..cbddddddd',
  '..cbbbbbbbb',
  'dccb.......',
];

function frontArms(cv: Canvas, bob: number, sway: number, wrench?: 'up' | 'swing'): void {
  // Wrench arm (robot's right) on screen-left.
  if (wrench === 'up') {
    put(cv, WRENCH_HEAD, 1, 1);
    for (let y = 5; y <= 8; y++) put(cv, WRENCH_HANDLE, 2, y);
    put(cv, ['dc', 'cb', 'b.'], 4, 8 + bob);
    put(cv, HAND, 1, 6 + bob);
  } else if (wrench === 'swing') {
    put(cv, ['c', 'b'], 5, 10 + bob);
    put(cv, ['dc', 'cb'], 5, 12 + bob);
    put(cv, WRENCH_FLAT, 0, 15 + bob);
    put(cv, HAND, 6, 14 + bob);
  } else {
    const wy = 2 + bob + sway;
    put(cv, WRENCH_HEAD, 1, wy);
    for (let y = wy + 4; y <= 13 + bob; y++) put(cv, WRENCH_HANDLE, 2, y);
    put(cv, ['c', 'b'], 5, 10 + bob);
    put(cv, HAND, 1, 9 + bob);
  }
  // Stub claw arm (robot's left) on screen-right.
  put(cv, ['c', 'b'], 18, 10 + bob);
  put(cv, CLAW, 19, 10 + bob);
}

function frameDown(p: Pose): Canvas {
  const cv: Canvas = { img: createImage(F, F), em: createImage(F, F) };
  // Driving toward the camera the track's front face rolls DOWN (lit lug row moves down).
  put(cv, treadEnd((4 - p.phase) % 4), 4, 15);
  put(cv, treadEnd((4 - p.phase) % 4), 15, 15);
  put(cv, ['bbbbbb', 'aaaaaa', 'aaaaaa', 'kkkkkk'], 9, 17);
  put(cv, antenna(p.light), 15, 1 + p.bob);
  put(cv, bodyFront(p.blink), 6, 5 + p.bob);
  frontArms(cv, p.bob, p.sway, p.wrench);
  return cv;
}

function frameUp(p: Pose): Canvas {
  const cv: Canvas = { img: createImage(F, F), em: createImage(F, F) };
  // Arms first, mirrored so the wrench sits screen-right; the body covers the shoulders.
  const arms: Canvas = { img: createImage(F, F), em: createImage(F, F) };
  frontArms(arms, p.bob, p.sway);
  blit(cv.img, flipX(arms.img), 0, 0);
  blit(cv.em, flipX(arms.em), 0, 0);
  put(cv, treadEnd(p.phase), 4, 15); // seen from behind, the face rolls up
  put(cv, treadEnd(p.phase), 15, 15);
  put(cv, ['bbbbbb', 'aaaaaa', 'aaaaaa', 'kkkkkk'], 9, 17);
  put(cv, antenna(p.light).map((r) => r.split('').reverse().join('')), 7, 1 + p.bob);
  put(cv, bodyBack(), 6, 5 + p.bob);
  return cv;
}

/** Side view facing right. `wrenchFront`: true = wrench arm toward camera (facing right). */
function frameSide(p: Pose, wrenchFront: boolean): Canvas {
  const cv: Canvas = { img: createImage(F, F), em: createImage(F, F) };
  const b = p.bob;
  if (!wrenchFront) {
    // Wrench held on the far side: only the head and top of the handle show above the body.
    put(cv, WRENCH_HEAD, 15, 1 + b + p.sway);
    for (let y = 5 + b + p.sway; y <= 8 + b; y++) put(cv, WRENCH_HANDLE, 16, y);
  }
  put(cv, treadSide(p.phase), 5, 15);
  put(cv, antenna(p.light), 8, 1 + b);
  put(cv, bodySide(p.blink), 6, 5 + b);
  if (wrenchFront) {
    put(cv, ['dc', 'cb'], 8, 12 + b);           // shoulder joint (below the visor)
    put(cv, ['ddddddd', 'bbbbbbb'], 10, 13 + b); // forearm
    put(cv, WRENCH_HEAD, 17, 2 + b + p.sway);
    for (let y = 6 + b + p.sway; y <= 15 + b; y++) put(cv, WRENCH_HANDLE, 18, y);
    put(cv, HAND, 17, 12 + b);
  } else {
    put(cv, ['dc', 'cb'], 8, 12 + b);
    put(cv, ['ddddd', 'bbbbb'], 10, 13 + b);
    put(cv, CLAW, 15, 13 + b);
  }
  return cv;
}

function finish(cv: Canvas): { img: PixelImage; em: PixelImage } {
  // Full dark outline (no selout): steel parts must stay legible on steel and regolith floors.
  return { img: autoOutline(cv.img, { ramps: RAMPS }), em: cv.em };
}

type Dir = 'down' | 'up' | 'right' | 'left';

function render(dir: Dir, p: Pose): { img: PixelImage; em: PixelImage } {
  if (dir === 'down') return finish(frameDown(p));
  if (dir === 'up') return finish(frameUp(p));
  if (dir === 'right') return finish(frameSide(p, true));
  // Left: compose the side view with the wrench on the far side, then mirror.
  const r = finish(frameSide(p, false));
  return { img: flipX(r.img), em: flipX(r.em) };
}

const IDLE: Pose[] = [
  { bob: 0, phase: 0, blink: false, light: true, sway: 0 },
  { bob: 0, phase: 0, blink: false, light: true, sway: 0 },
  { bob: 1, phase: 0, blink: false, light: false, sway: 0 },
  { bob: 0, phase: 0, blink: true, light: false, sway: 0 },
];
const MOVE: Pose[] = [
  { bob: 0, phase: 0, blink: false, light: true, sway: 0 },
  { bob: 1, phase: 1, blink: false, light: true, sway: 0 },
  { bob: 0, phase: 2, blink: false, light: false, sway: 1 },
  { bob: 1, phase: 3, blink: false, light: false, sway: 0 },
];

const SPARK_KEY: Record<string, Color> = { W: '#ffffff', Y: PAL.amber[4], A: PAL.amber[3], O: PAL.orange[3] };
const SPARK_BIG = [
  'O...A...O',
  '.A..Y..A.',
  '..AYWYA..',
  'AYYWWWYYA',
  '..AYWYA..',
  '.A..Y..A.',
  'O...A...O',
];
const SPARK_SMALL = ['.A.', 'AYA', '.A.'];
const SPARK_BITS = ['A.....', '......', '...O..', 'O.....', '.....A'];

export function engineerSheet(id = 'robot_engineer', swap?: SwapTable): SpriteSheet {
  const R = (d: Dir, p: Pose): { img: PixelImage; em: PixelImage } => swapFrame(render(d, p), swap);
  const anims: Record<string, ReturnType<typeof anim>> = {};
  for (const d of ['down', 'up', 'left', 'right'] as const) {
    anims[`idle_${d}`] = anim(IDLE.map((p) => R(d, p)), 3);
    anims[`move_${d}`] = anim(MOVE.map((p) => R(d, p)), 8);
  }
  // Ability (Construct / Repair): wind up, swing, spark burst on impact, recover.
  const up = R('down', { bob: 1, phase: 0, blink: false, light: true, sway: 0, wrench: 'up' });
  const swing = R('down', { bob: 0, phase: 0, blink: false, light: true, sway: 0, wrench: 'swing' });
  const hit = fx(swing, SPARK_BIG, -3, 13, SPARK_KEY);
  const after = fx(fx(swing, SPARK_SMALL, 0, 18, SPARK_KEY), SPARK_BITS, 0, 12, SPARK_KEY);
  anims['ability'] = anim([up, swing, hit, after], 8, false);
  anims['hurt'] = anim(hurtFrames(R('down', IDLE[0]!), RAMPS), 14, false);
  anims['standby'] = anim(standbyFrames(R('down', { bob: 1, phase: 0, blink: false, light: false, sway: 3 }), RAMPS), 1);
  return buildSheet(id, anims, { anchorX: 12, anchorY: 24 });
}
