// What each command-bar page offers right now, with the reason when something is greyed out.
import type { MoveDef } from '../../contracts/battle';
import { ROLE_COMMAND } from '../../contracts/battle';
import {
  COMMAND_COOLDOWN, ITEM_LABEL, REBOOT_THRESHOLD, enemyRebootable, legalActions, move, netEffectiveness, noEffectOn, rebootChance, species,
  type BattleAction, type BattleState,
} from '../../systems/battle';
import { unitLabel } from './model';

export type Page = 'root' | 'moves' | 'command' | 'items' | 'target' | 'swap' | 'learn';

export interface Entry {
  id: string;
  label: string;
  icon?: string;
  desc: string;
  /** Why it cannot be chosen (null = it can). */
  off: string | null;
  action?: BattleAction;
  /** Opens another page instead of acting. */
  next?: Page;
  kind: 'root' | 'move' | 'cmd' | 'item' | 'unit' | 'keep';
  move?: MoveDef;
  /** Effectiveness vs the active enemy (shown once revealed). */
  eff?: number;
  count?: number;
  unit?: number;
}

export const ITEM_DESC: Record<string, string> = {
  biogel: 'Repairs 40% integrity. Works on a bench robot too.',
  coolant: 'Cures Overheat.',
  reset_chip: 'Cures Shorted and Jammed.',
  capacitor: 'Restores 50% energy.',
  logic: 'Reboot: send the Logic Core into a weakened hushed robot so it joins your crew.',
};
export const PAGE_ITEMS = ['biogel', 'coolant', 'reset_chip', 'capacitor', 'logic'] as const;

const same = (a: BattleAction, b: BattleAction): boolean => JSON.stringify(a) === JSON.stringify(b);
export function isLegal(b: BattleState, a: BattleAction): boolean {
  return legalActions(b).some((x) => same(x, a));
}

