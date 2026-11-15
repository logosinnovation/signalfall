// Mutation lines (docs/BATTLES.md "Mutations"). A line shifts a chassis' types and stats, adds a trait, teaches the
// line's moves (a common move + a signature for tiers 1-2 and another for tiers 3-4) and changes the look.
import type { BattleType, Stats } from '../../contracts/battle';
import type { Biome } from '../../contracts/gameplay';

export interface MutationLine {
  id: string;
  /** Shown in the Signal Index ("Thermal vents"). */
  label: string;
  /** Type the line adds (becomes the primary type); null keeps the chassis' types. */
  type: BattleType | null;
  /** Stat shifts (base stat points; roughly zero-sum, tiers add the bonus on top). */
  shift: Partial<Stats>;
  trait: string;
  hue: number;
  sat: number;
  bright?: number;
  /** Parts in order of preference (art/battle recipe guide). */
  parts: readonly string[];
  biomes: readonly Biome[];
  /** Name roots by tier 1..4. */
  roots: readonly [string, string, string, string];
  /** Line move (all tiers), signature for tiers 1-2, signature for tiers 3-4. */
  moves: readonly [string, string, string];
  /** Tiers this line takes (Choir-touched: 3-4 only, The Quiet only). */
  tiers?: readonly number[];
  quietOnly?: boolean;
}

