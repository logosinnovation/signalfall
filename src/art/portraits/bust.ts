// 48×48 dialogue busts, painted from the same CharacterOpts as the paper doll (outfits.ts ramps,
// hair colour, skin tone) so a character's portrait always matches their sprite.
// Lit from the UPPER-LEFT: forms are shaded with lambert normals from simple solids (ellipsoid
// head, hair volume, sloped shoulders), quantised onto hue-shifted ramps with dither only at
// band edges. Faces are hand-placed pixel stamps per expression. One background treatment
// (deep-navy glass, soft key glow upper-left, cool rim on the right) for every portrait.

import type { CharacterOpts, PixelImage } from '../../contracts/art';
import {
  LIGHT, RampSet, alpha, autoOutline, bayer, blit, col, createImage, fbm, getPixel, hash2, hashStr, lighten, mix,
  setPixel, valueNoise, type RGBA,
} from '../lib/index';
import {
  AMBER_GLASS, BLACK, GLASS, GOLD, LEATHER, STEEL, WHITE, lookFor, type Look, type R, type Spec,
} from '../characters/outfits';

export const PW = 48;

export type Expression =
  | 'neutral' | 'warm' | 'smile' | 'grin' | 'stern' | 'formal' | 'smirk' | 'worried' | 'excited' | 'joy' | 'focused';

export interface BustTraits {
  expression?: Expression;
  age?: 'kid' | 'young' | 'adult' | 'older';
  face?: 'oval' | 'square' | 'round' | 'long' | 'heart';
  eyeColor?: string;
  brows?: 'thin' | 'normal' | 'thick';
  freckles?: boolean;
  wrinkles?: boolean;
  stubble?: boolean;
  scar?: boolean;
  lashes?: boolean;
  lips?: string;
  earrings?: string;
  /** Pencil / stylus tucked behind the ear. */
  stylus?: boolean;
  /** Grease smudge on the cheek. */
  smudge?: boolean;
  /** Rim-light tint (defaults to cool cyan). */
  rim?: string;
  /** Background accent glow (defaults to the outfit accent). */
  glow?: string;
  /** Hide the headwear from the outfit (e.g. goggles) — keeps the face clear. */
  noHat?: boolean;
}

// ---------------------------------------------------------------- small helpers

type Img = PixelImage;
const at = (r: R, i: number): RGBA => r[Math.max(0, Math.min(r.length - 1, Math.round(i)))]!;
const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
const px = (img: Img, x: number, y: number, c: RGBA | undefined): void => { if (c !== undefined) setPixel(img, x, y, c); };
const opaque = (img: Img, x: number, y: number): boolean => alpha(getPixel(img, x, y)) > 0;

