// No engagement goes on forever.   npx tsx tests/battle/stalemate.test.ts
// The Sentinel knows an attack that works on another Sentinel at every level; a robot whose every attack is without
// effect still has a last-resort attack; and when repairs cancel all damage, wear ends the fight.
import type { EngagementSetup, RobotUnit } from '../../src/contracts/battle';
import { ROLES } from '../../src/contracts/state';
import { getGalaxy } from '../../src/systems/galaxy';
import * as B from '../../src/systems/battle';
import {
  allSpecies, createCompanion, createUnit, effectiveness, encountersFor, greedyAction, guardianFor, legalActions, move, movesAtLevel,
  movesLearnedAt, resolveTurn, startEngagement, wardenSetup, type BattleAction, type BattleState,
} from '../../src/systems/battle';
import { sampleWorld, squadAt } from '../../tools/battle/scenarios';
import { done, eq, ok, section } from './harness';

/** Above anything the rules allow: 6 robots, each gone at most about 75 turns after the last. */
const LIMIT = 600;

/** Plays until it is over or LIMIT turns have passed (no cut-off that would hide an endless fight). */
function play(s: BattleState, choose: (s: BattleState) => BattleAction): { over: boolean; wore: boolean } {
  let wore = false;
  for (let i = 0; i < LIMIT * 2 && s.phase !== 'over' && s.turn < LIMIT; i++) {
    if (resolveTurn(s, choose(s)).some((e) => e.text.includes('wearing down'))) wore = true;
  }
  return { over: s.phase === 'over', wore };
}
const duel = (enemies: RobotUnit[], squad: RobotUnit[], patch: Partial<EngagementSetup> = {}, seed = 1): BattleState =>
  startEngagement({ kind: 'guardian', enemies, backdrop: 'terran', canWithdraw: false, canReboot: false, seed, ...patch }, squad, { role: null, partnerRole: null, items: {}, seed });
const names = (acts: BattleAction[]): string[] => acts.flatMap((a) => (a.kind === 'move' ? [a.move] : []));

section('every robot can damage its own kind');
for (const sp of allSpecies()) {
  for (let L = 1; L <= 50; L++) {
    const can = movesAtLevel(sp.id, L).some((id) => move(id).category !== 'status' && effectiveness(move(id).type, sp.types, sp.traits) > 0);
    ok(can, `${sp.id} at level ${L} knows an attack that works on another ${sp.id}`);
  }
}
ok(movesLearnedAt('sentinel', 8).includes('turret_burst'), 'a Sentinel saved without Turret Burst is still offered it at level 8');

section('Sentinel against Sentinel');
/** A Sentinel as older saves hold it below level 8: Ion moves only. */
const oldSentinel = (level: number, uid: string): RobotUnit => ({ ...createUnit('sentinel', level, 3, { uid }), moves: ['sweep_beam', 'lockdown'] });
for (const level of [4, 7]) {
  for (let seed = 1; seed <= 10; seed++) {
    const s = duel([oldSentinel(level, 'e')], [oldSentinel(level, 'p')], {}, seed);
    ok(play(s, (x) => greedyAction(x, false)).over, `level ${level}, seed ${seed}: two Ion-only Sentinels finish`);
    const t = duel([createUnit('sentinel', level, seed)], [createUnit('sentinel', level, seed + 50, { uid: 'p' })], {}, seed);
    ok(play(t, (x) => greedyAction(x, false)).over, `level ${level}, seed ${seed}: two new Sentinels finish`);
  }
}
let gates = 0;
for (const w of getGalaxy()) {
  if (w.index === 0 || w.special) continue;
  const g = guardianFor(w);
  if (!g.enemies.some((u) => u.species === 'sentinel' && u.level < 8)) continue;
  gates++;
  const fallen = { ...createCompanion('scout', 6), integrity: 0 };
  const s = startEngagement(g, [fallen, oldSentinel(7, 'c1')], { role: 'scout', partnerRole: null, items: {}, seed: w.index });
  ok(play(s, (x) => greedyAction(x, false)).over, `world ${w.index}: a last Sentinel's Guardian fight ends`);
}
ok(gates > 10, `worlds whose Guardian fight has a low Sentinel (${gates})`);

