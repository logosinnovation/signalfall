// SIGNALFALL field combat and abilities. Public API (see README.md). No side effects at import time.

export { attachCombat } from './controller';
export { performGateSolution, applySolvedGate, setGateBlockers, addGateBlockers, tilePatch } from './gates';
export { canSolve, solversFor, sequenceFor, hazardDrain, constructScrap, GATE_SEQUENCES } from './gatelogic';
export type { GateSequence } from './gatelogic';
export {
  ENEMY_DEFS, enemyDef, enemyDefList, TOOL, ROBOT_SLOTS, PLAYER_SKILLS, ASSIST_COMBAT, HAZARD_MOD, HAZARD_DRAIN, ARMOR_MOD,
} from './defs';
export type { CombatEnemyDef } from './defs';
export type { CombatController, CombatOptions, CombatEvents, EnemyHandle, EnemyState, SpawnOpts } from './types';
