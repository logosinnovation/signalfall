// Starter "mash move 1" check (starbal): a level-1 starter pressing only its first move against each Halcyon species.
//   npx tsx tools/battle/mashcheck.ts [seeds=40] [enemyLevel=2]
import type { EngagementSetup } from '../../src/contracts/battle';
import { ROLES, type Role } from '../../src/contracts/state';
import { getGalaxy } from '../../src/systems/galaxy';
import { createCompanion, createUnit, encountersFor, legalActions, startEngagement } from '../../src/systems/battle';
import { HALCYON_SPECIES } from '../../src/systems/battle/encounters';
import { hashSeed } from '../../src/systems/battle/rng';
import { resolveTurn } from '../../src/systems/battle/turn';

export { HALCYON_SPECIES };

/** A plain one-robot wild setup (full integrity) against `species` at `level`. */
export function mashSetup(species: string, level: number, seed: number, integrityPct = 1): EngagementSetup {
  return {
    kind: 'wild', enemies: [createUnit(species, level, hashSeed('mash', species, seed), { integrityPct })],
    backdrop: 'terran', canWithdraw: true, canReboot: false, music: 'engagement', seed: hashSeed('mashfight', species, level, seed),
  };
}

/** Plays a fight where the player only ever presses key 1 (slot 0). Returns true on a win. */
export function mashWin(role: Role, setup: EngagementSetup, seed: number): { win: boolean; turns: number } {
  const s = startEngagement(setup, [createCompanion(role, 1)], { role, partnerRole: null, items: {}, seed });
  let guard = 0;
  while (s.phase !== 'over' && guard++ < 300) {
    if (s.phase === 'learn') { resolveTurn(s, { kind: 'learn', forget: -1 }); continue; }
    const slot1 = s.player[s.pa]!.unit.moves[0]!;
    const acts = legalActions(s);
    const a = acts.find((x) => x.kind === 'move' && x.move === slot1) ?? acts[0]!;
    resolveTurn(s, a);
  }
  return { win: s.outcome === 'win', turns: s.turn };
}

export function mashRate(role: Role, species: string, level: number, n: number, integrityPct = 1): number {
  let w = 0;
  for (let i = 0; i < n; i++) if (mashWin(role, mashSetup(species, level, i, integrityPct), hashSeed('mashseed', i)).win) w++;
  return w / n;
}

/** Halcyon's real tutorial engagement (encountersFor(halcyon, seed)[0]) mashed with key 1. */
export function tutorialRate(role: Role, n: number): number {
  const world = getGalaxy()[1]!;
  let w = 0;
  for (let i = 0; i < n; i++) if (mashWin(role, encountersFor(world, i)[0]!, hashSeed('mashtut', i)).win) w++;
  return w / n;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('tools/battle/mashcheck.ts')) {
  const n = Number(process.argv[2] ?? 40);
  const lvl = Number(process.argv[3] ?? 2);
  for (const role of ROLES) {
    const first = createCompanion(role, 1).moves[0];
    const row = HALCYON_SPECIES.map((sp) => `${sp} ${(mashRate(role, sp, lvl, n) * 100).toFixed(0)}%`);
    console.log(`${role.padEnd(10)} ${first?.padEnd(14)} L${lvl}: ${row.join('  ')}  tutorial ${(tutorialRate(role, n) * 100).toFixed(0)}%`);
  }
}
