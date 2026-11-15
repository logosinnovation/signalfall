// Companion kits: 12 moves per starter. The first of each list is the 0-cost basic move.
import type { MoveDef } from '../../contracts/battle';
import { mv } from './movedef';

export const ENGINEER_MOVES: readonly MoveDef[] = [
  mv('wrench_strike', 'Wrench Strike', 'kinetic', 'physical', 50, 100, 0, 'A solid swing of the big wrench.', 'kinetic_hit'),
  mv('weld_arc', 'Weld Arc', 'ion', 'tech', 45, 95, 10, 'A welding arc that may Short the target.', 'ion_arc', [{ kind: 'status', status: 'shorted', chance: 20, target: 'foe' }]),
  mv('build_barrier', 'Build Barrier', 'kinetic', 'status', 0, 101, 20, 'Throws up a barrier: damage halved for 3 turns.', 'shield', [{ kind: 'shield', turns: 3 }]),
  mv('overclock', 'Overclock', 'ion', 'status', 0, 101, 15, 'Pushes its servos: Speed +2.', 'buff', [{ kind: 'stat', stat: 'speed', stages: 2, target: 'self' }]),
  mv('rivet_barrage', 'Rivet Barrage', 'kinetic', 'physical', 18, 90, 20, 'Fires 2 to 5 rivets.', 'kinetic_hit', [{ kind: 'multi', min: 2, max: 5 }]),
  mv('patch_job', 'Patch Job', 'kinetic', 'status', 0, 101, 20, 'Field patches restore 35% integrity.', 'heal', [{ kind: 'heal', pct: 35, target: 'self' }]),
  mv('magnet_pull', 'Magnet Pull', 'ion', 'tech', 60, 90, 20, 'A magnetic yank that lowers Speed.', 'ion_arc', [{ kind: 'stat', stat: 'speed', stages: -1, target: 'foe', chance: 100 }]),
  mv('torque_slam', 'Torque Slam', 'kinetic', 'physical', 75, 90, 25, 'Spins up and slams down.', 'kinetic_hit'),
  mv('spark_shower', 'Spark Shower', 'ion', 'tech', 30, 100, 10, 'A spray of sparks; often Shorts.', 'ion_arc', [{ kind: 'status', status: 'shorted', chance: 30, target: 'foe' }]),
  mv('reinforce', 'Reinforce', 'kinetic', 'status', 0, 101, 15, 'Bolts on plates: Defense +1, Shielding +1.', 'buff', [{ kind: 'stat', stat: 'defense', stages: 1, target: 'self' }, { kind: 'stat', stat: 'shielding', stages: 1, target: 'self' }]),
  mv('arc_welder', 'Arc Welder', 'ion', 'tech', 90, 90, 35, 'A full-power welding beam.', 'ion_arc'),
  mv('pile_driver', 'Pile Driver', 'kinetic', 'physical', 110, 85, 40, 'Drives a spike home. Some recoil.', 'kinetic_hit', [{ kind: 'recoil', pct: 20 }], { signature: true }),
];

