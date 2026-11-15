// Autoplay readiness (debug only): put the strongest crew in the squad and check a boss with simulateEngagement
// before the autoplay commits to it. Pure state + battle-engine calls; the Training Sim itself runs in debug.ts.

import type { EngagementSetup, RobotUnit } from '../contracts/battle';
import { createUnit, simulateEngagement, squadUnits, SQUAD_MAX, statsOf, unitFromCrew, unitFromLead, restoreUnit } from '../systems/battle';
import { hashSeed } from '../systems/battle/rng';
import { gs } from './game';

/** Power score of a unit: level first, then its stat total (for ties and upgrades). */
function power(u: RobotUnit): number {
  const st = statsOf(u);
  return u.level * 1000 + st.integrity + st.attack + st.defense + st.tech + st.shielding + st.speed;
}

/** Fill the squad with the strongest crew (the Robot Bay choice a careful player makes). Returns the squad ids. */
export function bestSquad(): string[] {
  const s = gs();
  const ranked = s.ship.crew.map((c) => ({ id: c.id, p: power(unitFromCrew(c)) })).sort((a, b) => b.p - a.p || (a.id < b.id ? -1 : 1));
  s.squad = ranked.slice(0, SQUAD_MAX - 1).map((r) => r.id);
  return s.squad.slice();
}

/**
 * Pick the crew pair that does best against `boss` when trained to `level` (seeded greedy simulations; the strongest
 * six crew by power are the candidates), and put it in the squad. Falls back to bestSquad() without a boss.
 */
export function bestSquadFor(boss: EngagementSetup, level: number, sims = 2): string[] {
  const s = gs();
  const ranked = s.ship.crew.map((c) => ({ id: c.id, u: unitFromCrew(c) })).sort((a, b) => power(b.u) - power(a.u) || (a.id < b.id ? -1 : 1));
  const cand = ranked.slice(0, 6);
  if (cand.length <= SQUAD_MAX - 1) return bestSquad();
  const at = (u: RobotUnit): RobotUnit => (u.level >= level ? u : createUnit(u.species, level, hashSeed('ready', u.uid)));
  const lead = at(unitFromLead(s));
  let best: string[] = [], bw = -1;
  for (let i = 0; i < cand.length; i++) {
    for (let j = i + 1; j < cand.length; j++) {
      let w = 0;
      for (let k = 0; k < sims; k++) {
        const squad = [lead, at(cand[i]!.u), at(cand[j]!.u)].map((u) => {
          const c = { ...u, moves: u.moves.slice(), upgrades: u.upgrades.slice() };
          restoreUnit(c);
          return c;
        });
        const out = simulateEngagement({ ...boss, seed: hashSeed(boss.seed, 'pick', k) }, squad, 'greedy', hashSeed('pick', i, j, k), { role: s.player.role, items: {}, recruit: false });
        if (out.result.outcome === 'win') w++;
      }
      if (w > bw) {
        bw = w;
        best = [cand[i]!.id, cand[j]!.id];
      }
    }
  }
  s.squad = best;
  return best.slice();
}

/** Win share of the current squad (fully repaired, as after a rest) against `setup` over `n` seeded greedy runs. */
export function readiness(setup: EngagementSetup, n = 4, label = 'ready'): number {
  const s = gs();
  let wins = 0;
  for (let i = 0; i < n; i++) {
    const squad = squadUnits(s).map((u) => {
      const c = { ...u, moves: u.moves.slice(), upgrades: u.upgrades.slice() };
      restoreUnit(c);
      return c;
    });
    const seed = hashSeed('autoplay', label, i);
    const out = simulateEngagement({ ...setup, seed: hashSeed(setup.seed, i) }, squad, 'greedy', seed, {
      role: s.player.role, items: {}, recruit: false,
    });
    if (out.result.outcome === 'win') wins++;
  }
  return wins / n;
}

/** Lowest level in the squad (lead included). */
export function squadMin(): number {
  return Math.min(...squadUnits(gs()).map((u) => u.level));
}
