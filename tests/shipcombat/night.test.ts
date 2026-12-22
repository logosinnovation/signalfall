// A night in the bunk of the real ship scene: the wounded wake healed, and the slot list never costs a save unasked.
//   npx tsx tests/shipcombat/night.test.ts
import { headless } from '../progress/headless';
import { SAVE_VERSION } from '../../src/contracts/state';
import { memoryStorage, SaveStore } from '../../src/engine/core/save';
import { applyChapter, bindEngine, gs, load, newGame, save, slotInfo } from '../../src/game';
import { install as installShip } from '../../src/scenes/ship';
import { done, eq, ok, section } from './harness';
import { robot } from './rig';

const g = headless([installShip]);
const { engine } = g;
engine.fast = true;
const disk = memoryStorage();
(engine as unknown as { save: SaveStore }).save = new SaveStore(disk);
bindEngine(engine);
const key = (slot: string): string => `signalfall.save.${slot}`;

/** Aboard on `day`, with this crew. */
function aboard(day: number, hp: number[] = []): void {
  newGame();
  applyChapter('galaxy', 'engineer');
  gs().story.flags.first_sleep = true;
  gs().clock.day = day;
  gs().ship.crew = hp.map((h, i) => robot(i, i ? null : 'bay', h));
  engine.scenes.warp('ship', { resume: true });
  g.settle();
}
/** Go to the bunk and give these answers, in order. Returns every question and line up to the night, with its choices. */
function bunk(answers: string[]): string[] {
  const heard: string[] = [];
  g.world().use(g.world().interactables.get('bunk')!);
  for (let i = 0; i < 400 && !heard.at(-1)?.startsWith('Lights down'); i++) {
    const d = engine.dialogue;
    if (d.open) {
      const opts = d.options();
      heard.push([d.text, ...(opts ?? [])].join(' | '));
      if (!opts) d.advance();
      else {
        const at = opts.findIndex((o) => o.startsWith(answers[0] ?? ''));
        if (!answers.length || at < 0) return [...heard, `no answer "${answers[0] ?? ''}"`];
        answers.shift();
        d.choose(at);
      }
    }
    g.tick();
  }
  g.settle();
  eq(answers.join(), '', 'every answer was asked for');
  return heard;
}

section('wounded crew');
{
  aboard(6, [1, 40, 100]);
  bunk(['Sleep']);
  eq(gs().clock.day, 7, 'the night passed');
  eq(gs().ship.crew.map((c) => c.hp).join(), '100,100,100', 'everyone wakes at full health');
  eq(slotInfo('autosave').file?.state.ship.crew.map((c) => c.hp).join(), '100,100,100', 'and the morning autosave has it');
}

section('the slot list');
{
  const damaged = '{"meta":{"slot":"slot2","savedAt":5';
  aboard(9);
  save('slot1');
  disk.setItem(key('slot2'), damaged);
  const newer = JSON.parse(disk.getItem(key('slot1'))!) as { meta: { version: number }; state: { version: number } };
  newer.meta.version = newer.state.version = SAVE_VERSION + 1;
  disk.setItem(key('slot3'), JSON.stringify(newer));
  const before = disk.getItem(key('slot3'));

  aboard(12);
  const list = 'Save to which slot? | Slot 1 (Day 9) | Slot 2 (damaged) | Slot 3 (newer version) | Cancel';
  const heard = bunk(['Sleep and save', 'Slot 3', 'Slot 2', 'Choose another', 'Slot 2', 'Overwrite']);
  eq(heard[1], list, 'names what each slot holds');
  ok(/newer version/.test(heard[2] ?? ''), `a newer save is refused: ${heard[2]}`);
  eq(heard[3], list, 'and the list comes back');
  ok(/damaged.*Overwrite/.test(heard[4] ?? ''), `a damaged one asks first: ${heard[4]}`);
  eq(heard[5], list, 'saying no brings the list back');
  eq(gs().clock.day, 13, 'the night passed once');
  ok(disk.getItem(key('slot3')) === before, 'the newer save is untouched');
  eq(slotInfo('slot1').file?.state.clock.day, 9, 'so is slot 1');
  ok(load('slot2') && gs().clock.day === 13, 'the damaged slot holds this game now');

  disk.setItem(key('slot2'), damaged);
  aboard(20);
  bunk(['Sleep and save', 'Slot 2', 'Choose another', 'Slot 1']);
  ok(disk.getItem(key('slot2')) === damaged, 'saying no leaves a damaged save as it was');
  eq(slotInfo('slot1').file?.state.clock.day, 21, 'and another slot can be used instead');
  disk.removeItem(key('slot2'));
  aboard(30);
  const cancel = bunk(['Sleep and save', 'Cancel']);
  ok(cancel[1]?.includes('Slot 2 (empty)') ?? false, 'an empty slot says so');
  ok(slotInfo('slot2').state === 'empty' && slotInfo('autosave').file?.state.clock.day === 31, 'Cancel sleeps with the autosave only');
}

eq(g.errors.filter((e) => !e.startsWith('FAIL [')).join(), '', 'no errors that night');
done('night');
