// Engagement setup, legal actions and the result summary.
import type { EngagementResult, EngagementSetup, RobotUnit } from '../../contracts/battle';
import { usableMoves } from './ai';
import { BATTLE_ITEMS, canReboot, canUseItem } from './actions';
import { species } from './data';
import { activeE, makeFighter, nameOf } from './fighter';
import { hashSeed } from './rng';
import type { BattleAction, BattleCtx, BattleState } from './types';
import { canForget } from './turn';

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

/** Starts an engagement. The squad's first robot is the lead; powered-down robots stay on the bench. Units are copied. */
export function startEngagement(setup: EngagementSetup, squadUnits: RobotUnit[], ctx: BattleCtx): BattleState {
  const items: Record<string, number> = {};
  for (const id of [...BATTLE_ITEMS, 'logic']) if ((ctx.items[id] ?? 0) > 0) items[id] = ctx.items[id]!;
  const s: BattleState = {
    setup: clone(setup),
    rng: hashSeed('battle', setup.seed, ctx.seed),
    turn: 0,
    stalled: 0,
    player: squadUnits.slice(0, 3).map((u) => makeFighter(clone(u), 'player')),
    enemy: setup.enemies.slice(0, 3).map((u) => makeFighter(clone(u), 'enemy')),
    pa: 0,
    ea: 0,
    role: ctx.role,
    partnerRole: ctx.partnerRole,
    items,
    itemsUsed: {},
    commandCd: 0,
    assistUsed: false,
    revealed: false,
    phase: 'choose',
    pendingLearn: [],
    outcome: null,
    xp: {},
    rebooted: [],
    salvaged: {},
    seen: [],
  };
  // Energy refills at the start of every engagement.
  for (const f of s.player) f.unit.energy = f.maxEnergy;
  const first = s.player.findIndex((f) => f.unit.integrity > 0);
  if (first < 0 || !s.enemy.length) {
    s.outcome = s.enemy.length ? 'lose' : 'win';
    s.phase = 'over';
    return s;
  }
  s.pa = first;
  s.player[first]!.fought = true;
  s.seen.push(s.enemy[0]!.unit.species);
  return s;
}

/** Opening line for the text strip. */
export function introText(s: BattleState): string {
  if (s.setup.intro) return s.setup.intro;
  const e = activeE(s);
  const n = nameOf(e);
  return s.setup.kind === 'guardian' ? `The relay's Guardian stirs: ${n}.` : `${n.charAt(0).toUpperCase()}${n.slice(1)} blocks the way.`;
}

/** Every action the player may take now (the overlay greys out the rest). */
export function legalActions(s: BattleState): BattleAction[] {
  const out: BattleAction[] = [];
  if (s.phase === 'over') return out;
  if (s.phase === 'learn') {
    const pend = s.pendingLearn[0];
    const f = pend ? s.player.find((x) => x.unit.uid === pend.uid) : undefined;
    out.push({ kind: 'learn', forget: -1 });
    if (f) for (let i = 0; i < f.unit.moves.length; i++) if (canForget(f, i)) out.push({ kind: 'learn', forget: i });
    return out;
  }
  const benchSwaps = (): void => {
    s.player.forEach((f, i) => {
      if (i !== s.pa && f.unit.integrity > 0) out.push({ kind: 'swap', to: i });
    });
  };
  if (s.phase === 'swap') {
    benchSwaps();
    return out;
  }
  const p = s.player[s.pa]!;
  for (const m of usableMoves(p, activeE(s))) out.push({ kind: 'move', move: m });
  if (p.charging) return out;
  if (s.role && s.commandCd <= 0) out.push({ kind: 'command' });
  if (s.partnerRole && !s.assistUsed) out.push({ kind: 'assist' });
  for (const it of BATTLE_ITEMS) {
    s.player.forEach((f, i) => {
      if ((i === s.pa || it === 'biogel') && canUseItem(s, it, f)) out.push({ kind: 'item', item: it, target: i });
    });
  }
  benchSwaps();
  if (canReboot(s)) out.push({ kind: 'reboot' });
  if (s.setup.canWithdraw) out.push({ kind: 'withdraw' });
  return out;
}

/** Summary of a finished (or abandoned) engagement. */
export function engagementResult(s: BattleState): EngagementResult {
  return {
    outcome: s.outcome ?? 'withdrew',
    xp: { ...s.xp },
    rebooted: clone(s.rebooted),
    salvaged: { ...s.salvaged },
    turns: s.turn,
    seen: [...s.seen],
  };
}

/** The squad's units as they stand now (to write back with writeLead / writeCrew). */
export function squadAfter(s: BattleState): RobotUnit[] {
  return s.player.map((f) => f.unit);
}

/** Species of the active enemy is rebootable at all (for greying out the reboot button with a reason). */
export function enemyRebootable(s: BattleState): boolean {
  return s.setup.canReboot && species(activeE(s).unit.species).rebootable;
}
