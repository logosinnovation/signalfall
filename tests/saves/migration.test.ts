// Node test for save migration v1 → v2 (src/game/migrate.ts, docs/BATTLES.md "Save model"):
//   npx tsx tests/saves/migration.test.ts
// Every v1 fixture in tests/fixtures/saves/ migrates to the v2 shape with nothing from v1 lost (pure migrate and the
// full load() path through the engine's SaveStore); a v2 save passes through unchanged. Exits non-zero on failure.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SaveStore, memoryStorage } from '../../src/engine/core/save';
import { newGameState, SAVE_VERSION } from '../../src/contracts/state';
import { bindEngine, gs, load } from '../../src/game/game';
import { crewLevel, crewSpeciesFromSprite, migrate } from '../../src/game/migrate';
import type { Engine } from '../../src/engine/engine';

type Obj = Record<string, unknown>;
let failures = 0;
let passes = 0;
function ok(cond: boolean, label: string): void {
  if (cond) passes++;
  else {
    failures++;
    console.log(`FAIL ${label}`);
  }
}
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Every leaf of a JSON value: [key path, value]. Paths are key arrays (ext keys contain dots). */
function leaves(v: unknown, path: string[] = []): [string[], unknown][] {
  if (v && typeof v === 'object') {
    const out: [string[], unknown][] = [];
    const entries = Array.isArray(v) ? v.map((x, i) => [String(i), x] as const) : Object.entries(v as Obj);
    if (entries.length === 0) return [[path, v]];
    for (const [k, x] of entries) out.push(...leaves(x, [...path, k]));
    return out;
  }
  return [[path, v]];
}
function at(v: unknown, path: string[]): unknown {
  let cur = v;
  for (const k of path) cur = cur && typeof cur === 'object' ? (cur as Obj)[k] : undefined;
  return cur;
}
/** Everything in `v1` (except the version number) is still present, with the same value, in `v2`. */
function survived(v1: Obj, v2: unknown, tag: string): void {
  let lost = 0;
  for (const [p, x] of leaves(v1)) {
    if (p.length === 1 && p[0] === 'version') continue;
    const y = at(v2, p);
    // load() may add its own notes to an empty `ext`
    if (p.length === 1 && p[0] === 'ext' && y && typeof y === 'object' && !Array.isArray(y)) continue;
    if (!same(y, x)) {
      lost++;
      if (lost <= 5) console.log(`  lost ${tag}: ${p.join(' > ')} = ${JSON.stringify(x)} → ${JSON.stringify(at(v2, p))}`);
    }
  }
  ok(lost === 0, `${tag}: every v1 field survives (${lost} lost)`);
}

/** The v2 battle fields a migrated v1 state must have. */
function checkShape(v1: Obj, s: Obj, tag: string): void {
  ok(s.version === SAVE_VERSION && SAVE_VERSION === 2, `${tag}: version 2`);
  const r1 = v1.robot as Obj, r = s.robot as Obj;
  if (typeof r1.role === 'string' && r1.role) ok(r.species === 'companion_' + r1.role, `${tag}: robot.species companion_${r1.role}`);
  ok(Array.isArray(r.moves) && (r.moves as unknown[]).length === 0, `${tag}: robot.moves []`);
  ok(r.status === null, `${tag}: robot.status null`);
  const crew1 = (v1.ship as Obj).crew as Obj[];
  const crew = (s.ship as Obj).crew as Obj[];
  ok(crew.length === crew1.length, `${tag}: crew count kept`);
  const phase = (v1.story as Obj).phase;
  const species: string[] = [];
  crew.forEach((c, i) => {
    const old = crew1[i];
    const sp = String(old.sprite).replace(/^crew_/, '');
    ok(c.species === sp, `${tag}: crew ${c.id} species ${String(c.species)} from ${String(old.sprite)}`);
    ok(c.level === crewLevel(old.skill, phase) && (c.level as number) >= 2, `${tag}: crew ${c.id} level ${String(c.level)}`);
    ok(c.xp === 0, `${tag}: crew ${c.id} xp 0`);
    ok(!('integrity' in c) && !('energy' in c), `${tag}: crew ${c.id} integrity/energy unset`);
    ok(same(c.moves, []) && same(c.upgrades, []), `${tag}: crew ${c.id} moves/upgrades []`);
    if (!species.includes(sp)) species.push(sp);
  });
  ok(same(s.squad, []), `${tag}: squad []`);
  ok(same(s.index, { seen: [], rebooted: species }), `${tag}: index ${JSON.stringify(s.index)}`);
}

