// SIGNALFALL master palette (docs/STYLE.md) as named ramps.
// Every ramp is ordered DARKEST → LIGHTEST. Anchor colors from STYLE.md are kept
// exactly; a few extra shades (marked "+") extend ramps for outlines/highlights.

import { RampSet, ramp, type RGBA, type Color, rgbaToHex } from './color';

export const PAL = {
  night: '#0b0e1f',
  space: '#070918',
  deepNavy: '#1b2448',
  white: '#f2f5fb',
  inkBase: '#141420',

  /** Outline/deep-shadow base. */
  ink: ['#070918', '#0b0e1f', '#141420', '#1b2448', '#2a3563'],
  steel: ['#3a3f52' /* + */, '#5b6378', '#7a849c', '#a9b4c9', '#d6dde9', '#f2f5fb'],
  regolith: ['#454257' /* + */, '#6c6980', '#8d8a9c', '#a5a2b3', '#c3c0ce', '#dedbe6' /* + */],
  cyan: ['#0e4560' /* + */, '#1a7f9e', '#2fb7d6', '#6fe6ff', '#c8f8ff'],
  amber: ['#4a2408' /* + */, '#8a4b12', '#d9822b', '#ffb85c', '#ffe2a8'],
  orange: ['#3e1509' /* + */, '#7a2e10', '#c4531e', '#ff8a3d', '#ffc08a'],
  violet: ['#1e0f3c' /* + */, '#3b1f6b', '#6a3fb5', '#9c6bff', '#d2b8ff'],
  olive: ['#1a210f' /* + */, '#2f3a1c', '#556b2f', '#7f9446', '#b8c77a'],
  red: ['#380914' /* + */, '#6b1022', '#c42a3c', '#ff5a5f', '#ffb3b3'],
  magenta: ['#380830' /* + */, '#6b0f5a', '#c2187f', '#ff4fd8', '#ffb3ee' /* + */],
  green: ['#0f2817' /* + */, '#1f4d2b', '#2f7d3a', '#5fb34a', '#a6e07a'],

  /** Skin tones 0..3, each [outline+, shadow, mid, light]. */
  skin: [
    ['#8a4f3a', '#b97a59', '#e0a987', '#f6d2b8'],
    ['#6e3d29', '#9a5f42', '#c88a63', '#e9b48f'],
    ['#4c2a1a', '#6e4129', '#9b623f', '#c58c62'],
    ['#2c180f', '#43281a', '#6a4029', '#8d5a3b'],
  ],
} as const;

/** Named hair base colors (feed to hairRamp()). */
export const HAIR = {
  black: '#24202e',
  darkBrown: '#45291b',
  brown: '#6e4428',
  auburn: '#8e3b22',
  ginger: '#c9632a',
  blonde: '#dcb35c',
  platinum: '#e6dfc8',
  grey: '#8f8c99',
  white: '#e9e9f0',
  blue: '#3b5bd0',
  pink: '#de6aae',
  teal: '#2a9a96',
} as const;

/** Named cloth / uniform base colors (feed to clothRamp()). */
export const CLOTH = {
  /** Space Force navy (academy, officers). */
  navy: '#26346a',
  midnight: '#1b2448',
  white: '#dfe5ef',
  khaki: '#b59b6a',
  sand: '#cbb48a',
  maroon: '#7a2436',
  teal: '#1f7f86',
  forest: '#2f6b3d',
  slate: '#4d566e',
  charcoal: '#33333f',
  denim: '#3f5f9a',
  mustard: '#c99a2e',
  coral: '#e0685a',
  lilac: '#9b8cc4',
  /** Role colors (STYLE: Engineer orange, Scout violet, Scientist white+cyan, Military olive). */
  engineer: '#ff8a3d',
  scout: '#9c6bff',
  scientist: '#f2f5fb',
  military: '#7f9446',
} as const;

const rampCache = new Map<string, RGBA[]>();
function cached(key: string, f: () => RGBA[]): RGBA[] {
  let r = rampCache.get(key);
  if (!r) { r = f(); rampCache.set(key, r); }
  return r;
}

/** 5-shade hair ramp from a base color (base lands on index 2). Darkest is the outline. */
export function hairRamp(base: Color): RGBA[] {
  const k = 'h' + String(base);
  return cached(k, () => ramp(base, 5, { baseIndex: 2, step: 0.095, hueShift: 10 }));
}

/** 5-shade cloth ramp from a base color (base lands on index 2). */
export function clothRamp(base: Color): RGBA[] {
  const k = 'c' + String(base);
  return cached(k, () => ramp(base, 5, { baseIndex: 2, step: 0.1, hueShift: 8 }));
}

/** Skin ramp for a tone (0..3), darkest → lightest, 4 shades. */
export function skinRamp(tone: number): readonly string[] {
  return PAL.skin[Math.max(0, Math.min(3, tone | 0))]!;
}

/** All master ramps, for RampSet stepping and palette checks. */
export const MASTER_RAMPS: readonly (readonly string[])[] = [
  PAL.ink, PAL.steel, PAL.regolith, PAL.cyan, PAL.amber, PAL.orange, PAL.violet,
  PAL.olive, PAL.red, PAL.magenta, PAL.green, ...PAL.skin,
];

let masterSet: RampSet | undefined;
/** A RampSet over every master ramp (step any palette color lighter/darker). */
export function masterRampSet(): RampSet {
  if (!masterSet) masterSet = new RampSet(MASTER_RAMPS);
  return masterSet;
}

/** Ramp to hex strings (debug / docs). */
export function rampHex(r: readonly RGBA[]): string[] {
  return r.map((c) => rgbaToHex(c));
}
