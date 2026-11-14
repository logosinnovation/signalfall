// SIGNALFALL paper doll: 16×24 chibi (1 × 1.5 units), anchor bottom-centre (8, 24), feet on row 22.
// Rows 0 and 23 / columns 0 and 15 stay empty before the auto-outline (it needs the margin).
//
// Layers, back → front: back hair, pack, legs, torso, coat hem, arms, head, face, beard, hair,
// hats / accessories, collar ring, raised arms. Head, hair and faces are hand-drawn ASCII maps
// (hair.ts); clothes are painted per outfit Spec (outfits.ts) with hand-placed directional
// shading (light from the upper-left: left columns lit, right columns in shade).
// All bobbing is DOWNWARD (+1 = settle), so nothing ever pokes into row 0.
//
// Anims: idle_{down,up,right} (2 f breathing), walk_{down,up,right} (4 f), sit_down, salute_down,
// wave_down, hurt, ko. Left is mirrored by the engine from right.

import type { CharacterOpts, PixelImage, SpriteSheet } from '../../contracts/art';
import {
  RampSet, autoOutline, buildSheet, characterKey, clothRamp, col, createImage, emissiveMask, getPixel, setPixel,
  type Color, type RGBA,
} from '../lib/index';
import { hairDef, type HairLayer } from './hair';
import {
  AMBER_GLASS, BLACK, GLASS, GLOW, GLOW_COLORS, GOLD, LEATHER, STEEL, WHITE, lookFor, type Look, type R, type Spec,
} from './outfits';

const W = 16, H = 24;
export type View = 'down' | 'up' | 'right';

// ---------------------------------------------------------------- geometry per build

interface Geo {
  headY: number;
  torsoY: number;
  th: number; // torso rows (last = hips / hands)
  tx: number; // torso left (down/up view)
  tw: number;
  rx: number; // torso left (right view)
  rw: number;
  legY: number;
  legRows: number;
  kid: boolean;
}

function geoFor(o: CharacterOpts, look: Look): Geo {
  let g: Geo;
  if (look.kid) g = { headY: 6, torsoY: 15, th: 4, tx: 5, tw: 6, rx: 6, rw: 4, legY: 19, legRows: 4, kid: true };
  else if (o.build === 'tall') g = { headY: 2, torsoY: 11, th: 6, tx: 4, tw: 8, rx: 5, rw: 6, legY: 17, legRows: 6, kid: false };
  else g = { headY: 3, torsoY: 12, th: 6, tx: 4, tw: 8, rx: 5, rw: 6, legY: 18, legRows: 5, kid: false };
  const wide = (o.build === 'broad' ? 1 : 0) + (look.spec.bulky ? 1 : 0);
  if (wide > 0 && !look.kid) { g.tx -= wide; g.tw += wide * 2; g.rx -= 1; g.rw += wide; }
  else if (wide > 0) { g.tx -= 1; g.tw += 2; g.rw += 1; g.rx -= 1; }
  return g;
}

// ---------------------------------------------------------------- canvas

class Cv {
  readonly img: PixelImage = createImage(W, H);
  /** Paint a pixel. The 1-px frame margin (rows 0/23, columns 0/15) is reserved for the outline. */
  px(x: number, y: number, c: RGBA | undefined): void {
    if (c === undefined || x < 1 || x > W - 2 || y < 1 || y > H - 2) return;
    setPixel(this.img, x, y, c);
  }
  rect(x: number, y: number, w: number, h: number, c: RGBA): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c);
  }
  stamp(rows: readonly string[], x: number, y: number, key: Readonly<Record<string, Color>>, flip = false): void {
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j]!;
      for (let i = 0; i < row.length; i++) {
        const c = key[row[i]!];
        if (c !== undefined) this.px(flip ? x + row.length - 1 - i : x + i, y + j, col(c) >>> 0);
      }
    }
  }
  /** Stamp a cap / hat, squashing its crown (dropping the 2nd row) until its top clears row 0. */
  stampFit(rows: readonly string[], x: number, y: number, key: Readonly<Record<string, Color>>): void {
    const r = [...rows];
    while (y < 1 && r.length > 2) { r.splice(1, 1); y++; }
    this.stamp(r, x, y, key);
  }
  get(x: number, y: number): RGBA { return getPixel(this.img, x, y); }
  clear(x: number, y: number): void { setPixel(this.img, x, y, 0); }
}

const at = (r: R, i: number): RGBA => r[Math.max(0, Math.min(r.length - 1, i))]!;

// ---------------------------------------------------------------- heads & faces

const HEAD: Record<View, string[]> = {
  down: [
    '....SSSSSSSS....',
    '...SSSSSSSSSs...',
    '...SSSSSSSSSs...',
    '...SSSSSSSSSs...',
    '...SSSSSSSSSs...',
    '..RSSSSSSSSSsr..',
    '..rSSSSSSSSssz..',
    '....SSSSSSss....',
    '......zzzz......',
  ],
  up: [
    '....SSSSSSSS....',
    '...SSSSSSSSSs...',
    '...SSSSSSSSSs...',
    '...SSSSSSSSSs...',
    '...SSSSSSSSSs...',
    '..RSSSSSSSSSsr..',
    '..rSSSSSSSSssz..',
    '....SsssssssS...',
    '......zzzz......',
  ],
  right: [
    '....SSSSSSS.....',
    '...SSSSSSSSS....',
    '...SSSSSSSSSs...',
    '...SSSSSSSSSs...',
    '...SSSSSSSSSs...',
    '...SSSSSSSSSs...',
    '...sSSSSSSSSSs..',
    '....sSSSSSSs....',
    '.....zzzz.......',
  ],
};
const EAR_RIGHT = ['RS', 'rz'];

type Face = 'normal' | 'blink' | 'hurt' | 'happy' | 'none';
const FACE_DOWN: Record<Face, string[]> = {
  normal: ['.....ge..ge.....', '.....ee..ee.....', '.......mm.......'],
  blink: ['................', '.....ee..ee.....', '.......mm.......'],
  happy: ['.....ee..ee.....', '....e..ee..e....', '.......MM.......'],
  hurt: ['.....e....e.....', '......e..e......', '.......oo.......'],
  none: [],
};
const FACE_RIGHT: Record<Face, string[]> = {
  normal: ['..........ge....', '..........ee....', '...........m....'],
  blink: ['................', '..........ee....', '...........m....'],
  happy: ['..........ee....', '.........e..e...', '...........M....'],
  hurt: ['..........e.....', '...........e....', '...........o....'],
  none: [],
};

// ---------------------------------------------------------------- hats & accessories (ASCII)

