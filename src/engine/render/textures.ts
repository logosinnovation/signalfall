// PixelImage -> THREE texture bridge. NearestFilter, no mipmaps, sRGB. Rows are flipped so row 0 is the top.
// Textures are cached by id for the engine's lifetime (cleared when the ArtLibrary changes) and flagged
// userData.shared so scene disposal never frees them.

import * as THREE from 'three';
import type { ArtLibrary, CharacterOpts, PixelImage, SpriteSheet, TextureDef } from '../../contracts/art';

export const PX = 16;

/** Copy a PixelImage into a flipped RGBA buffer (GL row 0 = bottom). */
export function flipRows(img: PixelImage, out?: Uint8Array): Uint8Array {
  const { w, h, data } = img;
  const dst = out ?? new Uint8Array(w * h * 4);
  const row = w * 4;
  for (let y = 0; y < h; y++) dst.set(data.subarray((h - 1 - y) * row, (h - y) * row), y * row);
  return dst;
}

export function makeDataTexture(data: Uint8Array, w: number, h: number, repeat = false, srgb = true): THREE.DataTexture {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.userData.shared = true;
  t.needsUpdate = true;
  return t;
}

/** PixelImage -> DataTexture (flipped). */
export function imageTexture(img: PixelImage, repeat = false): THREE.DataTexture {
  return makeDataTexture(flipRows(img), img.w, img.h, repeat);
}

/** Emissive texture from a glow mask: base color where mask alpha > 0, black elsewhere. */
export function emissiveImage(base: PixelImage, mask: PixelImage): PixelImage {
  const out = new Uint8ClampedArray(base.w * base.h * 4);
  const mw = mask.w;
  for (let y = 0; y < base.h; y++)
    for (let x = 0; x < base.w; x++) {
      const i = (y * base.w + x) * 4;
      const mi = ((y % mask.h) * mw + (x % mw)) * 4;
      const a = mask.data[mi + 3];
      if (a > 0) {
        // use the mask's own color when it is not white-ish, else the base color
        const mr = mask.data[mi], mg = mask.data[mi + 1], mb = mask.data[mi + 2];
        const useMask = !(mr > 240 && mg > 240 && mb > 240) && mr + mg + mb > 0;
        out[i] = useMask ? mr : base.data[i];
        out[i + 1] = useMask ? mg : base.data[i + 1];
        out[i + 2] = useMask ? mb : base.data[i + 2];
      }
      out[i + 3] = 255;
    }
  return { w: base.w, h: base.h, data: out };
}

function checker(w: number, h: number, a: [number, number, number], b: [number, number, number], cell = 4): PixelImage {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = ((x / cell) | 0) + ((y / cell) | 0) & 1 ? a : b;
      const i = (y * w + x) * 4;
      data[i] = c[0];
      data[i + 1] = c[1];
      data[i + 2] = c[2];
      data[i + 3] = 255;
    }
  return { w, h, data };
}

export const MISSING_IMAGE: PixelImage = checker(16, 16, [255, 0, 220], [30, 0, 30]);

/** Magenta placeholder sprite sheet (16×24, idle_down). */
export function missingSheet(id: string): SpriteSheet {
  const img = checker(16, 24, [255, 0, 220], [30, 0, 30]);
  // carve a rough silhouette so it reads as "a thing standing here"
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 16; x++) {
      const inside = (y < 9 && Math.hypot(x - 7.5, y - 4.5) < 4.5) || (y >= 9 && x >= 3 && x <= 12);
      if (!inside) img.data[(y * 16 + x) * 4 + 3] = 0;
    }
  return { id: `missing:${id}`, image: img, frameW: 16, frameH: 24, anims: { idle_down: { frames: [0], fps: 1 } } };
}

export interface TileTex {
  /** Atlas (variants laid out horizontally) or the single image. */
  map: THREE.DataTexture;
  emissiveMap: THREE.DataTexture | null;
  /** Number of horizontal cells (1 + variants). */
  cells: number;
  /** Source image size in px (one cell). */
  w: number;
  h: number;
  animated: boolean;
  missing: boolean;
}

export interface SpriteTex {
  key: string;
  sheet: SpriteSheet;
  map: THREE.DataTexture;
  glow: THREE.DataTexture | null;
  depth: THREE.MeshDepthMaterial;
  cols: number;
  rows: number;
  missing: boolean;
}

