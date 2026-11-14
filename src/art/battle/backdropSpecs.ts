// Data for the engagement backdrops: colours (top to horizon / dark to light) and which decor each place uses.
import type { Color } from '../lib/index';

export type FarKind = 'hills' | 'peaks' | 'mesa' | 'dunes' | 'waves' | 'crystals' | 'trees' | 'stacks' | 'clouds' | 'spires' | 'none';
export type SkyKind = 'sun' | 'stars' | 'clouds' | 'bands' | 'aurora' | 'ring' | 'embers' | 'haze' | 'blast' | 'none';
export type GroundKind = 'grass' | 'pebbles' | 'ripples' | 'ice' | 'lava' | 'shards' | 'puddles' | 'ash' | 'deck' | 'none';

export interface Spec {
  seed: number;
  /** Sky colours, top to horizon. */
  sky: Color[];
  /** Ground colours, dark to light. */
  ground: Color[];
  /** Colour of the far silhouette (hills etc.), also used for the haze line. */
  far: Color;
  farKind: FarKind;
  skyKind: SkyKind;
  groundKind: GroundKind;
  /** Accent for decor (sun colour, glow, crystals). */
  accent: Color;
}

export const SPECS: Record<string, Spec> = {
  terran: { seed: 11, sky: ['#3a72c4', '#8fc6e8', '#d6f0f4'], ground: ['#294a2c', '#44763a', '#7aa84e'], far: '#6a8f9a', farKind: 'hills', skyKind: 'clouds', groundKind: 'grass', accent: '#fff2b0' },
  ocean: { seed: 12, sky: ['#2866a8', '#7cc0dc', '#cdf0ea'], ground: ['#22505e', '#3a8490', '#78c0b8'], far: '#4c8ca4', farKind: 'waves', skyKind: 'clouds', groundKind: 'ripples', accent: '#fff6c4' },
  ice: { seed: 13, sky: ['#5c84bc', '#a8c8e8', '#eaf6ff'], ground: ['#7a9cbc', '#aecbe2', '#e6f4ff'], far: '#9db8d6', farKind: 'peaks', skyKind: 'aurora', groundKind: 'ice', accent: '#8ff0d8' },
  magma: { seed: 14, sky: ['#1c080c', '#6a1e14', '#e0661e'], ground: ['#181012', '#38221e', '#6a3a28'], far: '#2a1214', farKind: 'peaks', skyKind: 'embers', groundKind: 'lava', accent: '#ffb23a' },
  gas: { seed: 15, sky: ['#34266a', '#9a5a98', '#f0b070'], ground: ['#5a4a84', '#9a80a8', '#e8c6a4'], far: '#7a5a90', farKind: 'clouds', skyKind: 'bands', groundKind: 'deck', accent: '#ffe0a8' },
  desert: { seed: 16, sky: ['#3f80b8', '#9ccce0', '#f4e0a8'], ground: ['#9a6a34', '#cc9a58', '#ecc886'], far: '#b88a58', farKind: 'dunes', skyKind: 'sun', groundKind: 'ripples', accent: '#fff0b8' },
  jungle: { seed: 17, sky: ['#25604e', '#6ab890', '#c4e8b0'], ground: ['#1c3820', '#34602c', '#609c3e'], far: '#2c5a3e', farKind: 'trees', skyKind: 'haze', groundKind: 'grass', accent: '#e6ffb0' },
  barren: { seed: 18, sky: ['#14162a', '#4a4a64', '#8c8494'], ground: ['#34322f', '#585450', '#88847c'], far: '#5a5668', farKind: 'hills', skyKind: 'ring', groundKind: 'pebbles', accent: '#d8d4e8' },
  toxic: { seed: 19, sky: ['#34441a', '#7a9a24', '#d2e060'], ground: ['#262e16', '#4c5c1e', '#8a9a30'], far: '#4a5a22', farKind: 'stacks', skyKind: 'haze', groundKind: 'puddles', accent: '#c8ff5a' },
  crystal: { seed: 20, sky: ['#150f46', '#4a38a8', '#9a84e8'], ground: ['#241c58', '#43369a', '#8574e0'], far: '#3a2c88', farKind: 'crystals', skyKind: 'stars', groundKind: 'shards', accent: '#8ff0ff' },
  ship: { seed: 21, sky: ['#0c1226', '#1a2a4a', '#2c4470'], ground: ['#1c2234', '#323c56', '#56648a'], far: '#242e48', farKind: 'none', skyKind: 'none', groundKind: 'none', accent: '#52e0ff' },
  nova: { seed: 22, sky: ['#1a0608', '#7a1a10', '#ff8a2c'], ground: ['#1a1010', '#3a1e18', '#7a3a24'], far: '#3a1410', farKind: 'spires', skyKind: 'blast', groundKind: 'ash', accent: '#fff0a0' },
  cantor: { seed: 23, sky: ['#0a0612', '#30143e', '#7a2a78'], ground: ['#120c1a', '#2a1a38', '#5a3a70'], far: '#220e30', farKind: 'spires', skyKind: 'stars', groundKind: 'shards', accent: '#ff5ad0' },
  sim: { seed: 24, sky: ['#050a18', '#0a1a38', '#12305a'], ground: ['#0a1428', '#12244a', '#1c3a72'], far: '#12305a', farKind: 'none', skyKind: 'none', groundKind: 'none', accent: '#4de6ff' },
};

/** Horizon row of a backdrop of height h (robots stand just below it). */
export const horizonY = (h: number): number => Math.round(h * 0.58);