const CAP = {
  down: ['.....CCCCCC.....', '...CHHCDCCCCc...', '..CHCCCCCCCCcc..', '..cccccccccccc..', '.VVVVVVVVVVVvv..'],
  up: ['.....CCCCCC.....', '...CHHCCCCCCc...', '..CHCCCCCCCCcc..', '..CCCCCCCCCCcc..', '..cccckkkkcccc..'],
  right: ['....CCCCCC......', '..CHHCCCCCCc....', '..CHCCCCCCCCc...', '..cccccccccccVV.', '..........VVVv..'],
};
const SERVICE_CAP = {
  down: ['...CCCCCCCCCC...', '..HHCCCCCCCCCc..', '...ggggDggggg...', '..VVVVVVVVVvv...'],
  up: ['...CCCCCCCCCC...', '..HHCCCCCCCCCc..', '...gggggggggg...', '....cccccccc....'],
  right: ['..CCCCCCCCCC....', '..HHCCCCCCCCc...', '...gggggggDgVV..', '..........VVVv..'],
};
const TOQUE = {
  down: ['....THTTTTTT....', '...THHTTTTTTt...', '...TTtTTtTTtt...', '....bbbbbbbb....', '....bbbbbbbb....'],
  up: ['....THTTTTTT....', '...THHTTTTTTt...', '...TTtTTtTTtt...', '....bbbbbbbb....', '....bbbbbbbb....'],
  right: ['...THTTTTTT.....', '..THHTTTTTTt....', '..TTtTTtTTtt....', '...bbbbbbbbb....', '...bbbbbbbbb....'],
};
const GUARD_HELM = {
  down: ['.....GGGGGG.....', '...GGHGGGGGGg...', '..GHGGGGGGGGgg..', '..GGGGGGGGGGgg..', '..gkkkkkkkkkkg..'],
  up: ['.....GGGGGG.....', '...GGHGGGGGGg...', '..GHGGGGGGGGgg..', '..GGGGGGGGGGgg..', '..ggggggggggg...'],
  right: ['....GGGGGG......', '..GGHGGGGGGg....', '..GHGGGGGGGGg...', '..GGGGGGGGGGg...', '..gggggkkkkkkk..'],
};
const GOGGLES = {
  down: ['...kLAkkkLAkk...', '....aa....aa....'],
  up: ['...kkkkkkkkkk...'],
  right: ['..kkkkkkkLAk....', '.........aa.....'],
};
// Space helmet: W shell (H highlight, w shade), P paint stripe, V/v visor, G/g glint, L lamp (glows).
const HELMET = {
  down: [
    '.....WWWWWW.....',
    '...WWHHPPWWWw...',
    '..WHHWWPPWWWww..',
    '..WHWWWWWWWWwL..',
    '..WHGgVVVVVVww..',
    '..WWgVVVVVVvww..',
    '..WWVVVVVVvvww..',
    '..wWVVVVvvvvww..',
    '...wwvvvvvvww...',
    '....wwwwwwww....',
  ],
  up: [
    '.....WWWWWW.....',
    '...WWHHPPWWWw...',
    '..WHHWWPPWWWww..',
    '..WHWWWPPWWWww..',
    '..WHWWWWWWWWww..',
    '..WWWWWWWWWwww..',
    '..WWWWWWWWWwww..',
    '..wWWWWWWWWwww..',
    '...wwwkkkkwww...',
    '....wwwwwwww....',
  ],
  right: [
    '....WWWWWW......',
    '..WWHHPPWWWw....',
    '..WHHWWPPWWww...',
    '..WHWWWWWGgVw...',
    '..WHWWWWGgVVv...',
    '..WWWWWWVVVVv...',
    '..LWWWWWVVVvv...',
    '..wWWWWWwVvvw...',
    '...wwWWWwwwww...',
    '....wwwwwwww....',
  ],
};

// ---------------------------------------------------------------- legs (5-row base, + hip row)

// q/Q/w pants (mid, shade, light) · c/b/B boots (light, mid, shade)
const LEGS: Record<string, string[]> = {
  stand: [
    '.....qqqQQQ.....',
    '.....wqqQQQ.....',
    '.....wqQ.qQ.....',
    '.....wqQ.qQ.....',
    '.....cbB.bBB....',
    '....cbbB.bbBB...',
  ],
  stepL: [
    '.....qqqQQQ.....',
    '.....wqqQQQ.....',
    '.....wqQ.bBB....',
    '.....wqQ.bbB....',
    '.....cbB........',
    '....cbbB........',
  ],
  stepR: [
    '.....qqqQQQ.....',
    '.....wqqQQQ.....',
    '.....cbB.qQ.....',
    '....cbbB.qQ.....',
    '.........bBB....',
    '.........bbBB...',
  ],
  // right view (profile, facing +x)
  rstand: [
    '......qqQQ......',
    '......wqQQ......',
    '......wqQQ......',
    '......wqQQ......',
    '......cbBBb.....',
    '......cbbBBb....',
  ],
  rstride: [
    '......qqQQ......',
    '......wqQQ......',
    '.....wqQ.QQ.....',
    '....wqQ...QQ....',
    '...cbB.....bBb..',
    '...cbbB....bBBb.',
  ],
  rpass: [
    '......qqQQ......',
    '......wqQQ......',
    '......wqQQ......',
    '.....bwqQQ......',
    '....bBcbBBb.....',
    '......cbbBBb....',
  ],
  // sitting on a seat, facing the camera: thighs come toward the viewer
  sit: [
    '.....qqqQQQ.....',
    '.....qqqQQQ.....',
    '.....wqQ.qQ.....',
    '.....wqQ.qQ.....',
    '.....cbB.bBB....',
    '....cbbB.bbBB...',
  ],
  kneel: [
    '.....qqqQQQ.....',
    '.....qqqQQQ.....',
    '.....qqqQQQ.....',
    '.....wqQ.qQQ....',
    '.....wqQ.qQQ....',
    '....wqqQ.qQQQ...',
  ],
  slump: [
    '.....qqqQQQ.....',
    '.....qqqQQQ.....',
    '.....qqqQQQ.....',
    '.....qqqQQQ.....',
    '....wwqqqqQQ....',
    '...cbBB..bbBB...',
  ],
};
LEGS['rstride2'] = LEGS['rstride']!.map((r) => r.replace(/[qQw]/g, (c) => (c === 'Q' ? 'q' : c === 'q' ? 'Q' : 'Q')));

/** Adapt a 6-row (hip + 5) leg map to the build: tall repeats the thigh row, kids drop one. */
function legRows(map: readonly string[], g: Geo): string[] {
  const m = [...map];
  if (g.legRows === 6) m.splice(2, 0, m[2]!);
  if (g.legRows === 4) m.splice(2, 1);
  return m;
}

// ---------------------------------------------------------------- frame composer

export interface Pose {
  view: View;
  legs: string;
  bob: number;
  /** -1 / 0 / +1: screen-left arm forward when +1. */
  swing: number;
  face?: Face;
  arms?: 'normal' | 'salute1' | 'salute2' | 'wave1' | 'wave2' | 'flung' | 'limp' | 'lap';
  /** Extra downward offset of the whole upper body (sit / kneel / slump). */
  drop?: number;
  /** Head bowed (shows the crown instead of the face). */
  bowed?: boolean;
}

interface Ctx {
  cv: Cv;
  o: CharacterOpts;
  look: Look;
  s: Spec;
  g: Geo;
}

function skinKey(L: Look): Record<string, RGBA> {
  return {
    Z: at(L.skin, 0), z: at(L.skin, 1), s: at(L.skin, 2), S: at(L.skin, 3), X: at(L.skin, 4),
    R: at(L.skin, 3), r: at(L.skin, 2),
    e: col('#1a1626') >>> 0, g: col('#f2f5fb') >>> 0, m: at(L.skin, 1), M: col('#5a2430') >>> 0, o: col('#3a1622') >>> 0,
  };
}
function hairKey(L: Look, accent: R): Record<string, RGBA> {
  return {
    J: at(L.hair, 0), j: at(L.hair, 1), h: at(L.hair, 2), H: at(L.hair, 3), I: at(L.hair, 4),
    a: at(accent, 2), X: at(L.skin, 4),
  };
}

