// Ship combat balance tests (headless). Run:
//   cd <project root> && npx tsx tools/shipcombat/balance.ts [--n 200] [--verbose]
// Exits non-zero when an assertion fails.

import { newGameState, type GameState, type Role } from '../../src/contracts/state';
import { SHIP_CLASS_IDS } from '../../src/contracts/gameplay';
import {
  SHIP_CLASSES, WEAPONS, simulate, shipClass, weaponDef, rollLoot, createBattle, step, runAi, autopilot, type SimulateReport,
} from '../../src/systems/shipcombat/index';
import { checkBreaches } from '../../src/systems/shipcombat/breachcheck';

const args = process.argv.slice(2);
const N = Number(args[args.indexOf('--n') + 1]) || 120;
const verbose = args.includes('--verbose');

let failures = 0;
function check(ok: boolean, msg: string): void {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) failures++;
}

/** Fresh ship exactly as newGameState() makes it (robot only aboard). */
function fresh(): GameState {
  return newGameState();
}

/** Fresh ship after Station X: a role, the robot and the partner pair aboard. */
function crewed(role: Role): GameState {
  const s = newGameState();
  s.player.role = role;
  s.robot.role = role;
  s.robot.name = 'Rivet';
  s.partner.assigned = true;
  s.partner.role = role === 'engineer' ? 'scout' : role === 'scout' ? 'engineer' : role === 'scientist' ? 'military' : 'scientist';
  s.partner.robotName = 'Patch';
  return s;
}

/** Mid-game: a few shop upgrades (second shield layer, burst laser). */
function mid(): GameState {
  const s = crewed('engineer');
  s.ship.reactor = 11;
  s.ship.systems.shields = { level: 4, power: 4, damage: 0 };
  s.ship.systems.weapons = { level: 3, power: 3, damage: 0 };
  s.ship.weapons = ['burst_laser', 'pulse_laser'];
  s.ship.crew = [{ id: 'c1', name: 'Moth', sprite: 'npc_bot_cleaner', station: 'shields', skill: 1, hp: 100 }];
  return s;
}

/** Late game: what the finale expects (3 shield layers, four guns, extra crew). */
function upgraded(): GameState {
  const s = crewed('engineer');
  s.ship.hull = s.ship.hullMax = 40;
  s.ship.reactor = 15;
  s.ship.systems = {
    shields: { level: 6, power: 6, damage: 0 },
    engines: { level: 3, power: 3, damage: 0 },
    weapons: { level: 5, power: 5, damage: 0 },
    sensors: { level: 1, power: 1, damage: 0 },
    bay: { level: 1, power: 0, damage: 0 },
  };
  s.ship.weapons = ['burst_laser', 'heavy_laser', 'missile_pod', 'ion_blast'];
  s.ship.crew = [
    { id: 'c1', name: 'Moth', sprite: 'npc_bot_cleaner', station: 'shields', skill: 2, hp: 100 },
    { id: 'c2', name: 'Quill', sprite: 'npc_bot_cargo', station: 'engines', skill: 2, hp: 100 },
  ];
  return s;
}

interface Stats {
  win: number;
  lose: number;
  flee: number;
  timeout: number;
  escaped: number;
  times: number[];
  hullLeft: number[];
}

function run(enemy: string, mk: () => GameState, n: number): Stats {
  const st: Stats = { win: 0, lose: 0, flee: 0, timeout: 0, escaped: 0, times: [], hullLeft: [] };
  for (let i = 0; i < n; i++) {
    const r: SimulateReport = simulate(enemy, mk(), 1000 + i * 7919);
    st[r.result]++;
    if (r.escaped) st.escaped++;
    st.times.push(r.time);
    if (r.result === 'win') st.hullLeft.push(r.playerHull);
  }
  return st;
}

function median(a: number[]): number {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
}

function fmt(name: string, st: Stats, n: number): string {
  const pct = (k: number) => `${Math.round((k / n) * 100)}%`.padStart(4);
  return `${name.padEnd(34)} win ${pct(st.win)} (kills ${pct(st.win - st.escaped)}, escaped ${st.escaped})  lose ${pct(st.lose)}  timeout ${pct(st.timeout)}  median ${median(st.times).toFixed(0).padStart(3)}s  hull left ${median(st.hullLeft).toFixed(0)}`;
}

// ───────────────── data integrity ─────────────────
console.log('— data');
for (const id of SHIP_CLASS_IDS) check(SHIP_CLASSES.some((c) => c.id === id), `ShipClassDef exists for ${id}`);
for (const c of SHIP_CLASSES) {
  check(c.sprite === `ship_${c.id}`, `${c.id} sprite id is ship_${c.id}`);
  for (const w of c.weapons) check(WEAPONS.some((x) => x.id === w), `${c.id} weapon ${w} resolves`);
  const need = c.weapons.reduce((n, w) => n + weaponDef(w).power, 0);
  check((c.systems.weapons ?? 0) >= need, `${c.id} weapons system (${c.systems.weapons}) powers its guns (${need})`);
  const sum = Object.values(c.systems).reduce((n, v) => n + (v ?? 0), 0);
  check(c.reactor <= sum, `${c.id} reactor ${c.reactor} <= total system bars ${sum}`);
}
const REQUIRED_WEAPONS = ['pulse_laser', 'burst_laser', 'heavy_laser', 'ion_blast', 'missile_pod', 'beam_cutter', 'flak_burst', 'seeder_lance'];
for (const w of REQUIRED_WEAPONS) check(WEAPONS.some((x) => x.id === w && x.cost > 0), `weapon ${w} defined with a shop cost`);
check(newGameState().ship.weapons.every((w) => WEAPONS.some((x) => x.id === w)), 'starting weapons resolve');

