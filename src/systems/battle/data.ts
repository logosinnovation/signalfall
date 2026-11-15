// Lookups over the battle tables. Missing ids fall back (one console.warn per id), never throw.
import type { MoveDef, SpeciesDef, TraitDef } from '../../contracts/battle';
import type { Role } from '../../contracts/state';
import { ENGINEER_MOVES, MILITARY_MOVES, SCIENTIST_MOVES, SCOUT_MOVES } from './moves_companion';
import { ENEMY_MOVES } from './moves_enemy';
import { MUTANT_MOVES_A } from './moves_mutant';
import { MUTANT_MOVES_B } from './moves_mutant_b';
import { MUTANT_SPECIES } from './species_mutant';
import { EXTRA_SPECIES } from './species_extra';
import { BOSS_MOVES } from './moves_boss';
import { BOARDER_MOVES } from './moves_boarder';
import { BASE_SPECIES } from './species_base';
import { COMPANION_SPECIES } from './species_companion';
import { TRAITS, traitDef } from './traits';

export const ALL_MOVES: readonly MoveDef[] = [
  ...ENGINEER_MOVES, ...SCOUT_MOVES, ...SCIENTIST_MOVES, ...MILITARY_MOVES, ...ENEMY_MOVES, ...MUTANT_MOVES_A, ...MUTANT_MOVES_B,
  ...BOSS_MOVES, ...BOARDER_MOVES,
];
export const ALL_SPECIES: readonly SpeciesDef[] = [...COMPANION_SPECIES, ...BASE_SPECIES, ...MUTANT_SPECIES, ...EXTRA_SPECIES].sort((a, b) => a.index - b.index);

const MOVE_MAP = new Map(ALL_MOVES.map((m) => [m.id, m]));
const SPECIES_MAP = new Map(ALL_SPECIES.map((s) => [s.id, s]));
const warned = new Set<string>();
function warnOnce(kind: string, id: string): void {
  const k = `${kind}:${id}`;
  if (warned.has(k)) return;
  warned.add(k);
  console.warn(`[battle] unknown ${kind} '${id}', using a fallback`);
}

export function hasSpecies(id: string): boolean {
  return SPECIES_MAP.has(id);
}
export function hasMove(id: string): boolean {
  return MOVE_MAP.has(id);
}

/** Species by id; unknown ids fall back to the crawler. */
export function species(id: string): SpeciesDef {
  const s = SPECIES_MAP.get(id);
  if (s) return s;
  warnOnce('species', id);
  return SPECIES_MAP.get('crawler')!;
}

export function allSpecies(): readonly SpeciesDef[] {
  return ALL_SPECIES;
}

/** Species by Signal Index number. */
export function speciesByIndex(index: number): SpeciesDef | undefined {
  return ALL_SPECIES.find((s) => s.index === index);
}

/** Move by id; unknown ids fall back to a plain kinetic strike. */
export function move(id: string): MoveDef {
  const m = MOVE_MAP.get(id);
  if (m) return m;
  warnOnce('move', id);
  return MOVE_MAP.get('lunge')!;
}

export function allMoves(): readonly MoveDef[] {
  return ALL_MOVES;
}

export function trait(id: string): TraitDef {
  return traitDef(id) ?? { id, name: id, desc: '' };
}

export function allTraits(): readonly TraitDef[] {
  return TRAITS;
}

/** The companion species of a role (the named robot's species). */
export function companionSpecies(role: Role | null | undefined): string {
  return `companion_${role ?? 'engineer'}`;
}

/** The 0-cost basic move of a species (first learnset entry with cost 0). */
export function basicMove(speciesId: string): string {
  const s = species(speciesId);
  for (const l of s.learnset) if (move(l.move).cost === 0) return l.move;
  return 'lunge';
}
