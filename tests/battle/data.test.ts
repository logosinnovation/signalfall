// Battle data integrity.   npx tsx tests/battle/data.test.ts
// Type chart invariants, every id resolves, learnsets sorted 1..50, units start with ≤4 moves incl. a 0-cost basic,
// unique stable index numbers, sprite recipes on existing sprites, save bridges round-trip.
import { BATTLE_TYPES, MAX_LEVEL, TYPE_STRONG } from '../../src/contracts/battle';
import { ROBOT_XP_TABLE } from '../../src/contracts/gameplay';
import { ROLES, newGameState, type CrewMember } from '../../src/contracts/state';
import {
  allMoves, allSpecies, createCompanion, createUnit, effectiveness, hasMove, levelForXp, move, movesAtLevel, statsOf, TRAITS,
  unitFromCrew, unitFromLead, writeCrew, writeLead, xpForLevel,
} from '../../src/systems/battle';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { done, eq, ok, section } from './harness';

section('type chart');
for (const t of BATTLE_TYPES) {
  eq(TYPE_STRONG[t].length, 2, `${t} strong vs 2`);
  const weakTo = BATTLE_TYPES.filter((a) => TYPE_STRONG[a].includes(t));
  eq(weakTo.length, 2, `${t} weak to 2`);
  ok(!TYPE_STRONG[t].includes(t), `${t} not strong vs itself`);
  for (const d of TYPE_STRONG[t]) {
    eq(effectiveness(t, [d]), 2, `${t}→${d} ×2`);
    eq(effectiveness(d, [t]), 0.5, `${d}→${t} ×0.5`);
  }
}
eq(effectiveness('ion', ['kinetic'], ['grounded']), 0, 'grounded is immune to ion');

section('moves');
const moveIds = new Set<string>();
for (const m of allMoves()) {
  ok(!moveIds.has(m.id), `unique move id ${m.id}`);
  moveIds.add(m.id);
  ok(!!m.fx, `${m.id} has an fx preset`);
  ok(m.accuracy >= 1 && m.accuracy <= 101, `${m.id} accuracy`);
  ok(m.category === 'status' ? m.power === 0 : m.power > 0, `${m.id} power matches category`);
  ok(m.cost >= 0 && m.cost <= 60, `${m.id} cost`);
  ok(m.name.length > 0 && m.desc.length > 0, `${m.id} has name/desc`);
}
ok(allMoves().length >= 70, `about 70 moves (${allMoves().length})`);

section('traits');
const traitIds = new Set(TRAITS.map((t) => t.id));
eq(traitIds.size, TRAITS.length, 'unique trait ids');

