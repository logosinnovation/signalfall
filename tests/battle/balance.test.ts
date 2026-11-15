// Balance gates (slow: a few minutes).   npx tsx tests/battle/balance.test.ts [seeds=200]
// Pass criteria (scenarios in tools/battle/scenarios.ts, greedy policy):
//  1. Halcyon: EACH starter at level 1, starting items 3 Biogel + 3 Logic Cores, only Halcyon's encounters: its wild
//     fights in order (integrity persists; rebooted robots join the squad up to 3; the player sleeps aboard — full
//     repair — every 3 fights or when the lead drops below half), then a rest and the level-6 Guardian. A route
//     succeeds only if every engagement is won. ≥90% of 200 seeds per starter.
//  2. At-level wild fights: a squad of 3 (starter + 2 hushed crew) at the fight's top enemy level beats a sector's wild
//     engagements ≥75% (per role, over sectors 0..4 together; each sector also ≥65%; each sector, roles together, ≥75%).
//  3. Under-levelled Guardians: squads 8 levels below the Guardian (sectors 1..4; Halcyon skipped since 6−8 < 1)
//     lose ≥70% (per role, sectors together; each sector ≥60%).
//  4. Training Sim at the squad's level (1, 5, 15, 30) is won ≥90% per role.
import type { SectorId } from '../../src/contracts/gameplay';
import { ROLES, guardianUnderLevelled, halcyonRoute, rate, trainingWin, wildAtLevel } from '../../tools/battle/scenarios';
import { HALCYON_SPECIES, mashRate, tutorialRate } from '../../tools/battle/mashcheck';
import { basicMove, move, species } from '../../src/systems/battle/data';
import { done, ok, section } from './harness';

const N = Number(process.argv[2] ?? 200);
const M = Math.max(20, Math.round(N / 4));
const pct = (x: number): string => `${(x * 100).toFixed(0)}%`;

// 0. Mashing key 1: each level-1 starter pressing only its first move beats each Halcyon species at level 2 (full
//    integrity) and the real tutorial ≥90% of max(40, N/2) seeds; the scientist's basic stays the weakest raw damage.
section('starter move 1 (mashed)');
const MASH = Math.max(40, Math.round(N / 2));
for (const role of ROLES) {
  for (const sp of HALCYON_SPECIES) {
    const w = mashRate(role, sp, 2, MASH);
    ok(w >= 0.9, `${role} mashing move 1 vs ${sp} L2 ${pct(w)} < 90%`);
  }
  const t = tutorialRate(role, MASH);
  ok(t >= 0.9, `${role} mashing move 1 in the tutorial ${pct(t)} < 90%`);
}
const rawBasic = (role: (typeof ROLES)[number]): number => {
  const sp = species(`companion_${role}`);
  const m = move(basicMove(sp.id));
  ok(m.cost === 0 && m.category !== 'status' && m.power > 0, `${role} slot 1 is a 0-cost damage move`);
  return m.power * (m.category === 'physical' ? sp.baseStats.attack : sp.baseStats.tech);
};
const sciRaw = rawBasic('scientist');
for (const role of ROLES) if (role !== 'scientist') ok(rawBasic(role) > sciRaw, `scientist basic weaker than ${role}'s`);

section('Halcyon route');
for (const role of ROLES) {
  const w = rate(N, (s) => halcyonRoute(role, s).win);
  console.log(`  Halcyon ${role}: ${pct(w)}`);
  ok(w >= 0.9, `${role} wins Halcyon from level 1 (${pct(w)} < 90%)`);
}

section('at-level wild');
for (const role of ROLES) {
  const per = ([0, 1, 2, 3, 4] as SectorId[]).map((sec) => rate(M, (s) => wildAtLevel(role, sec, s)));
  const avg = per.reduce((a, b) => a + b, 0) / per.length;
  console.log(`  wild ${role}: ${per.map(pct).join(' ')} (avg ${pct(avg)})`);
  ok(avg >= 0.75, `${role} at-level wild ${pct(avg)} < 75%`);
  per.forEach((p, i) => ok(p >= 0.65, `${role} sector ${i} at-level wild ${pct(p)} < 65%`));
}

// Every sector, roles together, ≥75% (the task's "for every sector").
for (const sec of [0, 1, 2, 3, 4] as SectorId[]) {
  const all = ROLES.map((role) => rate(M, (s) => wildAtLevel(role, sec, s)));
  const avg = all.reduce((a, b) => a + b, 0) / all.length;
  ok(avg >= 0.75, `sector ${sec} at-level wild (roles together) ${pct(avg)} < 75%`);
}

section('under-levelled guardians');
for (const role of ROLES) {
  const per = ([1, 2, 3, 4] as SectorId[]).map((sec) => rate(M, (s) => guardianUnderLevelled(role, sec, s)));
  const avg = per.reduce((a, b) => a + b, 0) / per.length;
  console.log(`  guardian −8 ${role}: lose ${per.map(pct).join(' ')} (avg ${pct(avg)})`);
  ok(avg >= 0.7, `${role} under-levelled squads lose only ${pct(avg)} < 70%`);
  per.forEach((p, i) => ok(p >= 0.6, `${role} sector ${i + 1} −8 lose ${pct(p)} < 60%`));
}

section('training sim');
for (const role of ROLES) {
  for (const lvl of [1, 5, 15, 30]) {
    const w = rate(M, (s) => trainingWin(role, lvl, s));
    ok(w >= 0.9, `${role} Training Sim at L${lvl} ${pct(w)} < 90%`);
  }
}

done('battle balance');
