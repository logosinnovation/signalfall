// Ship combat simulation core: pure data + a fixed-step update. No DOM, no three, no engine imports, so it runs
// in the scene (driven from Scene.update) and headless in Node (simulate(), balance tests). All randomness comes
// from the battle's own seeded SimRng, so a seed fully determines a fight given the same orders.

import type { ShipClassDef, WeaponDef, WeaponKind } from '../../contracts/gameplay';
import type { GameState, Role, ShipSystemId } from '../../contracts/state';
import { SHIP_SYSTEMS } from '../../contracts/state';
import { FACTION, ROOM_ORDER, shipClass, weaponDef, weaponExtra } from './data';
import { SimRng } from './rng';

export type Side = 'player' | 'enemy';
export type BattleResult = 'win' | 'flee' | 'lose';
export type CrewKind = 'player' | 'robot' | 'partner' | 'partner_robot' | 'crew';

export interface RoomSim {
  sys: ShipSystemId;
  /** Installed bars. */
  level: number;
  /** Bars the reactor feeds (<= capacity). */
  power: number;
  /** Damaged bars (whole numbers). */
  damage: number;
  /** Repair progress toward the next bar, 0..1. */
  repair: number;
  /** Seconds of ion disruption left. */
  ion: number;
  /** Bars locked by ion while ion > 0. */
  ionBars: number;
  /** Player side: the power the player intended (restored after repairs). */
  wantPower?: number;
}

export interface CrewSim {
  id: string;
  name: string;
  kind: CrewKind;
  role: Role | null;
  sprite: string;
  /** 1..3 manning/repair strength. */
  skill: number;
  hp: number;
  hpMax: number;
  room: ShipSystemId;
  /** Where the crew member is walking (== room when idle). */
  dest: ShipSystemId;
  walk: number;
  /** Assigned station to return to after repairs / recovery. */
  home: ShipSystemId;
  down: boolean;
}

export interface WeaponSim {
  id: string;
  def: WeaponDef;
  charge: number;
  powered: boolean;
  target: ShipSystemId | null;
  auto: boolean;
}

export interface ShipSim {
  side: Side;
  classId: string;
  name: string;
  faction: ShipClassDef['faction'] | 'player';
  sprite: string;
  hull: number;
  hullMax: number;
  reactor: number;
  rooms: Record<ShipSystemId, RoomSim>;
  weapons: WeaponSim[];
  crew: CrewSim[];
  /** Current shield layers. */
  shields: number;
  /** Progress toward the next layer, 0..1. */
  shieldT: number;
  /** Jump drive charge, 0..1. */
  flee: number;
  /** Enemy only: spooling its drive to escape. */
  escaping: boolean;
  /** Crewless hull that repairs itself. */
  automated: boolean;
  chargeMul: number;
  selfRepair: number;
}

export interface Shot {
  id: number;
  from: Side;
  weapon: number;
  weaponId: string;
  kind: WeaponKind;
  damage: number;
  ion: number;
  pierce: number;
  target: ShipSystemId;
  /** Seconds until launch (volley spacing). */
  delay: number;
  /** Seconds in flight so far / total. */
  t: number;
  dur: number;
  /** Passed the evasion roll at launch. */
  hit: boolean;
  beam: boolean;
  sweep: number;
  launched: boolean;
}

export type BattleEvent =
  | { type: 'fire'; side: Side; weapon: number; weaponId: string; kind: WeaponKind; shot: number }
  | { type: 'launch'; side: Side; shot: number; kind: WeaponKind; weaponId: string }
  | { type: 'shield'; side: Side; shot: number; layers: number }
  | { type: 'miss'; side: Side; shot: number }
  | { type: 'hit'; side: Side; room: ShipSystemId; damage: number; shot: number; kind: WeaponKind }
  | { type: 'ion'; side: Side; room: ShipSystemId }
  | { type: 'system_down'; side: Side; room: ShipSystemId }
  | { type: 'repaired'; side: Side; room: ShipSystemId }
  | { type: 'crew_down'; side: Side; crew: string }
  | { type: 'flee_ready'; side: Side }
  | { type: 'enemy_escaping' }
  | { type: 'end'; result: BattleResult; escaped: boolean };