function isSkinLight(c: RGBA, L: Look): boolean { return c === at(L.skin, 3); }
function inRamp(c: RGBA, r: R): boolean { return r.includes(c); }

function compose(ctx: Ctx, p: Pose): PixelImage {
  const { cv, look: L, s, g } = ctx;
  const drop = p.drop ?? 0;
  const b = p.bob + drop;
  const headY = g.headY + b;
  const y0 = g.torsoY + b;
  const hair = hairDef(ctx.o.hairStyle);
  const helmet = s.hat === 'helmet';
  const accent = s.chestC ?? s.trim ?? s.top;
  const hk = hairKey(L, accent);
  const v = p.view;

  // back hair
  const hv = v === 'up' ? hair.up : v === 'down' ? hair.down : hair.right;
  if (!helmet && hv.back && v !== 'up') stampHair(ctx, hv.back, headY, hk, v);

  // life-support pack behind (visible in right view)
  if (s.pack && v === 'right') paintPackSide(ctx, y0);

  // legs
  paintLegs(ctx, p, v === 'up' ? swapSteps(p.legs) : p.legs);

  if (v === 'up') {
    paintArms(ctx, p, y0, true);
    paintTorso(ctx, y0, 'up');
    if (s.hem > 0) paintHem(ctx, y0, 'up', p);
    if (s.pack) paintPackBack(ctx, y0);
  } else if (v === 'down') {
    paintTorso(ctx, y0, 'down');
    if (s.hem > 0 && p.legs !== 'sit') paintHem(ctx, y0, 'down', p);
    if (p.legs === 'sit') paintLap(ctx, y0);
    paintArms(ctx, p, y0, false);
  } else {
    paintTorso(ctx, y0, 'right');
    if (s.hem > 0) paintHem(ctx, y0, 'right', p);
  }

  // head
  const sk = skinKey(L);
  const headRows = p.bowed ? HEAD.up : HEAD[v];
  const hy = headY + (p.bowed ? 2 : 0);
  if (!helmet) {
    cv.stamp(headRows, 0, hy, sk);
    if (!p.bowed) {
      if (v === 'down') cv.stamp(FACE_DOWN[p.face ?? 'normal'], 0, hy + 5, sk);
      if (v === 'right') cv.stamp(FACE_RIGHT[p.face ?? 'normal'], 0, hy + 5, sk);
    }
    if (ctx.o.accessory === 'beard') paintBeard(ctx, hy, p.bowed ? 'up' : v);
    // hair (bowed: the crown faces the camera)
    const hv2 = p.bowed ? hair.up : hv;
    if (hv2.front) stampHair(ctx, hv2.front, hy, hk, v, true);
    if (v === 'right' && hair.ears && !p.bowed) cv.stamp(EAR_RIGHT, 6, hy + 5, sk);
    if (!p.bowed && (v === 'down' || v === 'right')) foreheadShadow(ctx, hy);
    paintHeadwear(ctx, hy, p.bowed ? 'up' : v);
    paintFaceAccessories(ctx, hy, p.bowed ? 'up' : v);
  } else {
    paintHelmet(ctx, hy - 1, p.bowed ? 'up' : v);
  }

  if (s.collar === 'ring') paintRing(ctx, y0, v);
  if (v === 'right') paintArmsRight(ctx, p, y0);
  if (v === 'down' && p.arms && p.arms !== 'normal' && p.arms !== 'limp' && p.arms !== 'lap') paintRaisedArm(ctx, p, y0, headY);
  return cv.img;
}

function swapSteps(l: string): string {
  return l === 'stepL' ? 'stepR' : l === 'stepR' ? 'stepL' : l;
}

// ---------------------------------------------------------------- hair

function stampHair(ctx: Ctx, layer: HairLayer, headY: number, key: Record<string, RGBA>, v: View, front = false): void {
  const { cv, s } = ctx;
  let rows = [...layer.rows];
  let y = headY + layer.dy;
  // Never draw into row 0: squash the crown (drop the 2nd row) until it fits.
  while (y < 1 && rows.length > 2) { rows.splice(1, 1); y++; }
  // Headwear clips everything above its band.
  let clipTop = -99;
  if (front && (s.hat === 'toque' || s.hat === 'guard')) clipTop = headY + 2;
  if (front && ctx.o.accessory === 'cap' && s.hat !== 'helmet') clipTop = headY + 2;
  for (let j = 0; j < rows.length; j++) {
    const yy = y + j;
    if (yy < clipTop) continue;
    const row = rows[j]!;
    for (let i = 0; i < row.length; i++) {
      const c = key[row[i]!];
      if (c !== undefined) cv.px(i, yy, c);
    }
  }
  void v;
}

/** The fringe casts a 1-px shadow onto the forehead (light from above). */
function foreheadShadow(ctx: Ctx, headY: number): void {
  const { cv, look: L } = ctx;
  for (let x = 2; x < 14; x++) for (let y = headY; y < headY + 6; y++) {
    const c = cv.get(x, y);
    if (isSkinLight(c, L) && inRamp(cv.get(x, y - 1), L.hair)) cv.px(x, y, at(L.skin, 2));
  }
}

function paintBeard(ctx: Ctx, headY: number, v: View): void {
  const { cv, look: L } = ctx;
  const k = { h: at(L.hair, 2), H: at(L.hair, 3), j: at(L.hair, 1), J: at(L.hair, 0), m: at(L.skin, 1) };
  if (v === 'down') cv.stamp(['...j........j...', '...hj......jj...', '....hhhJJhhj....', '.....jhhhhj.....'], 0, headY + 5, k);
  else if (v === 'right') cv.stamp(['.......j.....', '.......hj.....', '.....jhhhhJ....', '......jhhhj.....'], 0, headY + 5, k);
}

// ---------------------------------------------------------------- headwear & accessories

function paintHeadwear(ctx: Ctx, headY: number, v: View): void {
  const { cv, s, o } = ctx;
  if (s.hat === 'toque') {
    const T = s.hatC ?? WHITE;
    cv.stampFit(TOQUE[v], 0, headY - 2, { T: at(T, 3), H: at(T, 4), t: at(T, 1), b: at(T, 2) });
  } else if (s.hat === 'guard') {
    const G = s.hatC ?? BLACK;
    cv.stampFit(GUARD_HELM[v], 0, headY - 1, { G: at(G, 2), H: at(G, 3), g: at(G, 1), k: at(AMBER_GLASS, 2) });
  } else if (s.hat === 'goggles' && o.accessory !== 'cap') {
    cv.stamp(GOGGLES[v], 0, headY + 1, { k: at(BLACK, 2), L: at(AMBER_GLASS, 4), A: at(AMBER_GLASS, 3), a: at(AMBER_GLASS, 2) });
  }
  if (o.accessory === 'cap' && s.hat !== 'toque' && s.hat !== 'guard') {
    const uniform = o.outfit === 'cadet' || o.outfit === 'dress_uniform' || o.outfit === 'officer';
    if (uniform) {
      const C = s.top;
      cv.stampFit(SERVICE_CAP[v], 0, headY - 1, {
        C: at(C, 2), H: at(C, 3), c: at(C, 1), g: at(s.trim ?? GOLD, 3), D: at(GOLD, 4), V: at(BLACK, 2), v: at(BLACK, 1),
      });
    } else {
      const C = o.accentColor ? capRamp(o.accentColor) : (s.chestC ?? s.top);
      cv.stampFit(CAP[v], 0, headY - 1, {
        C: at(C, 2), H: at(C, 3), c: at(C, 1), D: at(WHITE, 3), V: at(C, 3), v: at(C, 1), k: at(C, 0),
      });
    }
    if (v === 'down') shadeRow(ctx, headY + 4, 4, 11);
  }
}

