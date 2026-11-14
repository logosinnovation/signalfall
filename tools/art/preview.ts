// Art contact sheets.  npx tsx tools/art/preview.ts [options]
//   --filter <prefix>   only ids starting with prefix (default: all). Comma-separate several.
//   --out <name>        output file tools/out/art/<name>.png (default: preview)
//   --scale <n>         pixel scale (default 4)
//   --bg <#hex>         background (default #23263a)
//   --chars             also render a grid of art.character() variants
//   --scene             compose a diorama instead: floor tiles, a wall, a character and a robot
//       --floor <tex>  --wall <tex>  --robot <sprite>  --char <sprite|doll>  --tiles <w>x<h>
// Sprites: one row per animation, every frame, plus 1× and 2× thumbnails (readability check).
// Textures: 3×3 tiling of the base image (seams), each variant tiled, a mixed-variant
// patch (cross-variant seams, as the engine picks variants by hash), animation frames, emissive.

import { resolve } from 'node:path';
import { art } from '../../src/art/index';
import {
  type PixelImage, type Color, createImage, blit, getPixel, setPixel, col, alpha, mix, rect,
  drawText, textWidth, hash2, sheetFrame, red, green, blue, rgba,
} from '../../src/art/lib/index';
import type { CharacterOpts, SpriteSheet, TextureDef } from '../../src/contracts/art';
import { writePNG } from './png';

// ---------------------------------------------------------------- args
const argv = process.argv.slice(2);
const arg = (name: string, def?: string): string | undefined => {
  const i = argv.indexOf('--' + name);
  return i >= 0 && i + 1 < argv.length && !argv[i + 1]!.startsWith('--') ? argv[i + 1] : def;
};
const flag = (name: string): boolean => argv.includes('--' + name);

