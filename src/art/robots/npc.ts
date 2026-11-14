// Moon-base NPC robots (Decided: robots in varying forms). Each has idle + move for down, up
// and right (the engine mirrors left). Silhouettes are deliberately unlike the four role robots:
//   npc_bot_cleaner    16×16  round teal floor scrubber, spinning brushes, beacon
//   npc_bot_cargo      24×24  mustard forklift loader carrying a crate
//   npc_bot_android    16×24  slim porcelain humanoid with a visor (walk cycle)
//   npc_drone_security 16×16  navy hover sphere, sweeping red eye (hover 0.8)
//   npc_bot_spider     24×16  six-legged maintenance crawler with a welder
//   npc_bot_medic      16×24  white capsule on a ball wheel, red cross, EKG face
//   npc_bot_courier    16×16  coral parcel box on wheels with a pennant

import type { SpriteSheet } from '../../contracts/art';
import {
  CLOTH, PAL, RampSet, buildSheet, clothRamp, line, plot, shadeSphere, type Color,
} from '../lib/index';
import { defineSprite } from '../lib/registry';
import { type Frame, type Ink, anim, canvas, finish, ink, put } from './kit';

function rk(letters: string, r: readonly Color[]): Record<string, Color> {
  const o: Record<string, Color> = {};
  for (let i = 0; i < letters.length && i < r.length; i++) o[letters[i]!] = r[i]!;
  return o;
}

const STEEL = rk('abcdef', PAL.steel);           // a darkest … f white
const INK = { k: PAL.ink[2], n: PAL.ink[3], m: PAL.ink[4] };
const CYAN = { G: PAL.cyan[2], D: PAL.cyan[3], C: PAL.cyan[4], W: '#ffffff' };
const AMBER = { L: PAL.amber[3], Y: PAL.amber[4], h: PAL.amber[2] };
const REDS = { R: PAL.red[3], Q: PAL.red[4], r: PAL.red[2] };
const GLOW_COMMON = ['G', 'D', 'C', 'W', 'L', 'Y', 'R', 'Q', 'V', 'U'];

const TEAL = clothRamp(CLOTH.teal);
const MUSTARD = clothRamp(CLOTH.mustard);
const CORAL = clothRamp(CLOTH.coral);
const NAVY = ['#0b0e1f', '#1b2448', '#2c3c6e', '#4a62a0', '#7f97cf'] as const;
const PORCELAIN = ['#33384c', '#6c7590', '#a5afc6', '#d9dfeb', '#f6f8fc'] as const;
const SLATE = clothRamp(CLOTH.slate);

const RAMPS = new RampSet([
  PAL.steel, PAL.ink, PAL.cyan, PAL.amber, PAL.red, PAL.green, TEAL, MUSTARD, CORAL, NAVY, PORCELAIN, SLATE,
  ['#141420', '#1d1d29', '#2b2b3b', '#4a4a5c'],
]);

type Dir = 'down' | 'up' | 'right';
const DIRS: Dir[] = ['down', 'up', 'right'];

function sheet(id: string, render: (d: Dir, f: number, moving: boolean) => Frame, o: {
  idleN: number; moveN: number; idleFps: number; moveFps: number; ax: number; ay: number; hover?: number;
}): SpriteSheet {
  const anims: Record<string, ReturnType<typeof anim>> = {};
  for (const d of DIRS) {
    const idle: Frame[] = [], move: Frame[] = [];
    for (let i = 0; i < o.idleN; i++) idle.push(render(d, i, false));
    for (let i = 0; i < o.moveN; i++) move.push(render(d, i, true));
    anims[`idle_${d}`] = anim(idle, o.idleFps);
    anims[`move_${d}`] = anim(move, o.moveFps);
  }
  const opts: { anchorX: number; anchorY: number; hover?: number } = { anchorX: o.ax, anchorY: o.ay };
  if (o.hover !== undefined) opts.hover = o.hover;
  return buildSheet(id, anims, opts);
}

