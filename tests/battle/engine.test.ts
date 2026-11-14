// Engagement engine behaviour.   npx tsx tests/battle/engine.test.ts
// Determinism (same seed → identical events), JSON-safe state, legal actions per phase, reboot odds, withdraw rules,
// learn-move choice, Signal lost / applyEngagement bookkeeping, and random-policy fuzzing (no crash, always ends).
import type { EngagementSetup } from '../../src/contracts/battle';
import { newGameState } from '../../src/contracts/state';
import { getGalaxy } from '../../src/systems/galaxy';
import {
  applyEngagement, applySignalLost, createCompanion, createUnit, encountersFor, guardianFor, legalActions, rebootChance,
  resolveTurn, simulateEngagement, startEngagement, statsOf, xpForLevel,
} from '../../src/systems/battle';
import { done, eq, ok, section } from './harness';

const world = getGalaxy()[1]!;
const wild = (lvl: number, sp = 'crawler', integrityPct = 1): EngagementSetup => ({
  kind: 'wild', enemies: [createUnit(sp, lvl, 5, { integrityPct })], backdrop: 'terran', canWithdraw: true, canReboot: true, seed: 11,
});

section('determinism');
for (const seed of [1, 2, 3]) {
  const a = simulateEngagement(encountersFor(world, seed)[2]!, [createCompanion('scout', 3)], 'greedy', seed, { role: 'scout', partnerRole: 'engineer', items: { biogel: 2, logic: 2 }, keepEvents: true });
  const b = simulateEngagement(encountersFor(world, seed)[2]!, [createCompanion('scout', 3)], 'greedy', seed, { role: 'scout', partnerRole: 'engineer', items: { biogel: 2, logic: 2 }, keepEvents: true });
  eq(JSON.stringify(a.events), JSON.stringify(b.events), `same seed ${seed} → same events`);
  eq(JSON.stringify(a.state), JSON.stringify(JSON.parse(JSON.stringify(a.state))), 'state is plain JSON');
}
eq(JSON.stringify(encountersFor(world, 9)), JSON.stringify(encountersFor(world, 9)), 'encounters deterministic');
ok(JSON.stringify(encountersFor(world, 9)) !== JSON.stringify(encountersFor(world, 10)), 'encounters vary by seed');

section('legal actions');
const s0 = startEngagement(wild(3), [createCompanion('engineer', 3)], { role: 'engineer', partnerRole: 'scout', items: { biogel: 1, logic: 1 }, seed: 1 });
const acts = legalActions(s0);
ok(acts.some((a) => a.kind === 'move'), 'moves offered');
ok(acts.some((a) => a.kind === 'command'), 'command offered');
ok(acts.some((a) => a.kind === 'assist'), 'assist offered');
ok(acts.some((a) => a.kind === 'withdraw'), 'withdraw offered in wild');
ok(!acts.some((a) => a.kind === 'reboot'), 'no reboot at full integrity');
ok(!acts.some((a) => a.kind === 'item' && a.item === 'biogel'), 'no biogel at full integrity');
resolveTurn(s0, { kind: 'command' });
ok(!legalActions(s0).some((a) => a.kind === 'command'), 'command cooling down');
const g = startEngagement(guardianFor(world), [createCompanion('engineer', 6)], { role: 'engineer', partnerRole: null, items: { logic: 3 }, seed: 1 });
ok(!legalActions(g).some((a) => a.kind === 'withdraw' || a.kind === 'reboot'), 'no withdraw or reboot vs Guardians');
eq(guardianFor(world).enemies[0]!.level, 6, 'Halcyon Guardian is level 6');

section('reboot');
const weak = startEngagement(wild(4, 'crawler', 0.2), [createCompanion('engineer', 4)], { role: 'engineer', partnerRole: null, items: { logic: 5 }, seed: 3 });
const c1 = rebootChance(weak);
ok(c1 > 0.3 && c1 <= 0.95, `crawler at 20% is likely (${c1.toFixed(2)})`);
ok(legalActions(weak).some((a) => a.kind === 'reboot'), 'reboot offered under 35%');
const sci = startEngagement(wild(4, 'crawler', 0.2), [createCompanion('scientist', 4)], { role: 'scientist', partnerRole: null, items: { logic: 5 }, seed: 3 });
ok(rebootChance(sci) < c1, 'Engineer bonus raises reboot odds');
const seedr = startEngagement(wild(20, 'seeder', 0.2), [createCompanion('engineer', 20)], { role: 'scientist', partnerRole: null, items: { logic: 5 }, seed: 3 });
ok(rebootChance(seedr) < rebootChance(sci) && rebootChance(seedr) > 0, 'Seeders are hard but possible');
const wl = startEngagement(wild(4, 'grazer', 0.1), [createCompanion('engineer', 4)], { role: 'engineer', partnerRole: null, items: { logic: 5 }, seed: 3 });
eq(rebootChance(wl), 0, 'wildlife cannot be rebooted');
let okCount = 0;
for (let i = 0; i < 300; i++) {
  const st = startEngagement(wild(4, 'crawler', 0.2), [createCompanion('scientist', 4)], { role: 'scientist', partnerRole: null, items: { logic: 1 }, seed: i });
  const p = rebootChance(st);
  const ev = resolveTurn(st, { kind: 'reboot' });
  if (ev.some((e) => e.t === 'reboot_ok')) okCount++;
  if (i === 0) ok(p > 0, 'chance positive');
}
const expected = rebootChance(startEngagement(wild(4, 'crawler', 0.2), [createCompanion('scientist', 4)], { role: 'scientist', partnerRole: null, items: { logic: 1 }, seed: 0 }));
ok(Math.abs(okCount / 300 - expected) < 0.08, `reboot success rate ${(okCount / 300).toFixed(2)} ≈ ${expected.toFixed(2)}`);