export const SCOUT_MOVES: readonly MoveDef[] = [
  mv('dive_strike', 'Dive Strike', 'kinetic', 'physical', 40, 100, 0, 'A fast diving hit.', 'kinetic_hit'),
  mv('ion_dart', 'Ion Dart', 'ion', 'tech', 40, 100, 8, 'A quick charged dart. Strikes first.', 'ion_arc', undefined, { priority: 1 }),
  mv('recon_mark', 'Recon Mark', 'signal', 'status', 0, 101, 10, 'Tags the target: its Evasion −1, your Accuracy +1.', 'debuff', [{ kind: 'stat', stat: 'evasion', stages: -1, target: 'foe' }, { kind: 'stat', stat: 'accuracy', stages: 1, target: 'self' }]),
  mv('afterburn', 'Afterburn', 'thermal', 'physical', 60, 95, 18, 'A pass through its own exhaust. May Overheat.', 'thermal_burst', [{ kind: 'status', status: 'overheat', chance: 10, target: 'foe' }]),
  mv('chaff_cloud', 'Chaff Cloud', 'signal', 'status', 0, 101, 15, 'Scatters chaff: Evasion +2.', 'buff', [{ kind: 'stat', stat: 'evasion', stages: 2, target: 'self' }]),
  mv('ion_lance', 'Ion Lance', 'ion', 'tech', 80, 95, 25, 'A focused ion spear.', 'ion_arc'),
  mv('strafing_run', 'Strafing Run', 'kinetic', 'physical', 20, 95, 15, 'Strafes 2 to 4 times.', 'kinetic_hit', [{ kind: 'multi', min: 2, max: 4 }]),
  mv('static_buzz', 'Static Buzz', 'ion', 'status', 0, 85, 15, 'A buzzing field that Shorts the target.', 'ion_arc', [{ kind: 'status', status: 'shorted', chance: 100, target: 'foe' }]),
  mv('slipstream', 'Slipstream', 'kinetic', 'status', 0, 101, 10, 'Rides the airflow: Speed +2.', 'buff', [{ kind: 'stat', stat: 'speed', stages: 2, target: 'self' }]),
  mv('feint', 'Feint', 'kinetic', 'physical', 35, 101, 5, 'A trick strike that never misses.', 'kinetic_hit', [{ kind: 'never_miss' }]),
  mv('tail_spark', 'Tail Spark', 'ion', 'tech', 55, 100, 15, 'A whip of current. May Short.', 'ion_arc', [{ kind: 'status', status: 'shorted', chance: 20, target: 'foe' }]),
  mv('skyfall', 'Skyfall', 'kinetic', 'physical', 100, 90, 35, 'Climbs out of sight and drops like a meteor.', 'kinetic_hit', [{ kind: 'crit_up' }], { signature: true }),
];

export const SCIENTIST_MOVES: readonly MoveDef[] = [
  mv('sample_probe', 'Sample Probe', 'thermal', 'tech', 40, 100, 0, 'A heated probe draws a sample; recovers some integrity.', 'thermal_burst', [{ kind: 'drain', pct: 50 }]),
  mv('freeze_ray', 'Freeze Ray', 'cryo', 'tech', 50, 95, 15, 'A cold beam. May Freeze.', 'cryo_shards', [{ kind: 'status', status: 'frozen', chance: 20, target: 'foe' }]),
  mv('heat_wave', 'Heat Wave', 'thermal', 'tech', 50, 95, 15, 'A rolling wall of heat. May Overheat.', 'thermal_burst', [{ kind: 'status', status: 'overheat', chance: 20, target: 'foe' }]),
  mv('repair_spores', 'Repair Spores', 'cryo', 'status', 0, 101, 25, 'Cultured spores restore 40% integrity.', 'heal', [{ kind: 'heal', pct: 40, target: 'self' }]),
  mv('stasis_field', 'Stasis Field', 'cryo', 'status', 0, 65, 30, 'Locks the target in a field: Frozen.', 'cryo_shards', [{ kind: 'status', status: 'frozen', chance: 100, target: 'foe' }]),
  mv('acid_mist', 'Acid Mist', 'thermal', 'status', 0, 90, 15, 'A clinging mist: Corroded.', 'debuff', [{ kind: 'status', status: 'corroded', chance: 100, target: 'foe' }]),
  mv('weak_point', 'Weak Point', 'signal', 'status', 0, 101, 10, 'Maps the flaws: target Shielding −2, Defense −1.', 'debuff', [{ kind: 'stat', stat: 'shielding', stages: -2, target: 'foe' }, { kind: 'stat', stat: 'defense', stages: -1, target: 'foe' }]),
  mv('coolant_shell', 'Coolant Shell', 'cryo', 'status', 0, 101, 15, 'A frost coat: Shielding +2.', 'shield', [{ kind: 'stat', stat: 'shielding', stages: 2, target: 'self' }]),
  mv('thermal_lance', 'Thermal Lance', 'thermal', 'tech', 75, 95, 25, 'A narrow white-hot beam.', 'thermal_burst'),
  mv('flash_freeze', 'Flash Freeze', 'cryo', 'tech', 70, 90, 25, 'A burst of supercooled gas. May Freeze.', 'cryo_shards', [{ kind: 'status', status: 'frozen', chance: 30, target: 'foe' }]),
  mv('nutrient_bloom', 'Nutrient Bloom', 'thermal', 'status', 0, 101, 15, 'Clears its status and restores 25% integrity.', 'heal', [{ kind: 'cleanse' }, { kind: 'heal', pct: 25, target: 'self' }]),
  mv('cryo_cascade', 'Cryo Cascade', 'cryo', 'tech', 85, 90, 35, 'An avalanche of ice. Lowers Speed.', 'cryo_shards', [{ kind: 'stat', stat: 'speed', stages: -1, target: 'foe', chance: 100 }], { signature: true }),
];