// ================================================================ cleaner (16×16)

const KC: Ink = ink({ ...rk('01234', TEAL), ...STEEL, ...INK, ...CYAN, ...AMBER, B: '#1d1d29', p: '#4a4a5c' }, GLOW_COMMON);

function cleaner(d: Dir, f: number, moving: boolean): Frame {
  const cv = canvas(16, 16);
  const beacon = f % 2 === 0 ? 'LY' : 'hh';
  const brush = (f + (moving ? 0 : 0)) % 2 === 0 ? '..BpBpBpBpBp..' : '..pBpBpBpBpB..';
  const eyeRow = d === 'up' ? '.4333kkkk3322.' : d === 'right' ? '.43333kDCDCk2.' : '.433kDCCDk322.';
  const eyeHi = d === 'up' ? '.433333333322.' : d === 'right' ? '.43333kkkkk22.' : '.433kkkkkk322.';
  put(cv, [
    `......${beacon}......`,
    '.....dccb.....',
    '...44444433...',
    '..4443333332..',
    eyeHi,
    eyeRow,
    '.43333333333 2'.replace(' ', '2'),
    '43333333333322',
    'khkhkhkhkhkhkk',
    '.kbbbbbbbbbbk.',
    moving ? brush : '..BBBBBBBBBB..',
  ], 1, 4, KC);
  if (moving && d !== 'up') {
    // soap sparkle trailing behind
    const sx = d === 'right' ? 0 : f % 2 ? 1 : 13;
    put(cv, ['W'], sx, 12 - (f % 2), KC);
  }
  return finish(cv, RAMPS);
}

// ================================================================ cargo forklift (24×24)

const KG: Ink = ink({ ...rk('01234', MUSTARD), ...STEEL, ...INK, ...CYAN, ...AMBER, t: '#1d1d29', T: '#3a3a4c',
  w: '#8a5a32', x: '#b07a45', X: '#d49a5c' }, GLOW_COMMON);

const CRATE = ['XXXXXXXX', 'XwwwwwwX', 'XwxxxxwX', 'XwxwwxwX', 'XwxxxxwX', 'XwwwwwwX', 'wwwwwwww'];

function cargo(d: Dir, f: number, moving: boolean): Frame {
  const cv = canvas(24, 24);
  const bob = moving && f % 2 ? 1 : 0;
  const lamp = f % 2 === 0 ? 'L' : 'h';
  if (d === 'down' || d === 'up') {
    // wheels at the corners
    const wh = moving && f % 2 ? ['tTt', 'TtT', 'tTt', '.t.'] : ['TtT', 'tTt', 'TtT', '.t.'];
    put(cv, wh, 3, 18, KG); put(cv, wh, 18, 18, KG);
    // body / cab
    put(cv, [
      `.......${lamp}${lamp}.......`,
      '......dccb......',
      '..444444444433..',
      '.44333333333322.',
      d === 'down' ? '.43kkDkkkkDkk22.' : '.433333333333322.'.slice(1),
      d === 'down' ? '.43kkkkkkkkkk22.' : '.4kkkkkkkkkkk22.',
      '.43333333333322.',
      '.4h0h0h0h0h0h02.',
      '.32222222222221.',
    ], 4, 3 + bob, KG);
    if (d === 'down') {
      // mast rails, crate, forks in front
      put(cv, ['dc', 'cb', 'cb', 'cb', 'cb', 'cb', 'cb', 'cb', 'cb', 'cb', 'bb', 'ab'], 5, 9, KG);
      put(cv, ['dc', 'cb', 'cb', 'cb', 'cb', 'cb', 'cb', 'cb', 'cb', 'cb', 'bb', 'ab'], 17, 9, KG);
      put(cv, CRATE, 8, 11 - bob, KG);
      put(cv, ['dccccccccb', 'abbbbbbbba'], 7, 18 - bob, KG);
    } else {
      // back: counterweight with hazard chevrons
      put(cv, ['4333333333333322', '4hh00hh00hh00h22', '400hh00hh00hh022', '3222222222222221', '.11111111111111.'], 4, 12 + bob, KG);
    }
    return finish(cv, RAMPS);
  }
  // right: body left, mast + forks + crate on the right
  put(cv, ['.TtT.', 'TtTtT', 'tTtTt', '.tTt.'].map((r) => (moving && f % 2 ? r.replace(/T/g, 'q').replace(/t/g, 'T').replace(/q/g, 't') : r)), 3, 18, KG);
  put(cv, ['.TtT.', 'TtTtT', 'tTtTt', '.tTt.'].map((r) => (moving && f % 2 ? r.replace(/T/g, 'q').replace(/t/g, 'T').replace(/q/g, 't') : r)), 11, 18, KG);
  put(cv, [
    `....${lamp}${lamp}........`,
    '....dccb........',
    '.44444444443....',
    '4433333333332...',
    '4333333kkDkk2...',
    '4333333kkkkk2...',
    '43333333333322..',
    '4h0h0h0h0h0h02..',
    '43333333333322..',
    '32222222222221..',
    '.111111111111...',
  ], 2, 6 + bob, KG);
  put(cv, ['dc', 'cb', 'cb', 'cb', 'cb', 'cb', 'cb', 'cb', 'cb', 'cb', 'cb', 'bb', 'ab'], 15, 8, KG);
  put(cv, CRATE.map((r) => r.slice(0, 6)), 17, 11 - bob, KG);
  put(cv, ['dccccccb', 'abbbbbba'], 15, 18 - bob, KG);
  return finish(cv, RAMPS);
}