interface AnimEntry {
  tex: THREE.DataTexture;
  frames: PixelImage[];
  fps: number;
  current: number;
}

export function characterKey(o: CharacterOpts): string {
  return `char:${o.skin}|${o.hairStyle}|${o.hairColor}|${o.outfit}|${o.outfitColor ?? ''}|${o.accentColor ?? ''}|${o.build ?? ''}|${o.accessory ?? ''}`;
}

/**
 * Engine-lifetime texture cache. Lookups never throw; missing ids yield the magenta placeholder and one warning.
 */
export class TextureBank {
  private tiles = new Map<string, TileTex>();
  private repeats = new Map<string, TileTex>();
  private sprites = new Map<string, SpriteTex>();
  private images = new Map<PixelImage, THREE.DataTexture>();
  private anims: AnimEntry[] = [];
  private time = 0;

  constructor(private art: () => ArtLibrary, private warnOnce: (key: string, msg: string) => void) {}

  private def(id: string): TextureDef | undefined {
    if (id.startsWith('#')) return solidDef(id);
    try {
      return this.art().texture(id);
    } catch (e) {
      console.warn(`[textures] art.texture("${id}") threw`, e);
      return undefined;
    }
  }

  /** Tile atlas: variants laid out horizontally. Animated textures use frame data instead of variants. */
  tile(id: string): TileTex {
    const hit = this.tiles.get(id);
    if (hit) return hit;
    const def = this.def(id);
    let tt: TileTex;
    if (!def) {
      this.warnOnce(`tex:${id}`, `[textures] missing texture "${id}" (magenta placeholder)`);
      tt = { map: makeDataTexture(flipRows(MISSING_IMAGE), 16, 16, true), emissiveMap: null, cells: 1, w: 16, h: 16, animated: false, missing: true };
    } else if (def.frames && def.frames.length > 1) {
      tt = this.repeat(id);
    } else {
      const imgs = [def.image, ...(def.variants ?? [])].filter((im) => im.w === def.image.w && im.h === def.image.h);
      if (imgs.length === 1) tt = this.repeat(id);
      else {
        const atlas = atlasOf(imgs);
        const em = def.emissive ? atlasOf(imgs.map((im) => emissiveImage(im, def.emissive!))) : null;
        tt = {
          map: makeDataTexture(flipRows(atlas), atlas.w, atlas.h, false),
          emissiveMap: em ? makeDataTexture(flipRows(em), em.w, em.h, false) : null,
          cells: imgs.length,
          w: def.image.w,
          h: def.image.h,
          animated: false,
          missing: false,
        };
      }
    }
    this.tiles.set(id, tt);
    return tt;
  }

  /** Single image with RepeatWrapping (props, world-space UVs). Animated if the def has frames. */
  repeat(id: string): TileTex {
    const hit = this.repeats.get(id);
    if (hit) return hit;
    const def = this.def(id);
    let tt: TileTex;
    if (!def) {
      this.warnOnce(`tex:${id}`, `[textures] missing texture "${id}" (magenta placeholder)`);
      tt = { map: makeDataTexture(flipRows(MISSING_IMAGE), 16, 16, true), emissiveMap: null, cells: 1, w: 16, h: 16, animated: false, missing: true };
    } else {
      const map = makeDataTexture(flipRows(def.image), def.image.w, def.image.h, true);
      const em = def.emissive ? makeDataTexture(flipRows(emissiveImage(def.image, def.emissive)), def.image.w, def.image.h, true) : null;
      const animated = !!def.frames && def.frames.length > 1;
      if (animated) this.anims.push({ tex: map, frames: def.frames!.filter((f) => f.w === def.image.w && f.h === def.image.h), fps: def.fps ?? 4, current: 0 });
      tt = { map, emissiveMap: em, cells: 1, w: def.image.w, h: def.image.h, animated, missing: false };
    }
    this.repeats.set(id, tt);
    if (!this.tiles.has(id) && (tt.missing || tt.animated)) this.tiles.set(id, tt);
    return tt;
  }

