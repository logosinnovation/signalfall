// Sky bodies and backdrops: Earth, Moon, Sun, a ringed planet, nebulae, a star tile, Halcyon from orbit.
// All far-billboard sprites: no outline, anchored at their centre, self-lit ones carry an emissive mask.

import type { SpriteSheet } from '../../contracts/art';
import { PAL, createImage, setPixel, hash2, fbm, lambert, bayer, rampIndex, mix, type Color } from '../lib/index';
import { prop, type Img } from '../env/kit';

// ---------------------------------------------------------------- 3D value noise on a sphere

const sm = (t: number): number => t * t * (3 - 2 * t);
function n3(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = sm(x - ix), fy = sm(y - iy), fz = sm(z - iz);
  const h = (a: number, b: number, c: number): number => hash2(a + c * 977, b + c * 131, seed);
  const l = (a: number, b: number, t: number): number => a + (b - a) * t;
  return l(
    l(l(h(ix, iy, iz), h(ix + 1, iy, iz), fx), l(h(ix, iy + 1, iz), h(ix + 1, iy + 1, iz), fx), fy),
    l(l(h(ix, iy, iz + 1), h(ix + 1, iy, iz + 1), fx), l(h(ix, iy + 1, iz + 1), h(ix + 1, iy + 1, iz + 1), fx), fy), fz);
}
function f3(x: number, y: number, z: number, seed: number, oct: number): number {
  let s = 0, a = 1, nrm = 0, k = 1;
  for (let i = 0; i < oct; i++) { s += n3(x * k, y * k, z * k, seed + i * 31) * a; nrm += a; a *= 0.5; k *= 2; }
  return s / nrm;
}

const LIGHT: readonly [number, number, number] = (() => { const v = [-0.62, -0.5, 0.6]; const l = Math.hypot(...(v as [number, number, number])); return [v[0]! / l, v[1]! / l, v[2]! / l] as const; })();

interface PlanetOpts {
  size: number;
  seed: number;
  ocean: readonly Color[];
  landA: readonly Color[];
  landB: readonly Color[];
  cloud: readonly Color[];
  landT: number;
  cloudT: number;
  yaw: number;
  scale: number;
  atmo: Color;
  cities: boolean;
  dry: number;
}

function planet(o: PlanetOpts): { img: Img; em: Img } {
  const S = o.size, img = createImage(S, S), em = createImage(S, S);
  const R = S / 2 - 1, c = (S - 1) / 2;
  const ca = Math.cos(o.yaw), sa = Math.sin(o.yaw);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (x - c) / R, dy = (y - c) / R, d2 = dx * dx + dy * dy;
    if (d2 > 1) continue;
    const nz = Math.sqrt(1 - d2);
    // rotate the surface point about the vertical axis so a chosen face looks at the viewer
    const px = dx * ca + nz * sa, pz = -dx * sa + nz * ca, py = dy;
    const sc = o.scale;
    const elev = f3(px * sc + 5, py * sc + 5, pz * sc + 5, o.seed, 5);
    const polar = Math.abs(py) > 0.84 + (f3(px * 4, 0, pz * 4, o.seed + 3, 2) - 0.5) * 0.12;
    const isLand = elev > o.landT || polar;
    // cloud decks are stretched into bands along the latitude
    const cl = f3(px * sc * 1.5 + 20, py * sc * 2.6 + 20, pz * sc * 1.5 + 20, o.seed + 9, 4);
    const isCloud = cl > o.cloudT;
    const lit = lambert(dx, dy, nz, LIGHT);
    const t = Math.max(0, Math.min(1, (lit - 0.1) / 0.56));
    let ramp: readonly Color[];
    if (isCloud) ramp = o.cloud;
    else if (polar) ramp = o.cloud;
    else if (isLand) ramp = f3(px * 3 + 40, py * 3, pz * 3, o.seed + 5, 3) > o.dry ? o.landB : o.landA;
    else ramp = o.ocean;
    // terminator: dark side keeps the first two shades; dither across the band edge
    const i = rampIndex(t * 0.98 + (isLand && !isCloud ? (elev - o.landT) * 0.25 : 0), ramp.length, x, y, 0.32);
    let color: Color = ramp[i]!;
    // thin atmosphere on the lit limb
    if (d2 > 0.9 && lit > 0.12 && !isCloud) color = mix(color, o.atmo, d2 > 0.96 ? 0.65 : 0.3);
    setPixel(img, x, y, color);
    // city lights spread across the dark side of the land
    if (o.cities && isLand && !isCloud && !polar && lit < 0.16 && hash2(x, y, o.seed + 77) > 0.86 && fbm(x, y, o.seed, 4, 2) > 0.5) {
      setPixel(img, x, y, '#ffcf6a'); setPixel(em, x, y, '#ffb040');
    }
  }
  return { img, em };
}