export interface Battle {
  seed: number;
  rng: SimRng;
  /** Simulated seconds. */
  t: number;
  player: ShipSim;
  enemy: ShipSim;
  shots: Shot[];
  nextShot: number;
  /** Presentation queue; the scene drains it each tick (simulate() clears it). */
  events: BattleEvent[];
  result: BattleResult | null;
  /** The enemy escaped (result is 'win' with reduced loot). */
  escaped: boolean;
  /** Enemy jams the player's jump drive. */
  fleeJammed: boolean;
  aiT: number;
}

// ───────────────────────────── tuning ─────────────────────────────
export const TUNE = {
  /** Shield bars per layer. */
  barsPerLayer: 2,
  /** Seconds to restore one layer. */
  shieldRecharge: 2.0,
  /** Evasion per engine bar, manned bonus, sensors aim bonus per bar, cap. */
  evadePerBar: 0.06,
  evadeManned: 0.05,
  aimPerSensor: 0.03,
  /** Extra aim (enemy evasion cut) from a manned, powered sensor room. */
  aimManned: 0.03,
  evadeCap: 0.5,
  /** Bay heal multiplier while the Bay is manned (repair drones also start at 1 bar instead of 2). */
  bayManned: 1.3,
  /** Repair speed (bars per second) for one skill-1 crew member. */
  repairRate: 0.22,
  /** Volley spacing, seconds. */
  volleyGap: 0.22,
  ionSeconds: 5,
  crewHitDamage: 15,
  walkTime: 1.2,
  /** Bay heal per powered bar (hp/s), passive regen everywhere. */
  bayHeal: 6,
  regen: 0.4,
  /** Jump drive: fraction per second per engine bar. */
  fleePerBar: 1 / 60,
  enemyFleePerBar: 1 / 80,
} as const;

// ───────────────────────────── queries ─────────────────────────────
export function capacity(r: RoomSim): number {
  return Math.max(0, r.level - r.damage);
}

/** Power the system actually gets (damage and ion applied). */
export function effPower(s: ShipSim, sys: ShipSystemId): number {
  const r = s.rooms[sys];
  const p = Math.min(r.power, capacity(r));
  return Math.max(0, p - (r.ion > 0 ? r.ionBars : 0));
}

export function reactorUsed(s: ShipSim): number {
  let n = 0;
  for (const k of SHIP_SYSTEMS) n += s.rooms[k].power;
  return n;
}

export function reactorFree(s: ShipSim): number {
  return Math.max(0, s.reactor - reactorUsed(s));
}

export function maxLayers(s: ShipSim): number {
  return Math.floor(effPower(s, 'shields') / TUNE.barsPerLayer);
}

/** Best active crew skill in a room (0 = unmanned). Downed and walking crew don't count. */
export function manning(s: ShipSim, sys: ShipSystemId): number {
  let best = 0;
  for (const c of s.crew) if (!c.down && c.room === sys && c.dest === sys && c.skill > best) best = c.skill;
  return best;
}

/** Chance a shot aimed at `def` misses. */
export function evasion(def: ShipSim, att: ShipSim): number {
  const eng = effPower(def, 'engines');
  if (eng <= 0) return 0;
  const man = manning(def, 'engines');
  let e = eng * TUNE.evadePerBar + (man > 0 ? TUNE.evadeManned + (man - 1) * 0.02 : 0);
  const sens = effPower(att, 'sensors');
  e -= sens * TUNE.aimPerSensor;
  // a manned, powered sensor room sharpens the attacker's aim a little more (crew station bonus)
  if (sens > 0 && manning(att, 'sensors') > 0) e -= TUNE.aimManned;
  return Math.max(0, Math.min(TUNE.evadeCap, e));
}

/**
 * Crew station bonuses (`state.ship.crew[].station`, src/systems/upgrades/crew.ts STATION_BONUS) as numbers for the
 * HUD and tests: what manning each room adds right now (0 / 1 when unmanned or unpowered).
 */
export function stationBonus(s: ShipSim, sys: ShipSystemId): { manned: number; label: string; value: number } {
  const m = manning(s, sys);
  switch (sys) {
    case 'shields': return { manned: m, label: 'shield recharge', value: m > 0 ? 1.15 + 0.1 * (m - 1) : 1 };
    case 'weapons': return { manned: m, label: 'weapon charge', value: m > 0 ? 1.1 + 0.05 * (m - 1) : 1 };
    case 'engines': return { manned: m, label: 'evasion', value: m > 0 && effPower(s, 'engines') > 0 ? TUNE.evadeManned + (m - 1) * 0.02 : 0 };
    case 'sensors': return { manned: m, label: 'aim', value: m > 0 && effPower(s, 'sensors') > 0 ? TUNE.aimManned : 0 };
    case 'bay': return { manned: m, label: 'healing', value: m > 0 ? TUNE.bayManned : 1 };
  }
}

