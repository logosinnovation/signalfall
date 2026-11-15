// Warden fairness sweep.   npx tsx tools/battle/wardencheck.ts [pairs=40] [seedsPerPair=3] [smartSeeds=16]
// Random rebootable crew pairs (45–50) with a level-50 lead; every base-form pair; type-smart squads; squads at 40/44.
import { ROLES, rate } from './scenarios';
import { basePairs, randomPair, wardenPairAt, wardenSmartAt } from './scenarios_boss';

const P = Number(process.argv[2] ?? 40);
const S = Number(process.argv[3] ?? 3);
const M = Number(process.argv[4] ?? 16);
const pct = (x: number): string => `${(x * 100).toFixed(0)}%`;
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
const pairs = Array.from({ length: P }, (_, i) => randomPair(i));
const base = basePairs();
for (const role of ROLES) {
  const per = pairs.map((p) => rate(S, (s) => wardenPairAt(role, p, s)));
  const bp = base.map((p) => rate(S, (s) => wardenPairAt(role, p, s)));
  const bmin = Math.min(...bp);
  const low = bp.map((r, i) => [r, i] as const).filter(([r]) => r < 0.25).map(([r, i]) => `${base[i]!.join('+')}=${pct(r)}`);
  const c45 = mean(base.map((p) => rate(S, (s) => wardenPairAt(role, p, s, 50, 45))));
  const rlow = per.map((r, i) => [r, i] as const).filter(([r]) => r < 0.25).map(([r, i]) => `${pairs[i]!.join('+')}=${pct(r)}`);
  const smart = rate(M, (s) => wardenSmartAt(role, 50, s));
  const at = (l: number): string => pct(rate(M, (s) => wardenSmartAt(role, l, s))) + '/' + pct(rate(P, (s) => wardenPairAt(role, pairs[s % P]!, s, l, l)));
  console.log(`${role.padEnd(9)} rnd ${pct(mean(per))} (min ${pct(Math.min(...per))}) base ${pct(mean(bp))} (min ${pct(bmin)}) crew45 ${pct(c45)} | smart50 ${pct(smart)} | L44 ${at(44)} | L40 ${at(40)} | low ${low.join(' ')}`);
  if (rlow.length) console.log(`          random <25%: ${rlow.join(' ')}`);
}
