// Squad slots, station rule, rename, and Robot Bay repairs.   npx tsx tests/ship/squad.test.ts
import { statsOf, unitFromCrew, unitFromLead } from '../../src/systems/battle';
import {
  addToSquad, assignStation, clearSquadSlot, dutyCost, integrityOf, normalizeSquad, removeFromSquad, renameRobot,
  repairAmount, repairPlanFor, repairUnit, repairUnitFull, setSquadSlot, swapSquad,
} from '../../src/systems/upgrades';
import { done, eq, ok, section } from './harness';
import { shipState } from './fixture';

section('set / clear / reorder');
{
  const s = shipState();
  s.ship.crew[0]!.station = 'shields';
  ok(dutyCost(s, 'crew_0')?.station === 'shields', 'duty cost names the station');
  ok(addToSquad(s, 'crew_0').ok, 'add first');
  eq(s.ship.crew[0]!.station, null, 'squad robot leaves its station');
  ok(addToSquad(s, 'crew_1').ok, 'add second');
  ok(!addToSquad(s, 'crew_2').ok, 'third crew robot refused (lead + 2)');
  ok(!addToSquad(s, 'crew_1').ok, 'duplicate refused');
  eq(s.squad.join(','), 'crew_0,crew_1', 'order kept');
  ok(swapSquad(s).ok, 'swap');
  eq(s.squad.join(','), 'crew_1,crew_0', 'swapped');
  ok(setSquadSlot(s, 0, 'crew_2').ok, 'replace slot 0');
  eq(s.squad.join(','), 'crew_2,crew_0', 'replaced');
  ok(setSquadSlot(s, 1, 'crew_2').ok, 'move a member to the other slot');
  eq(s.squad.join(','), 'crew_0,crew_2', 'moving swaps');
  ok(clearSquadSlot(s, 0).ok, 'clear slot 0');
  eq(s.squad.join(','), 'crew_2', 'cleared');
  ok(!clearSquadSlot(s, 1).ok, 'clearing an empty slot fails');
  ok(!swapSquad(s).ok, 'swap needs two');
  ok(removeFromSquad(s, 'crew_2').ok && s.squad.length === 0, 'remove');
  ok(!setSquadSlot(s, 0, 'nobody').ok, 'unknown id refused');
  ok(!setSquadSlot(s, 2, 'crew_1').ok, 'slot 2 does not exist');
}

section('station rule + normalize');
{
  const s = shipState();
  addToSquad(s, 'crew_0');
  ok(assignStation(s, 'crew_0', 'engines').ok, 'station a squad robot');
  eq(s.squad.length, 0, 'a robot on duty leaves the squad');
  s.squad = ['ghost', 'crew_1', 'crew_1', 'crew_2', 'crew_0'];
  eq(normalizeSquad(s).join(','), 'crew_1,crew_2', 'unknown ids and duplicates dropped, capped at 2');
}

section('rename');
{
  const s = shipState();
  ok(renameRobot(s, 'lead', '  Sprocket  ').ok && s.robot.name === 'Sprocket', 'lead renamed, trimmed');
  ok(renameRobot(s, 'crew_1', 'A very long robot name').ok && s.ship.crew[1]!.name.length <= 12, 'crew renamed, capped');
  ok(!renameRobot(s, 'crew_1', '<<>>').ok, 'empty after filtering refused');
  ok(!renameRobot(s, 'nope', 'X').ok, 'unknown robot');
}

section('repairs');
{
  const s = shipState();
  const c = s.ship.crew[1]!;
  const max = statsOf(unitFromCrew(c)).integrity;
  c.integrity = 1;
  s.inventory = { biogel: 1, alloy: 1, sample: 5 };
  eq(repairAmount(s, 'crew_1', 'biogel'), Math.ceil(max * 0.4), 'biogel = 40% of battle max');
  ok(!repairUnit(s, 'crew_1', 'datashard').ok, 'non-repair item refused');
  ok(repairUnit(s, 'crew_1', 'biogel').ok, 'biogel repair');
  eq(c.integrity, 1 + Math.ceil(max * 0.4), 'crew integrity in battle scale');
  eq(s.inventory.biogel, 0, 'biogel spent');
  ok(!repairUnit(s, 'crew_1', 'biogel').ok, 'none left');
  const p = repairPlanFor(s, 'crew_1');
  ok(p.count > 0 && p.reaches <= max, 'plan from storage');
  ok(repairUnitFull(s, 'crew_1').ok, 'full repair');
  eq(integrityOf(s, 'crew_1').cur, p.reaches, 'reaches the plan');
  // the lead (field scale) repairs by ratio
  const l = unitFromLead(s);
  s.robot.integrity = Math.round(s.robot.integrityMax * 0.2);
  s.robot.status = 'overheat';
  s.inventory.biogel = 3;
  const before = integrityOf(s, 'lead').cur;
  ok(repairUnit(s, 'lead', 'biogel').ok, 'lead repair');
  ok(integrityOf(s, 'lead').cur > before, 'lead integrity rose');
  ok(s.robot.integrity <= s.robot.integrityMax, 'field integrity stays within its max');
  eq(s.robot.status ?? null, null, 'status flushed');
  ok(statsOf(l).integrity > 0, 'lead stats');
  s.robot.integrity = s.robot.integrityMax;
  ok(!repairUnitFull(s, 'lead').ok, 'full lead refused');
}

done('ship/squad');
