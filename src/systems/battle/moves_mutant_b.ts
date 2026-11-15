// Moves of the mutation lines, part 2 (Aquatic, Aerial, Burrowing, Swarm, Sun-fed, Choir-touched).
import type { MoveDef } from '../../contracts/battle';
import { mv } from './movedef';

const SIG = { signature: true };

export const MUTANT_MOVES_B: readonly MoveDef[] = [
  // Aquatic
  mv('undertow', 'Undertow', 'cryo', 'physical', 60, 95, 15, 'Drags the target under cold water. Speed −1.', 'cryo_shards', [{ kind: 'stat', stat: 'speed', stages: -1, target: 'foe', chance: 30 }]),
  mv('brine_jet', 'Brine Jet', 'cryo', 'tech', 70, 100, 20, 'A salt jet that goes first.', 'cryo_shards', undefined, { priority: 1, signature: true }),
  mv('pressure_dive', 'Pressure Dive', 'cryo', 'physical', 90, 90, 35, 'Comes up from the deep and drains warmth back into itself.', 'cryo_shards', [{ kind: 'drain', pct: 30 }], SIG),
  // Aerial
  mv('gust_rake', 'Gust Rake', 'ion', 'physical', 55, 100, 15, 'Rakes past on a charged gust.', 'ion_arc'),
  mv('updraft_strike', 'Updraft Strike', 'kinetic', 'physical', 65, 95, 20, 'Rises, then drops. Strikes first.', 'kinetic_hit', undefined, { priority: 1, signature: true }),
  mv('sky_sunder', 'Sky Sunder', 'ion', 'physical', 95, 90, 35, 'A dive through the cloud deck. Its own Evasion +1.', 'ion_arc', [{ kind: 'stat', stat: 'evasion', stages: 1, target: 'self' }], SIG),
  // Burrowing
  mv('tunnel_strike', 'Tunnel Strike', 'kinetic', 'physical', 60, 95, 15, 'Erupts from below.', 'kinetic_hit'),
  mv('sinkhole', 'Sinkhole', 'kinetic', 'status', 0, 90, 20, 'Collapses the ground: target Speed −1, Evasion −1.', 'debuff', [{ kind: 'stat', stat: 'speed', stages: -1, target: 'foe' }, { kind: 'stat', stat: 'evasion', stages: -1, target: 'foe' }], SIG),
  mv('core_breach', 'Core Breach', 'thermal', 'physical', 95, 85, 35, 'Digs into a hot seam and bursts out. May Overheat.', 'thermal_burst', [{ kind: 'status', status: 'overheat', chance: 20, target: 'foe' }], SIG),
  // Swarm
  mv('split_rush', 'Split Rush', 'kinetic', 'physical', 18, 95, 15, 'Splits into pieces that hit 2 to 4 times.', 'kinetic_hit', [{ kind: 'multi', min: 2, max: 4 }]),
  mv('cloud_of_cuts', 'Cloud of Cuts', 'kinetic', 'physical', 15, 90, 25, 'A cloud of tiny blades: hits 3 to 5 times.', 'kinetic_hit', [{ kind: 'multi', min: 3, max: 5 }], SIG),
  mv('thousandfold', 'Thousandfold', 'signal', 'status', 0, 101, 30, 'Every part syncs: Attack +1, Speed +1, Direct hits likelier.', 'buff', [{ kind: 'stat', stat: 'attack', stages: 1, target: 'self' }, { kind: 'stat', stat: 'speed', stages: 1, target: 'self' }, { kind: 'crit_up' }], SIG),
  // Sun-fed
  mv('glare', 'Glare', 'thermal', 'tech', 55, 100, 10, 'Flashes stored sunlight. May lower Accuracy.', 'thermal_burst', [{ kind: 'stat', stat: 'accuracy', stages: -1, target: 'foe', chance: 20 }]),
  mv('focused_beam', 'Focused Beam', 'thermal', 'tech', 75, 95, 25, 'Folds its panels into a lens. May Overheat.', 'thermal_burst', [{ kind: 'status', status: 'overheat', chance: 20, target: 'foe' }], SIG),
  mv('noon_lance', 'Noon Lance', 'thermal', 'tech', 120, 95, 30, 'Charges for a turn, then fires a beam of noon.', 'thermal_burst', [{ kind: 'charge' }], SIG),
  // Choir-touched
  mv('choir_whisper', 'Choir Whisper', 'signal', 'tech', 65, 100, 15, 'A voice that is not its own. Target Tech −1.', 'signal_wave', [{ kind: 'stat', stat: 'tech', stages: -1, target: 'foe', chance: 30 }]),
  mv('hollow_hymn', 'Hollow Hymn', 'signal', 'tech', 80, 95, 25, 'The Choir sings through it. May Jam.', 'signal_wave', [{ kind: 'status', status: 'jammed', chance: 30, target: 'foe' }], SIG),
  mv('last_chorus', 'Last Chorus', 'signal', 'tech', 100, 90, 35, 'Every Choir-touched voice nearby, all at once. Drains a little.', 'signal_wave', [{ kind: 'drain', pct: 25 }], SIG),
];
