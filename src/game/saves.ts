// Save slots as the game sees them: what each one holds, and who may replace the autosave. No engine binding, so Node
// tests load it directly; game.ts binds it to the live state.
//
// The autosave is one slot shared by every line of play: a new game, an older slot, a second tab. Each autosave is
// known by its savedAt, and the live state carries the savedAt of the autosave it continues from (ext 'save.line').
// If the stored autosave is any other one, it is somebody's progress: it is copied, byte for byte, to a kept slot
// before it is replaced. Copy first, replace second, tidy last, so a stop between any two writes loses nothing.

import { memoryStorage, SAVE_SLOTS, SaveStore, type KVStorage, type SaveFile, type SaveMeta, type SaveSlot } from '../engine/core/save';
import { newGameState, SAVE_VERSION, type GameState } from '../contracts/state';
import { saveVersion } from './migrate';

/** Games kept at most. One more key exists, so going back to a kept game never has to drop another to swap them. */
export const KEPT_MAX = 5;
export const KEPT_SLOTS = ['kept1', 'kept2', 'kept3', 'kept4', 'kept5', 'kept6'] as const;
export type KeptSlot = (typeof KEPT_SLOTS)[number];
export type AnySlot = SaveSlot | KeptSlot;
const ALL_SLOTS: readonly AnySlot[] = [...SAVE_SLOTS, ...KEPT_SLOTS];

/** state.ext: savedAt of the autosave this state continues from (absent in a new game and in saves before 2026-12-22). */
export const LINE = 'save.line';
/** state.ext: which playthrough this is. */
export const JOURNEY = 'save.journey';