export function entries(b: BattleState, page: Page, itemSel = 'biogel'): Entry[] {
  const legal = legalActions(b);
  const ok = (a: BattleAction) => legal.some((x) => same(x, a));
  const p = b.player[b.pa]!;
  const e = b.enemy[b.ea];
  if (page === 'root') {
    const hasMove = legal.some((a) => a.kind === 'move');
    const anyCmd = legal.some((a) => a.kind === 'command' || a.kind === 'assist');
    const anyItem = legal.some((a) => a.kind === 'item' || a.kind === 'reboot') || (!p.charging && PAGE_ITEMS.some((id) => (b.items[id] ?? 0) > 0));
    const anySwap = legal.some((a) => a.kind === 'swap');
    const cmd = b.role ? ROLE_COMMAND[b.role] : null;
    return [
      { id: 'moves', label: 'Moves', icon: 'i_moves', desc: 'Choose a move.', off: hasMove ? null : 'No usable move.', next: 'moves', kind: 'root' },
      { id: 'command', label: 'Command', icon: cmd ? `i_cmd_${cmd.id}` : 'i_assist', desc: cmd ? cmd.desc : 'Your crew backs you up.', off: anyCmd ? null : p.charging ? 'Charging.' : b.commandCd > 0 ? `Ready in ${b.commandCd} turn${b.commandCd === 1 ? '' : 's'}.` : 'Nothing ready.', next: 'command', kind: 'root' },
      { id: 'items', label: 'Items', icon: 'i_items', desc: 'Use an item. It takes the turn.', off: anyItem ? null : p.charging ? 'Charging.' : 'No usable items.', next: 'items', kind: 'root' },
      { id: 'swap', label: 'Swap', icon: 'i_swap', desc: 'Swap in a squad robot. It takes the turn.', off: anySwap ? null : b.player.length < 2 ? 'No squad robots.' : 'No one can step in.', next: 'swap', kind: 'root' },
      // no way out (boarding, Guardians, Lighthouses, the Warden): the button is not there at all
      ...(b.setup.canWithdraw ? [{ id: 'withdraw', label: 'Withdraw', icon: 'i_withdraw', desc: 'Try to break away.', off: p.charging ? 'Charging.' : null, action: { kind: 'withdraw' }, kind: 'root' } as Entry] : []),
    ];
  }
  if (page === 'moves') {
    // the last-resort move (not one it knows) is offered while nothing the robot knows can damage this enemy
    const extra = legal.flatMap((a) => (a.kind === 'move' && !p.unit.moves.includes(a.move) ? [a.move] : []));
    return [...p.unit.moves, ...extra].map((id) => {
      const m = move(id);
      const a: BattleAction = { kind: 'move', move: id };
      const eff = e ? netEffectiveness(m.type, species(e.unit.species).types, species(e.unit.species).traits) : 1;
      let off: string | null = null;
      if (!ok(a)) off = p.charging ? 'Charging another move.' : p.unit.energy < m.cost ? `Needs ${m.cost} energy.` : p.unit.status === 'jammed' && m.category === 'status' ? 'Jammed: no status moves.' : 'Not now.';
      const desc = extra.includes(id) ? 'Nothing else it knows can hurt this one.' : m.desc;
      return { id, label: m.name, desc, off, action: a, kind: 'move', move: m, eff: m.category !== 'status' ? eff : e && noEffectOn(e, m) ? 0 : undefined } as Entry;
    });
  }
  if (page === 'command') {
    const out: Entry[] = [];
    if (b.role) {
      const c = ROLE_COMMAND[b.role];
      out.push({ id: 'command', label: c.name, icon: `i_cmd_${c.id}`, desc: `${c.desc} Once every ${COMMAND_COOLDOWN} turns.`, off: ok({ kind: 'command' }) ? null : b.commandCd > 0 ? `Ready in ${b.commandCd} turn${b.commandCd === 1 ? '' : 's'}.` : 'Not now.', action: { kind: 'command' }, kind: 'cmd' });
    }
    if (b.partnerRole) out.push({ id: 'assist', label: 'Partner Assist', icon: 'i_assist', desc: "Juno's robot fires its signature move for free. Once per engagement.", off: ok({ kind: 'assist' }) ? null : b.assistUsed ? 'Already used.' : 'Not now.', action: { kind: 'assist' }, kind: 'cmd' });
    return out;
  }
  if (page === 'items') {
    return PAGE_ITEMS.map((id) => {
      const n = b.items[id] ?? 0;
      if (id === 'logic') {
        const a: BattleAction = { kind: 'reboot' };
        const why = n <= 0 ? 'No Logic Cores.' : !b.setup.canReboot || !e || !enemyRebootable(b) ? 'This robot cannot be rebooted.' : e.unit.integrity > e.maxIntegrity * REBOOT_THRESHOLD ? `Weaken it below ${Math.round(REBOOT_THRESHOLD * 100)}% first.` : ok(a) ? null : 'Not now.';
        const chance = why ? '' : ` Odds now: ${Math.round(rebootChance(b) * 100)}%.`;
        return { id, label: 'Reboot', icon: 'i_logic', desc: ITEM_DESC.logic + chance, off: why, action: a, kind: 'item', count: n } as Entry;
      }
      const any = legal.some((a) => a.kind === 'item' && a.item === id);
      const next = id === 'biogel' && b.player.length > 1 ? ('target' as Page) : undefined;
      return {
        id, label: ITEM_LABEL[id] ?? id, icon: `i_${id}`, desc: ITEM_DESC[id] ?? '', count: n, kind: 'item',
        off: n <= 0 ? 'None left.' : any ? null : 'No effect right now.', next, action: next ? undefined : { kind: 'item', item: id, target: b.pa },
      } as Entry;
    });
  }
  if (page === 'target' || page === 'swap') {
    return b.player.map((f, i) => {
      const a: BattleAction = page === 'swap' ? { kind: 'swap', to: i } : { kind: 'item', item: itemSel, target: i };
      const off = ok(a) ? null : page === 'swap' ? (i === b.pa ? 'Already out.' : 'Powered down.') : f.unit.integrity <= 0 ? 'Powered down.' : 'No effect.';
      return { id: f.unit.uid, label: unitLabel(f.unit), desc: `${unitLabel(f.unit)}: ${Math.ceil(f.unit.integrity)}/${f.maxIntegrity} integrity.`, off, action: a, kind: 'unit', unit: i } as Entry;
    });
  }
  // learn
  const pend = b.pendingLearn[0];
  const f = pend ? b.player.find((x) => x.unit.uid === pend.uid) : undefined;
  const out: Entry[] = [];
  if (f) {
    f.unit.moves.forEach((id, i) => {
      const m = move(id);
      const a: BattleAction = { kind: 'learn', forget: i };
      out.push({ id, label: m.name, desc: `Forget ${m.name}.`, off: ok(a) ? null : 'Basic move: always kept.', action: a, kind: 'move', move: m });
    });
  }
  out.push({ id: 'keep', label: 'Keep old moves', desc: pend ? `Do not learn ${move(pend.move).name}.` : '', off: null, action: { kind: 'learn', forget: -1 }, kind: 'keep' });
  return out;
}