export function other(b: Battle, side: Side): ShipSim {
  return side === 'player' ? b.enemy : b.player;
}

export function ship(b: Battle, side: Side): ShipSim {
  return side === 'player' ? b.player : b.enemy;
}

export function weaponReady(w: WeaponSim): boolean {
  return w.powered && w.charge >= w.def.charge;
}

export function canFlee(b: Battle): boolean {
  return !b.result && !b.fleeJammed && b.player.flee >= 1 && effPower(b.player, 'engines') > 0;
}

// ───────────────────────────── construction ─────────────────────────────
function room(sys: ShipSystemId, level: number, power = 0, damage = 0): RoomSim {
  const lv = Math.max(0, Math.round(level));
  const dmg = Math.max(0, Math.min(lv, Math.round(damage)));
  return { sys, level: lv, power: Math.max(0, Math.min(lv - dmg, Math.round(power))), damage: dmg, repair: 0, ion: 0, ionBars: 0 };
}

function weaponsOf(ids: readonly string[]): WeaponSim[] {
  return ids.slice(0, 4).map((id) => ({ id, def: weaponDef(id), charge: 0, powered: false, target: null, auto: false }));
}

const PLAYER_HOME: Readonly<Record<Exclude<CrewKind, 'crew'>, ShipSystemId>> = {
  player: 'weapons', robot: 'shields', partner: 'engines', partner_robot: 'sensors',
};

function robotSprite(role: Role | null): string {
  return role ? `robot_${role}` : 'robot_engineer';
}

/**
 * Crew for the player ship: you, your robot, your partner and their robot (if assigned), and every rescued robot.
 * Squad and off-duty robots have no station; they lend a hand in a room for this fight only.
 */
export function playerCrew(state: GameState): CrewSim[] {
  const list: CrewSim[] = [];
  const add = (id: string, name: string, kind: CrewKind, role: Role | null, sprite: string, skill: number, home: ShipSystemId, hp = 100) => {
    list.push({ id, name, kind, role, sprite, skill: Math.max(1, Math.min(3, Math.round(skill))), hp, hpMax: 100, room: home, dest: home, walk: 0, home, down: false });
  };
  const p = state.player;
  add('player', (p && p.name) || 'You', 'player', p?.role ?? null, 'player', 2, PLAYER_HOME.player);
  const r = state.robot;
  add('robot', (r && r.name) || 'Robot', 'robot', r?.role ?? null, robotSprite(r?.role ?? null), r && r.level >= 6 ? 3 : r && r.level >= 3 ? 2 : 1, PLAYER_HOME.robot);
  const pt = state.partner;
  if (pt && pt.assigned) {
    add('partner', pt.name || 'Partner', 'partner', pt.role, 'partner', 2, PLAYER_HOME.partner);
    add('partner_robot', pt.robotName || 'Partner robot', 'partner_robot', pt.role, robotSprite(pt.role), 1, PLAYER_HOME.partner_robot);
  }
  const crew = state.ship?.crew ?? [];
  const fallback: ShipSystemId[] = ['bay', 'engines', 'sensors', 'shields', 'weapons'];
  crew.forEach((c, i) => {
    const home = c.station ?? fallback[i % fallback.length];
    add(c.id, c.name, 'crew', null, c.sprite, c.skill, home, Math.max(1, Math.min(100, c.hp ?? 100)));
  });
  return list;
}