const filters = (arg('filter', '') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const match = (id: string): boolean => filters.length === 0 || filters.some((f) => (f.endsWith('$') ? id === f.slice(0, -1) : id.startsWith(f)));
const outName = arg('out', 'preview')!;
const S = Math.max(1, parseInt(arg('scale', '4')!, 10) || 4);
const BG = col(arg('bg', '#23263a')!);
const OUT = resolve(import.meta.dirname, '../out/art', outName + '.png');

const LABEL = col('#d6dde9');
const DIM = col('#7a849c');
const CELL_A = mix(BG, '#ffffff', 0.06);
const CELL_B = mix(BG, '#ffffff', 0.1);
const LS = Math.max(1, Math.floor(S / 2)); // label scale

// ---------------------------------------------------------------- canvas helpers
interface Op { x: number; y: number; img: PixelImage; s: number; checker?: boolean; tint?: number }
interface TextOp { x: number; y: number; text: string; c: number; s: number }
const ops: Op[] = [];
const texts: TextOp[] = [];
let cursorY = 8;
let maxX = 0;

function put(img: PixelImage, x: number, y: number, s: number, checker = false): void {
  ops.push({ x, y, img, s, checker });
  maxX = Math.max(maxX, x + img.w * s);
}
function label(text: string, x: number, y: number, c = LABEL, s = LS): number {
  texts.push({ x, y, text, c, s });
  const w = textWidth(text, s);
  maxX = Math.max(maxX, x + w);
  return w;
}

function render(): PixelImage {
  const W = Math.min(8000, maxX + 8), H = Math.min(8000, cursorY + 8);
  const out = createImage(W, H, BG);
  for (const o of ops) {
    for (let y = 0; y < o.img.h * o.s; y++) for (let x = 0; x < o.img.w * o.s; x++) {
      const dx = o.x + x, dy = o.y + y;
      const c = getPixel(o.img, (x / o.s) | 0, (y / o.s) | 0);
      const a = alpha(c);
      if (a === 0) {
        if (o.checker) setPixel(out, dx, dy, (((x / o.s) | 0) + ((y / o.s) | 0)) & 1 ? CELL_A : CELL_B);
        continue;
      }
      if (a === 255) setPixel(out, dx, dy, c);
      else setPixel(out, dx, dy, mix(getPixel(out, dx, dy), (c | 0xff) >>> 0, a / 255));
    }
  }
  for (const t of texts) drawText(out, t.text, t.x, t.y, t.c, t.s);
  return out;
}

const GAP = 2 * S;
const LH = 5 * LS + 4; // label line height

// ---------------------------------------------------------------- sprites
function previewSprite(sh: SpriteSheet): void {
  label(`${sh.id}  ${sh.frameW}X${sh.frameH}${sh.hover ? '  HOVER ' + sh.hover : ''}${sh.emissive ? '  +EMISSIVE' : ''}`, 8, cursorY);
  cursorY += LH + 2;
  const names = Object.keys(sh.anims);
  const nameW = Math.max(...names.map((n) => textWidth(n, LS))) + 8;
  const fw = sh.frameW * S;
  for (const n of names) {
    const a = sh.anims[n]!;
    label(`${n}`, 8, cursorY + 2, DIM);
    label(`${a.fps}FPS`, 8, cursorY + 2 + LH, DIM);
    let x = 8 + nameW;
    for (const fi of a.frames) {
      put(sheetFrame(sh.image, sh.frameW, sh.frameH, fi), x, cursorY, S, true);
      x += fw + GAP;
    }
    if (sh.emissive && a.frames.length) {
      const em = sheetFrame(sh.emissive, sh.frameW, sh.frameH, a.frames[0]!);
      const dark = createImage(em.w, em.h, '#05060c');
      blit(dark, em, 0, 0);
      x += GAP;
      put(dark, x, cursorY, Math.max(1, S / 2 | 0));
      x += em.w * Math.max(1, S / 2 | 0) + GAP;
    }
    cursorY += sh.frameH * S + GAP;
  }
  // 1× and 2× readability thumbnails of idle_down frame 0
  const idle = sh.anims['idle_down'] ?? sh.anims[names[0]!];
  if (idle) {
    const f = sheetFrame(sh.image, sh.frameW, sh.frameH, idle.frames[0] ?? 0);
    label('1X', 8, cursorY, DIM);
    put(f, 8 + nameW, cursorY, 1);
    label('2X', 8 + nameW + sh.frameW + 8, cursorY, DIM);
    put(f, 8 + nameW + sh.frameW + 8 + 14 * LS, cursorY, 2);
    cursorY += sh.frameH * 2 + GAP;
  }
  cursorY += GAP * 2;
}

// ---------------------------------------------------------------- textures
function tiled(img: PixelImage, nx: number, ny: number): PixelImage {
  const out = createImage(img.w * nx, img.h * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) blit(out, img, i * img.w, j * img.h, { skipTransparent: false });
  return out;
}

function mixedPatch(t: TextureDef, nx: number, ny: number): PixelImage {
  const all = [t.image, ...(t.variants ?? [])];
  const out = createImage(t.image.w * nx, t.image.h * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v = all[Math.floor(hash2(i, j, 77) * all.length)]!;
    blit(out, v, i * t.image.w, j * t.image.h, { skipTransparent: false });
  }
  return out;
}

function previewTexture(t: TextureDef): void {
  const extra = [
    t.variants?.length ? `${t.variants.length} VARIANTS` : '',
    t.frames?.length ? `${t.frames.length} FRAMES ${t.fps ?? '?'}FPS` : '',
    t.emissive ? '+EMISSIVE' : '',
  ].filter(Boolean).join('  ');
  label(`${t.id}  ${t.image.w}X${t.image.h}  ${extra}`, 8, cursorY);
  cursorY += LH + 2;
  let x = 8;
  const rowH: number[] = [];
  const add = (img: PixelImage, cap: string): void => {
    label(cap, x, cursorY, DIM);
    put(img, x, cursorY + LH, S);
    x += img.w * S + GAP * 2;
    rowH.push(img.h * S + LH);
  };
  add(tiled(t.image, 3, 3), 'BASE 3X3');
  (t.variants ?? []).forEach((v, i) => add(tiled(v, 2, 2), `VAR ${i + 1}`));
  if (t.variants?.length) add(mixedPatch(t, 5, 4), 'MIXED');
  cursorY += Math.max(...rowH) + GAP;
  if (t.frames?.length || t.emissive) {
    x = 8;
    rowH.length = 0;
    (t.frames ?? []).forEach((f, i) => add(f, `F${i}`));
    if (t.emissive) {
      const dark = createImage(t.emissive.w, t.emissive.h, '#05060c');
      blit(dark, t.emissive, 0, 0);
      add(dark, 'EMISSIVE');
    }
    cursorY += Math.max(...rowH) + GAP;
  }
  cursorY += GAP * 2;
}

// ---------------------------------------------------------------- portraits / icons
function previewGrid(items: { id: string; image: PixelImage }[], title: string): void {
  if (!items.length) return;
  label(title, 8, cursorY);
  cursorY += LH + 2;
  let x = 8, rowH = 0;
  for (const it of items) {
    const w = Math.max(it.image.w * S, textWidth(it.id, LS));
    if (x + w > 1800 && x > 8) { x = 8; cursorY += rowH + GAP; rowH = 0; }
    label(it.id, x, cursorY, DIM);
    put(it.image, x, cursorY + LH, S, true);
    rowH = Math.max(rowH, it.image.h * S + LH);
    x += w + GAP * 2;
  }
  cursorY += rowH + GAP * 3;
}

// ---------------------------------------------------------------- characters grid
function previewCharacters(): void {
  const variants: CharacterOpts[] = [
    { skin: 0, hairStyle: 'short', hairColor: '#45291b', outfit: 'cadet', outfitColor: '#26346a' },
    { skin: 1, hairStyle: 'ponytail', hairColor: '#c9632a', outfit: 'jumpsuit', outfitColor: '#ff8a3d' },
    { skin: 2, hairStyle: 'curly', hairColor: '#24202e', outfit: 'labcoat', outfitColor: '#f2f5fb' },
    { skin: 3, hairStyle: 'buzz', hairColor: '#24202e', outfit: 'guard', outfitColor: '#556b2f' },
    { skin: 1, hairStyle: 'bun', hairColor: '#dcb35c', outfit: 'casual', outfitColor: '#1f7f86' },
    { skin: 2, hairStyle: 'afro', hairColor: '#45291b', outfit: 'suit_helmet', outfitColor: '#9c6bff' },
  ];
  label('ART.CHARACTER() VARIANTS', 8, cursorY);
  cursorY += LH + 2;
  let x = 8, h = 0;
  for (const v of variants) {
    const sh = art.character(v);
    const idle = sh.anims['idle_down'] ?? Object.values(sh.anims)[0]!;
    put(sheetFrame(sh.image, sh.frameW, sh.frameH, idle.frames[0] ?? 0), x, cursorY, S, true);
    x += sh.frameW * S + GAP;
    h = Math.max(h, sh.frameH * S);
  }
  cursorY += h + GAP * 3;
}

// ---------------------------------------------------------------- scene / diorama
function shade(c: number, k: number, tint = col('#1b2448')): number {
  const t = mix(rgba(red(c) * k, green(c) * k, blue(c) * k), tint, 0.18);
  return t;
}

function scene(): PixelImage {
  const floorId = arg('floor', 't_moon_regolith')!;
  const wallId = arg('wall', 't_hab_wall')!;
  const robotId = arg('robot', 'robot_engineer')!;
  const charId = arg('char', 'doll')!;
  const [tw, th] = (arg('tiles', '12x7')!).split('x').map((n) => parseInt(n, 10) || 8) as [number, number];
  const floor = art.texture(floorId), wall = art.texture(wallId);
  const W = tw * 16, wallH = wall ? Math.max(32, wall.image.h * (wall.image.h <= 16 ? 2 : 1)) : 0;
  const H = wallH + th * 16;
  const img = createImage(W, H, '#0b0e1f');
  // floor (variants by hash, like the engine)
  if (floor) {
    const all = [floor.image, ...(floor.variants ?? [])];
    for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
      blit(img, all[Math.floor(hash2(i, j, 4242) * all.length)]!, i * 16, wallH + j * 16, { skipTransparent: false });
    }
  }
  // metal floor strip down the middle if available (shows material contrast)
  const metal = art.texture('t_metal_floor');
  if (metal && floorId !== 't_metal_floor') {
    for (let j = 0; j < th; j++) for (let i = 4; i < 6; i++) blit(img, metal.image, i * 16, wallH + j * 16, { skipTransparent: false });
  }
  // wall: front faces tiled horizontally
  if (wall) {
    for (let y = 0; y < wallH; y += wall.image.h) for (let i = 0; i < tw; i++) blit(img, wall.image, i * 16, y, { skipTransparent: false });
    // contact shadow where the wall meets the floor
    for (let i = 0; i < W; i++) for (let d = 0; d < 3; d++) {
      const y = wallH + d;
      setPixel(img, i, y, shade(getPixel(img, i, y), 0.62 + d * 0.12));
    }
  }
  // actors with simple long shadows falling back-right
  const actors: { sh: SpriteSheet; x: number; y: number; anim: string }[] = [];
  const robot = art.sprite(robotId);
  const ch = charId === 'doll'
    ? art.character({ skin: 1, hairStyle: 'short', hairColor: '#45291b', outfit: 'cadet', outfitColor: '#26346a' })
    : art.sprite(charId);
  const footY = wallH + Math.floor(th * 16 * 0.62);
  if (ch) actors.push({ sh: ch, x: Math.floor(W * 0.3), y: footY, anim: 'idle_down' });
  if (robot) actors.push({ sh: robot, x: Math.floor(W * 0.3) + 26, y: footY + 2, anim: 'idle_down' });
  if (ch) actors.push({ sh: ch, x: Math.floor(W * 0.72), y: footY - 18, anim: 'walk_right' });
  if (robot) actors.push({ sh: robot, x: Math.floor(W * 0.72) - 22, y: footY - 16, anim: 'move_right' });
  // shadows first
  for (const a of actors) {
    const an = a.sh.anims[a.anim] ?? a.sh.anims['idle_down']!;
    const f = sheetFrame(a.sh.image, a.sh.frameW, a.sh.frameH, an.frames[0] ?? 0);
    const ax = a.sh.anchorX ?? a.sh.frameW / 2, ay = a.sh.anchorY ?? a.sh.frameH;
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
      if (alpha(getPixel(f, x, y)) === 0) continue;
      const hgt = ay - 1 - y; // pixels above the feet
      const sx = Math.round(a.x + (x - ax) + hgt * 0.55), sy = Math.round(a.y - 1 - hgt * 0.42);
      setPixel(img, sx, sy, shade(getPixel(img, sx, sy), 0.58));
    }
  }
  for (const a of actors.sort((p, q) => p.y - q.y)) {
    const an = a.sh.anims[a.anim] ?? a.sh.anims['idle_down']!;
    const f = sheetFrame(a.sh.image, a.sh.frameW, a.sh.frameH, an.frames[0] ?? 0);
    const ax = a.sh.anchorX ?? a.sh.frameW / 2, ay = a.sh.anchorY ?? a.sh.frameH;
    blit(img, f, Math.round(a.x - ax), Math.round(a.y - ay));
  }
  return img;
}