const EARTH_OCEAN = ['#050e26', '#0b2457', '#13408f', '#2262c4', '#3f8ae0', '#7cb8f0'] as const;
const EARTH_LAND_A = ['#0c2012', '#1b3f21', '#2f6a2d', '#4f9238', '#82b552', '#b0d078'] as const;
const EARTH_LAND_B = ['#2a1d12', '#54381f', '#8a6430', '#b8913f', '#d9b865', '#efd896'] as const;
const CLOUDS = ['#2a3254', '#586487', '#98a8c8', '#d0dcf0', '#f2f7fd', '#ffffff'] as const;
const HAL_OCEAN = ['#04161f', '#0a3a4c', '#125c78', '#1c82a0', '#3aa8be', '#78d0d8'] as const;
const HAL_LAND_A = ['#0e2810', '#1f4d22', '#36802c', '#5fb34a', '#8fd664', '#c2ec92'] as const;
const HAL_LAND_B = ['#3a2a10', '#6a4a1a', '#a87a28', '#d4a63a', '#ecc864', '#f8e49c'] as const;
const HAL_CLOUD = ['#2c3a3a', '#5e7872', '#a0bcb0', '#d6eadb', '#f2fbf2', '#ffffff'] as const;

function earth(id: string, size: number, seed: number): SpriteSheet {
  return prop(id, size, size, (c) => {
    const p = planet({ size, seed, ocean: EARTH_OCEAN, landA: EARTH_LAND_A, landB: EARTH_LAND_B, cloud: CLOUDS, landT: 0.55, cloudT: 0.6, yaw: 0.5, scale: size > 48 ? 2.2 : 2.0, atmo: '#9ad8ff', cities: size > 48, dry: 0.6 });
    c.img.data.set(p.img.data); c.em.data.set(p.em.data);
  }, { outline: 'none', anchorX: size / 2, anchorY: size / 2 });
}

function halcyon(): SpriteSheet {
  return prop('sky_halcyon', 80, 80, (c) => {
    const p = planet({ size: 80, seed: 303, ocean: HAL_OCEAN, landA: HAL_LAND_A, landB: HAL_LAND_B, cloud: HAL_CLOUD, landT: 0.46, cloudT: 0.72, yaw: 2.1, scale: 2.1, atmo: '#b8f0d0', cities: false, dry: 0.64 });
    c.img.data.set(p.img.data); c.em.data.set(p.em.data);
  }, { outline: 'none', anchorX: 40, anchorY: 40 });
}

// ---------------------------------------------------------------- moon

function moon(): SpriteSheet {
  return prop('sky_moon', 64, 64, ({ img }) => {
    const S = 64, R = 31, c = 31.5;
    const REG = PAL.regolith;
    const craters: { x: number; y: number; r: number }[] = [];
    for (let k = 0; k < 16; k++) craters.push({ x: c + (hash2(k, 1, 12) - 0.5) * 48, y: c + (hash2(k, 2, 12) - 0.5) * 48, r: 1.5 + hash2(k, 3, 12) * 3.6 });
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = (x - c) / R, dy = (y - c) / R, d2 = dx * dx + dy * dy;
      if (d2 > 1) continue;
      const nz = Math.sqrt(1 - d2);
      let lit = lambert(dx, dy, nz, LIGHT);
      // maria: broad dark seas
      const m = f3(dx * 1.8 + 7, dy * 1.8 + 7, nz * 1.8 + 7, 41, 4);
      let v = Math.max(0, lit - 0.04) * 5.8 - (m < 0.5 ? 0.8 + (0.5 - m) * 4 : 0);
      v += (f3(dx * 6, dy * 6, nz * 6, 8, 3) - 0.5) * 0.6;
      for (const k of craters) {
        const ox = x - k.x, oy = y - k.y, dd = Math.hypot(ox, oy);
        if (dd < k.r * 0.8) v -= 0.55 + (ox + oy > 0 ? -0.2 : 0.25) * 0 - (ox + oy > 0.3 * k.r ? 0.45 : 0);
        else if (dd < k.r + 0.9 && ox + oy < 0) v += 0.85; // lit rim up-left
      }
      const i = rampIndex((v + 0.1) / 5.0, 6, x, y, 0.4);
      setPixel(img, x, y, REG[i]!);
    }
  }, { outline: 'none', anchorX: 32, anchorY: 32 });
}

