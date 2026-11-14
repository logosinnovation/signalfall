// Public API of the engagement engine (pure TypeScript; no engine/DOM/three). See README.md.
export type {
  BattleAction, BattleCtx, BattlePhase, BattleState, Fighter, Ref, Side, StageKey, TurnEvent,
} from './types';
export {
  species, allSpecies, speciesByIndex, hasSpecies, move, allMoves, hasMove, trait, allTraits, companionSpecies, basicMove,
} from './data';
export { TRAITS, effectiveness, typeVs, weaknessesOf } from './traits';
export { statsOf, energyMaxOf, xpForLevel, levelForXp, xpYieldOf, BASE_ENERGY } from './stats';
export {
  createUnit, movesAtLevel, movesLearnedAt, unitFromLead, writeLead, unitFromCrew, writeCrew, crewFromUnit, crewSpecies,
  syncLevel, LEAD_UID, createCompanion, COMPANION_QUIRK,
} from './units';
export type { CreateUnitOpts } from './units';
export { startEngagement, legalActions, engagementResult, squadAfter, introText, enemyRebootable } from './engine';
export { resolveTurn, canForget } from './turn';
export { chooseEnemyAction, scoreMove, usableMoves, bestMove } from './ai';
export {
  rebootChance, canReboot, withdrawChance, BATTLE_ITEMS, ITEM_LABEL, COMMAND_COOLDOWN, REBOOT_THRESHOLD,
} from './actions';
export { computeDamage, expectedDamage, hitChance, critChance } from './damage';
export { activeP, activeE, nameOf } from './fighter';
export {
  encountersFor, guardianFor, trainingSetup, worldBand, speciesPool, LIGHTHOUSE_GUARDIAN_LEVEL, WARDEN_LEVEL,
} from './encounters';
export { simulateEngagement, greedyAction, randomAction } from './sim';
export type { SimPolicy, SimOpts, SimOutcome } from './sim';
export { squadUnits, applyEngagement, applySignalLost, restoreUnit, SQUAD_MAX, SIGNAL_LOST_FLOOR } from './apply';