const capCache = new Map<string, R>();
function capRamp(c: string): R {
  let r = capCache.get(c);
  if (!r) { r = ((): R => { try { return clothRampSafe(c); } catch { return BLACK; } })(); capCache.set(c, r); }
  return r;
}
function clothRampSafe(c: string): R { return /^#?[0-9a-f]{3,8}$/i.test(c) ? clothRamp(c.startsWith('#') ? c : '#' + c) : BLACK; }

/** Darken light skin on a row (shadow under a brim). */
function shadeRow(ctx: Ctx, y: number, x0: number, x1: number): void {
  const { cv, look: L } = ctx;
  for (let x = x0; x <= x1; x++) if (cv.get(x, y) === at(L.skin, 3)) cv.px(x, y, at(L.skin, 2));
}

function paintFaceAccessories(ctx: Ctx, headY: number, v: View): void {
  const { cv, o } = ctx;
  const a = o.accessory;
  if (!a || a === 'none' || a === 'beard' || a === 'cap') return;
  const ey = headY + 5;
  if (a === 'glasses') {
    const k = { k: at(BLACK, 2), L: col('#d9f6ff') >>> 0, l: col('#9fc6d8') >>> 0 };
    if (v === 'down') cv.stamp(['....kLlkkLlk....'], 0, ey, k);
    else if (v === 'right') cv.stamp(['.......kkkLl....'], 0, ey, k);
  } else if (a === 'visor') {
    const k = { V: GLOW.cyan, v: at(GLASS, 3), k: at(BLACK, 2) };
    if (v === 'down') cv.stamp(['...kVVVVVVvvk...'], 0, ey, k);
    else if (v === 'right') cv.stamp(['.......kkVVv....'], 0, ey, k);
    else cv.stamp(['...kkkkkkkkkk...'], 0, ey, k);
  } else if (a === 'headset') {
    const k = { k: at(BLACK, 2), K: at(BLACK, 3), m: at(STEEL, 3), L: GLOW.green };
    if (v === 'down') cv.stamp(['..K.............', '..kK..........k.', '...mm...........', '.....L..........'], 0, ey - 1, k);
    else if (v === 'right') cv.stamp(['.....kK.....', '.....kkmmm..', '..........L.'], 0, ey, k);
    else cv.stamp(['..K..........K..', '..k..........k..'], 0, ey - 1, k);
  }
}

function paintHelmet(ctx: Ctx, y: number, v: View): void {
  const { cv, s } = ctx;
  const P = s.hatC ?? s.shoulderC ?? WHITE;
  cv.stampFit(HELMET[v], 0, y, {
    W: at(WHITE, 3), H: at(WHITE, 4), w: at(WHITE, 1), P: at(P, 2), V: at(GLASS, 2), v: at(GLASS, 1),
    G: col('#ffffff') >>> 0, g: at(GLASS, 4), L: GLOW.cyan, k: at(STEEL, 1),
  });
}

function paintRing(ctx: Ctx, y0: number, v: View): void {
  const { cv } = ctx;
  if (v === 'right') {
    cv.rect(4, y0 - 1, 6, 1, at(STEEL, 3));
    cv.px(4, y0 - 1, at(STEEL, 4));
    cv.px(9, y0 - 1, at(STEEL, 2));
    cv.rect(4, y0, 6, 1, at(STEEL, 1));
    cv.px(4, y0, at(STEEL, 2));
    return;
  }
  cv.rect(4, y0 - 1, 8, 1, at(STEEL, 3));
  cv.px(4, y0 - 1, at(STEEL, 4)); cv.px(5, y0 - 1, at(STEEL, 4));
  cv.px(10, y0 - 1, at(STEEL, 2)); cv.px(11, y0 - 1, at(STEEL, 2));
  cv.rect(5, y0, 6, 1, at(STEEL, 1));
  if (v === 'down') { cv.px(7, y0, at(STEEL, 2)); }
}

// ---------------------------------------------------------------- torso

function paintTorso(ctx: Ctx, y0: number, v: View): void {
  const { cv, s, g, look: L } = ctx;
  const th = g.th;
  const belt = th - 2;
  if (v === 'right') {
    const { rx, rw } = g;
    for (let j = 0; j < th; j++) for (let i = 0; i < rw; i++) {
      const r = j === th - 1 && s.belowBelt === 'pants' ? s.pants : s.top;
      let k = 2;
      if (i === 0) k = 3;
      else if (i === rw - 1) k = 1;
      if (j === 0 && i < rw - 1 && i > 0) k = 3;
      cv.px(rx + i, y0 + j, at(r, k));
    }
    const fx = rx + rw - 1; // front column
    // collar
    if (s.collar === 'stand' || s.collar === 'kerchief') { cv.px(fx, y0, at(s.collarC ?? s.trim ?? s.top, s.collar === 'stand' ? 3 : 2)); cv.px(fx - 1, y0, at(s.collarC ?? s.trim ?? s.top, 2)); }
    if (s.collar === 'v' || s.collar === 'lapel') { cv.px(fx, y0, at(s.under ?? L.skin, 2)); }
    if (s.collar === 'scarf') { cv.rect(rx, y0, rw, 1, at(s.collarC!, 2)); cv.px(rx, y0, at(s.collarC!, 3)); cv.px(rx, y0 + 1, at(s.collarC!, 2)); cv.px(rx, y0 + 2, at(s.collarC!, 1)); }
    if (s.collar === 'flight') { cv.rect(rx + 1, y0, rw - 1, 1, at(s.collarC!, 3)); cv.px(fx, y0, at(s.collarC!, 2)); }
    if (s.collar === 'hood') { cv.px(rx, y0 - 1, at(s.top, 2)); cv.px(rx + 1, y0 - 1, at(s.top, 2)); cv.px(rx, y0, at(s.top, 3)); cv.px(rx + 1, y0, at(s.top, 3)); }
    if (s.front === 'open' && s.under) { for (let j = 0; j < belt; j++) cv.px(fx, y0 + j, at(s.under, 2)); }
    if (s.front === 'double' || s.front === 'buttons' || s.front === 'piped') { cv.px(fx - 1, y0 + 1, at(s.trim ?? GOLD, 3)); if (th > 4) cv.px(fx - 1, y0 + 3, at(s.trim ?? GOLD, 3)); }
    if (s.chest.includes('panel')) { cv.px(fx, y0 + 1, at(STEEL, 1)); cv.px(fx - 1, y0 + 1, GLOW.cyan); cv.px(fx, y0 + 2, GLOW.amber); }
    if (s.chest.includes('medals')) { cv.px(fx - 1, y0 + 1, at(s.chestC ?? GOLD, 3)); }
    if (s.chest.includes('stripe')) { for (let i = 0; i < rw; i++) cv.px(rx + i, y0 + 2, at(s.chestC!, i === 0 ? 3 : i === rw - 1 ? 1 : 2)); }
    if (s.chest.includes('plates')) { cv.px(fx, y0 + 1, at(s.top, 3)); cv.px(fx, y0 + 2, at(s.top, 3)); }
    if (s.chest.includes('harness')) { for (let j = 0; j < belt; j++) cv.px(fx - 1, y0 + j, at(BLACK, 3)); }
    if (s.chest.includes('sash')) { for (let j = 0; j < belt; j++) cv.px(rx + 2 + (j >> 1), y0 + j, at(s.belt ?? BLACK, 2)); }
    if (s.belt) { cv.rect(rx, y0 + belt, rw, 1, at(s.belt, 1)); cv.px(rx, y0 + belt, at(s.belt, 2)); if (s.buckle) cv.px(fx, y0 + belt, at(s.buckle, 3)); }
    if (s.chest.includes('pouch') && s.belt) cv.px(rx + 1, y0 + belt, at(s.chestC ?? LEATHER_R(), 3));
    return;
  }

  const { tx, tw } = g;
  const cx0 = tx + (tw >> 1) - 1, cx1 = cx0 + 1;
  for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
    const r = j === th - 1 && s.belowBelt === 'pants' ? s.pants : s.top;
    let k = 2;
    if (i === 0) k = 3;
    else if (i === tw - 1) k = 1;
    else if (j === 0 && i < tw - 2) k = 3;
    else if (j === th - 1 && i >= tw - 3) k = 1;
    cv.px(tx + i, y0 + j, at(r, k));
  }
  if (v === 'up') {
    // back: collar band, centre seam, belt
    if (s.collar === 'hood') { cv.rect(cx0 - 2, y0, 6, 2, at(s.top, 3)); cv.rect(cx0 - 1, y0 + 2, 4, 1, at(s.top, 2)); cv.px(cx1 + 2, y0 + 1, at(s.top, 1)); }
    else if (s.collar === 'scarf') { cv.rect(tx + 1, y0, tw - 2, 1, at(s.collarC!, 2)); }
    else if (s.collar === 'flight') { cv.rect(tx + 1, y0, tw - 2, 1, at(s.collarC!, 3)); cv.px(tx + tw - 2, y0, at(s.collarC!, 2)); }
    else if (s.collar === 'stand') { cv.rect(cx0 - 1, y0, 4, 1, at(s.trim ?? s.top, 2)); }
    else if (s.collar !== 'ring') { cv.rect(cx0, y0, 2, 1, at(s.top, 1)); }
    if (s.chest.includes('harness')) { for (let j = 1; j < belt; j++) { cv.px(tx + 1 + j, y0 + j, at(BLACK, 3)); cv.px(tx + tw - 2 - j, y0 + j, at(BLACK, 3)); } }
    if (s.chest.includes('plates')) { cv.rect(tx + 1, y0 + 1, tw - 2, 1, at(s.top, 3)); }
    if (s.belt) { cv.rect(tx, y0 + belt, tw, 1, at(s.belt, 1)); cv.px(tx, y0 + belt, at(s.belt, 2)); }
    if (s.shoulders === 'epaulette') { cv.px(tx - 1, y0, at(s.shoulderC!, 3)); cv.px(tx + tw, y0, at(s.shoulderC!, 2)); }
    return;
  }

  // ---- front details
  const T = s.trim ?? GOLD;
  switch (s.collar) {
    case 'crew': cv.px(cx0, y0, at(s.top, 1)); cv.px(cx1, y0, at(s.top, 1)); break;
    case 'v': {
      const C = s.collarC;
      cv.px(cx0, y0, at(L.skin, 3)); cv.px(cx1, y0, at(L.skin, 2)); cv.px(cx0, y0 + 1, at(L.skin, 2));
      if (C) { cv.px(cx0 - 1, y0, at(C, 3)); cv.px(cx1 + 1, y0, at(C, 2)); cv.px(cx1, y0 + 1, at(C, 2)); }
      break;
    }
    case 'stand':
      cv.px(cx0 - 1, y0, at(T, 3)); cv.px(cx1 + 1, y0, at(T, 2));
      cv.px(cx0, y0, at(s.top, 1)); cv.px(cx1, y0, at(s.top, 1));
      break;
    case 'kerchief': {
      const C = s.collarC!;
      cv.px(cx0 - 1, y0, at(C, 3)); cv.px(cx0, y0, at(C, 3)); cv.px(cx1, y0, at(C, 2)); cv.px(cx1 + 1, y0, at(C, 1));
      cv.px(cx0, y0 + 1, at(C, 2)); cv.px(cx1, y0 + 1, at(C, 1));
      break;
    }
    case 'scarf': {
      const C = s.collarC!;
      for (let i = 1; i < tw - 1; i++) cv.px(tx + i, y0, at(C, i < 3 ? 3 : i > tw - 3 ? 1 : 2));
      cv.px(tx + 2, y0 + 1, at(C, 2)); cv.px(tx + 2, y0 + 2, at(C, 1)); cv.px(tx + 3, y0 + 1, at(C, 1));
      break;
    }
    case 'flight': {
      const C = s.collarC!;
      for (let i = 1; i < tw - 1; i++) cv.px(tx + i, y0, at(C, i < (tw >> 1) ? 3 : 2));
      cv.px(cx0, y0, at(L.skin, 2)); cv.px(cx1, y0, at(L.skin, 1));
      cv.px(tx + 1, y0 + 1, at(C, 2)); cv.px(tx + tw - 2, y0 + 1, at(C, 1));
      break;
    }
    case 'hood': {
      for (let i = 1; i < tw - 1; i++) cv.px(tx + i, y0, at(s.top, i < (tw >> 1) ? 3 : 2));
      cv.px(cx0, y0, at(s.top, 1)); cv.px(cx1, y0, at(s.top, 1));
      cv.px(cx0, y0 + 1, at(s.chestC ?? WHITE, 3)); cv.px(cx1, y0 + 1, at(s.chestC ?? WHITE, 2));
      break;
    }
    case 'lapel': break;
    case 'ring': break;
    default: break;
  }
  switch (s.front) {
    case 'zip':
      for (let j = 1; j < belt; j++) cv.px(cx1, y0 + j, at(s.top, 1));
      cv.px(cx1, y0 + 1, at(STEEL, 3));
      break;
    case 'piped':
      for (let j = 1; j < belt; j++) cv.px(cx0, y0 + j, at(T, 2));
      cv.px(cx0, y0 + 1, at(T, 4));
      break;
    case 'buttons':
      for (let j = 1; j < belt; j++) cv.px(cx1, y0 + j, at(s.top, 1));
      cv.px(cx0, y0 + 1, at(T, 3)); if (th > 4) cv.px(cx0, y0 + 3, at(T, 3));
      break;
    case 'double':
      cv.px(cx0 - 1, y0 + 1, at(T, 3)); cv.px(cx1 + 1, y0 + 1, at(T, 2));
      if (th > 4) { cv.px(cx0 - 1, y0 + 3, at(T, 3)); cv.px(cx1 + 1, y0 + 3, at(T, 2)); }
      break;
    case 'open': {
      const U = s.under ?? WHITE;
      for (let j = 0; j < th - (s.hem > 0 ? 0 : 1); j++) { cv.px(cx0, y0 + j, at(U, 3)); cv.px(cx1, y0 + j, at(U, 2)); }
      // lapels: lit edge on the left panel, shaded on the right
      cv.px(cx0 - 1, y0, at(s.top, 4)); cv.px(cx0 - 1, y0 + 1, at(s.top, 3));
      cv.px(cx1 + 1, y0, at(s.top, 2)); cv.px(cx1 + 1, y0 + 1, at(s.top, 1));
      break;
    }
    default: break;
  }
  const C = s.chestC ?? T;
  for (const d of s.chest) {
    switch (d) {
      case 'medals':
        cv.px(tx + 1, y0 + 1, at(C, 3)); cv.px(tx + 2, y0 + 1, at(GOLD, 3));
        cv.px(tx + 1, y0 + 2, at(GOLD, 4));
        break;
      case 'badge': cv.px(tx + tw - 3, y0 + 1, at(GOLD, 4)); break;
      case 'pocket': cv.px(tx + 1, y0 + 2, at(s.top, 1)); cv.px(tx + 2, y0 + 2, at(s.top, 1)); break;
      case 'pens': cv.px(tx + 1, y0 + 1, at(C, 3)); cv.px(tx + 2, y0 + 1, col('#2fb7d6') >>> 0); cv.px(tx + 1, y0 + 2, at(s.top, 2)); break;
      case 'tie': cv.px(cx0, y0 + 1, at(C, 3)); cv.px(cx1, y0 + 1, at(C, 2)); cv.px(cx0, y0 + 2, at(C, 2)); if (th > 4) cv.px(cx0, y0 + 3, at(C, 1)); break;
      case 'stripe': for (let i = 0; i < tw; i++) cv.px(tx + i, y0 + 2, at(C, i === 0 ? 4 : i >= tw - 1 ? 1 : 3)); break;
      case 'logo': cv.px(tx + tw - 3, y0 + 2, at(C, 3)); cv.px(tx + tw - 4, y0 + 2, at(C, 2)); break;
      case 'harness':
        for (let j = 0; j < belt; j++) { cv.px(tx + 1, y0 + j, at(BLACK, 3)); cv.px(tx + tw - 2, y0 + j, at(BLACK, 2)); }
        cv.px(cx0, y0 + 2, at(STEEL, 4)); cv.px(cx1, y0 + 2, at(STEEL, 2));
        cv.px(cx0 - 1, y0 + 2, at(BLACK, 3)); cv.px(cx1 + 1, y0 + 2, at(BLACK, 2));
        break;
      case 'sash':
        for (let j = 0; j < belt; j++) cv.px(tx + tw - 2 - Math.round(j * (tw - 3) / Math.max(1, belt - 1)), y0 + j, at(s.belt ?? BLACK, j === 0 ? 3 : 2));
        break;
      case 'plates':
        for (let i = 1; i < tw - 1; i++) cv.px(tx + i, y0 + 2, at(s.top, 1));
        cv.px(tx + 1, y0 + 1, at(s.top, 4)); cv.px(tx + 1, y0 + 3, at(s.top, 3));
        break;
      case 'panel':
        cv.px(cx0, y0 + 1, at(STEEL, 1)); cv.px(cx1, y0 + 1, at(STEEL, 1));
        cv.px(cx0, y0 + 2, GLOW.cyan); cv.px(cx1, y0 + 2, GLOW.amber);
        cv.px(cx0 - 1, y0 + 1, at(STEEL, 2)); cv.px(cx0 - 1, y0 + 2, at(STEEL, 2));
        break;
      case 'pouch': break;
    }
  }
  if (s.belt) {
    for (let i = 0; i < tw; i++) cv.px(tx + i, y0 + belt, at(s.belt, i === 0 ? 2 : 1));
    if (s.buckle) { cv.px(cx0, y0 + belt, at(s.buckle, 4)); cv.px(cx1, y0 + belt, at(s.buckle, 2)); }
    if (s.chest.includes('pouch')) { cv.px(tx + tw - 2, y0 + belt, at(s.chestC ?? LEATHER_R(), 2)); cv.px(tx + tw - 2, y0 + belt + 1, at(s.chestC ?? LEATHER_R(), 1)); }
  }
  if (s.shoulders === 'epaulette') {
    const E = s.shoulderC ?? GOLD;
    cv.px(tx - 1, y0, at(E, 4)); cv.px(tx, y0, at(E, 3)); cv.px(tx + tw - 1, y0, at(E, 2)); cv.px(tx + tw, y0, at(E, 2));
  } else if (s.shoulders === 'boards') {
    const E = s.shoulderC ?? GOLD;
    cv.px(tx, y0, at(E, 3)); cv.px(tx + 1, y0, at(E, 3)); cv.px(tx + tw - 1, y0, at(E, 2)); cv.px(tx + tw - 2, y0, at(E, 2));
  }
}

