// Encounter planning (pure, Node-safe): the planet's enemy spawns become visible encounter units, each one an
// EngagementSetup from encountersFor(world, seed). Spawns give positions only; the robots (species, levels) come from
// the setups, so the sprite on the map is the robot you fight. Packs of one spawn group become 1–3-enemy engagements.
// Tested by tests/slice/encounters.test.ts.

import type { EngagementSetup, RobotUnit, StatusId } from '../../contracts/battle';
import type { WorldInfo } from '../../contracts/gameplay';
import type { EnemySpawn } from '../../systems/planetgen/types';
import { createUnit, encountersFor, species, statsOf, statusImmune } from '../../systems/battle';
import { hashSeed } from '../../systems/battle/rng';

/** Seconds a unit ignores you after you Withdraw from it. */
export const WITHDRAW_IGNORE = 8;
/** Seconds after a cutscene, dialogue or engagement ends before a touch can start another engagement. */
export const ENGAGE_GRACE = 1.5;
/** Touch distance (feet to feet) that starts an engagement. */
export const TOUCH_RANGE = 0.95;
/** Distance at which a unit turns to face you. */
export const NOTICE_RANGE = 5;

export interface EncounterMember {
  x: number;
  z: number;
  species: string;
  /** Sprite id of the species' base chassis (e.g. 'enemy_crawler'). */
  sprite: string;
  hushed: boolean;
}

export interface EncounterPlan {
  id: string;
  /** Home position (the pack's first spawn). */
  x: number;
  z: number;
  /** Spawn group ('nest_0', 'patrol_2', ...): nest cradles open once their group is beaten. */
  group: string;
  members: EncounterMember[];
  patrol?: { x: number; z: number }[];
  setup: EngagementSetup;
}

export interface PlanOpts {
  /** Landing count on this world (encounters vary per landing; units respawn when you land again). */
  landing: number;
  /** The Halcyon tutorial engagement was already played (later ones are plain wild engagements). */
  tutorialDone: boolean;
  /** Packs are ordered by distance from here (the landing pad): the nearest gets the easiest setup. */
  origin: { x: number; z: number };
}

/** Max robots in one engagement by sector (Halcyon: always 1). */
export function packLimit(world: WorldInfo): number {
  if (world.index === 1 || world.special === 'halcyon') return 1;
  return world.sector === 0 ? 2 : 3;
}

/** Spawn groups split into packs of at most `limit`, ordered by distance from `origin`. */
export function packsOf(spawns: readonly EnemySpawn[], limit: number, origin: { x: number; z: number }): EnemySpawn[][] {
  const groups = new Map<string, EnemySpawn[]>();
  for (const s of spawns) {
    if (s.id === 'warden_node') continue;
    const arr = groups.get(s.group) ?? [];
    arr.push(s);
    groups.set(s.group, arr);
  }
  const packs: EnemySpawn[][] = [];
  for (const arr of groups.values()) for (let i = 0; i < arr.length; i += limit) packs.push(arr.slice(i, i + limit));
  const d = (p: EnemySpawn[]): number => Math.hypot(p[0]!.x - origin.x, p[0]!.z - origin.z);
  return packs.sort((a, b) => d(a) - d(b) || a[0]!.x - b[0]!.x || a[0]!.z - b[0]!.z);
}

/** The per-landing encounter seed of a world. */
export function encounterSeed(world: WorldInfo, landing: number): number {
  return hashSeed('planet-enc', world.index, world.seed, landing);
}

function copyUnit(u: RobotUnit, seed: number, level = u.level): RobotUnit {
  return createUnit(u.species, Math.max(1, level), seed);
}

export function spriteOf(spId: string): { sprite: string; hushed: boolean } {
  const sp = species(spId);
  const base = sp.sprite.base;
  // raider robots are composed from crew sprites by the battle art; on the map they are the raider rigs
  return { sprite: sp.origin === 'raider' ? 'enemy_raider' : base.startsWith('enemy_') ? base : `enemy_${sp.base}`, hushed: !!sp.sprite.hushed };
}

/**
 * Encounter units for one landing. Halcyon: one robot per spawn, Halcyon's setups in order (the first is the tutorial
 * until it has been played). Elsewhere a pack of n spawns fights max(n, setup size) robots (capped by packLimit);
 * packs holding raider spawns take the world's raider crew when it has one. More packs than setups: the wild setups
 * repeat with fresh robots of the same species and level.
 */
