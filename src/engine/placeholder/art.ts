// Built-in placeholder ArtLibrary so the engine runs standalone (the real one comes from src/art via
// engine.setArt). Provides paper-doll characters + portraits, a hover drone, a few neutral textures and icons.
// Unknown ids return undefined: the engine then shows its magenta placeholder and warns once.

import type { ArtLibrary, CharacterOpts, IconDef, PixelImage, PortraitDef, SpriteSheet, TextureDef } from '../../contracts/art';
import { packSheet, Pix, pnoise, rgba, shadeRGBA, type RGBA } from './pixels';

const SKINS: [string, string, string][] = [
  ['#f6d2b8', '#e0a987', '#b97a59'],
  ['#e9b48f', '#c88a63', '#9a5f42'],
  ['#c58c62', '#9b623f', '#6e4129'],
  ['#8d5a3b', '#6a4029', '#43281a'],
];

const OUTFIT_DEFAULT: Record<string, string> = {
  casual: '#2fb7d6', cadet: '#1b2448', dress_uniform: '#1b2448', jumpsuit: '#d9822b', suit: '#d6dde9', suit_helmet: '#d6dde9',
  labcoat: '#f2f5fb', officer: '#2f3a1c', colonist: '#8d8a9c', guard: '#556b2f', chef: '#f2f5fb', pilot: '#6a3fb5', kid: '#ff8a3d',
};

type Dir = 'down' | 'up' | 'right';