/** Lambert term in [0,1] for a normal (any length). */
function lit(nx: number, ny: number, nz: number): number {
  const l = Math.hypot(nx, ny, nz) || 1;
  return clamp((nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / l);
}

/** Half-lambert ("wrap") term in [0,1]: softer, portrait-friendly falloff. */
function wrap(nx: number, ny: number, nz: number): number {
  const l = Math.hypot(nx, ny, nz) || 1;
  return clamp(0.5 + 0.5 * (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / l);
}

/** Pick a ramp shade for t in [0,1] (lowest index `lo`), dithering only within `dw` of a band edge. */
function shadeAt(r: R, t: number, x: number, y: number, lo = 1, hi = r.length - 1, dw = 0.05): RGBA {
  const n = hi - lo + 1;
  const f = clamp(t) * n;
  let i = Math.floor(f);
  const frac = f - i;
  if (dw > 0) {
    const d = dw * n;
    if (frac > 1 - d && i < n - 1 && bayer(x, y, 4) < (frac - (1 - d)) / (2 * d)) i++;
    else if (frac < d && i > 0 && bayer(x, y, 4) > 0.5 + frac / (2 * d)) i--;
  }
  return at(r, lo + clamp(i, 0, n - 1));
}

function stampRows(img: Img, rows: readonly string[], x: number, y: number, key: Readonly<Record<string, RGBA | undefined>>, flip = false): void {
  for (let j = 0; j < rows.length; j++) {
    const row = rows[j]!;
    for (let i = 0; i < row.length; i++) {
      const c = key[row[i]!];
      if (c === undefined) continue;
      px(img, flip ? x + row.length - 1 - i : x + i, y + j, c);
    }
  }
}

function hexOk(c: string | undefined): string | undefined {
  return c && /^#?[0-9a-f]{3,8}$/i.test(c) ? (c.startsWith('#') ? c : '#' + c) : undefined;
}

// ---------------------------------------------------------------- geometry

interface Head {
  cx: number; cy: number; rx: number; ry: number;
  jaw: number; // lower-face taper
  sq: number; // lower-face superellipse exponent (2 = round, >2 squarer)
  eyeY: number; eyeDX: number; browY: number; noseY: number; mouthY: number; chinY: number;
  kid: boolean;
}

function headFor(t: BustTraits, kid: boolean): Head {
  const face = t.face ?? (kid ? 'round' : 'oval');
  const h: Head = { cx: 24, cy: 22, rx: 10, ry: 12, jaw: 0.32, sq: 2, eyeY: 22, eyeDX: 5, browY: 19, noseY: 26, mouthY: 30, chinY: 34, kid };
  if (face === 'square') { h.jaw = 0.14; h.sq = 2.8; h.rx = 10.5; }
  if (face === 'round') { h.jaw = 0.12; h.sq = 2.2; h.rx = 10.5; h.ry = 11; }
  if (face === 'long') { h.ry = 12.5; h.jaw = 0.3; h.rx = 9.5; }
  if (face === 'heart') { h.jaw = 0.42; }
  if (kid) {
    h.cy = 24; h.ry = 11; h.rx = 10.5;
    h.eyeY = 25; h.browY = 22; h.noseY = 28; h.mouthY = 31; h.chinY = 35; h.eyeDX = 5;
  }
  return h;
}

function inHead(h: Head, x: number, y: number): boolean {
  const X = x + 0.5, Y = y + 0.5;
  const v = (Y - h.cy) / h.ry;
  let rx = h.rx;
  if (v > 0) rx *= 1 - h.jaw * v * v;
  const u = (X - h.cx) / rx;
  if (v > 0) return Math.pow(Math.abs(u), h.sq) + Math.pow(v, 2) <= 1;
  return u * u + v * v <= 1;
}

function headNormal(h: Head, x: number, y: number): [number, number, number] {
  const u = (x + 0.5 - h.cx) / (h.rx + 1), v = (y + 0.5 - h.cy) / (h.ry + 1);
  const z = Math.sqrt(Math.max(0.05, 1 - u * u - v * v));
  // the lower face (mouth, chin) turns toward the viewer rather than the floor
  const vy = v > 0 ? v * 0.35 : v * 0.9;
  return [u, vy - 0.08, z];
}

const ell = (x: number, y: number, cx: number, cy: number, rx: number, ry: number): boolean => {
  const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry;
  return u * u + v * v <= 1;
};

// ---------------------------------------------------------------- palettes

interface Pal {
  skin: R; // [outline, deep, shadow, mid, light, highlight]
  hair: R; // [outline, dark, mid, light, highlight, sheen]
  iris: RGBA; irisDark: RGBA; sclera: RGBA; lid: RGBA; lip: RGBA; blush: RGBA;
  look: Look; spec: Spec;
}

function palFor(o: CharacterOpts, t: BustTraits): Pal {
  const look = lookFor(o);
  const s = look.skin;
  const skin: R = [at(s, 0), mix(at(s, 0), at(s, 1), 0.5) >>> 0, at(s, 1), at(s, 2), at(s, 3), at(s, 4)];
  const hr = look.hair;
  const hair: R = [at(hr, 0), at(hr, 1), at(hr, 2), at(hr, 3), at(hr, 4), lighten(at(hr, 4), 0.7) >>> 0];
  const eye = hexOk(t.eyeColor) ?? '#5a3a22';
  return {
    skin, hair,
    iris: col(eye) >>> 0,
    irisDark: mix(eye, '#120c14', 0.6) >>> 0,
    sclera: mix('#f4efe8', at(s, 3), 0.18) >>> 0,
    lid: mix(at(s, 0), '#140c10', 0.55) >>> 0,
    lip: hexOk(t.lips) ? col(hexOk(t.lips)!) >>> 0 : mix(at(s, 1), '#a3343c', 0.28) >>> 0,
    blush: mix(at(s, 3), '#e0505a', 0.3) >>> 0,
    look, spec: look.spec,
  };
}

// ---------------------------------------------------------------- background

const BG: R = ['#0d1128', '#121835', '#172042', '#1c2750', '#22305e'].map((c) => col(c) >>> 0);

function background(glow: string | undefined): Img {
  const img = createImage(PW, PW);
  const g = hexOk(glow);
  for (let y = 0; y < PW; y++) for (let x = 0; x < PW; x++) {
    // key glow upper-left, falling off to the lower-right; a faint horizon band behind the shoulders
    const d = Math.hypot((x - 14) / 34, (y - 10) / 30);
    let t = clamp(1 - d) * 0.85 + (1 - y / PW) * 0.15;
    let c = shadeAt(BG, t, x, y, 0, 4, 0.035);
    if (g) c = mix(c, g, 0.07 * clamp(1 - Math.hypot((x - 34) / 26, (y - 30) / 26))) >>> 0;
    px(img, x, y, c);
  }
  // fine scanlines (every 3rd row, 1 step darker) for the comms-glass feel
  for (let y = 1; y < PW; y += 3) for (let x = 0; x < PW; x++) px(img, x, y, mix(getPixel(img, x, y), '#070918', 0.18) >>> 0);
  return img;
}

// ---------------------------------------------------------------- body (neck + shoulders + outfit)

interface Body { top: (x: number) => number; x0: number; x1: number; neckL: number; neckR: number; neckTop: number; cx: number }

function bodyFor(o: CharacterOpts, h: Head, spec: Spec): Body {
  const broad = o.build === 'broad' || spec.bulky;
  const kid = h.kid;
  const half = kid ? 15 : broad ? 23 : 20;
  const cx = 24;
  const neckHalf = kid ? 4 : broad ? 6 : 5;
  const base = kid ? 39 : 37;
  const slope = kid ? 0.28 : broad ? 0.22 : 0.3;
  const top = (x: number): number => {
    const d = Math.abs(x + 0.5 - cx);
    if (d <= neckHalf) return base;
    const s = base + (d - neckHalf) * slope + Math.max(0, d - half + 4) * 0.9;
    return s;
  };
  return { top, x0: cx - half, x1: cx + half, neckL: cx - neckHalf, neckR: cx + neckHalf, neckTop: h.chinY - 4, cx };
}

function paintNeck(img: Img, h: Head, b: Body, P: Pal): void {
  for (let y = b.neckTop; y < 44; y++) for (let x = b.neckL; x < b.neckR; x++) {
    const u = (x + 0.5 - b.cx) / (b.neckR - b.cx);
    let t = (wrap(u * 0.8, 0, 1) - 0.25) / 0.8 - 0.12;
    if (y < h.chinY + 1) t -= 0.12; // under-chin shadow
    px(img, x, y, shadeAt(P.skin, t, x, y, 1, 4, 0.06));
  }
}

function paintTorso(img: Img, o: CharacterOpts, h: Head, b: Body, P: Pal): void {
  const s = P.spec;
  const T = s.top;
  for (let y = 30; y < PW; y++) for (let x = b.x0; x <= b.x1; x++) {
    const yt = b.top(x);
    if (y + 0.5 < yt) continue;
    const d = y + 0.5 - yt;
    const u = (x + 0.5 - b.cx) / (b.x1 - b.cx);
    const ny = -Math.max(0, 1 - d / 5) * 0.9;
    const t = (wrap(u * 0.85, ny, 1) - 0.2) / 0.8 - (y > 44 ? 0.06 : 0);
    // sleeves / shoulders read in the sleeve colour where the arm joins
    const onSleeve = Math.abs(u) > 0.72 && s.sleeve !== s.top;
    px(img, x, y, shadeAt(onSleeve ? s.sleeve : T, t, x, y, 1, 4, 0.05));
  }
  // arm creases: a shadow line where the sleeve meets the chest
  for (const side of [-1, 1]) {
    const xc = Math.round(b.cx + side * (b.x1 - b.cx) * 0.72);
    for (let y = Math.ceil(b.top(xc)) + 3; y < PW; y++) if (opaque(img, xc, y)) px(img, xc, y, at(side < 0 ? s.sleeve : s.sleeve, 1));
  }
  void o; void h;
}

/** Collar, closures, chest details, shoulders — the outfit's identity at bust scale. */
function paintOutfit(img: Img, o: CharacterOpts, h: Head, b: Body, P: Pal): void {
  const s = P.spec;
  const cx = b.cx;
  const ny = b.top(cx); // neck base
  const T = s.top;
  const trim = s.trim ?? GOLD;
  const L = (x: number, y: number, c: RGBA): void => { if (opaque(img, x, y)) px(img, x, y, c); };
  const any = (x: number, y: number, c: RGBA): void => px(img, x, y, c);
  const left = b.neckL, right = b.neckR;

  // ---- collars
  switch (s.collar) {
    case 'crew':
      for (let x = left - 1; x <= right; x++) { const y = Math.round(b.top(x)); any(x, y, at(T, x < cx ? 3 : 2)); any(x, y + 1, at(T, 1)); }
      break;
    case 'v': {
      const C = s.collarC ?? T;
      for (let j = 0; j < 6; j++) for (let x = cx - 4 + Math.floor(j * 0.7); x < cx + 4 - Math.floor(j * 0.7); x++) any(x, ny + j, shadeAt(P.skin, 0.45 - j * 0.05, x, ny + j, 1, 4, 0));
      for (let j = 0; j < 6; j++) { any(cx - 5 + Math.floor(j * 0.7), ny + j, at(C, 3)); any(cx + 4 - Math.floor(j * 0.7), ny + j, at(C, 2)); }
      break;
    }
    case 'stand': {
      // mandarin collar wrapping the neck, piped in trim
      for (let x = left - 1; x <= right; x++) {
        const y0 = ny - 3;
        for (let y = y0; y < ny + 1; y++) any(x, y, at(T, x < cx - 1 ? 3 : x > cx + 2 ? 1 : 2));
        any(x, y0, at(trim, x < cx ? 4 : 3));
      }
      any(cx, ny - 2, at(T, 0)); any(cx, ny - 1, at(T, 0)); any(cx, ny, at(T, 0));
      // collar tabs
      any(left, ny - 1, at(trim, 4)); any(left + 1, ny - 1, at(trim, 3)); any(right - 1, ny - 1, at(trim, 3)); any(right - 2, ny - 1, at(trim, 2));
      break;
    }
    case 'lapel': {
      const U = s.under ?? WHITE;
      // shirt V
      for (let j = 0; j < 12; j++) for (let x = cx - 4 + Math.floor(j / 3); x < cx + 4 - Math.floor(j / 3); x++) any(x, ny - 1 + j, at(U, x < cx ? 3 : 2));
      // shirt collar points
      any(cx - 4, ny - 1, at(U, 4)); any(cx - 3, ny, at(U, 4)); any(cx + 3, ny - 1, at(U, 3)); any(cx + 2, ny, at(U, 3));
      // lapels (coat colour, lit left, shaded right)
      for (let j = 0; j < 12; j++) {
        const xl = cx - 5 + Math.floor(j / 3), xr = cx + 4 - Math.floor(j / 3);
        any(xl, ny - 1 + j, at(T, 4)); any(xl - 1, ny - 1 + j, at(T, 3));
        any(xr, ny - 1 + j, at(T, 2)); any(xr + 1, ny - 1 + j, at(T, 1));
      }
      break;
    }
    case 'hood': {
      for (let x = cx - 12; x <= cx + 12; x++) {
        const y = Math.round(b.top(x)) - 2;
        for (let k = 0; k < 4; k++) any(x, y + k, at(T, k === 0 ? (x < cx ? 4 : 3) : k === 3 ? 1 : 2));
      }
      for (let x = cx - 3; x <= cx + 3; x++) any(x, ny + 2, at(T, 0));
      const S = s.chestC ?? WHITE;
      for (let y = ny + 3; y < ny + 9; y++) { any(cx - 3, y, at(S, 3)); any(cx + 3, y, at(S, 2)); }
      break;
    }
    case 'scarf': {
      const C = s.collarC ?? T;
      for (let x = left - 4; x <= right + 4; x++) for (let k = -2; k < 3; k++) {
        const y = Math.round(b.top(x)) + k - 1;
        const tt = lit((x - cx) / 10, k < 0 ? -0.6 : 0.2, 1) + ((x + k) % 4 === 0 ? -0.15 : 0);
        any(x, y, shadeAt(C, tt, x, y, 1, 4, 0.04));
      }
      // knot + tail
      for (let y = ny + 2; y < ny + 10; y++) for (let x = cx - 7; x < cx - 3; x++) any(x, y, shadeAt(C, 0.55 - (y - ny) * 0.03 - (x - (cx - 7)) * 0.08, x, y, 1, 4, 0.04));
      break;
    }
    case 'kerchief': {
      const C = s.collarC ?? T;
      for (let x = left - 1; x <= right; x++) { any(x, ny - 1, at(C, x < cx ? 3 : 2)); any(x, ny, at(C, x < cx ? 2 : 1)); }
      for (let j = 0; j < 5; j++) for (let x = cx - 3 + j; x < cx + 3 - j; x++) any(x, ny + 1 + j, at(C, x < cx ? 3 : 2));
      break;
    }
    case 'flight': {
      const C = s.collarC ?? WHITE;
      for (let x = left - 6; x <= right + 6; x++) for (let k = -2; k < 3; k++) {
        const y = Math.round(b.top(x)) + k;
        if (Math.abs(x - cx) < 3 && k > -1) continue;
        const tt = lit((x - cx) / 12, -0.5, 1) + (valueNoise(x, y, 5, 2) - 0.5) * 0.35;
        any(x, y, shadeAt(C, tt, x, y, 1, 4, 0));
      }
      break;
    }
    case 'ring': {
      // suit neck ring: a steel torus sitting on the shoulders
      for (let x = left - 4; x <= right + 3; x++) for (let k = -3; k < 2; k++) {
        const y = ny + k;
        const u = (x + 0.5 - cx) / 10, v = (k + 1) / 2.5;
        any(x, y, shadeAt(STEEL, lit(u, v - 0.2, 0.8), x, y, 1, 4, 0.05));
      }
      for (let x = left - 3; x <= right + 2; x++) any(x, ny + 2, at(STEEL, 0));
      break;
    }
    default: break;
  }

  // ---- closures
  const y0 = ny + 2;
  switch (s.front) {
    case 'zip':
      for (let y = y0; y < PW; y++) L(cx, y, at(T, 1));
      L(cx, y0 + 1, at(STEEL, 4)); L(cx, y0 + 2, at(STEEL, 2));
      break;
    case 'piped':
      for (let y = y0; y < PW; y++) { L(cx - 1, y, at(trim, 3)); L(cx, y, at(T, 1)); }
      for (let y = y0 + 3; y < PW; y += 5) L(cx + 1, y, at(GOLD, 4));
      break;
    case 'buttons':
      for (let y = y0; y < PW; y++) L(cx, y, at(T, 1));
      for (let y = y0 + 2; y < PW; y += 4) { L(cx - 1, y, at(trim, 4)); L(cx - 1, y + 1, at(trim, 2)); }
      break;
    case 'double':
      for (let y = y0 + 2; y < PW; y += 4) {
        L(cx - 5, y, at(trim, 4)); L(cx - 5, y + 1, at(trim, 2));
        L(cx + 4, y, at(trim, 3)); L(cx + 4, y + 1, at(trim, 1));
      }
      for (let y = y0; y < PW; y++) L(cx + 2, y, at(T, 1));
      break;
    default: break;
  }

  // ---- shoulders
  const shoulderAt = (side: -1 | 1): number => Math.round(b.cx + side * (b.x1 - b.cx) * 0.78);
  if (s.shoulders === 'epaulette' || s.shoulders === 'boards') {
    const E = s.shoulderC ?? GOLD;
    for (const side of [-1, 1] as const) {
      const xc = shoulderAt(side);
      for (let x = xc - 4; x <= xc + 4; x++) {
        const y = Math.round(b.top(x));
        const k = side < 0 ? 4 : 3;
        any(x, y, at(E, k)); any(x, y + 1, at(E, k - 1));
        if (s.shoulders === 'epaulette') { any(x, y + 2, at(E, k - 1)); if ((x & 1) === 0) any(x, y + 3, at(E, k - 2)); }
      }
      if (s.shoulders === 'boards') { const y = Math.round(b.top(xc)); any(xc - 1, y, at(GOLD, 4)); any(xc + 1, y, at(GOLD, 4)); }
    }
  } else if (s.shoulders === 'pads') {
    const E = s.shoulderC ?? T;
    for (const side of [-1, 1] as const) {
      const xc = shoulderAt(side);
      for (let x = xc - 5; x <= xc + 5; x++) for (let k = 0; k < 4; k++) {
        const y = Math.round(b.top(x)) + k;
        const u = (x - xc) / 6;
        L(x, y, shadeAt(E, lit(u + side * 0.3, -0.7 + k * 0.4, 1), x, y, 1, 4, 0.04));
      }
    }
  }

  // ---- chest details
  const C = s.chestC ?? trim;
  for (const d of s.chest) {
    switch (d) {
      case 'medals': {
        const x0 = cx - 13, yy = y0 + 4;
        const ribbons = [C, GOLD, ['#2fb7d6', '#1a7f9e'], C] as const;
        for (let i = 0; i < 4; i++) {
          const r = ribbons[i]!;
          const c1 = Array.isArray(r) ? col(r[0]!) >>> 0 : at(r as R, 3), c2 = Array.isArray(r) ? col(r[1]!) >>> 0 : at(r as R, 2);
          L(x0 + i * 2, yy, c1); L(x0 + i * 2 + 1, yy, c2);
        }
        for (let i = 0; i < 3; i++) { L(x0 + 1 + i * 3, yy + 2, at(GOLD, 4)); L(x0 + 1 + i * 3, yy + 3, at(GOLD, 2)); L(x0 + 1 + i * 3, yy + 1, at(C, 2)); }
        break;
      }
      case 'badge': {
        const x0 = cx + 8, yy = y0 + 4;
        L(x0, yy, at(GOLD, 4)); L(x0 + 1, yy, at(GOLD, 3)); L(x0, yy + 1, at(GOLD, 3)); L(x0 + 1, yy + 1, at(GOLD, 1));
        break;
      }
      case 'pocket':
        for (let x = cx - 12; x < cx - 6; x++) { L(x, y0 + 6, at(T, 1)); L(x, y0 + 7, at(T, 3)); }
        break;
      case 'pens':
        for (let x = cx - 13; x < cx - 7; x++) L(x, y0 + 6, at(T, 1));
        L(cx - 12, y0 + 3, col('#2fb7d6') >>> 0); L(cx - 12, y0 + 4, col('#1a7f9e') >>> 0); L(cx - 12, y0 + 5, col('#1a7f9e') >>> 0);
        L(cx - 10, y0 + 4, at(C, 3)); L(cx - 10, y0 + 5, at(C, 2));
        break;
      case 'tie': {
        const Tc = C;
        for (let y = ny; y < PW; y++) { const w = y < ny + 2 ? 1 : 1 + (y - ny > 6 ? 1 : 0); for (let x = cx - w; x <= cx + w - 1; x++) any(x, y, at(Tc, x < cx ? 3 : 2)); }
        any(cx - 1, ny, at(Tc, 4)); any(cx, ny, at(Tc, 3));
        break;
      }
      case 'stripe':
        for (let x = b.x0; x <= b.x1; x++) for (let k = 0; k < 2; k++) L(x, y0 + 8 + k, at(C, x < cx ? 3 - k : 2 - k));
        break;
      case 'logo':
        for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if (i + j !== 0 && i + j !== 4) L(cx + 8 + i, y0 + 5 + j, at(C, i + j < 2 ? 4 : 2));
        break;
      case 'harness':
        for (const side of [-1, 1] as const) for (let y = y0 - 2; y < PW; y++) {
          const x = cx + side * (7 - Math.floor((y - y0) / 6));
          L(x, y, at(BLACK, side < 0 ? 4 : 3)); L(x + 1, y, at(BLACK, 2));
        }
        for (let x = cx - 6; x <= cx + 6; x++) { L(x, y0 + 7, at(BLACK, 3)); L(x, y0 + 8, at(BLACK, 2)); }
        L(cx - 1, y0 + 7, at(STEEL, 4)); L(cx, y0 + 7, at(STEEL, 3)); L(cx - 1, y0 + 8, at(STEEL, 2)); L(cx, y0 + 8, at(STEEL, 1));
        break;
      case 'sash':
        for (let y = y0 - 1; y < PW; y++) {
          const x = cx + 13 - Math.round((y - y0) * 1.4);
          for (let k = 0; k < 3; k++) L(x + k, y, at(s.belt ?? LEATHER, k === 0 ? 3 : k === 1 ? 2 : 1));
        }
        break;
      case 'plates':
        for (let x = b.x0 + 4; x <= b.x1 - 4; x++) { L(x, y0 + 4, at(T, 4)); L(x, y0 + 5, at(T, 3)); L(x, y0 + 11, at(T, 1)); }
        for (let y = y0 + 4; y < PW; y++) { L(cx - 9, y, at(T, 1)); L(cx + 8, y, at(T, 0)); }
        break;
      case 'panel': {
        const x0 = cx - 4, yy = y0 + 5;
        for (let j = 0; j < 5; j++) for (let i = 0; i < 9; i++) L(x0 + i, yy + j, at(STEEL, j === 0 ? 3 : i === 8 || j === 4 ? 0 : 1));
        L(x0 + 2, yy + 2, col('#8af3ff') >>> 0); L(x0 + 4, yy + 2, col('#ffcf6b') >>> 0); L(x0 + 6, yy + 2, col('#9bff8a') >>> 0);
        for (let i = 2; i < 7; i++) L(x0 + i, yy + 3, at(STEEL, 2));
        break;
      }
      case 'pouch': break;
    }
  }
  // shoulder patch (screen-left sleeve)
  if (s.patch) {
    const xc = Math.round(b.cx - (b.x1 - b.cx) * 0.86), yy = Math.round(b.top(xc)) + 5;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) L(xc - 1 + i, yy + j, at(s.patch, j === 0 ? 4 : 3 - (i >> 1)));
  }
  void h; void o;
}

// ---------------------------------------------------------------- hair

type Mask = (x: number, y: number) => boolean;
interface HairShape { back?: Mask; front: Mask; tex: 'straight' | 'curly' | 'coily' | 'braid' | 'buzz' | 'spiky' | 'none'; center: [number, number]; radius: number; crest?: Mask; bun?: Mask }

function hairShape(style: string, h: Head, seed: number): HairShape {
  const { cx, cy, rx, ry } = h;
  const face = (x: number): boolean => Math.abs(x + 0.5 - cx) < rx - 2.2;
  const top = cy - ry;
  const bump = (x: number, y: number, amp: number, freq: number): number => {
    const a = Math.atan2(y + 0.5 - (cy - 2), x + 0.5 - cx);
    return amp * Math.sin(a * freq + seed);
  };
  switch (style) {
    case 'buzz':
      return {
        front: (x, y) => inHead(h, x, y) && y < (face(x) ? top + 5 : cy - 2) || (ell(x, y, cx, cy - 0.5, rx + 0.7, ry + 0.7) && y < cy - 3 && !inHead(h, x, y)),
        tex: 'buzz', center: [cx, cy - 2], radius: rx + 2,
      };
    case 'bald':
      return { front: () => false, tex: 'none', center: [cx, cy], radius: rx };
    case 'curly':
      return {
        front: (x, y) => {
          const r = 1 + bump(x, y, 0.06, 9);
          if (!ell(x, y, cx, cy - 2.5, (rx + 3.5) * r, (ry + 3) * r)) return false;
          if (face(x)) return y < top + 6.5 + bump(x, y, 1.2, 13) + (x > cx ? 0.5 : 0);
          return y < cy + 2;
        },
        tex: 'curly', center: [cx - 1, cy - 4], radius: rx + 5,
      };
    case 'afro':
      return {
        front: (x, y) => {
          const r = 1 + bump(x, y, 0.035, 11);
          if (!ell(x, y, cx, cy - 4.5, (rx + 7) * r, (ry + 5.5) * r)) return false;
          if (face(x)) return y < top + 5.5 + Math.abs(x + 0.5 - cx) * 0.12;
          return y < cy + 3;
        },
        tex: 'coily', center: [cx - 2, cy - 7], radius: rx + 9,
      };
    case 'long':
      return {
        back: (x, y) => y > cy - 4 && y < 46 - Math.abs(x + 0.5 - cx) * 0.1 && Math.abs(x + 0.5 - cx) < rx + 3.5 - Math.max(0, y - 40) * 0.4,
        front: (x, y) => {
          if (!ell(x, y, cx, cy - 1, rx + 2.5, ry + 2.2) && !(y > cy && y < 43 && Math.abs(x + 0.5 - cx) < rx + 3 && Math.abs(x + 0.5 - cx) > rx - 2.5)) return false;
          if (face(x)) {
            const part = cx - 2;
            return y < top + 4 + Math.abs(x + 0.5 - part) * 0.65;
          }
          return y < 43 - (Math.abs(x + 0.5 - cx) > rx + 1.5 ? 3 : 0);
        },
        tex: 'straight', center: [cx - 2, cy - 3], radius: rx + 4,
      };
    case 'bun':
      return {
        bun: (x, y) => ell(x, y, cx + 1, top - 2, 5.5, 4.5),
        front: (x, y) => (ell(x, y, cx, cy - 0.5, rx + 1.2, ry + 1.2) && y < (face(x) ? top + 4.5 + Math.abs(x + 0.5 - cx) * 0.18 : cy - 1)),
        tex: 'straight', center: [cx - 1, cy - 4], radius: rx + 3,
      };
    case 'ponytail':
      return {
        back: (x, y) => ell(x, y, cx + rx + 0.5, cy + 6, 3.2, 10) && y > cy - 4,
        front: (x, y) => {
          if (!ell(x, y, cx, cy - 1, rx + 1.6, ry + 1.6)) return false;
          if (face(x)) return y < top + 4 + (x + 0.5 < cx - 2 ? 3 - (cx - 2 - x) * 0.25 : (x - cx) * 0.12);
          return y < cy - 1 + (x < cx ? 3 : 0);
        },
        tex: 'straight', center: [cx - 2, cy - 4], radius: rx + 3,
      };
    case 'mohawk':
      return {
        crest: (x, y) => {
          const d = Math.abs(x + 0.5 - cx);
          if (d > 3.4 || y >= top + 4) return false;
          // tapered fin with a spiky, back-swept top edge
          const yTop = top - 6 + d * 1.1 + (x + 0.5 < cx ? 0 : 1) + (((x * 7 + 3) % 3) === 0 ? 1 : 0);
          return y >= Math.max(1, yTop);
        },
        front: (x, y) => inHead(h, x, y) && !face(x) && y < cy - 3,
        tex: 'spiky', center: [cx - 1, cy - 8], radius: rx + 3,
      };
    case 'braids':
      return {
        back: (x, y) => y > cy - 2 && y < 47 && Math.abs(x + 0.5 - cx) < rx + 3.5 && Math.abs(x + 0.5 - cx) > 2,
        front: (x, y) => {
          const d = Math.abs(x + 0.5 - cx);
          if (ell(x, y, cx, cy - 0.5, rx + 1.4, ry + 1.4) && y < (face(x) ? top + 4.5 + d * 0.1 : cy)) return true;
          // braids falling over each shoulder (outside the face)
          return y >= cy && y < 45 && d > rx - 0.5 && d < rx + 3;
        },
        tex: 'braid', center: [cx - 1, cy - 3], radius: rx + 3,
      };
    case 'short':
    default:
      return {
        front: (x, y) => {
          if (!ell(x, y, cx, cy - 1.5, rx + 2, ry + 1.6)) return false;
          if (face(x)) return y < top + 6 + (x + 0.5 - cx) * 0.22 + (hash2(x, 0, seed) > 0.7 ? 1 : 0);
          return y < cy - 1;
        },
        tex: 'straight', center: [cx - 2, cy - 4], radius: rx + 3,
      };
  }
}

function hairColorAt(hs: HairShape, P: Pal, x: number, y: number, seed: number, layer: 'front' | 'back'): RGBA {
  const [hx, hy] = hs.center;
  const u = (x + 0.5 - hx) / hs.radius, v = (y + 0.5 - hy) / hs.radius;
  const z = Math.sqrt(Math.max(0.08, 1 - u * u - v * v));
  let t = (wrap(u, v, z) - 0.38) / 0.75;
  if (layer === 'back') t = t * 0.55 - 0.05;
  switch (hs.tex) {
    case 'straight': {
      // strands run from the crown outward: noise along the angle
      const a = Math.atan2(y + 0.5 - (hy - 6), x + 0.5 - hx);
      const n = valueNoise(a * 26, Math.hypot(x - hx, y - hy) * 0.35, seed, 1);
      t += (n - 0.5) * 0.32;
      break;
    }
    case 'curly': t += (fbm(x, y, seed, 3, 2) - 0.5) * 0.55; break;
    case 'spiky': t += (valueNoise(x * 1.6, y * 0.35, seed, 1) - 0.5) * 0.7 + (x + 0.5 < hx ? 0.15 : -0.05); break;
    case 'coily': t += (fbm(x, y, seed, 2, 2) - 0.5) * 0.45; break;
    case 'braid': {
      const k = ((y + ((x >> 1) & 1) * 2) % 4);
      t += (k === 0 ? 0.2 : k === 3 ? -0.2 : 0) + ((x & 1) ? -0.08 : 0.04);
      break;
    }
    default: break;
  }
  // sheen: a soft band across the upper-left of the volume
  const sheen = Math.abs(Math.hypot(x + 0.5 - (hx + 2), y + 0.5 - (hy + 4)) - hs.radius * 0.72);
  if (u < 0.2 && v < 0.1 && sheen < 1.0 && hs.tex !== 'coily' && layer === 'front') return at(P.hair, t > 0.5 ? 4 : 3);
  return shadeAt(P.hair, t, x, y, 1, 3, 0.02);
}

// ---------------------------------------------------------------- faces

interface FaceRows { eyeL: string[]; brow: number[]; mouth: string[] }

const EYES: Record<string, string[]> = {
  open: ['.LLLL', 'LwGiw', '.wIIw'],
  kid: ['.LLLL', 'LwGiw', '.wIIw', '..ww.'],
  wide: ['.LLLL', 'Lwwww', '.wGiw', '.wIIw'],
  narrow: ['.....', 'LLLLL', '.wGiw', '..II.'],
  happy: ['.....', '..LL.', '.L..L', '.....'],
  focus: ['.....', 'LLLLL', 'LwGiw', '.wII.'],
};

// brow height offsets, outer → inner (5 px)
const BROWS: Record<string, number[]> = {
  neutral: [1, 0, 0, 0, 0],
  warm: [1, 0, 0, 0, 1],
  stern: [-1, -1, 0, 1, 1],
  worried: [1, 1, 0, -1, -1],
  raised: [0, -1, -1, -1, 0],
};

// mouths, 8 wide, centred on cx (x0 = cx - 4). M lip line, t teeth, l lower-lip light, u upper lip, d dark mouth
const MOUTHS: Record<string, string[]> = {
  neutral: ['..uuuu..', '..MMMM..', '...ll...'],
  formal: ['..uuuu..', '.MMMMMM.', '...ll...'],
  warm: ['.......M', '.MMMMMM.', '..llll..'],
  smile: ['M......M', '.MMMMMM.', '..llll..'],
  grin: ['MuuuuuuM', 'MttttttM', '.MddddM.', '..llll..'],
  joy: ['.MuuuuM.', 'MttttttM', 'MddddddM', '.MddddM.', '..llll..'],
  stern: ['........', '.MMMMMM.', 'M......M', '...ll...'],
  smirk: ['.......M', '..MMMMM.', '...ll...'],
  worried: ['...MM...', '..M..M..', '...ll...'],
  excited: ['.MuuuuM.', 'MttttttM', '.MddddM.', '..llll..'],
};

interface ExprDef { eyes: keyof typeof EYES; brow: keyof typeof BROWS; mouth: keyof typeof MOUTHS; blush?: boolean }
const EXPR: Record<Expression, ExprDef> = {
  neutral: { eyes: 'open', brow: 'neutral', mouth: 'neutral' },
  warm: { eyes: 'open', brow: 'warm', mouth: 'warm', blush: true },
  smile: { eyes: 'open', brow: 'warm', mouth: 'smile', blush: true },
  grin: { eyes: 'open', brow: 'raised', mouth: 'grin', blush: true },
  stern: { eyes: 'narrow', brow: 'stern', mouth: 'stern' },
  formal: { eyes: 'open', brow: 'neutral', mouth: 'formal' },
  smirk: { eyes: 'focus', brow: 'raised', mouth: 'smirk' },
  worried: { eyes: 'wide', brow: 'worried', mouth: 'worried' },
  excited: { eyes: 'wide', brow: 'raised', mouth: 'excited', blush: true },
  joy: { eyes: 'happy', brow: 'warm', mouth: 'joy', blush: true },
  focused: { eyes: 'focus', brow: 'stern', mouth: 'neutral' },
};

function paintFace(img: Img, h: Head, P: Pal, t: BustTraits, o: CharacterOpts, seed: number): void {
  const ex = EXPR[t.expression ?? 'neutral'] ?? EXPR.neutral;
  const eyeKey = h.kid && ex.eyes === 'open' ? 'kid' : ex.eyes;
  const eye = EYES[eyeKey]!;
  const key = (right: boolean): Record<string, RGBA | undefined> => ({
    L: P.lid, w: P.sclera, G: col('#ffffff') >>> 0, i: P.irisDark, I: P.iris,
  });
  // eye sockets: soft shade above the eyes (brow ridge shadow)
  for (const side of [-1, 1]) {
    const exx = h.cx + side * h.eyeDX;
    for (let x = exx - 2; x <= exx + 2; x++) {
      const y = h.eyeY - 1;
      const c = getPixel(img, x, y);
      if (c === at(P.skin, 4) || c === at(P.skin, 5)) px(img, x, y, at(P.skin, 3));
    }
  }
  // eyes (screen-left eye stamped as authored, right eye mirrored so glints stay upper-left)
  const xL = h.cx - h.eyeDX - 3, xR = h.cx + h.eyeDX - 1;
  stampRows(img, eye, xL, h.eyeY - 1, key(false));
  // right eye: mirror the shape, keep the glint on the left of the iris
  const mir = eye.map((r) => r.split('').reverse().join('').replace(/iG/g, 'Gi'));
  stampRows(img, mir, xR, h.eyeY - 1, key(true));
  if (t.lashes) { px(img, xL - 1, h.eyeY - 1, P.lid); px(img, xR + 5, h.eyeY - 1, P.lid); }
  // lower-lid crease
  for (const x0 of [xL + 1, xR + 1]) for (let i = 0; i < 3; i++) {
    const y = h.eyeY + (eye.length >= 4 ? 3 : 2);
    const c = getPixel(img, x0 + i, y);
    if (c === at(P.skin, 4)) px(img, x0 + i, y, at(P.skin, 3));
  }

  // brows (hair colour, darker shade)
  const bro = BROWS[ex.brow]!;
  const browC = at(P.hair, (o.hairStyle === 'bald' ? 1 : 1)), browL = at(P.hair, 2);
  const thick = t.brows === 'thick' ? 2 : 1;
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 5; i++) {
      const xi = side < 0 ? h.cx - h.eyeDX - 3 + i : h.cx + h.eyeDX + 1 - i;
      const y = h.browY + bro[i]!;
      px(img, xi, y, i < 2 && side < 0 ? browL : browC);
      if (thick === 2 || (i > 0 && i < 4 && t.brows !== 'thin')) px(img, xi, y + 1, mix(browC, at(P.skin, 2), thick === 2 ? 0 : 0.45) >>> 0);
    }
  }

  // nose: bridge highlight on the lit (left) side, shadow right + under
  const nx = h.cx, ny = h.noseY;
  px(img, nx - 1, ny - 2, at(P.skin, 5));
  px(img, nx + 1, ny - 2, at(P.skin, 3));
  px(img, nx + 1, ny - 1, at(P.skin, 3));
  px(img, nx + 1, ny, at(P.skin, 2));
  px(img, nx, ny, at(P.skin, 5));
  px(img, nx - 1, ny + 1, at(P.skin, 2)); px(img, nx, ny + 1, at(P.skin, 2)); px(img, nx + 1, ny + 1, at(P.skin, 1));
  if (!h.kid) { px(img, nx - 2, ny + 1, at(P.skin, 3)); px(img, nx + 2, ny + 1, at(P.skin, 2)); }

  // mouth
  const m = MOUTHS[ex.mouth]!;
  stampRows(img, m, h.cx - 4, h.mouthY - 1, {
    M: mix(P.lip, at(P.skin, 0), 0.45) >>> 0, u: P.lip, l: mix(P.lip, at(P.skin, 4), 0.6) >>> 0, t: col('#f4f1ea') >>> 0, d: col('#4a1822') >>> 0,
  });
  // chin shadow under the lower lip
  for (let x = h.cx - 1; x <= h.cx + 1; x++) { const y = h.mouthY + m.length - 1; if (getPixel(img, x, y) === at(P.skin, 4)) px(img, x, y, at(P.skin, 3)); }

  // cheeks
  if (ex.blush || h.kid) for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const x = h.cx + side * (h.eyeDX + 1) + i - 1, y = h.eyeY + 4;
    if (inHead(h, x, y)) px(img, x, y, mix(getPixel(img, x, y), P.blush, 0.6) >>> 0);
  }
  if (t.freckles) for (const [dx, dy] of [[-7, 4], [-5, 5], [-6, 3], [-3, 4], [6, 4], [4, 5], [7, 3], [2, 4]] as const) {
    const x = h.cx + dx, y = h.eyeY + dy;
    px(img, x, y, mix(getPixel(img, x, y), at(P.skin, 1), 0.55) >>> 0);
  }
  if (t.wrinkles) {
    const c = mix(at(P.skin, 2), at(P.skin, 3), 0.4) >>> 0;
    for (const side of [-1, 1]) {
      px(img, h.cx + side * (h.eyeDX + 4), h.eyeY, c); px(img, h.cx + side * (h.eyeDX + 4), h.eyeY + 1, c);
      px(img, h.cx + side * 4 - (side > 0 ? 0 : 0), h.noseY + 1, c); px(img, h.cx + side * 4 + side, h.noseY + 2, c); px(img, h.cx + side * 5, h.noseY + 3, c);
    }
    for (let x = h.cx - 4; x <= h.cx + 3; x++) if (x !== h.cx) px(img, x, h.browY - 3, mix(getPixel(img, x, h.browY - 3), at(P.skin, 2), 0.5) >>> 0);
  }
  if (t.scar) for (let i = 0; i < 4; i++) px(img, h.cx + h.eyeDX + 3 - i, h.browY - 1 + i + (i > 1 ? 3 : 0), mix(at(P.skin, 5), '#ffd6d0', 0.3) >>> 0);
  if (t.smudge) for (const [dx, dy] of [[-8, 5], [-7, 5], [-7, 6], [-6, 6]] as const) px(img, h.cx + dx, h.eyeY + dy, mix(getPixel(img, h.cx + dx, h.eyeY + dy), '#2c2938', 0.45) >>> 0);
  void seed;
}

