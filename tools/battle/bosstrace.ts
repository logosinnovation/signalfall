// Prints one boss engagement.   npx tsx tools/battle/bosstrace.ts [role] [warden | lh<world> | board:<src>] [level] [seed] [short]
import { PARTNER_ROLE, type Role } from '../../src/contracts/state';
import { getGalaxy } from '../../src/systems/galaxy';
import {
  boardingSetup, lighthouseGuardianFor, simulateEngagement, statsOf, wardenSetup, type BoardingSource,
} from '../../src/systems/battle';
import { squadAt } from './scenarios';
import { WARDEN_ITEMS, wardenSquad } from './scenarios_boss';

const role = (process.argv[2] ?? 'engineer') as Role;
const which = process.argv[3] ?? 'warden';
const level = Number(process.argv[4] ?? 48);
const seed = Number(process.argv[5] ?? 1000);
const short = process.argv[6] === 'short';
const setup = which === 'warden' ? wardenSetup(seed)
  : which.startsWith('lh') ? lighthouseGuardianFor(getGalaxy()[Number(which.slice(2))]!)
    : boardingSetup(which.split(':')[1] as BoardingSource, level, seed);
const squad = which === 'warden' ? wardenSquad(role, level, seed) : squadAt(role, level, seed);
for (const u of squad) console.log('squad', u.species, 'L', u.level, JSON.stringify(statsOf(u)), u.moves.join(','));
for (const e of setup.enemies) console.log('enemy', e.species, 'L', e.level, JSON.stringify(statsOf(e)), e.moves.join(','));
const out = simulateEngagement(setup, squad, 'greedy', seed, { role, partnerRole: PARTNER_ROLE[role], items: which === 'warden' ? { ...WARDEN_ITEMS } : { biogel: 3 }, keepEvents: true, recruit: false });
for (const e of out.events ?? []) {
  if (short && !['move', 'damage', 'swap', 'powered_down', 'item', 'command'].includes(e.t)) continue;
  const extra = e.t === 'damage' ? ` [${e.integrity}/${e.max}]` : '';
  if (e.text || extra) console.log(`  ${e.t.padEnd(12)} ${e.text}${extra}`);
}
console.log('outcome', out.result.outcome, 'turns', out.turns);
