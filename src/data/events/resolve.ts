// Pure travel-event helpers: pick an event, list its choices for a given state, resolve a choice (seeded), apply the outcome.
// No engine, DOM or three imports. The only randomness is the `rngNext` function you pass in (engine RNG: () => [0,1)).

import { ITEMS, SECTOR_NAMES } from '../../contracts/gameplay';
import type { EventChoice, EventDef, EventOutcome, EventRequirement, SectorId } from '../../contracts/gameplay';
import { ROLE_LABEL } from '../../contracts/state';
import type { CrewMember, GameState, ShipSystemId } from '../../contracts/state';
import { EVENTS, getEvent } from './catalog';
import { type BoardingKind, boardingOf } from './dsl';

export type RngNext = () => number;

// ───────────────────────────── Requirements ─────────────────────────────

const ITEM_NAME: Readonly<Record<string, string>> = Object.fromEntries(ITEMS.map((i) => [i.id, i.name]));
const SYSTEM_NAME: Readonly<Record<ShipSystemId, string>> = {
  shields: 'Shields', engines: 'Engines', weapons: 'Weapons', sensors: 'Sensors', bay: 'Bay',
};

export interface RequirementCheck {
  ok: boolean;
  /** True when the choice should be hidden for this state (wrong role); other misses show disabled. */
  hidden: boolean;
  /** Why it is disabled ("Need 2 Servo"), or null. */
  reason: string | null;
}

export function checkRequirement(req: EventRequirement | undefined, state: GameState): RequirementCheck {
  if (!req) return { ok: true, hidden: false, reason: null };
  if (req.role && state.player.role !== req.role) {
    return { ok: false, hidden: true, reason: `Needs ${ROLE_LABEL[req.role]}` };
  }
  if (req.item) {
    const need = req.itemCount ?? 1;
    const have = state.inventory[req.item] ?? 0;
    if (have < need) return { ok: false, hidden: false, reason: `Need ${need} ${ITEM_NAME[req.item] ?? req.item}` };
  }
  if (req.crew !== undefined && state.ship.crew.length < req.crew) {
    return { ok: false, hidden: false, reason: `Need ${req.crew} crew aboard` };
  }
  if (req.system) {
    const sys = state.ship.systems[req.system.id];
    if (!sys || sys.level < req.system.level) {
      return { ok: false, hidden: false, reason: `Needs ${SYSTEM_NAME[req.system.id]} level ${req.system.level}` };
    }
  }
  if (req.scrap !== undefined && state.ship.scrap < req.scrap) {
    return { ok: false, hidden: false, reason: `Need ${req.scrap} scrap` };
  }
  if (req.fuel !== undefined && state.ship.fuel < req.fuel) {
    return { ok: false, hidden: false, reason: `Need ${req.fuel} fuel` };
  }
  return { ok: true, hidden: false, reason: null };
}

/** The "[Engineer]" style prefix for a requirement. Empty when there is nothing to show. */
export function requirementTag(req: EventRequirement | undefined): string {
  if (!req) return '';
  const tags: string[] = [];
  if (req.role) tags.push(ROLE_LABEL[req.role]);
  if (req.item) tags.push(`${req.itemCount && req.itemCount > 1 ? req.itemCount + ' ' : ''}${ITEM_NAME[req.item] ?? req.item}`);
  if (req.crew !== undefined) tags.push(`Crew ${req.crew}`);
  if (req.system) tags.push(`${SYSTEM_NAME[req.system.id]} ${req.system.level}`);
  if (req.scrap !== undefined) tags.push(`${req.scrap} scrap`);
  if (req.fuel !== undefined) tags.push(`${req.fuel} fuel`);
  return tags.map((t) => `[${t}]`).join('');
}

// ───────────────────────────── Choices ─────────────────────────────

