// Planet slice: spawn -> engagement mapping and respawn/withdraw rules.   npx tsx tests/slice/encounters.test.ts
import { ROLES } from '../../src/contracts/state';
import { BANNED_TERMS } from '../../src/contracts/battle';
import { getGalaxy } from '../../src/systems/galaxy';
import { species } from '../../src/systems/battle';
import { layoutFor, registerLayouts, worldInfo } from '../../src/scenes/planet/layouts';
import {
  addStrike, afterOutcome, canEngage, packLimit, packsOf, planEncounters, withFirstStrike, WITHDRAW_IGNORE,
} from '../../src/scenes/planet/encounters';
import { FIELD_USES } from '../../src/game/field';
import { ABILITIES } from '../../src/contracts/gameplay';
import { PLAYER_SKILLS, ROBOT_SLOTS } from '../../src/systems/gates';
import { statsOf } from '../../src/systems/battle';
import { done, eq, ok, section } from '../battle/harness';

registerLayouts();
const opts = (landing: number, tutorialDone = false, origin = { x: 0, z: 0 }) => ({ landing, tutorialDone, origin });

section('Halcyon');
for (const role of ROLES) {
  const lay = layoutFor(1, role);
  const w = worldInfo(1);
  const plan = planEncounters(w, lay.enemies, opts(1, false, lay.landing));
  ok(plan.length >= 3, `${role}: Halcyon has encounter units (${plan.length})`);
  ok(plan.every((p) => p.setup.enemies.length === 1), `${role}: Halcyon engagements are single robots`);
  eq(plan[0]?.setup.tutorial, true, `${role}: first Halcyon engagement is the tutorial`);
  ok(plan.slice(1).every((p) => !p.setup.tutorial), `${role}: only one tutorial`);
  ok(plan.every((p) => p.members.every((m) => ['crawler', 'swarmling', 'grazer'].includes(m.species))), `${role}: Halcyon species`);
  ok(plan.every((p, i) => i === 0 || p.setup.enemies[0]!.level >= plan[i - 1]!.setup.enemies[0]!.level), `${role}: easiest nearest`);
  const again = planEncounters(w, lay.enemies, opts(2, true, lay.landing));
  ok(again.every((p) => !p.setup.tutorial && p.setup.kind !== 'tutorial'), `${role}: no tutorial once played`);
  const same = planEncounters(w, lay.enemies, opts(1, false, lay.landing));
  eq(JSON.stringify(same), JSON.stringify(plan), `${role}: deterministic per landing`);
}

section('galaxy');
const worlds = getGalaxy().filter((w) => w.index > 1 && w.index < 499 && !w.special).slice(0, 60);
for (const w of worlds) {
  const lay = layoutFor(w.index, 'engineer');
  const plan = planEncounters(w, lay.enemies, opts(1, true, lay.landing));
  const lim = packLimit(w);
  const packs = packsOf(lay.enemies, lim, lay.landing);
  eq(plan.length, packs.length, `world ${w.index}: one unit per pack`);
  for (const p of plan) {
    const n = p.setup.enemies.length;
    ok(n >= 1 && n <= 3, `world ${w.index}: ${n} enemies`);
    eq(p.members.length, n, `world ${w.index}: a map sprite per robot`);
    ok(p.members.every((m) => m.species === p.setup.enemies[p.members.indexOf(m)]!.species), `world ${w.index}: sprite = robot`);
    ok(p.setup.canWithdraw && !p.setup.tutorial, `world ${w.index}: wild rules`);
    ok(p.members.every((m) => m.sprite.startsWith('enemy_')), `world ${w.index}: enemy sprite ${p.members[0]?.sprite}`);
    ok(p.members.every((m) => m.hushed === !!species(m.species).sprite.hushed || m.sprite === 'enemy_raider'), `world ${w.index}: hushed look`);
    if (p.setup.kind === 'raider') ok(!p.setup.canReboot, `world ${w.index}: raiders cannot reboot`);
  }
  const ids = new Set(plan.flatMap((p) => p.setup.enemies.map((u) => u.uid)));
  eq(ids.size, plan.reduce((a, p) => a + p.setup.enemies.length, 0), `world ${w.index}: unique enemy uids`);
}

