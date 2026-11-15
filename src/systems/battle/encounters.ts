// Encounter tables: wild engagements per world, relay Guardians, and the ship's Training Sim.
import { BATTLE_TYPES, SECTOR_LEVELS, type EngagementSetup, type RobotUnit, type SpeciesDef } from '../../contracts/battle';
import type { SectorId, WorldInfo } from '../../contracts/gameplay';
import { allSpecies, species } from './data';
import { hashSeed, makeRng, pick, rint, type RngHolder } from './rng';
import { effectiveness } from './traits';
import { createUnit } from './units';
import { boarderMinLevel } from './species_extra';

/** Lighthouse world index → Guardian level (docs/BATTLES.md "Gating"). */
export const LIGHTHOUSE_GUARDIAN_LEVEL: Readonly<Record<number, number>> = { 2: 16, 3: 18, 4: 24, 5: 26, 6: 32 };
export const HALCYON = 1;
export const WARDEN_LEVEL = 50;
/** Relay Guardians are reinforced: +20% integrity, +10% Attack/Tech/Defense/Shielding, and a guardian core
 * (overwhelms robots more than 2 levels below it — see damage.ts guardianCoreMul). */
export const GUARDIAN_UPGRADES: readonly string[] = [
  'guardian_core', 'chassis_1', 'chassis_2', 'mod_attack', 'mod_tech', 'mod_defense', 'mod_shielding',
];
/** Halcyon (the tutorial world) only fields Kinetic robots: a neutral matchup for every starter. */
export const HALCYON_SPECIES: readonly string[] = ['crawler', 'swarmling', 'grazer'];

/** [min, max] level of wild robots on a world. */
export function worldBand(world: WorldInfo): [number, number] {
  if (world.index === HALCYON || world.special === 'halcyon') return [2, 5];
  const lh = LIGHTHOUSE_GUARDIAN_LEVEL[world.index];
  if (lh !== undefined) return [lh - 6, lh - 2];
  const [a, b] = SECTOR_LEVELS[world.sector];
  const span = b - a;
  const width = Math.max(3, Math.round(span * 0.45));
  const d = Math.max(1, Math.min(5, world.difficulty)) - 1;
  const lo = a + Math.round(((span - width) * d) / 4);
  return [lo, lo + width];
}

/** Mutation tiers met in each sector (docs/BATTLES.md "Mutations"): base forms at home, Choir-touched tier 4 in the Quiet. */
export const SECTOR_TIERS: Readonly<Record<SectorId, readonly number[]>> = { 0: [0], 1: [1], 2: [1, 2], 3: [2, 3], 4: [3, 4] };

/** True if species `s` may be met in `sector` by tier (base forms that never lived at home, e.g. Seeders, keep their own sectors). */
export function tierFits(s: SpeciesDef, sector: SectorId): boolean {
  return SECTOR_TIERS[sector].includes(s.tier) || (s.tier === 0 && !s.sectors.includes(0));
}

/** Species that can appear on a world: the sector's mutation tiers, biome and origin. */
export function speciesPool(world: WorldInfo, origins: SpeciesDef['origin'][] = ['hushed', 'wildlife']): SpeciesDef[] {
  const ok = (s: SpeciesDef): boolean =>
    tierFits(s, world.sector) && origins.includes(s.origin) && s.sectors.includes(world.sector) && (s.biomes === 'any' || s.biomes.includes(world.biome));
  let pool = allSpecies().filter(ok);
  if (world.index === HALCYON) pool = pool.filter((s) => HALCYON_SPECIES.includes(s.id));
  return pool.length ? pool : [species('crawler')];
}

function weightFor(world: WorldInfo, s: SpeciesDef): number {
  let w = s.origin === 'hushed' ? 3 : 2;
  if (world.conflict === 'wildlife' && s.origin === 'wildlife') w += 3;
  if (world.conflict === 'hushed_machines' && s.origin === 'hushed') w += 2;
  return w;
}

function weighted(r: RngHolder, world: WorldInfo, pool: SpeciesDef[]): SpeciesDef {
  const total = pool.reduce((a, s) => a + weightFor(world, s), 0);
  let x = rint(r, 0, total - 1);
  for (const s of pool) {
    x -= weightFor(world, s);
    if (x < 0) return s;
  }
  return pool[0]!;
}

function enemy(spId: string, level: number, seed: number): RobotUnit {
  return createUnit(spId, level, seed);
}

