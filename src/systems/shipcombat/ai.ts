// Ship AI: power allocation, targeting and crew orders by faction personality. The enemy always runs it; the
// player's ship runs it only in headless simulate() (the "autopilot", a reasonable but not optimal player).

import type { ShipClassDef } from '../../contracts/gameplay';
import type { ShipSystemId } from '../../contracts/state';
import { SHIP_SYSTEMS } from '../../contracts/state';
import { FACTION } from './data';
import {
  type Battle, type CrewSim, type ShipSim, type Side, capacity, maxLayers, other, setPower, ship, updateWeaponPower,
} from './sim';

export interface Personality {
  /** Power is filled in this order. */
  power: ShipSystemId[];
  /** Target weights for lasers/missiles. */
  targets: Partial<Record<ShipSystemId, number>>;
  /** Re-think period, seconds. */
  think: number;
}

export const PERSONALITY: Readonly<Record<ShipClassDef['faction'] | 'player', Personality>> = {
  // Hushed machines: blunt, even-handed — they silence what shoots at them.
  hushed: { power: ['weapons', 'shields', 'engines', 'sensors', 'bay'], targets: { weapons: 3, shields: 3, engines: 1, sensors: 1, bay: 1 }, think: 1.2 },
  // Raiders want you disarmed and slow so they can strip you.
  raider: { power: ['weapons', 'shields', 'engines', 'sensors', 'bay'], targets: { weapons: 4, engines: 3, shields: 2, bay: 1, sensors: 1 }, think: 0.8 },
  // Seeders protect: they blind first, then disarm.
  seeder: { power: ['shields', 'weapons', 'engines', 'sensors', 'bay'], targets: { shields: 4, sensors: 2, weapons: 3, engines: 1 }, think: 0.8 },
  // The Warden is methodical: shields, then weapons, then your way out.
  warden: { power: ['shields', 'weapons', 'engines', 'sensors', 'bay'], targets: { shields: 4, weapons: 4, engines: 2, bay: 1 }, think: 0.6 },
  // Autopilot (balance tests): shields first, then guns.
  player: { power: ['shields', 'weapons', 'engines', 'sensors', 'bay'], targets: { shields: 5, weapons: 3, engines: 1 }, think: 0.5 },
};

interface AiMemory {
  t: number;
  lastCharge: number[];
  /** Chosen target per weapon (applied when the gun may fire). */
  aim: (ShipSystemId | null)[];
  hold: number[];
}
const memories = new WeakMap<ShipSim, AiMemory>();

function memo(s: ShipSim): AiMemory {
  let m = memories.get(s);
  if (!m) {
    m = { t: 0, lastCharge: s.weapons.map(() => 0), aim: s.weapons.map(() => null), hold: s.weapons.map(() => 0) };
    memories.set(s, m);
  }
  return m;
}

/** Run the AI for one side (power, targets, crew, raider escape). */
export function runAi(b: Battle, side: Side, dt: number): void {
  const s = ship(b, side);
  const foe = other(b, side);
  const pers = PERSONALITY[s.faction];
  const m = memo(s);
  m.t -= dt;
  // raiders spool their drive when beaten
  if (s.faction !== 'player' && !s.escaping) {
    const fac = FACTION[s.faction];
    if (fac.fleeBelow > 0 && s.hull / s.hullMax <= fac.fleeBelow && s.rooms.engines.level > 0) {
      s.escaping = true;
      b.events.push({ type: 'enemy_escaping' });
      m.t = 0;
    }
  }
  if (m.t <= 0) {
    m.t = pers.think;
    allocatePower(s, s.escaping ? ['engines', 'shields', 'weapons', 'sensors', 'bay'] : pers.power);
    crewOrders(s);
  }
  // targeting: pick a fresh target after each volley (and whenever none is set)
  s.weapons.forEach((w, i) => {
    w.auto = true;
    const fired = w.charge < m.lastCharge[i] - 0.01;
    if (!m.aim[i] || fired || (m.aim[i] && capacity(foe.rooms[m.aim[i]!]) === 0 && foe.rooms[m.aim[i]!].level > 0 && b.rng.chance(dt * 0.5))) {
      m.aim[i] = pickTarget(b, s, foe, i, pers);
    }
    // volley sync: a charged gun waits (briefly) for a partner that is almost ready, so shots land together
    const ready = w.powered && w.charge >= w.def.charge - 0.1;
    const partnerClose = s.weapons.some((o, j) => j !== i && o.powered && o.charge < o.def.charge && o.def.charge - o.charge < 1.5 && o.def.charge - o.charge > 0.1);
    m.hold[i] = ready && partnerClose ? m.hold[i] + dt : 0;
    w.target = ready && partnerClose && m.hold[i] < 2 ? null : m.aim[i] ?? null;
    m.lastCharge[i] = w.charge;
  });
}

