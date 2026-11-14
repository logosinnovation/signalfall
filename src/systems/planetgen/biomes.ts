// Per-biome generation style: barrier materials, footstep materials, prop mix, environment, audio.
// Art ids follow the biome scheme in src/contracts/gameplay.ts ('t_<biome>_<role>', 'prop_<biome>_<role>').

import type { AmbienceId, MusicId } from '../../contracts/audio';
import type { Biome, ConflictType } from '../../contracts/gameplay';
import type { EnvDef, FootMat, ParticlePreset } from '../../engine/index';
import type { PlanetParticle } from './types';

export type LiquidKind = 'water' | 'lava' | 'acid';

export interface BiomeStyle {
  /** Material of region boundaries that are not gates: cliffs, open water, or the void (gas giants). */
  barrier: 'cliff' | 'liquid' | 'gap';
  /** Liquid kind for lakes and rivers. */
  liquid: LiquidKind;
  /** Chance that an ungated boundary is a river/lake shore instead of the main barrier. */
  riverChance: number;
  /** Wild (unused) macro cells: weights for cliff massif / lake / void. */
  wild: { cliff: number; liquid: number; gap: number };
  /** Material of the hazard-floor gate: lava/acid, or a non-walkable hazard tile. */
  hazardGate: 'lava' | 'acid' | 'hazard';
  groundMat: FootMat;
  pathMat: FootMat;
  /** Interior obstacles per 100 walkable tiles: rock outcrops (raised blocks) and ponds. */
  outcrops: number;
  ponds: number;
  /** Ground variety. */
  altThreshold: number;
  decoDensity: number;
  /** Decor props per 100 walkable tiles. */
  props: { big: number; small: number; plant: number; cluster: number; debris: number };
  /** Extra existing prop ids mixed into the biome's own (weight 0..1 of the matching role). */
  extras: { big?: string[]; small?: string[]; plant?: string[] };
  /** Props on cliff tops per 100 cliff tiles. */
  cliffTop: number;
  living: boolean;
  music: MusicId;
  ambience: AmbienceId;
  particles: PlanetParticle[];
  env: EnvDef;
}

const SUN = (azimuth: number, elevation: number, color: string, intensity: number) => ({ azimuth, elevation, color, intensity, shadows: true });

