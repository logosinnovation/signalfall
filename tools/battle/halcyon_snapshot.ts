// Writes tests/battle/halcyon.fixture.json: Halcyon's encounters and Guardian for 20 seeds (the "Halcyon unchanged" gate).
//   npx tsx tools/battle/halcyon_snapshot.ts
import { writeFileSync } from 'node:fs';
import { getGalaxy } from '../../src/systems/galaxy';
import { encountersFor, guardianFor } from '../../src/systems/battle';

const h = getGalaxy()[1]!;
const out = { guardian: guardianFor(h), encounters: Array.from({ length: 20 }, (_, i) => encountersFor(h, 1000 + i * 37)) };
writeFileSync(new URL('../../tests/battle/halcyon.fixture.json', import.meta.url), JSON.stringify(out));
console.log('ok', out.encounters.length);
