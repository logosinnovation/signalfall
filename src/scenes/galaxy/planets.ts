// Procedural pixel planet icons for the galaxy map, by biome and size (cached canvases). Deterministic: the look of
// a world's icon comes from its biome and seed only. Also the little map glyphs (lighthouse, ship marker, eye).

import type { Biome } from '../../contracts/gameplay';
import { BIOME_PALETTE } from '@/game/ext/space';

const cache = new Map<string, HTMLCanvasElement>();

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function h2(x: number, y: number, s: number): number {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * A planet disc d px across (odd sizes look best). `variant` picks surface detail; `dim` greys it out (unscanned).
 * Gas giants of d >= 9 get a ring, so the canvas is wider than d: draw it centred.
 */
export function planetIcon(biome: Biome, d: number, variant = 0, dim = false): HTMLCanvasElement {
  const key = `${biome}|${d}|${variant % 4}|${dim ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const ring = biome === 'gas' && d >= 9;
  const pad = ring ? Math.round(d * 0.35) : 0;
  const c = canvas(d + pad * 2, d);
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(c.width, c.height);
  const [L, B, D] = BIOME_PALETTE[biome].map(hex) as [number, number, number][];
  const r = d / 2;
  const sv = variant % 4;
  const put = (x: number, y: number, col: [number, number, number], a = 255) => {
    if (x < 0 || y < 0 || x >= c.width || y >= c.height) return;
    const o = (y * c.width + x) * 4;
    let cc = col;
    if (dim) {
      const l = cc[0] * 0.3 + cc[1] * 0.59 + cc[2] * 0.11;
      cc = mix([l, l, l], [70, 78, 100], 0.55);
    }
    img.data[o] = cc[0];
    img.data[o + 1] = cc[1];
    img.data[o + 2] = cc[2];
    img.data[o + 3] = a;
  };
  // ring behind
  const ringCol: [number, number, number] = mix(L, [255, 255, 255], 0.2);
  const ringPts: { x: number; y: number; front: boolean }[] = [];
  if (ring) {
    for (let k = 0; k < 64; k++) {
      const a = (k / 64) * Math.PI * 2;
      const x = Math.round(c.width / 2 - 0.5 + Math.cos(a) * (r + pad * 0.9));
      const y = Math.round(r - 0.5 + Math.sin(a) * (r * 0.28) + Math.cos(a) * r * 0.12);
      ringPts.push({ x, y, front: Math.sin(a) > 0 });
    }
    for (const p of ringPts) if (!p.front) put(p.x, p.y, mix(ringCol, D, 0.4));
  }
  for (let y = 0; y < d; y++) {
    for (let x = 0; x < d; x++) {
      const dx = x + 0.5 - r, dy = y + 0.5 - r;
      const rr = Math.sqrt(dx * dx + dy * dy) / r;
      if (rr > 1) continue;
      const nx = dx / r, ny = dy / r;
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      // light from the upper left
      const lit = Math.max(0, -nx * 0.55 - ny * 0.55 + nz * 0.62);
      let base: [number, number, number] = B;
      const u = x / d, v = y / d;
      const n = h2(Math.floor(u * 6), Math.floor(v * 6), sv + 3);
      switch (biome) {
        case 'gas': {
          const band = Math.sin(v * (8 + sv) * Math.PI + sv) > 0.2;
          base = band ? L : B;
          if (Math.abs(v - 0.62) < 0.08 && Math.abs(u - 0.6) < 0.12 && d >= 9) base = D;
          break;
        }
        case 'ocean':
          base = n > 0.78 ? hex('#5fb34a') : n > 0.5 ? B : mix(B, D, 0.4);
          break;
        case 'terran':
          base = n > 0.55 ? B : n > 0.3 ? hex('#2f8fd6') : L;
          break;
        case 'ice':
          base = v < 0.22 || v > 0.8 ? L : n > 0.6 ? B : mix(L, B, 0.5);
          break;
        case 'magma':
          base = n > 0.72 ? L : n > 0.35 ? D : B;
          break;
        case 'desert':
          base = Math.sin(v * 9 + n * 2) > 0.3 ? L : B;
          break;
        case 'jungle':
          base = n > 0.6 ? D : n > 0.25 ? B : L;
          break;
        case 'barren':
          base = n > 0.82 ? D : n > 0.4 ? B : mix(B, L, 0.5);
          break;
        case 'toxic':
          base = n > 0.65 ? L : n > 0.3 ? B : D;
          break;
        case 'crystal':
          base = (Math.floor(u * 4 + v * 3) + sv) % 3 === 0 ? L : n > 0.5 ? B : D;
          break;
      }
      let col = mix(D, base, Math.min(1, 0.25 + lit * 1.05));
      if (rr > 0.86 && nx > 0.1 && ny > 0) col = mix(col, D, 0.5); // terminator lower right
      if (lit > 0.85 && d >= 7) col = mix(col, [255, 255, 255], 0.25);
      put(x + pad, y, col);
    }
  }
  if (ring) for (const p of ringPts) if (p.front) put(p.x, p.y, ringCol);
  ctx.putImageData(img, 0, 0);
  cache.set(key, c);
  return c;
}

/** Soft round glow (radial gradient) for restored worlds and markers. */
export function glowDisc(color: string, r: number): HTMLCanvasElement {
  const key = `glow|${color}|${r}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = canvas(r * 2, r * 2);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, color + 'cc');
  g.addColorStop(0.35, color + '55');
  g.addColorStop(1, color + '00');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, r * 2, r * 2);
  cache.set(key, c);
  return c;
}

/** Pixel glyphs drawn from little bitmaps ('#' = main, '+' = light, '*' = glow). */
function glyph(key: string, rows: string[], main: string, light: string, glowC: string): HTMLCanvasElement {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = canvas(rows[0]!.length, rows.length);
  const ctx = c.getContext('2d')!;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      ctx.fillStyle = ch === '#' ? main : ch === '+' ? light : glowC;
      ctx.fillRect(x, y, 1, 1);
    }
  });
  cache.set(key, c);
  return c;
}

export function lighthouseGlyph(lit: boolean): HTMLCanvasElement {
  return glyph(`lh|${lit}`, [
    '*...*',
    '.***.',
    '.#+#.',
    '..#..',
    '.#+#.',
    '.#+#.',
    '.#+#.',
    '#####',
  ], lit ? '#ffe2a8' : '#8a90a8', lit ? '#ffffff' : '#c3c0ce', lit ? '#ffb85c' : '#5b6378');
}

export function shipGlyph(): HTMLCanvasElement {
  return glyph('ship', [
    '..##.....',
    '.#++##...',
    '*#+++++#.',
    '*#++++++#',
    '*#+++++#.',
    '.#++##...',
    '..##.....',
  ], '#2fb7d6', '#f2ead8', '#6fe6ff');
}

export function eyeGlyph(): HTMLCanvasElement {
  return glyph('eye', [
    '..#####..',
    '.#.....#.',
    '#..***..#',
    '#..*+*..#',
    '#..***..#',
    '.#.....#.',
    '..#####..',
  ], '#ff4fd8', '#ffffff', '#c2187f');
}

export function fragmentGlyph(): HTMLCanvasElement {
  return glyph('frag', ['.+.', '+*+', '.+.'], '#6fe6ff', '#c8f8ff', '#6fe6ff');
}
