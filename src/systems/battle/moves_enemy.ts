// Moves of the base enemy forms (hushed, wildlife, raider robots). First move of each block is a 0-cost basic.
import type { MoveDef } from '../../contracts/battle';
import { mv } from './movedef';

export const ENEMY_MOVES: readonly MoveDef[] = [
  // crawler
  mv('lunge', 'Lunge', 'kinetic', 'physical', 40, 100, 0, 'A scuttling lunge.', 'kinetic_hit'),
  mv('grind_claw', 'Grind Claw', 'kinetic', 'physical', 55, 95, 15, 'Grinding pincers.', 'kinetic_hit'),
  mv('scuttle', 'Scuttle', 'kinetic', 'status', 0, 101, 10, 'Skitters sideways: Speed +1, Evasion +1.', 'buff', [{ kind: 'stat', stat: 'speed', stages: 1, target: 'self' }, { kind: 'stat', stat: 'evasion', stages: 1, target: 'self' }]),
  // drone
  mv('beam_ping', 'Beam Ping', 'ion', 'tech', 40, 100, 0, 'A survey laser ping.', 'ion_arc'),
  mv('survey_pulse', 'Survey Pulse', 'signal', 'tech', 50, 95, 15, 'A loud data pulse. Lowers Accuracy.', 'signal_wave', [{ kind: 'stat', stat: 'accuracy', stages: -1, target: 'foe', chance: 30 }]),
  mv('static_hum', 'Static Hum', 'signal', 'status', 0, 85, 15, 'A droning hum that Jams the target.', 'signal_wave', [{ kind: 'status', status: 'jammed', chance: 100, target: 'foe' }]),
  // sentinel
  mv('sweep_beam', 'Sweep Beam', 'ion', 'tech', 45, 95, 0, 'A slow searchlight sweep.', 'ion_arc'),
  mv('lockdown', 'Lockdown', 'ion', 'status', 0, 90, 15, 'Security clamps: target Speed −2.', 'debuff', [{ kind: 'stat', stat: 'speed', stages: -2, target: 'foe' }]),
  mv('turret_burst', 'Turret Burst', 'kinetic', 'physical', 20, 90, 15, 'Fires 2 to 3 rounds.', 'kinetic_hit', [{ kind: 'multi', min: 2, max: 3 }]),
  // brute
  mv('shove', 'Shove', 'kinetic', 'physical', 45, 95, 0, 'A heavy loader shove.', 'kinetic_hit'),
  mv('shockwave', 'Shockwave', 'kinetic', 'physical', 70, 90, 25, 'Slams the ground.', 'kinetic_hit'),
  mv('furnace_vent', 'Furnace Vent', 'thermal', 'tech', 55, 90, 20, 'Vents its furnace. May Overheat.', 'thermal_burst', [{ kind: 'status', status: 'overheat', chance: 30, target: 'foe' }]),
  // swarmling
  mv('nibble', 'Nibble', 'kinetic', 'physical', 35, 100, 0, 'Tiny cutting jaws.', 'kinetic_hit'),
  mv('swarm_rush', 'Swarm Rush', 'kinetic', 'physical', 15, 95, 15, 'The swarm hits 2 to 5 times.', 'kinetic_hit', [{ kind: 'multi', min: 2, max: 5 }]),
  mv('relay_chatter', 'Relay Chatter', 'signal', 'status', 0, 101, 10, 'The swarm syncs up: Attack +1, Speed +1.', 'buff', [{ kind: 'stat', stat: 'attack', stages: 1, target: 'self' }, { kind: 'stat', stat: 'speed', stages: 1, target: 'self' }]),
  // seeder
  mv('seed_pulse', 'Seed Pulse', 'signal', 'tech', 45, 100, 0, 'An old, patient signal.', 'signal_wave'),
  mv('crystal_lattice', 'Crystal Lattice', 'cryo', 'status', 0, 101, 20, 'Grows a lattice: damage halved for 3 turns.', 'shield', [{ kind: 'shield', turns: 3 }]),
  mv('harmonic_lance', 'Harmonic Lance', 'signal', 'tech', 80, 95, 30, 'A note that cuts.', 'signal_wave'),
  mv('rime_spike', 'Rime Spike', 'cryo', 'physical', 60, 95, 20, 'A spike of ancient frost. May Freeze.', 'cryo_shards', [{ kind: 'status', status: 'frozen', chance: 10, target: 'foe' }]),
  // grazer
  mv('headbutt', 'Headbutt', 'kinetic', 'physical', 40, 100, 0, 'A blunt, honest headbutt.', 'kinetic_hit'),
  mv('graze', 'Graze', 'kinetic', 'status', 0, 101, 20, 'Eats calmly: restores 40% integrity.', 'heal', [{ kind: 'heal', pct: 40, target: 'self' }]),
  mv('stampede', 'Stampede', 'kinetic', 'physical', 65, 90, 20, 'Charges with its whole weight.', 'kinetic_hit'),
  // stalker
  mv('rend', 'Rend', 'kinetic', 'physical', 45, 100, 0, 'Tearing claws.', 'kinetic_hit'),
  mv('pounce', 'Pounce', 'kinetic', 'physical', 55, 95, 15, 'Leaps first.', 'kinetic_hit', undefined, { priority: 1 }),
  mv('menace', 'Menace', 'signal', 'status', 0, 100, 10, 'A low growl: target Attack −1.', 'debuff', [{ kind: 'stat', stat: 'attack', stages: -1, target: 'foe' }]),
  mv('ember_bite', 'Ember Bite', 'thermal', 'physical', 60, 95, 20, 'Hot jaws. May Overheat.', 'thermal_burst', [{ kind: 'status', status: 'overheat', chance: 20, target: 'foe' }]),
  // glider
  mv('wing_cut', 'Wing Cut', 'kinetic', 'physical', 40, 100, 0, 'A slicing pass.', 'kinetic_hit'),
  mv('frost_glide', 'Frost Glide', 'cryo', 'tech', 55, 95, 15, 'Rides a cold updraft into the target.', 'cryo_shards'),
  mv('screech', 'Screech', 'signal', 'tech', 45, 95, 15, 'A piercing cry. May lower Accuracy.', 'signal_wave', [{ kind: 'stat', stat: 'accuracy', stages: -1, target: 'foe', chance: 50 }]),
  // raider robots
  mv('rivet_gun', 'Rivet Gun', 'kinetic', 'physical', 40, 100, 0, 'A cheap rivet gun.', 'kinetic_hit'),
  mv('scrap_cannon', 'Scrap Cannon', 'kinetic', 'physical', 65, 90, 20, 'Fires whatever is in the hopper.', 'kinetic_hit'),
  mv('shock_baton', 'Shock Baton', 'ion', 'physical', 50, 95, 15, 'A prod with a kick. May Short.', 'ion_arc', [{ kind: 'status', status: 'shorted', chance: 30, target: 'foe' }]),
  mv('flare_shot', 'Flare Shot', 'thermal', 'tech', 50, 95, 15, 'A signal flare fired point-blank. May Overheat.', 'thermal_burst', [{ kind: 'status', status: 'overheat', chance: 20, target: 'foe' }]),
  mv('smoke_screen', 'Smoke Screen', 'kinetic', 'status', 0, 101, 10, 'Dirty smoke: Evasion +1.', 'buff', [{ kind: 'stat', stat: 'evasion', stages: 1, target: 'self' }]),
  mv('jam_burst', 'Jam Burst', 'signal', 'tech', 45, 95, 15, 'Pirate jamming. May Jam.', 'signal_wave', [{ kind: 'status', status: 'jammed', chance: 30, target: 'foe' }]),
];
