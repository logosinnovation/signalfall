// Balance report.   npx tsx tools/battle/balance.ts [n=200] [h = Halcyon only]
import type { SectorId } from '../../src/contracts/gameplay';
import {
  ROLES, guardianAtLevel, guardianUnderLevelled, halcyonRoute, rate, trainingWin, wildAtLevel,
} from './scenarios';

const n = Number(process.argv[2] ?? 200);
const pct = (x: number): string => `${(x * 100).toFixed(0)}%`.padStart(5);

console.log(`Halcyon route (level 1, ${n} seeds): win rate, with and without Partner Assist`);
for (const role of ROLES) {
  const fails: Record<string, number> = {};
  let lvl = 0;
  const w = rate(n, (s) => {
    const r = halcyonRoute(role, s);
    if (!r.win) fails[r.at] = (fails[r.at] ?? 0) + 1;
    lvl += r.lead.level;
    return r.win;
  });
  const noAssist = rate(Math.min(n, 100), (s) => halcyonRoute(role, s, false).win);
  console.log(`  ${role.padEnd(10)} ${pct(w)}  no-assist ${pct(noAssist)}  avg lead level ${(lvl / n).toFixed(1)}  fails ${JSON.stringify(fails)}`);
}
if (process.argv[3] === 'h') process.exit(0);
const m = Math.min(n, 100);
console.log(`\nAt-level wild fights (squad of 3, ${m} seeds)   |  Guardians: lose rate at −8, win rate at band top  |  Training Sim`);
for (const role of ROLES) {
  const row: string[] = [];
  for (const sec of [0, 1, 2, 3, 4] as SectorId[]) row.push(`s${sec} ${pct(rate(m, (s) => wildAtLevel(role, sec, s)))}`);
  const g: string[] = [];
  for (const sec of [1, 2, 3, 4] as SectorId[]) g.push(`s${sec} ${pct(rate(m, (s) => guardianUnderLevelled(role, sec, s)))}`);
  for (const sec of [1, 2, 3, 4] as SectorId[]) g.push(`at s${sec} ${pct(rate(m, (s) => guardianAtLevel(role, sec, s)))}`);
  const t = [1, 5, 15, 30].map((l) => `L${l} ${pct(rate(m, (s) => trainingWin(role, l, s)))}`);
  console.log(`  ${role.padEnd(10)} ${row.join(' ')} | ${g.join(' ')} | ${t.join(' ')}`);
}
