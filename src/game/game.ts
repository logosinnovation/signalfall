// SIGNALFALL game layer: the single GameState and every helper that reads or changes it.
// Import from '@/game' (the barrel). Call installGame(engine) once at boot (src/main.ts does it).
//
// The state object is created once and mutated in place (newGame/load replace its contents, never the object),
// so a reference taken with gs() stays valid for the whole session.

import type { Engine, SaveSlot } from '../engine';
import { newGameState, ROLE_LABEL, SAVE_VERSION, type GameState, type LogEntry, type Role } from '../contracts/state';
import { ITEMS, ROBOT_XP_TABLE, type ItemDef } from '../contracts/gameplay';
import type { JingleId } from '../contracts/audio';
import { migrate } from './migrate';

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
  return level >= 10 ? null : ROBOT_XP_TABLE[level + 1] ?? null;
}

/** Give robot XP; handles level-ups (toast + jingle 'level_up'). Returns levels gained. */
export function addRobotXp(n: number): number {
  if (n <= 0) return 0;
  S.robot.xp += n;
  let gained = 0;
  for (;;) {
    const need = xpForNext();
    if (need === null || S.robot.xp < need) break;
    S.robot.level++;
    gained++;
    S.robot.integrityMax += 5;
    S.robot.energyMax += 5;
    S.robot.integrity = S.robot.integrityMax;
    S.robot.energy = S.robot.energyMax;
  }
  if (gained && E) {
    E.ui.toast(`${S.robot.name || 'Robot'} reached level ${S.robot.level}!`, 'i_star');
    jingleSafe('level_up');
    log('note', `${S.robot.name} reached level ${S.robot.level}.`);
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

export function save(slot: SaveSlot): boolean {
  if (!E) return false;
  // remember exactly where the player stands so Continue returns them there (GameScene.spawnParty)
  const cur = E.current as unknown as { id?: string; player?: { x: number; z: number } | null } | null;
  if (cur && cur.id === S.location.scene && cur.player) {
    S.location.x = Math.round(cur.player.x * 100) / 100;
    S.location.z = Math.round(cur.player.z * 100) / 100;
  }
  return E.save.write(slot, JSON.parse(JSON.stringify(S)) as GameState, {
    label: saveLabel(),
    scene: S.location.scene,
    playtimeSec: Math.floor(S.playtimeSec),
    version: SAVE_VERSION,
  });
}

/** Autosave if the location is a gameplay scene. */
export function autosave(): boolean {
  if (!GAMEPLAY_SCENES.includes(S.location.scene)) return false;
  return save('autosave');
}

/** Load a slot into the live state. Returns false if the slot is empty or unreadable. */
export function load(slot: SaveSlot): boolean {
  if (!E) return false;
  const f = E.save.read<GameState>(slot);
  if (!f || !isObj(f.state)) return false;
  const merged = mergeDeep(newGameState() as unknown as Record<string, unknown>, migrate(f.state as unknown as Record<string, unknown>)) as unknown as GameState;
  merged.version = SAVE_VERSION;
  replaceState(merged);
  emitChange();
  return true;
}

/** Newest save slot that holds a gameplay location, or null. */
export function latestSave(): SaveSlot | null {
  if (!E) return null;
  const list = E.save.list();
  let best: { slot: SaveSlot; at: number } | null = null;
  for (const [slot, meta] of Object.entries(list) as [SaveSlot, { savedAt: number; scene: string } | null][]) {
    if (!meta || !GAMEPLAY_SCENES.includes(meta.scene)) continue;
    if (!best || meta.savedAt > best.at) best = { slot, at: meta.savedAt };
  }
  return best?.slot ?? null;
}

export function hasSave(): boolean {
  return latestSave() !== null;
}

/** Load the newest save and go to its scene. Returns false if there is none. */
export function continueGame(): boolean {
  const slot = latestSave();
  if (!slot || !load(slot) || !E) return false;
  const sc = GAMEPLAY_SCENES.includes(S.location.scene) ? S.location.scene : 'earth';
  E.goto(sc, { resume: true }, 'fade');
  return true;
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
