// Planet layout previews: top-down PNGs drawn with the real art (src/art) plus overlays.
//   npx tsx tools/planetgen/preview.ts [options]
//     --biome <id|all>      biome (default all: one PNG per biome)
//     --gates a,b,c         critical-path gates (default: a mix by difficulty)
//     --d <1..5>            difficulty (default 3)
//     --seed <n>            world seed (default 7)
//     --world <i>           with --galaxy: render galaxy world i instead of a synthetic one
//     --galaxy              use src/systems/galaxy generateGalaxy() when available
//     --scale <px>          pixels per tile (default 16 = true art density; 8 for overviews)
//     --no-overlay          art only
//     --out <name>          output name (default planet_<biome>); files go to tools/out/planetgen/<name>.png
//     --no-alias            do not stand in existing art for biome ids that are not drawn yet
//     --sheet               also write a contact sheet of every biome at 6 px per tile (tools/out/planetgen/sheet.png)
// Missing art ids (biome sets still being drawn) fall back to flat biome colours with a little noise.

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { PixelImage } from '../../src/contracts/art';
import { BIOMES, GATE_TYPES, type Biome, type GateType, type WorldInfo } from '../../src/contracts/gameplay';
import type { PropDef } from '../../src/engine/index';
import { art } from '../../src/art/index';
import { drawText, col, textWidth, type RGBA } from '../../src/art/lib/index';
import { generatePlanet, validatePlanet, type PlanetLayout } from '../../src/systems/planetgen/index';
import { writePNG } from '../art/png';

const argv = process.argv.slice(2);
const arg = (name: string, def?: string): string | undefined => {
  const i = argv.indexOf('--' + name);
  return i >= 0 && i + 1 < argv.length && !argv[i + 1]!.startsWith('--') ? argv[i + 1] : def;
};
const flag = (name: string): boolean => argv.includes('--' + name);
const OUT_DIR = resolve(import.meta.dirname, '../out/planetgen');

// ───────────────────────────── canvas ─────────────────────────────
class Canvas {
  readonly data: Uint8ClampedArray;
  constructor(readonly w: number, readonly h: number, bg: string) {
    this.data = new Uint8ClampedArray(w * h * 4);
    const c = col(bg);
    for (let i = 0; i < w * h; i++) {
      this.data[i * 4] = (c >>> 24) & 255; this.data[i * 4 + 1] = (c >>> 16) & 255; this.data[i * 4 + 2] = (c >>> 8) & 255; this.data[i * 4 + 3] = 255;
    }
  }
  px(x: number, y: number, r: number, g: number, b: number, a = 1): void {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return;
    const i = (y * this.w + x) * 4;
    const d = this.data;
    d[i] = d[i]! + (r - d[i]!) * a; d[i + 1] = d[i + 1]! + (g - d[i + 1]!) * a; d[i + 2] = d[i + 2]! + (b - d[i + 2]!) * a;
  }
  pxc(x: number, y: number, c: RGBA, a = 1): void {
    this.px(x, y, (c >>> 24) & 255, (c >>> 16) & 255, (c >>> 8) & 255, a * ((c & 255) / 255));
  }
  rect(x: number, y: number, w: number, h: number, c: RGBA, a = 1): void {
    for (let yy = Math.max(0, y | 0); yy < Math.min(this.h, (y + h) | 0); yy++) for (let xx = Math.max(0, x | 0); xx < Math.min(this.w, (x + w) | 0); xx++) this.pxc(xx, yy, c, a);
  }
  frame(x: number, y: number, w: number, h: number, c: RGBA, a = 1): void {
    this.rect(x, y, w, 1, c, a); this.rect(x, y + h - 1, w, 1, c, a); this.rect(x, y, 1, h, c, a); this.rect(x + w - 1, y, 1, h, c, a);
  }
  /** Blit a region of a PixelImage scaled by s (nearest), optional shade multiplier. */
  blit(img: PixelImage, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, s: number, shade = 1, alpha = 1): void {
    const W = Math.round(sw * s), H = Math.round(sh * s);
    for (let y = 0; y < H; y++) {
      const iy = sy + Math.min(sh - 1, Math.floor(y / s));
      for (let x = 0; x < W; x++) {
        const ix = sx + Math.min(sw - 1, Math.floor(x / s));
        const k = (iy * img.w + ix) * 4;
        const a = img.data[k + 3]! / 255;
        if (a < 0.5) continue;
        this.px(dx + x, dy + y, img.data[k]! * shade, img.data[k + 1]! * shade, img.data[k + 2]! * shade, alpha);
      }
    }
  }
  text(t: string, x: number, y: number, c: string, scale = 1, shadow = true): void {
    const img = this.asImage();
    if (shadow) drawText(img, t, x + 1, y + 1, col('#0b0e1f'), scale);
    drawText(img, t, x, y, col(c), scale);
  }
  asImage(): PixelImage {
    return { w: this.w, h: this.h, data: this.data };
  }
  disc(cx: number, cy: number, r: number, c: RGBA, a = 1): void {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r) this.pxc(cx + x, cy + y, c, a);
  }
  line(x0: number, y0: number, x1: number, y1: number, c: RGBA, a = 1, dash = 0): void {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0;
    for (let k = 0; k <= n; k++) {
      if (dash && Math.floor(k / dash) % 2) continue;
      const t = n ? k / n : 0;
      this.pxc(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, c, a);
    }
  }
}

