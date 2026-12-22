// No save is lost by another one:   npx tsx tests/saves/keep.test.ts
// Loading an older slot, a new game, a second tab, full storage, a stop between two writes, damaged saves and saves
// from a newer version. Everything runs through the game's own newGame/save/autosave/load/continueGame on the engine's
// SaveStore; the storage under it is a map that can be full or stop working. The screens are in screens.test.ts.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { browserStorage, SaveStore, type KVStorage } from '../../src/engine/core/save';
import { newGameState, SAVE_VERSION, type GameState } from '../../src/contracts/state';
import * as G from '../../src/game/game';
import type { Engine } from '../../src/engine/engine';

let failures = 0;
let passes = 0;
function ok(cond: boolean, label: string): void {
  if (cond) passes++;
  else {
    failures++;
    console.log(`FAIL ${label}`);
  }
}
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
console.warn = () => undefined; // refused writes and unreadable saves warn on purpose
let now = 1.8e12;
Date.now = () => (now += 1000); // a clock that moves, however fast this runs

// ───────────────────────────── a browser's storage ─────────────────────────────

/** Like localStorage: a write works completely or throws and changes nothing. */
class Disk implements KVStorage {
  data = new Map<string, string>();
  /** Characters it holds. */
  quota = Infinity;
  /** Changes left before the page dies (every later one is lost). */
  life = Infinity;
  getItem(k: string): string | null {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    if (this.size() - (this.data.get(k)?.length ?? 0) + v.length > this.quota) throw new Error('QuotaExceededError');
    if (this.life-- > 0) this.data.set(k, v);
  }
  removeItem(k: string): void {
    if (this.life-- > 0) this.data.delete(k);
  }
  size(): number {
    return [...this.data.values()].reduce((n, v) => n + v.length, 0);
  }
}

const P = 'signalfall.save.';
let disk = new Disk();
let toasts: string[] = [];
const went: string[] = [];

/** Open the page on a disk: a fresh session that has loaded nothing. */
function open(d = new Disk()): Disk {
  disk = d;
  toasts = [];
  G.bindEngine({
    save: new SaveStore(d),
    ui: { toast: (t: string) => toasts.push(t), objective: null, objectiveDetail: null },
    audio: { sfx: () => undefined, jingle: () => undefined },
    warnOnce: () => undefined,
    goto: (id: string) => went.push(id),
  } as unknown as Engine);
  G.replaceState(newGameState());
  return d;
}

/** Play on to a day in the ship and enter a place there (that is when the game autosaves). */
function playTo(day: number): boolean {
  const s = G.gs();
  if (day > s.clock.day) s.playtimeSec += (day - s.clock.day) * 1800;
  s.clock.day = day;
  s.location = { scene: 'ship' };
  return G.autosave();
}
function startNew(name = 'Avery'): void {
  G.newGame();
  G.gs().player.name = name;
}
const raw = (slot: string): string | null => disk.data.get(P + slot) ?? null;
const dayOf = (text: string | null): number | null => {
  try {
    return (JSON.parse(text ?? '') as { state: GameState }).state.clock.day;
  } catch {
    return null;
  }
};
const slots = (): string[] => [...disk.data.keys()].filter((k) => k.startsWith(P)).map((k) => k.slice(P.length));
const keptDays = (): (number | null)[] => (G.keptSaves?.() ?? []).map((k) => dayOf(k.raw));
/** The player can get this day back: some slot loads it. The live game is put back afterwards. */
function recoverable(day: number, name = ''): boolean {
  const live = clone(G.gs());
  const found = slots().some((s) => dayOf(raw(s)) === day && G.load(s as 'autosave') && G.gs().clock.day === day && (!name || G.gs().player.name === name));
  G.replaceState(live);
  return found;
}

// ───────────────────────────── loading an older slot, a new game ─────────────────────────────

/** Day 40 in the autosave, day 5 of the same game in slot 1. */
function day40(d = new Disk()): Disk {
  open(d);
  startNew();
  playTo(1);
  playTo(5);
  G.save('slot1');
  playTo(40);
  return open(d);
}

