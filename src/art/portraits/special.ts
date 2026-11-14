// Non-human portraits: CORA (ship computer interface face), the Warden (ancient Seeder machine
// eye) and an unknown caller (static silhouette for broken comms). Same 48×48 frame and
// deep-navy glass background family as the human busts.

import type { PixelImage } from '../../contracts/art';
import { bayer, clamp01, col, createImage, fbm, getPixel, hash2, mix, setPixel, valueNoise, type RGBA } from './util';

const N = 48;
const px = (img: PixelImage, x: number, y: number, c: RGBA): void => setPixel(img, x, y, c);

function glassBg(top: string, bottom: string): PixelImage {
  const img = createImage(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const t = y / (N - 1);
    let c = mix(top, bottom, t);
    const v = Math.hypot((x - 24) / 30, (y - 22) / 30);
    c = mix(c, '#05060c', clamp01(v - 0.45) * 0.8);
    if (y % 3 === 1) c = mix(c, '#05060c', 0.2);
    px(img, x, y, c >>> 0);
  }
  return img;
}

/** CORA: a rounded console screen; two arc "eyes" and a speech waveform for a mouth. */
export function coraPortrait(): PixelImage {
  const img = glassBg('#10203a', '#0a1022');
  const C = ['#0e4560', '#1a7f9e', '#2fb7d6', '#6fe6ff', '#c8f8ff'].map((h) => col(h) >>> 0);
  const frame = ['#2c3142', '#4c556b', '#7a849c', '#a9b4c9'].map((h) => col(h) >>> 0);
  // bezel (lit top-left) and screen
  const x0 = 6, y0 = 7, w = 36, h = 32, r = 5;
  const inRound = (x: number, y: number, ox: number, oy: number, ww: number, hh: number, rr: number): boolean => {
    const cx = Math.min(Math.max(x, ox + rr), ox + ww - 1 - rr), cy = Math.min(Math.max(y, oy + rr), oy + hh - 1 - rr);
    return Math.hypot(x - cx, y - cy) <= rr;
  };
  for (let y = y0 - 2; y < y0 + h + 2; y++) for (let x = x0 - 2; x < x0 + w + 2; x++) {
    if (!inRound(x, y, x0 - 2, y0 - 2, w + 4, h + 4, r + 2)) continue;
    const lit = (x - x0) + (y - y0) < 10 ? 3 : (x > x0 + w - 2 || y > y0 + h - 2) ? 0 : 1;
    px(img, x, y, frame[lit]!);
  }
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    if (!inRound(x, y, x0, y0, w, h, r)) continue;
    // screen: deep teal with a soft centre bloom and scanlines
    const d = Math.hypot((x - 24) / 20, (y - 23) / 18);
    let c = mix('#04141f', '#0b3a4d', clamp01(1 - d) * 0.9);
    if (y % 2 === 0) c = mix(c, '#020a10', 0.25);
    px(img, x, y, c >>> 0);
  }
  // grid dots
  for (let y = y0 + 3; y < y0 + h - 2; y += 4) for (let x = x0 + 3; x < x0 + w - 2; x += 4) px(img, x, y, mix(getPixel(img, x, y), C[1]!, 0.5) >>> 0);
  // eyes: friendly arcs (dry humour: the right one a touch raised)
  const arc = (cx: number, cy: number, lift: number): void => {
    for (let i = -4; i <= 4; i++) {
      const y = Math.round(cy - Math.sqrt(Math.max(0, 16 - i * i)) * 0.6) - lift;
      px(img, cx + i, y, C[4]!);
      px(img, cx + i, y + 1, C[3]!);
      px(img, cx + i, y + 2, mix(C[2]!, getPixel(img, cx + i, y + 2), 0.5) >>> 0);
    }
  };
  arc(17, 20, 0);
  arc(31, 20, 1);
  // waveform mouth
  const amp = [0, 1, 2, 4, 6, 4, 7, 5, 3, 6, 8, 5, 2, 4, 6, 3, 1, 2, 0];
  for (let i = 0; i < amp.length; i++) {
    const x = 15 + i, a = Math.round(amp[i]! * 0.5);
    for (let y = 31 - a; y <= 31 + a; y++) px(img, x, y, y === 31 ? C[4]! : C[3]!);
    if (a > 0) { px(img, x, 31 - a - 1, C[1]!); px(img, x, 31 + a + 1, C[1]!); }
  }
  // status pips on the bezel
  px(img, 10, y0 + h, col('#9bff8a') >>> 0); px(img, 13, y0 + h, col('#ffcf6b') >>> 0); px(img, 16, y0 + h, C[3]!);
  // glass glint
  for (let i = 0; i < 6; i++) px(img, x0 + 2 + i, y0 + 1 + (i >> 1), mix(getPixel(img, x0 + 2 + i, y0 + 1 + (i >> 1)), '#ffffff', 0.35) >>> 0);
  return img;
}

