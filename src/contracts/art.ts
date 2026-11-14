// ART CONTRACT — owned by the integrator. Do not edit from a feature agent; ask for changes in your report.
// Producer: src/art (pure TypeScript, NO DOM, NO three.js — must run in Node for PNG previews).
// Consumer: src/engine (turns PixelImage into THREE textures with NearestFilter).

/** Pixel density law: 16 texels = 1 world unit for every texture and sprite. */
export const PX_PER_UNIT = 16;

export interface PixelImage {
  w: number;
  h: number;
  /** RGBA, row-major, length = w*h*4. Sprites use alpha 0 or 255 only (alpha-tested). */
  data: Uint8ClampedArray;
}

export type Dir4 = 'down' | 'up' | 'left' | 'right';

export interface AnimDef {
  /** Frame indices into the sheet. Cells are frameW×frameH, numbered row-major from 0. */
  frames: number[];
  fps: number;
  /** Default true. */
  loop?: boolean;
}

export interface SpriteSheet {
  id: string;
  image: PixelImage;
  frameW: number;
  frameH: number;
  /** Ground anchor inside a frame, in px from the frame's top-left. Default (frameW/2, frameH). */
  anchorX?: number;
  anchorY?: number;
  /**
   * Named animations. Directional convention: `${name}_${dir}` — idle_down, walk_left, move_up...
   * If a `_left` animation is missing the engine mirrors `_right`. Every sheet must have at least `idle_down`.
   * Characters: idle_{dir} (2 frames), walk_{dir} (4 frames); optional sit_down, salute_down, wave_down, hurt, ko.
   * Robots/enemies: idle_{dir}, move_{dir}; optional ability, attack, hurt, standby, (enemies) die, hushed.
   */
  anims: Record<string, AnimDef>;
  /** Optional glow mask, same size as image (eyes, thrusters, screens, lenses). Non-zero alpha = emissive. */
  emissive?: PixelImage;
  /** Default hover height in world units (floating robots). Gameplay may override. */
  hover?: number;
}

export interface TextureDef {
  id: string;
  /** Usually 16×16. Wall/side textures may be 16×N. */
  image: PixelImage;
  /** Alternates for tile variety; the engine picks one per tile by hash(x, z). */
  variants?: PixelImage[];
  /** Animated frames (water, lava, screens). If present, `image` is frame 0. */
  frames?: PixelImage[];
  fps?: number;
  /** Optional glow mask (lava cracks, light strips, screens). */
  emissive?: PixelImage;
}

/** Dialogue portrait, 48×48. */
export interface PortraitDef {
  id: string;
  image: PixelImage;
}

/** UI icon, 12×12 or 16×16. */
export interface IconDef {
  id: string;
  image: PixelImage;
}

export type SkinTone = 0 | 1 | 2 | 3;
export type HairStyle =
  | 'short' | 'buzz' | 'curly' | 'long' | 'bun' | 'ponytail' | 'mohawk' | 'bald' | 'braids' | 'afro';
export type Outfit =
  | 'casual' | 'cadet' | 'dress_uniform' | 'jumpsuit' | 'suit' | 'suit_helmet'
  | 'labcoat' | 'officer' | 'colonist' | 'guard' | 'chef' | 'pilot' | 'kid';

export interface CharacterOpts {
  skin: SkinTone;
  hairStyle: HairStyle;
  hairColor: string;
  outfit: Outfit;
  /** Main outfit color (hex). For suits this is the accent stripe / paint. */
  outfitColor?: string;
  accentColor?: string;
  build?: 'average' | 'tall' | 'broad' | 'small';
  accessory?: 'none' | 'glasses' | 'beard' | 'headset' | 'cap' | 'visor';
}

export interface ArtLibrary {
  /** Static sprites by id (robots, enemies, named NPCs, props). Generated lazily and cached. */
  sprite(id: string): SpriteSheet | undefined;
  texture(id: string): TextureDef | undefined;
  portrait(id: string): PortraitDef | undefined;
  icon(id: string): IconDef | undefined;
  /** Paper-doll characters (player, family, crew, colonists). Cached by opts. */
  character(opts: CharacterOpts): SpriteSheet;
  /** 48×48 dialogue portrait matching a paper-doll character (player, generic crew). Cached by opts. */
  characterPortrait(opts: CharacterOpts): PortraitDef;
  /** Title logo "SIGNALFALL" as pixel art. */
  logo(): PixelImage;
  listSprites(): string[];
  listTextures(): string[];
  listPortraits(): string[];
  listIcons(): string[];
}