export function createPlayerShip(state: GameState): ShipSim {
  const s = state.ship;
  const rooms = {} as Record<ShipSystemId, RoomSim>;
  for (const k of SHIP_SYSTEMS) {
    const src = s.systems?.[k] ?? { level: 0, power: 0, damage: 0 };
    rooms[k] = room(k, src.level, src.power, src.damage);
  }
  const ship: ShipSim = {
    side: 'player', classId: 'player', name: s.name || 'Galactic Cruiser', faction: 'player', sprite: 'ship_player',
    hull: Math.max(1, Math.min(s.hullMax, s.hull)), hullMax: Math.max(1, s.hullMax), reactor: Math.max(0, s.reactor),
    rooms, weapons: weaponsOf(s.weapons ?? []), crew: playerCrew(state),
    shields: 0, shieldT: 0, flee: 0, escaping: false, automated: false, chargeMul: 1, selfRepair: 0,
  };
  // the saved split may exceed the reactor (upgrades changed): trim from the bottom of the list
  for (const k of [...SHIP_SYSTEMS].reverse()) {
    const over = reactorUsed(ship) - ship.reactor;
    if (over <= 0) break;
    ship.rooms[k].power = Math.max(0, ship.rooms[k].power - over);
  }
  updateWeaponPower(ship);
  rememberPower(ship);
  ship.shields = maxLayers(ship);
  return ship;
}

export function createEnemyShip(classId: string): ShipSim {
  const def = shipClass(classId);
  const fac = FACTION[def.faction];
  const rooms = {} as Record<ShipSystemId, RoomSim>;
  for (const k of SHIP_SYSTEMS) rooms[k] = room(k, def.systems[k] ?? 0);
  const crew: CrewSim[] = [];
  const homes: ShipSystemId[] = ['weapons', 'shields', 'engines', 'sensors', 'bay'];
  for (let i = 0; i < def.crew; i++) {
    const home = homes[i % homes.length];
    crew.push({ id: `e${i}`, name: `${fac.label} ${i + 1}`, kind: 'crew', role: null, sprite: '', skill: 1, hp: 100, hpMax: 100, room: home, dest: home, walk: 0, home, down: false });
  }
  const ship: ShipSim = {
    side: 'enemy', classId: def.id, name: def.name, faction: def.faction, sprite: def.sprite,
    hull: def.hull, hullMax: def.hull, reactor: def.reactor, rooms, weapons: weaponsOf(def.weapons), crew,
    shields: 0, shieldT: 0, flee: 0, escaping: false, automated: def.crew === 0, chargeMul: fac.chargeMul, selfRepair: fac.selfRepair,
  };
  // arrive powered up with shields raised (the AI re-plans on its first think)
  for (const k of ['shields', 'weapons', 'engines', 'sensors', 'bay'] as ShipSystemId[]) {
    let want = rooms[k].level;
    if (k === 'weapons') want = Math.min(want, ship.weapons.reduce((n, w) => n + w.def.power, 0));
    setPower(ship, k, want);
  }
  ship.shields = maxLayers(ship);
  return ship;
}

export function createBattle(state: GameState, enemy: string, seed: number): Battle {
  const player = createPlayerShip(state);
  const en = createEnemyShip(enemy);
  const def = shipClass(enemy);
  // enemies arrive with their guns partly spun up
  const pre = new SimRng(seed ^ 0x0a11ce);
  for (const w of en.weapons) w.charge = w.def.charge * (0.2 + pre.next() * 0.25);
  const b: Battle = {
    seed, rng: new SimRng(seed ^ 0x5eedc0de), t: 0, player, enemy: en, shots: [], nextShot: 1, events: [],
    result: null, escaped: false, fleeJammed: FACTION[def.faction].jamsFlee, aiT: 0,
  };
  return b;
}

// ───────────────────────────── orders (player and AI) ─────────────────────────────

/** Set a system's power (clamped to capacity and reactor). Returns the new power. */
export function setPower(s: ShipSim, sys: ShipSystemId, n: number): number {
  const r = s.rooms[sys];
  const cap = capacity(r);
  const free = reactorFree(s) + r.power;
  r.power = Math.max(0, Math.min(cap, free, Math.round(n)));
  if (sys === 'weapons') updateWeaponPower(s);
  if (sys === 'shields') s.shields = Math.min(s.shields, maxLayers(s));
  return r.power;
}

export function addPower(s: ShipSim, sys: ShipSystemId, delta: number): number {
  return setPower(s, sys, s.rooms[sys].power + delta);
}

/** Weapons draw power in slot order from the weapons system budget. */
export function updateWeaponPower(s: ShipSim): void {
  let budget = effPower(s, 'weapons');
  for (const w of s.weapons) {
    if (budget >= w.def.power) {
      w.powered = true;
      budget -= w.def.power;
    } else w.powered = false;
  }
}

export function setTarget(s: ShipSim, weapon: number, target: ShipSystemId | null): void {
  const w = s.weapons[weapon];
  if (w) w.target = target;
}