export function planEncounters(world: WorldInfo, spawns: readonly EnemySpawn[], opts: PlanOpts): EncounterPlan[] {
  const seed = encounterSeed(world, opts.landing);
  const all = encountersFor(world, seed);
  const wild = all.filter((s) => s.kind !== 'raider');
  const raid = all.filter((s) => s.kind === 'raider');
  if (!wild.length) return [];
  const limit = packLimit(world);
  const packs = packsOf(spawns, limit, opts.origin);
  const out: EncounterPlan[] = [];
  let w = 0;
  packs.forEach((pack, i) => {
    let base: EngagementSetup;
    let fresh = false;
    if (pack.some((s) => s.id === 'raider') && raid.length) base = raid.shift()!;
    else {
      base = wild[w % wild.length]!;
      fresh = w >= wild.length;
      w++;
    }
    const s0 = hashSeed(seed, 'pack', i);
    let enemies = fresh ? base.enemies.map((u, k) => copyUnit(u, hashSeed(s0, k))) : base.enemies.slice();
    const want = base.kind === 'raider' ? enemies.length : Math.min(limit, Math.max(pack.length, enemies.length));
    for (let k = enemies.length; k < want; k++) enemies.push(copyUnit(enemies[k % enemies.length]!, hashSeed(s0, 'x', k), enemies[0]!.level - 1));
    enemies = enemies.slice(0, Math.max(want, 1));
    const tutorial = !!base.tutorial && !opts.tutorialDone && !fresh;
    const setup: EngagementSetup = {
      ...base, enemies, seed: hashSeed(base.seed, i, opts.landing),
      kind: tutorial ? 'tutorial' : base.kind === 'tutorial' ? 'wild' : base.kind, tutorial: tutorial || undefined,
      canReboot: base.kind !== 'raider' && enemies.some((u) => species(u.species).rebootable),
    };
    const members: EncounterMember[] = enemies.map((u, k) => {
      const at = pack[k] ?? { x: pack[0]!.x + 0.8 * Math.cos(k * 2.1), z: pack[0]!.z + 0.8 * Math.sin(k * 2.1) };
      const look = base.kind === 'raider' && k === 0 ? { sprite: 'enemy_raider', hushed: false } : spriteOf(u.species);
      return { x: at.x, z: at.z, species: u.species, ...look };
    });
    const patrol = pack.find((s) => s.patrol)?.patrol;
    out.push({ id: `enc_${i}`, group: pack[0]!.group, x: pack[0]!.x, z: pack[0]!.z, members, patrol: patrol?.map((p) => ({ x: p.x, z: p.z })), setup });
  });
  return out;
}

export interface EngageCtx {
  /** Scene time (seconds). */
  now: number;
  /** The player has control (no cutscene, dialogue, modal or transition). */
  controlActive: boolean;
  /** No engagement before this time (grace after a cutscene/engagement ends). */
  graceUntil: number;
  /** The player is cloaked / warded (a field ability): touching starts nothing. */
  hidden?: boolean;
}

export interface UnitState {
  gone: boolean;
  /** Withdraw: ignores you until this time. */
  ignoreUntil: number;
  /** Field ability hold (stasis, tether, barricade...): frozen in place and not engageable until this time. */
  heldUntil?: number;
  /** Field ability first strike(s) landed before contact: applied to the lead enemy when the engagement starts. */
  strike?: FirstStrike | null;
}

export interface FirstStrike {
  /** Integrity lost (fraction of max, summed over strikes, capped at 0.3). */
  dmg: number;
  status?: StatusId;
}

/** True when touching this unit may start an engagement now. */
export function canEngage(u: UnitState, ctx: EngageCtx): boolean {
  return !u.gone && ctx.controlActive && !ctx.hidden && ctx.now >= ctx.graceUntil && ctx.now >= u.ignoreUntil && ctx.now >= (u.heldUntil ?? 0);
}

/** After an engagement: what happens to the unit on the map. */
export function afterOutcome(u: UnitState, outcome: 'win' | 'lose' | 'withdrew', now: number): UnitState {
  if (outcome === 'win') return { gone: true, ignoreUntil: u.ignoreUntil };
  if (outcome === 'withdrew') return { gone: false, ignoreUntil: now + WITHDRAW_IGNORE };
  return { ...u, strike: null };
}

/** Add a field strike to a unit's pending first strike (damage stacks to 30%; the first status sticks). */
export function addStrike(prev: FirstStrike | null | undefined, dmg: number, status?: StatusId): FirstStrike {
  return { dmg: Math.min(0.3, (prev?.dmg ?? 0) + dmg), status: prev?.status ?? status };
}

/**
 * The engagement with a first strike applied to its lead enemy (a copy; the setup and seed are otherwise unchanged).
 * A status the lead's species is immune to does not take; a strike that did nothing sets firstStrike to false.
 */
export function withFirstStrike(setup: EngagementSetup, fs: FirstStrike | null | undefined): EngagementSetup {
  if (!fs || (!fs.dmg && !fs.status) || !setup.enemies.length) return setup;
  const lead = { ...setup.enemies[0]! };
  const max = statsOf(lead).integrity;
  lead.integrity = Math.max(1, Math.min(lead.integrity, max) - Math.round(max * fs.dmg));
  const took = !!fs.status && !lead.status && !statusImmune(lead.species, fs.status);
  if (took) lead.status = fs.status;
  const st = took ? fs.status![0]!.toUpperCase() + fs.status!.slice(1) : '';
  const what = fs.dmg && st ? `starts dented and ${st}` : fs.dmg ? 'starts dented' : st ? `starts ${st}` : 'shrugs it off';
  const intro = `First strike! ${species(lead.species).name} ${what}.`;
  return {
    ...setup, firstStrike: !!fs.dmg || took,
    enemies: [lead, ...setup.enemies.slice(1)], intro: setup.intro ? `${intro} ${setup.intro}` : intro,
  };
}
