// Move scoring shared by the enemy AI and the simulator's greedy policy.
import type { MoveDef } from '../../contracts/battle';
import { move } from './data';
import { canHurt, expectedDamage, hitChance, noEffectOn } from './damage';
import { canHaveStatus } from './effects';
import { activeE, activeP } from './fighter';
import { scriptedMove, scriptedOnly } from './boss_script';
import { rnd } from './rng';
import type { BattleAction, BattleState, Fighter } from './types';

/** What a robot does when nothing it knows can damage its opponent: a plain Kinetic hit (no species is immune), free. */
export const LAST_RESORT = 'lunge';

/**
 * Moves `f` can use right now (energy, Jammed, charging). Always non-empty (falls back to the basic move). Against a
 * `foe` that is immune to every attack it knows, it can also use LAST_RESORT, so neither side is ever left with nothing to do.
 */
export function usableMoves(f: Fighter, foe?: Fighter): string[] {
  if (f.charging) return [f.charging];
  const out = f.unit.moves.filter((id) => {
    const m = move(id);
    if (m.cost > f.unit.energy) return false;
    if (f.unit.status === 'jammed' && m.category === 'status') return false;
    return true;
  });
  if (!out.length) out.push(f.unit.moves.find((id) => move(id).cost === 0) ?? f.unit.moves[0] ?? LAST_RESORT);
  if (foe && !out.includes(LAST_RESORT) && !canHurt(f, foe)) out.push(LAST_RESORT);
  return out;
}

/** Heuristic value of `user` using `mv` on `target` (roughly: integrity points gained for our side). */
export function scoreMove(user: Fighter, target: Fighter, mv: MoveDef): number {
  if (noEffectOn(target, mv)) return -mv.cost * 0.02;
  const hp = user.unit.integrity / user.maxIntegrity;
  let v = 0;
  if (mv.category !== 'status') {
    const d = expectedDamage(user, target, mv);
    v += Math.min(d, target.unit.integrity);
    if (d >= target.unit.integrity) v += target.maxIntegrity * 0.5;
    for (const e of mv.effects ?? []) if (e.kind === 'recoil') v -= d * (e.pct / 100) * 0.8;
  }
  const hit = hitChance(user, target, mv);
  for (const e of mv.effects ?? []) {
    if (e.kind === 'status' && e.target === 'foe' && canHaveStatus(target, e.status)) {
      const worth = e.status === 'frozen' ? 0.35 : e.status === 'shorted' ? 0.25 : e.status === 'jammed' ? 0.1 : 0.22;
      v += target.maxIntegrity * worth * (e.chance / 100) * hit * (target.unit.integrity / target.maxIntegrity);
    } else if (e.kind === 'heal') {
      const missing = user.maxIntegrity - user.unit.integrity;
      v += hp < 0.5 ? Math.min(missing, (user.maxIntegrity * e.pct) / 100) * 1.3 : hp < 0.75 ? missing * 0.2 : -5;
    } else if (e.kind === 'stat' && mv.category === 'status') {
      const t = e.target === 'self' ? user : target;
      const cur = t.stages[e.stat];
      const good = e.target === 'self' ? e.stages > 0 : e.stages < 0;
      if (good && Math.abs(cur) < 2 && hp > 0.6) v += target.maxIntegrity * 0.08 * Math.abs(e.stages);
    } else if (e.kind === 'shield' && user.shieldTurns === 0 && hp > 0.4) {
      v += target.maxIntegrity * 0.15;
    } else if (e.kind === 'cleanse' && user.unit.status) {
      v += user.maxIntegrity * 0.2;
    } else if (e.kind === 'crit_up' && mv.category === 'status' && !user.critUp && hp > 0.6) {
      v += target.maxIntegrity * 0.08;
    }
  }
  return v - mv.cost * 0.02;
}

/** Best move for `user` against `target` (noise from the battle RNG when `noise` > 0). */
export function bestMove(s: BattleState, user: Fighter, target: Fighter, noise = 0, exclude: readonly string[] = []): string {
  let best = '';
  let bestV = -Infinity;
  const all = usableMoves(user, target);
  const free = all.filter((id) => !exclude.includes(id));
  for (const id of free.length ? free : all) {
    let v = scoreMove(user, target, move(id));
    if (noise > 0) v *= 1 - noise / 2 + rnd(s) * noise;
    if (v > bestV) {
      bestV = v;
      best = id;
    }
  }
  return best;
}

/** Enemy AI: expected damage, status value, healing when low. */
export function chooseEnemyAction(s: BattleState): BattleAction {
  const boss = s.setup.kind === 'guardian' || s.setup.kind === 'lighthouse' || s.setup.kind === 'warden';
  const f = activeE(s);
  const scripted = scriptedMove(s, f);
  if (scripted) return { kind: 'move', move: scripted };
  return { kind: 'move', move: bestMove(s, f, activeP(s), boss ? 0.05 : 0.3, scriptedOnly(f)) };
}