function LEATHER_R(): R { return LEATHER; }

function paintHem(ctx: Ctx, y0: number, v: View, p: Pose): void {
  const { cv, s, g } = ctx;
  const Hc = s.hemC ?? s.top;
  const yH = y0 + g.th;
  const n = Math.min(s.hem, g.legRows - 2);
  if (v === 'right') {
    for (let j = 0; j < n; j++) for (let i = 0; i < g.rw + (j > 0 && p.legs !== 'rstand' ? 1 : 0); i++) {
      const x = g.rx + i - (j > 0 && p.legs !== 'rstand' ? 1 : 0);
      cv.px(x, yH + j, at(Hc, i === 0 ? 3 : i >= g.rw - 1 ? 1 : 2));
    }
    return;
  }
  const cx0 = g.tx + (g.tw >> 1) - 1;
  for (let j = 0; j < n; j++) for (let i = 0; i < g.tw; i++) {
    const x = g.tx + i;
    if (v === 'down' && s.hemOpen && (x === cx0 || x === cx0 + 1)) continue;
    let k = i === 0 ? 3 : i === g.tw - 1 ? 1 : 2;
    if (j === n - 1 && k > 1) k--;
    cv.px(x, yH + j, at(Hc, k));
  }
  if (v === 'down' && s.trim && s.front === 'double') for (let i = 0; i < g.tw; i++) cv.px(g.tx + i, yH + n - 1, at(s.trim, i === 0 ? 3 : 2));
}

