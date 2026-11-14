// Robot units: creation, starting moves, and the bridges to the save (state.robot = lead, state.ship.crew = rescued).
import { MAX_LEVEL, type RobotUnit, type Stats } from '../../contracts/battle';
import type { CrewMember, GameState, Role } from '../../contracts/state';
import { basicMove, companionSpecies, hasMove, hasSpecies, move, species } from './data';
import { hashSeed, makeRng, rint } from './rng';
import { energyMaxOf, levelForXp, statsOf, xpForLevel } from './stats';

export const LEAD_UID = 'lead';
const QUIRK_KEYS: (keyof Stats)[] = ['integrity', 'attack', 'defense', 'tech', 'shielding', 'speed'];

export interface CreateUnitOpts {
  uid?: string;
  nickname?: string;
  upgrades?: string[];
  /** false = no stat variation; a number = that quirk on every stat (companions use COMPANION_QUIRK). */
  quirks?: boolean | number;
  /** Fraction of max integrity to start with (default 1). */
  integrityPct?: number;
}

/**
 * Moves a species knows at a level: its basic move, then the strongest damaging move of each type (up to 2 types),
 * then its most recent status move, filling up to 4 with the next strongest moves.
 */
export function movesAtLevel(speciesId: string, level: number): string[] {
  const sp = species(speciesId);
  const basic = basicMove(speciesId);
  const learned = [...new Set(sp.learnset.filter((l) => l.level <= level && l.move !== basic).map((l) => l.move))];
  const dmg = learned.filter((m) => move(m).category !== 'status').sort((a, b) => move(b).power - move(a).power);
  const status = learned.filter((m) => move(m).category === 'status');
  const out = [basic];
  const types = new Set<string>();
  for (const m of dmg) {
    if (out.length >= 3) break;
    if (!types.has(move(m).type)) {
      types.add(move(m).type);
      out.push(m);
    }
  }
  if (status.length && out.length < 4) out.push(status[status.length - 1]!);
  for (const m of [...dmg, ...status.slice().reverse()]) if (out.length < 4 && !out.includes(m)) out.push(m);
  return out;
}

/** Moves newly learned when reaching exactly `level`. */
export function movesLearnedAt(speciesId: string, level: number): string[] {
  return species(speciesId).learnset.filter((l) => l.level === level).map((l) => l.move);
}

export function createUnit(speciesId: string, level: number, seed: number, opts: CreateUnitOpts = {}): RobotUnit {
  const L = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  const r = makeRng(hashSeed('unit', speciesId, L, seed));
  const quirks: Partial<Record<keyof Stats, number>> = {};
  if (typeof opts.quirks === 'number') for (const k of QUIRK_KEYS) quirks[k] = opts.quirks;
  else if (opts.quirks !== false) for (const k of QUIRK_KEYS) quirks[k] = rint(r, 0, 15);
  const u: RobotUnit = {
    uid: opts.uid ?? `u${(hashSeed('uid', speciesId, seed) >>> 0).toString(36)}`,
    species: species(speciesId).id,
    level: L,
    xp: xpForLevel(L),
    integrity: 0,
    energy: 0,
    moves: movesAtLevel(speciesId, L),
    status: null,
    upgrades: [...(opts.upgrades ?? [])],
    quirks,
  };
  if (opts.nickname) u.nickname = opts.nickname;
  const max = statsOf(u).integrity;
  u.integrity = Math.max(1, Math.round(max * (opts.integrityPct ?? 1)));
  u.energy = energyMaxOf(u);
  return u;
}

function cleanMoves(speciesId: string, level: number, moves: readonly string[] | undefined): string[] {
  const ok = (moves ?? []).filter((m) => hasMove(m)).slice(0, 4);
  return ok.length ? ok : movesAtLevel(speciesId, level);
}

/** Academy-tuned companions: every quirk at 12 (wild robots roll 0..15). */
export const COMPANION_QUIRK = 12;

/** A fresh companion robot for a role (the named robot when the role is chosen; uid 'lead'). */
export function createCompanion(role: Role | null, level = 1, name?: string): RobotUnit {
  return createUnit(companionSpecies(role), level, 0, { uid: LEAD_UID, quirks: COMPANION_QUIRK, nickname: name });
}

/** The named robot as a unit (uid 'lead'). Integrity/energy are mapped by ratio from the field scale. */
export function unitFromLead(state: GameState): RobotUnit {
  const r = state.robot;
  const sp = r.species && hasSpecies(r.species) ? r.species : companionSpecies(r.role);
  const level = Math.max(1, Math.min(MAX_LEVEL, r.level || 1));
  const u: RobotUnit = {
    uid: LEAD_UID,
    species: sp,
    nickname: r.name || undefined,
    level,
    xp: Math.max(r.xp || 0, xpForLevel(level)),
    integrity: 0,
    energy: 0,
    moves: cleanMoves(sp, level, r.moves),
    status: r.status ?? null,
    upgrades: [...(r.upgrades ?? [])],
    quirks: r.quirks && Object.keys(r.quirks).length ? { ...r.quirks } : companionQuirks(),
  };
  if (!u.nickname) delete u.nickname;
  const max = statsOf(u).integrity;
  const ratio = r.integrityMax > 0 ? Math.max(0, Math.min(1, r.integrity / r.integrityMax)) : 1;
  u.integrity = r.integrity > 0 ? Math.max(1, Math.round(max * ratio)) : 0;
  const emax = energyMaxOf(u);
  u.energy = Math.round(emax * (r.energyMax > 0 ? Math.max(0, Math.min(1, r.energy / r.energyMax)) : 1));
  return u;
}

