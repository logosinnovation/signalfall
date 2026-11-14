// Named dialogue portraits: each is the shared bust generator fed the character's paper-doll
// preset (src/art/characters/presets.ts) plus portrait-only traits (expression, age, details).

import type { CharacterOpts } from '../../contracts/art';
import { NAMED_CHARACTERS } from '../characters/presets';
import type { BustTraits } from './bust';

export interface NamedPortrait { opts: CharacterOpts; traits: BustTraits }

const N = NAMED_CHARACTERS;

export const NAMED_PORTRAITS: Readonly<Record<string, NamedPortrait>> = {
  p_castell: { opts: N.castell, traits: { expression: 'warm', face: 'oval', eyeColor: '#4a2a18', earrings: '#ff8a3d', lips: '#8a3a3a', lashes: true } },
  p_kade: { opts: { ...N.kade, accessory: 'beard' }, traits: { expression: 'formal', age: 'older', face: 'square', eyeColor: '#3a2a20', wrinkles: true, brows: 'thick' } },
  p_moreno: { opts: N.moreno, traits: { expression: 'smirk', face: 'heart', eyeColor: '#3b2416', scar: true, lashes: true, lips: '#9a4048' } },
  p_okafor: { opts: N.okafor, traits: { expression: 'smile', face: 'square', eyeColor: '#2a1a12', brows: 'thick', stylus: true } },
  p_wren: { opts: N.wren, traits: { expression: 'worried', face: 'oval', eyeColor: '#3f7a5a', freckles: true, lashes: true } },
  p_strand: { opts: N.strand, traits: { expression: 'stern', face: 'long', eyeColor: '#24160e', wrinkles: true, brows: 'thick', lips: '#5e2a2e' } },
  p_juno: { opts: N.juno_suit, traits: { expression: 'grin', face: 'round', eyeColor: '#5a3418', freckles: true, rim: '#ffcf8a' } },
  p_dana: { opts: N.dana, traits: { expression: 'smile', face: 'oval', eyeColor: '#4a6a3a', earrings: '#f2c766', lashes: true, lips: '#a8484e' } },
  p_teo: { opts: N.teo, traits: { expression: 'warm', face: 'square', eyeColor: '#3a2618', stubble: true } },
  p_pip: { opts: N.pip, traits: { expression: 'joy', age: 'kid', face: 'round', eyeColor: '#5a3418', freckles: true } },
  p_lin: { opts: N.lin, traits: { expression: 'joy', face: 'round', eyeColor: '#24160e' } },
  p_sato: { opts: N.sato, traits: { expression: 'warm', age: 'older', face: 'long', eyeColor: '#2a1a12', wrinkles: true } },
  p_gizmo: { opts: N.gizmo, traits: { expression: 'grin', face: 'oval', eyeColor: '#2a1a12', smudge: true } },
  p_brandt: { opts: N.brandt, traits: { expression: 'worried', age: 'older', face: 'heart', eyeColor: '#4a6a8a', wrinkles: true, earrings: '#c99a2e', lips: '#9a5058' } },
  p_tamsin: { opts: N.tamsin, traits: { expression: 'worried', age: 'kid', face: 'round', eyeColor: '#2a1a12' } },
  p_guard: { opts: N.guard, traits: { expression: 'stern', face: 'square', eyeColor: '#2a1a12', stubble: true, rim: '#ffb85c', glow: '#d9822b' } },
  p_crew_a: { opts: N.crew_a, traits: { expression: 'neutral', face: 'oval', eyeColor: '#2a1a12' } },
  p_crew_b: { opts: N.crew_b, traits: { expression: 'smile', face: 'oval', eyeColor: '#3f6a9a' } },
  p_crew_c: { opts: N.crew_c, traits: { expression: 'focused', face: 'square', eyeColor: '#2a1a12' } },
};
