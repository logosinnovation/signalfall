// Quick balance sweep per sector (wild at-level, guardian −8).   npx tsx tools/battle/quick.ts [n=30]
import type { SectorId } from '../../src/contracts/gameplay';
import { ROLES, guardianUnderLevelled, rate, wildAtLevel } from './scenarios';

const N = Number(process.argv[2] ?? 30);
const pct = (x: number): string => `${(x * 100).toFixed(0)}%`;
for (const role of ROLES) {
  const wild = ([0, 1, 2, 3, 4] as SectorId[]).map((s) => pct(rate(N, (x) => wildAtLevel(role, s, x))));
  const g = ([1, 2, 3, 4] as SectorId[]).map((s) => pct(rate(N, (x) => guardianUnderLevelled(role, s, x))));
  console.log(`${role.padEnd(9)} wild ${wild.join(' ')} | guardian−8 lose ${g.join(' ')}`);
}
