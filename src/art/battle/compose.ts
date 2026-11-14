// composeSpecies: base sprite + palette mutation + mutation part overlays + scale, cached by recipe.

import type { PixelImage, SpriteSheet } from '../../contracts/art';
import type { SpriteRecipe } from '../../contracts/battle';
import {
  RNG, alpha, autoOutline, blit, createImage, flipX, getPixel, hashStr, setPixel, sheetFrame, mix,
} from '../lib/index';
import { art } from '../index';
import { type Layer, type PartCtx, type PartDef, type View, bySize, material, newLayer, outlineRamps, silOf, sizeClassOf } from './kit';
import { PARTS } from './parts';
import { cropCells } from './crop';
import { cloneSheet, drainSheet, mutateSheet, restoreFromTwin } from './recolor';

const cache = new Map<string, SpriteSheet>();
const MAX_PARTS = 6;

export function recipeKey(r: SpriteRecipe): string {
  return [r.base, r.hue ?? 0, r.sat ?? 1, r.bright ?? 1, r.scale ?? 1, r.hushed ? 'H' : 'R', (r.parts ?? []).join('+')].join('|');
}

function placeholder(id: string): SpriteSheet {
  const image = createImage(16, 16);
  for (let y = 3; y < 15; y++) for (let x = 3; x < 13; x++) setPixel(image, x, y, (x + y) & 1 ? '#c2187f' : '#6b0f5a');
  return { id, image, frameW: 16, frameH: 16, anims: { idle_down: { frames: [0], fps: 1 } } };
}

/** Resolve the recipe's base into a recolored copy: restored (working colors) or hushed (drained, magenta optics). */
function resolveBase(r: SpriteRecipe): SpriteSheet {
  const m = /^(enemy|crew)_(.+)$/.exec(r.base);
  let sheet: SpriteSheet | undefined;
  if (m) {
    const enemy = art.sprite('enemy_' + m[2]), crew = art.sprite('crew_' + m[2]);
    if (enemy && crew) sheet = r.hushed ? cloneSheet(enemy) : restoreFromTwin(enemy, crew);
    else if (enemy ?? crew) sheet = cloneSheet((enemy ?? crew)!);
    if (sheet && r.hushed && !(enemy && crew)) sheet = drainSheet(sheet);
  } else {
    const s = art.sprite(r.base);
    if (s) sheet = r.hushed ? drainSheet(s) : cloneSheet(s);
  }
  if (!sheet) sheet = art.sprite('enemy_crawler') ? cloneSheet(art.sprite('enemy_crawler')!) : placeholder(r.base);
  return mutateSheet(sheet, { hue: r.hue ?? 0, sat: r.sat ?? 1, bright: r.bright ?? 1, keepGlow: !!r.hushed });
}

interface CellInfo { view: View; flip: boolean; t: number }

function cellViews(s: SpriteSheet): Map<number, CellInfo> {
  const out = new Map<number, CellInfo>();
  for (const [name, a] of Object.entries(s.anims)) {
    const m = /_(down|up|right|left)$/.exec(name);
    const dir = m ? m[1]! : 'down';
    const view: View = dir === 'left' ? 'right' : (dir as View);
    a.frames.forEach((ci, j) => { if (!out.has(ci)) out.set(ci, { view, flip: dir === 'left', t: j }); });
  }
  return out;
}

function over(dst: Layer, src: Layer, clipTo?: PixelImage): void {
  for (let y = 0; y < dst.img.h; y++) for (let x = 0; x < dst.img.w; x++) {
    const c = getPixel(src.img, x, y);
    if (alpha(c) === 0) continue;
    if (clipTo && alpha(getPixel(clipTo, x, y)) === 0) continue;
    setPixel(dst.img, x, y, c);
    setPixel(dst.em, x, y, getPixel(src.em, x, y));
  }
}

function tint(L: Layer, to: number, t: number): void {
  for (let y = 0; y < L.img.h; y++) for (let x = 0; x < L.img.w; x++) {
    const c = getPixel(L.img, x, y);
    if (alpha(c) === 0) continue;
    setPixel(L.img, x, y, mix(c, to, t));
  }
}

function pickParts(r: SpriteRecipe): PartDef[] {
  const out: PartDef[] = [];
  for (const id of r.parts ?? []) {
    const d = PARTS[id];
    if (d && !out.includes(d) && out.length < MAX_PARTS) out.push(d);
  }
  return out;
}

interface Pad { l: number; t: number; r: number; b: number }

