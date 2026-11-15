// SIGNALFALL gates and hazards on foot. Public API (see README.md). No side effects at import time.
// Works without the real-time combat controller; src/systems/combat re-exports the original names.

export { performGateSolution, applySolvedGate, setGateBlockers, addGateBlockers, tilePatch } from './sequences';
export { canSolve, solversFor, sequenceFor, abilityOwner, hazardDrain, constructScrap, GATE_SEQUENCES } from './logic';
export type { GateSequence } from './logic';
export { HAZARD_MOD, HAZARD_DRAIN, HAZARD_COLOR, SCIENTIST_HAZARD_MUL } from './hazards';
export { GATE_VERB, gateVerb } from './labels';
export { hazardTick } from './tick';
export type { HazardTickOpts } from './tick';
export { pickGateSolution, gateDoer, payGateScrap } from './choose';
export { runGateSolution } from './solve';
export type { GateParty, GateChoice } from './choose';
export type { RunGateOpts } from './solve';
export { ROBOT_SLOTS, PLAYER_SKILLS, PLAYER_GATE_SKILLS } from './slots';
