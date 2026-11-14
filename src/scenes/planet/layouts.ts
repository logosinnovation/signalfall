// Planet layouts for the mission scene: the cached galaxy world, the generated layout (cached per world and role),
// and the authored variants: Halcyon (world 1: the tutorial, with a second gate that only Juno can open for the
// player's role) and the five Lighthouses (2..6: a lighthouse tower beside the relay, a keeper's spot by the pad).
// Everything here is pure data work on top of planetgen; the scene adds the actors and scripts.

import { ABILITIES, GATE_SOLUTIONS, type GateType, type WorldInfo } from '../../contracts/gameplay';
import { PARTNER_ROLE, type Role } from '../../contracts/state';
import type { PropDef } from '../../engine';
import { getWorld, LIGHTHOUSES, WORLD } from '../../systems/galaxy';
import { generatePlanet, registerAuthoredLayout, validatePlanet, type PlanetLayout } from '../../systems/planetgen';

/** Galaxy world by index (cached by the galaxy system). Falls back to Halcyon for a bad index. */
export function worldInfo(index: number): WorldInfo {
  return getWorld(index) ?? getWorld(WORLD.HALCYON)!;
}

/** True when `type` is a gate the partner can open but the player's own role cannot (level 1). */
function partnerOnly(type: GateType, role: Role): boolean {
  const own = GATE_SOLUTIONS[type][role];
  const theirs = GATE_SOLUTIONS[type][PARTNER_ROLE[role]];
  const lvl1 = (id: string | undefined): boolean => !!id && (ABILITIES.find((a) => a.id === id)?.unlockLevel ?? 99) <= 1;
  return !lvl1(own) && lvl1(theirs) && !ABILITIES.some((a) => a.role === role && a.solves.includes(type) && a.unlockLevel <= 1);
}

/** Halcyon's second (tutorial) gate per role: one only Juno can open (Partner Assist). */
export const HALCYON_ASSIST_GATE: Readonly<Record<Role, GateType>> = {
  engineer: 'dark',      // Juno the Scout: Recon
  scout: 'power',        // Juno the Engineer: Patch
  scientist: 'door',     // Juno the Military Contractor: Breach Charge
  military: 'water',     // Juno the Scientist: Weather (freeze)
};

/** The role the layouts are being built for (the authored functions read it; the scene sets it before generating). */
let buildRole: Role = 'engineer';

const cache = new Map<string, PlanetLayout>();

/** Layout for a world and player role (cached). Uses the authored variants registered by registerLayouts(). */
export function layoutFor(index: number, role: Role | null): PlanetLayout {
  const r: Role = role ?? 'engineer';
  const key = `${index}:${r}`;
  const hit = cache.get(key);
  if (hit) return hit;
  buildRole = r;
  const layout = generatePlanet(worldInfo(index));
  cache.set(key, layout);
  return layout;
}

// ───────────────────────────── Halcyon ─────────────────────────────

function halcyonLayout(world: WorldInfo): PlanetLayout {
  const role = buildRole;
  let second = HALCYON_ASSIST_GATE[role];
  if (!partnerOnly(second, role)) {
    // never expected (the table is checked by the planet tests), but keep a valid fallback
    second = (['dark', 'power', 'door', 'water', 'hazard', 'rubble', 'storm', 'chasm'] as GateType[]).find((t) => t !== 'chasm' && partnerOnly(t, role)) ?? 'rubble';
  }
  const w: WorldInfo = { ...world, gates: ['chasm', second] };
  const l = generatePlanet(w, { authored: false });
  l.name = world.name;
  l.map.id = 'planet_1';
  // Halcyon is a gentle tutorial: a single small hushed group by the ridge, wildlife left alone.
  l.enemies = roadFight(l, trimEnemies(l, 4));
  // keep the tutorial readable: only the dark/storm zone behind its own gate (no ambient shadow over the road fight)
  l.zones = l.zones.filter((z) => !z.ambient);
  // the colony's pride: lanterns along the landing pad approach
  l.map.props = [...(l.map.props ?? []), ...padFlowers(l)];
  return l;
}

/** Keep at most `max` hostiles (relay guards first, then nests), drop patrols far from the path. */
function trimEnemies(l: PlanetLayout, max: number): PlanetLayout['enemies'] {
  const order = (g: string): number => (g === 'relay' ? 0 : g.startsWith('nest') ? 1 : g.startsWith('guard') ? 2 : 3);
  return [...l.enemies].filter((e) => !e.group.startsWith('herd')).sort((a, b) => order(a.group) - order(b.group)).slice(0, max);
}

