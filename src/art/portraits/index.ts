// 48×48 dialogue portraits. Owned by the characters / portraits art agent.
//   definePortrait('p_<character>', ...)      named portraits (named.ts, special.ts)
//   setCharacterPortraitGenerator(opts => ..)  art.characterPortrait() for any paper-doll look
// Rules: register inside install() only (no import-time side effects); see src/art/ART_GUIDE.md.

import { definePortrait, setCharacterPortraitGenerator } from '../lib/registry';
import { bustImage } from './bust';
import { NAMED_PORTRAITS } from './named';
import { coraPortrait, unknownPortrait, wardenPortrait } from './special';

export { bustImage, type BustTraits, type Expression } from './bust';
export { NAMED_PORTRAITS } from './named';

/** Register this folder's art with the lazy registries. Called once by src/art/index.ts. */
export function install(): void {
  setCharacterPortraitGenerator((opts) => ({ id: 'portrait', image: bustImage(opts, { expression: 'formal' }) }));
  for (const [id, p] of Object.entries(NAMED_PORTRAITS)) definePortrait(id, () => ({ id, image: bustImage(p.opts, p.traits) }));
  definePortrait('p_cora', () => ({ id: 'p_cora', image: coraPortrait() }));
  definePortrait('p_warden', () => ({ id: 'p_warden', image: wardenPortrait() }));
  definePortrait('p_unknown', () => ({ id: 'p_unknown', image: unknownPortrait() }));
}
