// SIGNALFALL game layer: the single GameState and every helper that reads or changes it.
// Import from '@/game' (the barrel). Call installGame(engine) once at boot (src/main.ts does it).
//
// The state object is created once and mutated in place (newGame/load replace its contents, never the object),
// so a reference taken with gs() stays valid for the whole session.

import type { Engine, SaveSlot, SaveStore } from '../engine';
import { SAVE_SLOTS } from '../engine/core/save';
import { newGameState, ROLE_LABEL, SAVE_VERSION, type GameState, type LogEntry, type Role } from '../contracts/state';
import { MAX_LEVEL } from '../contracts/battle';
import { ITEMS, type ItemDef } from '../contracts/gameplay';
import type { JingleId } from '../contracts/audio';
import { move, xpForLevel } from '../systems/battle';
import { mendSave } from './ext/mend';
import { askMoves, fixMoves, learnAtLevel, recoverMoves } from './ext/moves';
import { migrate } from './migrate';
import {
  dropContinued, JOURNEY, keepAutosave, keptGames, LINE, nextStamp, planHandover, readSlot, rehearsal,
  type AnySlot, type Handover, type SlotInfo,
} from './saves';

let E: Engine | null = null;
const S: GameState = newGameState();

/** The live game state (same object for the whole session). */
export function gs(): GameState {
  return S;
}

/** The engine the game layer was installed on. */
export function eng(): Engine {
  if (!E) throw new Error('[game] installGame(engine) has not run');
  return E;
}

/** Internal: bind the engine (called by installGame). */
export function bindEngine(e: Engine): void {
  E = e;
}

/** Scenes that autosave on entry and can be resumed with Continue. */
export const GAMEPLAY_SCENES: readonly string[] = ['earth', 'phoenix', 'nova', 'stationx', 'ship', 'galaxy', 'planet', 'finale'];

// ───────────────────────────── state replacement ─────────────────────────────

/** Replace the state's contents in place (keeps every reference valid). */
export function replaceState(next: GameState): void {
  const tgt = S as unknown as Record<string, unknown>;
  for (const k of Object.keys(tgt)) delete tgt[k];
  Object.assign(tgt, next);
}

function isObj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/** Deep-merge a loaded save onto defaults so older saves gain new fields. Arrays and scalars replace. */
function mergeDeep(base: Record<string, unknown>, over: Record<string, unknown>): Record<string, unknown> {
  for (const [k, v] of Object.entries(over)) {
    if (v === undefined) continue;
    const b = base[k];
    if (isObj(b) && isObj(v) && !['flags', 'inventory', 'ext', 'skillRanks'].includes(k)) base[k] = mergeDeep({ ...b }, v);
    else base[k] = JSON.parse(JSON.stringify(v));
  }
  return base;
}

/** Fresh game: default state, then the newgame scene fills in the player. */
export function newGame(): void {
  replaceState(newGameState());
  S.player.outfit = 'cadet';
  S.location = { scene: 'newgame' };
  S.ext[JOURNEY] = Date.now(); // save bookkeeping only, never read by the simulation
  recoverMoves(S); // nothing to recover: marks this game as complete
  emitChange();
}

// ───────────────────────────── change notification ─────────────────────────────

type ChangeFn = () => void;
const changeFns: ChangeFn[] = [];
/** Called after any look/name/role change (speakers and sprites refresh on it). */
export function onStateChange(fn: ChangeFn): void {
  changeFns.push(fn);
}
export function emitChange(): void {
  for (const f of changeFns) {
    try {
      f();
    } catch (e) {
      console.error('[game] state change listener threw', e);
    }
  }
}

// ───────────────────────────── flags ─────────────────────────────

export function flag(k: string): boolean | number | string | undefined {
  return S.story.flags[k];
}
export function isFlag(k: string): boolean {
  return !!S.story.flags[k];
}
export function setFlag(k: string, v: boolean | number | string = true): void {
  S.story.flags[k] = v;
}

// ───────────────────────────── items ─────────────────────────────

export function itemDef(id: string): ItemDef | undefined {
  return ITEMS.find((i) => i.id === id);
}

export function count(id: string): number {
  return S.inventory[id] ?? 0;
}
export function hasItem(id: string, n = 1): boolean {
  return count(id) >= n;
}

