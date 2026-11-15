// Boss balance scenarios (Lighthouse Guardians, the Warden, boarding), shared by tools/battle and tests/battle.
import type { EngagementSetup, RobotUnit } from '../../src/contracts/battle';
import { PARTNER_ROLE, type Role } from '../../src/contracts/state';
import { getGalaxy } from '../../src/systems/galaxy';
import {
  LIGHTHOUSE_GUARDIAN_LEVEL, allSpecies, boardingSetup, createUnit, lighthouseGuardianFor, simulateEngagement, wardenSetup, type BoardingSource,
} from '../../src/systems/battle';
import { hashSeed } from '../../src/systems/battle/rng';
import { squadAt } from './scenarios';

export const LIGHTHOUSES = [2, 3, 4, 5, 6] as const;

function fight(setup: EngagementSetup, squad: RobotUnit[], role: Role, seed: number, items: Record<string, number>): boolean {
  const out = simulateEngagement(setup, squad, 'greedy', seed, { role, partnerRole: PARTNER_ROLE[role], items, recruit: false });
  return out.result.outcome === 'win';
}

/** A squad of 3 at the Lighthouse Guardian's level + delta fights it (3 Biogel). */
export function lighthouseAt(role: Role, world: number, delta: number, seed: number): boolean | null {
  const w = getGalaxy()[world]!;
  const lvl = LIGHTHOUSE_GUARDIAN_LEVEL[world]! + delta;
  if (lvl < 1) return null;
  return fight(lighthouseGuardianFor(w), squadAt(role, lvl, seed), role, seed, { biogel: 3 });
}

/**
 * A squad that "plays well" for the finale: the starter plus two late rebooted mutants (tier 3-4 hushed) whose types
 * resist Signal (Kinetic or Cryo), the way a player who read the Warden's Index entry would build it.
 */
export function wardenSquad(role: Role, level: number, seed: number): RobotUnit[] {
  const pool = allSpecies().filter((s) => s.origin === 'hushed' && s.tier >= 3 && s.types.some((t) => t === 'kinetic' || t === 'cryo')
    && !s.types.some((t) => t === 'ion' || t === 'thermal'));
  const a = pool[seed % pool.length]!;
  const b = pool[(seed * 7 + 3) % pool.length]!;
  return [squadAt(role, level, seed)[0]!, createUnit(a.id, level, hashSeed('w1', seed), { uid: 'c1' }), createUnit(b.id, level, hashSeed('w2', seed), { uid: 'c2' })];
}

/** A squad of 3 at `level` fights all three Warden phases (4 Biogel, 2 Capacitors). `basic`: tier-0 crew instead. */
export function wardenAt(role: Role, level: number, seed: number, basic = false): boolean {
  const squad = basic ? squadAt(role, level, seed) : wardenSquad(role, level, seed);
  return fight(wardenSetup(seed), squad, role, seed, { biogel: 4, capacitor: 2 });
}

/** A squad of 3 at `level` repels boarders of that level (2 Biogel). */
export function boardingAt(role: Role, source: BoardingSource, level: number, seed: number): boolean {
  return fight(boardingSetup(source, level, seed), squadAt(role, level, seed), role, seed, { biogel: 2 });
}

/** Starting finale items (what a player who never bought anything still carries). */
export const WARDEN_ITEMS = { biogel: 3, capacitor: 2 } as const;

/** Every rebootable species (any origin and tier): what a player could have in the crew. */
export function rebootablePool(): string[] {
  return allSpecies().filter((s) => s.rebootable).map((s) => s.id);
}

/** A crew pair drawn from the rebootable pool (seeded by `pair`). */
export function randomPair(pair: number): [string, string] {
  const pool = rebootablePool();
  const a = hashSeed('wpair-a', pair) % pool.length;
  let b = hashSeed('wpair-b', pair) % pool.length;
  if (b === a) b = (b + 1) % pool.length;
  return [pool[a]!, pool[b]!];
}

/** Lead at `lead` + the pair at `crew` levels (each 45–50 by default, seeded) fight the Warden with the starting items. */
export function wardenPairAt(role: Role, pair: [string, string], seed: number, lead = 50, crew?: number): boolean {
  const lv = (k: number): number => crew ?? 45 + (hashSeed('wlv', k, seed) % 6);
  const squad = [squadAt(role, lead, seed)[0]!, createUnit(pair[0], lv(1), hashSeed('wp1', seed), { uid: 'c1' }),
    createUnit(pair[1], lv(2), hashSeed('wp2', seed), { uid: 'c2' })];
  return fight(wardenSetup(seed), squad, role, seed, { ...WARDEN_ITEMS });
}

/** The type-smart squad (wardenSquad) with the starting items. */
export function wardenSmartAt(role: Role, level: number, seed: number): boolean {
  return fight(wardenSetup(seed), wardenSquad(role, level, seed), role, seed, { ...WARDEN_ITEMS });
}

/** Every pair of base-form (tier 0) rebootable crew: the "common" pairs a player meets first. */
export function basePairs(): [string, string][] {
  const ids = allSpecies().filter((s) => s.rebootable && s.tier === 0).map((s) => s.id);
  const out: [string, string][] = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) out.push([ids[i]!, ids[j]!]);
  return out;
}
