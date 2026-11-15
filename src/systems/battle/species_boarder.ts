// Boarders: alien organisms that breach hulls (origin 'alien', never rebootable) and the late raider rigs that crews
// bring aboard. `minLevel` gates who shows up in boardingSetup (bosses.ts).
import type { SpeciesDef } from '../../contracts/battle';
import { learn, st } from './species_companion';

export type Boarder = Omit<SpeciesDef, 'index'> & { minLevel: number };

const ALL = [0, 1, 2, 3, 4] as SpeciesDef['sectors'];
const A = (d: Omit<Boarder, 'rebootable' | 'rebootRate' | 'origin' | 'biomes' | 'sectors' | 'tier'> & { tier?: SpeciesDef['tier'] }): Boarder => ({
  tier: 0, rebootable: false, rebootRate: 1, origin: 'alien', biomes: 'any', sectors: ALL, ...d,
});

export const ALIEN_BOARDERS: readonly Boarder[] = [
  A({
    id: 'alien_platemite', name: 'Platemite', base: 'swarmling', types: ['kinetic', 'ion'], minLevel: 1,
    baseStats: st(40, 55, 55, 35, 35, 70), traits: ['void_adapted', 'swarm_mind'],
    learnset: learn('mandible_nip', 1, 'seam_chew', 6, 'static_brood', 14, 'hull_breaker', 32),
    sprite: { base: 'enemy_swarmling', hue: 150, sat: 0.7, bright: 0.9, parts: ['extra_legs'] },
    lore: 'Hull mites. They ride comet ice between systems and wake up hungry on the first warm plating they touch.',
    salvage: { alloy: 1 }, xpYield: 55,
  }),
  A({
    id: 'alien_gullet', name: 'Gulletail', base: 'glider', types: ['cryo', 'signal'], minLevel: 10,
    baseStats: st(60, 70, 45, 55, 45, 75), traits: ['void_adapted', 'predator'],
    learnset: learn('mandible_nip', 1, 'cold_latch', 8, 'void_hiss', 14, 'null_pounce', 30),
    sprite: { base: 'enemy_glider', hue: -120, sat: 0.6, bright: 0.85, parts: ['tendrils', 'fins'] },
    lore: 'A void lamprey: all mouth and cold. It swims through vacuum along hull seams, listening for heat.',
    salvage: { lens: 1 }, xpYield: 66,
  }),
  A({
    id: 'alien_driftspore', name: 'Driftspore', base: 'grazer', types: ['signal'], minLevel: 6,
    baseStats: st(75, 45, 60, 65, 60, 35), traits: ['void_adapted', 'regrowth'],
    learnset: learn('mandible_nip', 1, 'spore_burst', 6, 'void_hiss', 16, 'brood_call', 26),
    sprite: { base: 'enemy_grazer', hue: 110, sat: 0.65, bright: 1.1, parts: ['spore_pods', 'tendrils'] },
    lore: 'A drifting spore-colony that settles in vents. Ship engineers call it the fog that bites.',
    salvage: { servo: 1 }, xpYield: 60,
  }),
  A({
    id: 'alien_nullhound', name: 'Nullhound', base: 'stalker', types: ['cryo', 'kinetic'], minLevel: 20,
    baseStats: st(70, 90, 60, 40, 50, 80), traits: ['void_adapted', 'predator'],
    learnset: learn('mandible_nip', 1, 'cold_latch', 10, 'null_pounce', 20, 'hull_breaker', 34),
    sprite: { base: 'enemy_stalker', hue: 200, sat: 0.55, bright: 0.8, parts: ['eye_cluster', 'spines'] },
    lore: 'It hunts by the warmth of breath. Nobody has seen one outside a ship; nobody knows where they come from.',
    salvage: { alloy: 2 }, xpYield: 74,
  }),
  A({
    id: 'alien_broodmaw', name: 'Broodmaw', base: 'grazer', types: ['kinetic', 'signal'], minLevel: 32,
    baseStats: st(100, 85, 75, 60, 60, 45), traits: ['void_adapted', 'sturdy'],
    learnset: learn('mandible_nip', 1, 'seam_chew', 1, 'brood_call', 20, 'spore_burst', 26, 'hull_breaker', 36),
    sprite: { base: 'enemy_grazer', hue: 160, sat: 0.6, bright: 0.75, parts: ['armor_plates', 'eye_cluster', 'spore_pods'] },
    lore: 'The mother of a mite brood, the size of a cargo pod. Where she settles, the plating goes soft.',
    salvage: { alloy: 2, capacitor: 1 }, xpYield: 90,
  }),
];

const R = (d: Omit<Boarder, 'rebootable' | 'rebootRate' | 'origin' | 'biomes' | 'sectors' | 'tier'>): Boarder => ({
  tier: 0, rebootable: false, rebootRate: 1, origin: 'raider', biomes: 'any', sectors: ALL, ...d,
});

/** Heavier rigs raider crews field from the Driftlands on (boarding and late raids). */
export const RAIDER_RIGS: readonly Boarder[] = [
  R({
    id: 'raider_breacher', name: 'Breacher Rig', base: 'raider_breacher', types: ['kinetic', 'thermal'], minLevel: 18,
    baseStats: st(80, 80, 75, 45, 50, 35), traits: ['plated', 'scrap_fed'],
    learnset: learn('rivet_gun', 1, 'breach_ram', 1, 'cutter_torch', 12, 'smoke_screen', 18, 'scrap_cannon', 24),
    sprite: { base: 'crew_brute', hue: 30, sat: 1.25, bright: 0.85, parts: ['armor_plates', 'saw_blades'] },
    lore: 'A cargo loader the raiders fitted with a ram and a torch. It opens airlocks the loud way.',
    salvage: { alloy: 2, servo: 1 }, xpYield: 76,
  }),
  R({
    id: 'raider_hookline', name: 'Hookline Drone', base: 'raider_hookline', types: ['ion', 'kinetic'], minLevel: 12,
    baseStats: st(50, 70, 45, 60, 45, 85), traits: ['overclocked', 'scrap_fed'],
    learnset: learn('rivet_gun', 1, 'hook_line', 1, 'jam_burst', 10, 'shock_baton', 16, 'scrap_cannon', 26),
    sprite: { base: 'crew_drone', hue: 340, sat: 1.3, parts: ['thruster_pack', 'claws'] },
    lore: 'A survey drone with a grappling line. Raiders send it first to pull your robots out of position.',
    salvage: { antenna: 1, servo: 1 }, xpYield: 64,
  }),
];
