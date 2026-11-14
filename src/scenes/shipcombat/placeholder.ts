// Stand-in ship sprites, used only while the real `ship_*` art (src/art/ships) is missing. Simple code-drawn
// hulls facing right, 1-px dark outline, light from the upper left, glowing windows and engines.

import type { PixelImage, SpriteSheet } from '../../contracts/art';

interface Look {
  w: number;
  h: number;
  base: [string, string, string, string]; // dark .. light
  accent: string;
  glow: string;
  /** Hull half-height profile (u: 0 tail .. 1 nose) as a fraction of h/2. */
  profile: (u: number) => number;
  fins: number;
  windows: number;
}

const LOOKS: Record<string, Look> = {
  ship_player: { w: 72, h: 40, base: ['#2a3550', '#5b6378', '#a9b4c9', '#d6dde9'], accent: '#ff8a3d', glow: '#6fe6ff',
    profile: (u) => (u < 0.1 ? 0.55 : u > 0.8 ? 0.55 * Math.sqrt(Math.max(0, (1 - u) / 0.2)) + 0.05 : 0.62 + 0.08 * Math.sin(u * 6)), fins: 2, windows: 4 },
  ship_hushed_drone: { w: 48, h: 28, base: ['#2b2b38', '#5b5b6b', '#8d8a9c', '#b6b3c2'], accent: '#c2187f', glow: '#ff4fd8',
    profile: (u) => 0.75 * Math.sin(Math.PI * Math.min(1, u * 1.05)) + 0.15, fins: 1, windows: 1 },
  ship_hushed_picket: { w: 56, h: 32, base: ['#2b2b38', '#5b5b6b', '#8d8a9c', '#b6b3c2'], accent: '#c2187f', glow: '#ff4fd8',
    profile: (u) => (u > 0.7 ? 0.8 * (1 - (u - 0.7) / 0.3) + 0.12 : 0.55 + 0.25 * u), fins: 2, windows: 2 },
  ship_raider_corvette: { w: 72, h: 36, base: ['#3a1a14', '#7a3b22', '#b9673a', '#e09a5c'], accent: '#ff5a5f', glow: '#ffb85c',
    profile: (u) => (u > 0.75 ? 0.7 * (1 - (u - 0.75) / 0.25) + 0.1 : 0.45 + 0.3 * Math.abs(Math.sin(u * 9))), fins: 2, windows: 2 },
  ship_raider_gunship: { w: 88, h: 44, base: ['#3a1a14', '#6b2e22', '#a5523a', '#d98a5c'], accent: '#ff5a5f', glow: '#ffb85c',
    profile: (u) => (u > 0.8 ? 0.85 * (1 - (u - 0.8) / 0.2) + 0.1 : 0.7 + 0.1 * Math.sin(u * 14)), fins: 3, windows: 3 },
  ship_seeder_sentinel: { w: 80, h: 48, base: ['#163248', '#2f6f8a', '#7fc4d6', '#d8f6ff'], accent: '#6fe6ff', glow: '#c8f8ff',
    profile: (u) => 0.9 * Math.pow(Math.sin(Math.PI * u), 0.6) + 0.05, fins: 2, windows: 3 },
  ship_warden_ark: { w: 128, h: 72, base: ['#141c34', '#2c3f6b', '#6f88c0', '#c8d8ff'], accent: '#9c6bff', glow: '#c8f8ff',
    profile: (u) => (u < 0.08 ? 0.6 : 0.95 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.95 + 0.04)), 0.45)), fins: 4, windows: 6 },
};

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function img(w: number, h: number): PixelImage {
  return { w, h, data: new Uint8ClampedArray(w * h * 4) };
}

function put(p: PixelImage, x: number, y: number, c: string): void {
  if (x < 0 || y < 0 || x >= p.w || y >= p.h) return;
  const [r, g, b] = hex(c);
  const i = (y * p.w + x) * 4;
  p.data[i] = r;
  p.data[i + 1] = g;
  p.data[i + 2] = b;
  p.data[i + 3] = 255;
}

function filled(p: PixelImage, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= p.w || y >= p.h) return false;
  return p.data[(y * p.w + x) * 4 + 3] > 0;
}

const cache = new Map<string, SpriteSheet>();

/** Placeholder sheet for a ship sprite id (unknown ids get the drone look). */
export function placeholderShip(id: string): SpriteSheet {
  const hit = cache.get(id);
  if (hit) return hit;
  const L = LOOKS[id] ?? LOOKS.ship_hushed_drone;
  const { w, h } = L;
  const body = img(w, h);
  const glow = img(w, h);
  const cy = (h - 1) / 2;
  // hull
  for (let x = 2; x < w - 1; x++) {
    const u = (x - 2) / (w - 3);
    const hh = Math.max(1, L.profile(u) * (h / 2 - 3));
    for (let y = Math.ceil(cy - hh); y <= Math.floor(cy + hh); y++) {
      const v = (y - (cy - hh)) / Math.max(1, 2 * hh); // 0 top .. 1 bottom
      const shade = v < 0.18 ? 3 : v < 0.55 ? 2 : v < 0.85 ? 1 : 0;
      put(body, x, y, L.base[shade]);
    }
  }
  // fins (top and bottom), toward the tail
  for (let f = 0; f < L.fins; f++) {
    const fx = 4 + Math.round((f * (w * 0.5)) / Math.max(1, L.fins));
    const len = Math.round(h * 0.18);
    for (let k = 0; k < len; k++) {
      for (let t = 0; t < 6 - Math.floor(k / 2); t++) {
        const top = Math.round(cy - L.profile((fx + t) / w) * (h / 2 - 3)) - k;
        const bot = Math.round(cy + L.profile((fx + t) / w) * (h / 2 - 3)) + k;
        put(body, fx + t + k, top, L.base[2]);
        put(body, fx + t + k, bot, L.base[0]);
      }
    }
  }
  // accent stripe
  for (let x = 6; x < w - 8; x++) if (filled(body, x, Math.round(cy))) put(body, x, Math.round(cy), L.accent);
  // panel lines
  for (let x = 10; x < w - 10; x += 9) for (let y = 0; y < h; y++) if (filled(body, x, y) && filled(body, x, y - 1) && filled(body, x, y + 1) && y !== Math.round(cy)) put(body, x, y, L.base[1]);
  // windows (emissive)
  for (let i = 0; i < L.windows; i++) {
    const wx = Math.round(w * 0.45 + (i * w * 0.4) / Math.max(1, L.windows)) - 2;
    const wy = Math.round(cy - h * 0.14);
    for (let dx = 0; dx < 2; dx++) {
      if (!filled(body, wx + dx, wy)) continue;
      put(body, wx + dx, wy, L.glow);
      put(glow, wx + dx, wy, L.glow);
    }
  }
  // engine glow at the tail
  for (let y = Math.round(cy - h * 0.12); y <= Math.round(cy + h * 0.12); y++) {
    for (let x = 0; x < 3; x++) {
      put(body, x, y, L.glow);
      put(glow, x, y, L.glow);
    }
  }
  // outline: darkest shade around every filled pixel
  const out = img(w, h);
  out.data.set(body.data);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (filled(body, x, y)) continue;
      if (filled(body, x - 1, y) || filled(body, x + 1, y) || filled(body, x, y - 1) || filled(body, x, y + 1)) put(out, x, y, L.base[0]);
    }
  const sheet: SpriteSheet = { id, image: out, frameW: w, frameH: h, anims: { idle_down: { frames: [0], fps: 1 } }, emissive: glow };
  cache.set(id, sheet);
  return sheet;
}