// ───────────────────────────── art lookups with fallbacks ─────────────────────────────
const FALLBACK: Record<Biome, Record<string, string>> = {
  terran: { ground: '#5fb34a', ground_alt: '#4f9a3e', path: '#b89a68', cliff: '#6c6355', cliff_top: '#6f9a48', liquid: '#2f8fc0', hazard: '#a8a050', deco: '#7cc45a' },
  ocean: { ground: '#e6d29a', ground_alt: '#d8c287', path: '#cdb27a', cliff: '#7a7366', cliff_top: '#8fae6a', liquid: '#1f9fc0', hazard: '#c8a868', deco: '#f0dca8' },
  ice: { ground: '#e4ecf8', ground_alt: '#cfdcf0', path: '#b9c6de', cliff: '#7a88b0', cliff_top: '#dde6f6', liquid: '#5aa8d8', hazard: '#a8d8f0', deco: '#f4f8ff' },
  magma: { ground: '#3a2a2a', ground_alt: '#2e2222', path: '#5a4038', cliff: '#221818', cliff_top: '#4a3430', liquid: '#ff6a1e', hazard: '#c4531e', deco: '#4e3630' },
  gas: { ground: '#c8a8c8', ground_alt: '#b898bc', path: '#8a8aa6', cliff: '#6a5a8a', cliff_top: '#d8b8d0', liquid: '#9ad8e8', hazard: '#e0a0b0', deco: '#dcc0d8' },
  desert: { ground: '#e0b070', ground_alt: '#d4a060', path: '#c49058', cliff: '#a0603a', cliff_top: '#c88a50', liquid: '#3aa8c0', hazard: '#d89850', deco: '#ecc088' },
  jungle: { ground: '#3f8a3a', ground_alt: '#2f7432', path: '#8a6a40', cliff: '#4a5040', cliff_top: '#3c7a34', liquid: '#2a8a8a', hazard: '#8aa040', deco: '#c04aa0' },
  barren: { ground: '#7a7280', ground_alt: '#6a6270', path: '#8a7a70', cliff: '#4a4450', cliff_top: '#6e6676', liquid: '#8ad040', hazard: '#a06a4a', deco: '#8a8290' },
  toxic: { ground: '#5a7a3a', ground_alt: '#4a6a3a', path: '#6a5a5a', cliff: '#3a2a4a', cliff_top: '#56704a', liquid: '#9ae040', hazard: '#b0d040', deco: '#9a50c0' },
  crystal: { ground: '#3a3a7a', ground_alt: '#32326a', path: '#5a5a9a', cliff: '#22225a', cliff_top: '#46468a', liquid: '#4ad0f0', hazard: '#d070e0', deco: '#6fe6ff' },
};
const SHARED_FALLBACK: Record<string, string> = {
  t_moon_pad_plain: '#8d8a9c', t_moon_pad: '#a5a2b3', t_relay_base: '#5b6378', t_colony_floor: '#a9b4a0', t_moon_metal: '#7a849c',
  t_chasm: '#120c1c', t_rubble: '#8a7a68', t_lava: '#ff6a1e', t_acid: '#9ae040', t_terran_water: '#2f8fc0',
};
const missing = new Set<string>();

