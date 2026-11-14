// Out of fuel: CORA warns, and the crew can trade scrap for a cell or ping for a passing tender (always works,
// costs a day). The player is never stranded for good.

import { choose, say, type Co } from '@/engine';
import { advanceMinutes, gs, log, sfxSafe } from '@/game';

export const STRANDED_SCRAP = 15;

/** Run the stranded dialogue. Returns true when there is fuel for a jump afterwards. */
export function* strandedFlow(): Co<boolean> {
  const s = gs();
  if (s.ship.fuel >= 1) return true;
  sfxSafe('ui_error');
  yield* say('cora', ['The tanks are dry, Specialist. We cannot jump on fumes.', 'I can rig a cell from scrap, or we can call for a tender and wait.']);
  const canTrade = s.ship.scrap >= STRANDED_SCRAP;
  const i = yield* choose(null, [
    canTrade ? `Burn ${STRANDED_SCRAP} scrap into a fuel cell` : `Burn scrap (need ${STRANDED_SCRAP}, have ${s.ship.scrap})`,
    'Ping for a tender and wait a day',
    'Not now',
  ], { cancel: 2 });
  if (i === 0) {
    if (!canTrade) {
      yield* say('cora', 'Not enough scrap in the hold. The tender, then. It is a long wait, but it always comes.');
      return false;
    }
    s.ship.scrap -= STRANDED_SCRAP;
    s.ship.fuel += 1;
    sfxSafe('build');
    yield* say('robot', 'Scrap in, fuel out. One cell. It smells terrible, but it will burn.');
    log('note', `Stranded: burned ${STRANDED_SCRAP} scrap into a fuel cell.`);
    return true;
  }
  if (i === 1) {
    sfxSafe('radio_chatter');
    yield* say(null, 'A long, quiet day. Then a light on the scope: a Belt tender, running the lanes for anyone stuck.');
    advanceMinutes(24 * 60);
    s.ship.fuel += 1;
    sfxSafe('pickup');
    yield* say('cora', '"One cell, no charge. Fly safe." I have decided I like tenders.');
    log('note', 'Stranded: a passing tender gave us a fuel cell.');
    return true;
  }
  return false;
}