/** Seated: thighs come toward the camera over the lower torso (lit tops, knee gap). */
function paintLap(ctx: Ctx, y0: number): void {
  const { cv, s, g } = ctx;
  const P = s.hem > 0 ? (s.hemC ?? s.top) : s.pants;
  const y = y0 + g.th - 2;
  const x0 = g.tx + 1, x1 = g.tx + g.tw - 2;
  for (let x = x0; x <= x1; x++) cv.px(x, y, at(P, x === x0 ? 4 : x <= (x0 + x1) >> 1 ? 3 : 2));
  for (let x = x0; x <= x1; x++) cv.px(x, y + 1, at(P, x === x0 ? 3 : x === ((x0 + x1) >> 1) || x === x1 ? 1 : 2));
  if (s.hem > 0 && s.hemOpen) { const c = (x0 + x1) >> 1; cv.px(c, y, at(s.under ?? s.pants, 2)); }
}

function paintPackBack(ctx: Ctx, y0: number): void {
  const { cv, g } = ctx;
  const x = g.tx + 1, w = g.tw - 2;
  for (let j = 0; j < 4; j++) for (let i = 0; i < w; i++) cv.px(x + i, y0 + j, at(WHITE, i === 0 ? 4 : i === w - 1 ? 1 : j === 0 ? 4 : 2));
  for (let i = 1; i < w - 1; i++) cv.px(x + i, y0 + 2, at(STEEL, 1));
  cv.px(x + 1, y0 + 1, GLOW.green);
  cv.px(x + w - 2, y0 + 1, at(ctx.s.shoulderC ?? STEEL, 2));
}