  /** Sprite sheet by id or paper-doll options. */
  sprite(ref: string | { character: CharacterOpts }): SpriteTex {
    const key = typeof ref === 'string' ? ref : characterKey(ref.character);
    const hit = this.sprites.get(key);
    if (hit) return hit;
    let sheet: SpriteSheet | undefined;
    try {
      sheet = typeof ref === 'string' ? this.art().sprite(ref) : this.art().character(ref.character);
    } catch (e) {
      console.warn(`[textures] art sprite lookup "${key}" threw`, e);
    }
    let missing = false;
    if (!sheet || !sheet.image || sheet.frameW <= 0 || sheet.frameH <= 0) {
      this.warnOnce(`sprite:${key}`, `[textures] missing sprite "${key}" (magenta placeholder)`);
      sheet = missingSheet(key);
      missing = true;
    }
    const map = makeDataTexture(flipRows(sheet.image), sheet.image.w, sheet.image.h, false);
    let glow: THREE.DataTexture | null = null;
    if (sheet.emissive && sheet.emissive.w === sheet.image.w && sheet.emissive.h === sheet.image.h)
      glow = makeDataTexture(flipRows(sheet.emissive), sheet.image.w, sheet.image.h, false, false);
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5 });
    depth.userData.shared = true;
    const st: SpriteTex = {
      key,
      sheet,
      map,
      glow,
      depth,
      cols: Math.max(1, Math.floor(sheet.image.w / sheet.frameW)),
      rows: Math.max(1, Math.floor(sheet.image.h / sheet.frameH)),
      missing,
    };
    this.sprites.set(key, st);
    return st;
  }

  /** Texture for an arbitrary PixelImage (cached by object identity). */
  image(img: PixelImage, repeat = false): THREE.DataTexture {
    const hit = this.images.get(img);
    if (hit) return hit;
    const t = imageTexture(img, repeat);
    this.images.set(img, t);
    return t;
  }

  /** Advance animated textures (called every tick). */
  tick(dt: number): void {
    this.time += dt;
    for (const a of this.anims) {
      if (!a.frames.length) continue;
      const f = Math.floor(this.time * a.fps) % a.frames.length;
      if (f !== a.current) {
        a.current = f;
        flipRows(a.frames[f], a.tex.image.data as Uint8Array);
        a.tex.needsUpdate = true;
      }
    }
  }

  /** Free everything (art library swapped). */
  clear(): void {
    const seen = new Set<THREE.Texture>();
    const free = (t: THREE.Texture | null) => {
      if (t && !seen.has(t)) {
        seen.add(t);
        t.dispose();
      }
    };
    for (const t of this.tiles.values()) free(t.map), free(t.emissiveMap);
    for (const t of this.repeats.values()) free(t.map), free(t.emissiveMap);
    for (const s of this.sprites.values()) {
      free(s.map);
      free(s.glow);
      s.depth.dispose();
    }
    for (const t of this.images.values()) free(t);
    this.tiles.clear();
    this.repeats.clear();
    this.sprites.clear();
    this.images.clear();
    this.anims = [];
  }
}

const SOLID_DEFS = new Map<string, TextureDef>();
/** A '#hex' texture id is a 16×16 solid-colour texture (tile legends, props). Invalid colours give magenta. */
function solidDef(hex: string): TextureDef {
  const hit = SOLID_DEFS.get(hex);
  if (hit) return hit;
  let r = 255, g = 0, b = 220;
  const h = hex.slice(1);
  const full = h.length === 3 || h.length === 4 ? h.split('').slice(0, 3).map((c) => c + c).join('') : h.slice(0, 6);
  if (/^[0-9a-fA-F]{6}$/.test(full)) {
    r = parseInt(full.slice(0, 2), 16);
    g = parseInt(full.slice(2, 4), 16);
    b = parseInt(full.slice(4, 6), 16);
  } else console.warn(`[textures] bad colour texture id "${hex}" (magenta)`);
  const data = new Uint8ClampedArray(16 * 16 * 4);
  for (let i = 0; i < 256; i++) {
    data[i * 4] = r;
    data[i * 4 + 1] = g;
    data[i * 4 + 2] = b;
    data[i * 4 + 3] = 255;
  }
  const def = { id: hex, image: { w: 16, h: 16, data } } as TextureDef;
  SOLID_DEFS.set(hex, def);
  return def;
}

function atlasOf(imgs: PixelImage[]): PixelImage {
  const w = imgs[0].w, h = imgs[0].h;
  const W = w * imgs.length;
  const data = new Uint8ClampedArray(W * h * 4);
  imgs.forEach((im, k) => {
    for (let y = 0; y < h; y++) data.set(im.data.subarray(y * w * 4, (y + 1) * w * 4), (y * W + k * w) * 4);
  });
  return { w: W, h, data };
}
