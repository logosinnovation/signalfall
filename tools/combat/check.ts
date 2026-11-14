// Node check for the combat data: every enemy id has a def and every role's slot abilities exist and belong to it.
// Gate checks moved to tools/gates/check.ts. Run: npx tsx tools/combat/check.ts

import { ABILITIES, ENEMY_IDS } from '../../src/contracts/gameplay';
import { ROLES } from '../../src/contracts/state';
import { ENEMY_DEFS, PLAYER_SKILLS, ROBOT_SLOTS, ASSIST_COMBAT } from '../../src/systems/combat/defs';

let fails = 0;
const fail = (m: string) => {
  fails++;
  console.log('FAIL ' + m);
};

for (const id of ENEMY_IDS) {
  const d = (ENEMY_DEFS as Record<string, { id: string; sprite: string } | undefined>)[id];
  if (!d) fail(`no EnemyDef for ${id}`);
  else if (d.sprite !== 'enemy_' + id) fail(`sprite id of ${id} is ${d.sprite}`);
}
for (const r of ROLES) {
  for (const id of [...ROBOT_SLOTS[r], ...PLAYER_SKILLS[r], ASSIST_COMBAT[r]]) if (!ABILITIES.find((a) => a.id === id)) fail(`slot ability ${id} (${r}) missing`);
  for (const id of ROBOT_SLOTS[r]) {
    const a = ABILITIES.find((x) => x.id === id);
    if (a && (a.owner !== 'robot' || a.role !== r)) fail(`robot slot ${id} is not a ${r} robot ability`);
  }
  for (const id of PLAYER_SKILLS[r]) {
    const a = ABILITIES.find((x) => x.id === id);
    if (a && (a.owner !== 'player' || a.role !== r)) fail(`skill ${id} is not a ${r} player skill`);
  }
}
console.log(fails ? `${fails} failure(s)` : `combat check OK: ${ENEMY_IDS.length} enemies, ${ROLES.length} roles`);
process.exit(fails ? 1 : 0);