/** One 16×24 character frame. pose: 0 idle, 1 idle-breathe, 2 step A, 3 step B. */
function charFrame(o: CharacterOpts, dir: Dir, pose: number): Pix {
  const p = new Pix(16, 24);
  const skin = SKINS[o.skin] ?? SKINS[1];
  const hair = rgba(o.hairColor || '#3b2a20');
  const outfit = rgba(o.outfitColor ?? OUTFIT_DEFAULT[o.outfit] ?? '#2fb7d6');
  const accent = rgba(o.accentColor ?? '#ffb85c');
  const suit = o.outfit === 'suit' || o.outfit === 'suit_helmet';
  const helmet = o.outfit === 'suit_helmet';
  const pants = suit ? shadeRGBA(outfit, 0.85) : o.outfit === 'labcoat' || o.outfit === 'chef' ? rgba('#3a3f55') : shadeRGBA(outfit, 0.6);
  const bob = pose === 1 ? 1 : pose >= 2 ? -1 + 1 : 0;
  const hy = 1 + bob; // head top
  // legs
  const lA = pose === 2 ? -1 : 0, lB = pose === 3 ? -1 : 0;
  if (dir === 'right') {
    p.rect(6, 18 + lA, 3, 4, pants).rect(6, 22 + lA, 4, 1, '#2a2d3d');
    p.rect(8, 18 + lB, 3, 4, shadeRGBA(pants, 0.85)).rect(8, 22 + lB, 4, 1, '#2a2d3d');
  } else {
    p.rect(5, 18 + lA, 3, 4, pants).rect(5, 22 + lA, 3, 1, '#2a2d3d');
    p.rect(8, 18 + lB, 3, 4, pants).rect(8, 22 + lB, 3, 1, '#2a2d3d');
  }
  // torso
  const ty = 11 + bob;
  if (dir === 'right') p.rect(5, ty, 6, 8, outfit);
  else p.rect(4, ty, 8, 8, outfit);
  if (o.outfit === 'labcoat' || o.outfit === 'chef') p.rect(dir === 'right' ? 5 : 4, ty + 6, dir === 'right' ? 6 : 8, 3, outfit);
  if (dir === 'down') {
    p.rect(7, ty, 2, 2, suit ? accent : rgba(skin[1]));
    if (suit) p.rect(4, ty + 3, 8, 1, accent).rect(9, ty + 4, 2, 2, rgba('#6fe6ff'));
    if (o.outfit === 'cadet' || o.outfit === 'dress_uniform' || o.outfit === 'officer') p.set(5, ty + 2, accent).set(10, ty + 2, accent);
  }
  if (dir === 'up' && suit) p.rect(5, ty + 1, 6, 4, shadeRGBA(outfit, 0.8));
  // arms
  const sw = pose === 2 ? 1 : pose === 3 ? -1 : 0;
  if (dir === 'right') p.rect(7, ty + 1 + sw, 2, 6, shadeRGBA(outfit, 0.85)).rect(7, ty + 6 + sw, 2, 1, rgba(skin[0]));
  else {
    p.rect(3, ty + 1 + sw, 1, 6, shadeRGBA(outfit, 0.9)).set(3, ty + 7 + sw, rgba(skin[0]));
    p.rect(12, ty + 1 - sw, 1, 6, shadeRGBA(outfit, 0.9)).set(12, ty + 7 - sw, rgba(skin[0]));
  }
  // head
  if (helmet) {
    p.oval(3, hy, 10, 11, '#e7ebf5');
    if (dir === 'down') p.rect(5, hy + 3, 6, 4, '#2b3f6b').rect(6, hy + 3, 2, 1, '#7fd8ff');
    if (dir === 'right') p.rect(8, hy + 3, 4, 4, '#2b3f6b').rect(9, hy + 3, 2, 1, '#7fd8ff');
  } else {
    p.oval(3, hy + 1, 10, 10, skin[0]);
    const hs = o.hairStyle;
    if (hs !== 'bald') {
      if (dir === 'up') p.oval(3, hy, 10, 10, hair);
      else {
        p.rect(4, hy + 1, 8, 3, hair).rect(3, hy + 2, 1, hs === 'buzz' ? 2 : 4, hair).rect(12, hy + 2, 1, hs === 'buzz' ? 2 : 4, hair);
        if (dir === 'right') p.rect(3, hy + 2, 4, 6, hair);
      }
      if (hs === 'long' || hs === 'braids') p.rect(dir === 'right' ? 3 : 3, hy + 4, dir === 'right' ? 3 : 10, 6, hair);
      if (hs === 'ponytail' && dir !== 'down') p.rect(dir === 'right' ? 2 : 7, hy + 4, 2, 5, hair);
      if (hs === 'bun') p.oval(6, hy - 1, 4, 3, hair);
      if (hs === 'afro' || hs === 'curly') p.oval(2, hy - 1, 12, hs === 'afro' ? 9 : 7, hair);
      if (hs === 'mohawk') p.rect(7, hy - 1, 2, 4, hair);
      if ((hs === 'afro' || hs === 'curly') && dir !== 'up') p.rect(4, hy + 5, 8, 5, skin[0]);
    }
    if (dir === 'down') {
      p.set(5, hy + 6, '#1b1d2b').set(10, hy + 6, '#1b1d2b').set(5, hy + 5, '#ffffff').set(10, hy + 5, '#ffffff');
      p.set(4, hy + 8, rgba(skin[1])).set(11, hy + 8, rgba(skin[1]));
      if (o.accessory === 'glasses') p.rect(4, hy + 5, 3, 2, '#3a3f55').rect(9, hy + 5, 3, 2, '#3a3f55');
      if (o.accessory === 'beard') p.rect(5, hy + 8, 6, 2, hair);
    } else if (dir === 'right') {
      p.set(10, hy + 6, '#1b1d2b').set(10, hy + 5, '#ffffff').set(12, hy + 7, rgba(skin[1]));
    }
    if (o.accessory === 'cap') p.rect(3, hy, 10, 3, accent).rect(dir === 'right' ? 11 : 4, hy + 3, dir === 'right' ? 3 : 8, 1, shadeRGBA(accent, 0.7));
    if (o.accessory === 'headset') p.rect(dir === 'right' ? 6 : 2, hy + 5, 2, 3, '#3a3f55');
    if (o.accessory === 'visor' && dir !== 'up') p.rect(4, hy + 4, 8, 2, '#6fe6ff');
  }
  const s = o.build === 'small' ? p : p;
  return s.shadeEdges().outline();
}