function paintPackSide(ctx: Ctx, y0: number): void {
  const { cv, g } = ctx;
  const x = g.rx - 2;
  for (let j = 0; j < 5; j++) for (let i = 0; i < 2; i++) cv.px(x + i, y0 + j, at(WHITE, i === 0 ? 3 : 2));
  cv.px(x, y0, at(WHITE, 4));
  cv.px(x, y0 + 4, at(WHITE, 1)); cv.px(x + 1, y0 + 4, at(WHITE, 1));
  cv.px(x, y0 + 2, at(STEEL, 1));
}

// ---------------------------------------------------------------- arms

function sleeveColor(s: Spec, L: Look, row: number, rows: number, lit: number): RGBA {
  // row 0..rows-1 of the sleeve (excluding the hand)
  if (s.sleeves === 'short' && row >= 2) return at(L.skin, lit >= 3 ? 3 : 2);
  if (s.sleeves === 'rolled' && row === rows - 2) return at(s.sleeve, Math.min(4, lit + 1));
  if (s.sleeves === 'rolled' && row === rows - 1) return at(L.skin, lit >= 3 ? 3 : 2);
  if (s.cuff && row === rows - 1 && s.sleeves === 'long') return at(s.cuff, lit);
  if (s.patch && row === 1 && lit >= 3) return at(s.patch, 3);
  if (s.shoulders === 'pads' && row === 0) return at(s.shoulderC ?? s.top, lit);
  return at(s.sleeve, lit);
}
function handColor(s: Spec, L: Look, lit: boolean): RGBA {
  return s.gloves ? at(s.gloves, lit ? 3 : 2) : at(L.skin, lit ? 3 : 2);
}

function paintArms(ctx: Ctx, p: Pose, y0: number, back: boolean): void {
  const { cv, s, g, look: L } = ctx;
  const th = g.th;
  const xl = g.tx - 1, xr = g.tx + g.tw;
  const leftRaised = p.arms === 'salute1' || p.arms === 'salute2';
  const rightRaised = p.arms === 'wave1' || p.arms === 'wave2';
  const flung = p.arms === 'flung';
  const lap = p.arms === 'lap';
  const arm = (x: number, lit: number, ext: number, side: -1 | 1): void => {
    // ext: +1 arm reaches 1 lower (forward), -1 shorter (back)
    const rows = th - 1 + ext;
    for (let j = 0; j < rows; j++) cv.px(x, y0 + j, sleeveColor(s, L, j, rows, lit));
    cv.px(x, y0 + rows, handColor(s, L, lit >= 3));
    if (s.bulky || s.gloves) { /* gloves read as a slightly larger hand */ }
    void side;
  };
  const litL = back ? 2 : 3, litR = back ? 2 : 2;
  if (flung) {
    // arms thrown up and out (hurt)
    for (const [x, lit, dir] of [[xl, litL, -1], [xr, litR, 1]] as const) {
      const xo = Math.max(1, Math.min(W - 2, x + dir));
      cv.px(x, y0, sleeveColor(s, L, 0, 3, lit));
      cv.px(xo, y0 - 1, sleeveColor(s, L, 1, 3, lit));
      cv.px(xo, y0 - 2, handColor(s, L, lit >= 3));
    }
    return;
  }
  if (lap) {
    // hands rest on the lap
    for (const [x, lit, dir] of [[xl, litL, 1], [xr, litR, -1]] as const) {
      for (let j = 0; j < th - 2; j++) cv.px(x, y0 + j, sleeveColor(s, L, j, th - 1, lit));
      cv.px(x + dir, y0 + th - 2, sleeveColor(s, L, th - 2, th - 1, lit));
      cv.px(x + dir * 2, y0 + th - 1, handColor(s, L, lit >= 3));
    }
    return;
  }
  const sw = back ? -p.swing : p.swing;
  if (!leftRaised) arm(xl, litL, sw > 0 ? 1 : sw < 0 ? -1 : 0, -1);
  else cv.px(xl, y0, sleeveColor(s, L, 0, th - 1, litL));
  if (!rightRaised) arm(xr, litR, sw < 0 ? 1 : sw > 0 ? -1 : 0, 1);
  else cv.px(xr, y0, sleeveColor(s, L, 0, th - 1, litR));
}

/** Raised arms drawn last (in front of the head): salute (screen-left), wave (screen-right). */
function paintRaisedArm(ctx: Ctx, p: Pose, y0: number, headY: number): void {
  const { cv, s, g, look: L } = ctx;
  const xl = g.tx - 1, xr = g.tx + g.tw;
  const sl = (j: number, lit: number): RGBA => sleeveColor(s, L, j, 5, lit);
  if (p.arms === 'salute1') {
    const xo = Math.max(1, xl - 1);
    cv.px(xo, y0, sl(1, 3)); cv.px(xo, y0 - 1, sl(2, 3)); cv.px(xo, y0 - 2, handColor(s, L, true));
  } else if (p.arms === 'salute2') {
    const brow = headY + 4;
    const ex = Math.max(1, xl - 2);
    cv.px(Math.max(1, xl - 1), y0, sl(1, 3)); cv.px(ex, y0, sl(1, 3)); cv.px(ex, y0 - 1, sl(2, 2));
    // forearm climbs diagonally from the elbow to the brow
    let x = ex, y = y0 - 2;
    while (y > brow) { cv.px(x, y, sl(3, 3)); if (x < xl) x++; y--; }
    cv.px(xl, brow, handColor(s, L, true)); cv.px(xl + 1, brow, handColor(s, L, true)); cv.px(xl + 2, brow, handColor(s, L, false));
  } else if (p.arms === 'wave1' || p.arms === 'wave2') {
    const xo = Math.min(14, xr + 1);
    cv.px(xo, y0 - 1, sl(1, 2)); cv.px(xo, y0 - 2, sl(2, 2));
    if (p.arms === 'wave1') { cv.px(xo, y0 - 3, handColor(s, L, true)); cv.px(xo, y0 - 4, handColor(s, L, true)); }
    else {
      const xh = xr + 2 <= 14 ? xr + 2 : xr - 1;
      cv.px(xh, y0 - 3, handColor(s, L, true)); cv.px(xh, y0 - 4, handColor(s, L, true));
    }
  }
}

function paintArmsRight(ctx: Ctx, p: Pose, y0: number): void {
  const { cv, s, g, look: L } = ctx;
  const th = g.th;
  const x0 = g.rx + Math.max(1, (g.rw >> 1) - 1);
  const rows = th - 1;
  for (let j = 0; j < rows; j++) {
    const off = j >= 2 ? p.swing : 0;
    cv.px(x0 + off, y0 + j, sleeveColor(s, L, j, rows, 3));
    cv.px(x0 + 1 + off, y0 + j, sleeveColor(s, L, j, rows, 2));
  }
  const hx = x0 + (p.swing > 0 ? 2 : p.swing < 0 ? -1 : 0);
  cv.px(hx, y0 + rows, handColor(s, L, true));
}

// ---------------------------------------------------------------- legs