section('rules');
const ctx = { now: 10, controlActive: true, graceUntil: 0 };
ok(canEngage({ gone: false, ignoreUntil: 0 }, ctx), 'touch engages');
ok(!canEngage({ gone: true, ignoreUntil: 0 }, ctx), 'gone unit');
ok(!canEngage({ gone: false, ignoreUntil: 0 }, { ...ctx, controlActive: false }), 'no engagement during cutscenes');
ok(!canEngage({ gone: false, ignoreUntil: 0 }, { ...ctx, graceUntil: 11 }), 'grace period');
const wd = afterOutcome({ gone: false, ignoreUntil: 0 }, 'withdrew', 10);
ok(!wd.gone && wd.ignoreUntil === 10 + WITHDRAW_IGNORE, 'withdraw ignores you');
ok(!canEngage(wd, { ...ctx, now: 10 + WITHDRAW_IGNORE - 0.1 }) && canEngage(wd, { ...ctx, now: 10 + WITHDRAW_IGNORE }), 'withdraw expires');
ok(afterOutcome(wd, 'win', 12).gone, 'win removes the unit');
ok(!afterOutcome({ gone: false, ignoreUntil: 0 }, 'lose', 1).gone, 'a loss keeps the unit (Signal lost)');
const h = worldInfo(1), hl = layoutFor(1, 'scout');
const l1 = planEncounters(h, hl.enemies, opts(1, true, hl.landing)), l2 = planEncounters(h, hl.enemies, opts(2, true, hl.landing));
eq(l1.length, l2.length, 'respawn: every unit is back on the next landing');

section('field abilities');
for (const role of ROLES) {
  for (const id of [...ROBOT_SLOTS[role], ...PLAYER_SKILLS[role]]) {
    const f = FIELD_USES[id];
    ok(!!f && f.text.length > 10 && f.cd > 0, `${role}/${id}: has a field use`);
    ok(!!ABILITIES.find((a) => a.id === id), `${role}/${id}: is an ability`);
    if (f) ok(BANNED_TERMS.every((t) => !f.text.toLowerCase().includes(t)), `${role}/${id}: original wording`);
  }
}
const held = { gone: false, ignoreUntil: 0, heldUntil: 5 };
ok(!canEngage(held, { ...ctx, now: 4.9 }) && canEngage(held, { ...ctx, now: 5 }), 'a held unit cannot be engaged until the hold ends');
ok(!canEngage({ gone: false, ignoreUntil: 0 }, { ...ctx, hidden: true }), 'cloaked: touching starts nothing');
const fs = addStrike(addStrike(null, 0.15), 0.15, 'shorted');
ok(Math.abs(fs.dmg - 0.3) < 1e-9 && fs.status === 'shorted', 'strikes stack (cap 30%), status sticks');
ok(addStrike(fs, 0.2).dmg <= 0.3, 'strike cap');
const base = l1[0]!.setup;
const struck = withFirstStrike(base, { dmg: 0.15, status: 'shorted' });
const lead0 = base.enemies[0]!, lead1 = struck.enemies[0]!;
const max = statsOf(lead0).integrity;
ok(lead1.integrity === Math.max(1, Math.min(lead0.integrity, max) - Math.round(max * 0.15)), 'first strike: the lead starts 15% down');
eq(lead1.status, 'shorted', 'first strike: the lead starts with the status');
ok(lead0.integrity === base.enemies[0]!.integrity && !lead0.status, 'first strike copies (the plan is untouched)');
eq(struck.seed, base.seed, 'first strike keeps the seed');
ok(struck.firstStrike === true && /^First strike!/.test(struck.intro ?? ''), 'first strike: setup.firstStrike set and the intro text kept');
ok(!withFirstStrike(base, null).firstStrike, 'no strike: no firstStrike flag');
ok(/^First strike!/.test(struck.intro ?? ''), 'first strike intro line');
eq(withFirstStrike(base, null), base, 'no strike: same setup');
ok(afterOutcome({ gone: false, ignoreUntil: 0, strike: fs }, 'withdrew', 1).strike == null, 'a withdraw spends the strike');

section('originality');
const text = JSON.stringify(planEncounters(h, hl.enemies, opts(1, false, hl.landing)).map((p) => p.setup.intro ?? '')).toLowerCase();
ok(BANNED_TERMS.every((t) => !text.includes(t)), 'no banned terms in setup text');

done('slice encounters');
