// Chassis that mutate (hushed machines and wildlife). Each has name roots per tier and a lore noun.
// Raider robots do not mutate (their crews rebuild them instead); companions never mutate.
import type { Biome, SectorId } from '../../contracts/gameplay';

export interface Chassis {
  /** Base species id (and SpeciesDef.base of its mutants). */
  id: string;
  /** Sprite base of the mutants (hushed lines use the hunted enemy sheet). */
  sprite: string;
  wildlife: boolean;
  /** What the lore calls it. */
  noun: string;
  /** Name roots, one per tier 1..4 (joined with a mutation-line root). */
  roots: readonly [string, string, string, string];
  /** 0 tiny .. 3 large: small chassis carry fewer parts. */
  size: 0 | 1 | 2 | 3;
  /** Lowest mutation tier this chassis takes (the Seeders only show up from the Driftlands). */
  minTier: 1 | 2;
  /** Biomes it favours on its own (merged with the line's biomes). */
  biomes: readonly Biome[];
  sectors?: readonly SectorId[];
}

export const CHASSIS: readonly Chassis[] = [
  { id: 'crawler', sprite: 'enemy_crawler', wildlife: false, noun: 'crawler', roots: ['skit', 'crab', 'shank', 'husk'], size: 1, minTier: 1, biomes: ['barren', 'desert'] },
  { id: 'drone', sprite: 'enemy_drone', wildlife: false, noun: 'survey drone', roots: ['wisp', 'hover', 'loft', 'zenith'], size: 1, minTier: 1, biomes: ['gas', 'terran'] },
  { id: 'sentinel', sprite: 'enemy_sentinel', wildlife: false, noun: 'sentinel', roots: ['post', 'ward', 'bastion', 'spire'], size: 2, minTier: 1, biomes: ['barren', 'crystal'] },
  { id: 'brute', sprite: 'enemy_brute', wildlife: false, noun: 'loader', roots: ['lug', 'hauler', 'hulk', 'titan'], size: 3, minTier: 1, biomes: ['magma', 'desert'] },
  { id: 'swarmling', sprite: 'enemy_swarmling', wildlife: false, noun: 'swarm', roots: ['mote', 'flit', 'drift', 'legion'], size: 0, minTier: 1, biomes: ['jungle', 'toxic'] },
  { id: 'seeder', sprite: 'enemy_seeder', wildlife: false, noun: 'Seeder surveyor', roots: ['seed', 'sower', 'orrery', 'archon'], size: 2, minTier: 2, biomes: ['crystal', 'gas'] },
  { id: 'grazer', sprite: 'enemy_grazer', wildlife: true, noun: 'grazer', roots: ['calf', 'browser', 'tusker', 'mammoth'], size: 2, minTier: 1, biomes: ['terran', 'jungle'] },
  { id: 'stalker', sprite: 'enemy_stalker', wildlife: true, noun: 'stalker', roots: ['prowl', 'lurker', 'ravager', 'apex'], size: 2, minTier: 1, biomes: ['jungle', 'magma'] },
  { id: 'glider', sprite: 'enemy_glider', wildlife: true, noun: 'glider', roots: ['kite', 'soarer', 'vane', 'monarch'], size: 1, minTier: 1, biomes: ['ocean', 'gas'] },
];

export function chassisOf(id: string): Chassis | undefined {
  return CHASSIS.find((c) => c.id === id);
}