/** Stand-ins from existing art while the biome sets are drawn (preview only; the game uses the scheme ids). */
const TEX_ALIAS: Record<string, string> = {
  t_terran_ground: 't_terran_grass', t_terran_ground_alt: 't_terran_tallgrass', t_terran_path: 't_terran_dirt', t_terran_cliff: 't_terran_rock',
  t_terran_cliff_top: 't_terran_rock_top', t_terran_liquid: 't_terran_water', t_terran_deco: 't_earth_grass_flowers',
  t_ocean_ground: 't_earth_sand', t_ocean_liquid: 't_earth_sea', t_ocean_path: 't_terran_dirt', t_ocean_cliff: 't_terran_rock', t_ocean_cliff_top: 't_terran_rock_top', t_ocean_ground_alt: 't_terran_grass',
  t_ice_ground: 't_snow', t_ice_ground_alt: 't_ice', t_ice_liquid: 't_terran_water',
  t_magma_liquid: 't_lava', t_toxic_liquid: 't_acid', t_barren_liquid: 't_acid',
  t_barren_ground: 't_moon_regolith', t_barren_ground_alt: 't_moon_regolith_dark', t_barren_path: 't_moon_path', t_barren_deco: 't_moon_crater',
  t_desert_ground: 't_earth_sand', t_jungle_liquid: 't_terran_water', t_desert_liquid: 't_terran_water', t_crystal_liquid: 't_terran_water',
  t_jungle_ground: 't_terran_grass', t_jungle_ground_alt: 't_terran_tallgrass', t_jungle_cliff: 't_terran_rock', t_jungle_cliff_top: 't_terran_rock_top', t_jungle_path: 't_terran_dirt',
};
const PROP_ALIAS: Record<string, string> = {
  prop_terran_big: 'prop_tree_round', prop_terran_small: 'prop_rock_small', prop_terran_plant: 'prop_bush', prop_terran_cluster: 'prop_flowers',
  prop_jungle_big: 'prop_tree_round', prop_jungle_plant: 'prop_bush_berries', prop_jungle_small: 'prop_bush', prop_jungle_cluster: 'prop_flowers',
  prop_ocean_big: 'prop_tree_palm', prop_ocean_small: 'prop_rock_small', prop_ocean_plant: 'prop_bush',
  prop_barren_big: 'prop_rock_big_moon', prop_barren_small: 'prop_rock_small_moon', prop_desert_big: 'prop_rock_big', prop_desert_small: 'prop_rock_small',
  prop_crystal_big: 'prop_crystal', prop_magma_small: 'prop_rock_small', prop_magma_big: 'prop_rock_big', prop_ice_big: 'prop_rock_big', prop_ice_small: 'prop_rock_small',
  prop_toxic_big: 'prop_tree_round', prop_toxic_plant: 'prop_bush_berries', prop_gas_small: 'prop_crate', prop_gas_big: 'prop_cargo_stack', prop_gas_light: 'prop_streetlight_moon',
};
const ALIASES = !argv.includes('--no-alias');

