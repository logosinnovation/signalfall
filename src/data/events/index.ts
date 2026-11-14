// Travel events: data + pure helpers. No side effects at import time.
export { EVENTS, getEvent, randomEvents } from './catalog';
export {
  applyOutcome, availableChoices, checkRequirement, EXT_LAST, EXT_SEEN, isEligible, nextEvent, pickEvent,
  requirementTag, resolveChoice, sectorLabel, seenFlag,
} from './resolve';
export type { AppliedOutcome, AvailableChoice, RequirementCheck, ResolvedOutcome, RngNext } from './resolve';
