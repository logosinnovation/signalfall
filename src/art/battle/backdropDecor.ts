// Backdrop decor: far silhouettes, sky features, ground dressing. Everything is low contrast so 3x robots stay readable.
import type { PixelImage } from '../../contracts/art';
import { type Color, alpha, col, fbm, getPixel, hash2, mix, plot } from '../lib/index';
import { type Spec, horizonY } from './backdropSpecs';

import { drawSpecial } from './backdropSpecial';

export { drawSpecial };

/** Blend colour c over the existing pixel with strength t. */
export function blend(img: PixelImage, x: number, y: number, c: Color, t: number): void {
  x = Math.floor(x); y = Math.floor(y);
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return;
  const o = getPixel(img, x, y);
  plot(img, x, y, alpha(o) ? mix(o, c, t) : col(c));
}
const sk = (s: Spec): Color => s.sky[s.sky.length - 1]!;

function silhouette(img: PixelImage, s: Spec, seed: number, amp: number, col0: Color, kind: string, cell: number): void {
  const hy = horizonY(img.h);
  for (let x = 0; x < img.w; x++) {
    const n = fbm(x, 3, seed, cell, 3);
    let hgt: number;
    switch (kind) {
      case 'peaks': hgt = (1 - Math.abs(n * 2 - 1)) * amp * 1.2; break;
      case 'mesa': hgt = Math.round(n * 4) * (amp / 4) + amp * 0.2; break;
      case 'dunes': hgt = (Math.sin(x / cell + seed) * 0.5 + 0.5) * amp * 0.55 + n * amp * 0.3; break;
      case 'waves': hgt = (Math.sin(x / 5 + seed) * 0.5 + 0.5) * 2 + n * amp * 0.3; break;
      case 'trees': hgt = amp * 0.45 + fbm(x, 9, seed, 4, 2) * amp * 0.6; break;
      case 'stacks': hgt = hash2(Math.floor(x / 9), 1, seed) > 0.62 && x % 9 > 1 && x % 9 < 6 ? amp * (0.6 + hash2(Math.floor(x / 9), 2, seed) * 0.8) : n * amp * 0.25; break;
      case 'crystals': hgt = Math.max(n * amp * 0.3, spike(x, seed, amp * 1.3, 14)); break;
      case 'spires': hgt = Math.max(n * amp * 0.2, spike(x, seed, amp * 1.6, 22)); break;
      default: hgt = n * amp;
    }
    const top = hy - Math.max(1, Math.round(hgt));
    for (let y = top; y < hy; y++) blend(img, x, y, col0, y === top ? 0.5 : 0.92);
    if (top < hy - 1) blend(img, x, top, '#ffffff', 0.1);
  }
}
function spike(x: number, seed: number, amp: number, period: number): number {
  const k = Math.floor(x / period), cx = k * period + period * (0.3 + hash2(k, 5, seed) * 0.4);
  const half = 2 + hash2(k, 6, seed) * 4, h = amp * (0.35 + hash2(k, 7, seed) * 0.65);
  return Math.max(0, h * (1 - Math.abs(x - cx) / half));
}

export function drawFar(img: PixelImage, s: Spec, seed: number): void {
  if (s.farKind === 'none') return;
  const amp = img.h * 0.15;
  if (s.farKind === 'clouds') {
    for (let k = 0; k < 7; k++) {
      const cx = hash2(k, 1, seed) * img.w, w = 22 + hash2(k, 2, seed) * 30, y = horizonY(img.h) - 3 - hash2(k, 3, seed) * 9;
      for (let x = -w; x <= w; x++) for (let j = 0; j < 4; j++) if (Math.abs(x) < w * (1 - j * 0.22)) blend(img, cx + x, y - j, '#fff0e0', j === 3 ? 0.4 : 0.22);
    }
    return;
  }
  const back = mix(s.far, sk(s), 0.55);
  if (!['waves', 'stacks', 'trees'].includes(s.farKind)) silhouette(img, s, seed + 5, amp * 1.35, back, s.farKind, 26);
  silhouette(img, s, seed, amp, s.far, s.farKind, s.farKind === 'trees' ? 6 : 22);
}

