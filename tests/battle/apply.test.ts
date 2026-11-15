// applyEngagement / applySignalLost / Training Sim bookkeeping.   npx tsx tests/battle/apply.test.ts
import type { EngagementSetup } from '../../src/contracts/battle';
import { newGameState, type GameState } from '../../src/contracts/state';
import {
  applyEngagement, applySignalLost, createCompanion, createUnit, crewFromUnit, simulateEngagement, statsOf, trainingSetup,
  unitFromCrew, unitFromLead, writeLead,
} from '../../src/systems/battle';
import type { BattleState } from '../../src/systems/battle/types';
import { done, eq, ok, section } from './harness';

const wild = (lvl: number, sp = 'crawler', integrityPct = 1, rewards?: EngagementSetup['rewards']): EngagementSetup => ({
  kind: 'wild', enemies: [createUnit(sp, lvl, 5, { integrityPct })], backdrop: 'terran', canWithdraw: true, canReboot: true, seed: 11,
  ...(rewards ? { rewards } : {}),
});

function fresh(level = 5): GameState {
  const gs = newGameState();
  gs.robot.role = 'engineer';
  gs.robot.species = 'companion_engineer';
  writeLead(gs, createCompanion('engineer', level));
  gs.inventory = { logic: 2, biogel: 3 };
  gs.ship.scrap = 100;
  return gs;
}

/** A finished engagement of the squad vs `setup` (greedy, no recruiting), then forced bookkeeping fields. */
function played(gs: GameState, setup: EngagementSetup, patch: Partial<BattleState> = {}): BattleState {
  const s = simulateEngagement(setup, [unitFromLead(gs)], 'greedy', 4, { role: 'engineer', items: gs.inventory, recruit: false }).state;
  return Object.assign(s, patch);
}

section('win: items, salvage, rewards, Index, stats, XP');
{
  const gs = fresh();
  const xp0 = gs.robot.xp ?? 0;
  const s = played(gs, wild(2, 'crawler', 0.3, { scrap: 7, items: { coolant: 1 } }), { itemsUsed: { biogel: 1 }, salvaged: { servo: 2 } });
  const res = applyEngagement(gs, s, { worldIndex: 1 });
  eq(res.outcome, 'win', 'easy fight won');
  eq(gs.inventory.biogel, 2, 'used Biogel spent');
  eq(gs.inventory.servo, 2, 'salvage added');
  eq(gs.inventory.coolant, 1, 'reward items added');
  eq(gs.ship.scrap, 107, 'reward scrap added');
  ok(gs.index.seen.includes('crawler'), 'Signal Index seen');
  eq(gs.stats.enemiesDisabled, 1, 'enemies disabled counted');
  ok((gs.robot.xp ?? 0) > xp0, 'XP written to the lead');
}

section('lose / withdraw: no rewards, items still spent');
for (const outcome of ['lose', 'withdrew'] as const) {
  const gs = fresh();
  const s = played(gs, wild(2, 'crawler', 0.3, { scrap: 7 }), { itemsUsed: { biogel: 1 }, outcome });
  const res = applyEngagement(gs, s);
  eq(res.outcome, outcome, `${outcome} outcome`);
  eq(gs.ship.scrap, 100, `${outcome}: no reward scrap`);
  eq(gs.inventory.biogel, 2, `${outcome}: used Biogel still spent`);
}

section('rebooted crew');
{
  const gs = fresh();
  const bot = createUnit('crawler', 3, 9, { uid: 'rb1' });
  const s = played(gs, wild(2, 'crawler', 0.3), { rebooted: [bot], itemsUsed: { logic: 1 } });
  applyEngagement(gs, s, { worldIndex: 3 });
  eq(gs.ship.crew.length, 1, 'rebooted robot joins the crew');
  eq(gs.ship.crew[0]!.sprite, 'crew_crawler', 'crew sprite');
  eq(gs.ship.crew[0]!.rebootedOn, 3, 'rebootedOn world');
  ok(gs.squad.includes('rb1'), 'joins the squad (room)');
  ok(gs.index.rebooted.includes('crawler'), 'Index rebooted');
  eq(gs.stats.robotsRebooted, 1, 'robotsRebooted counted');
  eq(gs.inventory.logic, 1, 'Logic Core spent');
  // squad full: crew only
  gs.squad = ['a', 'b'];
  const s2 = played(gs, wild(2, 'crawler', 0.3), { rebooted: [createUnit('drone', 3, 9, { uid: 'rb2' })] });
  applyEngagement(gs, s2);
  ok(gs.ship.crew.some((c) => c.id === 'rb2') && !gs.squad.includes('rb2'), 'full squad: crew only');
}

