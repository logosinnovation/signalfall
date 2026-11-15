// Rebootable pool summary.   npx tsx tools/battle/pool.ts
import { allSpecies } from '../../src/systems/battle';

const r = allSpecies().filter((s) => s.rebootable);
const by: Record<string, number> = {};
for (const s of r) by[`${s.origin}:${s.tier}`] = (by[`${s.origin}:${s.tier}`] ?? 0) + 1;
console.log(r.length, JSON.stringify(by));
console.log(r.filter((s) => s.tier === 0).map((s) => `${s.id}(${s.types.join('/')})`).join(' '));