export interface SlotInfo {
  slot: AnySlot;
  /** 'newer' = written by a later version of the game, 'unreadable' = damaged. Neither is ever loaded. */
  state: 'empty' | 'ok' | 'newer' | 'unreadable';
  raw: string | null;
  /** Null when empty or unreadable, and when a newer version no longer writes one. */
  meta: SaveMeta | null;
  /** Only when state is 'ok'. */
  file: SaveFile<GameState> | null;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** The storage behind the engine's SaveStore, which itself reads a damaged slot as an empty one and knows no kept slots. */
const kv = (store: SaveStore): KVStorage => store['store'];
const key = (slot: AnySlot): string => `signalfall.save.${slot}`;

// ───────────────────────────── reading ─────────────────────────────

/** Bags of free-form keys: nothing to compare inside. */
const OPEN = ['flags', 'inventory', 'ext', 'skillRanks'];
const NEEDED = ['player', 'story', 'location', 'clock'];

/** Every group and list the game relies on still is one where present (missing ones get defaults on load). */
function sound(base: Obj, saved: Obj): boolean {
  return Object.entries(base).every(([k, b]) => {
    const v = saved[k];
    if (v === undefined) return true;
    if (Array.isArray(b)) return Array.isArray(v);
    return !isObj(b) || (isObj(v) && (OPEN.includes(k) || sound(b, v)));
  });
}

function parse(slot: AnySlot, raw: string): SlotInfo {
  const bad: SlotInfo = { slot, state: 'unreadable', raw, meta: null, file: null };
  let f: unknown;
  try {
    f = JSON.parse(raw);
  } catch {
    return bad;
  }
  if (!isObj(f)) return bad;
  const meta = isObj(f.meta) && Number.isFinite(f.meta.savedAt) ? (f.meta as unknown as SaveMeta) : null;
  if (Math.max(saveVersion(f.state), saveVersion(f.meta)) > SAVE_VERSION) return { ...bad, state: 'newer', meta };
  const s = f.state;
  if (!meta || !isObj(s) || !NEEDED.every((k) => isObj(s[k])) || !sound(newGameState() as unknown as Obj, s)) return bad;
  // every XP gain compares with it (null is what JSON makes of NaN, and counts as level 0)
  const level = (s.robot as Obj | undefined)?.level ?? null;
  if (level !== null && !Number.isFinite(level)) return bad;
  return { slot, state: 'ok', raw, meta, file: f as unknown as SaveFile<GameState> };
}

const seen = new Map<AnySlot, SlotInfo>();

/** What a slot holds. Parsed again only when its text changed, so menus may ask every frame. Do not change the result. */
export function readSlot(store: SaveStore, slot: AnySlot): SlotInfo {
  let raw: string | null = null;
  try {
    raw = kv(store).getItem(key(slot));
  } catch (e) {
    console.warn(`[save] read ${slot} failed`, e);
  }
  if (!raw) return { slot, state: 'empty', raw: null, meta: null, file: null };
  let info = seen.get(slot);
  if (info?.raw !== raw) seen.set(slot, (info = parse(slot, raw)));
  return info;
}

/** Why a slot cannot be loaded, for the player (null = it can, or it is empty). */
export function slotProblem(info: SlotInfo): string | null {
  if (info.state === 'newer') return 'Made by a newer version of SIGNALFALL. Update the game to load it. The save is unchanged.';
  if (info.state === 'unreadable') return 'This save is damaged and cannot be read.';
  return null;
}

/** A time for the next save: now, but always after every save already there, so the last one written is the newest. */
export function nextStamp(store: SaveStore): number {
  return Math.max(Date.now(), ...ALL_SLOTS.map((s) => (readSlot(store, s).meta?.savedAt ?? 0) + 1));
}

/** A copy of every slot, to try a switch on before asking about it. */
export function rehearsal(store: SaveStore): SaveStore {
  const copy = memoryStorage();
  for (const s of ALL_SLOTS) {
    const { raw } = readSlot(store, s);
    if (raw) copy.setItem(key(s), raw);
  }
  return new SaveStore(copy);
}

// ───────────────────────────── kept games ─────────────────────────────

/** Kept games, newest first (without a copy of what the autosave holds right now). */
export function keptGames(store: SaveStore): SlotInfo[] {
  const auto = readSlot(store, 'autosave').raw;
  return KEPT_SLOTS.map((s) => readSlot(store, s))
    .filter((k) => k.state !== 'empty' && k.raw !== auto)
    .sort((a, b) => (b.meta?.savedAt ?? 0) - (a.meta?.savedAt ?? 0));
}

/** One playthrough. Older saves have no id: the player and robot stand in for it. */
function journey(k: SlotInfo): string {
  const s = k.file!.state;
  return String(s.ext?.[JOURNEY] ?? [s.player.name, s.player.role, s.robot?.name].join('|'));
}

/** Which kept game makes room: a damaged one, else the least played of a playthrough kept twice, else the least played. */
function leastWorth(held: SlotInfo[], incoming: SlotInfo): SlotInfo | null {
  const bad = held.find((k) => k.state === 'unreadable');
  if (bad || incoming.state === 'unreadable') return bad ?? null;
  const ok = held.filter((k) => k.state === 'ok');
  const twice = ok.filter((k) => ok.some((o) => o !== k && journey(o) === journey(k)));
  return (twice.length ? twice : ok).sort((a, b) => a.meta!.playtimeSec - b.meta!.playtimeSec)[0] ?? null;
}

/** What replacing the autosave takes. */
export interface Handover {
  autosave: SlotInfo;
  /** Where its copy goes. Null: it is already kept, or there is no room. */
  to: KeptSlot | null;
  /** The kept games given up for it, if all places are taken. */
  drops: SlotInfo[];
  /** The autosave stays recoverable. Only a damaged one may be replaced without that. */
  kept: boolean;
}

/** While one game makes way for another. */
export interface Switching {
  /** Line of the game about to be loaded. */
  loading?: unknown;
  /** Kept a moment ago: it does not make room for the next one. */
  spare?: SlotInfo;
}

/** Someone else's autosave that a state continuing from `line` would replace. Null: empty, or its own. */
export function planHandover(store: SaveStore, line: unknown, { loading = line, spare }: Switching = {}): Handover | null {
  const autosave = readSlot(store, 'autosave');
  if (autosave.state === 'empty' || (autosave.state === 'ok' && autosave.meta!.savedAt === line)) return null;
  const all = KEPT_SLOTS.map((s) => readSlot(store, s));
  if (all.some((k) => k.raw === autosave.raw)) return { autosave, to: null, drops: [], kept: true };
  // a kept game that is being continued, or is about to be, leaves the list by itself: it is never dropped here
  const staying = all.filter((k) => k.state !== 'empty' && !(k.state === 'ok' && [line, loading].includes(k.meta!.savedAt)));
  const free = staying.length < KEPT_MAX ? all.find((k) => k.state === 'empty') : undefined;
  const drop = free ? null : leastWorth(staying.filter((k) => k.raw !== spare?.raw), autosave);
  const to = ((free ?? drop)?.slot ?? null) as KeptSlot | null;
  return { autosave, to, drops: drop ? [drop] : [], kept: to !== null };
}

/** Copy someone else's autosave to a kept slot. False: it could not be kept, so the autosave must not be replaced. */
export function keepAutosave(store: SaveStore, line: unknown, during?: Switching): boolean {
  const h = planHandover(store, line, during);
  if (!h) return true;
  const damaged = h.autosave.state === 'unreadable'; // nothing in it can be played: worth a free place, not a stop
  if (!h.to) return h.kept || damaged;
  try {
    kv(store).setItem(key(h.to), h.autosave.raw!);
    return kv(store).getItem(key(h.to)) === h.autosave.raw || damaged;
  } catch (e) {
    console.warn('[save] the autosave could not be kept', e);
    return damaged;
  }
}

/** "Halcyon — Day 40" for a loadable save. */
function placeOf(info: SlotInfo): string {
  return info.meta?.label?.split(' • ')[0] || 'no label';
}

/** The kept games given up for a new one, for the questions around a switch: ` in place of the kept game …` ('' if none). */
export function dropsText(h: Handover | null, how = 'in place of'): string {
  if (!h?.drops.length) return '';
  return ` ${how} ${h.drops.map((k) => (k.state === 'ok' ? `the kept game ${placeOf(k)}` : 'a damaged save')).join(' and ')}`;
}

/** What becomes of the replaced autosave, for the question asked before the switch. */
export function handoverText(h: Handover): string {
  const { state } = h.autosave;
  if (!h.kept) return state === 'unreadable' ? 'The autosave is damaged and will be replaced.' : 'There is no room to keep the autosave.';
  const name = state === 'ok' ? `The autosave (${placeOf(h.autosave)})` : state === 'newer' ? 'The autosave from a newer version' : 'The damaged autosave';
  return `${name} is kept in the Load list${dropsText(h)}.`;
}

/** What it means for the other game (`who`) if that autosave could not be kept ('' if nothing). */
export function stuckText(h: Handover | null, who: string): string {
  return h ? `${who} cannot autosave${dropsText(h, 'without giving up')}.` : '';
}

/** The kept game with this savedAt goes on in the autosave now: take it off the list, unless it is about to be loaded. */
export function dropContinued(store: SaveStore, line: unknown, loading?: unknown): void {
  for (const s of KEPT_SLOTS) {
    const k = readSlot(store, s);
    if (k.state !== 'ok' || k.meta!.savedAt !== line || line === loading) continue;
    try {
      kv(store).removeItem(key(s));
    } catch (e) {
      console.warn(`[save] remove ${s} failed`, e);
    }
  }
}

// ───────────────────────────── browser storage ─────────────────────────────

function browserStore(): KVStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // blocked
  }
}

/**
 * The engine falls back to session memory when a test write fails at boot. Full storage fails that write too, yet its
 * saves can still be read, and often replaced in place. Use it if it holds any, so Continue does not claim there are none.
 */
export function useFullStorage(store: SaveStore): void {
  const real = browserStore();
  if (!real || kv(store) === real) return;
  try {
    if (ALL_SLOTS.some((s) => real.getItem(key(s)))) store['store'] = real;
  } catch {
    /* not readable either */
  }
}

/** Saves live in memory only: the browser gave no storage. */
export function sessionOnly(store: SaveStore): boolean {
  return typeof window !== 'undefined' && kv(store) !== browserStore();
}
