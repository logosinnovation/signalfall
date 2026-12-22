// resolveTurn: one player action (and the enemy's reply) → structured events. Mutates the BattleState in place.
import { chooseEnemyAction, usableMoves } from './ai';
import {
  canUseItem, doSwap, tryReboot, useAssist, useCommand, useItem, withdrawChance,
} from './actions';
import { move } from './data';
import { applyStage, cureStatus, heal, hurt } from './effects';
import { performMove } from './execute';
import { activeE, activeP, capName, effStat, hasTrait } from './fighter';
import { enemyDefeated, nextEnemy } from './rewards';
import { chance } from './rng';
import type { BattleAction, BattleState, Fighter, TurnEvent } from './types';

const END_TEXT = { win: 'Engagement won.', lose: 'Signal lost.', withdrew: 'You pulled back.' } as const;
/** A lost Training Sim is not a Signal lost: nothing is at stake. */
export const TRAINING_LOST_TEXT = 'Simulation ended. Your squad is restored.';

export function resolveTurn(s: BattleState, action: BattleAction): TurnEvent[] {
  const ev: TurnEvent[] = [];
  if (s.phase === 'over') return ev;
  if (s.phase === 'learn') return resolveLearn(s, action, ev);
  if (s.phase === 'swap') {
    if (action.kind === 'swap' && s.player[action.to] && s.player[action.to]!.unit.integrity > 0) {
      doSwap(s, action.to, ev);
      s.phase = 'choose';
    }
    return ev;
  }
  s.turn++;
  const p = activeP(s);
  p.fought = true;
  const foeAct = chooseEnemyAction(s);
  let enemyActs = true;
  switch (action.kind) {
    case 'withdraw': {
      if (s.setup.canWithdraw && chance(s, withdrawChance(s))) {
        ev.push({ t: 'withdraw_ok', text: 'You pulled the squad back.' });
        finish(s, 'withdrew', ev);
        return ev;
      }
      ev.push({ t: 'withdraw_fail', text: s.setup.canWithdraw ? "Couldn't break away!" : 'There is no way out of this one.' });
      break;
    }
    case 'reboot':
      if ((s.items.logic ?? 0) > 0 && tryReboot(s, ev)) enemyActs = false;
      break;
    case 'swap':
      if (action.to !== s.pa && s.player[action.to]?.unit.integrity) doSwap(s, action.to, ev);
      break;
    case 'item': {
      const f = s.player[action.target ?? s.pa];
      if (canUseItem(s, action.item, f)) useItem(s, action.item, f!, ev);
      break;
    }
    case 'command':
      if (s.commandCd <= 0 && s.role) useCommand(s, ev);
      break;
    case 'assist':
      if (!s.assistUsed && s.partnerRole) useAssist(s, ev);
      break;
    case 'learn':
      break;
    case 'move': {
      const can = usableMoves(p, activeE(s));
      const pm = can.includes(action.move) ? action.move : can[0]!;
      const em = foeAct.kind === 'move' ? foeAct.move : usableMoves(activeE(s), p)[0]!;
      const order = turnOrder(s, p, pm, activeE(s), em);
      for (const [f, m] of order) actWithMove(s, f, m, ev);
      enemyActs = false;
      break;
    }
  }
  if (enemyActs && foeAct.kind === 'move' && activeE(s).unit.integrity > 0) actWithMove(s, activeE(s), foeAct.move, ev);
  endOfTurn(s, ev);
  settle(s, ev);
  return ev;
}

function turnOrder(s: BattleState, p: Fighter, pm: string, e: Fighter, em: string): [Fighter, string][] {
  const pp = move(pm).priority ?? 0;
  const ep = move(em).priority ?? 0;
  let pFirst: boolean;
  if (pp !== ep) pFirst = pp > ep;
  else {
    const ps = effStat(p, 'speed');
    const es = effStat(e, 'speed');
    pFirst = ps === es ? chance(s, 0.5) : ps > es;
  }
  return pFirst ? [[p, pm], [e, em]] : [[e, em], [p, pm]];
}

function actWithMove(s: BattleState, f: Fighter, m: string, ev: TurnEvent[]): void {
  if (f.unit.integrity <= 0) return;
  const target = f.side === 'player' ? activeE(s) : activeP(s);
  if (target.unit.integrity <= 0 && !f.charging) return;
  if (f.unit.status === 'frozen') {
    if (chance(s, 0.3)) cureStatus(f, ev, 'thawed out');
    else if (chance(s, 0.5)) {
      ev.push({ t: 'text', text: `${capName(f)} is frozen solid.` });
      return;
    }
  } else if (f.unit.status === 'shorted' && chance(s, 0.25)) {
    ev.push({ t: 'text', text: `${capName(f)} is Shorted and can't move!` });
    return;
  }
  const ok = usableMoves(f, target);
  performMove(s, f, target, ok.includes(m) ? m : ok[0]!, ev);
}