export function setAuto(s: ShipSim, on: boolean): void {
  for (const w of s.weapons) w.auto = on;
}

/** Send a crew member to a room (they walk there). */
export function assignCrew(s: ShipSim, crewId: string, sys: ShipSystemId): boolean {
  const c = s.crew.find((x) => x.id === crewId);
  if (!c || c.down) return false;
  c.home = sys;
  if (c.dest !== sys) {
    c.dest = sys;
    c.walk = c.room === sys ? 0 : TUNE.walkTime;
  }
  return true;
}

/** Player jumps away (only when the drive is charged). */
export function flee(b: Battle): boolean {
  if (!canFlee(b)) return false;
  end(b, 'flee', false);
  return true;
}

export function end(b: Battle, result: BattleResult, escaped: boolean): void {
  if (b.result) return;
  b.result = result;
  b.escaped = escaped;
  b.shots.length = 0;
  b.events.push({ type: 'end', result, escaped });
}

// ───────────────────────────── step ─────────────────────────────

/** Advance the fight by dt seconds (AI for the enemy runs here; the player side only acts on orders). */
export function step(b: Battle, dt: number, ai: (b: Battle, side: Side, dt: number) => void): void {
  if (b.result) return;
  b.t += dt;
  ai(b, 'enemy', dt);
  for (const s of [b.player, b.enemy]) tickShip(b, s, dt);
  tickShots(b, dt);
  if (b.enemy.hull <= 0) end(b, 'win', false);
  else if (b.player.hull <= 0) end(b, 'lose', false);
  else if (b.enemy.escaping && b.enemy.flee >= 1) end(b, 'win', true);
}

function tickShip(b: Battle, s: ShipSim, dt: number): void {
  const foe = other(b, s.side);
  // ion decay
  for (const k of SHIP_SYSTEMS) {
    const r = s.rooms[k];
    if (r.ion > 0) {
      r.ion -= dt;
      if (r.ion <= 0) {
        r.ion = 0;
        r.ionBars = 0;
        if (k === 'weapons') updateWeaponPower(s);
      }
    }
  }
  // shields
  const ml = maxLayers(s);
  if (s.shields > ml) s.shields = ml;
  if (s.shields < ml) {
    const man = manning(s, 'shields');
    const rate = (1 / TUNE.shieldRecharge) * (man > 0 ? 1.15 + 0.1 * (man - 1) : 1);
    s.shieldT += dt * rate;
    if (s.shieldT >= 1) {
      s.shieldT = 0;
      s.shields++;
    }
  } else s.shieldT = 0;
  // weapons
  updateWeaponPower(s);
  const wm = manning(s, 'weapons');
  const chargeMul = s.chargeMul * (wm > 0 ? 1.1 + 0.05 * (wm - 1) : 1);
  s.weapons.forEach((w, i) => {
    if (!w.powered) {
      w.charge = Math.max(0, w.charge - dt * 1.5);
      return;
    }
    if (w.charge < w.def.charge) w.charge = Math.min(w.def.charge, w.charge + dt * chargeMul);
    if (w.charge >= w.def.charge && w.target && foe.hull > 0) fire(b, s, i);
  });
  // jump drive
  const eng = effPower(s, 'engines');
  if (s.side === 'player') {
    if (!b.fleeJammed && s.flee < 1 && eng > 0) {
      s.flee = Math.min(1, s.flee + dt * eng * TUNE.fleePerBar * (manning(s, 'engines') > 0 ? 1.25 : 1));
      if (s.flee >= 1) b.events.push({ type: 'flee_ready', side: 'player' });
    }
  } else if (s.escaping && eng > 0) s.flee = Math.min(1, s.flee + dt * eng * TUNE.enemyFleePerBar);
  // crew: walking, repairs, healing
  tickCrew(b, s, dt);
  // automated self-repair (and bay repair drones at 2+ bars; a manned Bay starts them at 1 bar)
  const bayBars = effPower(s, 'bay');
  const drones = bayBars >= 2 || (bayBars >= 1 && manning(s, 'bay') > 0) ? 0.05 : 0;
  const auto = (s.automated ? s.selfRepair : 0) + drones;
  if (auto > 0) {
    const r = REPAIR_ORDER.map((k) => s.rooms[k]).find((x) => x.damage > 0);
    if (r) repairRoom(b, s, r, auto * dt);
  }
}

