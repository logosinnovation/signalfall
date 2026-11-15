// Signature moves of the five Lighthouse Guardians and the Warden's three phases.
// Each Guardian has a 0-cost basic, a workhorse, a guard move (shield or mend) and a charged "toll" it fires on a beat.
import type { MoveDef } from '../../contracts/battle';
import { mv } from './movedef';

const SIG = { signature: true };

export const BOSS_MOVES: readonly MoveDef[] = [
  // Morrowlamp (Mireth, cryo/kinetic): a drowned harbour light
  mv('lamp_nudge', 'Lamp Nudge', 'kinetic', 'physical', 40, 100, 0, 'Swings its lamp housing into the target.', 'kinetic_hit', undefined, SIG),
  mv('keel_crush', 'Keel Crush', 'kinetic', 'physical', 80, 95, 20, 'Rolls its barnacled keel over the target.', 'kinetic_hit', undefined, SIG),
  mv('brine_veil', 'Brine Veil', 'cryo', 'status', 0, 101, 20, 'Wraps itself in cold spray: damage halved for 3 turns.', 'shield', [{ kind: 'shield', turns: 3 }], SIG),
  mv('fathom_beam', 'Fathom Beam', 'cryo', 'tech', 125, 95, 35, 'The lamp turns slowly toward you, then fires the whole sea. Charges first.', 'cryo_shards', [{ kind: 'charge' }], SIG),
  // Stillbell (Kessler's Drift, cryo/signal): a frozen bell tower
  mv('bell_tap', 'Bell Tap', 'signal', 'tech', 40, 100, 0, 'A small, cold note.', 'signal_wave', undefined, SIG),
  mv('rime_toll', 'Rime Toll', 'cryo', 'tech', 80, 95, 20, 'A toll that frosts the air. May Freeze.', 'cryo_shards', [{ kind: 'status', status: 'frozen', chance: 15, target: 'foe' }], SIG),
  mv('stillness', 'Stillness', 'cryo', 'status', 0, 101, 20, 'Goes perfectly still: Defense +1, Shielding +1.', 'shield', [{ kind: 'stat', stat: 'defense', stages: 1, target: 'self' }, { kind: 'stat', stat: 'shielding', stages: 1, target: 'self' }], SIG),
  mv('glacier_knell', 'Glacier Knell', 'signal', 'tech', 125, 95, 35, 'The great bell swings back for one long knell. Charges first.', 'signal_wave', [{ kind: 'charge' }], SIG),
  // Cinderwake (Pyre, thermal/kinetic): a lava-fed beacon crane
  mv('ash_swipe', 'Ash Swipe', 'kinetic', 'physical', 40, 100, 0, 'A swipe of the crane arm that leaves ash in the air.', 'kinetic_hit', undefined, SIG),
  mv('slag_tide', 'Slag Tide', 'thermal', 'physical', 85, 90, 20, 'Pours a tide of slag. May Overheat.', 'thermal_burst', [{ kind: 'status', status: 'overheat', chance: 20, target: 'foe' }], SIG),
  mv('vent_mend', 'Vent Mend', 'thermal', 'status', 0, 101, 25, 'Seals its cracks with fresh rock: repairs 30%.', 'heal', [{ kind: 'heal', pct: 30, target: 'self' }], SIG),
  mv('eruption_knell', 'Eruption Knell', 'thermal', 'tech', 130, 90, 40, 'The beacon floods with magma, then empties it at you. Charges first.', 'thermal_burst', [{ kind: 'charge' }], SIG),
  // Briarlight (Verdance, kinetic/signal): a beacon swallowed by the jungle
  mv('thorn_flick', 'Thorn Flick', 'kinetic', 'physical', 40, 100, 0, 'Flicks a thorned vine.', 'kinetic_hit', undefined, SIG),
  mv('briar_lash', 'Briar Lash', 'kinetic', 'physical', 25, 95, 20, 'Lashes with thorned vines: hits 2 to 4 times.', 'kinetic_hit', [{ kind: 'multi', min: 2, max: 4 }], SIG),
  mv('root_mend', 'Root Mend', 'signal', 'status', 0, 101, 25, 'Drinks through its roots: repairs 30%.', 'heal', [{ kind: 'heal', pct: 30, target: 'self' }], SIG),
  mv('bloom_flare', 'Bloom Flare', 'signal', 'tech', 125, 95, 35, 'Every flower on the tower opens toward you at once. Charges first.', 'signal_wave', [{ kind: 'status', status: 'jammed', chance: 30, target: 'foe' }, { kind: 'charge' }], SIG),
  // Ashglass (Ashfall, ion/thermal): a lighthouse of fused desert glass
  mv('grit_snap', 'Grit Snap', 'ion', 'tech', 40, 100, 0, 'A static snap through blown grit.', 'ion_arc', undefined, SIG),
  mv('glass_storm', 'Glass Storm', 'ion', 'tech', 85, 90, 20, 'A storm of charged glass. May lower Accuracy.', 'ion_arc', [{ kind: 'stat', stat: 'accuracy', stages: -1, target: 'foe', chance: 30 }], SIG),
  mv('silt_veil', 'Silt Veil', 'ion', 'status', 0, 101, 20, 'Hides in a wall of silt: damage halved for 3 turns.', 'shield', [{ kind: 'shield', turns: 3 }], SIG),
  mv('sun_lens', 'Sun Lens', 'thermal', 'tech', 135, 90, 40, 'Its glass focuses the desert noon into one point. Charges first.', 'thermal_burst', [{ kind: 'status', status: 'overheat', chance: 30, target: 'foe' }, { kind: 'charge' }], SIG),
  // The Warden (three phases)
  mv('lattice_pulse', 'Lattice Pulse', 'signal', 'tech', 45, 100, 0, 'The lattice flickers and the air goes thin.', 'signal_wave', undefined, SIG),
  mv('hush_wave', 'Hush Wave', 'signal', 'status', 0, 95, 20, 'A wave of the Hush: target Attack −1, Tech −1.', 'debuff', [{ kind: 'stat', stat: 'attack', stages: -1, target: 'foe' }, { kind: 'stat', stat: 'tech', stages: -1, target: 'foe' }], SIG),
  mv('seed_storm', 'Seed Storm', 'cryo', 'tech', 85, 95, 20, 'Throws a storm of frozen seed-glass. May Freeze.', 'cryo_shards', [{ kind: 'status', status: 'frozen', chance: 10, target: 'foe' }], SIG),
  mv('choir_dirge', 'Choir Dirge', 'signal', 'tech', 85, 95, 25, 'The Choir sings under its voice. May Jam.', 'signal_wave', [{ kind: 'status', status: 'jammed', chance: 30, target: 'foe' }], SIG),
  mv('unfolding', 'Unfolding', 'signal', 'status', 0, 101, 25, 'Opens another layer of itself: Tech +1, Shielding +1.', 'buff', [{ kind: 'stat', stat: 'tech', stages: 1, target: 'self' }, { kind: 'stat', stat: 'shielding', stages: 1, target: 'self' }], SIG),
  mv('null_arc', 'Null Arc', 'signal', 'tech', 65, 95, 25, 'An arc of nothing at all. May Short.', 'ion_arc', [{ kind: 'status', status: 'shorted', chance: 20, target: 'foe' }], SIG),
  mv('last_light', 'Last Light', 'signal', 'tech', 120, 90, 40, 'Every bead in the lattice lights, one by one. Charges first.', 'signal_wave', [{ kind: 'charge' }], SIG),
  mv('heart_flare', 'Heart Flare', 'thermal', 'tech', 80, 95, 25, 'The core burns through the lattice. May Overheat.', 'thermal_burst', [{ kind: 'status', status: 'overheat', chance: 20, target: 'foe' }], SIG),
];