// ---------------------------------------------------------------- main
function main(): void {
  if (flag('scene')) {
    const img = scene();
    const big = createImage(img.w * S, img.h * S);
    for (let y = 0; y < big.h; y++) for (let x = 0; x < big.w; x++) setPixel(big, x, y, getPixel(img, (x / S) | 0, (y / S) | 0));
    writePNG(OUT, big);
    console.log(`scene → ${OUT} (${big.w}x${big.h})`);
    return;
  }
  const sprites = art.listSprites().filter(match);
  const textures = art.listTextures().filter(match);
  const portraits = art.listPortraits().filter(match);
  const icons = art.listIcons().filter(match);
  for (const id of textures) { const t = art.texture(id); if (t) previewTexture(t); }
  for (const id of sprites) { const s = art.sprite(id); if (s) previewSprite(s); }
  previewGrid(portraits.map((id) => art.portrait(id)).filter((p): p is NonNullable<typeof p> => !!p), 'PORTRAITS');
  previewGrid(icons.map((id) => art.icon(id)).filter((p): p is NonNullable<typeof p> => !!p), 'ICONS');
  if (flag('chars')) previewCharacters();
  if (flag('logo')) { label('LOGO', 8, cursorY); cursorY += LH; const l = art.logo(); put(l, 8, cursorY, Math.max(1, S / 2 | 0)); cursorY += l.h * Math.max(1, S / 2 | 0) + GAP; }
  if (ops.length === 0) label(`NOTHING MATCHES ${filters.join(',') || '(ALL)'}`, 8, cursorY);
  const img = render();
  writePNG(OUT, img);
  console.log(`${textures.length} textures, ${sprites.length} sprites, ${portraits.length} portraits, ${icons.length} icons → ${OUT} (${img.w}x${img.h})`);
}

main();

