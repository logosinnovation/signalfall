// Boss and boarding balance (slow: several minutes).   npx tsx tests/battle/bosses.test.ts [seeds=40]
// Pass criteria (scenarios in tools/battle/scenarios_boss.ts, greedy policy):
//  1. Halcyon unchanged: its encounters and Guardian equal tests/battle/halcyon.fixture.json.
//  2. Every Lighthouse Guardian is beaten by a squad of 3 at its level +2 ≥70% (all roles together; each role ≥60%).
//  3. Squads 8 levels under a Lighthouse Guardian lose ≥70% (per role, Lighthouses together).
//  4. The Warden (3 phases): a well-built squad of 3 at level 50 wins ≥70% (roles together; each ≥60%), at 48 ≥50%;
//     a squad at level 40 wins ≤10% per role. The phase changes emit staged swap events with their lines.
//  5. Boarding at-level (3 sources × levels 8/25/42) is won ≥75% per role on average.
import { readFileSync } from 'node:fs';
import { getGalaxy } from '../../src/systems/galaxy';
import { WARDEN_PHASE_LINES, encountersFor, guardianFor, simulateEngagement, wardenSetup } from '../../src/systems/battle';
import { PARTNER_ROLE } from '../../src/contracts/state';
import { ROLES, rate } from '../../tools/battle/scenarios';
import { LIGHTHOUSES, boardingAt, lighthouseAt, wardenAt, wardenSquad } from '../../tools/battle/scenarios_boss';
import { done, eq, ok, section } from './harness';

const N = Number(process.argv[2] ?? 40);
const pct = (x: number): string => `${(x * 100).toFixed(0)}%`;
const avg = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

section('Halcyon unchanged');
const fx = JSON.parse(readFileSync(new URL('./halcyon.fixture.json', import.meta.url), 'utf8')) as { guardian: unknown; encounters: unknown[] };
const h = getGalaxy()[1]!;
eq(JSON.stringify(guardianFor(h)), JSON.stringify(fx.guardian), 'Halcyon Guardian');
fx.encounters.forEach((e, i) => eq(JSON.stringify(encountersFor(h, 1000 + i * 37)), JSON.stringify(e), `Halcyon encounters seed ${i}`));

section('Lighthouse Guardians');
for (const w of LIGHTHOUSES) {
  const per = ROLES.map((role) => rate(N, (s) => lighthouseAt(role, w, 2, s)));
  console.log(`  Lighthouse ${w} +2 win: ${per.map(pct).join(' ')}`);
  ok(avg(per) >= 0.7, `Lighthouse ${w} at +2 won ${pct(avg(per))} < 70%`);
  per.forEach((p, i) => ok(p >= 0.6, `${ROLES[i]} Lighthouse ${w} at +2 ${pct(p)} < 60%`));
}
for (const role of ROLES) {
  const per = LIGHTHOUSES.map((w) => 1 - rate(N, (s) => lighthouseAt(role, w, -8, s)));
  console.log(`  Lighthouse −8 ${role}: lose ${per.map(pct).join(' ')}`);
  ok(avg(per) >= 0.7, `${role} under-levelled squads lose only ${pct(avg(per))} < 70%`);
}

section('the Warden');
const w50 = ROLES.map((role) => rate(N, (s) => wardenAt(role, 50, s)));
const w48 = ROLES.map((role) => rate(N, (s) => wardenAt(role, 48, s)));
const w40 = ROLES.map((role) => rate(N, (s) => wardenAt(role, 40, s)));
console.log(`  Warden L50 ${w50.map(pct).join(' ')} | L48 ${w48.map(pct).join(' ')} | L40 ${w40.map(pct).join(' ')}`);
ok(avg(w50) >= 0.7, `Warden at 50 won ${pct(avg(w50))} < 70%`);
w50.forEach((p, i) => ok(p >= 0.6, `${ROLES[i]} Warden at 50 ${pct(p)} < 60%`));
ok(avg(w48) >= 0.5, `Warden at 48 won ${pct(avg(w48))} < 50%`);
w40.forEach((p, i) => ok(p <= 0.1, `${ROLES[i]} beats the Warden at 40 (${pct(p)} > 10%)`));
const traced = simulateEngagement(wardenSetup(3), wardenSquad('scientist', 50, 3), 'greedy', 3, {
  role: 'scientist', partnerRole: PARTNER_ROLE.scientist, items: { biogel: 4, capacitor: 2 }, recruit: false, keepEvents: true,
});
const phases = (traced.events ?? []).filter((e) => e.t === 'swap' && e.side === 'enemy' && e.phase);
if (traced.result.outcome === 'win') {
  eq(phases.map((e) => (e.t === 'swap' ? e.phase : 0)).join(','), '2,3', 'phase changes staged as 2, 3');
  for (const line of WARDEN_PHASE_LINES) ok((traced.events ?? []).some((e) => e.t === 'text' && e.text === line), `phase line shown: ${line.slice(0, 30)}`);
} else ok(phases.length >= 1, 'at least one phase change staged');

section('boarding');
for (const role of ROLES) {
  const per = (['raider', 'seeder', 'alien'] as const).flatMap((src) => [8, 25, 42].map((l) => rate(Math.max(10, N / 2), (s) => boardingAt(role, src, l, s))));
  console.log(`  boarding ${role}: ${per.map(pct).join(' ')}`);
  ok(avg(per) >= 0.75, `${role} repels at-level boarders ${pct(avg(per))} < 75%`);
}

done('battle bosses');
