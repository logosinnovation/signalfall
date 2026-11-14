// Per-scene environment: sky, sun, ambient, fog, post settings, ambient particles and camera framing.

import type { ParticlePreset } from './particles';
import type { SkyDef } from './sky';

export interface SunDef {
  /** Compass angle the light comes FROM, degrees. 0 = from the camera side (+Z), 90 = from +X (screen right),
   *  -90 = from -X (screen left). Default -40: front-left, so shadows fall back-right (toward -Z, +X). */
  azimuth?: number;
  /** Degrees above the horizon. Low = long shadows. Default 30. */
  elevation?: number;
  color?: string;
  intensity?: number;
  shadows?: boolean;
}

export interface GradeDef {
  exposure?: number;
  contrast?: number;
  saturation?: number;
  /** Multiplicative color tint (hex). */
  tint?: string;
  /** Shadow lift color (hex), blended into darks. */
  lift?: string;
  vignette?: number;
  grain?: number;
}

export interface CameraDef {
  /** Distance from the target in units (default 16: frames ~15 units across at 16:9). */
  distance?: number;
  /** Degrees below the horizon (default 50). */
  pitch?: number;
  /** Vertical FOV in degrees (default 32). */
  fov?: number;
  /** Look-ahead in seconds of velocity (default 0.25). */
  lead?: number;
}

export interface EnvDef {
  sky?: SkyDef;
  sun?: SunDef;
  /** Hemisphere ambient. */
  ambient?: { sky?: string; ground?: string; intensity?: number };
  fog?: { color: string; near: number; far: number } | null;
  /** Bloom: only bright emissives should cross the threshold. */
  bloom?: { strength?: number; radius?: number; threshold?: number };
  /** Tilt-shift blur strength 0..1 (0 = off). */
  tiltShift?: number;
  /** Focus line in screen uv y (0 bottom, 1 top). Default 0.47. */
  tiltFocus?: number;
  grade?: GradeDef;
  /** Ambient particles around the camera target. */
  particles?: (ParticlePreset | { preset: ParticlePreset; density?: number })[];
  camera?: CameraDef;
  /** Minimum brightness for sprites as a fraction of their albedo (readability floor), default 0.32. */
  spriteFloor?: number;
  /** Tone-mapping exposure, default 1.0. */
  exposure?: number;
  /** Colour of map gap voids (MapDef.voidColor wins). Default '#040509'. */
  voidColor?: string;
  /**
   * See-through occlusion: world geometry between the camera and the party dissolves (ordered dither) inside a soft
   * ellipse around each character. Default true. `false` turns it off for the scene; an object tunes it.
   */
  xray?: boolean | XrayDef;
}

export interface XrayDef {
  enabled?: boolean;
  /** Ellipse half-width in world units at the character (default 1.0). */
  radius?: number;
  /** Ellipse height / width ratio (default 1.45). */
  aspect?: number;
  /** Only geometry this far above the character's feet dissolves (default 0.6: steps and floors never do). */
  minHeight?: number;
  /** Dither strength at the ellipse centre, 0..1 (default 1: fully clear; 0.85 leaves a faint ghost of the wall). */
  strength?: number;
}

export interface ResolvedEnv {
  sky: SkyDef;
  sun: Required<SunDef>;
  ambient: { sky: string; ground: string; intensity: number };
  fog: { color: string; near: number; far: number } | null;
  bloom: { strength: number; radius: number; threshold: number };
  tiltShift: number;
  tiltFocus: number;
  grade: Required<GradeDef>;
  particles: (ParticlePreset | { preset: ParticlePreset; density?: number })[];
  camera: Required<CameraDef>;
  spriteFloor: number;
  exposure: number;
  voidColor: string;
  xray: Required<XrayDef>;
}

export const DEFAULT_ENV: ResolvedEnv = {
  sky: { top: '#05060f', mid: '#0b0e1f', bottom: '#1b2448', stars: 0, bodies: [] },
  sun: { azimuth: -40, elevation: 30, color: '#fff0d8', intensity: 2.6, shadows: true },
  ambient: { sky: '#a8b8ff', ground: '#3b2f4f', intensity: 0.9 },
  fog: null,
  bloom: { strength: 0.75, radius: 0.45, threshold: 1.05 },
  tiltShift: 0.6,
  tiltFocus: 0.47,
  grade: { exposure: 1, contrast: 1.05, saturation: 1.05, tint: '#ffffff', lift: '#000000', vignette: 0.4, grain: 0.02 },
  particles: [],
  camera: { distance: 16, pitch: 50, fov: 32, lead: 0.25 },
  spriteFloor: 0.32,
  exposure: 1,
  voidColor: '#040509',
  xray: { enabled: true, radius: 1.0, aspect: 1.45, minHeight: 0.6, strength: 1 },
};

function resolveXray(x: boolean | XrayDef | undefined): Required<XrayDef> {
  const d = DEFAULT_ENV.xray;
  if (x === undefined || x === true) return { ...d };
  if (x === false) return { ...d, enabled: false };
  return { ...d, ...x, enabled: x.enabled ?? true };
}

export function resolveEnv(e: EnvDef | undefined): ResolvedEnv {
  const d = DEFAULT_ENV;
  if (!e) return { ...d, sky: { ...d.sky }, particles: [], xray: { ...d.xray } };
  return {
    sky: { ...d.sky, ...(e.sky ?? {}) },
    sun: { ...d.sun, ...(e.sun ?? {}) },
    ambient: { ...d.ambient, ...(e.ambient ?? {}) },
    fog: e.fog === undefined ? d.fog : e.fog,
    bloom: { ...d.bloom, ...(e.bloom ?? {}) },
    tiltShift: e.tiltShift ?? d.tiltShift,
    tiltFocus: e.tiltFocus ?? d.tiltFocus,
    grade: { ...d.grade, ...(e.grade ?? {}) },
    particles: e.particles ?? [],
    camera: { ...d.camera, ...(e.camera ?? {}) },
    spriteFloor: e.spriteFloor ?? d.spriteFloor,
    exposure: e.exposure ?? d.exposure,
    voidColor: e.voidColor ?? d.voidColor,
    xray: resolveXray(e.xray),
  };
}