export interface AvailableChoice {
  /** Index into event.choices (pass this to resolveChoice). */
  index: number;
  text: string;
  /** Menu label: tag + text, e.g. "[Engineer] Re-seat the coupling." */
  label: string;
  enabled: boolean;
  /** Why it is greyed out, or null. */
  reason: string | null;
  /** True when the choice has any requirement (for an accent color). */
  gated: boolean;
}

/** Choices to show for this state. Role-gated options for other roles are hidden; other unmet requirements show disabled. */
export function availableChoices(event: EventDef, state: GameState): AvailableChoice[] {
  const out: AvailableChoice[] = [];
  event.choices.forEach((c, index) => {
    const chk = checkRequirement(c.require, state);
    if (chk.hidden) return;
    const tag = requirementTag(c.require);
    out.push({ index, text: c.text, label: tag ? `${tag} ${c.text}` : c.text, enabled: chk.ok, reason: chk.reason, gated: !!c.require });
  });
  return out;
}

// ───────────────────────────── Resolving ─────────────────────────────

export interface ResolvedOutcome extends EventOutcome {
  eventId: string;
  /** Index of the choice that was resolved, or -1 when nothing could be resolved. */
  choiceIndex: number;
}

const NOTHING: Readonly<EventOutcome> = { text: 'Nothing comes of it. The lane stays quiet.' };

function clamp01(n: number): number {
  return Number.isFinite(n) ? Math.min(0.999999, Math.max(0, n)) : 0;
}

/** Pick one entry by weight with a single draw. */
function weighted<T extends { weight: number }>(list: readonly T[], draw: number): T | undefined {
  let total = 0;
  for (const e of list) total += Math.max(0, e.weight);
  if (total <= 0) return list[0];
  let t = clamp01(draw) * total;
  for (const e of list) {
    t -= Math.max(0, e.weight);
    if (t < 0) return e;
  }
  return list[list.length - 1];
}

/**
 * Resolve a choice. Never throws: a bad index, an unmet requirement or an empty choice returns a neutral outcome
 * with choiceIndex -1. Exactly one rngNext() draw is used when the choice is random, none otherwise.
 */
export function resolveChoice(event: EventDef, index: number, rngNext: RngNext, state: GameState): ResolvedOutcome {
  const choice: EventChoice | undefined = event.choices[index];
  if (!choice || !checkRequirement(choice.require, state).ok) {
    return { ...NOTHING, eventId: event.id, choiceIndex: -1 };
  }
  let base: EventOutcome | undefined = choice.outcome;
  if (choice.random && choice.random.length > 0) {
    base = weighted(choice.random, rngNext())?.outcome ?? base;
  }
  return { ...(base ?? NOTHING), eventId: event.id, choiceIndex: index };
}

// ───────────────────────────── Applying ─────────────────────────────

export interface AppliedOutcome {
  text: string;
  combat: string | null;
  /** Alien boarders to fight aboard (an engagement, not a ship fight), or null. */
  boarding: BoardingKind | null;
  next: string | null;
  /** Deltas actually applied after clamping. */
  delta: { scrap: number; fuel: number; hull: number; health: number; crew: number; items: Record<string, number> };
  /** Short lines for a results panel: "+20 scrap", "-2 hull", "+1 Servo". */
  summary: string[];
}

const CREW_NAMES = ['Tinker', 'Moth', 'Quill', 'Sprocket', 'Lumen', 'Pico', 'Burr', 'Fennel', 'Wick', 'Ember', 'Dot', 'Hollis'];
const CREW_SPRITES = ['npc_bot_cleaner', 'npc_bot_cargo', 'npc_bot_courier', 'npc_bot_spider', 'npc_bot_medic', 'npc_drone_security'];

/** Key under state.ext where per-event seen counts live ({ [eventId]: count }). */
export const EXT_SEEN = 'events.seen';
/** Key under state.ext holding the id of the last event shown. */
export const EXT_LAST = 'events.last';