section('a robot that cannot hurt its opponent has a last resort');
{
  const s = duel([oldSentinel(7, 'e'), createUnit('crawler', 7, 1)], [oldSentinel(7, 'p'), createUnit('crawler', 7, 2, { uid: 'c1' })]);
  const mine = names(legalActions(s));
  eq(mine.join(), 'sweep_beam,lockdown,lunge', 'offered beside the known moves');
  const hp = s.enemy[0]!.unit.integrity;
  let hits = 0;
  for (let i = 0; i < 4; i++) if (resolveTurn(s, { kind: 'move', move: 'lunge' }).some((e) => e.t === 'move' && e.by.side === 'player' && e.move === 'lunge')) hits++;
  ok(hits > 0 && s.enemy[0]!.unit.integrity < hp, 'it is used and it hurts');
  ok(!names(legalActions(duel([createUnit('crawler', 7, 1)], [oldSentinel(7, 'p')]))).includes('lunge'), 'not offered when a known attack works');
  ok(!names(legalActions(duel([createUnit('sentinel', 7, 1)], [createUnit('sentinel', 7, 2, { uid: 'p' })]))).includes('lunge'), 'not offered to a Sentinel with Turret Burst');
  const tired = duel([createUnit('sentinel', 7, 1)], [createUnit('sentinel', 7, 2, { uid: 'p' })]);
  tired.player[0]!.unit.energy = 0;
  ok(!names(legalActions(tired)).includes('lunge'), 'not offered just because energy is low for a turn');
}

section('damage that is repaired forever still ends');
{
  const mender = (uid: string, sp: string, moves: string[]): RobotUnit => ({ ...createUnit(sp, 20, 4, { uid }), moves });
  // both sides only ever repair or shield: nothing but wear can end this
  const s = duel([mender('e1', 'grazer', ['brine_veil', 'graze']), mender('e2', 'grazer', ['graze'])], [mender('p1', 'crawler', ['build_barrier', 'patch_job']), mender('p2', 'crawler', ['patch_job'])]);
  const r = play(s, (x) => legalActions(x).find((a) => a.kind === 'move' && a.move !== 'lunge') ?? legalActions(x)[0]!);
  ok(r.over, `two sides that never attack still finish (${s.turn} turns)`);
  ok(r.wore, 'wear is announced');
  // a player who never attacks (repairs, swaps, shields) cannot hold a fight open either
  for (let seed = 0; seed < 12; seed++) {
    const w = sampleWorld((seed % 5) as 0 | 1 | 2 | 3 | 4, seed);
    const st = startEngagement(guardianFor(w), squadAt(ROLES[seed % 4]!, 50, seed), { role: ROLES[seed % 4]!, partnerRole: 'scout', items: { biogel: 20, capacitor: 20 }, seed });
    const passive = (x: BattleState): BattleAction => {
      const acts = legalActions(x);
      const quiet = acts.filter((a) => a.kind !== 'assist' && (a.kind !== 'move' || move(a.move).category === 'status'));
      return quiet.length ? quiet[x.turn % quiet.length]! : acts[0]!;
    };
    ok(play(st, passive).over, `world ${w.index}: a level 50 squad that never attacks still finishes (${st.turn} turns)`);
  }
}

section('ordinary fights never see wear');
{
  let longest = 0;
  for (const role of ROLES) for (let seed = 0; seed < 12; seed++) {
    for (const sec of [0, 1, 2, 3, 4] as const) {
      const w = sampleWorld(sec, seed);
      const fights = encountersFor(w, seed);
      const wild = fights[seed % fights.length]!, g = guardianFor(w);
      for (const setup of [wild, g]) {
        const s = startEngagement(setup, squadAt(role, setup.enemies[setup.enemies.length - 1]!.level, seed), { role, partnerRole: 'scout', items: { biogel: 3 }, seed });
        const r = play(s, (x) => greedyAction(x, false));
        ok(r.over && !r.wore, `${role} world ${w.index} seed ${seed} ${setup.kind}: ends on its own`);
        longest = Math.max(longest, s.turn);
      }
    }
    const s = startEngagement(wardenSetup(seed), squadAt(role, 50, seed), { role, partnerRole: 'scout', items: { biogel: 3, capacitor: 2 }, seed });
    ok(!play(s, (x) => greedyAction(x, false)).wore, `${role} Warden seed ${seed}: ends on its own`);
  }
  ok(longest < B.STALL_TURNS, `the longest ordinary fight (${longest} turns) is shorter than the wear clock (${B.STALL_TURNS})`);
}

done('battle stalemate');
