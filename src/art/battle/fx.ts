// Battle FX strips: small animated PixelImage frame lists (anchor ax,ay = the point placed on the target), cached per id.
import { BUILDERS, type BattleFx } from './fxreg';
import './fxA';
import './fxB';
import './fxC';

export type { BattleFx };
export const BATTLE_FX_IDS: readonly string[] = [
  'impact_kinetic', 'burst_thermal', 'embers', 'shards_cryo', 'frost', 'arc_ion', 'ring_signal', 'glitch',
  'heal_sparkle', 'shield_hex', 'buff_up', 'debuff_down', 'core_projectile', 'sync_ring', 'restore_burst',
  'powerdown_sparks', 'level_up_rays', 'swap_beam', 'charge_glow',
];
const cache = new Map<string, BattleFx | null>();

/** Animated effect for an engagement event, or null for an unknown id. Frames are 1x pixels; the overlay scales them to the target robot (integer scale). */
export function battleFx(id: string): BattleFx | null {
  if (cache.has(id)) return cache.get(id)!;
  const b = BUILDERS[id];
  let r: BattleFx | null = null;
  if (b) { try { r = b(); } catch (e) { console.error('battleFx', id, e); } }
  cache.set(id, r);
  return r;
}
