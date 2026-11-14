// Node test for the game layer's pure state logic (no DOM, no WebGL):
//   npx tsx tests/spine/state.test.ts
// Chapters for every role, role/partner pairing, items, health clamp, robot XP level-ups, clock, and a save ->
// load round trip through the engine's SaveStore on memory storage. The in-browser playthrough lives in
// window.__game.autoplay (src/game/debug.ts).

import { SaveStore, memoryStorage } from '../../src/engine/core/save';
import { PARTNER_ROLE, ROLES } from '../../src/contracts/state';
import {
  addItem, addRobotXp, advanceMinutes, bindEngine, clockText, count, damage, gs, hasItem, heal, latestSave, load, removeItem, save,
} from '../../src/game/game';
import { applyChapter, CHAPTERS } from '../../src/game/chapters';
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

// a minimal engine stand-in: save store + UI toasts + audio no-ops
const toasts: string[] = [];
const fake = {
  save: new SaveStore(memoryStorage()),
  ui: { toast: (t: string) => toasts.push(t), objective: null as string | null, objectiveDetail: null as string | null },
  audio: { sfx: () => undefined, jingle: () => undefined },
  warnOnce: () => undefined,
  goto: () => undefined,
} as unknown as Engine;
bindEngine(fake);

for (const role of ROLES) {
  for (const ch of CHAPTERS) {
    ok(applyChapter(ch, role), `applyChapter(${ch}, ${role})`);
    const s = gs();
    ok(s.location.scene === ch, `${ch}/${role}: location`);
    const idx = CHAPTERS.indexOf(ch);
    if (idx >= CHAPTERS.indexOf('nova')) {
      ok(s.player.role === role, `${ch}/${role}: role`);
      ok(s.partner.role === PARTNER_ROLE[role] && s.partner.role !== role, `${ch}/${role}: partner complementary`);
      ok(!!s.robot.name && !!s.partner.robotName, `${ch}/${role}: robot names`);
      ok(s.story.phase === 1, `${ch}/${role}: phase 1`);
      ok(s.galaxy.navLocked, `${ch}/${role}: nav locked`);
    }
    if (idx >= CHAPTERS.indexOf('stationx')) ok(s.player.outfit === 'suit' && s.player.suit.issued, `${ch}/${role}: suit`);
    if (idx >= CHAPTERS.indexOf('ship')) ok(s.partner.assigned, `${ch}/${role}: partner assigned`);
    if (idx >= CHAPTERS.indexOf('galaxy')) ok(s.player.health === 100 && s.galaxy.current === 1, `${ch}/${role}: after first sleep`);
    else ok(s.player.health === 70, `${ch}/${role}: health 70 before the first night`);
  }
}

// items
applyChapter('earth');
addItem('radio_half', 1, { silent: true });
ok(hasItem('radio_half') && count('radio_half') === 1, 'addItem');
ok(removeItem('radio_half', 5) === 1 && !hasItem('radio_half'), 'removeItem clamps');
const fuel0 = gs().ship.fuel;
addItem('fuel_cell', 2, { silent: true });
ok(gs().ship.fuel === fuel0 + 2 && count('fuel_cell') === 0, 'fuel cells go to the ship');

// health clamp
damage(500);
ok(gs().player.health === 0, 'damage clamps at 0');
heal(500);
ok(gs().player.health === 100, 'heal clamps at 100');

// robot XP
applyChapter('nova', 'scout');
const lv = addRobotXp(160);
ok(lv === 2 && gs().robot.level === 3, `xp 160 -> level 3 (got ${gs().robot.level})`);
ok(toasts.some((t) => /level 3/.test(t)), 'level-up toast');

// clock
gs().clock = { day: 1, minutes: 14 * 60 };
advanceMinutes(240);
ok(clockText() === '18:00', `clock 14:00 + 240 min = ${clockText()}`);
advanceMinutes(7 * 60);
ok(gs().clock.day === 2 && clockText() === '01:00', 'clock rolls over midnight');

// save -> load round trip
applyChapter('planet', 'military');
gs().story.flags.test_marker = 'yes';
ok(save('autosave'), 'save');
applyChapter('earth');
ok(gs().player.role === null, 'state reset before load');
ok(latestSave() === 'autosave', 'latestSave finds the autosave');
ok(load('autosave'), 'load');
ok(gs().player.role === 'military' && gs().story.flags.test_marker === 'yes' && gs().location.scene === 'planet', 'state restored');

console.log(`${passes} passed, ${failures} failed`);
if (failures) process.exit(1);