function paintBeard(img: Img, h: Head, P: Pal, seed: number): void {
  // full short beard following the jaw, moustache over the lip, mouth kept clear
  for (let y = h.noseY + 1; y < h.chinY + 3; y++) for (let x = h.cx - h.rx; x <= h.cx + h.rx; x++) {
    if (!inHead(h, x, y) && !inHead(h, x, y - 1)) continue;
    const dy = y - h.noseY;
    const d = Math.abs(x + 0.5 - h.cx);
    const onJaw = y > h.mouthY - 3 || d > h.rx - 3.5 - dy * 0.3;
    if (!onJaw) continue;
    // keep the lips readable
    if (y >= h.mouthY - 1 && y <= h.mouthY + 1 && d < 3.5) continue;
    if (y === h.mouthY - 2 && d < 4) { px(img, x, y, at(P.hair, x < h.cx ? 3 : 2)); continue; } // moustache
    const u = (x + 0.5 - h.cx) / h.rx, v = (y - h.cy) / h.ry;
    let tt = lit(u, v, 0.8) + (fbm(x, y, seed, 2, 2) - 0.5) * 0.35;
    if (y > h.chinY) tt -= 0.2;
    px(img, x, y, shadeAt(P.hair, tt, x, y, 1, 4, 0.05));
  }
}

