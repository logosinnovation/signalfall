// Boss balance sweep.   npx tsx tools/battle/bosscheck.ts [n=20] [lh|warden|board|all]
import { ROLES, rate } from './scenarios';
import { LIGHTHOUSES, boardingAt, lighthouseAt, wardenAt } from './scenarios_boss';

const N = Number(process.argv[2] ?? 20);
const what = process.argv[3] ?? 'all';
const pct = (x: number): string => `${(x * 100).toFixed(0)}%`;
for (const role of ROLES) {
  const out: string[] = [role.padEnd(9)];
  if (what === 'lh' || what === 'all') {
    out.push('lh+2 ' + LIGHTHOUSES.map((w) => pct(rate(N, (s) => lighthouseAt(role, w, 2, s)))).join(' '));
    out.push('| lh-8 lose ' + LIGHTHOUSES.map((w) => pct(1 - rate(N, (s) => lighthouseAt(role, w, -8, s)))).join(' '));
  }
  if (what === 'warden' || what === 'all') {
    out.push('| warden 45/48/50/40 ' + [45, 48, 50, 40].map((l) => pct(rate(N, (s) => wardenAt(role, l, s)))).join(' '));
    out.push('basic 48 ' + pct(rate(N, (s) => wardenAt(role, 48, s, true))));
  }
  if (what === 'board' || what === 'all') {
    out.push('| board ' + (['raider', 'seeder', 'alien'] as const).map((src) => [8, 25, 42].map((l) => pct(rate(N, (s) => boardingAt(role, src, l, s)))).join('/')).join(' '));
  }
  console.log(out.join(' '));
}