/** Add n of an item (fuel cells go straight to the ship). Shows a toast unless silent. */
export function addItem(id: string, n = 1, opts: { silent?: boolean } = {}): void {
  const def = itemDef(id);
  if (!def) {
    E?.warnOnce(`item:${id}`, `[game] addItem: unknown item "${id}"`);
  }
  if (n <= 0) return;
  if (id === 'fuel_cell') {
    addFuel(n);
  } else {
    S.inventory[id] = count(id) + n;
  }
  if (!opts.silent && E) {
    const name = def?.name ?? id;
    E.ui.toast(n > 1 ? `${name} ×${n}` : `Got: ${name}`, def?.icon);
    sfxSafe(def && def.rarity >= 3 ? 'pickup_rare' : 'pickup');
  }
}

/** Remove up to n; returns how many were removed. */
export function removeItem(id: string, n = 1): number {
  const have = count(id);
  const take = Math.min(have, Math.max(0, n));
  if (have - take <= 0) delete S.inventory[id];
  else S.inventory[id] = have - take;
  return take;
}

// ───────────────────────────── objective + log ─────────────────────────────

/** Set (or clear with null) the objective. Stored in state and shown by the engine's tracker. */
export function setObjective(text: string | null, target?: { scene: string; x: number; z: number } | null): void {
  S.story.objective = text;
  S.story.objectiveTarget = target ?? null;
  if (E) {
    E.ui.objective = text;
    E.ui.objectiveDetail = null;
  }
}

/** Re-show the stored objective (the engine clears the tracker on every scene change). */
export function showObjective(): void {
  if (E) E.ui.objective = S.story.objective;
}

export function log(kind: LogEntry['kind'], text: string): void {
  S.story.log.push({ day: S.clock.day, kind, text });
  if (S.story.log.length > 200) S.story.log.splice(0, S.story.log.length - 200);
}

// ───────────────────────────── health ─────────────────────────────

export function setHealth(v: number): void {
  S.player.health = Math.max(0, Math.min(100, Math.round(v)));
}
export function heal(n: number): void {
  setHealth(S.player.health + n);
}
export function damage(n: number): void {
  setHealth(S.player.health - n);
}

// ───────────────────────────── robot ─────────────────────────────

/** XP needed to reach the next level (null at max). */
export function xpForNext(level = S.robot.level): number | null {
  return level >= MAX_LEVEL ? null : xpForLevel(level + 1);
}

/** Give robot XP; handles level-ups (toast + jingle 'level_up') and the moves they bring. Returns levels gained. */
export function addRobotXp(n: number): number {
  if (n <= 0) return 0;
  S.robot.xp += n;
  let gained = 0;
  const learned: string[] = [];
  for (;;) {
    const need = xpForNext();
    if (need === null || !(S.robot.xp >= need)) break; // also ends on a number that is none
    if (!gained) fixMoves(S);
    S.robot.level++;
    gained++;
    learned.push(...learnAtLevel(S, S.robot.level));
    S.robot.integrityMax += 5;
    S.robot.energyMax += 5;
    S.robot.integrity = S.robot.integrityMax;
    S.robot.energy = S.robot.energyMax;
  }
  if (gained && E) {
    E.ui.toast(`${S.robot.name || 'Robot'} reached level ${S.robot.level}!`, 'i_star');
    jingleSafe('level_up');
    log('note', `${S.robot.name} reached level ${S.robot.level}.`);
    for (const id of learned) E.ui.toast(`${S.robot.name || 'Robot'} learned ${move(id).name}!`, 'i_star');
    askMoves(E, gs);
  }
  return gained;
}

// ───────────────────────────── ship resources ─────────────────────────────

export function addScrap(n: number): void {
  S.ship.scrap = Math.max(0, S.ship.scrap + n);
}
export function spendScrap(n: number): boolean {
  if (S.ship.scrap < n) return false;
  S.ship.scrap -= n;
  return true;
}
export function addFuel(n: number): void {
  S.ship.fuel = Math.max(0, S.ship.fuel + n);
}
export function spendFuel(n = 1): boolean {
  if (S.ship.fuel < n) return false;
  S.ship.fuel -= n;
  return true;
}

// ───────────────────────────── clock ─────────────────────────────