// ================================================================ android (16×24)

const KA: Ink = ink({ ...rk('01234', PORCELAIN), ...STEEL, ...INK, ...CYAN, j: NAVY[1], J: NAVY[2], i: NAVY[3] }, GLOW_COMMON);

function android(d: Dir, f: number, moving: boolean): Frame {
  const cv = canvas(16, 24);
  // walk: contact, pass, contact, pass
  const pass = moving && f % 2 === 1;
  const stepA = moving ? (f === 0 ? 1 : f === 2 ? -1 : 0) : 0;
  const bob = pass ? -1 : 0;
  const scan = f % 2;
  if (d === 'right') {
    // legs (far first)
    put(cv, ['jj', 'JJ', 'JJ', 'jj', 'jJJ'], 7 - stepA, 16, KA);
    put(cv, ['ii', 'JJ', 'JJ', 'ii', 'iJJ'], 7 + stepA, 16, KA);
    put(cv, ['.33.', '4332', '4332', '4322', '3222', '.jj.'], 6, 10 + bob, KA);
    put(cv, ['j', 'J', 'J', '3', '2'], 8 - stepA, 11 + bob, KA);
    put(cv, [
      '..4443..',
      '.443333.',
      '4433kkk.',
      '4333kDC.',
      '4333kkk.',
      '.33322..',
      '...jj...',
    ], 4, 2 + bob, KA);
    return finish(cv, RAMPS);
  }
  const back = d === 'up';
  // legs
  const lY = 16, la = moving ? (f === 0 ? -1 : f === 2 ? 1 : 0) : 0;
  put(cv, ['ij', 'JJ', 'JJ', 'ij', 'JJ'], 5, lY + Math.max(0, la), KA);
  put(cv, ['ij', 'JJ', 'JJ', 'ij', 'JJ'], 9, lY + Math.max(0, -la), KA);
  // torso
  put(cv, back ? [
    '.334433.',
    '23344443',
    '2jjjjjj3',
    '23333334',
    '22333334',
    '.jjjjjj.',
  ] : [
    '.443343.',
    '44333332',
    '43j33j32',
    '4333DC32',
    '43333322',
    '.jjjjjj.',
  ], 4, 10 + bob, KA);
  // arms swing opposite the legs
  put(cv, ['j', '3', '3', '2', 'J'], 3, 11 + bob - la, KA);
  put(cv, ['j', '3', '3', '2', 'J'], 12, 11 + bob + la, KA);
  // head
  put(cv, back ? [
    '..3444..',
    '.334444.',
    '23344444',
    '23344444',
    '22333334',
    '.222333.',
    '...jj...',
  ] : [
    '..4443..',
    '.444433.',
    '44kkkkk3',
    scan ? '4kCDDDk3' : '4kDDDCk3',
    '43kkkk32',
    '.333322.',
    '...jj...',
  ], 4, 2 + bob, KA);
  return finish(cv, RAMPS);
}