/** Writes the lead unit back to state.robot (ratio-mapped integrity/energy; +5 field max per level gained). */
export function writeLead(state: GameState, unit: RobotUnit): void {
  const r = state.robot;
  const gained = Math.max(0, unit.level - (r.level || 1));
  if (gained) {
    r.integrityMax += 5 * gained;
    r.energyMax += 5 * gained;
  }
  r.level = unit.level;
  r.xp = unit.xp;
  r.species = unit.species;
  r.moves = [...unit.moves];
  r.status = unit.status ?? null;
  r.quirks = { ...(unit.quirks ?? {}) } as Record<string, number>;
  const max = statsOf(unit).integrity;
  r.integrity = unit.integrity <= 0 ? 0 : Math.max(1, Math.round((unit.integrity / max) * r.integrityMax));
  r.energy = Math.round((unit.energy / energyMaxOf(unit)) * r.energyMax);
}

/** Species of a legacy crew robot from its sprite id ('crew_<base>'). */
export function crewSpecies(crew: CrewMember): string {
  if (crew.species && hasSpecies(crew.species)) return crew.species;
  const base = crew.sprite?.startsWith('crew_') ? crew.sprite.slice(5) : '';
  return hasSpecies(base) && species(base).rebootable ? base : 'crawler';
}

/** A crew robot as a unit (uid = crew.id). Lazily fills missing v2 fields on the crew entry itself. */
export function unitFromCrew(crew: CrewMember): RobotUnit {
  if (!crew.species || crew.level === undefined || !crew.moves?.length) {
    const sp = crewSpecies(crew);
    const lvl = crew.level ?? Math.max(2, 3 * (crew.skill || 1));
    const fresh = createUnit(sp, lvl, hashSeed('crew', crew.id), { uid: crew.id });
    crew.species = sp;
    crew.level = fresh.level;
    crew.xp = crew.xp ?? fresh.xp;
    crew.integrity = crew.integrity ?? fresh.integrity;
    crew.energy = crew.energy ?? fresh.energy;
    crew.moves = cleanMoves(sp, fresh.level, crew.moves);
    crew.status = crew.status ?? null;
    crew.upgrades = crew.upgrades ?? [];
    crew.quirks = crew.quirks ?? (fresh.quirks as Record<string, number>);
  }
  const u: RobotUnit = {
    uid: crew.id,
    species: crew.species!,
    nickname: crew.name,
    level: crew.level!,
    xp: Math.max(crew.xp ?? 0, xpForLevel(crew.level!)),
    integrity: crew.integrity ?? 0,
    energy: crew.energy ?? 0,
    moves: [...crew.moves!],
    status: crew.status ?? null,
    upgrades: [...(crew.upgrades ?? [])],
    quirks: { ...(crew.quirks ?? {}) },
    station: crew.station,
  };
  if (crew.rebootedOn !== undefined) u.rebootedOn = crew.rebootedOn;
  u.integrity = Math.min(u.integrity, statsOf(u).integrity);
  return u;
}

export function writeCrew(crew: CrewMember, unit: RobotUnit): void {
  crew.species = unit.species;
  crew.level = unit.level;
  crew.xp = unit.xp;
  crew.integrity = Math.max(0, unit.integrity);
  crew.energy = unit.energy;
  crew.moves = [...unit.moves];
  crew.status = unit.status ?? null;
  crew.upgrades = [...unit.upgrades];
  crew.quirks = { ...(unit.quirks ?? {}) } as Record<string, number>;
  if (unit.rebootedOn !== undefined) crew.rebootedOn = unit.rebootedOn;
}

/** A new crew entry for a rebooted robot (restored, off duty). */
export function crewFromUnit(unit: RobotUnit, name?: string): CrewMember {
  const sp = species(unit.species);
  const crew: CrewMember = {
    id: unit.uid,
    name: name ?? unit.nickname ?? sp.name,
    sprite: `crew_${sp.base}`,
    station: null,
    skill: Math.max(1, Math.min(3, 1 + Math.floor(unit.level / 15))),
    hp: 100,
  };
  writeCrew(crew, unit);
  return crew;
}

/** Re-derives level from XP (e.g. after editing xp directly). */
export function syncLevel(unit: RobotUnit): void {
  unit.level = Math.max(unit.level, levelForXp(unit.xp));
}

function companionQuirks(): Partial<Record<keyof Stats, number>> {
  const q: Partial<Record<keyof Stats, number>> = {};
  for (const k of QUIRK_KEYS) q[k] = COMPANION_QUIRK;
  return q;
}