export function paintCharacter(o: CharacterOpts): SpriteSheet {
  const dirs: Dir[] = ['down', 'up', 'right'];
  const frames: Pix[] = [];
  for (const d of dirs) for (let pose = 0; pose < 4; pose++) frames.push(charFrame(o, d, pose));
  const anims: SpriteSheet['anims'] = {};
  dirs.forEach((d, r) => {
    anims[`idle_${d}`] = { frames: [r * 4, r * 4 + 1], fps: 2 };
    anims[`walk_${d}`] = { frames: [r * 4 + 2, r * 4, r * 4 + 3, r * 4], fps: 8 };
  });
  return { id: `char:${o.outfit}`, image: packSheet(frames, 4), frameW: 16, frameH: 24, anims };
}

export function paintPortrait(o: CharacterOpts): PortraitDef {
  const p = new Pix(48, 48);
  const skin = SKINS[o.skin] ?? SKINS[1];
  const hair = o.hairColor || '#3b2a20';
  const outfit = o.outfitColor ?? OUTFIT_DEFAULT[o.outfit] ?? '#2fb7d6';
  p.oval(6, 34, 36, 22, outfit);
  p.rect(20, 30, 8, 8, skin[1]);
  if (o.outfit === 'suit_helmet') {
    p.oval(8, 4, 32, 32, '#e7ebf5');
    p.oval(13, 11, 22, 18, '#2b3f6b');
    p.rect(16, 13, 6, 2, '#7fd8ff');
  } else {
    if (o.hairStyle === 'afro' || o.hairStyle === 'curly') p.oval(7, 2, 34, 28, hair);
    if (o.hairStyle === 'long' || o.hairStyle === 'braids') p.rect(10, 14, 28, 22, hair);
    p.oval(11, 7, 26, 28, skin[0]);
    if (o.hairStyle !== 'bald') p.oval(10, 5, 28, 12, hair).rect(10, 10, 4, 10, hair).rect(34, 10, 4, 10, hair);
    if (o.hairStyle === 'bun') p.oval(19, 0, 10, 8, hair);
    if (o.hairStyle === 'mohawk') p.rect(21, 1, 6, 10, hair);
    p.rect(16, 20, 4, 3, '#1b1d2b').rect(28, 20, 4, 3, '#1b1d2b').set(16, 20, '#ffffff').set(28, 20, '#ffffff');
    p.rect(17, 17, 4, 1, hair).rect(27, 17, 4, 1, hair);
    p.rect(22, 25, 4, 2, skin[1]).rect(20, 29, 8, 1, skin[2]);
    p.rect(13, 25, 3, 2, rgba(skin[1], 160) as RGBA).rect(32, 25, 3, 2, rgba(skin[1], 160) as RGBA);
    if (o.accessory === 'glasses') p.rect(14, 18, 8, 6, '#3a3f55').rect(26, 18, 8, 6, '#3a3f55').rect(15, 19, 6, 4, '#6fe6ff').rect(27, 19, 6, 4, '#6fe6ff').rect(22, 20, 4, 1, '#3a3f55');
    if (o.accessory === 'beard') p.oval(14, 24, 20, 12, hair).rect(20, 28, 8, 2, skin[2]);
  }
  p.shadeEdges(1.08, 0.82).outline(0.3);
  return { id: 'portrait', image: p.image() };
}