// ---------------------------------------------------------------- sun

function sun(): SpriteSheet {
  return prop('sky_sun', 96, 96, ({ img, em }) => {
    const S = 96, c = 47.5;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = x - c, dy = y - c, d = Math.hypot(dx, dy) / 47.5;
      if (d > 1) continue;
      // streaks along the axes and diagonals
      const ang = Math.atan2(dy, dx);
      const spike = Math.pow(Math.abs(Math.cos(ang * 2)), 120) * 0.035 * (1 - d);
      const inten = Math.pow(1 - d, 2.2) * 0.72 + spike;
      let colr: string | undefined;
      if (d < 0.11) colr = '#fffdf0';
      else if (d < 0.16) colr = '#fff3c0';
      else {
        const t = inten * 1.0;
        const b = bayer(x, y, 8);
        if (t > 0.26 && t * 1.25 > b + 0.3) colr = '#ffe08a';
        else if (t > 0.1 && t * 2.0 > b + 0.12) colr = '#ffb85c';
        else if (t > 0.035 && t * 3.2 > b) colr = '#d9822b';
        else if (t > 0.012 && t * 8 > b + 0.05) colr = '#8a4b12';
      }
      if (colr) { setPixel(img, x, y, colr); setPixel(em, x, y, colr); }
    }
  }, { outline: 'none', anchorX: 48, anchorY: 48 });
}

// ---------------------------------------------------------------- ringed planet

function ringed(): SpriteSheet {
  return prop('sky_ringed_planet', 112, 72, ({ img }) => {
    const W = 112, H = 72, cx = 55.5, cy = 36, R = 21;
    const tilt = (-17 * Math.PI) / 180, ct = Math.cos(tilt), st = Math.sin(tilt);
    const PEACH = ['#3a2244', '#6a3a58', '#a86468', '#d98f78', '#f2b890', '#ffe0b8'] as const;
    const VIO = ['#1e1240', '#3a2468', '#5e3f9a', '#8a66c8', '#b8a0e8', '#e2d6ff'] as const;
    const ringAt = (x: number, y: number): { e: number; front: boolean } => {
      const u = ((x - cx) * ct + (y - cy) * st) / 51, v = (-(x - cx) * st + (y - cy) * ct) / 12.5;
      return { e: Math.hypot(u, v), front: v > 0 };
    };
    const ringColor = (e: number, x: number, y: number): string | undefined => {
      if (e < 0.6 || e > 1.0) return undefined;
      if (e > 0.82 && e < 0.865) return undefined; // gap
      const band = e < 0.7 ? 1 : e < 0.82 ? 3 : e < 0.93 ? 2 : 1;
      const hshift = hash2(Math.floor(e * 40), 3, 5) > 0.7 ? 1 : 0;
      const r = ['#5a3f6a', '#8a6a86', '#c0a098', '#e8cdb4', '#fbe9d0'];
      return r[Math.max(0, Math.min(4, band + hshift - (x + y) % 2 * 0))]!;
    };
    // back half of the ring
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const { e, front } = ringAt(x, y); if (front) continue; const rc = ringColor(e, x, y); if (rc) setPixel(img, x, y, rc); }
    // planet: banded gas giant lit from the upper left
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = (x - cx) / R, dy = (y - cy) / R, d2 = dx * dx + dy * dy;
      if (d2 > 1) continue;
      const nz = Math.sqrt(1 - d2);
      const lit = lambert(dx, dy, nz, LIGHT);
      const lat = dy + (fbm(x * 0.5, y * 0.5, 77, 6, 3) - 0.5) * 0.22;
      const band = Math.sin(lat * 11 + Math.sin(dx * 3 + lat * 5) * 0.5);
      const ramp = band > 0.15 ? PEACH : VIO;
      const i = rampIndex(lit * 1.05 + (band > 0.15 ? 0.04 : 0) + (Math.abs(band) < 0.12 ? 0.08 : 0), 6, x, y, 0.5);
      setPixel(img, x, y, ramp[i]!);
    }
    // front half of the ring crosses the disc; its shadow darkens the planet just behind
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const { e, front } = ringAt(x, y); if (!front) continue; const rc = ringColor(e, x, y); if (rc) setPixel(img, x, y, rc); }
  }, { outline: 'none', anchorX: 56, anchorY: 36 });
}

