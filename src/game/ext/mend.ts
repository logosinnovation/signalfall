// Repairs to a save on its way in, for faults of earlier versions that a save can still carry.

import type { Engine } from '../../engine';
import type { GameState } from '../../contracts/state';
import { repairRobotIds } from '../../systems/battle';
import { costText } from '../../systems/upgrades/common';
import { refundWithdrawn } from '../../systems/upgrades/robot';
import { recoverMoves } from './moves';

/** Called once per load, before the state goes live. Safe to run again: a mended save has nothing left to mend. */
export function mendSave(engine: Engine, state: GameState): void {
  // a damaged entry holds no robot, and the first look at its id would stop the load
  state.ship.crew = state.ship.crew.filter((c) => !!c && typeof c === 'object');
  repairRobotIds(state);
  recoverMoves(state);
  const back = refundWithdrawn(state);
  if (!back) return;
  const what = `${back.count} ability upgrade${back.count > 1 ? 's' : ''}`;
  state.story.log.push({ day: state.clock.day, kind: 'note', text: `Robot Bay: ${what} had no effect and came out. Full price returned: ${costText(back.paid)}.` });
  engine.ui.toast(`Robot Bay refund for ${what}: ${back.paid.scrap} scrap and parts. See the log.`, 'i_scrap', 6);
}