export const BIOME_STYLE: Readonly<Record<Biome, BiomeStyle>> = {
  terran: {
    barrier: 'cliff', liquid: 'water', riverChance: 0.3, wild: { cliff: 3, liquid: 2, gap: 0 }, hazardGate: 'hazard',
    groundMat: 'soft', pathMat: 'hard', outcrops: 0.8, ponds: 0.5, altThreshold: 0.6, decoDensity: 0.05,
    props: { big: 3.2, small: 2.2, plant: 5, cluster: 1.2, debris: 0.3 },
    extras: { big: ['prop_tree_round'], small: ['prop_rock_small', 'prop_bush'], plant: ['prop_flowers', 'prop_bush_berries'] },
    cliffTop: 9, living: true, music: 'planet_terran', ambience: 'wind', particles: ['dust'],
    env: {
      sky: { top: '#2f5f9e', mid: '#86bfe6', bottom: '#f1e3b4', stars: 0, bodies: [{ kind: 'moon', x: 0.8, y: 0.16, size: 0.1, color: '#e8ecf4' }] },
      sun: SUN(-40, 32, '#fff0d2', 2.7), ambient: { sky: '#bfe0ff', ground: '#4f5e2c', intensity: 0.95 },
      fog: { color: '#cfe4f0', near: 34, far: 90 }, grade: { tint: '#fff6e6', saturation: 1.12, contrast: 1.05, vignette: 0.38 },
    },
  },
  ocean: {
    barrier: 'liquid', liquid: 'water', riverChance: 0.8, wild: { cliff: 1, liquid: 5, gap: 0 }, hazardGate: 'hazard',
    groundMat: 'sand', pathMat: 'sand', outcrops: 0.5, ponds: 0.6, altThreshold: 0.58, decoDensity: 0.05,
    props: { big: 2.2, small: 2.4, plant: 3.5, cluster: 1.6, debris: 0.4 },
    extras: { big: ['prop_tree_palm'], small: ['prop_rock_small'] },
    cliffTop: 5, living: true, music: 'planet_terran', ambience: 'ocean', particles: ['sparkles'],
    env: {
      sky: { top: '#1d6aa6', mid: '#69c4de', bottom: '#d6f3ef', stars: 0, bodies: [{ kind: 'planet', x: 0.18, y: 0.14, size: 0.12, color: '#bfe8ff', color2: '#6fa8d8' }] },
      sun: SUN(-35, 36, '#fff6e0', 2.8), ambient: { sky: '#c8f0ff', ground: '#2a6a6a', intensity: 1.0 },
      fog: { color: '#bfe6ee', near: 32, far: 88 }, grade: { tint: '#f2fffd', saturation: 1.1, vignette: 0.36 },
    },
  },
  ice: {
    barrier: 'cliff', liquid: 'water', riverChance: 0.25, wild: { cliff: 3, liquid: 2, gap: 0 }, hazardGate: 'hazard',
    groundMat: 'snow', pathMat: 'snow', outcrops: 0.9, ponds: 0.4, altThreshold: 0.6, decoDensity: 0.04,
    props: { big: 2.0, small: 2.4, plant: 1.2, cluster: 1.4, debris: 0.3 },
    extras: {},
    cliffTop: 6, living: true, music: 'planet_cold', ambience: 'wind', particles: ['snow'],
    env: {
      sky: { top: '#34468a', mid: '#9aaee0', bottom: '#ebe6f8', stars: 30, bodies: [{ kind: 'sun', x: 0.22, y: 0.2, size: 0.09, color: '#f4f6ff' }] },
      sun: SUN(-45, 22, '#e6eeff', 2.4), ambient: { sky: '#d4e2ff', ground: '#6a6a9e', intensity: 1.0 },
      fog: { color: '#d2dcf4', near: 26, far: 78 }, grade: { tint: '#f0f4ff', saturation: 0.95, contrast: 1.04, vignette: 0.4 },
    },
  },
  magma: {
    barrier: 'cliff', liquid: 'lava', riverChance: 0.45, wild: { cliff: 2, liquid: 3, gap: 0 }, hazardGate: 'lava',
    groundMat: 'hard', pathMat: 'hard', outcrops: 1.0, ponds: 0.5, altThreshold: 0.57, decoDensity: 0.06,
    props: { big: 1.6, small: 2.6, plant: 0.6, cluster: 1.6, debris: 0.8 },
    extras: { small: ['prop_vent'] },
    cliffTop: 4, living: false, music: 'planet_hot', ambience: 'lava', particles: ['embers'],
    env: {
      sky: { top: '#12060a', mid: '#3c1310', bottom: '#8e2c12', stars: 60, bodies: [{ kind: 'planet', x: 0.76, y: 0.18, size: 0.16, color: '#ff8a3d', color2: '#7a2e10' }] },
      sun: SUN(-30, 28, '#ffb27e', 2.0), ambient: { sky: '#ff9a6a', ground: '#2a0a0a', intensity: 0.75 },
      fog: { color: '#3e1612', near: 24, far: 70 }, bloom: { strength: 0.95 }, grade: { tint: '#fff0e4', contrast: 1.1, vignette: 0.5, lift: '#1a0606' },
    },
  },
  gas: {
    barrier: 'gap', liquid: 'water', riverChance: 0, wild: { cliff: 0, liquid: 0, gap: 1 }, hazardGate: 'hazard',
    groundMat: 'metal', pathMat: 'metal', outcrops: 0.5, ponds: 0, altThreshold: 0.6, decoDensity: 0.05,
    props: { big: 1.2, small: 1.6, plant: 1.6, cluster: 1.2, debris: 0.5 },
    extras: {},
    cliffTop: 3, living: false, music: 'planet_strange', ambience: 'wind', particles: ['dust'],
    env: {
      sky: { top: '#5a3a8c', mid: '#d48cb0', bottom: '#ffd2a8', stars: 20, bodies: [{ kind: 'moon', x: 0.15, y: 0.2, size: 0.07, color: '#f2e6ff' }, { kind: 'ringed', x: 0.78, y: 0.12, size: 0.14, color: '#ffc08a', color2: '#9c6bff' }] },
      sun: SUN(-40, 30, '#ffe2c4', 2.5), ambient: { sky: '#ffd6e6', ground: '#6a4a8c', intensity: 1.05 },
      fog: { color: '#e8b2bc', near: 22, far: 64 }, grade: { tint: '#fff0f4', saturation: 1.08, vignette: 0.34 },
    },
  },
  desert: {
    barrier: 'cliff', liquid: 'water', riverChance: 0.1, wild: { cliff: 4, liquid: 1, gap: 0 }, hazardGate: 'hazard',
    groundMat: 'sand', pathMat: 'hard', outcrops: 0.9, ponds: 0.2, altThreshold: 0.56, decoDensity: 0.05,
    props: { big: 1.4, small: 2.6, plant: 1.6, cluster: 1.2, debris: 0.5 },
    extras: { small: ['prop_rock_small'], big: ['prop_rock_big'] },
    cliffTop: 3, living: true, music: 'planet_hot', ambience: 'wind', particles: ['sand'],
    env: {
      sky: { top: '#4778b6', mid: '#e6c48c', bottom: '#f8e0ae', stars: 0, bodies: [{ kind: 'sun', x: 0.7, y: 0.14, size: 0.1, color: '#fff2c8' }, { kind: 'moon', x: 0.2, y: 0.22, size: 0.05, color: '#f0d8c0' }] },
      sun: SUN(-38, 40, '#fff0c6', 3.0), ambient: { sky: '#ffe8c0', ground: '#8a5a2a', intensity: 0.95 },
      fog: { color: '#f0d8b0', near: 30, far: 86 }, grade: { tint: '#fff2dc', saturation: 1.05, contrast: 1.06, vignette: 0.4 },
    },
  },
  jungle: {
    barrier: 'cliff', liquid: 'water', riverChance: 0.4, wild: { cliff: 2, liquid: 2, gap: 0 }, hazardGate: 'hazard',
    groundMat: 'soft', pathMat: 'soft', outcrops: 0.7, ponds: 0.7, altThreshold: 0.55, decoDensity: 0.07,
    props: { big: 4.5, small: 2.0, plant: 7, cluster: 2.0, debris: 0.3 },
    extras: { big: ['prop_tree_round'], plant: ['prop_bush', 'prop_flowers'] },
    cliffTop: 12, living: true, music: 'planet_terran', ambience: 'jungle', particles: ['spores'],
    env: {
      sky: { top: '#16463a', mid: '#579a6a', bottom: '#c6e09e', stars: 0, bodies: [{ kind: 'planet', x: 0.82, y: 0.15, size: 0.13, color: '#ff8ad8', color2: '#6a3fb5' }] },
      sun: SUN(-42, 36, '#fff0c0', 2.5), ambient: { sky: '#c0ffd2', ground: '#2a3a1a', intensity: 0.9 },
      fog: { color: '#6e9c7c', near: 26, far: 76 }, grade: { tint: '#f4fff0', saturation: 1.15, vignette: 0.45 },
    },
  },
  barren: {
    barrier: 'cliff', liquid: 'acid', riverChance: 0.1, wild: { cliff: 4, liquid: 1, gap: 0 }, hazardGate: 'acid',
    groundMat: 'hard', pathMat: 'hard', outcrops: 1.0, ponds: 0.2, altThreshold: 0.58, decoDensity: 0.06,
    props: { big: 1.2, small: 2.8, plant: 0.4, cluster: 1.4, debris: 1.0 },
    extras: { big: ['prop_rock_big_moon'], small: ['prop_rock_small_moon'] },
    cliffTop: 3, living: false, music: 'planet_hot', ambience: 'wind', particles: ['dust'],
    env: {
      sky: { top: '#16162a', mid: '#46405a', bottom: '#8e6c5a', stars: 140, bodies: [{ kind: 'planet', x: 0.25, y: 0.16, size: 0.18, color: '#c4531e', color2: '#5b6378' }] },
      sun: SUN(-36, 24, '#ffe0c0', 2.5), ambient: { sky: '#c4bcd4', ground: '#3a2a2a', intensity: 0.85 },
      fog: null, grade: { tint: '#fbf2ec', saturation: 0.92, contrast: 1.08, vignette: 0.45 },
    },
  },
  toxic: {
    barrier: 'cliff', liquid: 'acid', riverChance: 0.45, wild: { cliff: 2, liquid: 3, gap: 0 }, hazardGate: 'acid',
    groundMat: 'soft', pathMat: 'soft', outcrops: 0.7, ponds: 0.8, altThreshold: 0.56, decoDensity: 0.07,
    props: { big: 2.4, small: 1.8, plant: 4.5, cluster: 2.2, debris: 0.5 },
    extras: {},
    cliffTop: 6, living: true, music: 'planet_strange', ambience: 'toxic', particles: ['spores'],
    env: {
      sky: { top: '#1c2a1a', mid: '#4c6a3a', bottom: '#a2b860', stars: 10, bodies: [{ kind: 'planet', x: 0.7, y: 0.18, size: 0.12, color: '#9c6bff', color2: '#3b1f6b' }] },
      sun: SUN(-40, 30, '#eaffb2', 2.2), ambient: { sky: '#d2ffa2', ground: '#3a1a4a', intensity: 0.9 },
      fog: { color: '#7c9a4c', near: 22, far: 68 }, grade: { tint: '#f6ffe8', saturation: 1.08, vignette: 0.5, lift: '#140a1a' },
    },
  },
  crystal: {
    barrier: 'cliff', liquid: 'water', riverChance: 0.2, wild: { cliff: 4, liquid: 1, gap: 0 }, hazardGate: 'hazard',
    groundMat: 'hard', pathMat: 'hard', outcrops: 1.0, ponds: 0.3, altThreshold: 0.58, decoDensity: 0.06,
    props: { big: 2.4, small: 2.2, plant: 1.6, cluster: 2.0, debris: 0.3 },
    extras: {},
    cliffTop: 6, living: false, music: 'planet_cold', ambience: 'crystal_hum', particles: ['sparkles'],
    env: {
      sky: { top: '#0a0a2c', mid: '#2a2a6c', bottom: '#6c5ab2', stars: 220, bodies: [{ kind: 'ringed', x: 0.74, y: 0.16, size: 0.18, color: '#6fe6ff', color2: '#d2b8ff' }], nebula: { color: '#6a3fb5', color2: '#2fb7d6', strength: 0.5 } },
      sun: SUN(-40, 26, '#e2e8ff', 2.2), ambient: { sky: '#a4c2ff', ground: '#3a1a5a', intensity: 0.95 },
      fog: { color: '#2c2a62', near: 28, far: 80 }, bloom: { strength: 0.9 }, grade: { tint: '#f2f0ff', saturation: 1.1, vignette: 0.45 },
    },
  },
};

