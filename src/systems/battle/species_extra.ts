// Signal Index numbering of the hand-designed species, after the generated mutants:
// alien boarders, late raider rigs, the five Lighthouse Guardians, then the Warden's phases.
import type { SpeciesDef } from '../../contracts/battle';
import { ALIEN_BOARDERS, RAIDER_RIGS } from './species_boarder';
import { LIGHTHOUSE_BOSSES, WARDEN_PHASES } from './species_boss';
import { MUTANT_INDEX_START, MUTANT_SPECIES } from './species_mutant';

function strip(d: Omit<SpeciesDef, 'index'> & { kit?: string[]; minLevel?: number }, index: number): SpeciesDef {
  const { kit: _k, minLevel: _m, ...rest } = d;
  return { ...rest, index };
}

const ORDER = [...ALIEN_BOARDERS, ...RAIDER_RIGS, ...Object.values(LIGHTHOUSE_BOSSES), ...WARDEN_PHASES];
const START = MUTANT_INDEX_START + MUTANT_SPECIES.length;

export const EXTRA_SPECIES: readonly SpeciesDef[] = ORDER.map((d, i) => strip(d, START + i));

/** Fixed move kit of a boss species (Lighthouse Guardians and Warden phases). */
export function bossKit(speciesId: string): string[] | undefined {
  const b = [...Object.values(LIGHTHOUSE_BOSSES), ...WARDEN_PHASES].find((x) => x.id === speciesId);
  return b ? [...b.kit] : undefined;
}

/** Level an alien/raider boarder starts appearing aboard. */
export function boarderMinLevel(speciesId: string): number {
  return [...ALIEN_BOARDERS, ...RAIDER_RIGS].find((x) => x.id === speciesId)?.minLevel ?? 1;
}