section('species');
// Every chassis sheet the battle composer accepts as a base (enemy_*/robot_*/crew_* registered under src/art).
const KNOWN_SPRITES = new Set<string>();
const walk = (d: string): void => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (n.endsWith('.ts')) for (const m of readFileSync(p, 'utf8').matchAll(/defineSprite\('((?:enemy|robot|crew)_[a-z0-9_]+)'/g)) KNOWN_SPRITES.add(m[1]!);
  }
};
walk(join(dirname(fileURLToPath(import.meta.url)), '../../src/art'));
ok(KNOWN_SPRITES.has('enemy_crawler') && KNOWN_SPRITES.has('robot_scout'), 'sprite scan found the art registry');
const idx = new Set<number>();
const sids = new Set<string>();
for (const sp of allSpecies()) {
  ok(!sids.has(sp.id), `unique species id ${sp.id}`);
  sids.add(sp.id);
  ok(!idx.has(sp.index) && sp.index >= 1, `unique index ${sp.index} (${sp.id})`);
  idx.add(sp.index);
  ok(KNOWN_SPRITES.has(sp.sprite.base), `${sp.id} sprite base ${sp.sprite.base} exists`);
  ok(sp.sprite.hushed === (sp.origin === 'hushed') || !!sp.sprite.hushed === (sp.origin === 'hushed'), `${sp.id} hushed flag`);
  ok(sp.rebootable === (sp.origin === 'hushed'), `${sp.id} rebootable iff hushed`);
  for (const t of sp.traits) ok(traitIds.has(t), `${sp.id} trait ${t} resolves`);
  let last = 0;
  for (const l of sp.learnset) {
    ok(hasMove(l.move), `${sp.id} learnset move ${l.move} resolves`);
    ok(l.level >= last && l.level >= 1 && l.level <= MAX_LEVEL, `${sp.id} learnset sorted 1..50`);
    last = l.level;
  }
  ok(sp.learnset.some((l) => l.level === 1 && move(l.move).cost === 0), `${sp.id} has a 0-cost basic at level 1`);
  for (const L of [1, 5, 20, 50]) {
    const ms = movesAtLevel(sp.id, L);
    ok(ms.length >= 1 && ms.length <= 4 && new Set(ms).size === ms.length, `${sp.id} L${L} starts with 1..4 distinct moves`);
    ok(ms.some((m) => move(m).cost === 0), `${sp.id} L${L} keeps a basic move`);
  }
  ok(sp.lore.length > 10, `${sp.id} has lore`);
}
eq([...idx].sort((a, b) => a - b).join(','), Array.from({ length: allSpecies().length }, (_, i) => i + 1).join(','), 'index numbers are 1..N');
for (const r of ROLES) {
  const sp = allSpecies().find((s) => s.id === `companion_${r}`);
  ok(!!sp && sp.learnset.length === 12, `companion_${r} has 12 moves`);
}

section('stats and xp');
for (let l = 1; l <= 10; l++) eq(xpForLevel(l), ROBOT_XP_TABLE[l]!, `xp table matches field game at L${l}`);
for (let l = 2; l <= MAX_LEVEL; l++) ok(xpForLevel(l) > xpForLevel(l - 1), `xp rises at L${l}`);
for (const l of [1, 3, 6, 17, 50]) eq(levelForXp(xpForLevel(l)), l, `levelForXp(xpForLevel(${l}))`);
const u1 = createUnit('crawler', 10, 7);
const u2 = createUnit('crawler', 30, 7);
ok(statsOf(u2).integrity > statsOf(u1).integrity, 'integrity grows with level');
const plated = { ...u1, upgrades: ['chassis_1', 'chassis_2', 'chassis_3'] };
ok(statsOf(plated).integrity > statsOf(u1).integrity, 'chassis upgrades raise integrity');

section('save bridges');
const gs = newGameState();
gs.robot.role = 'scout';
gs.robot.name = 'Pip';
const lead = unitFromLead(gs);
eq(lead.uid, 'lead', 'lead uid');
eq(lead.species, 'companion_scout', 'lead species from role');
eq(lead.integrity, statsOf(lead).integrity, 'full field integrity maps to full battle integrity');
lead.xp = xpForLevel(4);
lead.level = 4;
lead.integrity = Math.floor(statsOf(lead).integrity / 2);
writeLead(gs, lead);
eq(gs.robot.level, 4, 'writeLead level');
ok(Math.abs(gs.robot.integrity / gs.robot.integrityMax - 0.5) < 0.1, 'writeLead keeps the integrity ratio');
eq(unitFromLead(gs).level, 4, 'round trip level');
const comp = createCompanion('engineer');
eq(comp.moves.length <= 4 && comp.moves.length >= 2, true, 'companion starts with 2..4 moves');
const legacy: CrewMember = { id: 'c9', name: 'Old Crawly', sprite: 'crew_drone', station: null, skill: 2, hp: 100 };
const cu = unitFromCrew(legacy);
eq(cu.species, 'drone', 'legacy crew species from sprite');
ok(legacy.level !== undefined && !!legacy.moves?.length, 'legacy crew filled lazily');
cu.integrity = 1;
writeCrew(legacy, cu);
eq(legacy.integrity, 1, 'writeCrew integrity');
eq(unitFromCrew({ id: 'x', name: 'X', sprite: 'crew_mystery', station: null, skill: 1, hp: 50 }).species, 'crawler', 'unknown sprite falls back');

done('battle data');