function paintStubble(img: Img, h: Head, P: Pal): void {
  for (let y = h.mouthY - 2; y < h.chinY + 1; y++) for (let x = h.cx - h.rx; x <= h.cx + h.rx; x++) {
    if (!inHead(h, x, y)) continue;
    if (y >= h.mouthY - 1 && y <= h.mouthY + 1 && Math.abs(x + 0.5 - h.cx) < 4) continue;
    if (Math.abs(x + 0.5 - h.cx) < h.rx - 4 && y < h.mouthY + 2) continue;
    if (bayer(x, y, 4) < 0.45) px(img, x, y, mix(getPixel(img, x, y), at(P.hair, 1), 0.35) >>> 0);
  }
}

// ---------------------------------------------------------------- accessories & headwear

function paintGlasses(img: Img, h: Head, P: Pal): void {
  const fr = mix(at(BLACK, 3), at(P.hair, 1), 0.3) >>> 0;
  const glint = col('#e8fbff') >>> 0;
  for (const side of [-1, 1]) {
    const x0 = h.cx + side * h.eyeDX - 3, y0 = h.eyeY - 2;
    for (let i = 0; i < 7; i++) { px(img, x0 + i, y0, fr); px(img, x0 + i, y0 + 5, fr); }
    for (let j = 0; j < 6; j++) { px(img, x0, y0 + j, fr); px(img, x0 + 6, y0 + j, fr); }
    // lens tint + glint streak (upper-left)
    for (let j = 1; j < 5; j++) for (let i = 1; i < 6; i++) px(img, x0 + i, y0 + j, mix(getPixel(img, x0 + i, y0 + j), '#bfe8ff', 0.12) >>> 0);
    px(img, x0 + 1, y0 + 1, glint); px(img, x0 + 2, y0 + 1, glint);
  }
  px(img, h.cx, h.eyeY - 1, fr); px(img, h.cx - 1, h.eyeY - 1, fr);
  // temples to the ears
  for (let x = h.cx - h.rx; x < h.cx - h.eyeDX - 3; x++) px(img, x, h.eyeY - 1, fr);
  for (let x = h.cx + h.eyeDX + 4; x <= h.cx + h.rx; x++) px(img, x, h.eyeY - 1, fr);
}

