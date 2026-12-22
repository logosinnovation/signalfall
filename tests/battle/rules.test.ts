// Battle rules that must match what the screen says.   npx tsx tests/battle/rules.test.ts
// Charged moves are paid for once; "No effect." does nothing at all; Scan, Expose and the cards name only the types that
// really hit harder; a first strike cannot give a robot a status it is immune to.
import { BATTLE_TYPES, type EngagementSetup, type MoveDef, type StatusId } from '../../src/contracts/battle';
import {
  allMoves, allSpecies, createCompanion, createUnit, computeDamage, move, resolveTurn, scoreMove, species, startEngagement, weaknessesOf,
} from '../../src/systems/battle';
import { canHaveStatus } from '../../src/systems/battle/effects';
import { performMove } from '../../src/systems/battle/execute';
import { activeE, activeP, effStat, makeFighter } from '../../src/systems/battle/fighter';
import type { TurnEvent } from '../../src/systems/battle/types';
import { withFirstStrike } from '../../src/scenes/planet/encounters';
import { done, eq, ok, section } from './harness';

const vs = (sp: string, level = 20): EngagementSetup => ({
  kind: 'wild', enemies: [createUnit(sp, level, 5)], backdrop: 'terran', canWithdraw: true, canReboot: true, seed: 11,
});
const start = (sp: string, level = 20, seed = 1) => startEngagement(vs(sp, level), [createCompanion('engineer', level)], { role: 'scout', partnerRole: null, items: {}, seed });

section('a charged move is paid for once');
const charged = allMoves().filter((m) => m.effects?.some((e) => e.kind === 'charge'));
ok(charged.length >= 6, `the game has charged moves (${charged.length})`);
for (const m of charged) {
  const s = start('crawler');
  const f = activeP(s);
  performMove(s, f, activeE(s), m.id, []);
  eq(f.maxEnergy - f.unit.energy, m.cost, `${m.id}: the charging turn costs its price`);
  eq(f.charging, m.id, `${m.id}: charging`);
  performMove(s, f, activeE(s), m.id, []);
  eq(f.maxEnergy - f.unit.energy, m.cost, `${m.id}: the turn it fires is free`);
  eq(f.charging, null, `${m.id}: fired`);
}
{
  // through whole turns, with exactly the price in the cell: it still fires, and the next charge is paid for again
  const s = start('crawler');
  const f = activeP(s);
  f.unit.moves = ['wrench_strike', 'noon_lance'];
  activeE(s).unit.moves = ['lunge'];
  const cost = move('noon_lance').cost, regen = Math.round(f.maxEnergy * 0.15);
  f.unit.energy = cost;
  resolveTurn(s, { kind: 'move', move: 'noon_lance' });
  eq(f.unit.energy, regen, 'charge: the price is gone, one turn of energy is back');
  const ev = resolveTurn(s, { kind: 'move', move: 'noon_lance' });
  ok(ev.some((e) => e.t === 'move' && e.move === 'noon_lance'), 'it fires on the next turn');
  eq(f.unit.energy, 2 * regen, 'fire: nothing more is taken');
}

section('"No effect." does nothing');
const GROUNDED = ['sentinel', 'sentinel_thermal_2', 'sentinel_kinetic_4'];
const ion = allMoves().filter((m) => m.type === 'ion' && (m.category !== 'status' || m.effects?.some((e) => 'target' in e && e.target === 'foe')));
ok(ion.some((m) => m.effects?.some((e) => e.kind === 'stat')), 'some Ion moves also change stats');
for (const sp of GROUNDED) {
  for (const m of ion) {
    let said = 0;
    for (let seed = 0; seed < 12; seed++) {
      const s = start(sp, 20, seed);
      const user = activeP(s), foe = activeE(s);
      user.stages.accuracy = 6;
      user.overcharged = true;
      user.unit.integrity = 20;
      const before = JSON.stringify([{ ...user, unit: { ...user.unit, energy: 0 } }, foe]);
      const ev: TurnEvent[] = [];
      performMove(s, user, foe, m.id, ev);
      eq(JSON.stringify([{ ...user, unit: { ...user.unit, energy: 0 } }, foe]), before, `${m.id} vs ${sp}: neither robot changes`);
      if (ev.some((e) => e.t === 'text' && e.text === 'No effect.')) said++;
      ok(!ev.some((e) => e.t === 'stat' || e.t === 'status' || e.t === 'damage'), `${m.id} vs ${sp}: nothing else is reported`);
    }
    ok(said > 0, `${m.id} vs ${sp}: says "No effect."`);
    const s = start(sp);
    ok(scoreMove(activeP(s), activeE(s), m) <= 0, `${m.id} vs ${sp}: the AI sees no worth in it`);
  }
}
{
  const s = start('sentinel');
  performMove(s, activeP(s), activeE(s), 'overclock', []);
  eq(activeP(s).stages.speed, 2, 'an Ion move on yourself still works in front of an immune robot');
}

