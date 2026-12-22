// The command bar under keys and gamepad.   npx tsx tests/battle/menu.test.ts
// Number keys open the Moves page on their own. Whatever slot they name (empty, unaffordable, usable), cancel leads back
// to the bar; and the last-resort move shows up as a card that can be picked.
import type { RobotUnit } from '../../src/contracts/battle';
import type { UI } from '../../src/engine';
import '../../src/art'; // first: src/art/battle and src/art import each other
import { Input, type Action } from '../../src/engine/core/input';
import { createCompanion, createUnit, legalActions, startEngagement, type BattleState } from '../../src/systems/battle';
import { CommandMenu } from '../../src/ui/battle/menu';
import type { View } from '../../src/ui/battle/view';
import { done, eq, ok, section } from './harness';

/** The real menu and the real input latch, with just enough of the screen for update(). */
function rig(squad: RobotUnit[], enemies: RobotUnit[]) {
  const b: BattleState = startEngagement({ kind: 'guardian', enemies, backdrop: 'terran', canWithdraw: false, canReboot: false, seed: 3 }, squad, { role: 'engineer', partnerRole: 'scout', items: { biogel: 1 }, seed: 3 });
  const input = new Input();
  const ui = { input, hover: () => false, pointerMoved: () => false } as unknown as UI;
  const v = { b, line: '', reveal: 0, lineColor: '', L: { narrow: false } } as unknown as View;
  const menu = new CommandMenu();
  menu.reset();
  const tick = (...keys: Action[]): void => {
    for (const k of keys) input.injectPress(k);
    input.beginTick();
    menu.update(ui, v);
    input.endTick();
  };
  return { b, v, menu, tick };
}
const three = (): RobotUnit => ({ ...createCompanion('engineer', 10), moves: ['wrench_strike', 'build_barrier', 'patch_job'] });
const foe = (sp = 'crawler'): RobotUnit => createUnit(sp, 7, 1);

section('number keys never trap the cursor');
for (const [what, key, energy] of [['an empty slot', 'ability4', 100], ['a move it cannot afford', 'ability2', 5], ['another move it cannot afford', 'ability3', 5]] as const) {
  const { b, menu, tick } = rig([three()], [foe()]);
  b.player[0]!.unit.energy = energy;
  tick(key);
  eq(menu.page, 'moves', `${what}: the key opens Moves`);
  eq(menu.picked, null, `${what}: nothing is picked`);
  ok(menu.canBack(), `${what}: cancel is offered`);
  tick('cancel');
  eq(menu.page, 'root', `${what}: cancel goes back to the bar`);
  tick('right', 'confirm');
  tick();
  eq(menu.page, 'command', `${what}: the rest of the bar can be reached this turn`);
  tick('cancel');
  tick(key);
  tick('up');
  eq(menu.page, 'root', `${what}: up goes back as well`);
}
{
  const { v, menu, tick } = rig([three()], [foe()]);
  tick('ability4');
  ok(menu.options(v).includes('Back'), 'the page lists Back');
  tick('ability1');
  eq(menu.picked?.kind === 'move' ? menu.picked.move : '', 'wrench_strike', 'a usable key still picks at once');
  menu.reset();
  tick('ability1');
  eq(menu.picked?.kind === 'move' ? menu.picked.move : '', 'wrench_strike', 'from the bar as well');
}

section('forced pages stay forced');
{
  const { menu, tick } = rig([three(), createUnit('crawler', 7, 4, { uid: 'c1' })], [foe()]);
  menu.reset('swap', true);
  tick('cancel');
  eq(menu.page, 'swap', 'the swap after a power-down cannot be backed out of');
  ok(!menu.canBack(), 'and does not offer to');
}

section('the last resort is on the Moves page');
{
  const ionOnly: RobotUnit = { ...createUnit('sentinel', 7, 2, { uid: 'p' }), moves: ['sweep_beam', 'lockdown'] };
  const { b, v, menu, tick } = rig([ionOnly], [{ ...foe('sentinel'), moves: ['sweep_beam', 'lockdown'] }]);
  tick('ability3');
  const cards = menu.list(v);
  eq(cards.map((c) => c.id).join(), 'sweep_beam,lockdown,lunge', 'a third card');
  eq(cards.map((c) => c.eff === 0).join(), 'true,true,false', 'the known moves read "No effect" once revealed, it does not');
  eq(JSON.stringify(menu.picked), JSON.stringify({ kind: 'move', move: 'lunge' }), 'its number key picks it');
  ok(legalActions(b).some((a) => JSON.stringify(a) === JSON.stringify(menu.picked)), 'the engine accepts it');
}

done('battle menu');
