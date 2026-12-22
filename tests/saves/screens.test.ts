// The title and the pause menu around a switch of games:   npx tsx tests/saves/screens.test.ts
// The real title scene, pause menu, scene changes and input on a headless engine; the places are empty scenes. Shows
// that the player is asked first, that saying no changes nothing, and that the way back is on both load screens.

import { headless } from '../progress/headless';
import { SAVE_VERSION } from '../../src/contracts/state';
import { memoryStorage, SaveStore, type KVStorage } from '../../src/engine/core/save';
import type { Menu } from '../../src/engine';
import { autosave, bindEngine, GAMEPLAY_SCENES, gs, keepBeforeSwitch, newGame, replaceState, save } from '../../src/game';
import { install as installTitle } from '../../src/scenes/title';
import { install as installUI } from '../../src/ui';

let failures = 0;
let passes = 0;
function ok(cond: boolean, label: string): void {
  if (cond) passes++;
  else {
    failures++;
    console.log(`FAIL ${label}`);
  }
}

let clock = 1.8e12;
Date.now = () => (clock += 1000); // no two games start in the same millisecond

const { engine, tick } = headless([
  installTitle, installUI,
  (e) => ['newgame', ...GAMEPLAY_SCENES].forEach((id) => e.register(id, () => ({ id, enter() {}, exit() {}, update() {} }))),
]);
engine.fast = true;

// ───────────────────────────── the player's side ─────────────────────────────

let disk: KVStorage;
const raw = (slot: string): string | null => disk.getItem(`signalfall.save.${slot}`);
const day = (slot: string): number | null => (JSON.parse(raw(slot) ?? 'null') as { state: { clock: { day: number } } } | null)?.state.clock.day ?? null;
const top = (): string => engine.ui.top()?.id ?? '';
const options = (): string[] => (engine.ui.top() as Menu).options();
const text = (): string => {
  const m = engine.ui.top() as Menu | null;
  return m ? `${m.opts.title ?? ''} ${m.selected?.desc ?? ''}` : '(no menu)';
};
function pick(label: string): void {
  (engine.ui.top() as Menu).choose(options().findIndex((o) => o.startsWith(label)));
  tick(3);
}
function key(action: 'up' | 'down' | 'confirm' | 'cancel'): void {
  engine.input.injectPress(action);
  tick(2);
}
const place = (d: number, scene = 'ship'): void => {
  gs().playtimeSec += Math.max(0, d - gs().clock.day) * 1800;
  gs().clock.day = d;
  engine.goto(scene);
  tick(3);
};
/** A browser with day 40 in the autosave and day 5 in slot 1, at the title. */
function browser(): void {
  disk = memoryStorage();
  (engine as unknown as { save: SaveStore }).save = new SaveStore(disk);
  bindEngine(engine);
  newGame();
  place(5);
  save('slot1');
  place(40);
  title();
}
function title(): void {
  engine.scenes.warp('title');
  tick(3);
}
/** Open the pause menu on its Load page and move into the list. */
function loadPage(): string[] {
  (engine.debugNamespaces.ui as { page(id: string): void }).page('load');
  tick(2);
  key('confirm');
  return rows();
}
interface Row { id: string; label: string; right?: string; disabled?: boolean; header?: boolean }
const list = (): { rows: Row[]; selected: Row | null } => (engine.ui.modals.find((m) => m.id === 'pause') as unknown as { list: { rows: Row[]; selected: Row | null } }).list;
const rows = (): string[] => list().rows.filter((r) => !r.header).map((r) => r.label);
function row(label: string): void {
  for (let i = 0; i < 20 && list().selected?.label !== label; i++) key('down');
  key('confirm');
}

// ───────────────────────────── title: New Game ─────────────────────────────

browser();
const day40 = raw('autosave');
ok(top() === 'title_menu' && options()[0] === 'New Game' && options()[1] === 'Continue', 'title menu: New Game and Continue keep their places');
pick('New Game');
ok(engine.scenes.id === 'title' && top() === 'confirm', 'New Game asks first');
ok(/Day 40/.test(text()) && /kept/.test(text()), `it names the game at stake and says it is kept: ${text()}`);
ok((engine.ui.top() as Menu | null)?.index === 1, 'the cursor starts on Cancel');
if (top() === 'confirm') pick('Cancel');
ok(top() === 'title_menu' && raw('autosave') === day40, 'Cancel: back at the title, nothing changed');
if (top() === 'title_menu') {
  pick('New Game');
  if (top() === 'confirm') pick('Start');
}
ok(engine.scenes.id === 'newgame', 'Start: the new game begins');
place(1, 'earth');
ok(day('autosave') === 1 && [1, 2, 3, 4, 5, 6].some((i) => raw(`kept${i}`) === day40), 'the new game autosaves and day 40 is kept');