function composeCell(
  base: SpriteSheet, ci: number, info: CellInfo, defs: PartDef[], pad: Pad, nfw: number, nfh: number, seed: string, hue: number,
): { img: PixelImage; em: PixelImage } {
  const fw = base.frameW, fh = base.frameH;
  let bImg = sheetFrame(base.image, fw, fh, ci);
  let bEm = base.emissive ? sheetFrame(base.emissive, fw, fh, ci) : createImage(fw, fh);
  if (info.flip) { bImg = flipX(bImg); bEm = flipX(bEm); }
  const body: Layer = newLayer(nfw, nfh);
  blit(body.img, bImg, pad.l, pad.t);
  blit(body.em, bEm, pad.l, pad.t);
  const sil = defs.length ? silOf(body.img) : null;
  let result: Layer = body;
  if (sil) {
    const back = newLayer(nfw, nfh), front = newLayer(nfw, nfh), decal = newLayer(nfw, nfh);
    const size = sizeClassOf(sil);
    const metal = material('metal', 0);
    for (const d of defs) {
      const ctx: PartCtx = {
        view: info.view, size, sil, t: info.t, rng: new RNG(hashStr(seed + d.id)),
        m: material(d.material, hue), metal, back, front, decal,
      };
      d.draw(ctx);
    }
    let flash = 0, solid = 0;
    for (let i = 0; i < bImg.data.length; i += 4) {
      if (!bImg.data[i + 3]) continue;
      solid++;
      if (Math.min(bImg.data[i]!, bImg.data[i + 1]!, bImg.data[i + 2]!) > 200) flash++;
    }
    const white = solid > 0 && flash / solid > 0.45;
    const rs = outlineRamps();
    back.img = autoOutline(back.img, { ramps: rs });
    front.img = autoOutline(front.img, { ramps: rs });
    if (white) for (const L of [back, front, decal]) tint(L, 0xf2f5fbff, 0.8);
    const comp = newLayer(nfw, nfh);
    over(comp, back);
    const mid = newLayer(nfw, nfh);
    over(mid, body);
    over(mid, front);
    over(mid, decal, mid.img);
    over(comp, mid);
    result = comp;
  }
  if (info.flip) return { img: flipX(result.img), em: flipX(result.em) };
  return { img: result.img, em: result.em };
}

function resample(img: PixelImage, fw: number, fh: number, cols: number, rows: number, nw: number, nh: number): PixelImage {
  const out = createImage(cols * nw, rows * nh);
  for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      const sx = Math.min(fw - 1, Math.floor(((x + 0.5) * fw) / nw)), sy = Math.min(fh - 1, Math.floor(((y + 0.5) * fh) / nh));
      const c = getPixel(img, cx * fw + sx, cy * fh + sy);
      if (alpha(c) > 0) setPixel(out, cx * nw + x, cy * nh + y, c);
    }
  }
  return out;
}

function build(recipe: SpriteRecipe, key: string, base: SpriteSheet, defs: PartDef[]): SpriteSheet {
  const fw = base.frameW, fh = base.frameH;
  const cols = Math.max(1, Math.floor(base.image.w / fw)), rows = Math.max(1, Math.floor(base.image.h / fh));
  const views = cellViews(base);
  const idle0 = base.anims['idle_down']?.frames[0] ?? 0;
  const refSil = silOf(sheetFrame(base.image, fw, fh, idle0)) ?? { w: fw, h: fh };
  const ref = Math.max(refSil.w, refSil.h);
  const pad: Pad = { l: 0, t: 0, r: 0, b: 0 };
  if (defs.length) {
    const g = Math.ceil(ref * 0.95) + 3; // generous canvas, cropped back below
    pad.l = g; pad.t = g; pad.r = g; pad.b = Math.ceil(ref * 0.45) + 3;
  }
  const nfw = fw + pad.l + pad.r, nfh = fh + pad.t + pad.b;
  let image = createImage(cols * nfw, rows * nfh);
  let emissive = createImage(cols * nfw, rows * nfh);
  const hue = (recipe.hue ?? 0) * 0.4;
  for (const [ci, info] of views) {
    const cell = composeCell(base, ci, info, defs, pad, nfw, nfh, key, hue);
    const ox = (ci % cols) * nfw, oy = Math.floor(ci / cols) * nfh;
    blit(image, cell.img, ox, oy);
    blit(emissive, cell.em, ox, oy);
  }
  let frameW = nfw, frameH = nfh;
  let ax = (base.anchorX ?? fw / 2) + pad.l, ay = (base.anchorY ?? fh) + pad.t;
  if (defs.length) {
    const cr = cropCells(image, emissive, cols, rows, nfw, nfh, ax, ay);
    image = cr.image; emissive = cr.emissive; frameW = cr.fw; frameH = cr.fh; ax = cr.ax; ay = cr.ay;
  }
  const s = Math.max(0.5, Math.min(3, recipe.scale ?? 1));
  if (Math.abs(s - 1) > 0.01) {
    const ow = frameW, oh = frameH;
    frameW = Math.max(4, Math.round(ow * s)); frameH = Math.max(4, Math.round(oh * s));
    image = resample(image, ow, oh, cols, rows, frameW, frameH);
    emissive = resample(emissive, ow, oh, cols, rows, frameW, frameH);
    ax = Math.round(ax * s); ay = Math.round(ay * s);
  }
  const anims: SpriteSheet['anims'] = {};
  for (const [k, a] of Object.entries(base.anims)) anims[k] = { ...a, frames: [...a.frames] };
  const out: SpriteSheet = { id: 'species_' + key, image, frameW, frameH, anchorX: ax, anchorY: ay, anims, emissive };
  if (base.hover !== undefined) out.hover = base.hover * s;
  return out;
}

/** Compose a species sprite from a recipe. Cached by recipe; never throws (unknown ids are skipped or fall back). */
export function composeSpecies(recipe: SpriteRecipe): SpriteSheet {
  const key = recipeKey(recipe);
  const hit = cache.get(key);
  if (hit) return hit;
  const sheet = build(recipe, key, resolveBase(recipe), pickParts(recipe));
  cache.set(key, sheet);
  return sheet;
}

/** Drop the composed-species cache (tests / hot reload). */
export function clearSpeciesCache(): void { cache.clear(); }
export { bySize };
