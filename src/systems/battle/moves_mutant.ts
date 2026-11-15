// Moves of the mutation lines: per line a common move, a tier 1-2 signature and a tier 3-4 signature.
import type { MoveDef } from '../../contracts/battle';
import { mv } from './movedef';

const SIG = { signature: true };

export const MUTANT_MOVES_A: readonly MoveDef[] = [
  // Thermal vents
  mv('vent_flare', 'Vent Flare', 'thermal', 'tech', 60, 95, 15, 'Opens a vent in its plating. May Overheat.', 'thermal_burst', [{ kind: 'status', status: 'overheat', chance: 15, target: 'foe' }]),
  mv('cinder_spray', 'Cinder Spray', 'thermal', 'physical', 75, 90, 25, 'Sprays glowing cinders from its vents. May Overheat.', 'thermal_burst', [{ kind: 'status', status: 'overheat', chance: 30, target: 'foe' }], SIG),
  mv('caldera_heart', 'Caldera Heart', 'thermal', 'tech', 100, 90, 40, 'Empties its core in one long breath of heat. Its own Shielding −1.', 'thermal_burst', [{ kind: 'stat', stat: 'shielding', stages: -1, target: 'self' }], SIG),
  // Cryo shell
  mv('hoarfrost_bite', 'Hoarfrost Bite', 'cryo', 'physical', 60, 95, 15, 'A bite rimed with frost. May Freeze.', 'cryo_shards', [{ kind: 'status', status: 'frozen', chance: 10, target: 'foe' }]),
  mv('shell_frost', 'Shell Frost', 'cryo', 'status', 0, 101, 20, 'Thickens its ice shell: Defense +1, Shielding +1.', 'shield', [{ kind: 'stat', stat: 'defense', stages: 1, target: 'self' }, { kind: 'stat', stat: 'shielding', stages: 1, target: 'self' }], SIG),
  mv('whiteout', 'Whiteout', 'cryo', 'tech', 90, 85, 35, 'A blizzard pours off its shell. May Freeze; may lower Accuracy.', 'cryo_shards', [{ kind: 'status', status: 'frozen', chance: 15, target: 'foe' }, { kind: 'stat', stat: 'accuracy', stages: -1, target: 'foe', chance: 30 }], SIG),
  // Ion coils
  mv('coil_snap', 'Coil Snap', 'ion', 'tech', 60, 95, 15, 'Its coils discharge in a snap. May Short.', 'ion_arc', [{ kind: 'status', status: 'shorted', chance: 15, target: 'foe' }]),
  mv('arc_lash', 'Arc Lash', 'ion', 'tech', 70, 100, 25, 'A whip of current that never misses.', 'ion_arc', [{ kind: 'never_miss' }], SIG),
  mv('storm_conduit', 'Storm Conduit', 'ion', 'tech', 95, 90, 35, 'Pulls a storm through its body. May Short.', 'ion_arc', [{ kind: 'status', status: 'shorted', chance: 30, target: 'foe' }], SIG),
  // Kinetic plating
  mv('plate_ram', 'Plate Ram', 'kinetic', 'physical', 65, 95, 15, 'Rams with its thickest plate.', 'kinetic_hit'),
  mv('rivet_storm', 'Rivet Storm', 'kinetic', 'physical', 20, 90, 25, 'Sheds loose rivets: hits 2 to 5 times.', 'kinetic_hit', [{ kind: 'multi', min: 2, max: 5 }], SIG),
  mv('iron_avalanche', 'Iron Avalanche', 'kinetic', 'physical', 100, 85, 40, 'Brings its whole armoured mass down. Some recoil.', 'kinetic_hit', [{ kind: 'recoil', pct: 20 }], SIG),
  // Signal crystal
  mv('crystal_chime', 'Crystal Chime', 'signal', 'tech', 60, 100, 15, 'A clear tone off its crystals.', 'signal_wave'),
  mv('resonant_shard', 'Resonant Shard', 'signal', 'tech', 75, 95, 25, 'A humming shard. May Jam.', 'signal_wave', [{ kind: 'status', status: 'jammed', chance: 30, target: 'foe' }], SIG),
  mv('prism_requiem', 'Prism Requiem', 'signal', 'tech', 95, 90, 35, 'Every crystal sings at once. Target Shielding −1.', 'signal_wave', [{ kind: 'stat', stat: 'shielding', stages: -1, target: 'foe', chance: 50 }], SIG),
  // Corrosive
  mv('acid_spit', 'Acid Spit', 'thermal', 'tech', 55, 95, 15, 'Spits something that hisses. May Corrode.', 'thermal_burst', [{ kind: 'status', status: 'corroded', chance: 30, target: 'foe' }]),
  mv('etching_cloud', 'Etching Cloud', 'signal', 'status', 0, 90, 20, 'A fog that eats metal: the target is Corroded.', 'debuff', [{ kind: 'status', status: 'corroded', chance: 100, target: 'foe' }], SIG),
  mv('dissolver', 'Dissolver', 'kinetic', 'physical', 90, 90, 35, 'Grips and lets the acid work. May Corrode.', 'kinetic_hit', [{ kind: 'status', status: 'corroded', chance: 40, target: 'foe' }], SIG),
];