function hash(x: number, y: number, s: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function texImage(id: string, x: number, y: number): PixelImage | null {
  let t = art.texture(id);
  if (!t) {
    missing.add(id);
    if (ALIASES && TEX_ALIAS[id]) t = art.texture(TEX_ALIAS[id]!);
    if (!t) return null;
  }
  if (t.variants && t.variants.length) {
    const all = [t.image, ...t.variants];
    return all[Math.floor(hash(x, y, 17) * all.length)]!;
  }
  return t.image;
}

function fallbackColor(biome: Biome, id: string): string {
  if (SHARED_FALLBACK[id]) return SHARED_FALLBACK[id]!;
  const m = /^t_([a-z]+)_(.+)$/.exec(id);
  if (m && FALLBACK[m[1] as Biome]?.[m[2]!]) return FALLBACK[m[1] as Biome][m[2]!]!;
  return FALLBACK[biome].ground!;
}

function drawTile(cv: Canvas, biome: Biome, id: string, c: number, r: number, dx: number, dy: number, S: number, shade = 1, rows = 16): void {
  const img = texImage(id, c, r);
  if (img) {
    cv.blit(img, 0, 0, img.w, Math.min(rows, img.h), dx, dy, S / 16, shade);
    return;
  }
  const base = col(fallbackColor(biome, id));
  for (let y = 0; y < Math.round((S * rows) / 16); y++) for (let x = 0; x < S; x++) {
    const n = hash(c * 16 + Math.floor((x * 16) / S / 2), r * 16 + Math.floor((y * 16) / S / 2), 3);
    const k = (0.9 + n * 0.16) * shade;
    cv.px(dx + x, dy + y, ((base >>> 24) & 255) * k, ((base >>> 16) & 255) * k, ((base >>> 8) & 255) * k);
  }
}

// ───────────────────────────── layout rendering ─────────────────────────────
const GATE_COLOR: Record<GateType, string> = {
  chasm: '#ff8a3d', water: '#2fb7d6', rubble: '#c8a070', door: '#ffd24a', hazard: '#ff5a5f', dark: '#9c6bff', power: '#f2f5fb', storm: '#6fe6ff',
};
const POI_COLOR: Record<string, string> = {
  beacon: '#ffb85c', relay: '#6fe6ff', cache: '#ffe2a8', colony: '#a6e07a', colonist: '#a6e07a', fragment: '#d2b8ff', nest: '#ff4fd8', clue: '#ffffff', wreck: '#c3c0ce',
};

function render(L: PlanetLayout, S: number, overlay: boolean): Canvas {
  const N = L.cols;
  const H_PX = 0.55; // raised-block height in tiles on screen (oblique)
  const header = overlay ? 26 : 0;
  const pad = Math.round(S * 1.5);
  const W = N * S + pad * 2, Hh = N * S + pad * 2 + header;
  const gas = L.biome === 'gas';
  const voidCol = gas ? '#d9a3b8' : '#0b0e1f';
  const cv = new Canvas(W, Hh, voidCol);
  if (gas) {
    // Cloud deck below the platforms.
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const n = hash(Math.floor(x / 12), Math.floor(y / 6), 5) * 0.5 + hash(Math.floor(x / 31), Math.floor(y / 13), 9) * 0.5;
      const t = y / Hh;
      cv.px(x, y, 200 + 50 * t + n * 20, 150 + 40 * t + n * 25, 190 - 10 * t + n * 10);
    }
  }
  const ox = pad, oy = pad + header;
  const legend = L.map.legend;
  const tiles = L.map.tiles;
  const specAt = (c: number, r: number) => (c < 0 || r < 0 || c >= N || r >= N ? undefined : legend[tiles[r]![c]!]);
  const hOf = (c: number, r: number): number => {
    const s = specAt(c, r);
    return s ? s.h ?? 0 : -1;
  };
  // Pass 1: ground-level tiles (and liquids, gaps).
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const s = specAt(c, r);
    const x = ox + c * S, y = oy + r * S;
    if (!s || s.kind === 'gap') {
      if (!gas) { cv.rect(x, y, S, S, col('#0b0e1f')); }
      // Shadowed lip under the tile to the north.
      const above = specAt(c, r - 1);
      if (above && above.kind !== 'gap') cv.rect(x, y, S, Math.max(2, S / 3), col(gas ? '#7a5a8a' : '#05060f'), gas ? 0.55 : 0.9);
      continue;
    }
    const liquid = s.kind === 'water' || s.kind === 'lava' || s.kind === 'acid';
    if ((s.h ?? 0) >= 1) continue;
    drawTile(cv, L.biome, s.tex, c, r, x, y, S, liquid ? 0.92 : 1);
    if (liquid) {
      // Bank shading: darker where land meets the liquid from the north.
      const above = specAt(c, r - 1);
      if (above && above.kind !== 'water' && above.kind !== 'lava' && above.kind !== 'acid') cv.rect(x, y, S, Math.max(1, S / 6), col('#0b0e1f'), 0.35);
    }
  }
  // Pass 2: raised blocks in row order (south faces + shifted tops), long shadows to the back-right.
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const s = specAt(c, r);
      const h = s?.h ?? 0;
      if (!s || h < 1) continue;
      const x = ox + c * S, y = oy + r * S;
      const lift = Math.round(h * S * H_PX);
      // shadow onto the ground to the north-east
      if (hOf(c + 1, r - 1) < h && hOf(c + 1, r - 1) >= 0) cv.rect(x + S, y - S, S, S, col('#0b0e1f'), 0.18);
      if (hOf(c + 1, r) < h && hOf(c + 1, r) >= 0) cv.rect(x + S, y, Math.round(S * 0.45), S, col('#0b0e1f'), 0.22);
      // south face, visible when the tile to the south is lower
      if (hOf(c, r + 1) < h) {
        const sideId = s.side ?? s.tex;
        const img = texImage(sideId, c, r);
        for (let k = 0; k < lift; k += Math.max(1, Math.round(S * H_PX))) {
          const seg = Math.min(Math.round(S * H_PX), lift - k);
          if (img) cv.blit(img, 0, 0, img.w, Math.round((img.w * seg) / S), x, y + S - lift + k, S / img.w, 0.78);
          else cv.rect(x, y + S - lift + k, S, seg, col(fallbackColor(L.biome, sideId)), 1);
        }
        cv.rect(x, y + S - 1, S, 1, col('#0b0e1f'), 0.5);
      }
      drawTile(cv, L.biome, s.tex, c, r, x, y - lift, S, 1.04);
      // light rim on the north/west edge of a plateau
      if (hOf(c, r - 1) < h) cv.rect(x, y - lift, S, 1, col('#ffffff'), 0.18);
      if (hOf(c - 1, r) < h) cv.rect(x, y - lift, 1, S, col('#ffffff'), 0.12);
    }
  }
  // Props sorted back to front.
  const props = (L.map.props ?? []).slice().sort((a, b) => propZ(a) - propZ(b));
  for (const p of props) drawProp(cv, L, p, ox, oy, S, H_PX);

  if (overlay) drawOverlay(cv, L, ox, oy, S);
  return cv;
}

