// Balance scenarios shared by tools/battle/balance.ts and tests/battle/*.test.ts.
import { SECTOR_LEVELS, type EngagementSetup, type RobotUnit } from '../../src/contracts/battle';
import type { SectorId, WorldInfo } from '../../src/contracts/gameplay';
import { PARTNER_ROLE, ROLES, type Role } from '../../src/contracts/state';
import { getGalaxy } from '../../src/systems/galaxy';
import {
  createCompanion, createUnit, encountersFor, guardianFor, restoreUnit, simulateEngagement, statsOf, trainingSetup,
} from '../../src/systems/battle';
import { hashSeed } from '../../src/systems/battle/rng';

export { ROLES };
export const HALCYON_ITEMS = { biogel: 3, logic: 3 } as const;
/** Rest (sleep aboard the ship: full repair) after this many wild fights, and before every Guardian. */
export const REST_EVERY = 3;

/** The player heads back to the ship to sleep when the lead is below half integrity. */
export function needsRest(squad: RobotUnit[]): boolean {
  const lead = squad[0]!;
  return lead.integrity < statsOf(lead).integrity / 2;
}

export interface RouteResult {
  win: boolean;
  /** Where it failed ('wild 3', 'guardian') or 'done'. */
  at: string;
  lead: RobotUnit;
  squad: number;
  itemsLeft: Record<string, number>;
}

export function halcyon(): WorldInfo {
  return getGalaxy()[1]!;
}

export function starter(role: Role, level: number, seed: number): RobotUnit {
  return createCompanion(role, level);
}

/**
 * Halcyon route: a level-1 starter fights Halcyon's wild engagements in order (integrity persists; rebooted robots join
 * the squad, max 3), resting every REST_EVERY fights or when the lead is below half integrity, then rests and fights the level-6 Guardian. Any loss fails the route.
 */
export function halcyonRoute(role: Role, seed: number, assist = true): RouteResult {
  const world = halcyon();
  let squad: RobotUnit[] = [starter(role, 1, seed)];
  let items: Record<string, number> = { ...HALCYON_ITEMS };
  const fights = encountersFor(world, seed);
  const fight = (setup: EngagementSetup, i: number): boolean => {
    const out = simulateEngagement(setup, squad, 'greedy', hashSeed('route', seed, i), {
      role, partnerRole: assist ? PARTNER_ROLE[role] : null, items,
    });
    squad = out.state.player.map((f) => f.unit);
    items = { ...out.state.items };
    for (const u of out.result.rebooted) if (squad.length < 3) squad.push(u);
    return out.result.outcome === 'win';
  };
  for (let i = 0; i < fights.length; i++) {
    if (!fight(fights[i]!, i)) return { win: false, at: `wild ${i + 1}`, lead: squad[0]!, squad: squad.length, itemsLeft: items };
    if ((i + 1) % REST_EVERY === 0 || needsRest(squad)) squad.forEach(restoreUnit);
  }
  squad.forEach(restoreUnit);
  const ok = fight(guardianFor(world), 99);
  return { win: ok, at: ok ? 'done' : 'guardian', lead: squad[0]!, squad: squad.length, itemsLeft: items };
}

/** A representative non-special world of a sector (lowest index with difficulty 3 if any). */
export function sampleWorld(sector: SectorId, nth = 0): WorldInfo {
  const ws = getGalaxy().filter((w) => w.sector === sector && !w.special && !w.lighthouse);
  return ws[(nth * 7) % ws.length]!;
}

/** A squad of 3 at `level`: the role's starter plus two hushed crew. */
export function squadAt(role: Role, level: number, seed: number): RobotUnit[] {
  const crew = ['crawler', 'drone', 'sentinel', 'brute', 'swarmling'];
  return [
    starter(role, level, seed),
    createUnit(crew[seed % crew.length]!, level, hashSeed('c1', seed), { uid: 'c1' }),
    createUnit(crew[(seed + 2) % crew.length]!, level, hashSeed('c2', seed), { uid: 'c2' }),
  ];
}

export function midBand(sector: SectorId): number {
  const [a, b] = SECTOR_LEVELS[sector];
  return Math.round((a + b) / 2);
}

export function wildAtLevel(role: Role, sector: SectorId, seed: number): boolean {
  const w = sampleWorld(sector, seed % 5);
  const fights = encountersFor(w, seed);
  const setup = fights[seed % fights.length]!;
  const top = Math.max(...setup.enemies.map((e) => e.level));
  const out = simulateEngagement(setup, squadAt(role, top, seed), 'greedy', seed, {
    role, partnerRole: PARTNER_ROLE[role], items: { biogel: 2 }, recruit: false,
  });
  return out.result.outcome === 'win';
}

/** A squad at the world's band top (Guardian level − 2) beats its Guardian. */
export function guardianAtLevel(role: Role, sector: SectorId, seed: number): boolean {
  const w = sampleWorld(sector, seed % 5);
  const g = guardianFor(w);
  const out = simulateEngagement(g, squadAt(role, g.enemies[g.enemies.length - 1]!.level - 2, seed), 'greedy', seed, {
    role, partnerRole: PARTNER_ROLE[role], items: { biogel: 3 }, recruit: false,
  });
  return out.result.outcome === 'win';
}

export function guardianUnderLevelled(role: Role, sector: SectorId, seed: number, under = 8): boolean | null {
  const w = sampleWorld(sector, seed % 5);
  const g = guardianFor(w);
  const lvl = g.enemies[g.enemies.length - 1]!.level - under;
  if (lvl < 1) return null;
  const out = simulateEngagement(g, squadAt(role, lvl, seed), 'greedy', seed, {
    role, partnerRole: PARTNER_ROLE[role], items: { biogel: 2 }, recruit: false,
  });
  return out.result.outcome !== 'win';
}

export function trainingWin(role: Role, level: number, seed: number): boolean {
  const squad = level <= 3 ? [starter(role, level, seed)] : squadAt(role, level, seed);
  const out = simulateEngagement(trainingSetup(squad, seed), squad, 'greedy', seed, { role, partnerRole: PARTNER_ROLE[role], recruit: false });
  return out.result.outcome === 'win';
}

export function rate(n: number, f: (seed: number) => boolean | null): number {
  let ok = 0;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const r = f(1000 + i);
    if (r === null) continue;
    total++;
    if (r) ok++;
  }
  return total ? ok / total : 1;
}