/** Wild engagements for a world, easiest first (Halcyon: 6 fights from level 2 to 5). */
export function encountersFor(world: WorldInfo, seed: number): EngagementSetup[] {
  if (world.special === 'nova' || world.index === 0) return [];
  const r = makeRng(hashSeed('enc', world.index, world.seed, seed));
  const [lo, hi] = worldBand(world);
  const pool = speciesPool(world);
  const halcyon = world.index === HALCYON;
  const count = halcyon ? 6 : 5 + Math.min(3, world.difficulty >> 1);
  const out: EngagementSetup[] = [];
  for (let i = 0; i < count; i++) {
    const lvl = Math.floor(lo + ((hi - lo) * i) / Math.max(1, count - 1) + (halcyon ? 0 : 0.5));
    const pair = !halcyon && world.sector >= 1 && rint(r, 0, 99) < 25 + world.sector * 5;
    const n = pair ? 2 : 1;
    const enemies: RobotUnit[] = [];
    for (let k = 0; k < n; k++) {
      const sp = weighted(r, world, pool);
      const u = enemy(sp.id, Math.max(1, lvl - (pair ? 1 : 0)), hashSeed(seed, world.index, i, k));
      // Halcyon's first (tutorial) robot has been running down for weeks.
      if (halcyon && i === 0) u.integrity = Math.max(1, Math.round(u.integrity * 0.7));
      enemies.push(u);
    }
    out.push({
      kind: halcyon && i === 0 ? 'tutorial' : 'wild', enemies, backdrop: world.biome, canWithdraw: true, canReboot: enemies.some((u) => species(u.species).rebootable),
      music: 'engagement', seed: hashSeed('wild', seed, world.index, i), tutorial: halcyon && i === 0 ? true : undefined,
    });
  }
  if (!halcyon && (world.conflict === 'raiders' || rint(r, 0, 99) < 20)) out.push(raiderSetup(world, r, hashSeed('raid', seed, world.index)));
  return out;
}

const RAIDER_NAMES = ['Vesk', 'Old Mara', 'Tallow', 'Brisk Danno', 'Kettle', 'Sable Ruin', 'Hask', 'Juniper Crane'];

function raiderSetup(world: WorldInfo, r: RngHolder, seed: number): EngagementSetup {
  const [, hi] = worldBand(world);
  const raiders = allSpecies().filter((s) => s.origin === 'raider' && s.tier === 0 && boarderMinLevel(s.id) <= hi);
  const n = world.sector >= 2 ? 3 : 2;
  const enemies = Array.from({ length: n }, (_, k) => enemy(pick(r, raiders).id, Math.max(2, hi - 1), hashSeed(seed, k)));
  return {
    kind: 'raider', enemies, backdrop: world.biome, canWithdraw: true, canReboot: false, music: 'engagement', seed,
    commander: { name: pick(r, RAIDER_NAMES), sprite: 'enemy_raider' },
    intro: 'Scavengers! Their robots step out first.',
    rewards: { scrap: 10 + 5 * world.sector },
  };
}

/** The relay Guardian of a world (level = band top + 2; Halcyon 6; Lighthouses fixed). No withdraw, no reboot. */
export function guardianFor(world: WorldInfo): EngagementSetup {
  const r = makeRng(hashSeed('guardian', world.index, world.seed));
  const lh = LIGHTHOUSE_GUARDIAN_LEVEL[world.index];
  const level = world.index === 499 || world.special === 'cantor' ? WARDEN_LEVEL : world.index === HALCYON ? 6 : lh ?? worldBand(world)[1] + 2;
  const hushed = speciesPool(world, ['hushed']).filter((s) => s.base !== 'swarmling');
  // Guardians never carry a ×4 weakness (one lucky type would skip the gate).
  const solid = (x: SpeciesDef): boolean => BATTLE_TYPES.every((t) => effectiveness(t, x.types, x.traits) < 4);
  const heavy = hushed.filter((x) => ['brute', 'sentinel', 'seeder', 'crawler'].includes(x.base) && solid(x));
  const sp = world.index === HALCYON ? species('crawler') : pick(r, heavy.length ? heavy : hushed);
  const halcyon = world.index === HALCYON;
  const lead = createUnit(sp.id, level, hashSeed('g', world.index), { nickname: `Relay Guardian`, upgrades: halcyon ? [] : [...GUARDIAN_UPGRADES] });
  const enemies = [lead];
  const escorts = halcyon ? 0 : world.sector >= 2 ? 2 : 1;
  for (let k = 0; k < escorts; k++) enemies.unshift(createUnit(pick(r, hushed).id, Math.max(1, level - 2), hashSeed('ge', world.index, k)));
  return {
    kind: 'guardian', enemies, backdrop: world.biome, canWithdraw: false, canReboot: false, music: 'guardian',
    seed: hashSeed('guardian-fight', world.index, world.seed),
    intro: 'The relay Guardian unfolds. There is no backing out of this one.',
    rewards: { scrap: 15 + 10 * world.sector, items: { logic: 1 } },
  };
}

/** Training Sim aboard the ship: simulated robots near the squad's level, modest XP, nothing lost. */
export function trainingSetup(squad: RobotUnit[], seed: number): EngagementSetup {
  const r = makeRng(hashSeed('sim', seed));
  const avg = squad.length ? Math.round(squad.reduce((a, u) => a + u.level, 0) / squad.length) : 1;
  const level = Math.max(1, avg - 1 + rint(r, -1, 0));
  // The sim is configured fair: no species whose own types hit the lead for more than ×1.
  const leadTypes = squad[0] ? species(squad[0].species).types : [];
  const pool = allSpecies().filter((s) => s.tier === 0 && (s.origin === 'hushed' || s.origin === 'wildlife') && s.id !== 'seeder'
    && s.types.every((t) => effectiveness(t, leadTypes) <= 1));
  const sp = pick(r, pool);
  return {
    kind: 'training', enemies: [createUnit(sp.id, level, hashSeed('simu', seed), { nickname: `Sim ${sp.name}`, quirks: false })],
    backdrop: 'sim', canWithdraw: true, canReboot: false, music: 'engagement', seed: hashSeed('training', seed),
    intro: 'Training Sim online. Simulated hostiles: nothing here can really hurt you.',
  };
}
