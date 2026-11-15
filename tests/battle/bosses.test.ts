// Boss and boarding balance (slow: several minutes).   npx tsx tests/battle/bosses.test.ts [seeds=40]
// Pass criteria (scenarios in tools/battle/scenarios_boss.ts, greedy policy):
//  1. Halcyon unchanged: its encounters and Guardian equal tests/battle/halcyon.fixture.json.
//  2. Every Lighthouse Guardian, every role: a lead + two base crew at its level +2 win >=60%; at -8 they lose >=70%.
//  3. The Warden (3 phases, starting items 3 Biogel + 2 Capacitors), every role: lead 50 + random rebootable pairs at
//     45-50 win >=50% on average and every base-form pair >=25%; lead 50 + a type-smart pair >=85%; squads at 44 <=35%
//     and at 40 <=10% (smart and ordinary). Phases escalate; phase changes emit staged swap events with their lines.
//  4. Boarding at-level (3 sources x levels 8/25/42) is won >=75% per role on average.
import { readFileSync } from 'node:fs';
import { getGalaxy } from '../../src/systems/galaxy';
import { WARDEN_LEVEL, WARDEN_PHASES, WARDEN_PHASE_LINES, encountersFor, guardianFor, simulateEngagement, wardenSetup } from '../../src/systems/battle';
import { WARDEN_CORE_LEVEL } from '../../src/systems/battle/damage';
import { PARTNER_ROLE } from '../../src/contracts/state';
import { ROLES, rate } from '../../tools/battle/scenarios';
import {
  LIGHTHOUSES, WARDEN_ITEMS, basePairs, boardingAt, lighthouseAt, randomPair, wardenPairAt, wardenSmartAt, wardenSquad,
} from '../../tools/battle/scenarios_boss';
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
for (const role of ROLES) {
  const up = LIGHTHOUSES.map((w) => rate(N, (s) => lighthouseAt(role, w, 2, s)));
  const down = LIGHTHOUSES.map((w) => 1 - rate(N, (s) => lighthouseAt(role, w, -8, s)));
  console.log(`  ${role.padEnd(9)} +2 win ${up.map(pct).join(' ')} | −8 lose ${down.map(pct).join(' ')}`);
  LIGHTHOUSES.forEach((w, i) => {
    ok(up[i]! >= 0.6, `${role} Lighthouse ${w} at +2 won ${pct(up[i]!)} < 60%`);
    ok(down[i]! >= 0.7, `${role} Lighthouse ${w} at −8 lost only ${pct(down[i]!)} < 70%`);
  });
}

section('the Warden');
eq(WARDEN_CORE_LEVEL, WARDEN_LEVEL, 'warden_core keyed to WARDEN_LEVEL');
const total = (i: number): number => Object.values(WARDEN_PHASES[i]!.baseStats).reduce((a, b) => a + b, 0);
ok(total(0) <= total(1) && total(1) <= total(2), 'Warden phases escalate (stat totals)');
ok(WARDEN_PHASES.every((p) => p.types.includes('signal')), 'every Warden phase is Signal (Choir)');
const PAIRS = Array.from({ length: Math.max(20, N) }, (_, i) => randomPair(i));
const BASE = basePairs();
const PS = Math.max(4, Math.round(N / 5));
for (const role of ROLES) {
  const rnd = avg(PAIRS.map((p) => rate(PS, (s) => wardenPairAt(role, p, s))));
  const base = BASE.map((p) => rate(PS * 2, (s) => wardenPairAt(role, p, s)));
  const smart = rate(N, (s) => wardenSmartAt(role, 50, s));
  const gate = (l: number): [number, number] => [rate(N, (s) => wardenSmartAt(role, l, s)), rate(N, (s) => wardenPairAt(role, PAIRS[s % PAIRS.length]!, s, l, l))];
  const [s44, p44] = gate(44);
  const [s40, p40] = gate(40);
  console.log(`  ${role.padEnd(9)} rnd ${pct(rnd)} base min ${pct(Math.min(...base))} smart50 ${pct(smart)} L44 ${pct(s44)}/${pct(p44)} L40 ${pct(s40)}/${pct(p40)}`);
  ok(rnd >= 0.5, `${role} lead 50 + random crew won ${pct(rnd)} < 50%`);
  base.forEach((r, i) => ok(r >= 0.25, `${role} base pair ${BASE[i]!.join('+')} won ${pct(r)} < 25%`));
  ok(smart >= 0.85, `${role} type-smart squad at 50 won ${pct(smart)} < 85%`);
  ok(s44 <= 0.35 && p44 <= 0.35, `${role} squads at 44 win ${pct(s44)}/${pct(p44)} > 35%`);
  ok(s40 <= 0.1 && p40 <= 0.1, `${role} squads at 40 win ${pct(s40)}/${pct(p40)} > 10%`);
}
let traced: ReturnType<typeof simulateEngagement> | null = null;
for (let seed = 1; seed <= 20 && !traced; seed++) {
  const out = simulateEngagement(wardenSetup(seed), wardenSquad('scientist', 50, seed), 'greedy', seed, {
    role: 'scientist', partnerRole: PARTNER_ROLE.scientist, items: { ...WARDEN_ITEMS }, recruit: false, keepEvents: true,
  });
  if (out.result.outcome === 'win') traced = out;
}
ok(!!traced, 'a type-smart squad wins one of 20 traced Warden fights');
if (traced) {
  const phases = (traced.events ?? []).filter((e) => e.t === 'swap' && e.side === 'enemy' && e.phase);
  eq(phases.map((e) => (e.t === 'swap' ? e.phase : 0)).join(','), '2,3', 'phase changes staged as 2, 3');
  for (const line of WARDEN_PHASE_LINES) ok((traced.events ?? []).some((e) => e.t === 'text' && e.text === line), `phase line shown: ${line.slice(0, 30)}`);
}

section('boarding');
for (const role of ROLES) {
  const per = (['raider', 'seeder', 'alien'] as const).flatMap((src) => [8, 25, 42].map((l) => rate(Math.max(10, N / 2), (s) => boardingAt(role, src, l, s))));
  console.log(`  boarding ${role}: ${per.map(pct).join(' ')}`);
  ok(avg(per) >= 0.75, `${role} repels at-level boarders ${pct(avg(per))} < 75%`);
}

done('battle bosses');