/** Small white/cyan hover drone (16×16) with glowing lens: idle/move for down, up, right. */
export function paintDrone(body = '#f2f5fb', accent = '#6fe6ff'): SpriteSheet {
  const frames: Pix[] = [];
  const masks: Pix[] = [];
  const dirs: Dir[] = ['down', 'up', 'right'];
  for (const d of dirs)
    for (let f = 0; f < 4; f++) {
      const p = new Pix(16, 16);
      const m = new Pix(16, 16);
      const y = f % 2;
      p.oval(3, 3 + y, 10, 8, body);
      p.rect(2, 7 + y, 12, 2, '#a9b4c9');
      p.rect(4, 11 + y, 8, 1, '#7a849c');
      if (d === 'down') {
        p.oval(5, 4 + y, 6, 5, '#1b2448');
        p.oval(6, 5 + y, 4, 3, accent);
        m.oval(6, 5 + y, 4, 3, accent);
      } else if (d === 'right') {
        p.oval(8, 4 + y, 5, 5, '#1b2448');
        p.oval(9, 5 + y, 3, 3, accent);
        m.oval(9, 5 + y, 3, 3, accent);
      } else p.rect(6, 4 + y, 4, 1, accent), m.rect(6, 4 + y, 4, 1, accent);
      p.rect(7, 1 + y, 2, 2, '#7a849c');
      const blink = f === 1 || f === 3;
      p.set(7, 0 + y, blink ? accent : '#5b6378');
      if (blink) m.set(7, 0 + y, accent);
      p.shadeEdges().outline();
      frames.push(p);
      masks.push(m);
    }
  const anims: SpriteSheet['anims'] = {};
  dirs.forEach((d, r) => {
    anims[`idle_${d}`] = { frames: [r * 4, r * 4 + 1, r * 4 + 2, r * 4 + 3], fps: 3 };
    anims[`move_${d}`] = { frames: [r * 4, r * 4 + 2], fps: 6 };
  });
  return { id: 'engine_drone', image: packSheet(frames, 4), emissive: packSheet(masks, 4), frameW: 16, frameH: 16, anims, hover: 0.55 };
}

function noiseTex(id: string, base: string[], seed: number): TextureDef {
  const mk = (s: number) =>
    new Pix(16, 16)
      .each((x, y) => {
        const n = pnoise(x, y, s);
        return base[n < 0.5 ? 0 : n < 0.8 ? 1 : n < 0.95 ? 2 : 3] ?? base[0];
      })
      .image();
  return { id, image: mk(seed), variants: [mk(seed + 1), mk(seed + 2)] };
}

function iconImg(draw: (p: Pix) => void): PixelImage {
  const p = new Pix(12, 12);
  draw(p);
  return p.outline(0.35).image();
}

/** Pure raster of text in the 5×7 body font (used for the placeholder logo). */
function logoImage(): PixelImage {
  const p = new Pix(120, 20);
  const word = 'SIGNALFALL';
  const glyph: Record<string, string> = {
    S: '.####|#....|#....|.###.|....#|....#|####.', I: '###|.#.|.#.|.#.|.#.|.#.|###', G: '.###.|#...#|#....|#.###|#...#|#...#|.###.',
    N: '#...#|##..#|#.#.#|#..##|#...#|#...#|#...#', A: '.###.|#...#|#...#|#####|#...#|#...#|#...#', L: '#....|#....|#....|#....|#....|#....|#####',
    F: '#####|#....|#....|####.|#....|#....|#....',
  };
  let x = 2;
  for (const ch of word) {
    const rows = glyph[ch].split('|');
    rows.forEach((r, y) => [...r].forEach((c, i) => c === '#' && p.rect(x + i * 2, 3 + y * 2, 2, 2, y < 3 ? '#c8f8ff' : '#6fe6ff')));
    x += rows[0].length * 2 + 2;
  }
  return p.outline(0.3).image();
}

