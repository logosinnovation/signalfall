// Lead (starter) summary at a level.   npx tsx tools/battle/leads.ts [level=50]
import { species } from '../../src/systems/battle/data';
import { statsOf } from '../../src/systems/battle/stats';
import { ROLES, starter } from './scenarios';

const L = Number(process.argv[2] ?? 50);
for (const role of ROLES) {
  const u = starter(role, L, 1);
  const sp = species(u.species);
  console.log(role, u.species, sp.types.join('/'), JSON.stringify(statsOf(u)), u.moves.join(','), sp.traits.join(','));
}