function paintHeadset(img: Img, h: Head): void {
  const band = at(BLACK, 3), dark = at(BLACK, 1);
  // band over the head
  for (let x = h.cx - h.rx - 1; x <= h.cx + h.rx + 1; x++) {
    const u = (x + 0.5 - h.cx) / (h.rx + 1.6);
    const y = Math.round(h.cy - (h.ry + 1.6) * Math.sqrt(Math.max(0, 1 - u * u)) + 1);
    px(img, x, y, x < h.cx ? at(BLACK, 4) : band); px(img, x, y + 1, dark);
  }
  // ear cups
  for (const side of [-1, 1] as const) {
    const xc = side < 0 ? h.cx - h.rx - 1 : h.cx + h.rx - 1;
    for (let j = 0; j < 7; j++) for (let i = 0; i < 3; i++) px(img, xc + i, h.eyeY - 1 + j, at(BLACK, j === 0 ? 4 : i === (side < 0 ? 0 : 2) ? 3 : 2));
    px(img, xc + 1, h.eyeY + 2, col('#9bff8a') >>> 0);
  }
  // mic boom from the left cup to the mouth
  for (let i = 0; i < 9; i++) px(img, h.cx - h.rx + 1 + i, h.eyeY + 5 + Math.floor(i / 3), at(STEEL, 3));
  px(img, h.cx - h.rx + 10, h.mouthY, at(BLACK, 3)); px(img, h.cx - h.rx + 11, h.mouthY, at(BLACK, 2));
}

