// Node check for the gates module (pure parts only: logic, hazards, labels, choose). Exits non-zero on failure.
// Every GATE_SOLUTIONS pair has a visual sequence and a prompt verb, every role + partner can pass every gate at
// robot level 1, hazard drain and suit mods agree, and pickGateSolution follows canSolve.
//   npx tsx tools/gates/check.ts

import { ABILITIES, GATE_SOLUTIONS, GATE_TYPES } from '../../src/contracts/gameplay';
import { newGameState, PARTNER_ROLE, ROLES } from '../../src/contracts/state';
import { canSolve, constructScrap, hazardDrain, sequenceFor } from '../../src/systems/gates/logic';
import { HAZARD_COLOR, HAZARD_DRAIN, HAZARD_MOD } from '../../src/systems/gates/hazards';
import { GATE_VERB, gateVerb } from '../../src/systems/gates/labels';
import { gateDoer, payGateScrap, pickGateSolution, type GateParty } from '../../src/systems/gates/choose';

let fails = 0;
const fail = (m: string) => {
  fails++;
  console.log('FAIL ' + m);
};

for (const t of GATE_TYPES)
  for (const [role, ab] of Object.entries(GATE_SOLUTIONS[t])) {
    if (!ab) continue;
    if (!ABILITIES.find((a) => a.id === ab)) fail(`ability ${ab} (${t}/${role}) missing from ABILITIES`);
    const seq = sequenceFor(ab, t);
    if (!seq) fail(`no visual sequence for ${ab} on ${t}`);
    else if (!GATE_VERB[seq] || gateVerb(ab, t) !== GATE_VERB[seq]) fail(`no prompt verb for ${seq}`);
  }
for (const a of ABILITIES) for (const t of a.solves) if (!sequenceFor(a.id, t)) fail(`no sequence for ${a.id} on ${t} (from solves)`);

const site = (type: (typeof GATE_TYPES)[number]) => ({ type }) as unknown as Parameters<typeof pickGateSolution>[0];
for (const r of ROLES) {
  const p = PARTNER_ROLE[r];
  for (const t of GATE_TYPES) {
    const cs = canSolve(t, r, p, 1);
    if (!cs.own && !cs.assist) fail(`${r}+${p} cannot pass ${t} at level 1`);
    const pick = pickGateSolution(site(t), r, p, 1);
    const want = cs.own ? { ability: cs.own, byPartner: false } : cs.assist ? { ability: cs.assist, byPartner: true } : null;
    if (JSON.stringify(pick) !== JSON.stringify(want)) fail(`pickGateSolution ${r}/${t} = ${JSON.stringify(pick)}`);
    const asst = pickGateSolution(site(t), r, p, 1, { assist: true });
    if (cs.assist && (asst?.ability !== cs.assist || !asst.byPartner)) fail(`assist pick ${r}/${t}`);
  }
}
// shield_bubble below level 3 must not be offered as Military's own storm solution
if (canSolve('storm', 'military', 'scientist', 1).own) fail('military owns a storm solution at level 1 (shield_bubble is Lv3)');
if (canSolve('storm', 'military', 'scientist', 3).own !== 'shield_bubble') fail('military should own shield_bubble on storm at level 3');

// hazards: suit mod blocks the drain, Scientists drain half, every hazard has a colour
for (const z of Object.keys(HAZARD_DRAIN) as (keyof typeof HAZARD_DRAIN)[]) {
  const s = newGameState();
  s.player.role = 'engineer';
  if (Math.abs(hazardDrain(s, z, 1) - HAZARD_DRAIN[z]) > 1e-9) fail(`${z} drain`);
  s.player.role = 'scientist';
  if (Math.abs(hazardDrain(s, z, 1) - HAZARD_DRAIN[z] * 0.5) > 1e-9) fail(`${z} scientist drain`);
  s.player.suit.mods.push(HAZARD_MOD[z]);
  if (hazardDrain(s, z, 1) !== 0) fail(`${z} suit mod does not block`);
  if (!HAZARD_COLOR[z]) fail(`${z} has no colour`);
}
if (hazardDrain(newGameState(), 'none', 1) !== 0) fail('none drains');

// construct scrap and the doer
{
  const s = newGameState();
  if (constructScrap(s) !== 3) fail('construct costs 3');
  s.robot.upgrades.push('ab_construct_2');
  if (constructScrap(s) !== 2) fail('mastered construct costs 2');
  s.ship.scrap = 4;
  if (!payGateScrap(s, 3).paid || s.ship.scrap !== 1) fail('payGateScrap spends');
  if (payGateScrap(s, 3).paid || s.ship.scrap !== 1) fail('payGateScrap never goes below 0');
  const party = { player: 'P', robot: 'R', partner: 'J', partnerRobot: 'JR' } as unknown as GateParty;
  const robotAb = ABILITIES.find((a) => a.owner === 'robot')!.id, skill = ABILITIES.find((a) => a.owner === 'player')!.id;
  const d = [gateDoer(party, robotAb, false), gateDoer(party, skill, false), gateDoer(party, robotAb, true), gateDoer(party, skill, true)];
  if (d.join() !== 'R,P,JR,J') fail(`gateDoer ${d.join()}`);
  const solo = { player: 'P', robot: 'R' } as unknown as GateParty;
  if (gateDoer(solo, robotAb, true) !== ('R' as unknown) || gateDoer(solo, skill, true) !== ('P' as unknown)) fail('gateDoer fallback');
}

console.log(fails ? `${fails} failure(s)` : `gates check OK: ${GATE_TYPES.length} gate types, ${ROLES.length} role pairs, ${Object.keys(HAZARD_DRAIN).length} hazards`);
process.exit(fails ? 1 : 0);