// ── fixtures ──
const dir = join(process.cwd(), 'tests', 'fixtures', 'saves');
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
const v1s: { name: string; file: Obj; state: Obj }[] = [];
for (const name of files) {
  const file = JSON.parse(readFileSync(join(dir, name), 'utf8')) as Obj;
  const state = (file.state ?? file) as Obj;
  if ((typeof state.version === 'number' ? state.version : 1) < 2) v1s.push({ name, file, state });
}
ok(v1s.length >= 4, `found ${v1s.length} v1 fixtures`);
ok(v1s.some((f) => ((f.state.ship as Obj).crew as unknown[]).length > 0), 'a fixture has crew');

// ── pure migrate ──
for (const { name, state } of v1s) {
  const before = clone(state);
  const m = migrate(state);
  ok(same(state, before), `${name}: input not mutated`);
  checkShape(state, m, name);
  survived(state, m, name);
  ok(same(migrate(m), m) && migrate(m) === m, `${name}: migrating twice is a no-op`);
}
ok(crewSpeciesFromSprite('crew_crawler') === 'crawler' && crewSpeciesFromSprite('crew_drone') === 'drone', 'sprite → species');
ok(crewLevel(1, 1) === 2 && crewLevel(3, 1) === 6 && crewLevel(0, 0) === 2 && crewLevel(99, 3) === 50, 'crew level formula and clamp');
{
  const noVer = clone(v1s[0].state);
  delete noVer.version;
  ok(migrate(noVer).version === 2, 'a missing version counts as v1');
  const extra = clone(v1s[0].state);
  extra.someFutureField = { a: [1, 2] };
  (extra.robot as Obj).custom = 'x';
  const mx = migrate(extra);
  ok(same(mx.someFutureField, { a: [1, 2] }) && (mx.robot as Obj).custom === 'x', 'unknown fields pass through');
}

// ── v2 passes through unchanged ──
{
  const v2 = newGameState() as unknown as Obj;
  (v2.robot as Obj).species = 'companion_scout';
  (v2.ship as Obj).crew = [{ id: 'c1', name: 'C1', sprite: 'crew_drone', station: null, skill: 1, hp: 10, species: 'drone', level: 7, xp: 30, integrity: 40, energy: 12, moves: ['m1'], upgrades: [] }];
  v2.squad = ['c1'];
  v2.index = { seen: ['drone', 'crawler'], rebooted: ['drone'] };
  const before = clone(v2);
  const out = migrate(v2);
  ok(out === v2 && same(out, before), 'v2 save returned unchanged');
}

// ── full load() path: SaveStore → migrate → deep merge ──
const store = new SaveStore(memoryStorage());
bindEngine({
  save: store,
  ui: { toast: () => undefined, objective: null, objectiveDetail: null },
  audio: { sfx: () => undefined, jingle: () => undefined },
  warnOnce: () => undefined,
  goto: () => undefined,
} as unknown as Engine);
for (const { name, state } of v1s) {
  ok(store.write('slot2', clone(state), { version: 1 }), `${name}: written`);
  ok(load('slot2'), `${name}: load()`);
  const s = clone(gs()) as unknown as Obj;
  checkShape(state, s, `${name} (load)`);
  survived(state, s, `${name} (load)`);
}

console.log(`${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