/**
 * The tutorial fight sits on the ridge road: two of the nest crawlers move onto the critical path between the
 * second gate and the relay (about two thirds of the way), so every player meets a small hushed group in the open
 * before the climax. The relay guard and one nest crawler stay where they were.
 */
function roadFight(l: PlanetLayout, enemies: PlanetLayout['enemies']): PlanetLayout['enemies'] {
  const g1 = l.gates[1];
  if (!g1 || l.path.length < 6) return enemies;
  let from = 0, bd = Infinity;
  l.path.forEach((p, i) => {
    const d = Math.hypot(p.x - g1.far.x, p.z - g1.far.z);
    if (d < bd) {
      bd = d;
      from = i;
    }
  });
  const R = l.relay.interact;
  const open = (x: number, z: number): boolean => {
    const ch = l.map.tiles[Math.floor(z)]?.[Math.floor(x)];
    return ch === '.' || ch === ',' || ch === ':' || ch === '*';
  };
  const idx = Math.min(l.path.length - 1, from + Math.round((l.path.length - 1 - from) * 0.62));
  const c = l.path[idx]!;
  if (Math.hypot(c.x - R.x, c.z - R.z) < 7) return enemies;
  const spots = ([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]] as const)
    .map(([dx, dz]) => ({ x: c.x + dx, z: c.z + dz }))
    .filter((p) => open(p.x, p.z));
  const movers = enemies.filter((e) => e.group.startsWith('nest'));
  const out = enemies.slice();
  for (let i = 0; i < Math.min(2, movers.length, spots.length); i++) {
    const e = movers[i]!;
    const k = out.indexOf(e);
    out[k] = { ...e, x: spots[i]!.x, z: spots[i]!.z, group: 'guard_road' };
  }
  return out;
}

function padFlowers(l: PlanetLayout): PropDef[] {
  const out: PropDef[] = [];
  const { x, z } = l.landing;
  for (const [dx, dz] of [[-3.2, 2.6], [3.2, 2.6], [-3.4, -2.2], [3.4, -2.2]] as const) {
    const px = x + dx, pz = z + dz;
    const t = l.map.tiles[Math.floor(pz)]?.[Math.floor(px)];
    if (t === '.' || t === ',') out.push({ type: 'billboard', x: px, z: pz, sprite: 'prop_flowers' });
  }
  return out;
}

// ───────────────────────────── Lighthouses ─────────────────────────────

export interface KeeperDef {
  /** Beat key: lighthouseBeat(<key>, stage). */
  key: 'mireth' | 'kessler' | 'pyre' | 'verdance' | 'ashfall';
  name: string;
  /** Short name used by the HUD and labels. */
  short: string;
  look: { skin: 0 | 1 | 2 | 3; hairStyle: 'short' | 'buzz' | 'curly' | 'long' | 'bun' | 'ponytail' | 'mohawk' | 'bald' | 'braids' | 'afro'; hairColor: string; outfitColor: string; accentColor: string; build: 'average' | 'tall' | 'broad' | 'small'; accessory: 'none' | 'glasses' | 'beard' | 'headset' | 'cap' | 'visor' };
  portrait: string;
  voice: 'default' | 'low' | 'high';
  pitch: number;
  /** Lamp colour of the tower. */
  lamp: string;
}

export const KEEPERS: Readonly<Record<number, KeeperDef>> = {
  2: { key: 'mireth', name: 'Keeper Ione', short: 'Ione', portrait: 'p_crew_a', voice: 'high', pitch: 1.08, lamp: '#fff2c8',
    look: { skin: 2, hairStyle: 'braids', hairColor: '#e8e4dc', outfitColor: '#2f7d9e', accentColor: '#ffe2a8', build: 'small', accessory: 'none' } },
  3: { key: 'kessler', name: 'Hob Marrin', short: 'Hob', portrait: 'p_crew_c', voice: 'low', pitch: 0.86, lamp: '#c8f8ff',
    look: { skin: 1, hairStyle: 'buzz', hairColor: '#8d8a9c', outfitColor: '#5b6378', accentColor: '#c42a3c', build: 'broad', accessory: 'beard' } },
  4: { key: 'pyre', name: 'Dessa Orrin', short: 'Dessa', portrait: 'p_crew_b', voice: 'default', pitch: 1.0, lamp: '#ffb85c',
    look: { skin: 3, hairStyle: 'mohawk', hairColor: '#c4531e', outfitColor: '#3a3f55', accentColor: '#ff8a3d', build: 'tall', accessory: 'visor' } },
  5: { key: 'verdance', name: 'Bix Calloway', short: 'Bix', portrait: 'p_crew_a', voice: 'high', pitch: 1.18, lamp: '#a6e07a',
    look: { skin: 0, hairStyle: 'curly', hairColor: '#7a2e10', outfitColor: '#2f7d3a', accentColor: '#ff4fd8', build: 'small', accessory: 'cap' } },
  6: { key: 'ashfall', name: 'Sable Quint', short: 'Sable', portrait: 'p_crew_b', voice: 'low', pitch: 0.95, lamp: '#ffffff',
    look: { skin: 2, hairStyle: 'long', hairColor: '#141420', outfitColor: '#8a4b12', accentColor: '#d6dde9', build: 'tall', accessory: 'glasses' } },
};

