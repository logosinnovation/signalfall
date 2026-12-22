// Relay and gate XP: every level up to the real cap, and every move the species promises, for all four roles.
//   node --import tsx tests/progress/moves.test.ts
import { headless } from './headless';
import { done, eq, ok, section } from '../ship/harness';
import { MAX_LEVEL } from '../../src/contracts/battle';
import { ROLES, type Role } from '../../src/contracts/state';
import { addRobotXp, applyChapter, gs, load, newGame, save, setRole } from '../../src/game';
import { install as installPlanet } from '../../src/scenes/planet';
import { companionSpecies, createCompanion, levelForXp, move, species, writeLead, xpForLevel } from '../../src/systems/battle';
import { robotStats } from '../../src/systems/upgrades';

const g = headless([installPlanet]);
const nameOf = (id: string): string => move(id).name;

/** On Halcyon with a level 1 robot that has had its first engagement, in control, nothing on screen. */
function start(role: Role, fought = true): void {
  applyChapter('planet', role);
  if (fought) writeLead(gs(), createCompanion(role, 1));
  g.engine.fast = true;
  g.engine.scenes.warp('planet', { world: 1, dev: true });
  g.settle();
  g.engine.fast = false;
}
const asked: string[] = [];
/** Answer every question: `forget` picks the option (-1 = keep the old moves). Records the move each one names. */
const answer = (forget: number) => (choices: string[], text: string): number => {
  asked.push(text);
  return forget < 0 ? choices.length - 1 : forget;
};
const askedFor = (id: string): number => asked.filter((t) => t.includes(`{c:cyan}${nameOf(id)} (`)).length;

section('level 1 to the cap on field XP');
for (const role of ROLES) {
  start(role);
  asked.length = 0;
  const sp = species(companionSpecies(role));
  const learned = new Set<string>();
  for (let n = 0; n < 800 && gs().robot.level < MAX_LEVEL; n++) {
    addRobotXp(185); // the relay of a difficulty 5 world
    g.settle(answer(0));
    for (const m of gs().robot.moves ?? []) learned.add(m);
  }
  eq(gs().robot.level, MAX_LEVEL, `${role}: field XP reaches the cap`);
  for (const l of sp.learnset) {
    ok(learned.has(l.move), `${role}: ${nameOf(l.move)} (level ${l.level}) was learned`);
    ok(askedFor(l.move) <= 1, `${role}: ${nameOf(l.move)} is asked about once at most`);
  }
  const moves = gs().robot.moves!;
  eq(moves.length, 4, `${role}: four moves`);
  ok(moves.some((m) => move(m).cost === 0), `${role}: the move that costs no energy is never offered up`);
  eq(gs().robot.integrityMax, 100 + 5 * (MAX_LEVEL - 1), `${role}: integrity grew with every level`);
  addRobotXp(100000);
  eq(gs().robot.level, MAX_LEVEL, `${role}: and stops there`);
}

section('the choice is the player\'s');
start('scientist'); // knows four moves from the start
{
  const before = JSON.stringify([...gs().robot.moves!].sort());
  addRobotXp(xpForLevel(7));
  asked.length = 0;
  g.settle(answer(-1));
  eq(asked.length, 1, 'one question for the level 7 move');
  ok(!gs().robot.moves!.includes('acid_mist'), 'Keep old moves: not learned');
  eq(JSON.stringify([...gs().robot.moves!].sort()), before, 'and nothing forgotten');
  addRobotXp(1);
  g.settle(answer(0));
  eq(asked.length, 1, 'not asked again');
}

section('several levels at once, before any engagement');
start('military', false);
eq(gs().robot.moves?.length ?? 0, 0, 'the save does not list its moves yet');
addRobotXp(xpForLevel(13));
asked.length = 0;
g.settle(answer(0));
eq(gs().robot.level, 13, 'level 13 in one step');
eq(asked.length, 2, 'the third and fourth moves fill the slots, the next two are asked about');

section('a question waits in the save');
start('scientist');
addRobotXp(xpForLevel(7));
ok(save('slot1'), 'saved before the answer');
start('engineer');
ok(load('slot1'), 'loaded');
asked.length = 0;
g.settle(answer(0));
ok(asked.length === 1 && gs().robot.moves!.includes('acid_mist'), 'asked after loading, and learned');

section('saves that already lost moves');
function oldSave(role: Role, level: number, moves: string[], xp = xpForLevel(level)): void {
  start(role);
  Object.assign(gs().robot, { level, xp, moves, species: companionSpecies(role) });
  delete gs().ext['robot.movesComplete'];
  save('slot2');
  load('slot2');
  asked.length = 0;
}
oldSave('engineer', 6, ['wrench_strike', 'weld_arc']);
eq(gs().robot.moves!.join(), 'wrench_strike,weld_arc,build_barrier,patch_job', 'free slots are filled with the skipped moves');
oldSave('scout', 9, ['dive_strike', 'ion_dart', 'recon_mark', 'tail_spark']);
g.settle(answer(-1));
ok(asked.length === 1 && askedFor('strafing_run') === 1, 'with four moves known, the skipped one is offered');
save('slot2');
load('slot2');
g.settle(answer(0));
eq(asked.length, 1, 'offered once, not at every load');
oldSave('military', 10, ['cannon_blast', 'incendiary_round', 'suppressing_fire', 'barrage'], 4000);
g.settle(answer(-1));
asked.length = 0;
addRobotXp(12);
eq(gs().robot.level, levelForXp(4012), 'XP piled up at the old cap counts');
ok(gs().robot.level > 10, 'past level 10');
newGame();
setRole('engineer');
gs().robot.level = 9;
gs().robot.moves = ['wrench_strike', 'weld_arc', 'patch_job', 'rivet_barrage'];
gs().location = { scene: 'planet', worldIndex: 1 };
save('slot2');
load('slot2');
asked.length = 0;
g.tick(5);
ok(!gs().ext['robot.learn'], 'a game started now has nothing to recover: a move turned down stays turned down');

section('read model');
gs().robot.level = 23;
gs().robot.xp = xpForLevel(23) + 7;
const st = robotStats(gs());
eq(st.level, 23, 'menus show the real level');
eq(`${st.xpLevel}/${st.xpNext}`, `${xpForLevel(23)}/${xpForLevel(24)}`, 'and the XP to the next one');
gs().robot.level = MAX_LEVEL;
eq(robotStats(gs()).xpNext, null, 'none at the cap');

section('fast mode (automatic playthrough)');
start('military');
g.engine.fast = true;
addRobotXp(xpForLevel(42));
g.tick(3);
ok(!g.engine.dialogue.open && !gs().ext['robot.learn'], 'answers itself');
ok(gs().robot.moves!.includes('demolition_charge') && gs().robot.moves!.some((m) => move(m).cost === 0), 'keeps the strong moves');
eq(g.errors[0] ?? '', '', 'nothing threw');
done('progress/moves');