/** The Warden: an ancient Seeder eye set in carved, weathered bronze-black stone. */
export function wardenPortrait(): PixelImage {
  const img = glassBg('#140c26', '#07050f');
  const stone = ['#0c0a14', '#1a1626', '#2b2438', '#40364e', '#5a4c63'].map((h) => col(h) >>> 0);
  const bronze = ['#2a1a10', '#5a3a1e', '#8a6230', '#c49a52', '#ecd08a'].map((h) => col(h) >>> 0);
  const iris = ['#2a0a3a', '#5a1a7a', '#9a3ad0', '#d27aff', '#ffe0ff'].map((h) => col(h) >>> 0);
  const cx = 24, cy = 24;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
    const d = Math.hypot(dx, dy * 1.15);
    const a = Math.atan2(dy, dx);
    if (d < 22) {
      // carved housing: radial segments with grooves, lit upper-left
      const seg = Math.floor(((a + Math.PI) / (2 * Math.PI)) * 12);
      const groove = Math.abs(((a + Math.PI) / (2 * Math.PI)) * 12 - seg - 0.5) > 0.43;
      const lit = clamp01(0.5 - (dx + dy) / 44 + (fbm(x, y, 31, 3, 2) - 0.5) * 0.4);
      let k = Math.floor(lit * 4.99);
      if (groove || Math.abs(d - 17) < 0.7) k = Math.max(0, k - 2);
      let c = stone[k]!;
      // bronze inlay ring
      if (d > 14.5 && d < 16.2) c = bronze[Math.min(4, Math.max(1, Math.floor(lit * 4.5)))]!;
      // glyph notches on the ring
      if (d > 18 && d < 20 && seg % 3 === 0 && !groove) c = bronze[Math.floor(lit * 3) + 1]!;
      px(img, x, y, c);
    }
    if (d < 13) {
      // sclera: dark glassy lens
      let c = mix('#0a0612', '#2a1a3a', clamp01(1 - d / 13));
      if (d < 9.5) {
        // iris: radial fibres
        const fib = valueNoise(a * 9, d * 0.7, 7, 1);
        const t = clamp01(0.25 + (1 - d / 9.5) * 0.6 + (fib - 0.5) * 0.5);
        c = iris[Math.floor(t * 4.99)]!;
      }
      // vertical slit pupil with a hot core
      if (Math.abs(dx) < 1.6 - Math.abs(dy) * 0.05 && Math.abs(dy) < 8) c = col('#05020a') >>> 0;
      if (Math.abs(dx) < 0.6 && Math.abs(dy) < 3) c = col('#ffcf6b') >>> 0;
      px(img, x, y, c >>> 0);
    }
  }
  // lens glints
  for (const [x, y] of [[18, 17], [19, 17], [18, 18], [29, 30]] as const) px(img, x, y, col('#ffffff') >>> 0);
  // a faint violet halo bleeding into the dark
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.hypot(x + 0.5 - cx, (y + 0.5 - cy) * 1.15);
    if (d > 22 && d < 26 && bayer(x, y, 4) < (26 - d) / 6) px(img, x, y, mix(getPixel(img, x, y), '#6a3fb5', 0.45) >>> 0);
  }
  return img;
}

/** Unknown caller: a head-and-shoulders silhouette dissolving into static, with tear lines. */
export function unknownPortrait(): PixelImage {
  const img = createImage(N, N);
  const inFig = (x: number, y: number): boolean => {
    const head = Math.hypot((x + 0.5 - 24) / 9.5, (y + 0.5 - 21) / 11.5) <= 1;
    const neck = Math.abs(x + 0.5 - 24) < 5 && y > 28 && y < 40;
    const sh = y > 36 + Math.abs(x + 0.5 - 24) * 0.3 - (Math.abs(x - 24) > 18 ? 0 : 0) && Math.abs(x + 0.5 - 24) < 22;
    return head || neck || sh;
  };
  for (let y = 0; y < N; y++) {
    const tear = hash2(0, y, 91) > 0.86 ? Math.floor((hash2(1, y, 92) - 0.5) * 6) : 0;
    const band = Math.floor(y / 2) % 7 === 3;
    for (let x = 0; x < N; x++) {
      const sx = x - tear;
      const n = hash2(x, y, 13);
      let c: RGBA;
      if (inFig(sx, y)) {
        c = mix('#07080f', '#1c2033', n * 0.6) >>> 0;
      } else {
        const g = 0.18 + n * 0.5 + (band ? 0.15 : 0);
        c = mix('#1a1d2c', '#9aa0b8', g * g) >>> 0;
      }
      if (band && n > 0.7) c = mix(c, '#ffffff', 0.25) >>> 0;
      // chroma fringe at the tear
      if (tear !== 0 && (x === 24 + tear * 3 || x === 10 - tear)) c = mix(c, tear > 0 ? '#ff4fd8' : '#6fe6ff', 0.5) >>> 0;
      setPixel(img, x, y, c);
    }
  }
  // a dim question of eyes in the dark
  setPixel(img, 20, 22, col('#3a4058') >>> 0); setPixel(img, 28, 22, col('#3a4058') >>> 0);
  return img;
}