{
  day40();
  ok(G.latestSave() === 'autosave' && G.continueGame() && G.gs().clock.day === 40, 'Continue: day 40');
  playTo(40);
  ok(G.load('slot1') && G.gs().clock.day === 5, 'load slot 1: day 5');
  ok(recoverable(40), 'loading alone replaces nothing');
  playTo(5);
  ok(dayOf(raw('autosave')) === 5, 'the autosave follows the loaded game');
  ok(recoverable(40), 'day 40 survives loading an older slot');
  playTo(6);
  playTo(7);
  ok(recoverable(40) && recoverable(7), 'and playing on from there');
  startNew('Bo');
  playTo(1);
  ok(recoverable(40) && recoverable(7), 'day 40 and day 7 survive a new game on top');
  ok(G.latestSave() === 'autosave' && dayOf(raw('autosave')) === 1, 'Continue means the new game');
  ok(JSON.stringify(keptDays()) === '[7,40]', `the kept games are listed, newest first (${JSON.stringify(keptDays())})`);
  // the way back
  const back = (G.keptSaves?.() ?? []).find((k) => dayOf(k.raw) === 40);
  ok(!!back && G.resumeSave(back.slot) && G.gs().clock.day === 40 && went.at(-1) === 'ship', 'a kept game goes on where it was');
  playTo(41);
  ok(recoverable(41) && recoverable(1) && recoverable(7), 'going back loses neither the new game nor the other branch');
  ok(JSON.stringify(keptDays()) === '[1,7]', `the resumed game left the list, the replaced one joined it (${JSON.stringify(keptDays())})`);
}
{
  day40();
  startNew('Bo');
  ok(recoverable(40), 'New Game alone replaces nothing');
  playTo(1);
  ok(recoverable(40, 'Avery') && recoverable(1, 'Bo'), 'day 40 survives a new game');
}
{
  // the ordinary game leaves no copies behind
  day40();
  G.continueGame();
  for (let d = 41; d < 60; d++) playTo(d);
  ok(keptDays().length === 0 && slots().length === 2, 'autosaves of one game replace each other');
  G.save('slot2');
  open(disk);
  ok(G.latestSave() === 'slot2' && G.continueGame(), 'Continue takes a slot saved after the autosave');
  playTo(60);
  ok(keptDays().length === 0, 'going on from a slot saved after the autosave keeps no copy of it');
}
{
  // the computer's clock went back: the last save written is still the latest
  day40();
  now -= 1e9;
  G.load('slot1');
  playTo(6);
  open(disk);
  ok(G.continueGame() && G.gs().clock.day === 6, 'Continue goes on from the last save written, whatever the clock says');
  now += 1e9;
}

// ───────────────────────────── many games ─────────────────────────────

{
  day40();
  let lost = 0;
  for (let i = 1; i <= 20; i++) {
    const last = i > 1 ? `P${i - 1}` : 'Avery';
    startNew(`P${i}`);
    playTo(1 + (i % 3));
    if (!recoverable(40, 'Avery') || !slots().some((s) => (raw(s) ?? '').includes(`"name":"${last}"`))) lost++;
  }
  ok(lost === 0, `20 new games: day 40 and the game before each one stay (${lost} times lost)`);
  ok(keptDays().length === 5, `and only five are kept (${keptDays().length})`);
}
{
  // going back again and again in one game never pushes out another playthrough
  day40();
  startNew('Bo');
  playTo(2);
  G.save('slot2');
  playTo(3);
  for (let i = 0; i < 9; i++) {
    G.load('slot1');
    playTo(10 + i);
  }
  ok(recoverable(3, 'Bo'), 'day 3 of the other playthrough survives nine reloads of this one');
  ok(recoverable(40) && recoverable(18) && recoverable(17), 'so do day 40, this game and the point before the last reload');
  // resuming one of five kept games drops none
  const days = keptDays();
  const pick = (G.keptSaves?.() ?? [])[3];
  ok(days.length === 5 && !!pick && G.load(pick.slot), `five kept (${JSON.stringify(days)})`);
  playTo(50);
  ok(days.filter((_, i) => i !== 3).every((d) => recoverable(d!)) && recoverable(18), `going back to one keeps the other four (${JSON.stringify(keptDays())})`);
}