/** Where the lighthouse tower stands beside the relay (an open floor tile next to it), or null. */
export function lighthouseSpot(l: PlanetLayout): { x: number; z: number } | null {
  const rx = Math.floor(l.relay.x), rz = Math.floor(l.relay.z);
  const open = (c: number, r: number): boolean => {
    const ch = l.map.tiles[r]?.[c];
    return ch === '.' || ch === ',' || ch === '*' || ch === 'r';
  };
  const clear = (x: number, z: number): boolean =>
    !l.path.some((p) => Math.abs(p.x - x) < 1.6 && Math.abs(p.z - z) < 1.6) &&
    !l.pois.some((p) => Math.hypot(p.x - x, p.z - z) < 1.8) &&
    !l.colonists.some((p) => Math.hypot(p.x - x, p.z - z) < 1.8);
  for (const [dc, dr] of [[-3, 0], [3, 0], [-3, -1], [3, -1], [-2, -2], [2, -2], [-4, 0], [4, 0], [-4, -1], [4, -1], [-3, 1], [3, 1], [-5, 0], [5, 0]] as const) {
    const c = rx + dc, r = rz + dr;
    const x = c + 0.5, z = r + 0.5;
    if (open(c, r) && open(c, r + 1) && Math.hypot(x - l.relay.interact.x, z - l.relay.interact.z) > 1.6 && clear(x, z)) return { x, z };
  }
  return null;
}

function lighthouseLayout(world: WorldInfo): PlanetLayout {
  const l = generatePlanet(world, { authored: false });
  const k = KEEPERS[world.index];
  const spot = lighthouseSpot(l);
  if (k && spot) {
    // the old Seeder-era tower: a pale shaft, a lamp room and a cap; the lamp lights when the relay is restored
    l.map.props = [
      ...(l.map.props ?? []),
      { type: 'cylinder', x: spot.x, z: spot.z, r: 0.62, h: 4.2, tex: '#d6dde9', top: '#a9b4c9', cap: 'flat', collide: true },
      { type: 'cylinder', x: spot.x, z: spot.z, r: 0.78, h: 0.22, y: 4.2, tex: '#5b6378', cap: 'flat', collide: false },
      { type: 'cylinder', x: spot.x, z: spot.z, r: 0.5, h: 0.8, y: 4.42, tex: '#1b2448', cap: 'cone', collide: false },
    ];
  }
  return l;
}

let registered = false;

/** Register the authored layouts with planetgen (Halcyon + the five Lighthouses). Idempotent. */
export function registerLayouts(): void {
  if (registered) return;
  registered = true;
  registerAuthoredLayout(WORLD.HALCYON, halcyonLayout);
  for (const i of LIGHTHOUSES) registerAuthoredLayout(i, lighthouseLayout);
}

/** Validate the authored layouts for every role (tools/tests; returns error strings). */
export function validateAuthored(): string[] {
  registerLayouts();
  const errs: string[] = [];
  for (const role of ['engineer', 'scout', 'scientist', 'military'] as Role[]) {
    for (const i of [WORLD.HALCYON, ...LIGHTHOUSES]) {
      cache.delete(`${i}:${role}`);
      const l = layoutFor(i, role);
      const v = validatePlanet(l);
      if (!v.ok) errs.push(`world ${i} (${role}): ${v.errors.slice(0, 3).join('; ')}`);
      if (i === WORLD.HALCYON) {
        const g = l.gates[1];
        if (!g || !partnerOnly(g.type, role)) errs.push(`halcyon (${role}): second gate is not partner-only (${g?.type})`);
        if (l.gates[0]?.type !== 'chasm') errs.push(`halcyon (${role}): first gate is not the chasm`);
      }
    }
  }
  return errs;
}