function allocatePower(s: ShipSim, order: ShipSystemId[]): void {
  for (const k of SHIP_SYSTEMS) s.rooms[k].power = 0;
  for (const k of order) {
    const r = s.rooms[k];
    if (r.level <= 0) continue;
    let want = capacity(r);
    if (k === 'weapons') {
      let need = 0;
      for (const w of s.weapons) need += w.def.power;
      want = Math.min(want, need);
    }
    setPower(s, k, want);
  }
  updateWeaponPower(s);
}

function pickTarget(b: Battle, s: ShipSim, foe: ShipSim, wi: number, pers: Personality): ShipSystemId {
  const w = s.weapons[wi];
  const has = (k: ShipSystemId) => foe.rooms[k].level > 0;
  if (w.def.kind === 'ion') return has('shields') && maxLayers(foe) > 0 ? 'shields' : has('weapons') ? 'weapons' : 'shields';
  // autopilot: stop a fleeing ship's engines, otherwise knock the shields room out first
  if (s.side === 'player') {
    if (foe.escaping && has('engines') && capacity(foe.rooms.engines) > 0) return 'engines';
    if (has('shields') && capacity(foe.rooms.shields) > 0 && maxLayers(foe) > 0) return 'shields';
    if (has('weapons') && capacity(foe.rooms.weapons) > 0) return 'weapons';
  }
  const items: [ShipSystemId, number][] = [];
  for (const k of SHIP_SYSTEMS) {
    if (!has(k)) continue;
    let wt = pers.targets[k] ?? 0.5;
    if (capacity(foe.rooms[k]) === 0) wt *= 0.25;
    items.push([k, wt]);
  }
  return b.rng.weighted(items) ?? 'weapons';
}

const REPAIR_PRIORITY: ShipSystemId[] = ['shields', 'weapons', 'engines', 'bay', 'sensors'];

/** Send idle crew to damaged rooms; send them back home when everything is fixed. */
export function crewOrders(s: ShipSim): void {
  const active = s.crew.filter((c) => !c.down);
  if (!active.length) return;
  const busy = new Set<string>();
  for (const k of REPAIR_PRIORITY) {
    const r = s.rooms[k];
    if (r.damage <= 0) continue;
    if (active.some((c) => c.dest === k)) {
      for (const c of active) if (c.dest === k) busy.add(c.id);
      continue;
    }
    const free = active.filter((c) => !busy.has(c.id) && !(s.rooms[c.dest].damage > 0));
    const pick = free.sort((a, b2) => (a.room === k ? -1 : 0) - (b2.room === k ? -1 : 0))[0] as CrewSim | undefined;
    if (!pick) break;
    goTemp(pick, k);
    busy.add(pick.id);
  }
  for (const c of active) {
    if (busy.has(c.id)) continue;
    if (c.dest !== c.home && s.rooms[c.dest].damage <= 0) goTemp(c, c.home);
  }
}

/** Walk somewhere without changing the crew member's home station. */
function goTemp(c: CrewSim, sys: ShipSystemId): void {
  if (c.dest === sys) return;
  c.dest = sys;
  c.walk = c.room === sys ? 0 : 1.2;
}

/** Player ship autopilot for headless runs. */
export function autopilot(b: Battle, dt: number): void {
  runAi(b, 'player', dt);
}