export const MILITARY_MOVES: readonly MoveDef[] = [
  mv('cannon_blast', 'Cannon Blast', 'kinetic', 'physical', 50, 100, 0, 'A shoulder-cannon round.', 'kinetic_hit'),
  mv('shield_wall', 'Shield Wall', 'kinetic', 'status', 0, 101, 20, 'Plants a shield: damage halved for 3 turns, Defense +1.', 'shield', [{ kind: 'shield', turns: 3 }, { kind: 'stat', stat: 'defense', stages: 1, target: 'self' }]),
  mv('barrage', 'Barrage', 'kinetic', 'physical', 25, 85, 25, 'A spread of 2 to 5 shells.', 'kinetic_hit', [{ kind: 'multi', min: 2, max: 5 }]),
  mv('lock_on', 'Lock-On', 'signal', 'status', 0, 101, 15, 'Targeting lock: Accuracy +2, direct hits more likely.', 'buff', [{ kind: 'stat', stat: 'accuracy', stages: 2, target: 'self' }, { kind: 'crit_up' }]),
  mv('incendiary_round', 'Incendiary Round', 'thermal', 'physical', 60, 95, 20, 'A burning shell. May Overheat.', 'thermal_burst', [{ kind: 'status', status: 'overheat', chance: 30, target: 'foe' }]),
  mv('suppressing_fire', 'Suppressing Fire', 'kinetic', 'physical', 40, 100, 15, 'Pins the target down: Speed −1.', 'kinetic_hit', [{ kind: 'stat', stat: 'speed', stages: -1, target: 'foe', chance: 100 }]),
  mv('battle_stance', 'Battle Stance', 'kinetic', 'status', 0, 101, 20, 'Braces and aims: Attack +2.', 'buff', [{ kind: 'stat', stat: 'attack', stages: 2, target: 'self' }]),
  mv('hollow_point', 'Hollow Point', 'kinetic', 'physical', 75, 95, 30, 'A heavy round that spreads on impact.', 'kinetic_hit'),
  mv('flamethrower', 'Flamethrower', 'thermal', 'tech', 80, 95, 30, 'A sustained jet of fire. May Overheat.', 'thermal_burst', [{ kind: 'status', status: 'overheat', chance: 10, target: 'foe' }]),
  mv('armor_piercer', 'Armor Piercer', 'kinetic', 'physical', 70, 101, 30, 'A guided penetrator that never misses.', 'kinetic_hit', [{ kind: 'never_miss' }]),
  mv('mortar_strike', 'Mortar Strike', 'thermal', 'physical', 95, 90, 40, 'Lobs an explosive shell.', 'thermal_burst'),
  mv('demolition_charge', 'Demolition Charge', 'thermal', 'physical', 120, 85, 45, 'A shaped charge. Heavy recoil.', 'thermal_burst', [{ kind: 'recoil', pct: 25 }], { signature: true }),
];
