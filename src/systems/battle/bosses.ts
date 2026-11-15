// Boss and boarding engagement setups: the five Lighthouse Guardians, the three-phase Warden and boarders aboard.
// Species and kits: species_boss.ts / moves_boss.ts; patterns: boss_script.ts; boarders: species_boarder.ts.
import type { EngagementSetup, RobotUnit } from '../../contracts/battle';
import type { WorldInfo } from '../../contracts/gameplay';
import { allSpecies } from './data';
import { GUARDIAN_UPGRADES, LIGHTHOUSE_GUARDIAN_LEVEL, WARDEN_LEVEL, guardianFor, speciesPool } from './encounters';
import { hashSeed, makeRng, pick, rint } from './rng';
import { LIGHTHOUSE_BOSSES, WARDEN_PHASES } from './species_boss';
import { ALIEN_BOARDERS, RAIDER_RIGS } from './species_boarder';
import { bossKit } from './species_extra';
import { createUnit } from './units';

/** Who breached the ship: raider boarding crews, Seeder sentinels' hushed swarms, or alien boarders (travel events). */
export type BoardingSource = 'raider' | 'seeder' | 'alien';

function bossUnit(id: string, level: number, seed: number, upgrades: readonly string[], nickname?: string): RobotUnit {
  const u = createUnit(id, level, seed, { upgrades: [...upgrades], quirks: false, ...(nickname ? { nickname } : {}) });
  const kit = bossKit(id);
  if (kit) u.moves = kit;
  return u;
}

const LH_INTRO: Readonly<Record<number, string>> = {
  2: 'The harbour light turns from the sea to you. Morrowlamp rises out of the surf, barnacles grinding.',
  3: 'One cold note rings through the ice. Stillbell has been waiting a very long time.',
  4: 'The beacon crane swings out over the lava. Cinderwake has seen you.',
  5: 'The vines on the tower draw back like a breath. Briarlight opens every flower at once.',
  6: 'Lightning crawls up the glass column. Ashglass turns its lens toward you.',
};

/** The Lighthouse Guardian of a Lighthouse world (kind 'lighthouse'; no withdraw, no reboot). */
export function lighthouseGuardianFor(world: WorldInfo): EngagementSetup {
  const boss = LIGHTHOUSE_BOSSES[world.index];
  const level = LIGHTHOUSE_GUARDIAN_LEVEL[world.index];
  if (!boss || level === undefined) return { ...guardianFor(world), kind: 'lighthouse' };
  const r = makeRng(hashSeed('lighthouse', world.index, world.seed));
  const pool = speciesPool(world, ['hushed']);
  const escort = createUnit(pick(r, pool).id, level - 2, hashSeed('lh-escort', world.index), { upgrades: ['chassis_1'] });
  const lead = bossUnit(boss.id, level, hashSeed('lh', world.index), GUARDIAN_UPGRADES);
  return {
    kind: 'lighthouse', enemies: [escort, lead], backdrop: world.biome, canWithdraw: false, canReboot: false,
    music: 'guardian', seed: hashSeed('lighthouse-fight', world.index, world.seed),
    intro: LH_INTRO[world.index] ?? 'The Lighthouse Guardian climbs out of the beacon housing.',
    rewards: { scrap: 40 + 15 * world.sector, items: { logic: 2 } },
  };
}

/** Warden phase levels and upgrades (phase 3 is the full Warden level). */
export const WARDEN_PHASE_LEVELS: readonly number[] = [WARDEN_LEVEL - 5, WARDEN_LEVEL - 3, WARDEN_LEVEL];
/** Every phase carries a Warden core (keyed to the Warden's full level: robots below 48 are crushed, see damage.ts); the last phase is also reinforced. */
const WARDEN_UPGRADES: readonly (readonly string[])[] = [['warden_core'], ['warden_core'], ['warden_core', 'chassis_1']];

/**
 * The Warden: the final multi-phase engagement in Cantor's Deep, right before the choice (kind 'warden').
 * Phases are the enemies, fought in order (each shows its own name: Warden Lattice, Warden Unfolded, Warden Heart);
 * each phase change emits a text line and a swap event with `phase`.
 */