// ───────────────────────────── two tabs ─────────────────────────────

{
  day40();
  G.continueGame();
  let a = clone(G.gs()), b = clone(G.gs());
  a.player.name = 'TabA';
  b.player.name = 'TabB';
  let bad = 0;
  for (let i = 0; i < 6; i++) {
    G.replaceState(a);
    playTo(41 + i);
    a = clone(G.gs());
    if (i && !recoverable(60 + i, 'TabB')) bad++;
    G.replaceState(b);
    playTo(61 + i);
    b = clone(G.gs());
    if (!recoverable(41 + i, 'TabA')) bad++;
  }
  ok(bad === 0, `two tabs taking turns never lose each other's last autosave (${bad} lost)`);
  ok(keptDays().length === 1, `and leave one kept game, not one per turn (${keptDays().length})`);
}

// ───────────────────────────── two tabs, and Load in one of them ─────────────────────────────

/** A second tab starts these games, one after the other. This tab does not notice. */
function otherTab(...games: [string, number][]): void {
  const live = clone(G.gs());
  for (const [name, day] of games) {
    G.keepBeforeSwitch(null);
    startNew(name);
    playTo(day);
  }
  G.replaceState(live);
}
const slotOf = (day: number): string => slots().find((s) => dayOf(raw(s)) === day) ?? 'none';
/** Load as the pause menu does it (screens.test.ts has the menu itself). Returns the days its question gives up. */
function pauseLoad(slot: string, meanwhile = (): void => undefined): (number | null)[] {
  const target = G.slotInfo(slot as 'slot1');
  const aside = !G.isOwnAutosave(target);
  const drops = (G.planSwitch(target, aside)?.drops ?? []).map((k) => dayOf(k.raw));
  meanwhile();
  if (aside) G.setAside(target);
  else G.keepBeforeSwitch(target);
  G.resumeSave(target);
  return drops;
}
const now_ = (): string => `${G.gs().player.name} day ${G.gs().clock.day}`;
const all = (...games: [string, number][]): boolean => games.every(([name, day]) => recoverable(day, name));

for (const games of [[['Bo', 1]], [['Bo', 1], ['Cy', 3], ['Di', 4], ['Ed', 5], ['Fay', 6]]] as [string, number][][]) {
  const tag = `${games.length} new game(s) in a second tab`;
  day40();
  G.continueGame();
  playTo(40);
  G.gs().clock.day = 43; // since the last autosave
  otherTab(...games);
  const drops = pauseLoad(slotOf(40));
  ok(now_() === 'Avery day 40', `${tag}: loading the own last autosave from the list loads it (${now_()})`);
  ok(recoverable(40) && all(...games) && !drops.length, `${tag}: it and every other game are still there`);
  playTo(41);
  ok(all(['Avery', 41], ...games) && keptDays().length === games.length, `${tag}: also after the next autosave (${JSON.stringify(keptDays())})`);
}
{
  // five kept, none of them this game: setting it aside must not push out the very game that was picked
  open();
  startNew();
  playTo(2);
  otherTab(['Bo', 10], ['Cy', 11], ['Di', 12], ['Ed', 13], ['Fay', 14], ['Gus', 15]);
  ok(JSON.stringify(keptDays()) === '[14,13,12,11,10]', `five kept, a sixth game in the autosave (${JSON.stringify(keptDays())})`);
  G.gs().clock.day = 5;
  const drops = pauseLoad(slotOf(10));
  ok(now_() === 'Bo day 10' && recoverable(10, 'Bo'), `the least played kept game loads (${now_()})`);
  ok(JSON.stringify(drops) === '[11]', `the question names the one that makes room (${JSON.stringify(drops)})`);
  playTo(10);
  ok(all(['Avery', 5], ['Bo', 10], ['Di', 12], ['Ed', 13], ['Fay', 14], ['Gus', 15]), `and nothing else is lost (${JSON.stringify(keptDays())})`);
}
{
  // the autosave is the other tab's game: loading it sets this one aside like any other
  day40();
  G.continueGame();
  playTo(40);
  otherTab(['Bo', 1]);
  G.gs().clock.day = 43;
  pauseLoad('autosave');
  ok(now_() === 'Bo day 1' && all(['Avery', 43], ['Bo', 1]), `loading another tab's autosave keeps the current game (${now_()})`);
  // the other tab goes on with the picked game while the question is open, and its slot is used again
  const slot = slotOf(43);
  pauseLoad(slot, () => {
    const live = clone(G.gs());
    G.keepBeforeSwitch(slot as 'autosave');
    G.load(slot as 'autosave');
    playTo(50);
    G.replaceState(live);
    otherTab(['Cy', 3], ['Di', 4]);
    ok(dayOf(raw(slot)) !== 43, 'the slot holds another game now');
  });
  ok(now_() === 'Avery day 43', `the game that loads is the one that was picked (${now_()})`);
}
{
  // the page dies between any two writes of such a switch
  let steps = 0;
  for (let life = 0; life <= 9; life++) {
    day40();
    G.continueGame();
    playTo(41);
    otherTab(['Bo', 1], ['Cy', 3]);
    G.gs().clock.day = 42;
    const slot = slotOf(1);
    disk.life = life;
    pauseLoad(slot);
    playTo(2);
    const left = disk.life;
    disk.life = Infinity;
    open(disk);
    ok((recoverable(41, 'Avery') || recoverable(42, 'Avery')) && (recoverable(1, 'Bo') || recoverable(2, 'Bo')) && recoverable(3, 'Cy'), `two tabs, page dies after ${life} writes: all three games are there`);
    steps = life;
    if (left > 0) break;
  }
  ok(steps >= 4 && steps < 9, `two tabs: every stop was tried (${steps})`);
}

