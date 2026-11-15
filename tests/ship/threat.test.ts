// Galaxy threat tags.   npx tsx tests/ship/threat.test.ts
import { GALAXY_SEED } from '../../src/contracts/state';
import { getGalaxy } from '../../src/systems/galaxy';
import { guardianTag, squadLevel, threatTag, worldThreat } from '../../src/scenes/galaxy/threat';
import { done, eq, ok, section } from './harness';
import { shipState } from './fixture';

section('tags');
eq(threatTag(10, [8, 12]), 'risky', 'inside the band = risky');
eq(threatTag(12, [8, 12]), 'comfortable', 'at the top = comfortable');
eq(threatTag(6, [8, 12]), 'risky', '2 under the bottom = risky');
eq(threatTag(5, [8, 12]), 'deadly', '3 under the bottom = deadly');
eq(guardianTag(20, 20), 'comfortable', 'guardian at level');
eq(guardianTag(17, 20), 'risky', 'guardian 3 under');
eq(guardianTag(16, 20), 'deadly', 'guardian 4 under');

section('worlds');
const g = getGalaxy(GALAXY_SEED);
let n = 0;
for (const w of g) {
  const t = worldThreat(w);
  ok(t.band[0] >= 1 && t.band[0] <= t.band[1], `${w.name} band ordered`);
  ok(t.guardian >= t.band[1], `${w.name} guardian at or above the band`);
  if (t.lighthouse !== null) n++;
}
eq(n, 5, 'five Lighthouse worlds');
ok(worldThreat(g[0]!) === worldThreat(g[0]!), 'cached');

section('squad level');
const s = shipState(12);
eq(squadLevel(s), 12, 'lead alone');
s.squad = ['crew_0', 'crew_1'];
eq(squadLevel(s), Math.round((12 + 10 + 14) / 3), 'average of the squad');
done('ship/threat');
