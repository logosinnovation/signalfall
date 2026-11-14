// Prints one simulated engagement.   npx tsx tools/battle/trace.ts [role] [fight index | g] [seed] [lead level]
import { PARTNER_ROLE, type Role } from '../../src/contracts/state';
import { encountersFor, guardianFor, simulateEngagement, statsOf } from '../../src/systems/battle';
import { HALCYON_ITEMS, halcyon, starter } from './scenarios';

const role = (process.argv[2] ?? 'engineer') as Role;
const which = process.argv[3] ?? '0';
const seed = Number(process.argv[4] ?? 1000);
const level = Number(process.argv[5] ?? 1);
const w = halcyon();
const setup = which === 'g' ? guardianFor(w) : encountersFor(w, seed)[Number(which)]!;
const lead = starter(role, level, seed);
console.log('lead', lead.species, 'L', lead.level, JSON.stringify(statsOf(lead)), lead.moves.join(','));
for (const e of setup.enemies) console.log('enemy', e.species, 'L', e.level, JSON.stringify(statsOf(e)), e.moves.join(','));
const out = simulateEngagement(setup, [lead], 'greedy', seed, { role, partnerRole: PARTNER_ROLE[role], items: { ...HALCYON_ITEMS }, keepEvents: true });
for (const e of out.events ?? []) {
  const extra = e.t === 'damage' ? ` [${e.integrity}/${e.max}]` : '';
  if (e.text || extra) console.log(`  ${e.t.padEnd(12)} ${e.text}${extra}`);
}
console.log('outcome', out.result.outcome, 'turns', out.turns, 'xp', JSON.stringify(out.result.xp));