// ───────────────────────────── a stop between any two writes ─────────────────────────────

{
  const actions: [string, () => void, [number, string][]][] = [
    ['new game', () => { startNew('Bo'); playTo(1); playTo(2); }, [[40, 'Avery']]],
    ['load slot 1', () => { G.load('slot1'); playTo(6); playTo(7); }, [[40, 'Avery']]],
    ['back to the kept game', () => { G.load((G.keptSaves?.()[0]?.slot ?? 'slot1') as 'slot1'); playTo(40); }, [[40, 'Avery'], [2, 'Bo']]],
  ];
  for (const [what, act, must] of actions) {
    let steps = 0;
    for (let life = 0; life <= 8; life++) {
      day40();
      if (must.length > 1) {
        startNew('Bo');
        playTo(2);
        open(disk);
      }
      disk.life = life;
      act();
      const left = disk.life;
      disk.life = Infinity;
      open(disk);
      ok(must.every(([d, n]) => recoverable(d, n)), `${what}, page dies after ${life} writes: ${must.map(([d, n]) => `${n} day ${d}`).join(' and ')} still there`);
      ok(!!G.latestSave() && G.continueGame(), `${what}, page dies after ${life} writes: Continue works`);
      steps = life;
      if (left > 0) break;
    }
    ok(steps >= 2 && steps < 8, `${what}: every stop was tried (${steps})`);
  }
}

// ───────────────────────────── full or failing storage ─────────────────────────────

{
  day40();
  const before = raw('autosave');
  disk.quota = disk.size() + 200; // no room for a second copy
  startNew('Bo');
  ok(!playTo(1), 'full: the new game reports that it could not autosave');
  ok(!playTo(2) && raw('autosave') === before && recoverable(40), 'full: day 40 is not touched');
  ok(toasts.length === 1 && /full/.test(toasts[0]!), `full: the player is told once (${toasts.length})`);
  ok(!G.save('slot3') && toasts.length === 2, 'full: a slot save that fails says so every time');
  disk.quota = Infinity;
  ok(playTo(3) && recoverable(40) && recoverable(3, 'Bo'), 'room again: both games are saved');
  disk.quota = 0;
  playTo(4);
  ok(toasts.length === 3, 'a new failure is told again');
}
{
  day40();
  G.continueGame();
  disk.quota = disk.size() + 200;
  ok(playTo(41) && dayOf(raw('autosave')) === 41, 'full: the game in the autosave still saves in place');
  const line = clone(G.gs());
  disk.quota = 0;
  ok(!playTo(42), 'a failed autosave reports it');
  disk.quota = Infinity;
  G.gs().clock.day = line.clock.day;
  ok(playTo(43) && keptDays().length === 0, 'and the game still knows its own autosave afterwards');
}

