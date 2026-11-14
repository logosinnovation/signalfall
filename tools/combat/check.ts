// Node check for the combat data: every enemy id has a def, every GATE_SOLUTIONS pair has a visual sequence,
// and every role + partner can pass every gate at robot level 1. Run: npx tsx tools/combat/check.ts

import { ABILITIES, ENEMY_IDS, GATE_SOLUTIONS, GATE_TYPES } from '../../src/contracts/gameplay';
import { PARTNER_ROLE, ROLES } from '../../src/contracts/state';
import { ENEMY_DEFS, PLAYER_SKILLS, ROBOT_SLOTS, ASSIST_COMBAT } from '../../src/systems/combat/defs';
import { canSolve, sequenceFor } from '../../src/systems/combat/gatelogic';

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
for (const t of GATE_TYPES)
  for (const [role, ab] of Object.entries(GATE_SOLUTIONS[t])) {
    if (!ab) continue;
    if (!ABILITIES.find((a) => a.id === ab)) fail(`ability ${ab} (${t}/${role}) missing from ABILITIES`);
    if (!sequenceFor(ab, t)) fail(`no visual sequence for ${ab} on ${t}`);
  }
for (const a of ABILITIES) for (const t of a.solves) if (!sequenceFor(a.id, t)) fail(`no sequence for ${a.id} on ${t} (from solves)`);
for (const r of ROLES) {
  const p = PARTNER_ROLE[r];
  for (const t of GATE_TYPES) {
    const cs = canSolve(t, r, p, 1);
    if (!cs.own && !cs.assist) fail(`${r}+${p} cannot pass ${t} at level 1`);
  }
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
// shield_bubble below level 3 must not be offered as Military's own storm solution
if (canSolve('storm', 'military', 'scientist', 1).own) fail('military owns a storm solution at level 1 (shield_bubble is Lv3)');
if (canSolve('storm', 'military', 'scientist', 3).own !== 'shield_bubble') fail('military should own shield_bubble on storm at level 3');

console.log(fails ? `${fails} failure(s)` : `combat check OK: ${ENEMY_IDS.length} enemies, ${GATE_TYPES.length} gate types, ${ROLES.length} role pairs`);
process.exit(fails ? 1 : 0);