function seenCounts(state: GameState): Record<string, number> {
  const cur = state.ext[EXT_SEEN];
  if (cur && typeof cur === 'object') return cur as Record<string, number>;
  const fresh: Record<string, number> = {};
  state.ext[EXT_SEEN] = fresh;
  return fresh;
}

/** Flag name set when an event has been resolved at least once. */
export function seenFlag(eventId: string): string {
  return `ev_seen_${eventId}`;
}

function makeCrew(state: GameState): CrewMember {
  const taken = new Set(state.ship.crew.map((c) => c.name));
  const seed = state.ship.crew.length + state.stats.jumps;
  let name = CREW_NAMES[seed % CREW_NAMES.length]!;
  for (let k = 0; k < CREW_NAMES.length && taken.has(name); k++) name = CREW_NAMES[(seed + k + 1) % CREW_NAMES.length]!;
  if (taken.has(name)) name = `${name}-${state.ship.crew.length + 2}`;
  return {
    id: `evcrew_${state.stats.jumps}_${state.ship.crew.length}_${name.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
    name,
    sprite: CREW_SPRITES[seed % CREW_SPRITES.length]!,
    station: null,
    skill: 1,
    hp: 100,
  };
}

function signed(n: number): string {
  return n > 0 ? `+${n}` : `${n}`;
}

/**
 * Apply an outcome to the state in place (plain JSON mutation) and describe what changed.
 * Clamps: scrap and fuel never go below 0; hull stays 1..hullMax and health 1..100 (events never kill, no permadeath).
 * fuel_cell items go straight to ship fuel. Marks the event as seen when the outcome came from resolveChoice.
 * Combat and chain ids are returned, not acted on: the caller starts the fight or the next event.
 */
export function applyOutcome(state: GameState, outcome: EventOutcome | ResolvedOutcome): AppliedOutcome {
  const delta: AppliedOutcome['delta'] = { scrap: 0, fuel: 0, hull: 0, health: 0, crew: 0, items: {} };
  const summary: string[] = [];

  if (outcome.scrap) {
    const before = state.ship.scrap;
    state.ship.scrap = Math.max(0, before + Math.trunc(outcome.scrap));
    delta.scrap = state.ship.scrap - before;
    if (delta.scrap) summary.push(`${signed(delta.scrap)} scrap`);
  }
  if (outcome.fuel) {
    const before = state.ship.fuel;
    state.ship.fuel = Math.max(0, before + Math.trunc(outcome.fuel));
    delta.fuel = state.ship.fuel - before;
    if (delta.fuel) summary.push(`${signed(delta.fuel)} fuel`);
  }
  if (outcome.hull) {
    const before = state.ship.hull;
    state.ship.hull = Math.min(state.ship.hullMax, Math.max(1, before + Math.trunc(outcome.hull)));
    delta.hull = state.ship.hull - before;
    if (delta.hull) summary.push(`${signed(delta.hull)} hull`);
  }
  if (outcome.health) {
    const before = state.player.health;
    state.player.health = Math.min(100, Math.max(1, before + Math.trunc(outcome.health)));
    delta.health = state.player.health - before;
    if (delta.health) summary.push(`${signed(delta.health)} health`);
  }
  if (outcome.items) {
    for (const [id, raw] of Object.entries(outcome.items)) {
      const n = Math.trunc(raw);
      if (!n) continue;
      if (id === 'fuel_cell') {
        const before = state.ship.fuel;
        state.ship.fuel = Math.max(0, before + n);
        const d = state.ship.fuel - before;
        delta.fuel += d;
        if (d) summary.push(`${signed(d)} fuel`);
        continue;
      }
      const before = state.inventory[id] ?? 0;
      const after = Math.max(0, before + n);
      if (after > 0) state.inventory[id] = after;
      else delete state.inventory[id];
      const d = after - before;
      if (d) {
        delta.items[id] = d;
        summary.push(`${signed(d)} ${ITEM_NAME[id] ?? id}`);
      }
    }
  }
  if (outcome.crew) {
    const n = Math.trunc(outcome.crew);
    if (n > 0) {
      for (let k = 0; k < n; k++) state.ship.crew.push(makeCrew(state));
      delta.crew = n;
      summary.push(`+${n} crew`);
    } else if (n < 0) {
      const lose = Math.min(-n, state.ship.crew.length);
      state.ship.crew.splice(state.ship.crew.length - lose, lose);
      delta.crew = -lose;
      if (lose) summary.push(`-${lose} crew`);
    }
  }
  if (outcome.flag) state.story.flags[outcome.flag] = true;

  const eventId = (outcome as ResolvedOutcome).eventId;
  if (eventId) {
    state.story.flags[seenFlag(eventId)] = true;
    const seen = seenCounts(state);
    seen[eventId] = (seen[eventId] ?? 0) + 1;
    // Chain steps never become "the last event", so a chain starter is still skipped on the next arrival.
    if (!getEvent(eventId)?.tags.includes('chain')) state.ext[EXT_LAST] = eventId;
  }

  return { text: outcome.text, combat: outcome.combat ?? null, boarding: boardingOf(outcome), next: outcome.next ?? null, delta, summary };
}

// ───────────────────────────── Picking ─────────────────────────────

/**
 * Tag conventions the picker understands (all optional):
 *   'chain'      never picked at random (reached only through `next`)
 *   'once'       skipped once its seen flag is set
 *   'phase:N'    needs story.phase >= N
 *   'lh:N'       needs N Lighthouses restored
 *   'flag:x'     needs flag x truthy;  'noflag:x' needs it unset
 *   'role:r'     only offered to that player role
 * Everything else (distress, derelict, merchant, anomaly, patrol, refugee, relic, raider, storm, nebula, quiet, sector, ...)
 * is a category label.
 */
export function isEligible(event: EventDef, sector: SectorId, state: GameState): boolean {
  if (event.weight <= 0 || !event.sectors.includes(sector)) return false;
  for (const tag of event.tags) {
    if (tag === 'chain') return false;
    if (tag === 'once' && state.story.flags[seenFlag(event.id)]) return false;
    if (tag.startsWith('phase:') && state.story.phase < Number(tag.slice(6))) return false;
    if (tag.startsWith('lh:') && state.story.lighthousesRestored.length < Number(tag.slice(3))) return false;
    if (tag.startsWith('flag:') && !state.story.flags[tag.slice(5)]) return false;
    if (tag.startsWith('noflag:') && state.story.flags[tag.slice(7)]) return false;
    if (tag.startsWith('role:') && state.player.role !== tag.slice(5)) return false;
  }
  return true;
}

/**
 * Pick a travel event for a lane arrival in `sector`. Deterministic given rngNext. Weighted by event.weight, divided by
 * (1 + times already seen) so the lanes do not repeat themselves, and never the same event twice in a row.
 * Returns null only when nothing is eligible (the caller shows an empty-space beat).
 */
export function pickEvent(rngNext: RngNext, sector: SectorId, state: GameState): EventDef | null {
  const seen = (state.ext[EXT_SEEN] ?? {}) as Record<string, number>;
  const last = state.ext[EXT_LAST];
  let pool = EVENTS.filter((e) => isEligible(e, sector, state));
  if (pool.length > 1) pool = pool.filter((e) => e.id !== last);
  if (pool.length === 0) return null;
  const weighted2 = pool.map((e) => ({ e, weight: e.weight / (1 + (seen[e.id] ?? 0)) }));
  return weighted(weighted2, rngNext())?.e ?? null;
}

/** Follow a chain id; undefined (never a throw) when the id is unknown. */
export function nextEvent(outcome: EventOutcome): EventDef | undefined {
  return outcome.next ? getEvent(outcome.next) : undefined;
}

/** Sector label for UI. */
export function sectorLabel(sector: SectorId): string {
  return SECTOR_NAMES[sector] ?? 'Unknown space';
}
