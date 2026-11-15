// Moves of the alien boarders and the late raider rigs.
import type { MoveDef } from '../../contracts/battle';
import { mv } from './movedef';

const SIG = { signature: true };

export const BOARDER_MOVES: readonly MoveDef[] = [
  // alien boarders
  mv('mandible_nip', 'Mandible Nip', 'kinetic', 'physical', 40, 100, 0, 'A nip from hull-hardened mandibles.', 'kinetic_hit'),
  mv('seam_chew', 'Seam Chew', 'kinetic', 'physical', 20, 95, 15, 'Chews along a seam: hits 2 to 4 times.', 'kinetic_hit', [{ kind: 'multi', min: 2, max: 4 }], SIG),
  mv('static_brood', 'Static Brood', 'ion', 'tech', 65, 95, 20, 'A cloud of charged young. May Short.', 'ion_arc', [{ kind: 'status', status: 'shorted', chance: 20, target: 'foe' }], SIG),
  mv('cold_latch', 'Cold Latch', 'cryo', 'physical', 70, 95, 20, 'Latches on and drinks warmth.', 'cryo_shards', [{ kind: 'drain', pct: 40 }], SIG),
  mv('void_hiss', 'Void Hiss', 'signal', 'status', 0, 90, 15, 'A hiss from somewhere airless: target Speed −1, Shielding −1.', 'debuff', [{ kind: 'stat', stat: 'speed', stages: -1, target: 'foe' }, { kind: 'stat', stat: 'shielding', stages: -1, target: 'foe' }], SIG),
  mv('spore_burst', 'Spore Burst', 'signal', 'tech', 65, 95, 20, 'Bursts a pod of drifting spores. May Corrode.', 'signal_wave', [{ kind: 'status', status: 'corroded', chance: 30, target: 'foe' }], SIG),
  mv('null_pounce', 'Null Pounce', 'cryo', 'physical', 85, 90, 25, 'Comes out of the dark with frost on its claws. May Freeze.', 'cryo_shards', [{ kind: 'status', status: 'frozen', chance: 10, target: 'foe' }], SIG),
  mv('brood_call', 'Brood Call', 'signal', 'status', 0, 101, 25, 'Calls the brood close: Attack +1, Defense +1.', 'buff', [{ kind: 'stat', stat: 'attack', stages: 1, target: 'self' }, { kind: 'stat', stat: 'defense', stages: 1, target: 'self' }], SIG),
  mv('hull_breaker', 'Hull Breaker', 'kinetic', 'physical', 100, 85, 35, 'The bite it uses on ships. Some recoil.', 'kinetic_hit', [{ kind: 'recoil', pct: 15 }], SIG),
  // late raider rigs
  mv('breach_ram', 'Breach Ram', 'kinetic', 'physical', 80, 95, 20, 'A hydraulic ram built for airlocks.', 'kinetic_hit', undefined, SIG),
  mv('cutter_torch', 'Cutter Torch', 'thermal', 'physical', 75, 95, 20, 'A cutting torch on an arm. May Overheat.', 'thermal_burst', [{ kind: 'status', status: 'overheat', chance: 20, target: 'foe' }], SIG),
  mv('hook_line', 'Hook Line', 'ion', 'physical', 65, 100, 15, 'A charged grapple that pulls the target off balance. Speed −1.', 'ion_arc', [{ kind: 'stat', stat: 'speed', stages: -1, target: 'foe', chance: 50 }], SIG),
];