// ================================================================ security drone (16×16, hover)

const KD: Ink = ink({ ...rk('01234', NAVY), ...STEEL, ...INK, ...REDS, ...CYAN, V: '#8fb6ff', U: '#ffffff' }, GLOW_COMMON);

function drone(d: Dir, f: number, moving: boolean): Frame {
  const cv = canvas(16, 16);
  const tilt = moving ? 1 : 0;
  const finY = 6 + (moving && f % 2 ? 1 : 0);
  // stabilizer fins with nav lights (red/blue alternate)
  const l1 = f % 2 === 0 ? 'R' : 'r', l2 = f % 2 === 0 ? 'b' : 'V';
  if (d !== 'right') {
    put(cv, [`${l1}d.`, 'cdc', 'bcb', '.a.'], 0, finY, KD);
    put(cv, [`.d${l2}`, 'cdc', 'bcb', '.a.'], 13, finY, KD);
  } else {
    put(cv, [`${l1}dd.`, 'bcdc', '.bcb'], 1, finY, KD);
  }
  shadeSphere(cv.img, 7.5, 7 + tilt, 5.5, 5, NAVY.slice(1), { ambient: 0.25, specular: 0.96 });
  put(cv, ['.R.', '.c.'], 6, 1 + tilt, KD);
  // white security band
  put(cv, ['beeeeeeeeb'], 3, 10 + tilt, KD);
  if (d === 'up') {
    put(cv, ['kkkk', 'kbbk'], 6, 5 + tilt, KD);
  } else {
    // eye slit with a sweeping red eye
    const sweep = [3, 4, 5, 4][f % 4]!;
    const eyeX = d === 'right' ? 6 : 0;
    let slit = '';
    for (let i = 0; i < 8; i++) slit += i === sweep ? 'Q' : i === sweep - 1 || i === sweep + 1 ? 'R' : 'k';
    put(cv, [d === 'right' ? slit.slice(2) : slit], 4 + eyeX, 6 + tilt, KD);
  }
  // under-light
  put(cv, ['.kk.', moving ? 'UVVU' : '.VV.'], 6, 12 + tilt, KD);
  return finish(cv, RAMPS);
}

// ================================================================ spider crawler (24×16)

const KS: Ink = ink({ ...rk('01234', SLATE), ...STEEL, ...INK, ...CYAN, ...AMBER }, GLOW_COMMON);