const REPAIR_ORDER: readonly ShipSystemId[] = ['weapons', 'shields', 'engines', 'sensors', 'bay'];

function repairRoom(b: Battle, s: ShipSim, r: RoomSim, amount: number): void {
  if (r.damage <= 0) return;
  r.repair += amount;
  if (r.repair >= 1) {
    r.repair = 0;
    r.damage--;
    b.events.push({ type: 'repaired', side: s.side, room: r.sys });
    if (s.side === 'enemy' || s.automated) autoRepower(s, r.sys);
  }
}

/** After a repair, put back the power a system lost (the AI also does this; players do it by hand or via autoRepower). */
export function autoRepower(s: ShipSim, sys: ShipSystemId): void {
  const r = s.rooms[sys];
  const want = capacity(r);
  if (r.power < want) setPower(s, sys, want);
}

function crewRepairMul(c: CrewSim, sys: ShipSystemId): number {
  let m = c.skill;
  if (c.role === 'engineer') m *= 1.4;
  if (c.kind === 'robot' || c.kind === 'partner_robot') m *= 1.15;
  if (sys === 'weapons' && c.role === 'military') m *= 1.2;
  if (sys === 'sensors' && c.role === 'scientist') m *= 1.2;
  if (sys === 'engines' && c.role === 'scout') m *= 1.2;
  return m;
}

function tickCrew(b: Battle, s: ShipSim, dt: number): void {
  // a manned Bay heals faster (crew station bonus)
  const bay = effPower(s, 'bay') * (manning(s, 'bay') > 0 ? TUNE.bayManned : 1);
  for (const c of s.crew) {
    if (c.dest !== c.room) {
      c.walk -= dt;
      if (c.walk <= 0) {
        c.walk = 0;
        c.room = c.dest;
      }
    }
    // healing
    const heal = TUNE.regen + (c.room === 'bay' && c.dest === 'bay' ? bay * TUNE.bayHeal : 0);
    c.hp = Math.min(c.hpMax, c.hp + heal * dt);
    if (c.down && c.hp >= c.hpMax * 0.6) {
      c.down = false;
      if (c.home !== c.room) {
        c.dest = c.home;
        c.walk = TUNE.walkTime;
      }
    }
  }
  // repairs: each active crew member in a damaged room adds progress
  for (const k of SHIP_SYSTEMS) {
    const r = s.rooms[k];
    if (r.damage <= 0) continue;
    let rate = 0;
    for (const c of s.crew) if (!c.down && c.room === k && c.dest === k) rate += TUNE.repairRate * crewRepairMul(c, k);
    if (rate > 0) {
      const before = r.damage;
      repairRoom(b, s, r, rate * dt);
      // player crew put power back automatically after their own repair if the reactor has room
      if (s.side === 'player' && r.damage < before) restorePlayerPower(s, k);
    }
  }
}

/** Remember what the player had powered so repairs restore it. */
function restorePlayerPower(s: ShipSim, sys: ShipSystemId): void {
  const r = s.rooms[sys];
  const want = r.wantPower ?? 0;
  if (want > r.power) setPower(s, sys, want);
}

/** Record the player's intended split (call after any manual power change). */
export function rememberPower(s: ShipSim): void {
  for (const k of SHIP_SYSTEMS) s.rooms[k].wantPower = s.rooms[k].power;
}

// ───────────────────────────── firing and impacts ─────────────────────────────

function fire(b: Battle, s: ShipSim, wi: number): void {
  const w = s.weapons[wi];
  const foe = other(b, s.side);
  const ex = weaponExtra(w.id);
  const target = w.target!;
  const ev = evasion(foe, s);
  const beam = w.def.kind === 'beam';
  for (let i = 0; i < w.def.shots; i++) {
    let tgt = target;
    let hitChance = 1 - ev;
    if (ex.scatter) {
      tgt = b.rng.chance(0.5) ? target : b.rng.pick(ROOM_ORDER);
      hitChance *= 0.85;
    }
    const shot: Shot = {
      id: b.nextShot++, from: s.side, weapon: wi, weaponId: w.id, kind: w.def.kind, damage: w.def.damage, ion: w.def.ionDamage ?? 0,
      pierce: w.def.pierce ?? 0, target: tgt, delay: i * TUNE.volleyGap, t: 0, dur: ex.flight, hit: beam ? true : b.rng.chance(hitChance),
      beam, sweep: ex.sweep ?? 1, launched: false,
    };
    b.shots.push(shot);
  }
  b.events.push({ type: 'fire', side: s.side, weapon: wi, weaponId: w.id, kind: w.def.kind, shot: b.nextShot - 1 });
  w.charge = 0;
  if (!w.auto) w.target = null;
}