// the way back from the title
title();
ok((engine.ui.top() as Menu).selected?.label === 'Continue' && options().includes('Load Game'), 'the title offers Continue and Load Game');
if (options().includes('Load Game')) {
  pick('Load Game');
  const m = engine.ui.top() as Menu;
  ok(m.items.map((i) => `${i.label} ${i.right}`).join(', ') === 'Autosave Day 1, Slot 1 Day 5, Kept game Day 40', `Load Game lists them all: ${m.items.map((i) => `${i.label} ${i.right}`).join(', ')}`);
  pick('Kept game');
  ok(top() === 'confirm' && /Day 1\b/.test(text()), `going back asks about the new game: ${text()}`);
  pick('Load');
  ok(engine.scenes.id === 'ship' && gs().clock.day === 40, 'day 40 goes on in the ship');
  title();
  pick('Load Game');
  ok((engine.ui.top() as Menu).items.map((i) => `${i.label} ${i.right}`).join(', ') === 'Autosave Day 40, Slot 1 Day 5, Kept game Day 1', 'and the new game is the kept one now');
}

// a first game, or the same game again, asks nothing
disk = memoryStorage();
(engine as unknown as { save: SaveStore }).save = new SaveStore(disk);
title();
ok((engine.ui.top() as Menu).items[1]!.disabled === true, 'no save: Continue is off');
pick('New Game');
ok(engine.scenes.id === 'newgame', 'no save: New Game starts at once');
browser();
pick('Continue');
ok(engine.scenes.id === 'ship' && gs().clock.day === 40 && !raw('kept1'), 'Continue starts at once and keeps no copy');

// ───────────────────────────── pause menu: Load ─────────────────────────────

browser();
pick('Continue');
gs().clock.day = 41; // progress since the last autosave
ok(loadPage().join() === 'Autosave,Slot 1,Slot 2,Slot 3', `the load page before: ${rows().join()}`);
row('Slot 1');
ok(top() === 'pause_confirm', 'loading an older slot asks first');
ok(/current game is kept/.test(text()), `and says what becomes of the current game: ${text()}`);
pick('Load');
tick(3);
ok(engine.scenes.id === 'ship' && gs().clock.day === 5 && day('autosave') === 5, 'day 5 is loaded and autosaved');
const after = loadPage();
ok(after.join() === 'Autosave,Slot 1,Slot 2,Slot 3,Day 41', `day 41, unsaved until then, is on the load page: ${after.join()}`);
if (after.includes('Day 41')) {
  row('Day 41');
  pick('Load');
  tick(3);
}
ok(gs().clock.day === 41 && engine.scenes.id === 'ship', 'and one step away');

// ───────────────────────────── two tabs ─────────────────────────────

/** A second tab starts these games, one after the other. This tab does not notice. */
function otherTab(...games: [string, number][]): void {
  const live = JSON.parse(JSON.stringify(gs())) as ReturnType<typeof gs>;
  for (const [name, d] of games) {
    keepBeforeSwitch(null);
    newGame();
    gs().player.name = name;
    gs().clock.day = d;
    gs().playtimeSec = d * 1800;
    gs().location = { scene: 'ship' };
    autosave();
  }
  replaceState(live);
}
const five: [string, number][] = [['Bo', 1], ['Cy', 3], ['Di', 4], ['Ed', 6], ['Fay', 7]];
const now = (): string => `${gs().player.name} day ${gs().clock.day} in ${engine.scenes.id}`;

browser();
pick('Continue');
gs().clock.day = 43;
otherTab(...five);
ok(loadPage().join() === 'Autosave,Slot 1,Slot 2,Slot 3,Day 6,Day 4,Day 3,Day 1,Day 40', `two tabs: this game's last autosave is on the list: ${rows().join()}`);
row('Day 40');
ok(/last autosave of your current game\. Progress since then is lost/.test(text()), `loading it says what is lost: ${text()}`);
pick('Load');
tick(3);
ok(now() === 'Avery day 40 in ship', `it loads (${now()})`);
ok(loadPage().join() === 'Autosave,Slot 1,Slot 2,Slot 3,Day 7,Day 6,Day 4,Day 3,Day 1', `and no other game is gone: ${rows().join()}`);