function spider(d: Dir, f: number, moving: boolean): Frame {
  const cv = canvas(24, 16);
  const legLift = (i: number): number => (moving ? ((i + f) % 2 === 0 ? 1 : 0) : 0);
  const legC = PAL.steel[2], legH = PAL.steel[3];
  const leg = (x0: number, y0: number, kx: number, ky: number, fx: number, lift: number): void => {
    line(cv.img, x0, y0, kx, ky - lift, legH);
    line(cv.img, kx, ky - lift, fx, 14 - lift, legC);
    plot(cv.img, fx, 14 - lift, PAL.steel[0]);
  };
  const bob = moving && f % 2 ? 1 : 0;
  if (d === 'right') {
    // far legs darker, behind
    for (let i = 0; i < 3; i++) {
      const x = 8 + i * 4;
      line(cv.img, x + 1, 9, x - 1, 6 - legLift(i + 1), PAL.steel[0]);
      line(cv.img, x - 1, 6 - legLift(i + 1), x - 3, 14 - legLift(i + 1), PAL.steel[0]);
    }
    put(cv, [
      '...4444443....',
      '.443333333322.',
      '4433hh33hh3322',
      '43333333333kDk',
      '3222222222kCDk',
      '.1111111111kk.',
    ], 6, 5 + bob, KS);
    for (let i = 0; i < 3; i++) leg(9 + i * 4, 10 + bob, 8 + i * 4, 6, 6 + i * 4, legLift(i));
    // welder arm forward
    put(cv, ['bcc', '..c', '..L'], 19, 11 + bob, KS);
    return finish(cv, RAMPS);
  }
  // front/back: legs splay to both sides
  for (let i = 0; i < 3; i++) {
    leg(8, 8 + i, 4 - i, 4 + i, 2 + i * 2, legLift(i));
    leg(15, 8 + i, 19 + i, 4 + i, 21 - i * 2, legLift(i + 1));
  }
  put(cv, d === 'up' ? [
    '..34444443..',
    '.2334444443.',
    '22hh3333hh34',
    '2233333333 4'.replace(' ', '3'),
    '1222222223 3'.replace(' ', '3'),
    '.11222222 1.'.replace(' ', '2'),
  ] : [
    '..44444433..',
    '.4433333332.',
    '44hh3333hh22',
    '43kDkCkDk322',
    '3332LLL22221'.replace('LLL', 'kkk'),
    '.11111111 1.'.replace(' ', '1'),
  ], 6, 4 + bob, KS);
  if (d === 'down') put(cv, ['c', 'c', f % 2 ? 'Y' : 'L'], 11, 10 + bob, KS);
  return finish(cv, RAMPS);
}

// ================================================================ medic (16×24)

const KM: Ink = ink({ ...rk('01234', PORCELAIN), ...STEEL, ...INK, ...REDS, t: '#1d1d29', T: '#3a3a4c', u: '#5a5a70',
  V: PAL.green[3], U: PAL.green[4] }, ['V', 'U']);

function medic(d: Dir, f: number, moving: boolean): Frame {
  const cv = canvas(16, 24);
  const bob = moving && f % 2 ? 1 : 0;
  // ball wheel
  put(cv, moving && f % 2 ? ['.TttT.', 'tTuTtt', 'tutTtt', '.tttt.'] : ['.tTTt.', 'tuTttt', 'tTtttT', '.tttt.'], 5, 19, KM);
  put(cv, ['.bccb.', 'abbbba'], 5, 17, KM);
  // arms with a med satchel on one side
  if (d !== 'right') {
    put(cv, ['b', 'c', 'c', 'b'], 2, 10 + bob, KM);
    put(cv, ['b', 'c', 'c', 'b'], 13, 10 + bob, KM);
    put(cv, ['.cc.', 'rRRr', 'rQRr', 'rrrr'], 0, 14 + bob, KM);
  }
  const ekg = ['kkkkkkkk', 'kkVkkkkk', 'kUkVkVUk', 'kkkkUkkk'];
  // shift the EKG trace by frame so it scrolls
  const sc = (rows: string[]): string[] => rows.map((r) => r.slice(f % 4) + r.slice(0, f % 4));
  const body = d === 'up' ? [
    '...3444...',
    '.23344444.',
    '2233444444',
    '2233444444',
    '2223333334',
    '22bbbbbbb4',
    '2233334444',
    '2233RR4444',
    '22RRRRr444',
    '2233rr4444',
    '2223333334',
    '.11222233.',
  ] : [
    '...4443...',
    '.44443333.',
    '4k' + 'xxxxxx' + 'k3',
    '4k' + 'xxxxxx' + 'k3',
    '4k' + 'xxxxxx' + 'k2',
    '4kkkkkkkk2',
    '4444333332',
    '4444RR3332',
    '444RRRRr32',
    '4444rr3322',
    '4333333222',
    '.33322221.',
  ];
  put(cv, body.map((r) => r.replace(/x/g, 'k')), 3, 4 + bob, KM);
  if (d === 'down') put(cv, sc(ekg).map((r) => r.slice(0, 6)), 5, 5 + bob, KM);
  if (d === 'right') {
    // side: screen wraps to the right edge, arm forward
    put(cv, ['kkk', 'kVk', 'kkU'], 10, 6 + bob, KM);
    put(cv, ['bccc', '...R'], 10, 13 + bob, KM);
  }
  return finish(cv, RAMPS);
}

