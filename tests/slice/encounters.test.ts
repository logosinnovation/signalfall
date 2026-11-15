// Planet slice: spawn -> engagement mapping and respawn/withdraw rules.   npx tsx tests/slice/encounters.test.ts
import { ROLES } from '../../src/contracts/state';
import { BANNED_TERMS } from '../../src/contracts/battle';
import { getGalaxy } from '../../src/systems/galaxy';
import { species } from '../../src/systems/battle';
import { layoutFor, registerLayouts, worldInfo } from '../../src/scenes/planet/layouts';
import {
  afterOutcome, canEngage, packLimit, packsOf, planEncounters, WITHDRAW_IGNORE,
} from '../../src/scenes/planet/encounters';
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

section('originality');
const text = JSON.stringify(planEncounters(h, hl.enemies, opts(1, false, hl.landing)).map((p) => p.setup.intro ?? '')).toLowerCase();
ok(BANNED_TERMS.every((t) => !text.includes(t)), 'no banned terms in setup text');

done('slice encounters');
