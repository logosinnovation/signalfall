// Compact move constructor shared by the move tables.
import type { BattleType, MoveCategory, MoveDef, MoveEffect } from '../../contracts/battle';

export function mv(
  id: string, name: string, type: BattleType, category: MoveCategory, power: number, accuracy: number, cost: number,
  desc: string, fx: string, effects?: MoveEffect[], extra?: { priority?: number; signature?: boolean },
): MoveDef {
  const d: MoveDef = { id, name, type, category, power, accuracy, cost, desc, fx };
  if (effects && effects.length) d.effects = effects;
  if (extra?.priority) d.priority = extra.priority;
  if (extra?.signature) d.signature = true;
  return d;
}

/** Default fx preset for a damaging move of a type. */
export const TYPE_FX: Readonly<Record<BattleType, string>> = {
  kinetic: 'kinetic_hit',
  thermal: 'thermal_burst',
  cryo: 'cryo_shards',
  ion: 'ion_arc',
  signal: 'signal_wave',
};