function paintVisorBand(img: Img, h: Head): void {
  // sci-fi eye visor: cyan glass band with a hot glint
  for (let x = h.cx - h.rx - 1; x <= h.cx + h.rx + 1; x++) for (let k = -2; k < 3; k++) {
    const y = h.eyeY + k;
    const u = (x + 0.5 - h.cx) / (h.rx + 2);
    const edge = k === -2 || k === 2;
    const c = edge ? at(BLACK, 2) : mix('#2fb7d6', '#c8f8ff', clamp(0.55 - u * 0.5 - k * 0.15)) >>> 0;
    px(img, x, y, c);
  }
  px(img, h.cx - 6, h.eyeY - 1, col('#ffffff') >>> 0); px(img, h.cx - 5, h.eyeY - 1, col('#ffffff') >>> 0); px(img, h.cx - 4, h.eyeY, col('#e8fbff') >>> 0);
}

function paintCap(img: Img, h: Head, o: CharacterOpts, P: Pal): void {
  const s = P.spec;
  const uniform = o.outfit === 'cadet' || o.outfit === 'dress_uniform' || o.outfit === 'officer';
  const C: R = uniform ? s.top : (hexOk(o.accentColor) ? lookFor({ ...o, outfit: 'kid', outfitColor: o.accentColor }).spec.top : s.top);
  const crownTop = h.cy - h.ry - (uniform ? 4 : 3);
  const brimY = h.browY - 2;
  for (let y = crownTop; y < brimY; y++) for (let x = h.cx - h.rx - 3; x <= h.cx + h.rx + 3; x++) {
    const w = uniform ? h.rx + 2.5 + (y - crownTop < 3 ? 1.5 : 0) : h.rx + 1.5 - Math.max(0, 3 - (y - crownTop)) * 1.2;
    if (Math.abs(x + 0.5 - h.cx) > w) continue;
    const u = (x + 0.5 - h.cx) / (h.rx + 3), v = (y - (crownTop + 6)) / 8;
    px(img, x, y, shadeAt(C, lit(u, v - 0.3, 0.8), x, y, 1, 4, 0.05));
  }
  if (uniform) {
    for (let x = h.cx - h.rx - 1; x <= h.cx + h.rx + 1; x++) { px(img, x, brimY - 3, at(GOLD, x < h.cx ? 4 : 3)); px(img, x, brimY - 2, at(GOLD, x < h.cx ? 2 : 1)); }
    // badge
    for (const [dx, dy, k] of [[0, -6, 4], [-1, -5, 3], [0, -5, 4], [1, -5, 3], [0, -4, 2]] as const) px(img, h.cx + dx, brimY + dy, at(GOLD, k));
  }
  // brim / visor
  const V: R = uniform ? BLACK : C;
  for (let x = h.cx - h.rx - 1; x <= h.cx + h.rx + 1; x++) {
    px(img, x, brimY - 1, at(V, x < h.cx ? 4 : 3)); px(img, x, brimY, at(V, 2)); px(img, x, brimY + 1, at(V, 1));
  }
  // shadow the forehead under the brim
  for (let x = h.cx - h.rx; x <= h.cx + h.rx; x++) for (let k = 2; k < 4; k++) {
    const y = brimY + k;
    const c = getPixel(img, x, y);
    if (P.skin.includes(c)) px(img, x, y, at(P.skin, Math.max(1, P.skin.indexOf(c) - 1)));
  }
}

