// One Warden fight with a lead + a given crew pair (starting items).   npx tsx tools/battle/wardentrace.ts role a b [level=50] [seed=1000]
import { PARTNER_ROLE, type Role } from '../../src/contracts/state';
import { createUnit, simulateEngagement, wardenSetup } from '../../src/systems/battle';
import { hashSeed } from '../../src/systems/battle/rng';
import { squadAt } from './scenarios';
import { WARDEN_ITEMS } from './scenarios_boss';

const [role, a, b] = process.argv.slice(2) as [Role, string, string];
const lv = Number(process.argv[5] ?? 50);
const seed = Number(process.argv[6] ?? 1000);
const squad = [squadAt(role, lv, seed)[0]!, createUnit(a, lv, hashSeed('wp1', seed), { uid: 'c1' }), createUnit(b, lv, hashSeed('wp2', seed), { uid: 'c2' })];
const out = simulateEngagement(wardenSetup(seed), squad, 'greedy', seed, { role, partnerRole: PARTNER_ROLE[role], items: { ...WARDEN_ITEMS }, keepEvents: true, recruit: false });
for (const e of out.events ?? []) {
  if (!['move', 'damage', 'swap', 'powered_down', 'item', 'command'].includes(e.t)) continue;
  console.log(`  ${e.t.padEnd(12)} ${e.text}${e.t === 'damage' ? ` [${e.integrity}/${e.max}]` : ''}`);
}
console.log('outcome', out.result.outcome, 'turns', out.turns);