function paintLegs(ctx: Ctx, p: Pose, name: string): void {
  const { cv, s, g, look: L } = ctx;
  const map = legRows(LEGS[name] ?? LEGS['stand']!, g);
  const n = map.length - 1; // rows below the hip
  const y = g.legY - 1;
  const P = s.pants, B = s.boots;
  const bootRows = 2;
  for (let j = 0; j < map.length; j++) {
    const row = map[j]!;
    const legRow = j - 1; // -1 = hip
    for (let i = 0; i < row.length; i++) {
      const ch = row[i]!;
      if (ch === '.') continue;
      let c: RGBA;
      const isBoot = ch === 'c' || ch === 'b' || ch === 'B';
      const shade = ch === 'w' || ch === 'c' ? 3 : ch === 'q' || ch === 'b' ? 2 : 1;
      if (isBoot) {
        const bottom = legRow === n - 1 || (j + 1 < map.length && map[j + 1]![i] === '.') ;
        if (s.foot === 'sneaker' || s.foot === 'shoe') {
          if (!bottom) c = s.shorts ? at(s.socks ?? L.skin, shade) : at(P, shade);
          else c = s.foot === 'sneaker' ? (ch === 'c' ? at(WHITE, 4) : at(B, shade)) : at(B, shade);
        } else c = at(B, shade + (s.foot === 'suit' ? 0 : 0));
      } else {
        const below = n - legRow; // rows to the sole
        if (s.shorts && legRow >= 1 && below > bootRows) c = at(L.skin, shade >= 3 ? 3 : 2);
        else if (s.kneePads && legRow === Math.max(1, n - 3) && (name === 'stand' || name === 'sit' || name.startsWith('step'))) c = at(s.kneePads, shade);
        else c = at(P, shade);
        if (s.pantsStripe && !s.shorts && legRow >= 0 && below > bootRows && (i === 5 || i === 10) && !name.startsWith('r')) c = at(s.pantsStripe, i === 5 ? 3 : 2);
      }
      cv.px(i, y + j, c);
    }
  }
  void bootRows; void p;
}

// ---------------------------------------------------------------- sheet

const IDLE = (view: View): Pose[] => [
  { view, legs: view === 'right' ? 'rstand' : 'stand', bob: 0, swing: 0 },
  { view, legs: view === 'right' ? 'rstand' : 'stand', bob: 1, swing: 0 },
];
const WALK_DOWN = (view: View): Pose[] => [
  { view, legs: 'stepL', bob: 1, swing: 1 },
  { view, legs: 'stand', bob: 0, swing: 0 },
  { view, legs: 'stepR', bob: 1, swing: -1 },
  { view, legs: 'stand', bob: 0, swing: 0 },
];
const WALK_RIGHT: Pose[] = [
  { view: 'right', legs: 'rstride', bob: 1, swing: -1 },
  { view: 'right', legs: 'rpass', bob: 0, swing: 0 },
  { view: 'right', legs: 'rstride2', bob: 1, swing: 1 },
  { view: 'right', legs: 'rpass', bob: 0, swing: 0 },
];

export interface DollAnim { name: string; poses: Pose[]; fps: number; loop?: boolean }

/** Every animation the doll ships, as poses (also used by tools to check frames before outlining). */
export const DOLL_ANIMS: readonly DollAnim[] = [
  { name: 'idle_down', poses: IDLE('down'), fps: 1.6 },
  { name: 'idle_up', poses: IDLE('up'), fps: 1.6 },
  { name: 'idle_right', poses: IDLE('right'), fps: 1.6 },
  { name: 'walk_down', poses: WALK_DOWN('down'), fps: 8 },
  { name: 'walk_up', poses: WALK_DOWN('up'), fps: 8 },
  { name: 'walk_right', poses: WALK_RIGHT, fps: 8 },
  {
    name: 'sit_down', fps: 1.6, poses: [
      { view: 'down', legs: 'sit', bob: 0, swing: 0, drop: 2, arms: 'lap' },
      { view: 'down', legs: 'sit', bob: 1, swing: 0, drop: 2, arms: 'lap' },
    ],
  },
  {
    name: 'salute_down', fps: 6, loop: false, poses: [
      { view: 'down', legs: 'stand', bob: 0, swing: 0, arms: 'salute1' },
      { view: 'down', legs: 'stand', bob: 0, swing: 0, arms: 'salute2' },
    ],
  },
  {
    name: 'wave_down', fps: 5, poses: [
      { view: 'down', legs: 'stand', bob: 0, swing: 0, arms: 'wave1', face: 'happy' },
      { view: 'down', legs: 'stand', bob: 0, swing: 0, arms: 'wave2', face: 'happy' },
    ],
  },
  {
    name: 'hurt', fps: 8, loop: false, poses: [
      { view: 'down', legs: 'stand', bob: 0, swing: 0, arms: 'flung', face: 'hurt' },
      { view: 'down', legs: 'stand', bob: 1, swing: 0, face: 'hurt' },
    ],
  },
  {
    name: 'ko', fps: 5, loop: false, poses: [
      { view: 'down', legs: 'kneel', bob: 0, swing: 0, drop: 2, face: 'blink', arms: 'limp' },
      { view: 'down', legs: 'slump', bob: 0, swing: 0, drop: 4, arms: 'lap', bowed: true },
    ],
  },
];

export function renderPose(o: CharacterOpts, p: Pose, look = lookFor(o)): PixelImage {
  const ctx: Ctx = { cv: new Cv(), o, look, s: look.spec, g: geoFor(o, look) };
  return compose(ctx, p);
}

function rampsFor(L: Look): RampSet {
  const s = L.spec;
  const list: R[] = [L.skin, L.hair, s.top, s.sleeve, s.pants, s.boots, STEEL, WHITE, BLACK, GOLD, GLASS, AMBER_GLASS, LEATHER];
  for (const r of [s.under, s.trim, s.cuff, s.gloves, s.collarC, s.belt, s.buckle, s.shoulderC, s.patch, s.chestC, s.hemC, s.socks, s.kneePads, s.hatC, s.pantsStripe]) if (r) list.push(r);
  return new RampSet(list);
}

interface Built { frames: PixelImage[]; emissive: (PixelImage | undefined)[] }

/** The paper-doll generator registered with setCharacterGenerator(). Never throws on unknown options. */
export function dollSheet(o: CharacterOpts, id = 'char:' + characterKey(o)): SpriteSheet {
  const look = lookFor(o);
  const ramps = rampsFor(look);
  const make = (poses: Pose[]): Built => {
    const frames = poses.map((p) => autoOutline(renderPose(o, p, look), { ramps }));
    const emissive = frames.map((f) => {
      const m = emissiveMask(f, GLOW_COLORS);
      for (let i = 3; i < m.data.length; i += 4) if (m.data[i]) return m;
      return undefined;
    });
    return { frames, emissive };
  };
  const anims: Record<string, { frames: PixelImage[]; fps: number; loop?: boolean; emissive?: (PixelImage | undefined)[] }> = {};
  const add = (name: string, poses: Pose[], fps: number, loop = true): void => {
    const b = make(poses);
    anims[name] = { frames: b.frames, fps, loop, ...(b.emissive.some((e) => e) ? { emissive: b.emissive } : {}) };
  };
  for (const a of DOLL_ANIMS) add(a.name, a.poses, a.fps, a.loop ?? true);
  return buildSheet(id, anims, { anchorX: 8, anchorY: 24 });
}

/** Reference doll registered as a static sprite so previews always show it. */
export const DOLL_PROOF_OPTS: CharacterOpts = {
  skin: 1, hairStyle: 'short', hairColor: '#45291b', outfit: 'cadet',
};
