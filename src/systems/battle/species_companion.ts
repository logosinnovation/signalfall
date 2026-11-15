// The four companion species (the starters). Index numbers 1..4 are fixed.
import type { SpeciesDef, Stats } from '../../contracts/battle';

export function learn(...pairs: (string | number)[]): { level: number; move: string }[] {
  const out: { level: number; move: string }[] = [];
  for (let i = 0; i < pairs.length; i += 2) out.push({ move: String(pairs[i]), level: Number(pairs[i + 1]) });
  return out.sort((a, b) => a.level - b.level);
}

export function st(integrity: number, attack: number, defense: number, tech: number, shielding: number, speed: number): Stats {
  return { integrity, attack, defense, tech, shielding, speed };
}

const COMPANION_COMMON = {
  tier: 0 as const,
  rebootable: false,
  origin: 'companion' as const,
  biomes: 'any' as const,
  sectors: [],
  xpYield: 64,
  rebootRate: 1,
};

export const COMPANION_SPECIES: readonly SpeciesDef[] = [
  {
    ...COMPANION_COMMON, id: 'companion_engineer', index: 1, name: 'Engineer Frame', base: 'companion_engineer',
    types: ['kinetic', 'ion'], baseStats: st(80, 70, 80, 60, 65, 40), traits: ['resourceful'],
    learnset: learn('wrench_strike', 1, 'weld_arc', 1, 'build_barrier', 3, 'patch_job', 5, 'rivet_barrage', 8,
      'magnet_pull', 12, 'reinforce', 16, 'spark_shower', 20, 'torque_slam', 24, 'overclock', 29, 'arc_welder', 35, 'pile_driver', 42),
    sprite: { base: 'robot_engineer' },
    lore: 'A workshop robot built to fix things under fire. Slow to start, very hard to stop.',
    salvage: { servo: 1, alloy: 1 },
  },
  {
    ...COMPANION_COMMON, id: 'companion_scout', index: 2, name: 'Scout Frame', base: 'companion_scout',
    types: ['ion', 'kinetic'], baseStats: st(60, 72, 50, 70, 50, 100), traits: ['keen_optics'],
    learnset: learn('dive_strike', 1, 'ion_dart', 1, 'recon_mark', 3, 'strafing_run', 6, 'tail_spark', 9,
      'afterburn', 13, 'chaff_cloud', 17, 'static_buzz', 21, 'ion_lance', 25, 'slipstream', 30, 'feint', 36, 'skyfall', 42),
    sprite: { base: 'robot_scout' },
    lore: 'A light flier with long-range optics. First in, first to see, first out.',
    salvage: { antenna: 1, servo: 1 },
  },
  {
    ...COMPANION_COMMON, id: 'companion_scientist', index: 3, name: 'Scientist Frame', base: 'companion_scientist',
    types: ['cryo', 'thermal'], baseStats: st(80, 38, 70, 62, 85, 62), traits: ['analyst'],
    learnset: learn('sample_probe', 1, 'heat_wave', 1, 'repair_spores', 1, 'freeze_ray', 1, 'acid_mist', 7,
      'weak_point', 12, 'stasis_field', 16, 'coolant_shell', 20, 'flash_freeze', 24, 'nutrient_bloom', 29, 'thermal_lance', 35, 'cryo_cascade', 42),
    sprite: { base: 'robot_scientist' },
    lore: 'A field lab on legs. It wins slowly: freezing, corroding and patching until the other side gives out.',
    salvage: { lens: 1, biogel: 1 },
  },
  {
    ...COMPANION_COMMON, id: 'companion_military', index: 4, name: 'Military Frame', base: 'companion_military',
    types: ['kinetic', 'thermal'], baseStats: st(75, 88, 72, 70, 55, 40), traits: ['heavy_frame'],
    learnset: learn('cannon_blast', 1, 'incendiary_round', 1, 'shield_wall', 3, 'suppressing_fire', 6, 'barrage', 9,
      'lock_on', 13, 'battle_stance', 17, 'hollow_point', 21, 'flamethrower', 25, 'armor_piercer', 30, 'mortar_strike', 36, 'demolition_charge', 42),
    sprite: { base: 'robot_military' },
    lore: 'An escort unit with a shoulder cannon and a dry sense of duty. Hits hardest; drinks energy.',
    salvage: { coolant: 1, alloy: 1 },
  },
];