export function drawSkyDecor(img: PixelImage, s: Spec, seed: number): void {
  const w = img.w, hy = horizonY(img.h), ac = s.accent;
  const stars = (n: number, t: number): void => {
    for (let i = 0; i < n; i++) {
      const x = hash2(i, 1, seed) * w, y = hash2(i, 2, seed) * hy * 0.8;
      blend(img, x, y, ac, t * (0.5 + hash2(i, 3, seed) * 0.8));
    }
  };
  const disc = (cx: number, cy: number, r: number, c: Color, t: number): void => {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) blend(img, cx + x, cy + y, c, t);
  };
  switch (s.skyKind) {
    case 'sun': case 'haze': {
      const cx = w * 0.72, cy = hy * 0.34, r = Math.round(hy * 0.12);
      for (let k = 3; k >= 1; k--) disc(cx, cy, r + k * 5, ac, 0.07);
      disc(cx, cy, r, ac, 0.85);
      break;
    }
    case 'clouds':
      for (let i = 0; i < 6; i++) {
        const cx = hash2(i, 4, seed) * w, cy = hy * (0.15 + hash2(i, 5, seed) * 0.45), cw = 14 + hash2(i, 6, seed) * 20;
        for (let x = -cw; x < cw; x++) for (let j = 0; j < 3; j++) if (Math.abs(x) < cw * (1 - j * 0.3)) blend(img, cx + x, cy - j, j === 0 ? '#c8d8ec' : '#ffffff', 0.4 - j * 0.04);
      }
      disc(w * 0.78, hy * 0.25, 7, ac, 0.8);
      break;
    case 'stars': stars(70, 0.9); break;
    case 'ring': {
      stars(40, 0.7);
      const cx = w * 0.76, cy = hy * 0.3, r = Math.round(hy * 0.14);
      disc(cx, cy, r, '#8a7aa8', 0.8); disc(cx - 2, cy - 2, r - 3, '#b8a8d0', 0.5);
      for (let x = -r * 2; x <= r * 2; x++) { const y = Math.round(Math.sqrt(Math.max(0, 1 - (x / (r * 2)) ** 2)) * r * 0.35); blend(img, cx + x, cy + y, ac, 0.55); }
      break;
    }
    case 'bands':
      for (let y = 0; y < hy; y++) if (fbm(3, y, seed, 5, 2) > 0.52) for (let x = 0; x < w; x++) blend(img, x, y, ac, 0.07 + fbm(x, y, seed, 16, 2) * 0.1);
      break;
    case 'aurora':
      for (let x = 0; x < w; x++) {
        const y0 = hy * 0.22 + Math.sin(x / 17 + seed) * 7 + Math.sin(x / 7) * 2;
        for (let j = 0; j < 14; j++) blend(img, x, y0 + j, ac, 0.34 * (1 - j / 14));
      }
      stars(26, 0.6);
      break;
    case 'embers':
      for (let i = 0; i < 46; i++) blend(img, hash2(i, 1, seed) * w, hash2(i, 2, seed) * hy, ac, 0.5 + hash2(i, 3, seed) * 0.4);
      break;
    case 'blast': {
      const cx = w * 0.5, cy = hy + 2;
      for (let y = 0; y < hy; y++) for (let x = 0; x < w; x++) {
        const d = Math.hypot((x - cx) * 0.8, (y - cy) * 1.4), a = Math.atan2(y - cy, x - cx);
        const ray = Math.sin(a * 11 + seed) > 0.4 ? 0.12 : 0;
        if (d < 34) blend(img, x, y, ac, 0.8 - d / 60); else if (d < 120) blend(img, x, y, ac, (0.2 + ray) * (1 - d / 120));
      }
      break;
    }
    default: break;
  }
}

export function drawGroundDecor(img: PixelImage, s: Spec, seed: number): void {
  const w = img.w, h = img.h, hy = horizonY(h), n = Math.round((w * (h - hy)) / 55), g = s.ground;
  const lo = g[0]!, hi = g[2]!, ac = s.accent;
  for (let i = 0; i < n; i++) {
    const x = Math.floor(hash2(i, 1, seed) * w), y = hy + 3 + Math.floor(hash2(i, 2, seed) * (h - hy - 4)), r = hash2(i, 3, seed);
    const sc = 0.5 + (y - hy) / (h - hy);
    switch (s.groundKind) {
      case 'grass': blend(img, x, y, lo, 0.5); blend(img, x, y - 1, hi, 0.4); if (r > 0.5) blend(img, x + 1, y - 2, hi, 0.4); break;
      case 'pebbles': blend(img, x, y, hi, 0.4); blend(img, x + 1, y, hi, 0.3); blend(img, x, y + 1, lo, 0.5); blend(img, x + 1, y + 1, lo, 0.4); break;
      case 'ripples': for (let k = 0; k < 3 + sc * 3; k++) blend(img, x + k, y, hi, 0.28); break;
      case 'ice': for (let k = 0; k < 5; k++) blend(img, x + k, y - (k >> 1), '#ffffff', 0.28); break;
      case 'lava': if (r > 0.6) for (let k = 0; k < 6; k++) blend(img, x + k, y + (k & 1), ac, 0.5); else blend(img, x, y, lo, 0.4); break;
      case 'shards': blend(img, x, y, ac, 0.5); blend(img, x, y - 1, ac, 0.35); blend(img, x + 1, y, lo, 0.4); break;
      case 'puddles': for (let k = -3; k <= 3; k++) blend(img, x + k, y, ac, 0.17); blend(img, x - 1, y, '#ffffff', 0.2); break;
      case 'ash': blend(img, x, y, hi, 0.3); break;
      case 'deck': for (let k = 0; k < 7; k++) blend(img, x + k, y, '#ffffff', 0.12); break;
      default: break;
    }
  }
}