section('Signal lost');
{
  const gs = fresh();
  const hurt = crewFromUnit(createUnit('drone', 5, 1, { uid: 'c1', integrityPct: 0.05 }));
  const fine = crewFromUnit(createUnit('crawler', 5, 2, { uid: 'c2', integrityPct: 0.9 }));
  gs.ship.crew.push(hurt, fine);
  gs.squad = ['c1'];
  gs.robot.integrity = 0;
  gs.player.health = 3;
  const lv = gs.robot.level;
  const xp = gs.robot.xp;
  const inv = JSON.stringify(gs.inventory);
  const lost = applySignalLost(gs);
  eq(gs.player.health, 100, 'wake at full health');
  eq(lost.scrapLost, 10, 'lose 10% scrap');
  eq(gs.ship.scrap, 90, 'scrap −10%');
  const lead = unitFromLead(gs);
  ok(lead.integrity >= Math.ceil(statsOf(lead).integrity * 0.5) - 1, 'lead back at the 50% floor');
  const c1 = unitFromCrew(gs.ship.crew[0]!);
  ok(c1.integrity >= Math.ceil(statsOf(c1).integrity * 0.5), 'crew back at the 50% floor');
  const c2 = unitFromCrew(gs.ship.crew[1]!);
  ok(c2.integrity >= Math.round(statsOf(c2).integrity * 0.9) - 1, 'healthy crew not lowered');
  eq(JSON.stringify(gs.inventory), inv, 'items kept');
  eq(gs.ship.crew.length, 2, 'crew kept');
  eq(gs.squad.join(), 'c1', 'squad kept');
  eq(gs.robot.level, lv, 'level kept');
  eq(gs.robot.xp, xp, 'XP kept');
}

section('Training Sim: XP kept, nothing else touched');
for (const lose of [false, true]) {
  const gs = fresh(8);
  const crew = crewFromUnit(createUnit('drone', 8, 3, { uid: 'c1', integrityPct: 0.6 }));
  gs.ship.crew.push(crew);
  gs.squad = ['c1'];
  const lead0 = unitFromLead(gs);
  lead0.integrity = Math.round(statsOf(lead0).integrity * 0.7);
  lead0.status = 'corroded';
  writeLead(gs, lead0);
  const before = { inv: JSON.stringify(gs.inventory), seen: gs.index.seen.join(), reb: gs.index.rebooted.join(), crew: gs.ship.crew.length, xp: gs.robot.xp ?? 0, scrap: gs.ship.scrap };
  let setup = trainingSetup([unitFromLead(gs), unitFromCrew(crew)], 7);
  if (lose) setup = { ...setup, enemies: [createUnit('brute', 40, 1, { nickname: 'Sim Brute', quirks: false })] };
  const out = simulateEngagement(setup, [unitFromLead(gs), unitFromCrew(crew)], 'greedy', 5, { role: 'engineer', items: gs.inventory });
  const s = out.state;
  Object.assign(s, {
    itemsUsed: { biogel: 2 }, salvaged: { servo: 1 }, rebooted: [createUnit('crawler', 3, 9, { uid: 'simrb' })],
    seen: [...s.seen, 'grazer'],
  });
  const res = applyEngagement(gs, s, { worldIndex: 2 });
  const tag = lose ? 'lost sim' : 'won sim';
  eq(res.outcome, lose ? 'lose' : 'win', `${tag}: outcome`);
  eq(JSON.stringify(gs.inventory), before.inv, `${tag}: no items spent or salvaged`);
  eq(gs.index.seen.join(), before.seen, `${tag}: sim species not added to the Index (seen)`);
  eq(gs.index.rebooted.join(), before.reb, `${tag}: nothing added to Index rebooted`);
  eq(gs.ship.crew.length, before.crew, `${tag}: no rebooted crew`);
  eq(gs.ship.scrap, before.scrap, `${tag}: scrap untouched`);
  eq(gs.stats.enemiesDisabled, 0, `${tag}: stats untouched`);
  if (!lose) ok((gs.robot.xp ?? 0) > before.xp, `${tag}: XP kept`);
  const lead = unitFromLead(gs);
  ok(Math.abs(lead.integrity / statsOf(lead).integrity - 0.7) < 0.03, `${tag}: lead integrity restored`);
  eq(lead.status, 'corroded', `${tag}: lead status restored`);
  const c = unitFromCrew(gs.ship.crew[0]!);
  ok(Math.abs(c.integrity / statsOf(c).integrity - 0.6) < 0.03, `${tag}: crew integrity restored`);
  if (lose) {
    const sim2 = simulateEngagement(setup, [createCompanion('engineer', 8)], 'greedy', 5, { role: 'engineer', keepEvents: true });
    const end = sim2.events!.find((e) => e.t === 'end');
    ok(!!end && end.t === 'end' && end.outcome === 'lose' && !/signal lost/i.test(end.text), 'lost sim end text is not "Signal lost"');
  }
}

section('Signal lost text stays for real engagements');
{
  const out = simulateEngagement(wild(40, 'brute'), [createCompanion('engineer', 2)], 'greedy', 5, { role: 'engineer', keepEvents: true });
  const end = out.events!.find((e) => e.t === 'end');
  ok(!!end && end.t === 'end' && end.outcome === 'lose' && /signal lost/i.test(end.text), 'wild loss says Signal lost');
}

done('battle apply');
