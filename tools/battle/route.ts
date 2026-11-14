// Prints a Halcyon route per fight.   npx tsx tools/battle/route.ts [role] [seed]
import { PARTNER_ROLE, type Role } from '../../src/contracts/state';
import { encountersFor, guardianFor, restoreUnit, simulateEngagement, statsOf } from '../../src/systems/battle';
import { hashSeed } from '../../src/systems/battle/rng';
import type { RobotUnit } from '../../src/contracts/battle';
import { HALCYON_ITEMS, REST_EVERY, halcyon, needsRest, starter } from './scenarios';

const role = (process.argv[2] ?? 'scientist') as Role;
const seed = Number(process.argv[3] ?? 1000);
const w = halcyon();
let squad: RobotUnit[] = [starter(role, 1, seed)];
let items: Record<string, number> = { ...HALCYON_ITEMS };
const fights = [...encountersFor(w, seed), guardianFor(w)];
fights.forEach((f, i) => {
  if (i === fights.length - 1) squad.forEach(restoreUnit);
  const out = simulateEngagement(f, squad, 'greedy', hashSeed('route', seed, i === fights.length - 1 ? 99 : i), { role, partnerRole: process.argv[4] === 'na' ? null : PARTNER_ROLE[role], items, keepEvents: true });
  squad = out.state.player.map((x) => x.unit);
  items = { ...out.state.items };
  for (const u of out.result.rebooted) if (squad.length < 3) squad.push(u);
  const sq = squad.map((u) => `${u.species}:L${u.level} ${u.integrity}/${statsOf(u).integrity}`).join(', ');
  console.log(`${i + 1}. vs ${f.enemies.map((e) => `${e.species} L${e.level}`).join('+')} → ${out.result.outcome} in ${out.turns}  | ${sq} | items ${JSON.stringify(items)}`);
  if (out.result.outcome !== 'win') {
    for (const e of out.events ?? []) if (e.text) console.log(`     ${e.t.padEnd(12)} ${e.text}${e.t === 'damage' ? ` [${e.integrity}/${e.max}]` : ''}`);
    process.exit(0);
  }
  if ((i + 1) % REST_EVERY === 0 || needsRest(squad)) squad.forEach(restoreUnit);
});