export function wardenSetup(seed: number): EngagementSetup {
  const enemies = WARDEN_PHASES.map((p, i) => bossUnit(p.id, WARDEN_PHASE_LEVELS[i]!, hashSeed('warden', i + 1, seed), WARDEN_UPGRADES[i]!));
  return {
    kind: 'warden', enemies, backdrop: 'cantor', canWithdraw: false, canReboot: false, music: 'warden',
    seed: hashSeed('warden-fight', seed),
    intro: 'The Warden turns its lattice of eyes on you. Below it, the Choir goes quiet to listen.',
  };
}

const CAPTAINS = ['Rusk Marrow', 'Ida Kestrel', 'Bram Tolley', 'Nell Sorrow', 'Corvin Ash', 'Mags Ferro', 'Tobin Grey'];

/** Hushed tier carried by Seeder boarders at a level (follows the sector level bands). */
export function boarderTier(level: number): number {
  return level <= 9 ? 0 : level <= 17 ? 1 : level <= 26 ? 2 : level <= 36 ? 3 : 4;
}

function boarderIds(source: BoardingSource, level: number): string[] {
  if (source === 'alien') return ALIEN_BOARDERS.filter((b) => b.minLevel <= level).map((b) => b.id);
  if (source === 'raider') {
    const base = allSpecies().filter((s) => s.origin === 'raider' && s.tier === 0 && !RAIDER_RIGS.some((x) => x.id === s.id)).map((s) => s.id);
    return [...base, ...RAIDER_RIGS.filter((b) => b.minLevel <= level).map((b) => b.id)];
  }
  const t = boarderTier(level);
  // A breach swarm mixes the band's tier with the one below (Choir-touched lines stay in The Quiet).
  const ids = allSpecies().filter((s) => s.origin === 'hushed' && (s.tier === t || s.tier === t - 1) && !s.id.includes('_choir_')
    && ['swarmling', 'drone', 'crawler'].includes(s.base)).map((s) => s.id);
  return ids.length ? ids : ['swarmling', 'drone', 'crawler'];
}

/** Boarders who got aboard (kind 'boarding', ship interior backdrop). Withdraw is not possible aboard your own ship. */
export function boardingSetup(source: BoardingSource, level: number, seed: number): EngagementSetup {
  const r = makeRng(hashSeed('boarding', source, seed));
  const lvl = Math.max(1, Math.min(50, Math.round(level)));
  const count = lvl >= 20 ? 3 : lvl >= 8 ? 2 : 1;
  const ids = boarderIds(source, lvl);
  const enemies: RobotUnit[] = [];
  // Seeder swarms bring one of each chassis (crawler, drone, swarmling) in a seeded order: a mixed breach team.
  const bases = ['crawler', 'drone', 'swarmling'];
  const off = rint(r, 0, 2);
  for (let k = 0; k < count; k++) {
    // The last boarder is the toughest available (minLevel / stat total), the rest are picked at random.
    const seederIds = ids.filter((x) => x.startsWith(bases[(off + k) % 3]!));
    const id = source === 'seeder' ? pick(r, seederIds.length ? seederIds : ids)
      : k === count - 1 ? ids[ids.length - 1 - rint(r, 0, Math.min(1, ids.length - 1))]! : pick(r, ids);
    // The vanguard runs 2 levels under the one who follows (a breach team, not a Guardian).
    // Seeder swarms are many small machines: they run 2 levels under the band.
    const lead = source === 'seeder' ? lvl - 2 : lvl;
    enemies.push(createUnit(id, Math.max(1, lead - 2 * (count - 1 - k)), hashSeed('boarder', seed, k)));
  }
  const intro = source === 'raider'
    ? 'Raiders cut through the airlock. Their robots come in first.'
    : source === 'seeder' ? 'Hushed machines skitter out of the breach.' : 'Something got in through the hull. It is not a robot.';
  return {
    kind: 'boarding', enemies, backdrop: 'ship', canWithdraw: false, canReboot: source === 'seeder', music: 'engagement',
    seed: hashSeed('boarding-fight', source, seed), intro,
    ...(source === 'raider' ? { commander: { name: pick(r, CAPTAINS), sprite: 'enemy_raider' }, rewards: { scrap: 10 + lvl } } : {}),
  };
}