export function clockText(minutes = S.clock.minutes): string {
  const m = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
export function advanceMinutes(n: number): void {
  S.clock.minutes += n;
  while (S.clock.minutes >= 1440) {
    S.clock.minutes -= 1440;
    S.clock.day++;
  }
}
export function setClock(day: number, minutes: number): void {
  S.clock.day = day;
  S.clock.minutes = minutes;
}
/** Sleep: advance to the next morning (07:00). */
export function nextMorning(): void {
  S.clock.day++;
  S.clock.minutes = 7 * 60;
}

// ───────────────────────────── text vars ─────────────────────────────

export function textVars(): Partial<Record<string, string>> {
  return {
    player: S.player.name || 'Specialist',
    robot: S.robot.name || 'your robot',
    partner: S.partner.name ? S.partner.name.split(' ')[0] : 'Juno',
    role: S.player.role ? ROLE_LABEL[S.player.role] : 'Specialist',
    partnerRobot: S.partner.robotName || 'their robot',
  };
}

// ───────────────────────────── save / load ─────────────────────────────

function saveLabel(): string {
  const where: Record<string, string> = {
    earth: 'Cape Meridian', phoenix: 'The Phoenix', nova: 'Nova Galactica', stationx: 'Station X',
    ship: 'Galactic Cruiser', galaxy: 'Galactic Cruiser', travel: 'Galactic Cruiser', planet: 'Halcyon',
    finale: "Cantor's Deep",
  };
  const r = S.player.role ? ` • ${ROLE_LABEL[S.player.role as Role]}` : '';
  return `${where[S.location.scene] ?? S.location.scene} — Day ${S.clock.day}${r}`;
}

/**
 * Write the live state into `store`: the autosave only once another game's is kept, and then the kept game it continues
 * leaves the list. `loading`: the line of the game about to be loaded. Returns the savedAt, or null if nothing was written.
 */
function put(store: SaveStore, slot: SaveSlot, loading?: unknown): number | null {
  const auto = slot === 'autosave';
  const line = S.ext[LINE];
  if (auto && !keepAutosave(store, line, { loading })) return null;
  const savedAt = nextStamp(store);
  const state = JSON.parse(JSON.stringify(S)) as GameState;
  if (auto) state.ext[LINE] = savedAt;
  const meta = { savedAt, label: saveLabel(), scene: S.location.scene, playtimeSec: Math.floor(S.playtimeSec), version: SAVE_VERSION };
  if (!store.write(slot, state, meta)) return null;
  if (auto) dropContinued(store, line, loading);
  return savedAt;
}

let saveFailed = false;

/**
 * Write the live state to a slot. Returns false, and tells the player, if nothing was written: storage is full or
 * blocked, the slot belongs to a newer version of the game, or an autosave of another game could not be kept first.
 * `loading`: see put().
 */
export function save(slot: SaveSlot, loading?: unknown): boolean {
  if (!E) return false;
  if (slot !== 'autosave' && readSlot(E.save, slot).state === 'newer') {
    E.ui.toast('Not saved: that slot belongs to a newer version of the game.', 'i_alert');
    return false;
  }
  // remember exactly where the player stands so Continue returns them there (GameScene.spawnParty)
  const cur = E.current as unknown as { id?: string; player?: { x: number; z: number } | null } | null;
  if (cur && cur.id === S.location.scene && cur.player) {
    S.location.x = Math.round(cur.player.x * 100) / 100;
    S.location.z = Math.round(cur.player.z * 100) / 100;
  }
  const auto = slot === 'autosave';
  const savedAt = put(E.save, slot, loading);
  const ok = savedAt !== null;
  // the autosave tries again at every new place: say it once, until one works
  if (!ok && (!auto || !saveFailed)) E.ui.toast(`${auto ? 'Autosave failed' : 'Not saved'}: browser storage is full or blocked.`, 'i_alert');
  if (auto) {
    saveFailed = !ok;
    if (ok) S.ext[LINE] = savedAt;
  }
  return ok;
}

/** Autosave if the location is a gameplay scene. */
export function autosave(): boolean {
  if (!GAMEPLAY_SCENES.includes(S.location.scene)) return false;
  return save('autosave');
}

/**
 * Load a stored game into the live state: a slot, or what slotInfo() said it held when the player was asked, so nothing
 * that happens to the slot in between can load another game. Returns false, changing nothing, if it is empty, damaged
 * or from a newer version.
 */
export function load(from: AnySlot | SlotInfo): boolean {
  if (!E) return false;
  const { slot, file } = infoOf(from);
  if (!file) return false;
  const merged = mergeDeep(newGameState() as unknown as Record<string, unknown>, migrate(file.state as unknown as Record<string, unknown>)) as unknown as GameState;
  merged.version = SAVE_VERSION;
  // a numbered slot carries the autosave it continues from; an autosave or kept game is that point itself
  if (!slot.startsWith('slot')) merged.ext[LINE] = file.meta.savedAt;
  mendSave(E, merged);
  replaceState(merged);
  askMoves(E, gs);
  emitChange();
  return true;
}

/** What a slot holds, and why it may not load. Cheap enough to ask every frame. */
export function slotInfo(slot: AnySlot): SlotInfo {
  return readSlot(eng().save, slot);
}
const infoOf = (from: AnySlot | SlotInfo): SlotInfo => (typeof from === 'string' ? slotInfo(from) : from);

/** Games set aside when another one took over the autosave, newest first. */
export function keptSaves(): SlotInfo[] {
  return keptGames(eng().save);
}

/** The running game's own last autosave, wherever it is stored now: loading it gives up what came after. */
export function isOwnAutosave(info: SlotInfo): boolean {
  return info.state === 'ok' && !info.slot.startsWith('slot') && info.meta!.savedAt === S.ext[LINE];
}

/**
 * The autosave that going on from a stored game (null: a new one) replaces, where it is kept, and which kept games make
 * room. Null: nothing is replaced. `asideFirst`: the running game is set aside before (see setAside).
 */
export function planSwitch(to: AnySlot | SlotInfo | null, asideFirst = false): Handover | null {
  const store = eng().save;
  const loading = lineOf(to);
  if (!asideFirst) return planHandover(store, loading);
  const trial = rehearsal(store);
  const other = readSlot(trial, 'autosave');
  const first = planHandover(trial, S.ext[LINE], { loading });
  put(trial, 'autosave', loading);
  const then = planHandover(trial, loading, { spare: other });
  return then && { ...then, drops: [...(first?.drops ?? []), ...then.drops] };
}

/** Keep that autosave now, before switching. False: there is no room, and the other game will not be able to autosave. */
export function keepBeforeSwitch(to: AnySlot | SlotInfo | null): boolean {
  return keepAutosave(eng().save, lineOf(to));
}

/**
 * Autosave the running game and keep that autosave, so the game `to` can take over. 'autosave': it is saved there, but
 * there is no room for the copy, so `to` will not be able to autosave. 'lost': it could not be saved at all.
 */
export function setAside(to: AnySlot | SlotInfo): 'kept' | 'autosave' | 'lost' {
  const loading = lineOf(to);
  const other = slotInfo('autosave');
  if (!GAMEPLAY_SCENES.includes(S.location.scene) || !save('autosave', loading)) return 'lost';
  return keepAutosave(eng().save, loading, { spare: other }) ? 'kept' : 'autosave';
}

/** The autosave a stored game continues from. */
function lineOf(from: AnySlot | SlotInfo | null): unknown {
  if (!from) return null;
  const { slot, file } = infoOf(from);
  return slot.startsWith('slot') ? file?.state.ext?.[LINE] : file?.meta.savedAt;
}

const resumable = (i: SlotInfo): boolean => i.state === 'ok' && GAMEPLAY_SCENES.includes(i.meta!.scene);

/** The newest of the autosave and the numbered slots that `test` accepts. */
function newest(test: (i: SlotInfo) => boolean): SlotInfo | null {
  const at = (i: SlotInfo) => i.meta?.savedAt ?? Infinity; // only a newer version may leave it out
  return E ? SAVE_SLOTS.map(slotInfo).filter(test).sort((a, b) => at(b) - at(a))[0] ?? null : null;
}

/** Newest save slot that holds a gameplay location, or null. */
export function latestSave(): SaveSlot | null {
  return (newest(resumable)?.slot ?? null) as SaveSlot | null;
}

/** The newest save if a newer version of the game wrote it: Continue must not go on from an older one unasked. */
export function newerSave(): SlotInfo | null {
  const top = newest((i) => i.state === 'newer' || resumable(i));
  return top?.state === 'newer' ? top : null;
}

export function hasSave(): boolean {
  return latestSave() !== null;
}

/** Load a stored game and go to its scene. Returns false, changing nothing, if it cannot be loaded. */
export function resumeSave(from: AnySlot | SlotInfo): boolean {
  if (!E || !load(from)) return false;
  const sc = GAMEPLAY_SCENES.includes(S.location.scene) ? S.location.scene : 'earth';
  E.goto(sc, { resume: true }, 'fade');
  return true;
}

/** Load the newest save and go to its scene. Returns false if there is none, or a newer version wrote it. */
export function continueGame(): boolean {
  const slot = latestSave();
  return !!slot && !newerSave() && resumeSave(slot);
}

// ───────────────────────────── audio helpers ─────────────────────────────

export function sfxSafe(id: Parameters<Engine['audio']['sfx']>[0], opts?: { volume?: number; pitch?: number }): void {
  try {
    E?.audio.sfx(id, opts);
  } catch (e) {
    console.warn('[game] sfx failed', e);
  }
}
export function jingleSafe(id: JingleId): void {
  try {
    E?.audio.jingle(id);
  } catch (e) {
    console.warn('[game] jingle failed', e);
  }
}
