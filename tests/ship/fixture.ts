// A small v2 save for tests/ship: an Engineer lead and three rebooted crew robots of different species.
import { newGameState, type GameState } from '../../src/contracts/state';
import { createCompanion, createUnit, crewFromUnit, writeLead } from '../../src/systems/battle';

export function shipState(leadLevel = 12): GameState {
  const s = newGameState();
  s.player.role = 'engineer';
  s.robot.role = 'engineer';
  s.robot.name = 'Bolt';
  writeLead(s, createCompanion('engineer', leadLevel, 'Bolt'));
  const specs: [string, number][] = [['crawler', 10], ['drone', 14], ['sentinel', 4]];
  specs.forEach(([sp, lv], i) => {
    const u = createUnit(sp, lv, 100 + i, { uid: `crew_${i}` });
    const c = crewFromUnit(u, `Unit ${i}`);
    c.id = `crew_${i}`;
    s.ship.crew.push(c);
  });
  s.ship.scrap = 500;
  return s;
}
