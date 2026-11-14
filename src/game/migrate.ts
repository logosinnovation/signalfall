// Save migration: brings an older GameState up to SAVE_VERSION before load() deep-merges it onto defaults.
// Pure: never mutates its input, no clock or randomness, imports contracts only (Node tests load it directly).
//
// v1 → v2 (docs/BATTLES.md "Save model"): the named robot gains species/moves/status, each rescued crew robot becomes
// a full unit of its base species (level from its old skill and the story phase), squad starts empty, and the
// Signal Index starts with every crew species rebooted. Every existing field is kept; unknown fields pass through.

import { MAX_LEVEL } from '../contracts/battle';
import { SAVE_VERSION } from '../contracts/state';

type Obj = Record<string, unknown>;

/**
 * Story phase → level added to a migrated crew robot (2 × skill + floor, at least 2). Derived from the sector bands
 * (Near Reach 2–9 while Phase 0/1 locks navigation; Phase 2 roams the Near Reach and Lantern Belt; Phase 3 is late game).
 */
export const MIGRATE_PHASE_FLOOR: Readonly<Record<number, number>> = { 0: 0, 1: 0, 2: 4, 3: 10 };
/** Species for a crew robot whose sprite id is missing or empty. */
export const FALLBACK_CREW_SPECIES = 'crawler';

function isObj(v: unknown): v is Obj {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function hasText(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0;
}

/** Base species of a v1 crew sprite: 'crew_crawler' → 'crawler' ('enemy_' prefixes are stripped too). */
export function crewSpeciesFromSprite(sprite: unknown): string {
  if (!hasText(sprite)) return FALLBACK_CREW_SPECIES;
  const m = /^(?:crew|enemy)_(.+)$/.exec(sprite);
  return m ? m[1] : sprite;
}

/** Level of a migrated crew robot: max(2, 2 × skill + phase floor), capped at MAX_LEVEL. */
export function crewLevel(skill: unknown, phase: unknown): number {
  const sk = typeof skill === 'number' && Number.isFinite(skill) ? skill : 1;
  const floor = MIGRATE_PHASE_FLOOR[typeof phase === 'number' ? phase : 0] ?? 0;
  return Math.min(MAX_LEVEL, Math.max(2, Math.round(2 * sk + floor)));
}

/** Version a save claims (a missing or non-numeric version counts as 1). */
export function saveVersion(save: unknown): number {
  return isObj(save) && typeof save.version === 'number' ? save.version : 1;
}

/**
 * Migrate a saved GameState to SAVE_VERSION. A save already at (or past) the current version is returned as is.
 * Older saves are deep-copied first, so the caller's object is never changed.
 */
export function migrate(save: Obj): Obj {
  if (!isObj(save)) return save;
  const v = saveVersion(save);
  if (v >= SAVE_VERSION) return save;
  const s = JSON.parse(JSON.stringify(save)) as Obj;
  if (v < 2) toV2(s);
  s.version = SAVE_VERSION;
  return s;
}

function toV2(s: Obj): void {
  const robot = s.robot;
  if (isObj(robot)) {
    if (hasText(robot.role) && !hasText(robot.species)) robot.species = 'companion_' + robot.role;
    if (!Array.isArray(robot.moves)) robot.moves = [];
    if (!('status' in robot)) robot.status = null;
  }
  const phase = isObj(s.story) ? s.story.phase : 0;
  const crew = isObj(s.ship) && Array.isArray(s.ship.crew) ? (s.ship.crew as unknown[]) : [];
  const species: string[] = [];
  for (const c of crew) {
    if (!isObj(c)) continue;
    if (!hasText(c.species)) c.species = crewSpeciesFromSprite(c.sprite);
    if (typeof c.level !== 'number') c.level = crewLevel(c.skill, phase);
    if (typeof c.xp !== 'number') c.xp = 0;
    if (!Array.isArray(c.moves)) c.moves = [];
    if (!Array.isArray(c.upgrades)) c.upgrades = [];
    // integrity / energy stay unset: the battle engine fills them as full on first use
    if (!species.includes(c.species as string)) species.push(c.species as string);
  }
  if (!Array.isArray(s.squad)) s.squad = [];
  if (!isObj(s.index)) s.index = { seen: [], rebooted: species };
  else {
    const idx = s.index;
    if (!Array.isArray(idx.seen)) idx.seen = [];
    if (!Array.isArray(idx.rebooted)) idx.rebooted = [];
    const reb = idx.rebooted as unknown[];
    for (const sp of species) if (!reb.includes(sp)) reb.push(sp);
  }
}