function propZ(p: PropDef): number {
  return 'z' in p ? p.z : 0;
}

function drawProp(cv: Canvas, L: PlanetLayout, p: PropDef, ox: number, oy: number, S: number, H_PX: number): void {
  if (p.type === 'building') {
    const x = ox + (p.x - p.w / 2) * S, y = oy + (p.z - p.d / 2) * S;
    const lift = Math.round(p.h * S * H_PX);
    cv.rect(x + p.w * S, y - S * 0.5, S * 0.8, p.d * S, col('#0b0e1f'), 0.25);
    // front wall
    const wall = art.texture(p.wall)?.image;
    for (let k = 0; k < Math.round(p.w); k++) {
      if (wall) cv.blit(wall, 0, 0, wall.w, Math.min(wall.h, Math.round((wall.w * lift) / S)), x + k * S, y + p.d * S - lift, S / 16, 0.95);
      else cv.rect(x + k * S, y + p.d * S - lift, S, lift, col('#9ab0a0'));
    }
    // roof
    for (let k = 0; k < Math.round(p.w); k++) for (let j = 0; j < Math.round(p.d); j++) {
      const roof = p.roof ? art.texture(p.roof)?.image : undefined;
      if (roof) cv.blit(roof, 0, 0, roof.w, Math.min(16, roof.h), x + k * S, y + j * S - lift, S / 16, 1.05);
      else cv.rect(x + k * S, y + j * S - lift, S, S, col('#e8ecf4'));
    }
    // lit windows
    const glow = p.windows?.glow ?? 0;
    if (glow > 0) for (let k = 0; k < Math.round(p.w); k++) cv.rect(x + k * S + S * 0.3, y + p.d * S - lift * 0.65, S * 0.4, S * 0.25, col(p.windows?.color ?? '#ffd27a'));
    cv.rect(x + (p.w / 2 - 0.25) * S, y + p.d * S - lift * 0.55, S * 0.5, lift * 0.55, col('#3a4256'));
    return;
  }
  if (p.type !== 'billboard' && p.type !== 'extrude') return;
  const id = p.sprite ?? '';
  let sh = id ? art.sprite(id) : undefined;
  if (!sh && id && ALIASES && PROP_ALIAS[id]) { missing.add(id); sh = art.sprite(PROP_ALIAS[id]!); }
  const lift = (p.y ?? 0) * S * H_PX;
  const fx = ox + p.x * S, fy = oy + p.z * S - lift;
  if (!sh) {
    missing.add(id);
    const role = /_(big|small|plant|cluster|debris|light)$/.exec(id)?.[1];
    const colr = role === 'big' ? '#2f5a2a' : role === 'small' ? '#7a7366' : role === 'plant' ? '#7cc45a' : role === 'cluster' ? '#c8b8a0' : role === 'debris' ? '#8a8290' : role === 'light' ? '#ffe2a8' : '#ff4fd8';
    const r = Math.max(1, Math.round(S * (role === 'big' ? 0.45 : role === 'plant' || role === 'cluster' ? 0.2 : 0.3)));
    cv.disc(fx + r * 0.6, oy + p.z * S + 1, r, col('#0b0e1f'), 0.25);
    cv.disc(fx, fy - r, r, col(colr));
    cv.disc(fx - r * 0.3, fy - r * 1.3, Math.max(1, r * 0.4), col('#ffffff'), 0.25);
    return;
  }
  const frame = sh.anims.idle_down?.frames[0] ?? 0;
  const colsN = Math.max(1, Math.floor(sh.image.w / sh.frameW));
  const sx = (frame % colsN) * sh.frameW, sy = Math.floor(frame / colsN) * sh.frameH;
  const s = S / 16;
  const ax = sh.anchorX ?? sh.frameW / 2, ay = sh.anchorY ?? sh.frameH;
  // contact shadow
  cv.disc(fx + S * 0.2, oy + p.z * S - lift, Math.max(1, Math.round((sh.frameW / 16) * S * 0.35)), col('#0b0e1f'), 0.22);
  cv.blit(sh.image, sx, sy, sh.frameW, sh.frameH, fx - ax * s, fy - ay * s, s);
}