function endOfTurn(s: BattleState, ev: TurnEvent[]): void {
  for (const f of [activeP(s), activeE(s)]) {
    if (f.unit.integrity <= 0) continue;
    f.statusTurns++;
    const st = f.unit.status;
    if (st === 'overheat') hurt(f, Math.max(1, Math.floor(f.maxIntegrity / 12)), ev, { eff: 1, direct: false, text: `${capName(f)} is Overheating.` });
    else if (st === 'corroded' && f.stages.defense > -3) applyStage(f, 'defense', -1, ev, false);
    else if (st === 'jammed' && f.statusTurns >= 3) cureStatus(f, ev, 'cleared the jamming');
    if (f.unit.integrity <= 0) continue;
    if ((hasTrait(f, 'regrowth') || hasTrait(f, 'void_adapted')) && f.unit.integrity < f.maxIntegrity) heal(f, Math.max(1, f.maxIntegrity / 16), ev, `${capName(f)} regrows a little.`);
    const regen = Math.round(f.maxEnergy * 0.15) + (hasTrait(f, 'capacitor_bank') ? 10 : 0);
    f.unit.energy = Math.min(f.maxEnergy, f.unit.energy + regen);
    if (f.shieldTurns > 0) f.shieldTurns--;
  }
  if (s.commandCd > 0) s.commandCd--;
  wearDown(s, ev);
}

/** Turns without a robot leaving the fight before wear sets in (the longest stretch in thousands of simulated fights is 49). */
export const STALL_TURNS = 60;
/** Wear per turn past that, as a fraction of max integrity, times the turns past it: 5%, 10%, 15%... outruns any repair. */
const WEAR_STEP = 0.05;

/**
 * No engagement goes on forever. Repairs, shields and passes can cancel damage out for good, so once no robot has left
 * the fight for STALL_TURNS, both active robots lose a growing share of their integrity each turn until one goes down.
 */
function wearDown(s: BattleState, ev: TurnEvent[]): void {
  const pair = [activeP(s), activeE(s)];
  const down = (): boolean => pair.some((f) => f.unit.integrity <= 0);
  const over = down() ? 0 : ++s.stalled - STALL_TURNS;
  if (over > 0) for (const f of pair) hurt(f, Math.ceil(f.maxIntegrity * WEAR_STEP * over), ev, { eff: 1, direct: false, text: `${capName(f)} is wearing down.` });
  if (down()) s.stalled = 0;
}

/** After a turn: process enemy defeats, bring in the next enemy, set the phase and outcome. */
function settle(s: BattleState, ev: TurnEvent[]): void {
  const e = activeE(s);
  if (e.unit.integrity <= 0 && !e.out) {
    e.out = true;
    enemyDefeated(s, e, false, ev);
  }
  if (activeE(s).unit.integrity <= 0 && !nextEnemy(s, ev)) {
    finish(s, 'win', ev);
    return;
  }
  if (activeP(s).unit.integrity <= 0) {
    if (!s.player.some((f) => f.unit.integrity > 0)) {
      finish(s, 'lose', ev);
      return;
    }
    s.phase = s.pendingLearn.length ? 'learn' : 'swap';
    if (s.phase === 'swap') ev.push({ t: 'text', text: 'Choose the next robot.' });
    return;
  }
  s.phase = s.pendingLearn.length ? 'learn' : 'choose';
}

function finish(s: BattleState, outcome: 'win' | 'lose' | 'withdrew', ev: TurnEvent[]): void {
  s.outcome = outcome;
  const text = s.setup.kind === 'training' && outcome === 'lose' ? TRAINING_LOST_TEXT : END_TEXT[outcome];
  ev.push({ t: 'end', outcome, text });
  s.phase = s.pendingLearn.length ? 'learn' : 'over';
}

function resolveLearn(s: BattleState, action: BattleAction, ev: TurnEvent[]): TurnEvent[] {
  const pend = s.pendingLearn.shift();
  if (pend && action.kind === 'learn') {
    const f = s.player.find((x) => x.unit.uid === pend.uid);
    if (f && canForget(f, action.forget)) {
      const old = f.unit.moves[action.forget]!;
      f.unit.moves[action.forget] = pend.move;
      ev.push({ t: 'learn_move', uid: f.unit.uid, move: pend.move, needsChoice: false, text: `${capName(f)} forgot ${move(old).name} and learned ${move(pend.move).name}!` });
    } else if (f) {
      ev.push({ t: 'text', text: `${capName(f)} did not learn ${move(pend.move).name}.` });
    }
  }
  if (s.pendingLearn.length) return ev;
  if (s.outcome) s.phase = 'over';
  else if (activeP(s).unit.integrity <= 0) s.phase = 'swap';
  else s.phase = 'choose';
  return ev;
}


/** A move can be forgotten unless it is the robot's only 0-cost move. */
export function canForget(f: Fighter, index: number): boolean {
  if (index < 0 || index >= f.unit.moves.length) return false;
  if (move(f.unit.moves[index]!).cost > 0) return true;
  return f.unit.moves.filter((m) => move(m).cost === 0).length > 1;
}
