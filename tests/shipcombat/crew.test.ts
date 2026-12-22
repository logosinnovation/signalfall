// What a ship fight leaves behind: squad, duty stations, crew health, and who takes part.   npx tsx tests/shipcombat/crew.test.ts
import { readFileSync, readdirSync } from 'node:fs';
import { newGameState, SHIP_SYSTEMS, type CrewMember, type GameState, type ShipSystemId } from '../../src/contracts/state';
import { migrate } from '../../src/game/migrate';
import { applyBattle, assignCrew, createBattle, end, SimRng, step, type Battle, type BattleResult } from '../../src/systems/shipcombat';
import { addToSquad, assignStation, STATION_CAP } from '../../src/systems/upgrades';
import { done, eq, ok, section } from './harness';

function robot(i: number, station: ShipSystemId | null = null, hp = 100): CrewMember {
  return { id: `c${i}`, name: `Unit ${i}`, sprite: 'crew_crawler', station, skill: 1, hp };
}
function shipWith(crew: CrewMember[]): GameState {
  const s = newGameState();
  s.ship.crew = crew;
  return s;
}
/** A fight that ends at once with `result`; `orders` runs first. */
function fight(s: GameState, result: BattleResult, orders: (b: Battle) => void = () => undefined): void {
  const b = createBattle(s, 'raider_corvette', 7);
  orders(b);
  end(b, result, false);
  applyBattle(s, b, 'raider_corvette', 7);
}
const roster = (s: GameState) => s.ship.crew.map((c) => `${c.id}:${c.station ?? '-'}`).join(' ');

/** Everything the duty board and the squad page promise. */
function broken(s: GameState): string | null {
  for (const st of SHIP_SYSTEMS) {
    const n = s.ship.crew.filter((c) => c.station === st).length;
    if (n > STATION_CAP) return `${n} robots at ${st}`;
  }
  if (s.squad.length > 2 || new Set(s.squad).size !== s.squad.length) return `squad ${s.squad}`;
  for (const id of s.squad) {
    const c = s.ship.crew.find((x) => x.id === id);
    if (!c) return `unknown ${id} in the squad`;
    if (c.station) return `squad robot ${id} on duty at ${c.station}`;
  }
  for (const c of s.ship.crew) {
    if (c.station !== null && !SHIP_SYSTEMS.includes(c.station)) return `${c.id} at ${c.station}`;
    if (!Number.isInteger(c.hp) || c.hp < 1 || c.hp > 100) return `${c.id} has ${c.hp} hp`;
  }
  return null;
}

section('a fight leaves squad and stations alone');
for (const result of ['win', 'flee'] as const) {
  const s = shipWith([robot(0), robot(1, 'bay'), robot(2, 'bay'), robot(3), robot(4), robot(5, 'shields')]);
  addToSquad(s, 'c0');
  addToSquad(s, 'c3');
  const before = roster(s);
  fight(s, result);
  eq(roster(s), before, `${result}: every station as before`);
  eq(s.squad.join(), 'c0,c3', `${result}: squad as before`);
}

section('orders given in the fight');
{
  const s = shipWith([robot(0, 'shields'), robot(1), robot(2)]);
  addToSquad(s, 'c1');
  fight(s, 'win', (b) => {
    ok(assignCrew(b.player, 'c0', 'engines') && assignCrew(b.player, 'c1', 'weapons') && assignCrew(b.player, 'c2', 'bay'), 'orders accepted');
  });
  eq(roster(s), 'c0:engines c1:- c2:-', 'the robot on duty keeps its new post; squad and off-duty robots stay as they were');
  const full = shipWith([robot(0, 'shields'), robot(1, 'engines'), robot(2, 'engines'), robot(3, 'bay')]);
  fight(full, 'flee', (b) => ['c0', 'c3'].forEach((id) => assignCrew(b.player, id, 'engines')));
  eq(roster(full), 'c0:shields c1:engines c2:engines c3:bay', 'a full station takes nobody: they go back to their own');
  const swap = shipWith([robot(0, 'shields'), robot(1, 'shields'), robot(2, 'engines'), robot(3, 'engines')]);
  fight(swap, 'win', (b) => {
    assignCrew(b.player, 'c0', 'engines');
    assignCrew(b.player, 'c2', 'shields');
  });
  eq(roster(swap), 'c0:engines c1:shields c2:shields c3:engines', 'two robots can trade full stations');
}