export const MUTATION_LINES: readonly MutationLine[] = [
  {
    id: 'thermal', label: 'Thermal vents', type: 'thermal', shift: { attack: 8, tech: 6, shielding: -8, speed: -2, defense: -4 },
    trait: 'heat_sink', hue: 18, sat: 1.15, parts: ['vent_stacks', 'magma_cracks', 'cooling_fans', 'horns'],
    biomes: ['magma', 'desert', 'barren'], roots: ['Soot', 'Kiln', 'Slag', 'Calder'],
    moves: ['vent_flare', 'cinder_spray', 'caldera_heart'],
  },
  {
    id: 'cryo', label: 'Cryo shell', type: 'cryo', shift: { defense: 8, shielding: 8, speed: -8, attack: -4, integrity: -4 },
    trait: 'frost_hull', hue: 175, sat: 0.9, bright: 1.08, parts: ['frost_crust', 'crystal_spikes', 'fins', 'tendrils'],
    biomes: ['ice', 'crystal', 'ocean'], roots: ['Rime', 'Hoar', 'Glace', 'Boreal'],
    moves: ['hoarfrost_bite', 'shell_frost', 'whiteout'],
  },
  {
    id: 'ion', label: 'Ion coils', type: 'ion', shift: { tech: 10, speed: 6, defense: -8, integrity: -8 },
    trait: 'static_skin', hue: 72, sat: 1.1, parts: ['ion_coils', 'antenna_array', 'eye_cluster', 'radar_dish'],
    biomes: ['gas', 'barren', 'crystal'], roots: ['Volt', 'Arcen', 'Ozon', 'Fulgor'],
    moves: ['coil_snap', 'arc_lash', 'storm_conduit'],
  },
  {
    id: 'kinetic', label: 'Kinetic plating', type: 'kinetic', shift: { defense: 12, attack: 6, speed: -10, tech: -8 },
    trait: 'plated', hue: 0, sat: 0.85, bright: 0.95, parts: ['armor_plates', 'claws', 'tank_treads', 'saw_blades'],
    biomes: ['barren', 'desert', 'terran'], roots: ['Rivet', 'Bolt', 'Ram', 'Anvil'],
    moves: ['plate_ram', 'rivet_storm', 'iron_avalanche'],
  },
  {
    id: 'signal', label: 'Signal crystal', type: 'signal', shift: { tech: 8, shielding: 8, attack: -8, integrity: -4, defense: -2 },
    trait: 'hush_shroud', hue: -65, sat: 1.1, parts: ['signal_halo', 'crystal_spikes', 'solar_fins', 'antenna_array'],
    biomes: ['crystal', 'gas', 'ice'], roots: ['Glim', 'Prism', 'Lumen', 'Spectra'],
    moves: ['crystal_chime', 'resonant_shard', 'prism_requiem'],
  },
  {
    id: 'corrosive', label: 'Corrosive', type: null, shift: { attack: 6, tech: 6, defense: -6, shielding: -6 },
    trait: 'caustic_hide', hue: 85, sat: 1.2, parts: ['spore_pods', 'tail_stinger', 'eye_cluster', 'tendrils'],
    biomes: ['toxic', 'jungle', 'ocean'], roots: ['Sour', 'Blight', 'Ichor', 'Rotmaw'],
    moves: ['acid_spit', 'etching_cloud', 'dissolver'],
  },
  {
    id: 'aquatic', label: 'Aquatic', type: 'cryo', shift: { integrity: 10, shielding: 4, speed: 2, attack: -8, tech: -4, defense: -4 },
    trait: 'tide_skin', hue: -45, sat: 1.05, parts: ['fins', 'coral_growth', 'shell'],
    biomes: ['ocean', 'jungle', 'toxic'], roots: ['Brine', 'Kelp', 'Tidal', 'Abyss'],
    moves: ['undertow', 'brine_jet', 'pressure_dive'],
  },
  {
    id: 'aerial', label: 'Aerial', type: 'ion', shift: { speed: 14, attack: 2, defense: -8, integrity: -8 },
    trait: 'skyborne', hue: -90, sat: 1.0, bright: 1.05, parts: ['wings', 'thruster_pack', 'antenna_array'],
    biomes: ['gas', 'terran', 'ocean'], roots: ['Gale', 'Zeph', 'Cirrus', 'Squall'],
    moves: ['gust_rake', 'updraft_strike', 'sky_sunder'],
  },
  {
    id: 'burrowing', label: 'Burrowing', type: 'kinetic', shift: { attack: 8, defense: 8, speed: -6, shielding: -6, tech: -4 },
    trait: 'burrower', hue: 28, sat: 0.75, bright: 0.85, parts: ['drill_nose', 'claws', 'extra_legs'],
    biomes: ['desert', 'barren', 'magma'], roots: ['Dune', 'Delve', 'Quarr', 'Hollow'],
    moves: ['tunnel_strike', 'sinkhole', 'core_breach'],
  },
  {
    id: 'swarm', label: 'Swarm', type: null, shift: { speed: 8, attack: 4, integrity: -6, defense: -6 },
    trait: 'swarm_mind', hue: 40, sat: 1.15, parts: ['extra_legs', 'eye_cluster', 'spines'],
    biomes: ['jungle', 'toxic', 'terran'], roots: ['Teem', 'Hive', 'Throng', 'Myriad'],
    moves: ['split_rush', 'cloud_of_cuts', 'thousandfold'],
  },
  {
    id: 'solar', label: 'Sun-fed', type: 'thermal', shift: { tech: 8, speed: 2, integrity: -2, attack: -4, defense: -4 },
    trait: 'capacitor_bank', hue: 42, sat: 1.2, bright: 1.1, parts: ['solar_fins', 'radar_dish', 'cooling_fans'],
    biomes: ['desert', 'terran', 'crystal'], roots: ['Glint', 'Helio', 'Corona', 'Solus'],
    moves: ['glare', 'focused_beam', 'noon_lance'],
  },
  {
    id: 'choir', label: 'Choir-touched', type: 'signal', shift: { tech: 10, shielding: 6, integrity: 4, attack: -6, speed: -4 },
    trait: 'choir_link', hue: -62, sat: 0.7, bright: 1.15, parts: ['choir_crystals', 'signal_halo', 'tendrils'],
    biomes: ['gas', 'crystal', 'barren', 'toxic', 'magma', 'ice', 'ocean', 'jungle', 'desert', 'terran'],
    roots: ['', '', 'Cantic', 'Hymn'], tiers: [3, 4], quietOnly: true,
    moves: ['choir_whisper', 'hollow_hymn', 'last_chorus'],
  },
];

export function lineOf(id: string): MutationLine | undefined {
  return MUTATION_LINES.find((l) => l.id === id);
}
