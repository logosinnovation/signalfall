// Headless simulator: plays an engagement with a policy (balance tools and tests).
import type { EngagementResult, EngagementSetup, RobotUnit } from '../../contracts/battle';
import type { Role } from '../../contracts/state';
import { bestMove, usableMoves } from './ai';
import { ASSIST_CAP, rebootChance } from './actions';
import { move, species } from './data';
import { expectedDamage } from './damage';
import { activeE, activeP, effStat } from './fighter';
import { engagementResult, legalActions, startEngagement } from './engine';
import { hashSeed, makeRng, pick, type RngHolder } from './rng';
import { resolveTurn } from './turn';
import type { BattleAction, BattleState, TurnEvent } from './types';

export type SimPolicy = 'greedy' | 'random';

export interface SimOpts {
  role?: Role | null;
  partnerRole?: Role | null;
  items?: Record<string, number>;
  /** Greedy: try to reboot rebootable enemies when there is room in the squad (default true). */
  recruit?: boolean;
  maxTurns?: number;
  /** Keep every event (debugging). */
  keepEvents?: boolean;
}

export interface SimOutcome {
  result: EngagementResult;
  turns: number;
  state: BattleState;
  events?: TurnEvent[];
}

const has = (acts: BattleAction[], pred: (a: BattleAction) => boolean): BattleAction | undefined => acts.find(pred);

/** A sensible player: reboots when it can, heals when low, uses its Command and the Assist, else the best move. */
export function greedyAction(s: BattleState, recruit = true): BattleAction {
  const acts = legalActions(s);
  if (s.phase === 'learn') return learnChoice(s);
  if (s.phase === 'swap') {
    let best = acts[0]!;
    for (const a of acts) if (a.kind === 'swap' && best.kind === 'swap' && s.player[a.to]!.unit.integrity > s.player[best.to]!.unit.integrity) best = a;
    return best;
  }
  const p = activeP(s);
  const e = activeE(s);
  const hp = p.unit.integrity / p.maxIntegrity;
  const eHp = e.unit.integrity / e.maxIntegrity;
  const best = bestMove(s, p, e);
  const bestDmg = expectedDamage(p, e, move(best));
  const reboot = has(acts, (a) => a.kind === 'reboot');
  const gel = has(acts, (a) => a.kind === 'item' && a.item === 'biogel' && a.target === s.pa);
  const threat = expectedDamage(e, p, move(bestMove(s, e, p)));
  const swaps = acts.filter((a): a is Extract<BattleAction, { kind: 'swap' }> => a.kind === 'swap');
  const fresh = swaps.find((a) => {
    const b = s.player[a.to]!;
    return b.unit.integrity / b.maxIntegrity > 0.6 && b.unit.integrity > expectedDamage(e, b, move(bestMove(s, e, b))) * 2;
  });
  const outspeeds = effStat(p, 'speed') > effStat(e, 'speed');
  const lethal = threat >= p.unit.integrity * 0.9 && !(outspeeds && bestDmg >= e.unit.integrity);
  const canFinish = bestDmg >= e.unit.integrity;
  const gelHeals = p.maxIntegrity * 0.4 > threat * 1.2;
  if (lethal && gel && hp < 0.5 && gelHeals && !canFinish) return gel;
  const healMv = usableMoves(p).find((id) => move(id).effects?.some((x) => x.kind === 'heal'));
  if (lethal && healMv && hp < 0.5 && !canFinish) {
    const pct = move(healMv).effects!.find((x) => x.kind === 'heal');
    if (pct && pct.kind === 'heal' && (p.maxIntegrity * pct.pct) / 100 > threat * 1.2) return { kind: 'move', move: healMv };
  }
  if (lethal && fresh && !reboot) return fresh;
  if (reboot && recruit && rebootChance(s) >= 0.3) return reboot;
  const cmd = has(acts, (a) => a.kind === 'command');
  if (cmd) {
    if (s.role === 'engineer' && hp < 0.5) return cmd;
    const tech = move(best).category === 'tech';
    if (s.role === 'scientist' && tech && e.stages.shielding > -2 && e.unit.integrity > bestDmg * 2.5 && hp > 0.5) return cmd;
    if (s.role === 'military' && bestDmg > 0 && e.unit.integrity > bestDmg * 2.5 && hp > 0.5 && !p.overcharged) return cmd;
    if (s.role === 'scout' && !s.revealed && e.unit.integrity > bestDmg * 3 && hp > 0.6) return cmd;
  }
  const assist = has(acts, (a) => a.kind === 'assist');
  if (assist && e.unit.integrity > bestDmg && e.maxIntegrity * ASSIST_CAP > bestDmg) return assist;
  for (const st of ['coolant', 'reset_chip'] as const) {
    const it = has(acts, (a) => a.kind === 'item' && a.item === st && a.target === s.pa);
    if (it && hp > 0.3) return it;
  }
  // Recruiting: wear a rebootable enemy down without powering it down.
  const wantReboot = recruit && s.setup.canReboot && species(e.unit.species).rebootable && (s.items.logic ?? 0) > 0 && s.player.length + s.rebooted.length < 3;
  if (wantReboot && threat * 2 < p.unit.integrity && eHp > 0.35 && bestDmg >= e.unit.integrity) {
    let pickId = '';
    let pickD = -1;
    for (const id of usableMoves(p)) {
      const d = expectedDamage(p, e, move(id));
      if (d > pickD && d < e.unit.integrity * 0.9) {
        pickD = d;
        pickId = id;
      }
    }
    if (pickId && pickD >= e.unit.integrity - e.maxIntegrity * 0.35) return { kind: 'move', move: pickId };
  }
  return { kind: 'move', move: best };
}