{
  // full before the game starts: the engine's test write fails and it falls back to memory, which holds nothing
  const { useFullStorage } = await import('../../src/game/saves').catch(() => ({ useFullStorage: () => undefined })) as { useFullStorage(s: SaveStore): void };
  const boot = (d: KVStorage): SaveStore => {
    Object.defineProperty(globalThis, 'localStorage', { value: d, configurable: true });
    const store = new SaveStore(browserStorage());
    G.bindEngine({ ...(G.eng() as unknown as object), save: store } as unknown as Engine);
    useFullStorage(store); // as installGame does
    return store;
  };
  const full = day40();
  full.quota = full.size();
  boot(full);
  ok(G.continueGame() && G.gs().clock.day === 40, 'full at the start: Continue still finds day 40');
  ok(playTo(40) && dayOf(raw('autosave')) === 40, 'full at the start: and it still saves in place');
  const none = open();
  none.quota = 0; // a private window: reads as empty, takes nothing
  const store = boot(none);
  startNew();
  ok(playTo(2) && store.exists('autosave') && G.latestSave() === 'autosave', 'blocked: saves last for the session');
  Reflect.deleteProperty(globalThis, 'localStorage');
}

// ───────────────────────────── saves from a newer version ─────────────────────────────

/** Rewrite a stored slot as a later version of the game would have written it. */
function age(slot: string, where: 'state' | 'meta' | 'both', shape: 'same' | 'changed' = 'same'): string {
  const f = JSON.parse(raw(slot)!) as { meta: Record<string, unknown>; state: Record<string, unknown> };
  if (where !== 'meta') f.state.version = SAVE_VERSION + 1;
  if (where !== 'state') f.meta.version = SAVE_VERSION + 1;
  if (shape === 'changed') Object.assign(f.state, { player: 'moved elsewhere', story: undefined });
  const text = JSON.stringify(f);
  disk.data.set(P + slot, text);
  return text;
}
for (const [where, shape] of [['state', 'same'], ['meta', 'same'], ['both', 'changed']] as const) {
  const tag = `newer (${where}, ${shape} shape)`;
  day40();
  const text = age('autosave', where, shape);
  G.gs().clock.day = 3;
  const live = JSON.stringify(G.gs());
  ok(!G.load('autosave'), `${tag}: refused`);
  ok(JSON.stringify(G.gs()) === live, `${tag}: the running game is unchanged`);
  const gone = went.length;
  ok(!G.continueGame() && went.length === gone, `${tag}: Continue does not go on from an older save instead`);
  ok(/newer version/.test(G.newerSave?.() ? 'newer version' : ''), `${tag}: and can say why`);
  ok(raw('autosave') === text, `${tag}: the save is untouched`);
  // this version plays on beside it
  startNew('Bo');
  ok(playTo(1), `${tag}: a new game can autosave`);
  ok(slots().some((s) => raw(s) === text), `${tag}: the newer save is kept byte for byte`);
  ok(G.continueGame() && G.gs().player.name === 'Bo', `${tag}: Continue is the new game now`);
}
{
  day40();
  const text = age('slot1', 'both');
  ok(!G.load('slot1'), 'newer slot: refused');
  G.continueGame();
  ok(G.gs().clock.day === 40, 'newer slot that is not the latest save: Continue works');
  ok(!G.save('slot1') && raw('slot1') === text, 'newer slot: not overwritten');
  ok(toasts.some((t) => /newer version/.test(t)), 'newer slot: the player is told');
  const auto = age('autosave', 'both');
  for (let i = 0; i < 12; i++) {
    startNew(`P${i}`);
    playTo(1);
  }
  ok(slots().some((s) => raw(s) === auto), 'twelve new games never push a newer save out');
}

// ───────────────────────────── damaged saves ─────────────────────────────