function drawOverlay(cv: Canvas, L: PlanetLayout, ox: number, oy: number, S: number): void {
  const P = (x: number, z: number): [number, number] => [ox + x * S, oy + z * S];
  // Zones.
  for (const z of L.zones) {
    const c = col(z.kind === 'dark' ? '#3b1f6b' : z.kind === 'storm' ? '#6fe6ff' : '#ff5a5f');
    for (const [x0, z0, x1, z1] of z.rects) cv.rect(ox + x0 * S, oy + z0 * S, (x1 - x0) * S, (z1 - z0) * S, c, z.kind === 'dark' ? 0.35 : 0.16);
  }
  // Critical path.
  for (let k = 1; k < L.path.length; k++) {
    const [x0, y0] = P(L.path[k - 1]!.x, L.path[k - 1]!.z), [x1, y1] = P(L.path[k]!.x, L.path[k]!.z);
    cv.line(x0, y0, x1, y1, col('#6fe6ff'), 0.85, Math.max(2, S / 4));
  }
  // Gates.
  for (const g of L.gates) {
    const c = col(GATE_COLOR[g.type]);
    for (const cell of g.cells) cv.frame(ox + cell.col * S, oy + cell.row * S, S, S, c, 0.9);
    const [ux, uy] = P(g.use.x, g.use.z), [fx, fy] = P(g.far.x, g.far.z);
    cv.disc(ux, uy, Math.max(2, S / 6), col('#f2f5fb'));
    cv.disc(fx, fy, Math.max(2, S / 6), c);
    const label = `${g.id.replace('gate_', 'G')} ${g.type.toUpperCase()}`;
    cv.text(label, Math.round(ux + S * 0.4), Math.round(uy - S * 0.9), GATE_COLOR[g.type], S >= 12 ? 2 : 1);
    for (const p of g.props) {
      const [px, py] = P(p.x, p.z);
      if (p.kind === 'tracks') { cv.disc(px, py, 1, col('#9c6bff'), 0.9); continue; }
      cv.frame(px - 3, py - 3, 7, 7, c, 1);
    }
  }
  // POIs.
  for (const p of L.pois) {
    const [x, y] = P(p.x, p.z);
    const c = POI_COLOR[p.kind] ?? '#ffffff';
    cv.frame(x - S / 2 - 2, y - S / 2 - 2, S + 4, S + 4, col(c), 1);
    cv.text(p.kind.toUpperCase(), Math.round(x - S / 2), Math.round(y + S / 2 + 3), c, 1);
  }
  for (const c of L.colonists) {
    const [x, y] = P(c.x, c.z);
    cv.disc(x, y, Math.max(2, S / 5), col('#a6e07a'));
  }
  // Enemies.
  for (const e of L.enemies) {
    const [x, y] = P(e.x, e.z);
    cv.disc(x, y, Math.max(2, S / 5), col('#0b0e1f'));
    cv.disc(x, y, Math.max(1, S / 5 - 1), col(e.id === 'grazer' ? '#d9822b' : '#ff4f5f'));
  }
  // Spawn and relay.
  const [sx, sy] = P(L.spawn.x, L.spawn.z);
  cv.frame(sx - S, sy - S, S * 2, S * 2, col('#a6e07a'), 1);
  cv.text('LZ', sx - 4, sy - S - 8, '#a6e07a', 1);
  const [rx, ry] = P(L.relay.interact.x, L.relay.interact.z);
  cv.disc(rx, ry, Math.max(2, S / 4), col('#6fe6ff'));
  // Header.
  const v = validatePlanet(L);
  const head = `${L.name}  ${L.biome.toUpperCase()}  D${(L.cols - 48) / 6 + 1}  ${L.cols}X${L.rows}  GATES ${L.gates.map((g) => g.type).join('>') || '-'}  ENEMIES ${L.enemies.length}  ${v.ok ? 'VALID' : 'INVALID'}  TRIES ${L.attempts}`;
  cv.text(head, 6, 6, v.ok ? '#d6dde9' : '#ff5a5f', 2);
}