/** Create the built-in placeholder library. `extra` lets callers (the demo) add their own content. */
export function createPlaceholderArt(extra: Partial<{ sprites: Record<string, SpriteSheet>; textures: Record<string, TextureDef>; portraits: Record<string, PortraitDef>; icons: Record<string, IconDef> }> = {}): ArtLibrary {
  const sprites = new Map<string, SpriteSheet>(Object.entries(extra.sprites ?? {}));
  const textures = new Map<string, TextureDef>(Object.entries(extra.textures ?? {}));
  const portraits = new Map<string, PortraitDef>(Object.entries(extra.portraits ?? {}));
  const icons = new Map<string, IconDef>(Object.entries(extra.icons ?? {}));
  const lazySprites: Record<string, () => SpriteSheet> = { engine_drone: () => paintDrone() };
  const lazyTex: Record<string, () => TextureDef> = {
    engine_floor: () => noiseTex('engine_floor', ['#8d8a9c', '#a5a2b3', '#7d7a8e', '#c3c0ce'], 11),
    engine_wall: () => noiseTex('engine_wall', ['#5b6378', '#6b738a', '#4a5166', '#7a849c'], 21),
  };
  const lazyIcons: Record<string, () => PixelImage> = {
    star: () => iconImg((p) => p.rect(5, 1, 2, 10, '#ffe2a8').rect(1, 5, 10, 2, '#ffe2a8').rect(3, 3, 6, 6, '#ffb85c')),
    heart: () => iconImg((p) => p.oval(1, 2, 5, 5, '#ff5a5f').oval(6, 2, 5, 5, '#ff5a5f').rect(3, 5, 6, 3, '#ff5a5f').rect(5, 8, 2, 2, '#ff5a5f')),
    gear: () => iconImg((p) => p.oval(2, 2, 8, 8, '#a9b4c9').oval(4, 4, 4, 4, '#1b2448').rect(5, 0, 2, 12, '#a9b4c9').rect(0, 5, 12, 2, '#a9b4c9').oval(4, 4, 4, 4, '#1b2448')),
    signal: () => iconImg((p) => p.rect(1, 8, 2, 3, '#6fe6ff').rect(4, 6, 2, 5, '#6fe6ff').rect(7, 4, 2, 7, '#6fe6ff').rect(10, 1, 1, 10, '#6fe6ff')),
    scrap: () => iconImg((p) => p.rect(2, 3, 8, 6, '#a9b4c9').rect(3, 4, 3, 2, '#d6dde9').rect(7, 6, 2, 2, '#7a849c')),
  };
  const charCache = new Map<string, SpriteSheet>();
  const portraitCache = new Map<string, PortraitDef>();
  const key = (o: CharacterOpts) => JSON.stringify(o);
  let logo: PixelImage | null = null;
  return {
    sprite(id) {
      let s = sprites.get(id);
      if (!s && lazySprites[id]) sprites.set(id, (s = lazySprites[id]()));
      return s;
    },
    texture(id) {
      let t = textures.get(id);
      if (!t && lazyTex[id]) textures.set(id, (t = lazyTex[id]()));
      return t;
    },
    portrait(id) {
      return portraits.get(id);
    },
    icon(id) {
      let i = icons.get(id);
      if (!i && lazyIcons[id]) icons.set(id, (i = { id, image: lazyIcons[id]() }));
      return i;
    },
    character(o) {
      const k = key(o);
      let s = charCache.get(k);
      if (!s) charCache.set(k, (s = paintCharacter(o)));
      return s;
    },
    characterPortrait(o) {
      const k = key(o);
      let s = portraitCache.get(k);
      if (!s) portraitCache.set(k, (s = paintPortrait(o)));
      return s;
    },
    logo() {
      return (logo ??= logoImage());
    },
    listSprites: () => [...new Set([...sprites.keys(), ...Object.keys(lazySprites)])],
    listTextures: () => [...new Set([...textures.keys(), ...Object.keys(lazyTex)])],
    listPortraits: () => [...portraits.keys()],
    listIcons: () => [...new Set([...icons.keys(), ...Object.keys(lazyIcons)])],
  };
}
