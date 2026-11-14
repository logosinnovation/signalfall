// Suit mods and hazard drain rates (GDD 5.7). Pure data — imports contracts only (safe to load in Node tools/tests).
// Moved here from src/systems/combat/defs.ts, which re-exports them unchanged.

import type { Hazard } from '../../contracts/gameplay';

/** Suit mod id that protects against each hazard (state.player.suit.mods). */
export const HAZARD_MOD: Readonly<Record<Exclude<Hazard, 'none'>, string>> = {
  heat: 'thermal',
  cold: 'insulation',
  toxic: 'rebreather',
  radiation: 'radshield',
};
/** Health drained per second inside an unprotected hazard zone. */
export const HAZARD_DRAIN: Readonly<Record<Exclude<Hazard, 'none'>, number>> = {
  heat: 2.4,
  cold: 1.8,
  toxic: 2.0,
  radiation: 2.8,
};
/** Scientist passive: hazard drain −50%. */
export const SCIENTIST_HAZARD_MUL = 0.5;
/** Flash / floater colour per hazard (the hit cue a hazard tick shows). */
export const HAZARD_COLOR: Readonly<Record<Exclude<Hazard, 'none'>, string>> = {
  heat: '#ff8a3d',
  cold: '#c8f8ff',
  toxic: '#a6e07a',
  radiation: '#ffe2a8',
};
