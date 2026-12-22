// No two robots share an id.   npx tsx tests/battle/robotids.test.ts
// Rebooting the same robot of a pack twice (reboot, withdraw, fight the pack again) gives two robots with two ids, and
// repairRobotIds separates the twins that saves from older builds already hold.
import { readdirSync, readFileSync } from 'node:fs';
import { newGameState, type CrewMember, type GameState } from '../../src/contracts/state';
import type { EngagementSetup } from '../../src/contracts/battle';
import { migrate } from '../../src/game/migrate';
import * as B from '../../src/systems/battle';
import { applyEngagement, createCompanion, createUnit, crewFromUnit, resolveTurn, squadUnits, startEngagement, writeLead } from '../../src/systems/battle';
import { done, eq, ok, section } from './harness';

function fresh(): GameState {
  const gs = newGameState();
  gs.robot.role = 'engineer';
  gs.robot.species = 'companion_engineer';
  writeLead(gs, createCompanion('engineer', 6));
  gs.inventory = { logic: 9 };
  return gs;
}
const ids = (gs: GameState): string[] => gs.ship.crew.map((c) => c.id);
const distinct = (xs: string[]): boolean => new Set(xs).size === xs.length;

section('the same pack fought again');
{
  const pack: EngagementSetup = {
    kind: 'wild', enemies: [createUnit('crawler', 3, 9, { integrityPct: 0.1 }), createUnit('drone', 3, 10, { uid: 'e2', integrityPct: 0.1 })],
    backdrop: 'terran', canWithdraw: true, canReboot: true, seed: 77,
  };
  const gs = fresh();
  for (let round = 1; round <= 4; round++) {
    // the same seed replays exactly, as the game does it: reboot the front robot, then pull back
    const s = startEngagement(pack, [squadUnits(gs)[0]!], { role: 'engineer', partnerRole: null, items: gs.inventory, seed: pack.seed });
    let guard = 0;
    while (!s.rebooted.length && guard++ < 20) resolveTurn(s, { kind: 'reboot' });
    guard = 0;
    while (s.phase !== 'over' && guard++ < 40) resolveTurn(s, { kind: 'withdraw' });
    eq(s.rebooted.length, 1, `round ${round}: one robot rebooted`);
    gs.inventory.logic = 9;
    const res = applyEngagement(gs, s, { worldIndex: 7 });
    eq(gs.ship.crew.length, round, `round ${round}: it joined the crew`);
    ok(distinct(['lead', ...ids(gs)]), `round ${round}: every robot has its own id (${ids(gs).join(' ')})`);
    eq(res.rebooted[0]!.uid, ids(gs)[round - 1], `round ${round}: the result names the robot that joined`);
    ok(distinct(squadUnits(gs).map((u) => u.uid)), `round ${round}: the squad holds different robots`);
  }
  eq(gs.squad.length, 2, 'the squad filled up with the first two');
  eq(gs.squad.join(), ids(gs).slice(0, 2).join(), 'the squad points at them');
}

section('repairing a save that holds twins');
{
  const bot = (id: string, name: string, level: number): CrewMember => ({ ...crewFromUnit(createUnit('crawler', level, level, { uid: id })), name });
  const gs = fresh();
  gs.ship.crew = [bot('rx', 'First', 9), bot('a', 'Alone', 4), bot('rx', 'Second', 3), bot('rx_2', 'Taken', 5), bot('rx', 'Third', 2), bot('lead', 'Imposter', 2)];
  gs.ship.crew[2]!.station = 'bay';
  gs.squad = ['rx', 'rx'];
  const plain = (c: CrewMember): string => JSON.stringify({ ...c, id: '' });
  const before = gs.ship.crew.map(plain);
  eq(B.repairRobotIds(gs), 3, 'three robots get a new id');
  ok(distinct(['lead', ...ids(gs)]), `every robot has its own id (${ids(gs).join(' ')})`);
  eq(`${ids(gs)[0]} ${ids(gs)[1]} ${ids(gs)[3]}`, 'rx a rx_2', 'the first robot with an id and all others keep theirs');
  eq(gs.ship.crew.map(plain).join(), before.join(), 'nothing but ids changed, and no robot was dropped');
  eq(gs.squad.join(), `rx,${ids(gs)[2]}`, 'the squad fields both twins');
  eq(squadUnits(gs).slice(1).map((u) => u.nickname).join(), 'First,Second', 'as two robots beside the lead');
  const once = JSON.stringify(gs);
  eq(B.repairRobotIds(gs), 0, 'a second repair finds nothing');
  eq(JSON.stringify(gs), once, 'and changes nothing');
  gs.squad = ['a', 'a'];
  B.repairRobotIds(gs);
  eq(gs.squad.join(), 'a', 'one robot cannot hold two squad places');
}

section('healthy saves are left alone');
{
  const dir = new URL('../fixtures/saves/', import.meta.url);
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const file = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as Record<string, unknown>;
    const st = migrate((file.state ?? file) as Record<string, unknown>) as unknown as GameState;
    const before = JSON.stringify(st);
    eq(B.repairRobotIds(st), 0, `${f}: no id changed`);
    eq(JSON.stringify(st), before, `${f}: unchanged`);
  }
  const empty = newGameState();
  eq(B.repairRobotIds(empty), 0, 'a new game has nothing to repair');
}

done('battle robot ids');
