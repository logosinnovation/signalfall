// Hazard zones on foot: drains the player's health unless the suit has the matching mod (Scientists drain half).
// Works with any WorldScene — no combat controller needed. The real-time controller's hazardTick delegates here.

import type { Hazard } from '../../contracts/gameplay';
import type { GameState } from '../../contracts/state';
import type { Actor, WorldScene } from '../../engine';
import { HAZARD_COLOR } from './hazards';
import { hazardDrain } from './logic';

export interface HazardTickOpts {
  /** Floating "-1" cue (the combat controller passes its Fx floater; omitted = flash and particles only). */
  float?: (x: number, y: number, z: number, text: string, color: string) => void;
  /** Called once, on the tick that takes the player's health from above 0 to 0 ("Signal lost" on a planet). */
  onDepleted?: (at: { x: number; z: number }) => void;
}

/**
 * One hazard tick for `player` standing in `zone`. Does nothing while the scene is not under player control.
 * Writes state.player.health and returns the health drained this tick.
 */
export function hazardTick(scene: WorldScene, player: Actor, state: GameState, zone: Hazard, dt = 1 / 60, opts: HazardTickOpts = {}): number {
  if (!scene.controlActive) return 0;
  const d = hazardDrain(state, zone, dt);
  if (d <= 0 || zone === 'none') return 0;
  const before = state.player.health;
  state.player.health = Math.max(0, before - d);
  const p = player;
  p.data.hazardAcc = ((p.data.hazardAcc as number | undefined) ?? 0) + d;
  if ((p.data.hazardAcc as number) >= 1) {
    p.data.hazardAcc = 0;
    const col = HAZARD_COLOR[zone];
    p.flash(col, 0.15);
    opts.float?.(p.x, p.y + 1.6, p.z, '1', col);
    scene.particles.burst(zone === 'cold' ? 'snow' : zone === 'heat' ? 'embers' : 'sparkles', p.x, p.y + 0.6, p.z, 3, { radius: 0.3, color: col });
  }
  if (before > 0 && state.player.health <= 0) opts.onDepleted?.({ x: p.x, z: p.z });
  return d;
}
