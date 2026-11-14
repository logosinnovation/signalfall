// Special backdrops: ship cruiser interior, holographic training grid, nova and cantor accents.
import type { PixelImage } from '../../contracts/art';
import { type Color, fbm, hash2, mix, plot, rect } from '../lib/index';
import { type Spec, horizonY } from './backdropSpecs';

function blend(img: PixelImage, x: number, y: number, c: Color, t: number): void {
  x = Math.floor(x); y = Math.floor(y);
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return;
  const o = img.data.subarray((y * img.w + x) * 4, (y * img.w + x) * 4 + 4);
  const base = ((o[0]! << 24) | (o[1]! << 16) | (o[2]! << 8) | o[3]!) >>> 0;
  plot(img, x, y, mix(base, c, t));
}

function ship(img: PixelImage, s: Spec, seed: number): void {
  const w = img.w, hy = horizonY(img.h), ac = s.accent;
  for (let x = 0; x < w; x++) for (let y = 0; y < hy; y++) {
    if (x % 56 === 0) blend(img, x, y, '#06091a', 0.55);
    else if (x % 56 === 1) blend(img, x, y, '#6a82b8', 0.18);
    if (y === hy - 7 || y === hy - 14) blend(img, x, y, '#06091a', 0.35);
    else if (y === hy - 6) blend(img, x, y, '#8aa0d0', 0.16);
  }
  for (let x = 0; x < w; x++) { blend(img, x, 3, ac, 0.55); blend(img, x, 4, ac, 0.2); blend(img, x, 2, '#06091a', 0.5); }
  const wx = Math.round(w * 0.5), ww = Math.round(w * 0.3), wy = Math.round(hy * 0.2), wh = Math.round(hy * 0.45);
  rect(img, wx - 2, wy - 2, ww + 4, wh + 4, '#3a4a72');
  rect(img, wx - 2, wy - 2, ww + 4, 1, '#8aa0d0');
  rect(img, wx, wy, ww, wh, '#04061a');
  for (let i = 0; i < 40; i++) blend(img, wx + hash2(i, 1, seed) * ww, wy + hash2(i, 2, seed) * wh, '#ffffff', 0.4 + hash2(i, 3, seed) * 0.5);
  for (let y = 0; y < wh; y++) for (let x = 0; x < ww; x++) if (fbm(x, y, seed, 12, 3) > 0.62) blend(img, wx + x, wy + y, '#6a3aa8', 0.25);
  rect(img, wx + ww / 2, wy, 2, wh, '#3a4a72');
  const cx = w / 2;
  for (let y = hy + 1; y < img.h; y++) {
    const d = (y - hy) / (img.h - hy);
    if (Math.floor((y - hy) * (0.6 + d * 0.9)) % 5 === 0) blend(img, 0, y, '#06091a', 0);
    for (let x = 0; x < w; x++) {
      const r = (x - cx) / (24 + d * 120);
      if (Math.abs(r - Math.round(r)) * (24 + d * 120) < 0.9) blend(img, x, y, '#06091a', 0.45);
      else if (Math.floor((y - hy) * (0.6 + d * 0.9)) % 5 === 0) blend(img, x, y, '#06091a', 0.3);
    }
  }
  for (let x = 0; x < w; x++) { blend(img, x, hy + 1, '#aab8e0', 0.22); if ((x >> 3) % 2 === 0) { blend(img, x, hy + 2, '#e8c040', 0.42); blend(img, x, hy + 3, '#e8c040', 0.3); } }
}

function sim(img: PixelImage, s: Spec): void {
  const w = img.w, h = img.h, hy = horizonY(h), ac = s.accent, cx = w / 2;
  for (let y = 0; y < hy; y += 3) for (let x = 0; x < w; x++) blend(img, x, y, ac, 0.05);
  for (let x = 0; x < w; x += 24) for (let y = 0; y < hy; y++) blend(img, x, y, ac, 0.07 * (y / hy));
  for (let y = hy + 1; y < h; y++) {
    const d = (y - hy) / (h - hy);
    const row = Math.floor(12 / (0.15 + d * 1.1));
    if (row !== Math.floor(12 / (0.15 + (y - 1 - hy) / (h - hy) * 1.1))) for (let x = 0; x < w; x++) blend(img, x, y, ac, 0.16 + d * 0.1);
    for (let x = 0; x < w; x++) {
      const r = (x - cx) / (18 + d * 150);
      if (Math.abs(r - Math.round(r)) * (18 + d * 150) < 0.8) blend(img, x, y, ac, 0.3 + d * 0.15);
    }
  }
  for (let x = 0; x < w; x++) { blend(img, x, hy, ac, 0.8); blend(img, x, hy - 1, ac, 0.3); }
}

function nova(img: PixelImage, s: Spec, seed: number): void {
  const w = img.w, h = img.h, hy = horizonY(h);
  for (let y = hy; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot((x - w * 0.5) * 0.5, (y - hy) * 1.2);
    if (d < 40) blend(img, x, y, s.accent, 0.3 * (1 - d / 40));
  }
  for (let i = 0; i < 18; i++) { const x = hash2(i, 1, seed) * w, y = hy + 4 + hash2(i, 2, seed) * (h - hy - 6); for (let k = 0; k < 5; k++) blend(img, x + k, y + (k >> 1), '#ffb23a', 0.35); }
}

function cantor(img: PixelImage, s: Spec): void {
  const w = img.w, hy = horizonY(img.h), cx = w * 0.5, cy = hy * 0.42;
  for (let y = 0; y < hy; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot(x - cx, (y - cy) * 1.3);
    if (Math.abs((d % 14) - 7) < 0.7 && d < 80) blend(img, x, y, s.accent, 0.22 * (1 - d / 90));
  }
  for (let y = 0; y < hy; y++) { blend(img, cx, y, s.accent, 0.18); blend(img, cx + 1, y, s.accent, 0.08); }
}

export function drawSpecial(img: PixelImage, id: string, s: Spec, seed: number): void {
  if (id === 'ship') ship(img, s, seed);
  else if (id === 'sim') sim(img, s);
  else if (id === 'nova') nova(img, s, seed);
  else if (id === 'cantor') cantor(img, s);
}
