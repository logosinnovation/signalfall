// Public API of the engagement engine (pure TypeScript; no engine/DOM/three). See README.md.
export type {
  BattleAction, BattleCtx, BattlePhase, BattleState, Fighter, Ref, Side, StageKey, TurnEvent,
} from './types';
export {
  species, allSpecies, speciesByIndex, hasSpecies, move, allMoves, hasMove, trait, allTraits, companionSpecies, basicMove,
} from './data';
export { TRAITS, effectiveness, netEffectiveness, typeVs, weaknessesOf } from './traits';
export { statsOf, energyMaxOf, xpForLevel, levelForXp, xpYieldOf, BASE_ENERGY } from './stats';
export {
  createUnit, movesAtLevel, movesLearnedAt, unitFromLead, writeLead, unitFromCrew, writeCrew, crewFromUnit, crewSpecies,
  syncLevel, LEAD_UID, createCompanion, COMPANION_QUIRK,
} from './units';
export type { CreateUnitOpts } from './units';
export { startEngagement, legalActions, engagementResult, squadAfter, introText, enemyRebootable } from './engine';
export { resolveTurn, canForget, STALL_TURNS } from './turn';
export { statusImmune } from './effects';
export { freeRobotId, repairRobotIds } from './robot_ids';
export { chooseEnemyAction, scoreMove, usableMoves, bestMove, LAST_RESORT } from './ai';
export {
  rebootChance, canReboot, withdrawChance, BATTLE_ITEMS, ITEM_LABEL, COMMAND_COOLDOWN, REBOOT_THRESHOLD,
} from './actions';
export { canHurt, computeDamage, expectedDamage, hitChance, critChance, noEffectOn } from './damage';
export { activeP, activeE, nameOf } from './fighter';
export {
  encountersFor, guardianFor, trainingSetup, worldBand, speciesPool, LIGHTHOUSE_GUARDIAN_LEVEL, WARDEN_LEVEL,
} from './encounters';
export { lighthouseGuardianFor, wardenSetup, boardingSetup, boarderTier, WARDEN_PHASE_LEVELS } from './bosses';
export { SECTOR_TIERS, tierFits } from './encounters';
export { MUTANT_SPECIES, MUTANT_INDEX_START, TIER_BONUS, mutantId } from './species_mutant';
export { MUTATION_LINES } from './mutation_lines';
export { CHASSIS } from './mutation_chassis';
export { LIGHTHOUSE_BOSSES, WARDEN_PHASES, WARDEN_PHASE_LINES } from './species_boss';
export { ALIEN_BOARDERS, RAIDER_RIGS } from './species_boarder';
export { bossKit, boarderMinLevel } from './species_extra';
export { BOSS_SCRIPTS, scriptedMove } from './boss_script';
export type { BossScript } from './boss_script';
export type { BoardingSource } from './bosses';
export { simulateEngagement, greedyAction, randomAction } from './sim';
export type { SimPolicy, SimOpts, SimOutcome } from './sim';
export { squadUnits, applyEngagement, applySignalLost, restoreUnit, SQUAD_MAX, SIGNAL_LOST_FLOOR } from './apply';
