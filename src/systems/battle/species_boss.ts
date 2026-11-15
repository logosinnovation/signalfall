// Hand-designed boss species: the five Lighthouse Guardians and the Warden's three phases (Signal Index after the
// mutants and boarders; see species_extra.ts for the numbering). Kits are fixed (bosses.ts sets unit.moves).
import type { SpeciesDef } from '../../contracts/battle';
import { learn, st } from './species_companion';

type Boss = Omit<SpeciesDef, 'index'> & { kit: string[] };

const B = (d: Omit<Boss, 'tier' | 'rebootable' | 'xpYield' | 'rebootRate'> & { xpYield?: number }): Boss => ({
  tier: 4, rebootable: false, rebootRate: 1, xpYield: 160, ...d,
});

/** Lighthouse Guardians by world index (2 Mireth, 3 Kessler's Drift, 4 Pyre, 5 Verdance, 6 Ashfall). */
export const LIGHTHOUSE_BOSSES: Readonly<Record<number, Boss>> = {
  2: B({
    id: 'lh_morrowlamp', name: 'Morrowlamp', base: 'sentinel', types: ['cryo', 'kinetic'],
    baseStats: st(95, 75, 85, 80, 75, 45), traits: ['beacon_core', 'tide_skin'],
    learnset: learn('lamp_nudge', 1, 'keel_crush', 1, 'brine_veil', 1, 'fathom_beam', 1),
    kit: ['lamp_nudge', 'keel_crush', 'brine_veil', 'fathom_beam'],
    sprite: { base: 'enemy_sentinel', hue: -45, sat: 1.1, bright: 1.05, parts: ['coral_growth', 'fins', 'signal_halo'] },
    origin: 'guardian', biomes: ['ocean'], sectors: [1], salvage: { lens: 2, capacitor: 1 },
    lore: 'Mireth\'s harbour light walked into the sea when the town emptied. It still sweeps the water for boats that will not come.',
  }),
  3: B({
    id: 'lh_stillbell', name: 'Stillbell', base: 'seeder', types: ['cryo', 'signal'],
    baseStats: st(90, 55, 85, 90, 90, 40), traits: ['beacon_core', 'frost_hull'],
    learnset: learn('bell_tap', 1, 'rime_toll', 1, 'stillness', 1, 'glacier_knell', 1),
    kit: ['bell_tap', 'rime_toll', 'stillness', 'glacier_knell'],
    sprite: { base: 'enemy_seeder', hue: 170, sat: 0.8, bright: 1.12, parts: ['frost_crust', 'crystal_spikes', 'signal_halo'] },
    origin: 'guardian', biomes: ['ice'], sectors: [1], salvage: { lens: 2, antenna: 1 },
    lore: 'The Drift\'s beacon froze mid-toll years ago. It has been ringing that one note under the ice ever since.',
  }),
  4: B({
    id: 'lh_cinderwake', name: 'Cinderwake', base: 'brute', types: ['thermal', 'kinetic'],
    baseStats: st(100, 90, 80, 75, 65, 45), traits: ['beacon_core', 'heat_sink'],
    learnset: learn('ash_swipe', 1, 'slag_tide', 1, 'vent_mend', 1, 'eruption_knell', 1),
    kit: ['ash_swipe', 'slag_tide', 'vent_mend', 'eruption_knell'],
    sprite: { base: 'enemy_brute', hue: 12, sat: 1.25, bright: 1.05, parts: ['vent_stacks', 'magma_cracks', 'horns'] },
    origin: 'guardian', biomes: ['magma'], sectors: [2], salvage: { alloy: 3, capacitor: 1 },
    lore: 'Pyre\'s beacon crane was built to lift ore out of the lava fields. Now it lifts the lava.',
  }),
  5: B({
    id: 'lh_briarlight', name: 'Briarlight', base: 'grazer', types: ['kinetic', 'signal'],
    baseStats: st(105, 85, 80, 80, 70, 50), traits: ['beacon_core', 'regrowth'],
    learnset: learn('thorn_flick', 1, 'briar_lash', 1, 'root_mend', 1, 'bloom_flare', 1),
    kit: ['thorn_flick', 'briar_lash', 'root_mend', 'bloom_flare'],
    sprite: { base: 'enemy_grazer', hue: 85, sat: 1.15, parts: ['spore_pods', 'tendrils', 'signal_halo'] },
    origin: 'guardian', biomes: ['jungle'], sectors: [2], salvage: { servo: 2, lens: 2 },
    lore: 'The jungle swallowed Verdance\'s lighthouse and the lighthouse let it. They grew into one patient thing.',
  }),
  6: B({
    id: 'lh_ashglass', name: 'Ashglass', base: 'sentinel', types: ['ion', 'thermal'],
    baseStats: st(95, 60, 80, 100, 85, 65), traits: ['beacon_core', 'static_skin'],
    learnset: learn('grit_snap', 1, 'glass_storm', 1, 'silt_veil', 1, 'sun_lens', 1),
    kit: ['grit_snap', 'glass_storm', 'silt_veil', 'sun_lens'],
    sprite: { base: 'enemy_sentinel', hue: 38, sat: 0.9, bright: 1.15, parts: ['crystal_spikes', 'solar_fins', 'ion_coils'] },
    origin: 'guardian', biomes: ['desert'], sectors: [3], salvage: { lens: 3, capacitor: 2 },
    lore: 'Sandstorms fused Ashfall\'s lighthouse into one column of glass. Lightning lives in it now.',
  }),
};