// ================================================================ courier (16×16)

const KR: Ink = ink({ ...rk('01234', CORAL), ...STEEL, ...INK, ...CYAN, ...AMBER, t: '#1d1d29', T: '#3a3a4c',
  p: '#8a5a32', P: '#b07a45', F: PAL.cyan[3], H: PAL.cyan[4] }, GLOW_COMMON);

function courier(d: Dir, f: number, moving: boolean): Frame {
  const cv = canvas(16, 16);
  const bob = moving && f % 2 ? 1 : 0;
  const flag = moving ? (f % 2 ? ['.FF', 'cFH', 'c..'] : ['FF.', 'cHF', 'c..']) : (f % 2 ? ['.F.', 'cFF', 'c..'] : ['.F.', 'cHF', 'c..']);
  const wheel = moving && f % 2 ? ['tTt', 'TtT', '.t.'] : ['TtT', 'tTt', '.t.'];
  if (d === 'right') {
    put(cv, wheel, 3, 12, KR); put(cv, wheel, 10, 12, KR);
    put(cv, flag, 3, 0 + bob, KR);
    put(cv, [
      '.c..........',
      '4444444443..',
      '433333333322',
      '4pPPp33kkDk2',
      '4pPPp33kkkk2',
      '433333333322',
      '322222222221',
    ], 2, 4 + bob, KR);
    return finish(cv, RAMPS);
  }
  put(cv, wheel, 2, 12, KR); put(cv, wheel, 11, 12, KR);
  put(cv, flag, 10, 0 + bob, KR);
  put(cv, d === 'up' ? [
    '.........c..',
    '334444444443',
    '233333333332',
    '23pppppppp32',
    '23pPPPPPPp32',
    '23pppppppp32',
    '122222222221',
  ] : [
    '.........c..',
    '444444444443',
    '433333333322',
    '43kDkkkkDk22',
    '433pPPPPp322',
    '4333pPPp3322',
    '322222222221',
  ], 2, 4 + bob, KR);
  return finish(cv, RAMPS);
}

// ================================================================ registration

export function installNpcBots(): void {
  defineSprite('npc_bot_cleaner', () => sheet('npc_bot_cleaner', cleaner, { idleN: 2, moveN: 2, idleFps: 2, moveFps: 10, ax: 8, ay: 16 }));
  defineSprite('npc_bot_cargo', () => sheet('npc_bot_cargo', cargo, { idleN: 2, moveN: 2, idleFps: 2, moveFps: 6, ax: 12, ay: 24 }));
  defineSprite('npc_bot_android', () => sheet('npc_bot_android', android, { idleN: 2, moveN: 4, idleFps: 2, moveFps: 8, ax: 8, ay: 24 }));
  defineSprite('npc_drone_security', () => sheet('npc_drone_security', drone, { idleN: 4, moveN: 2, idleFps: 4, moveFps: 8, ax: 8, ay: 16, hover: 0.8 }));
  defineSprite('npc_bot_spider', () => sheet('npc_bot_spider', spider, { idleN: 2, moveN: 2, idleFps: 2, moveFps: 8, ax: 12, ay: 16 }));
  defineSprite('npc_bot_medic', () => sheet('npc_bot_medic', medic, { idleN: 4, moveN: 2, idleFps: 4, moveFps: 6, ax: 8, ay: 24 }));
  defineSprite('npc_bot_courier', () => sheet('npc_bot_courier', courier, { idleN: 2, moveN: 2, idleFps: 2, moveFps: 10, ax: 8, ay: 16 }));
}