// ───────────────────────────── worlds ─────────────────────────────
function synthWorld(biome: Biome, gates: GateType[], d: number, seed: number): WorldInfo {
  return {
    index: 100 + BIOMES.indexOf(biome), name: `Preview ${biome}`, designation: 'PV-1', sector: Math.min(4, d - 1) as 0 | 1 | 2 | 3 | 4,
    x: 0, y: 0, biome, gravity: 1, atmosphere: 'thin', temperatureC: 0, hazard: biome === 'magma' ? 'heat' : biome === 'ice' ? 'cold' : biome === 'toxic' ? 'toxic' : 'none',
    population: { humans: 140, robots: 12 }, colonyType: 'terraformed_colony', conflict: 'hushed_machines',
    storyline: { id: 'preview', title: 'Preview', hook: '' }, gates, difficulty: d as 1 | 2 | 3 | 4 | 5, lanes: [], lighthouse: false,
    hasFragment: true, roleClue: 'scout', special: null, seed: seed * 7919 + BIOMES.indexOf(biome) * 104729,
  };
}

async function galaxyWorlds(): Promise<WorldInfo[] | null> {
  const dir = resolve(import.meta.dirname, '../../src/systems/galaxy');
  const file = ['index.ts', 'galaxy.ts', 'generate.ts'].map((f) => resolve(dir, f)).find((f) => existsSync(f));
  if (!file) return null;
  const mod = (await import(pathToFileURL(file).href)) as Record<string, unknown>;
  const gen = mod['generateGalaxy'];
  if (typeof gen !== 'function') return null;
  const res = (gen as () => unknown)();
  const w = Array.isArray(res) ? res : (res as { worlds?: unknown }).worlds;
  return Array.isArray(w) ? (w as WorldInfo[]) : null;
}