function paintToque(img: Img, h: Head, P: Pal): void {
  const C = WHITE;
  const band0 = h.cy - h.ry + 2;
  // puffy top
  for (let y = 0; y < band0; y++) for (let x = h.cx - h.rx - 4; x <= h.cx + h.rx + 4; x++) {
    const puffs = [[-6, 5], [0, 3], [6, 5], [-3, 1], [3, 1]] as const;
    let inside = false;
    for (const [dx, dy] of puffs) if (ell(x, y, h.cx + dx, dy + 2, 6.5, 5.5)) inside = true;
    if (!inside) continue;
    const u = (x + 0.5 - h.cx) / 14, v = (y - 6) / 9;
    let tt = lit(u, v, 0.8);
    for (const [dx, dy] of puffs) if (ell(x, y, h.cx + dx, dy + 2, 6.5, 5.5)) tt += lit((x + 0.5 - h.cx - dx) / 6.5, (y + 0.5 - dy - 2) / 5.5, 0.6) * 0.15;
    px(img, x, y, shadeAt(C, tt, x, y, 1, 4, 0.04));
  }
  // band
  for (let y = band0; y < band0 + 5; y++) for (let x = h.cx - h.rx - 1; x <= h.cx + h.rx + 1; x++) {
    const u = (x + 0.5 - h.cx) / (h.rx + 2);
    px(img, x, y, shadeAt(C, lit(u, 0, 0.9) - (y === band0 ? 0.15 : 0), x, y, 1, 4, 0.04));
  }
  for (let x = h.cx - 6; x <= h.cx + 6; x += 4) for (let y = 3; y < band0; y++) if (opaque(img, x, y)) px(img, x, y, at(C, 2));
}

function paintGuardHelm(img: Img, h: Head, P: Pal): void {
  const C = P.spec.hatC ?? STEEL;
  const top = h.cy - h.ry - 3;
  for (let y = top; y < h.browY + 1; y++) for (let x = h.cx - h.rx - 3; x <= h.cx + h.rx + 3; x++) {
    if (!ell(x, y, h.cx, h.cy - 2, h.rx + 3, h.ry + 1.5)) continue;
    const u = (x + 0.5 - h.cx) / (h.rx + 3), v = (y + 0.5 - (h.cy - 2)) / (h.ry + 1.5);
    px(img, x, y, shadeAt(C, lit(u, v, Math.sqrt(Math.max(0.1, 1 - u * u - v * v))), x, y, 1, 4, 0.04));
  }
  // ridge + rim + amber visor strip
  for (let y = top + 1; y < h.browY - 3; y++) { px(img, h.cx - 1, y, at(C, 4)); px(img, h.cx, y, at(C, 2)); }
  for (let x = h.cx - h.rx - 2; x <= h.cx + h.rx + 2; x++) {
    px(img, x, h.browY - 1, at(AMBER_GLASS, x < h.cx ? 3 : 2)); px(img, x, h.browY, at(BLACK, 2));
  }
  for (let x = h.cx - 8; x < h.cx - 4; x++) px(img, x, h.browY - 1, at(AMBER_GLASS, 4));
  // chin strap
  for (const side of [-1, 1]) for (let y = h.browY; y < h.chinY - 2; y++) px(img, h.cx + side * (h.rx - (y > h.mouthY - 2 ? 2 : 0)), y, at(BLACK, 3));
}

function paintGoggles(img: Img, h: Head): void {
  const y0 = h.cy - h.ry + 3;
  for (let x = h.cx - h.rx - 1; x <= h.cx + h.rx + 1; x++) { px(img, x, y0 + 1, at(LEATHER, 2)); px(img, x, y0 + 2, at(LEATHER, 1)); }
  for (const side of [-1, 1]) {
    const xc = h.cx + side * 5;
    for (let y = y0 - 2; y < y0 + 5; y++) for (let x = xc - 4; x <= xc + 4; x++) {
      const d = Math.hypot(x + 0.5 - xc, (y + 0.5 - (y0 + 1.5)) * 1.2);
      if (d > 4.2) continue;
      const rim = d > 3;
      px(img, x, y, rim ? at(STEEL, x < xc ? 4 : 2) : shadeAt(AMBER_GLASS, 0.7 - (x - xc) * 0.08 - (y - y0) * 0.08, x, y, 1, 4, 0));
    }
    px(img, xc - 1, y0, col('#fff6dc') >>> 0); px(img, xc - 2, y0 + 1, col('#ffe7b0') >>> 0);
  }
}

/** Space helmet around the head: shell, paint stripe, visor glass over the face with glints. */
function paintSpaceHelmet(img: Img, h: Head, P: Pal): void {
  const cx = h.cx, cy = h.cy + 1, R0 = h.ry + 6;
  const paint = P.spec.hatC ?? P.spec.shoulderC ?? STEEL;
  const glassEdge = (x: number, y: number): boolean => ell(x, y, cx, cy + 1, h.rx + 3, h.ry + 2.5);
  for (let y = 0; y < PW; y++) for (let x = 0; x < PW; x++) {
    if (!ell(x, y, cx, cy, R0 - 1, R0) || y > 40) continue;
    const u = (x + 0.5 - cx) / R0, v = (y + 0.5 - cy) / R0;
    const z = Math.sqrt(Math.max(0.05, 1 - u * u - v * v));
    if (glassEdge(x, y)) {
      // visor: tint the face behind, darken toward the lower-right, reflections on the upper-left
      const base = opaque(img, x, y) ? getPixel(img, x, y) : at(GLASS, 1);
      let c = mix(base, at(GLASS, 2), 0.42 + clamp(u + v) * 0.25) >>> 0;
      const streak = (x + y) - (cx + cy - 14);
      if (streak > -1 && streak < 2 && u < -0.1 && v < 0.1) c = mix(c, '#ffffff', 0.75) >>> 0;
      if (streak > 3 && streak < 5 && u < -0.2 && v < 0) c = mix(c, '#c8f8ff', 0.45) >>> 0;
      px(img, x, y, c);
      continue;
    }
    const stripe = Math.abs(x + 0.5 - cx) < 2.2 && y < cy - h.ry;
    px(img, x, y, shadeAt(stripe ? paint : WHITE, lit(u, v, z), x, y, 1, 4, 0.05));
  }
  // visor rim
  for (let y = 0; y < PW; y++) for (let x = 0; x < PW; x++) {
    if (glassEdge(x, y)) continue;
    if (glassEdge(x + 1, y) || glassEdge(x - 1, y) || glassEdge(x, y + 1) || glassEdge(x, y - 1)) if (ell(x, y, cx, cy, R0 - 1, R0) && y <= 40) px(img, x, y, at(STEEL, 1));
  }
  // side lamp
  px(img, cx + R0 - 4, cy - 4, col('#8af3ff') >>> 0); px(img, cx + R0 - 4, cy - 3, col('#2fb7d6') >>> 0);
}

// ---------------------------------------------------------------- compose

