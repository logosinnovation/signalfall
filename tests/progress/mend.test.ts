// Old saves are repaired by the game's own load(), from every kind of slot: robots that share an id, a withdrawn
// upgrade and skipped moves, all in one save. The ship then shows every robot, and the empty Robot Bay tab says why.
//   node --import tsx tests/progress/mend.test.ts
import { headless } from './headless';
import { done, eq, ok, section } from '../ship/harness';
import { ROLES, type CrewMember, type GameState } from '../../src/contracts/state';
import { applyChapter, count, gs, load, save, setRole } from '../../src/game';
import type { AnySlot } from '../../src/game/saves';
import { install as installShip } from '../../src/scenes/ship';
import { BayPanel } from '../../src/scenes/ship/ui/bay';
import { createUnit, crewFromUnit, squadUnits, writeLead, createCompanion } from '../../src/systems/battle';

const g = headless([installShip]);
g.engine.fast = true;
const warned: string[] = [];
const warn = console.warn;
console.warn = (...a: unknown[]) => void (warned.push(a.map(String).join(' ')), warn(...a));

const bot = (id: string, name: string, level: number): CrewMember => ({ ...crewFromUnit(createUnit('crawler', level, level, { uid: id })), name });
const ids = (): string[] => gs().ship.crew.map((c) => c?.id);
const raw = (g.engine.save as unknown as { store: { setItem(k: string, v: string): void } }).store;

/** A save as version 0.1.0 left it: two robots under one id in the squad, a third at a station, a dead upgrade, a skipped move. */
function oldSave(): GameState {
  applyChapter('ship', 'scout');
  writeLead(gs(), createCompanion('scout', 9));
  const s = JSON.parse(JSON.stringify(gs())) as GameState;
  s.robot.moves = ['dive_strike', 'ion_dart', 'recon_mark'];
  s.robot.upgrades = ['chassis_1', 'ab_tether_2'];
  s.ship.crew = [bot('rx', 'First', 9), bot('solo', 'Alone', 4), bot('rx', 'Second', 3), { ...bot('rx', 'Third', 2), station: 'bay' }];
  s.squad = ['rx', 'rx'];
  s.ship.scrap = 10;
  s.inventory = {};
  s.location = { scene: 'ship', spawn: 'bridge' };
  for (const k of ['robot.movesComplete', 'robot.learn', 'save.line', 'save.journey']) delete s.ext[k];
  return s;
}
function put(slot: AnySlot, state: unknown): void {
  raw.setItem(`signalfall.save.${slot}`, JSON.stringify({ meta: { slot, savedAt: 5, label: 'Galactic Cruiser', scene: 'ship', playtimeSec: 60, version: 2 }, state }));
}
const mended = (): string => JSON.stringify([gs().robot, gs().ship, gs().squad, gs().inventory, gs().story.log]);

for (const slot of ['autosave', 'slot1', 'kept1'] as const) {
  section(`an old save in ${slot}`);
  put(slot, oldSave());
  applyChapter('earth');
  ok(load(slot), 'loads');
  eq(gs().ship.crew.map((c) => `${c.name} ${c.level} ${c.station ?? '-'}`).join(), 'First 9 -,Alone 4 -,Second 3 -,Third 2 bay', 'every robot, as it was');
  eq(new Set(['lead', ...ids()]).size, 5, `each under its own id (${ids().join(' ')})`);
  eq(`${ids()[0]} ${ids()[1]}`, 'rx solo', 'the first of the twins and the others keep theirs');
  eq(squadUnits(gs()).slice(1).map((u) => u.nickname).join(), 'First,Second', 'the squad fields both twins');
  eq(gs().robot.upgrades.join(), 'chassis_1', 'the withdrawn upgrade is out');
  eq(`${gs().ship.scrap}/${count('logic')}/${count('antenna')}`, '55/2/2', 'and paid back');
  eq(gs().robot.moves!.join(), 'dive_strike,ion_dart,recon_mark,strafing_run', 'the skipped move is back');
  const once = mended();
  ok(load(slot), 'loads again');
  eq(mended(), once, 'to the same game');
  ok(save('slot2') && load('slot2'), 'saved and loaded');
  eq(mended(), once, 'nothing is mended twice');
}

section('aboard');
warned.length = 0;
g.engine.scenes.warp('ship', { resume: true });
g.settle();
eq([...new Set(ids())].filter((id) => g.world().interactables.has(`talk:crew_${id}`)).length, 4, 'all four robots can be talked to');
eq(warned.filter((w) => /replaced/.test(w)).join(), '', 'none stands in for another');

section('a damaged crew list');
{
  const s = oldSave();
  put('slot1', { ...s, ship: { ...s.ship, crew: [null, ...s.ship.crew, 3] } });
  let loads: unknown;
  try {
    loads = load('slot1');
  } catch (e) {
    loads = e;
  }
  eq(loads, true, 'an entry that is no robot does not stop the load');
  eq(gs().ship.crew.map((c) => c?.name).join(), 'First,Alone,Second,Third', 'the robots are all there');
  eq(new Set(ids()).size, 4, 'under their own ids');
}

section('Robot Bay, Abilities tab');
{
  type RobotRole = Parameters<typeof setRole>[0];
  const rows = (role: RobotRole): string => {
    setRole(role);
    return new BayPanel(() => undefined, 2).rows().map((r) => `${r.label}${r.header ? ':' : ''}`).join(' ');
  };
  eq(rows('scout'), 'No upgrades for this robot:', 'Scout');
  eq(rows('military'), 'No upgrades for this robot:', 'Military');
  eq(rows('engineer'), 'Construct: Construct II', 'Engineer');
  eq(rows('scientist'), 'Ration Synth: Ration Synth II', 'Scientist');
  const { ui } = g.engine;
  /** What the header says about abilities, and whether it fits the narrowest panel. */
  const header = (role: RobotRole, upgrades: string[]): string => {
    setRole(role);
    gs().robot.upgrades = upgrades;
    const said: string[] = [];
    const text = ui.text;
    ui.text = (t, x, ...rest) => {
      if (/ABILIT|TUNED|MASTER/.test(t)) said.push(`${t}${x + ui.measure(t, 'small') <= 299 - 8 ? '' : ' (too wide)'}`);
      return text.call(ui, t, x, ...rest);
    };
    try {
      new BayPanel(() => undefined, 2).drawHeader(ui, { x: 0, y: 0, w: 299, h: 78 });
    } finally {
      ui.text = text;
    }
    return said.join();
  };
  for (const role of ROLES) eq(header(role, []), '', `${role}: the header counts nothing that is not for sale`);
  eq(header('engineer', ['ab_construct_2']), '1 ABILITY UPGRADE', 'and counts the one installed');
}
eq(g.errors[0] ?? '', '', 'nothing threw');
done('progress/mend');