async function main(): Promise<void> {
  const S = Math.max(2, parseInt(arg('scale', '16')!, 10) || 16);
  const overlay = !flag('no-overlay');
  const d = Math.max(1, Math.min(5, parseInt(arg('d', '3')!, 10) || 3));
  const seed = parseInt(arg('seed', '7')!, 10) || 7;
  const gatesArg = arg('gates');
  const biomeArg = arg('biome', 'all')!;
  const defaultGates = (b: Biome): GateType[] => {
    const n = 1 + Math.floor(d / 2) + 1;
    return Array.from({ length: n }, (_, k) => GATE_TYPES[(BIOMES.indexOf(b) * 3 + k * 5 + seed) % GATE_TYPES.length]!);
  };
  const jobs: { name: string; world: WorldInfo }[] = [];
  if (flag('galaxy') && arg('world')) {
    const ws = await galaxyWorlds();
    const w = ws?.find((x) => x.index === parseInt(arg('world')!, 10));
    if (!w) { console.log('galaxy world not available'); return; }
    jobs.push({ name: arg('out', `world_${w.index}`)!, world: w });
  } else {
    const biomes = biomeArg === 'all' ? BIOMES : [biomeArg as Biome];
    for (const b of biomes) {
      const gates = gatesArg ? (gatesArg.split(',').filter(Boolean) as GateType[]) : defaultGates(b);
      jobs.push({ name: biomes.length === 1 ? arg('out', `planet_${b}`)! : `planet_${b}`, world: synthWorld(b, gates, d, seed) });
    }
  }
  const layouts: PlanetLayout[] = [];
  for (const j of jobs) {
    const t0 = performance.now();
    const L = generatePlanet(j.world);
    const ms = performance.now() - t0;
    layouts.push(L);
    const cv = render(L, S, overlay);
    const out = resolve(OUT_DIR, j.name + '.png');
    writePNG(out, cv.asImage());
    const v = validatePlanet(L);
    console.log(`${j.name}: ${L.cols}x${L.rows} gates [${L.gates.map((g) => g.type).join(', ')}] ${v.ok ? 'valid' : 'INVALID ' + v.errors.slice(0, 2).join('; ')} ${ms.toFixed(1)} ms -> ${out}`);
  }
  if (flag('sheet')) {
    const tiles = layouts.map((L) => render(L, 6, false));
    const colsN = 5;
    const cw = Math.max(...tiles.map((t) => t.w)), ch = Math.max(...tiles.map((t) => t.h)) + 12;
    const sheet = new Canvas(cw * colsN, ch * Math.ceil(tiles.length / colsN), '#101018');
    tiles.forEach((t, k) => {
      const x0 = (k % colsN) * cw, y0 = Math.floor(k / colsN) * ch;
      for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) {
        const i = (y * t.w + x) * 4;
        sheet.px(x0 + x, y0 + 12 + y, t.data[i]!, t.data[i + 1]!, t.data[i + 2]!);
      }
      sheet.text(layouts[k]!.biome.toUpperCase(), x0 + 4, y0 + 3, '#d6dde9', 1);
    });
    const out = resolve(OUT_DIR, 'sheet.png');
    writePNG(out, sheet.asImage());
    console.log(`sheet -> ${out}`);
  }
  if (missing.size) {
    const list = [...missing].sort();
    console.warn(`[planetgen preview] ${list.length} art ids not drawn yet (flat colours used): ${list.slice(0, 12).join(', ')}${list.length > 12 ? ', ...' : ''}`);
  }
  void textWidth;
}

void main();
