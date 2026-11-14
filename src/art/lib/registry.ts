// Lazy art registries + the ArtLibrary implementation (src/contracts/art.ts).
// Content modules call define*() inside their install(); nothing is generated
// until first requested, then cached. lib never imports content: characters,
// portraits and the logo are supplied by registered generator functions.

import type {
  ArtLibrary, CharacterOpts, IconDef, PixelImage, PortraitDef, SpriteSheet, TextureDef,
} from '../../contracts/art';
import { createImage } from './image';
import { rect, ellipse } from './draw';
import { drawText, textWidth } from './font';

type Factory<T> = () => T;

class LazyRegistry<T extends { id: string }> {
  private factories = new Map<string, Factory<T>>();
  private cache = new Map<string, T>();
  private failed = new Set<string>();
  constructor(private kind: string) {}
  define(id: string, f: Factory<T>): void {
    this.factories.set(id, f);
    this.cache.delete(id);
    this.failed.delete(id);
  }
  has(id: string): boolean {
    return this.factories.has(id);
  }
  get(id: string): T | undefined {
    const hit = this.cache.get(id);
    if (hit) return hit;
    const f = this.factories.get(id);
    if (!f || this.failed.has(id)) return undefined;
    try {
      const v = f();
      if (v.id !== id) v.id = id;
      this.cache.set(id, v);
      return v;
    } catch (e) {
      // A throwing generator is a real bug: report it, but never crash the game.
      this.failed.add(id);
      console.error(`[art] ${this.kind} generator "${id}" threw:`, e);
      return undefined;
    }
  }
  list(): string[] {
    return [...this.factories.keys()].sort();
  }
  clearCache(): void {
    this.cache.clear();
    this.failed.clear();
  }
}

const sprites = new LazyRegistry<SpriteSheet>('sprite');
const textures = new LazyRegistry<TextureDef>('texture');
const portraits = new LazyRegistry<PortraitDef>('portrait');
const icons = new LazyRegistry<IconDef>('icon');

/** Register a sprite sheet generator. Call inside a content module's install(). */
export function defineSprite(id: string, f: Factory<SpriteSheet>): void { sprites.define(id, f); }
/** Register a texture generator. */
export function defineTexture(id: string, f: Factory<TextureDef>): void { textures.define(id, f); }
/** Register a 48×48 portrait generator. */
export function definePortrait(id: string, f: Factory<PortraitDef>): void { portraits.define(id, f); }
/** Register a 12×12 / 16×16 icon generator. */
export function defineIcon(id: string, f: Factory<IconDef>): void { icons.define(id, f); }

export function hasSprite(id: string): boolean { return sprites.has(id); }
export function hasTexture(id: string): boolean { return textures.has(id); }

export type CharacterGenerator = (opts: CharacterOpts) => SpriteSheet;
export type CharacterPortraitGenerator = (opts: CharacterOpts) => PortraitDef;
export type LogoGenerator = () => PixelImage;

let charGen: CharacterGenerator | undefined;
let charPortraitGen: CharacterPortraitGenerator | undefined;
let logoGen: LogoGenerator | undefined;
const charCache = new Map<string, SpriteSheet>();
const charPortraitCache = new Map<string, PortraitDef>();
let logoCache: PixelImage | undefined;

/** The characters module registers the paper-doll generator here. */
export function setCharacterGenerator(f: CharacterGenerator): void { charGen = f; charCache.clear(); }
/** The portraits module registers the paper-doll portrait generator here. */
export function setCharacterPortraitGenerator(f: CharacterPortraitGenerator): void { charPortraitGen = f; charPortraitCache.clear(); }
/** The logo module registers the title logo generator here. */
export function setLogoGenerator(f: LogoGenerator): void { logoGen = f; logoCache = undefined; }

/** Stable cache key for CharacterOpts (sorted keys, defaults filled). */
export function characterKey(o: CharacterOpts): string {
  const full: Record<string, unknown> = {
    accessory: 'none', build: 'average', accentColor: '', outfitColor: '', ...o,
  };
  return Object.keys(full).sort().map((k) => `${k}=${String(full[k] ?? '')}`).join('|');
}

/** Drop every cached image (dev tooling / hot reload). */
export function clearArtCache(): void {
  sprites.clearCache(); textures.clearCache(); portraits.clearCache(); icons.clearCache();
  charCache.clear(); charPortraitCache.clear(); logoCache = undefined;
}

// ---------------------------------------------------------------- placeholders (never throw)

function placeholderCharacter(): SpriteSheet {
  const image = createImage(16, 24);
  ellipse(image, 7.5, 5, 3, 3, '#ff00ff');
  rect(image, 4, 9, 8, 10, '#ff00ff');
  rect(image, 5, 19, 2, 4, '#ff00ff');
  rect(image, 9, 19, 2, 4, '#ff00ff');
  return { id: 'placeholder_character', image, frameW: 16, frameH: 24, anims: { idle_down: { frames: [0], fps: 1 } } };
}

function placeholderPortrait(): PortraitDef {
  const image = createImage(48, 48, '#1b2448');
  ellipse(image, 23.5, 22, 12, 13, '#ff00ff');
  rect(image, 8, 38, 32, 10, '#ff00ff');
  return { id: 'placeholder_portrait', image };
}

function placeholderLogo(): PixelImage {
  const text = 'SIGNALFALL';
  const s = 3;
  const w = textWidth(text, s) + 8, h = 5 * s + 8;
  const img = createImage(w, h);
  drawText(img, text, 5, 5, '#0e4560', s);
  drawText(img, text, 4, 4, '#6fe6ff', s);
  return img;
}

// ---------------------------------------------------------------- ArtLibrary

/**
 * Build an ArtLibrary over the registries. `ensure` is called before every
 * access (src/art/index.ts uses it to run all install() functions once, lazily).
 */
export function createArtLibrary(ensure: () => void = () => {}): ArtLibrary {
  return {
    sprite(id) { ensure(); return sprites.get(id); },
    texture(id) { ensure(); return textures.get(id); },
    portrait(id) { ensure(); return portraits.get(id); },
    icon(id) { ensure(); return icons.get(id); },
    character(opts) {
      ensure();
      const key = characterKey(opts);
      let s = charCache.get(key);
      if (s) return s;
      try {
        s = charGen ? charGen(opts) : placeholderCharacter();
      } catch (e) {
        console.error('[art] character generator threw:', e);
        s = placeholderCharacter();
      }
      charCache.set(key, s);
      return s;
    },
    characterPortrait(opts) {
      ensure();
      const key = characterKey(opts);
      let p = charPortraitCache.get(key);
      if (p) return p;
      try {
        p = charPortraitGen ? charPortraitGen(opts) : placeholderPortrait();
      } catch (e) {
        console.error('[art] character portrait generator threw:', e);
        p = placeholderPortrait();
      }
      charPortraitCache.set(key, p);
      return p;
    },
    logo() {
      ensure();
      if (logoCache) return logoCache;
      try {
        logoCache = logoGen ? logoGen() : placeholderLogo();
      } catch (e) {
        console.error('[art] logo generator threw:', e);
        logoCache = placeholderLogo();
      }
      return logoCache;
    },
    listSprites() { ensure(); return sprites.list(); },
    listTextures() { ensure(); return textures.list(); },
    listPortraits() { ensure(); return portraits.list(); },
    listIcons() { ensure(); return icons.list(); },
  };
}