function tickShots(b: Battle, dt: number): void {
  for (let i = b.shots.length - 1; i >= 0; i--) {
    const sh = b.shots[i];
    if (sh.delay > 0) {
      sh.delay -= dt;
      if (sh.delay > 0) continue;
    }
    if (!sh.launched) {
      sh.launched = true;
      b.events.push({ type: 'launch', side: sh.from, shot: sh.id, kind: sh.kind, weaponId: sh.weaponId });
    }
    sh.t += dt;
    if (sh.t < sh.dur) continue;
    b.shots.splice(i, 1);
    impact(b, sh);
    if (b.result) return;
  }
}

function impact(b: Battle, sh: Shot): void {
  const def = sh.from === 'player' ? b.enemy : b.player;
  if (!sh.hit) {
    b.events.push({ type: 'miss', side: def.side, shot: sh.id });
    return;
  }
  if (sh.beam) {
    const blunt = def.shields;
    const dmg = Math.max(0, sh.damage - blunt);
    if (dmg <= 0 && sh.ion <= 0) {
      b.events.push({ type: 'shield', side: def.side, shot: sh.id, layers: def.shields });
      return;
    }
    const idx = ROOM_ORDER.indexOf(sh.target);
    for (let n = 0; n < sh.sweep; n++) {
      const sys = ROOM_ORDER[(idx + n) % ROOM_ORDER.length];
      if (dmg > 0) damageRoom(b, def, sys, dmg, sh);
      if (sh.ion > 0 && def.shields === 0) ionize(b, def, sys, sh.ion);
    }
    if (blunt > 0 && dmg > 0) b.events.push({ type: 'shield', side: def.side, shot: sh.id, layers: def.shields });
    return;
  }
  const layers = def.shields;
  if (layers > 0 && sh.pierce < layers) {
    def.shields--;
    def.shieldT = 0;
    if (sh.ion > 0) ionize(b, def, 'shields', sh.ion);
    b.events.push({ type: 'shield', side: def.side, shot: sh.id, layers: def.shields });
    return;
  }
  if (sh.ion > 0) ionize(b, def, sh.target, sh.ion);
  if (sh.damage > 0) damageRoom(b, def, sh.target, sh.damage, sh);
}

function ionize(b: Battle, s: ShipSim, sys: ShipSystemId, amount: number): void {
  const r = s.rooms[sys];
  r.ion = Math.max(r.ion, 0) + TUNE.ionSeconds * amount;
  r.ionBars = Math.min(r.level, r.ionBars + amount);
  if (sys === 'weapons') updateWeaponPower(s);
  if (sys === 'shields') s.shields = Math.min(s.shields, maxLayers(s));
  b.events.push({ type: 'ion', side: s.side, room: sys });
}

function damageRoom(b: Battle, s: ShipSim, sys: ShipSystemId, dmg: number, sh: Shot): void {
  s.hull = Math.max(0, s.hull - dmg);
  const r = s.rooms[sys];
  const wasUp = capacity(r) > 0;
  if (r.level > 0) {
    r.damage = Math.min(r.level, r.damage + dmg);
    r.repair = 0;
    if (r.power > capacity(r)) r.power = capacity(r);
  }
  if (sys === 'weapons') updateWeaponPower(s);
  if (sys === 'shields') s.shields = Math.min(s.shields, maxLayers(s));
  for (const c of s.crew) {
    if (c.room !== sys || c.down) continue;
    c.hp -= TUNE.crewHitDamage * dmg;
    if (c.hp <= 0) {
      c.hp = 0;
      c.down = true;
      c.dest = 'bay';
      c.walk = c.room === 'bay' ? 0 : TUNE.walkTime * 1.5;
      b.events.push({ type: 'crew_down', side: s.side, crew: c.id });
    }
  }
  b.events.push({ type: 'hit', side: s.side, room: sys, damage: dmg, shot: sh.id, kind: sh.kind });
  if (wasUp && r.level > 0 && capacity(r) === 0) b.events.push({ type: 'system_down', side: s.side, room: sys });
}