browser();
newGame();
gs().playtimeSec = 0;
place(2);
otherTab(['Bo', 10], ['Cy', 11], ['Di', 12], ['Ed', 13], ['Fay', 14], ['Gus', 15]);
gs().clock.day = 6;
loadPage(); // Avery's day 40, 14, 13, 12, 11: day 2 and day 10 made room already
row('Day 11');
ok(/in place of the kept game Galactic Cruiser — Day 12\b/.test(text()), `five kept: the question names the one that makes room: ${text()}`);
pick('Load');
tick(3);
ok(now() === 'Cy day 11 in ship', `the game that was picked loads, although it is the least played (${now()})`);
ok(loadPage().slice(4).join() === 'Day 6,Day 15,Day 14,Day 13,Day 40', `only the named one is gone: ${rows().join()}`);

// it saves while the question is open
browser();
pick('Continue');
loadPage();
row('Slot 1');
const asked = text();
otherTab(['Bo', 2], ...five);
pick('Load');
ok(top() === 'pause_confirm' && text() !== asked && /Day 2\b/.test(text()), `another game is at stake now: asked again: ${text()}`);
if (top() === 'pause_confirm') pick('Load');
tick(3);
ok(now() === 'Avery day 5 in ship', `then it loads (${now()})`);
browser();
pick('New Game');
otherTab(['Bo', 1]);
pick('Start');
ok(top() === 'confirm' && /Day 1\b/.test(text()), `the same at the title: ${text()}`);
if (top() === 'confirm') pick('Start');
ok(engine.scenes.id === 'newgame', 'then the new game begins');

// ───────────────────────────── newer and damaged saves ─────────────────────────────

browser();
disk!.setItem('signalfall.save.autosave', raw('autosave')!.replaceAll(`"version":${SAVE_VERSION}`, `"version":${SAVE_VERSION + 1}`));
const newer = raw('autosave');
title();
pick('Continue');
ok(engine.scenes.id === 'title' && /newer version of SIGNALFALL/.test(text()), `Continue refuses a newer save and says why: ${text()}`);
ok(raw('autosave') === newer, 'the newer save is untouched');
if (top() === 'title_notice') pick('OK');
if (top() === 'title_menu' && options().includes('Load Game')) {
  pick('Load Game');
  const items = (engine.ui.top() as Menu).items;
  ok(!!items[0]!.disabled && /newer version/.test(items[0]!.desc ?? '') && !items[1]!.disabled, 'the list shows it as such; older saves still load');
  pick('Slot 1');
  pick('Load');
  tick(3);
}
ok(gs().clock.day === 5 && (raw('kept1') ?? raw('kept2')) === newer, 'playing on from slot 1 keeps the newer save byte for byte');

browser();
disk!.setItem('signalfall.save.slot2', day40!.slice(0, 99));
disk!.setItem('signalfall.save.slot3', newer!);
pick('Continue');
(engine.debugNamespaces.ui as { page(id: string): void }).page('save');
tick(2);
key('confirm');
const save2 = list().rows.find((r) => r.id === 'slot2')!, save3 = list().rows.find((r) => r.id === 'slot3')!;
ok(save2.right === 'Damaged' && !save2.disabled, 'save page: a damaged slot is not called empty');
ok(save3.right === 'Newer version' && !!save3.disabled, 'save page: a slot from a newer version is closed');
row('Slot 2');
ok(top() === 'pause_confirm', 'save page: overwriting a damaged slot asks first');

// ───────────────────────────── no room ─────────────────────────────

browser();
console.warn = () => undefined; // each refused write warns
const real = disk!.setItem;
disk!.setItem = (k, v) => {
  if (disk.getItem(k) === null) throw new Error('QuotaExceededError');
  real(k, v);
};
const only = raw('autosave');
pick('New Game');
if (top() === 'confirm') pick('Start');
ok(top() === 'confirm' && /no room/i.test(text()), `full storage: said before the new game starts: ${text()}`);
if (top() === 'confirm') pick('Start anyway');
place(1, 'earth');
ok(!autosave() && raw('autosave') === only, 'full storage: the new game cannot autosave, day 40 stays');

browser();
pick('Continue');
const put = disk!.setItem;
disk!.setItem = (k, v) => {
  if (disk.getItem(k) === null) throw new Error('QuotaExceededError');
  put(k, v);
};
gs().clock.day = 41;
loadPage();
row('Slot 1');
pick('Load');
ok(/stays in the autosave\. The loaded game cannot autosave\./.test(text()), `full storage, pause menu: ${text()}`);
if (top() === 'pause_confirm') pick('Load anyway');
tick(3);
ok(now() === 'Avery day 5 in ship' && day('autosave') === 41, `full storage: day 5 loads, day 41 stays in the autosave (${now()})`);

console.log(`${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