// ---------------------------------------------------------------- nebulae and stars

function nebula(id: string, seed: number, ramp: readonly Color[], accent: readonly Color[]): SpriteSheet {
  return prop(id, 128, 96, ({ img, em }) => {
    const W = 128, H = 96;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const nx = (x / W - 0.5) * 2, ny = (y / H - 0.5) * 2;
      // warped fractal cloud with a soft elliptical envelope so the sprite edge never shows
      const wx = x + (fbm(x, y, seed + 1, 20, 3) - 0.5) * 26, wy = y + (fbm(x, y, seed + 2, 20, 3) - 0.5) * 26;
      let d = fbm(wx, wy, seed, 40, 4);
      d *= Math.max(0, 1 - Math.pow(Math.hypot(nx * 0.95, ny * 1.05), 2.2));
      const prob = Math.max(0, Math.min(1, (d - 0.14) * 2.8));
      if (prob <= bayer(x, y, 8)) continue;
      const tone = fbm(x, y, seed + 7, 36, 2);
      const set = tone > 0.55 ? accent : ramp;
      const i = rampIndex(d * 1.6 - 0.15, set.length, x, y, 0.5);
      setPixel(img, x, y, set[i]!);
      setPixel(em, x, y, set[Math.max(0, i - 1)]!);
    }
    // a few bright embedded stars
    for (let k = 0; k < 7; k++) { const x = Math.floor(hash2(k, 1, seed) * 100) + 14, y = Math.floor(hash2(k, 2, seed) * 70) + 12; if (img.data[(y * W + x) * 4 + 3]! > 0) { setPixel(img, x, y, '#ffffff'); setPixel(em, x, y, '#ffffff'); } }
  }, { outline: 'none', anchorX: 64, anchorY: 48 });
}

function starsTile(): SpriteSheet {
  return prop('sky_stars_tile', 64, 64, ({ img, em }) => {
    const S = 64;
    const put = (x: number, y: number, c: string): void => { const px = ((x % S) + S) % S, py = ((y % S) + S) % S; setPixel(img, px, py, c); setPixel(em, px, py, c); };
    const tints = ['#ffffff', '#cfe0ff', '#fff0d0', '#b8c8ff', '#ffd8b0'];
    for (let k = 0; k < 46; k++) {
      const x = Math.floor(hash2(k, 1, 90) * S), y = Math.floor(hash2(k, 2, 90) * S);
      const r = hash2(k, 3, 90);
      const t = tints[Math.floor(hash2(k, 4, 90) * tints.length)]!;
      put(x, y, r > 0.82 ? '#ffffff' : r > 0.5 ? t : '#8a96c8');
      if (r > 0.93) { put(x - 1, y, '#8a96c8'); put(x + 1, y, '#8a96c8'); put(x, y - 1, '#8a96c8'); put(x, y + 1, '#8a96c8'); }
    }
  }, { outline: 'none', anchorX: 32, anchorY: 32 });
}

export function installSky(define: (id: string, f: () => SpriteSheet) => void): void {
  define('sky_earth', () => earth('sky_earth', 96, 21));
  define('sky_earth_small', () => earth('sky_earth_small', 32, 21));
  define('sky_moon', moon);
  define('sky_sun', sun);
  define('sky_ringed_planet', ringed);
  define('sky_nebula_a', () => nebula('sky_nebula_a', 501, [PAL.violet[0]!, '#2c1a58', PAL.violet[1]!, '#55328f', PAL.violet[2]!], ['#4a0f48', '#7a1768', PAL.magenta[2]!, '#d23a9c', PAL.magenta[3]!]));
  define('sky_nebula_b', () => nebula('sky_nebula_b', 777, ['#071c38', '#0b3050', PAL.cyan[0]!, '#145a7c', PAL.cyan[1]!], ['#0a2a5a', '#17408a', '#2a62c0', '#4a8ae0', '#7cb4f4']));
  define('sky_stars_tile', starsTile);
  define('sky_halcyon', halcyon);
}