{
  day40();
  const good = raw('autosave')!;
  const f = JSON.parse(good) as { meta: object; state: Record<string, unknown> };
  const broken: Record<string, string> = {
    'cut off': good.slice(0, good.length >> 1),
    'not a save': '"hello"',
    'no state': JSON.stringify({ meta: f.meta }),
    'an empty state': JSON.stringify({ meta: f.meta, state: {} }),
    'no player': JSON.stringify({ meta: f.meta, state: { ...f.state, player: null } }),
    'a crew that is no list': JSON.stringify({ meta: f.meta, state: { ...f.state, ship: { ...(f.state.ship as object), crew: 7 } } }),
    'a robot level that is text': JSON.stringify({ meta: f.meta, state: { ...f.state, robot: { ...(f.state.robot as object), level: 'x' } } }),
  };
  for (const [what, text] of Object.entries(broken)) {
    day40();
    disk.data.set(P + 'autosave', text);
    const live = JSON.stringify(G.gs());
    let threw = false;
    try {
      ok(!G.load('autosave') && JSON.stringify(G.gs()) === live, `damaged (${what}): refused, the running game is unchanged`);
    } catch {
      threw = true;
    }
    ok(!threw && raw('autosave') === text, `damaged (${what}): no crash, the text is untouched`);
    ok(G.continueGame() && G.gs().clock.day === 5, `damaged (${what}): Continue takes the next newest save`);
    ok(playTo(6) && slots().some((s) => s !== 'autosave' && raw(s) === text), `damaged (${what}): autosaving goes on and the damaged text is set aside`);
  }
  // damage a game can go on with: no robot in a crew entry, and the null JSON makes of a number that is none
  day40();
  const whole = JSON.parse(raw('autosave')!) as { state: GameState };
  whole.state.ship.crew = [null, { id: 'c1', name: 'Dot', sprite: 'crew_crawler', station: null, skill: 1, hp: 100 }, 3] as GameState['ship']['crew'];
  whole.state.robot.level = null as unknown as number;
  disk.data.set(P + 'autosave', JSON.stringify(whole));
  ok(G.continueGame() && G.gs().clock.day === 40, 'a crew entry that is no robot, a level of null: Continue loads day 40');
  ok(G.gs().ship.crew.map((c) => c?.name).join() === 'Dot', 'with the robots that are there');
  ok(G.addRobotXp(50) >= 0 && playTo(41), 'and plays on');
  // a damaged save never costs a good one its place
  day40();
  for (let i = 0; i < 5; i++) {
    startNew(`P${i}`);
    playTo(2);
  }
  const days = JSON.stringify(keptDays());
  disk.data.set(P + 'autosave', 'x');
  open(disk);
  startNew('Bo');
  ok(playTo(1) && JSON.stringify(keptDays()) === days && keptDays().length === 5, 'five kept: a damaged autosave replaces none of them');
  G.gs().robot.level = 'x' as unknown as number;
  ok(G.addRobotXp(50) === 0, 'and whatever a level holds, an XP gain ends');
}

// ───────────────────────────── saves from before this change ─────────────────────────────

{
  const dir = join(process.cwd(), 'tests', 'fixtures', 'saves');
  for (const name of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const f = JSON.parse(readFileSync(join(dir, name), 'utf8')) as Record<string, unknown>;
    const state = (f.state ?? f) as GameState;
    open();
    const scene = ['ship', 'planet', 'galaxy', 'nova'].includes(state.location.scene) ? state.location.scene : 'ship';
    const text = JSON.stringify({ meta: { slot: 'autosave', savedAt: 1000, label: 'Old', scene, playtimeSec: 60, version: 1 }, state });
    disk.data.set(P + 'autosave', text);
    disk.data.set(P + 'slot1', text.replace('"savedAt":1000', '"savedAt":900'));
    ok(G.continueGame() && G.gs().clock.day === state.clock.day, `${name}: Continue loads it`);
    G.gs().location.scene = scene;
    ok(G.autosave() && keptDays().length === 0, `${name}: and autosaves over it without a copy`);
    ok(G.load('slot1') && playTo(state.clock.day) && keptDays().length === 1, `${name}: an old slot loads, and the autosave is kept`);
  }
}

console.log(`${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
