// Engagement overlay — public entry point. Design: docs/BATTLES.md; engine: src/systems/battle.
// The side-on standoff screen (src/ui/battle/modal.ts) runs the engagement turn by turn; opts.auto or engine.fast
// resolve it instantly with the greedy policy (autoplay, tests). The exported names and signatures stay as they are.
import type { Co, Engine } from '../../engine';
import type { EngagementResult, EngagementSetup } from '../../contracts/battle';
import { PARTNER_ROLE } from '../../contracts/state';
import { installBattleArt } from '../../art/battle/index';
import { gs } from '../../game';
import { applyEngagement, simulateEngagement, squadUnits } from '../../systems/battle';
import { EngagementModal } from './modal';

export interface EngagementOpts {
  /** World index of the current planet (rebooted robots remember where they came from). */
  worldIndex?: number;
  /** Skip the presentation and resolve the whole engagement with the greedy policy (autoplay, tests, fast mode). */
  auto?: boolean;
}

/** The engagement screen currently open (debug hook / pause menu). */
export function activeEngagement(): EngagementModal | null {
  return current && !current.closed ? current : null;
}
let current: EngagementModal | null = null;

/**
 * Run one engagement and return its result. Writes everything into the live GameState before returning (squad
 * integrity/XP/levels/moves, items used, salvage, rebooted crew, Signal Index). It does NOT run "Signal lost": on
 * outcome 'lose' the caller runs the game's Signal-lost sequence (wake in the bunk).
 */
export function* openEngagement(engine: Engine, setup: EngagementSetup, opts: EngagementOpts = {}): Co<EngagementResult> {
  const state = gs();
  if (opts.auto || engine.fast || activeEngagement()) {
    const role = state.player.role ?? null;
    const out = simulateEngagement(setup, squadUnits(state), 'greedy', setup.seed, {
      role,
      partnerRole: role ? PARTNER_ROLE[role] : null,
      items: { ...state.inventory },
    });
    yield 0;
    return applyEngagement(state, out.state, { worldIndex: opts.worldIndex });
  }
  try {
    installBattleArt();
  } catch (e) {
    console.warn('[battle] icons unavailable', e);
  }
  const m = new EngagementModal(engine, setup, opts.worldIndex);
  current = m;
  engine.ui.push(m);
  yield { until: () => m.closed };
  if (current === m) current = null;
  // a scene change pops the modal without the flow finishing: onClose already finished and applied it
  return m.result ?? m.finishNow();
}
