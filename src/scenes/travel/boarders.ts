// Alien boarders from a travel event (src/data/events defs_e.ts, outcome.boarding): an engagement aboard at the
// destination sector's level. Runs inside the travel scene's scheduler, so the engagement's freeze holds the jump.
// Win: the jump carries on. Lose: Signal lost (the boarders loot and leave; you wake in your bunk) and the travel
// flow must stop (the caller returns 'left').

import type { Co, Engine } from '@/engine';
import { gs, log, signalLost } from '@/game';
import { boardingSetup } from '../../systems/battle';
import { boardingLevel, boardingSalvage, hashStr } from '../../systems/shipcombat/index';
import { openEngagement } from '../../ui/battle';

export function* alienBoarders(engine: Engine, sector: number, seed: number): Co<'win' | 'lose'> {
  const s = gs();
  try {
    engine.audio.sfx('alarm_siren', { volume: 0.6 });
  } catch {
    /* audio optional */
  }
  engine.ui.flash('#ff5a5f', 0.25);
  if (!engine.fast) yield 0.5;
  const level = boardingLevel(sector, seed);
  const setup = boardingSetup('alien', level, ((hashStr('event-boarders') ^ seed) >>> 0));
  const res = yield* openEngagement(engine, setup, { worldIndex: s.galaxy.current });
  if (res.outcome !== 'lose') {
    const scrap = Math.max(4, Math.round(boardingSalvage(sector, seed) / 2));
    s.ship.scrap += scrap;
    log('note', `Alien boarders driven off the ship; ${scrap} scrap of chewed fittings recovered.`);
    engine.ui.toast(`Boarders driven off  +${scrap} scrap`, 'i_star');
    return 'win';
  }
  yield* signalLost(engine, 'boarding');
  return 'lose';
}