function learnChoice(s: BattleState): BattleAction {
  const pend = s.pendingLearn[0];
  const f = pend ? s.player.find((x) => x.unit.uid === pend.uid) : undefined;
  if (!pend || !f) return { kind: 'learn', forget: -1 };
  const nm = move(pend.move);
  let worst = -1;
  let worstV = Infinity;
  f.unit.moves.forEach((id, i) => {
    const m = move(id);
    if (m.cost === 0) return;
    const v = m.category === 'status' ? 50 : m.power;
    if (v < worstV) {
      worstV = v;
      worst = i;
    }
  });
  const newV = nm.category === 'status' ? 50 : nm.power;
  return { kind: 'learn', forget: worst >= 0 && newV > worstV ? worst : -1 };
}

export function randomAction(s: BattleState, r: RngHolder): BattleAction {
  const acts = legalActions(s).filter((a) => a.kind !== 'withdraw');
  return acts.length ? pick(r, acts) : { kind: 'learn', forget: -1 };
}

/** Plays a whole engagement. Squad units are copied (the originals are not touched). */
export function simulateEngagement(setup: EngagementSetup, squad: RobotUnit[], policy: SimPolicy, seed: number, opts: SimOpts = {}): SimOutcome {
  const s = startEngagement(setup, squad, {
    role: opts.role ?? roleOf(squad[0]), partnerRole: opts.partnerRole ?? null, items: opts.items ?? {}, seed,
  });
  const r = makeRng(hashSeed('policy', seed));
  const maxTurns = opts.maxTurns ?? 150;
  const events: TurnEvent[] = [];
  let guard = 0;
  while (s.phase !== 'over' && guard++ < maxTurns * 3) {
    const a = policy === 'greedy' ? greedyAction(s, opts.recruit !== false) : randomAction(s, r);
    const ev = resolveTurn(s, a);
    if (opts.keepEvents) events.push(...ev);
    if (s.turn >= maxTurns && !s.outcome) {
      s.outcome = 'lose';
      s.phase = 'over';
    }
  }
  const out: SimOutcome = { result: engagementResult(s), turns: s.turn, state: s };
  if (opts.keepEvents) out.events = events;
  return out;
}

function roleOf(u: RobotUnit | undefined): Role | null {
  const id = u?.species ?? '';
  return id.startsWith('companion_') ? (id.slice(10) as Role) : null;
}