/** Engine particle preset for a semantic particle (the engine has no sand/spores/ash presets yet). */
export const PARTICLE_PRESET: Readonly<Record<PlanetParticle, ParticlePreset>> = {
  snow: 'snow', embers: 'embers', spores: 'sparkles', sand: 'dust', sparkles: 'sparkles', dust: 'dust', rain: 'rain', ash: 'smoke',
};

/** Conflict overrides for ambience and particles. */
export function conflictAudio(conflict: ConflictType): { ambience?: AmbienceId; particles?: PlanetParticle[] } {
  if (conflict === 'storm_season') return { ambience: 'storm', particles: ['rain'] };
  if (conflict === 'flooding') return { particles: ['rain'] };
  if (conflict === 'quake') return { particles: ['dust'] };
  return {};
}

/** Biome art ids. */
export const tex = (biome: Biome, role: string): string => `t_${biome}_${role}`;
export const prop = (biome: Biome, role: string): string => `prop_${biome}_${role}`;

/** Texture for a liquid kind in this biome (the biome's own liquid when it matches, else a shared one). */
export function liquidTex(biome: Biome, kind: LiquidKind): string {
  if (BIOME_STYLE[biome].liquid === kind) return tex(biome, 'liquid');
  return kind === 'lava' ? 't_lava' : kind === 'acid' ? 't_acid' : 't_terran_water';
}