section('random rosters and orders');
{
  const rng = new SimRng(41);
  for (let n = 0; n < 400; n++) {
    const s = shipWith(Array.from({ length: rng.int(0, 16) }, (_, i) => robot(i)));
    for (const c of s.ship.crew) if (rng.chance(0.6)) assignStation(s, c.id, rng.pick([...SHIP_SYSTEMS]));
    for (const c of s.ship.crew) if (rng.chance(0.2)) addToSquad(s, c.id);
    const before = JSON.parse(JSON.stringify(s)) as GameState;
    const ordered = new Set<string>();
    fight(s, rng.chance(0.5) ? 'win' : 'flee', (b) => {
      for (const c of s.ship.crew) {
        if (!rng.chance(0.4)) continue;
        assignCrew(b.player, c.id, rng.pick([...SHIP_SYSTEMS]));
        ordered.add(c.id);
      }
    });
    const why = broken(s);
    ok(!why, `run ${n}: ${why}`);
    eq(s.squad.join(), before.squad.join(), `run ${n}: squad`);
    for (const c of before.ship.crew) {
      const now = s.ship.crew.find((x) => x.id === c.id)!;
      if (!ordered.has(c.id) || !c.station) eq(now.station, c.station, `run ${n}: ${c.id} without an order or off duty`);
    }
  }
}

section('saves an earlier fight damaged');
{
  const s = shipWith([robot(0, 'bay'), robot(1, 'bay'), robot(2, 'bay'), robot(3, 'engines'), robot(4, 'shields')]);
  s.squad = ['c3', 'gone', 'c4', 'c4'];
  fight(s, 'win');
  eq(broken(s), null, 'valid again after the next fight');
  eq(roster(s), 'c0:bay c1:bay c2:- c3:- c4:-', 'the squad goes off duty, and the third robot at a station');
  eq(s.squad.join(), 'c3,c4', 'the squad keeps its real members');
  const dir = new URL('../fixtures/saves/', import.meta.url);
  for (const f of readdirSync(dir)) {
    const raw = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as { state?: unknown };
    const old = migrate((raw.state ?? raw) as Record<string, unknown>) as unknown as GameState;
    fight(old, 'win');
    eq(broken(old), null, `${f}: valid after a fight`);
  }
}

section('everyone aboard takes part');
{
  const s = shipWith(Array.from({ length: 30 }, (_, i) => robot(i)));
  assignStation(s, 'c29', 'sensors');
  const b = createBattle(s, 'hushed_drone', 5);
  const sim = (id: string) => b.player.crew.find((c) => c.id === id);
  eq(b.player.crew.filter((c) => c.kind === 'crew').length, 30, 'all 30 robots are in the fight');
  eq(sim('c29')?.room, 'sensors', 'the thirtieth stands at its station');
  // alone in a damaged room, the ninth robot repairs it
  b.enemy.weapons.length = 0;
  for (const c of b.player.crew) assignCrew(b.player, c.id, c.id === 'c8' ? 'weapons' : 'bay');
  for (let i = 0; i < 120; i++) step(b, 1 / 60, () => undefined);
  b.player.rooms.weapons.damage = 1;
  b.player.rooms.bay.power = 0;
  for (let i = 0; i < 60 * 6; i++) step(b, 1 / 60, () => undefined);
  eq(b.player.rooms.weapons.damage, 0, 'the ninth robot repairs the room it is sent to');
  if (sim('c8')) sim('c8')!.hp = 33.4;
  end(b, 'flee', false);
  applyBattle(s, b, 'hushed_drone', 5);
  eq(s.ship.crew[8]!.hp, 33, 'its wounds are kept');
}

done('crew');