// ───────────────── determinism ─────────────────
console.log('— determinism');
{
  const a = simulate('raider_corvette', fresh(), 42);
  const b = simulate('raider_corvette', fresh(), 42);
  check(JSON.stringify(a) === JSON.stringify(b), 'same seed -> same fight');
  const s = fresh();
  const before = JSON.stringify(s);
  simulate('hushed_drone', s, 7);
  check(JSON.stringify(s) === before, 'simulate() does not mutate the state');
  const l1 = rollLoot('hushed_drone', 99), l2 = rollLoot('hushed_drone', 99);
  check(JSON.stringify(l1) === JSON.stringify(l2), 'loot is deterministic per seed');
  // unknown ids fall back without throwing
  let threw = false;
  const warn = console.warn;
  console.warn = () => undefined;
  try {
    simulate('no_such_ship', fresh(), 1, { maxTime: 5 });
    shipClass('nope');
    weaponDef('nope');
  } catch {
    threw = true;
  }
  console.warn = warn;
  check(!threw, 'unknown ship/weapon ids fall back without throwing');
}

// ───────────────── balance ─────────────────
console.log(`— balance (${N} seeds each)`);
const rows: [string, string, () => GameState][] = [];
for (const id of SHIP_CLASS_IDS) rows.push([`fresh vs ${id}`, id, fresh]);
for (const id of SHIP_CLASS_IDS) rows.push([`crewed (engineer) vs ${id}`, id, () => crewed('engineer')]);
for (const id of ['raider_gunship', 'seeder_sentinel', 'warden_ark']) rows.push([`mid vs ${id}`, id, mid]);
for (const id of ['raider_gunship', 'seeder_sentinel', 'warden_ark']) rows.push([`upgraded vs ${id}`, id, upgraded]);
const results = new Map<string, Stats>();
for (const [name, id, mk] of rows) {
  const st = run(id, mk, N);
  results.set(name, st);
  console.log(fmt(name, st, N));
}

const get = (k: string) => results.get(k)!;
const rate = (st: Stats) => st.win / N;
check(rate(get('fresh vs hushed_drone')) >= 0.8, 'fresh ship beats hushed_drone most of the time (>= 80%)');
check(rate(get('fresh vs raider_corvette')) >= 0.6, 'fresh ship beats raider_corvette most of the time (>= 60%, escapes included)');
{
  const st = get('fresh vs raider_corvette');
  check((st.win - st.escaped) / N >= 0.5, `fresh ship destroys raider_corvette in at least half the fights (kills ${Math.round(((st.win - st.escaped) / N) * 100)}%)`);
}
check(rate(get('fresh vs warden_ark')) <= 0.05, 'fresh ship loses to warden_ark (<= 5% wins)');
check(get('fresh vs warden_ark').timeout / N <= 0.05, 'warden_ark fights end (no stalemate)');
check(rate(get('upgraded vs warden_ark')) >= 0.4, 'an upgraded ship can beat warden_ark (>= 40%)');
for (const id of ['hushed_drone', 'raider_corvette']) {
  const m = median(get(`fresh vs ${id}`).times);
  check(m >= 55 && m <= 180, `fresh vs ${id} lasts about 1-3 minutes (median ${m.toFixed(0)}s, floor 55s)`);
}
for (const [name] of rows) check(get(name).timeout / N <= 0.1, `${name}: few timeouts`);

if (verbose) {
  // one traced fight
  const b = createBattle(fresh(), 'raider_corvette', 3);
  let next = 0;
  while (!b.result && b.t < 300) {
    autopilot(b, 1 / 60);
    step(b, 1 / 60, runAi);
    for (const e of b.events) if (e.type === 'hit' || e.type === 'end' || e.type === 'enemy_escaping') console.log(b.t.toFixed(1), JSON.stringify(e));
    b.events.length = 0;
    if (b.t > next) {
      next += 10;
      console.log(`t=${b.t.toFixed(0)} player hull ${b.player.hull} shields ${b.player.shields} | enemy hull ${b.enemy.hull} shields ${b.enemy.shields}`);
    }
  }
}

// Boarding breaches (src/systems/shipcombat/breachcheck.ts): capable enemies only, shields down, never twice in a row.
{
  const br = checkBreaches(20);
  for (const l of br.lines) console.log(l);
  check(br.failures.length === 0, `boarding breach rules (${br.failures.join('; ') || 'ok'})`);
}

console.log(failures ? `\n${failures} check(s) FAILED` : '\nall checks passed');
process.exit(failures ? 1 : 0);
