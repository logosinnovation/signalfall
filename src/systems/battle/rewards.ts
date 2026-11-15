// XP sharing, level-ups, move learning, enemy defeat bookkeeping (salvage, next enemy).
import { MAX_LEVEL } from '../../contracts/battle';
import { move, species } from './data';
import { capName, nameOf } from './fighter';
import { levelForXp, statsOf, xpYieldOf } from './stats';
import { WARDEN_PHASE_LINES } from './species_boss';
import type { BattleState, Fighter, TurnEvent } from './types';
import { movesLearnedAt } from './units';

const KIND_XP: Record<string, number> = { training: 0.5, guardian: 1.5, lighthouse: 1.5, warden: 2, tutorial: 1.5 };
/** Bench share of an enemy's XP (robots in the squad that did not fight it). */
export const BENCH_SHARE = 0.3;

/** Gives XP to one squad fighter; handles level-ups and move learning. */
export function giveXp(s: BattleState, f: Fighter, amount: number, ev: TurnEvent[]): void {
  if (amount <= 0 || f.unit.level >= MAX_LEVEL) return;
  f.unit.xp += amount;
  s.xp[f.unit.uid] = (s.xp[f.unit.uid] ?? 0) + amount;
  ev.push({ t: 'xp', uid: f.unit.uid, amount, text: `${capName(f)} gained ${amount} XP.` });
  const target = Math.min(MAX_LEVEL, levelForXp(f.unit.xp));
  while (f.unit.level < target) {
    const oldMax = f.maxIntegrity;
    f.unit.level++;
    f.maxIntegrity = statsOf(f.unit).integrity;
    if (f.unit.integrity > 0) f.unit.integrity = Math.min(f.maxIntegrity, f.unit.integrity + (f.maxIntegrity - oldMax));
    ev.push({ t: 'level_up', uid: f.unit.uid, level: f.unit.level, text: `${capName(f)} reached level ${f.unit.level}!` });
    for (const m of movesLearnedAt(f.unit.species, f.unit.level)) {
      if (f.unit.moves.includes(m)) continue;
      if (f.unit.moves.length < 4) {
        f.unit.moves.push(m);
        ev.push({ t: 'learn_move', uid: f.unit.uid, move: m, needsChoice: false, text: `${capName(f)} learned ${move(m).name}!` });
      } else {
        s.pendingLearn.push({ uid: f.unit.uid, move: m });
        ev.push({ t: 'learn_move', uid: f.unit.uid, move: m, needsChoice: true, text: `${capName(f)} wants to learn ${move(m).name}. Forget a move?` });
      }
    }
  }
}

function kindMul(s: BattleState): number {
  return KIND_XP[s.setup.kind] ?? 1;
}

/** Enemy `e` is out of the fight (powered down or rebooted): XP, salvage, seen. */
export function enemyDefeated(s: BattleState, e: Fighter, rebooted: boolean, ev: TurnEvent[]): void {
  const total = xpYieldOf(e.unit, kindMul(s));
  const fought = s.player.filter((f) => f.fought && f.unit.integrity > 0);
  const share = Math.max(1, Math.ceil(total / Math.max(1, fought.length)));
  for (const f of s.player) {
    if (f.unit.integrity <= 0) continue;
    giveXp(s, f, f.fought ? share : Math.floor(total * BENCH_SHARE), ev);
  }
  for (const f of s.player) f.fought = false;
  const pf = s.player[s.pa];
  if (pf && pf.unit.integrity > 0) pf.fought = true;
  if (!rebooted && s.setup.kind !== 'training') {
    const sp = species(e.unit.species);
    const extra = sp.traits.includes('scrap_fed') ? 1 : 0;
    let first = true;
    for (const [id, n] of Object.entries(sp.salvage)) {
      s.salvaged[id] = (s.salvaged[id] ?? 0) + n + (first ? extra : 0);
      first = false;
    }
  }
}

/** Brings out the next enemy, or returns false when none remain. */
export function nextEnemy(s: BattleState, ev: TurnEvent[]): boolean {
  const i = s.enemy.findIndex((f) => f.unit.integrity > 0);
  if (i < 0) return false;
  const from = s.enemy[s.ea]!.unit.uid;
  s.ea = i;
  const e = s.enemy[i]!;
  if (!s.seen.includes(e.unit.species)) s.seen.push(e.unit.species);
  if (s.setup.kind === 'warden' && i > 0) {
    const line = WARDEN_PHASE_LINES[i - 1] ?? 'The Warden changes.';
    ev.push({ t: 'text', text: line });
    ev.push({ t: 'swap', side: 'enemy', from, to: e.unit.uid, index: i, text: `${nameOf(e).replace(/^the /, 'The ')} rises.`, phase: i + 1 });
    return true;
  }
  ev.push({ t: 'swap', side: 'enemy', from, to: e.unit.uid, index: i, text: `${nameOf(e).replace(/^the /, 'The ')} moves in.` });
  return true;
}