export function bustImage(o: CharacterOpts, t: BustTraits = {}): PixelImage {
  const look = lookFor(o);
  const kid = look.kid || t.age === 'kid';
  const h = headFor(t, kid);
  const P = palFor(o, t);
  const seed = hashStr(characterKey2(o)) % 997;
  const fig = createImage(PW, PW);
  const body = bodyFor(o, h, P.spec);
  const style = o.outfit === 'suit_helmet' ? (o.hairStyle ?? 'short') : (o.hairStyle ?? 'short');
  const hs = hairShape(style, h, seed);
  const helmet = P.spec.hat === 'helmet';

  // back hair
  if (hs.back) for (let y = 0; y < PW; y++) for (let x = 0; x < PW; x++) if (hs.back(x, y)) px(fig, x, y, hairColorAt(hs, P, x, y, seed, 'back'));
  if (hs.bun) for (let y = 0; y < PW; y++) for (let x = 0; x < PW; x++) if (hs.bun(x, y)) {
    const u = (x + 0.5 - (h.cx + 1)) / 5.5, v = (y + 0.5 - (h.cy - h.ry - 2)) / 4.5;
    px(fig, x, y, shadeAt(P.hair, lit(u, v, Math.sqrt(Math.max(0.1, 1 - u * u - v * v))) + (valueNoise(x * 2, y, seed, 1) - 0.5) * 0.25, x, y, 1, 5, 0.04));
  }

  paintNeck(fig, h, body, P);
  paintTorso(fig, o, h, body, P);
  paintOutfit(fig, o, h, body, P);

  // ears
  for (const side of [-1, 1]) {
    const ex = h.cx + side * (h.rx + 0.5), ey = h.eyeY + 2;
    for (let y = ey - 3; y <= ey + 3; y++) for (let x = ex - 2; x <= ex + 2; x++) {
      if (!ell(x, y, ex, ey, 2.2, 3.4)) continue;
      const tt = lit(side * 0.6 + (x + 0.5 - ex) / 3, (y + 0.5 - ey) / 4, 0.7) * 0.85;
      px(fig, x, y, shadeAt(P.skin, tt, x, y, 1, 4, 0.05));
    }
    px(fig, ex + side * 0.5, ey, at(P.skin, 2)); px(fig, ex + side * 0.5, ey + 1, at(P.skin, 2));
  }

  // head
  for (let y = 0; y < PW; y++) for (let x = 0; x < PW; x++) {
    if (!inHead(h, x, y)) continue;
    const [nx, ny, nz] = headNormal(h, x, y);
    let tt = (wrap(nx, ny, nz) - 0.25) / 0.8;
    if (y > h.noseY && Math.abs(x + 0.5 - h.cx) < h.rx - 3) tt = Math.max(tt, 0.42);
    if (y > h.mouthY + 2 && x + 0.5 > h.cx) tt -= 0.05;
    px(fig, x, y, shadeAt(P.skin, tt, x, y, 1, 5, 0));
  }
  // jaw line: the neck just under the jaw falls into deep shadow (separates chin from neck)
  for (let x = 0; x < PW; x++) {
    let last = -1;
    for (let y = h.cy; y < PW; y++) if (inHead(h, x, y)) last = y;
    if (last > 0 && opaque(fig, x, last + 1) && P.skin.includes(getPixel(fig, x, last + 1))) {
      px(fig, x, last + 1, at(P.skin, 2));
    }
  }
  if (o.hairStyle === 'bald') { for (const [dx, dy] of [[-5, -9], [-4, -9], [-6, -8], [-5, -8], [-3, -10]] as const) px(fig, h.cx + dx, h.cy + dy, at(P.skin, 5)); }

  paintFace(fig, h, P, t, o, seed);
  if (o.accessory === 'beard') paintBeard(fig, h, P, seed);
  if (t.stubble) paintStubble(fig, h, P);

  // front hair (crest / buzz stipple / fringe)
  if (!helmet) {
    const drawFront = (m: Mask): void => {
      for (let y = 0; y < PW; y++) for (let x = 0; x < PW; x++) {
        if (!m(x, y)) continue;
        if (hs.tex === 'buzz' && inHead(h, x, y)) {
          const base = getPixel(fig, x, y);
          px(fig, x, y, bayer(x, y, 4) < 0.72 ? hairColorAt(hs, P, x, y, seed, 'front') : mix(base, at(P.hair, 1), 0.5) >>> 0);
          continue;
        }
        px(fig, x, y, hairColorAt(hs, P, x, y, seed, 'front'));
      }
    };
    drawFront(hs.front);
    if (hs.crest) drawFront(hs.crest);
    if (o.hairStyle === 'mohawk') {
      // shaved sides: stipple stubble over the skull above the ears
      for (let y = 0; y < h.cy - 2; y++) for (let x = 0; x < PW; x++) {
        if (!inHead(h, x, y) || Math.abs(x + 0.5 - h.cx) < 3.5 || Math.abs(x + 0.5 - h.cx) < h.rx - 2.5 && y > h.cy - h.ry + 4) continue;
        if (bayer(x, y, 4) < 0.4) px(fig, x, y, mix(getPixel(fig, x, y), at(P.hair, 1), 0.4) >>> 0);
      }
    }
    if (o.hairStyle === 'braids') {
      // beads at the braid ends
      for (const side of [-1, 1]) { const x = h.cx + side * (h.rx + 1); px(fig, x, 44, at(GOLD, 4)); px(fig, x - side, 44, at(GOLD, 3)); px(fig, x, 45, at(GOLD, 2)); }
    }
    // fringe shadow on the forehead
    for (let x = 0; x < PW; x++) for (let y = 1; y < h.eyeY; y++) {
      const c = getPixel(fig, x, y);
      const above = getPixel(fig, x, y - 1);
      if (P.skin.includes(c) && P.hair.includes(above)) {
        px(fig, x, y, at(P.skin, Math.max(1, P.skin.indexOf(c) - 2)));
        const c2 = getPixel(fig, x, y + 1);
        if (P.skin.includes(c2)) px(fig, x, y + 1, at(P.skin, Math.max(1, P.skin.indexOf(c2) - 1)));
      }
    }
  }

  // accessories
  if (!helmet) {
    if (o.accessory === 'glasses') paintGlasses(fig, h, P);
    if (o.accessory === 'visor') paintVisorBand(fig, h);
    if (o.accessory === 'headset') paintHeadset(fig, h);
    if (t.earrings) for (const side of [-1, 1]) { const x = Math.round(h.cx + side * (h.rx + 0.5)); px(fig, x, h.eyeY + 6, col(hexOk(t.earrings) ?? '#f2c766') >>> 0); px(fig, x, h.eyeY + 7, mix(hexOk(t.earrings) ?? '#f2c766', '#000', 0.4) >>> 0); }
    if (t.stylus) { for (let i = 0; i < 7; i++) px(fig, h.cx + h.rx - 2 + i, h.eyeY - 2 - Math.floor(i / 2), i < 5 ? col('#ffb85c') >>> 0 : at(STEEL, 4)); }
    if (!t.noHat) {
      if (P.spec.hat === 'toque') paintToque(fig, h, P);
      else if (P.spec.hat === 'guard') paintGuardHelm(fig, h, P);
      else if (P.spec.hat === 'goggles' && o.accessory !== 'cap') paintGoggles(fig, h);
    }
    if (o.accessory === 'cap' && P.spec.hat !== 'toque' && P.spec.hat !== 'guard') paintCap(fig, h, o, P);
  } else {
    paintSpaceHelmet(fig, h, P);
  }

  // outline (selout: softer on lit edges), then composite on the shared background
  const ramps = new RampSet([P.skin, P.hair, P.spec.top, P.spec.sleeve, P.spec.pants, STEEL, WHITE, BLACK, GOLD, GLASS, AMBER_GLASS, LEATHER,
    ...[P.spec.under, P.spec.trim, P.spec.collarC, P.spec.shoulderC, P.spec.chestC, P.spec.patch, P.spec.hatC, P.spec.belt].filter((r): r is R => !!r)]);
  const out = autoOutline(fig, { ramps, selective: true, selectiveSteps: 2 });
  // keep the bottom edge open (the bust continues below the frame)
  for (let x = 0; x < PW; x++) if (!opaque(fig, x, PW - 1) && opaque(out, x, PW - 1) && opaque(fig, x, PW - 2)) setPixel(out, x, PW - 1, getPixel(fig, x, PW - 2));
  rimLight(out, fig, t.rim);
  const bg = background(t.glow ?? o.accentColor ?? o.outfitColor);
  blit(bg, out, 0, 0);
  return bg;
}

/** Cool back-light on the right-facing edges (opposite the key light), 1 px inside the outline. */
function rimLight(out: Img, fig: Img, rim: string | undefined): void {
  const rc = hexOk(rim) ?? '#9fe8ff';
  const marks: [number, number][] = [];
  for (let y = 0; y < PW - 1; y++) for (let x = 1; x < PW - 1; x++) {
    if (!opaque(fig, x, y)) continue;
    if (!opaque(fig, x + 1, y) && opaque(fig, x - 1, y) && !opaque(fig, x + 1, y - 1) ) marks.push([x, y]);
  }
  for (const [x, y] of marks) if (y < 40) setPixel(out, x, y, mix(getPixel(out, x, y), rc, 0.28) >>> 0);
}

function characterKey2(o: CharacterOpts): string {
  return `${o.skin}|${o.hairStyle}|${o.hairColor}|${o.outfit}|${o.outfitColor ?? ''}|${o.accentColor ?? ''}|${o.build ?? ''}|${o.accessory ?? ''}`;
}