/** The Warden's phases, fought in order (bosses.ts wardenSetup). */
export const WARDEN_PHASES: readonly Boss[] = [
  B({
    id: 'warden_lattice', name: 'Warden Lattice', base: 'seeder', types: ['signal', 'cryo'],
    baseStats: st(85, 50, 65, 70, 70, 45), traits: ['beacon_core', 'hush_shroud'],
    learnset: learn('lattice_pulse', 1, 'seed_storm', 1, 'hush_wave', 1, 'choir_dirge', 1),
    kit: ['lattice_pulse', 'seed_storm', 'hush_wave', 'choir_dirge'],
    sprite: { base: 'enemy_warden_node', hue: 0, sat: 1, parts: ['signal_halo'], scale: 1.5 },
    origin: 'warden', biomes: ['gas'], sectors: [4], salvage: { lens: 3 }, xpYield: 200,
    lore: 'The outer shell of the Warden: a lattice that kept the Seeders\' gate shut for longer than people have had names.',
  }),
  B({
    id: 'warden_unfolded', name: 'Warden Unfolded', base: 'seeder', types: ['signal', 'ion'],
    baseStats: st(85, 55, 65, 80, 70, 55), traits: ['beacon_core', 'void_adapted'],
    learnset: learn('lattice_pulse', 1, 'null_arc', 1, 'unfolding', 1, 'last_light', 1),
    kit: ['lattice_pulse', 'null_arc', 'unfolding', 'last_light'],
    sprite: { base: 'enemy_seeder', hue: -62, sat: 0.8, bright: 1.15, parts: ['choir_crystals', 'signal_halo', 'tendrils'], scale: 1.5 },
    origin: 'warden', biomes: ['gas'], sectors: [4], salvage: { lens: 3, capacitor: 2 }, xpYield: 220,
    lore: 'The Warden opened. Inside were layers and layers of patience, and every one of them was listening.',
  }),
  B({
    id: 'warden_heart', name: 'Warden Heart', base: 'seeder', types: ['signal'],
    baseStats: st(95, 60, 70, 85, 75, 50), traits: ['beacon_core', 'choir_link'],
    learnset: learn('lattice_pulse', 1, 'heart_flare', 1, 'choir_dirge', 1, 'last_light', 1),
    kit: ['lattice_pulse', 'heart_flare', 'choir_dirge', 'last_light'],
    sprite: { base: 'enemy_warden_node', hue: -62, sat: 1.2, bright: 1.2, parts: ['choir_crystals', 'signal_halo', 'crystal_spikes'], scale: 2 },
    origin: 'warden', biomes: ['gas'], sectors: [4], salvage: { lens: 4, capacitor: 3 }, xpYield: 250,
    lore: 'The last light of the Warden, burning for the Choir. It does not hate you. It has simply never been asked to stop.',
  }),
];

/** Lines staged when the Warden changes phase: [entering phase 2, entering phase 3]. */
export const WARDEN_PHASE_LINES: readonly string[] = [
  'The lattice shatters. Behind it the Warden unfolds, and the Choir starts to sing through the gaps.',
  'The Warden folds down around its own heart. Every bead in the lattice turns to face you.',
];