section('learn move');
const learner = createCompanion('engineer', 4);
learner.xp = xpForLevel(5) - 1;
learner.moves = ['wrench_strike', 'weld_arc', 'build_barrier', 'overclock'];
const ls = startEngagement(wild(5, 'swarmling', 0.05), [learner], { role: 'engineer', partnerRole: null, items: {}, seed: 2 });
let guard = 0;
while (ls.phase === 'choose' && guard++ < 20) resolveTurn(ls, { kind: 'move', move: 'wrench_strike' });
ok(ls.phase === 'learn', 'a 4-move robot must choose');
if (ls.phase === 'learn') {
  const la = legalActions(ls);
  ok(la.every((a) => a.kind === 'learn'), 'learn phase only offers learn actions');
  ok(!la.some((a) => a.kind === 'learn' && a.forget === 0), 'the basic move cannot be forgotten');
  resolveTurn(ls, { kind: 'learn', forget: 1 });
  ok(ls.player[0]!.unit.moves.includes('patch_job'), 'learned Patch Job by forgetting a move');
}
ok(ls.player[0]!.unit.level === 5 && ls.phase === 'over', 'leveled to 5 and finished');

section('apply + signal lost');
const gs = newGameState();
gs.robot.role = 'engineer';
gs.robot.species = 'companion_engineer';
gs.inventory = { logic: 2, biogel: 1 };
gs.ship.scrap = 100;
const sim = simulateEngagement(wild(2, 'crawler', 0.2), [createCompanion('engineer', 4)], 'greedy', 4, { role: 'engineer', items: gs.inventory });
const res = applyEngagement(gs, sim.state, { worldIndex: 1 });
eq(res.outcome, 'win', 'easy fight won');
ok(gs.index.seen.includes('crawler'), 'Signal Index seen');
if (res.rebooted.length) {
  eq(gs.ship.crew.length, 1, 'rebooted robot joined the crew');
  eq(gs.ship.crew[0]!.sprite, 'crew_crawler', 'crew sprite');
  ok(gs.squad.includes(gs.ship.crew[0]!.id), 'rebooted robot joins the squad');
  eq(gs.inventory.logic, 2 - (sim.state.itemsUsed.logic ?? 0), 'logic cores spent');
}
gs.robot.integrity = 0;
const lost = applySignalLost(gs);
eq(gs.player.health, 100, 'wake at full health');
eq(lost.scrapLost, 10, 'lose 10% scrap');
ok(gs.robot.integrity >= gs.robot.integrityMax * 0.45, 'robot back at the free floor');

section('fuzz (random policy)');
let ended = 0;
for (let i = 0; i < 150; i++) {
  const setups = encountersFor(getGalaxy()[20 + (i % 60)]!, i);
  const setup = setups[i % setups.length]!;
  const lvl = setup.enemies[0]!.level;
  const squad = [createCompanion((['engineer', 'scout', 'scientist', 'military'] as const)[i % 4], lvl), createUnit('drone', lvl, i, { uid: 'c1' })];
  const out = simulateEngagement(setup, squad, 'random', i, { role: 'engineer', partnerRole: 'scout', items: { biogel: 2, coolant: 1, reset_chip: 1, capacitor: 1, logic: 2 } });
  if (out.state.phase === 'over') ended++;
  for (const f of out.state.player) ok(f.unit.integrity >= 0 && f.unit.integrity <= statsOf(f.unit).integrity, 'integrity in range');
  ok(out.state.player.every((f) => f.unit.moves.length <= 4), 'never more than 4 moves');
}
eq(ended, 150, 'every random engagement ends');

done('battle engine');