section('Scan names the types that really hit harder');
/** Attackers without the tested type, so the same-type bonus never counts. */
const ATT: Record<string, 'scientist' | 'scout' | 'military'> = { ion: 'scientist', kinetic: 'scientist', signal: 'scientist', cryo: 'military', thermal: 'scout' };
for (const sp of allSpecies()) {
  const def = makeFighter(createUnit(sp.id, 30, 3, { quirks: false }), 'enemy');
  const weak: string[] = [];
  for (const type of BATTLE_TYPES) {
    const att = makeFighter(createCompanion(ATT[type]!, 30), 'player');
    const mv: MoveDef = { id: 'probe', name: 'Probe', type, category: 'tech', power: 200, accuracy: 100, cost: 0, desc: '', fx: '' };
    const got = computeDamage({ rng: 1 }, att, def, mv, { random: false }).amount;
    const crit = 1 + 0.5 * (ATT[type] === 'scout' ? 1 / 8 : 1 / 16); // the Scout lands direct hits twice as often
    const plain = (((2 * 30) / 5 + 2) * 200 * (effStat(att, 'tech') / effStat(def, 'shielding')) / 50 + 2) * 0.925 * crit;
    if (got > plain * 1.1) weak.push(type);
  }
  eq(weaknessesOf(sp.types, sp.traits).join(), weak.join(), `${sp.id}: weaknesses match the damage`);
}
{
  const s = startEngagement(vs('sentinel_thermal_1'), [createCompanion('scout', 20)], { role: 'scout', partnerRole: null, items: {}, seed: 1 });
  const line = resolveTurn(s, { kind: 'command' }).find((e) => e.t === 'text' && /^Scan complete/.test(e.text));
  ok(!!line && !/ion/.test(line.text.replace('Scan complete', '')), `Scan does not call a Grounded robot weak to Ion (${line?.text})`);
}

section('first strike respects immunity');
for (const sp of allSpecies().filter((x) => x.origin === 'hushed' || x.origin === 'wildlife')) {
  for (const status of ['shorted', 'overheat'] as StatusId[]) {
    const can = canHaveStatus(makeFighter(createUnit(sp.id, 20, 5), 'enemy'), status);
    const s = withFirstStrike(vs(sp.id), { dmg: 0, status });
    eq(s.enemies[0]!.status ?? null, can ? status : null, `${sp.id}: ${status} first strike ${can ? 'takes' : 'does not take'}`);
    eq(!!s.firstStrike, can, `${sp.id}: the strike beat plays only when something landed`);
    ok(/^First strike!/.test(s.intro ?? '') && can === new RegExp(status, 'i').test(s.intro ?? ''), `${sp.id}: the intro tells the truth (${s.intro})`);
  }
}
{
  const s = withFirstStrike(vs('sentinel'), { dmg: 0.15, status: 'shorted' });
  ok(s.enemies[0]!.integrity < vs('sentinel').enemies[0]!.integrity && !s.enemies[0]!.status && s.firstStrike === true, 'the damage of a strike still lands on an immune robot');
  eq(species('sentinel').traits.join(), 'grounded', 'the Sentinel is the Grounded one');
}

done('battle rules');
