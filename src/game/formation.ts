// Follower formation: where allies (robots, Juno) stand beside the leader. Moved from the retired real-time combat
// module (src/systems/combat/allies.ts) unchanged.
import type { Actor } from '../engine';

/** Sideways distance at which two upright sprites stop overlapping on screen (sprite widths, 16 px per unit). */
export function clearSide(a: Actor, b: Actor): number {
  const w = (x: Actor): number => (x.sheet?.frameW ?? 16) / 16;
  return (w(a) + w(b)) * 0.5 * 0.85 + 0.1;
}

/**
 * Slot beside a leader, on `side` (+1 right of its facing, -1 left), a little behind. With `who` (the follower) the
 * side distance widens to clear both sprites (big robots such as the Military Bastion), and while the leader walks
 * north (away from the camera) "behind" would be toward the camera, in front of the leader on screen: the slot then
 * moves abreast and never south of the leader, so the follower can't occlude them.
 */
export function slotBeside(leader: Actor, side: number, sideDist: number, back: number, who?: Actor): { x: number; z: number } {
  const sp = Math.hypot(leader.vx, leader.vz);
  let fx: number, fz: number;
  if (sp > 0.5) {
    fx = leader.vx / sp;
    fz = leader.vz / sp;
  } else {
    const f = leader.facing;
    fx = f === 'left' ? -1 : f === 'right' ? 1 : 0;
    fz = f === 'up' ? -1 : f === 'down' ? 1 : 0;
  }
  const north = Math.max(0, -fz);
  const lateral = who ? Math.max(sideDist, clearSide(leader, who)) : sideDist;
  const b = back * (1 - north);
  let x = leader.x - fz * side * lateral - fx * b;
  let z = leader.z + fx * side * lateral - fz * b;
  if (north > 0.5) z = Math.min(z, leader.z - 0.1);
  // lead the slot by the leader's motion: followers chase it with a speed-proportional lag (about 0.8-1 unit at a
  // walk), so without a lead they settle trailing behind, which walking north means in front of the leader on screen
  if (who && sp > 0.5) {
    const k = Math.min(1.1, sp * 0.24) / sp;
    x += leader.vx * k;
    z += leader.vz * k;
  }
  return { x, z };
}
