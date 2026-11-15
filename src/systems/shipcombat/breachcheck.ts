// Headless breach check (Node-safe): runs autopilot fights with the breach ticker beside the simulation and
// reports rule violations. Used by tools (tools/shipcombat/balance.ts can call checkBreaches()).
// Rules checked: only boarding-capable enemies ever warn or breach; every breach lands with the player's shields at
// 0 layers; never more than BreachState.max per fight; two breaches never follow each other (shields back up in
// between and at least BREACH_TUNE.cooldown seconds apart); breaching does not change the simulation itself;
// deterministic per seed; breaches do happen (the check is not vacuous) but not in most fights.

import { newGameState, type GameState } from '../../contracts/state';
import { SHIP_CLASS_IDS } from '../../contracts/gameplay';
import { autopilot, runAi } from './ai';
import { BREACH_TUNE, createBreach, endBreach, tickBreach } from './breach';
import { boardingSource } from './data';
import { createBattle, step } from './sim';
import { simulate } from './index';
import { syntheticBreachChecks } from './breachcheck2';

export interface BreachFight {
  result: string;
  time: number;
  warns: number;
  breaches: { t: number; shields: number }[];
  violations: string[];
}

const DT = 1 / 60;

/** One fight with the breach ticker; a breach is resolved at once as a won engagement (the fight resumes). */
export function breachFight(state: GameState, enemy: string, seed: number, sector: number, maxTime = 300): BreachFight {
  const st = JSON.parse(JSON.stringify(state)) as GameState;
  const b = createBattle(st, enemy, seed);
  const br = createBreach(enemy, seed, sector);
  const out: BreachFight = { result: 'timeout', time: 0, warns: 0, breaches: [], violations: [] };
  let lastBreach = -1;
  let upSince = true;
  while (!b.result && b.t < maxTime) {
    autopilot(b, DT);
    step(b, DT, runAi);
    b.events.length = 0;
    if (b.player.shields > 0) upSince = true;
    const sig = tickBreach(br, b, DT);
    if (sig === 'warn') out.warns++;
    if (sig !== 'breach') continue;
    const t = b.t;
    out.breaches.push({ t, shields: b.player.shields });
    if (b.player.shields > 0) out.violations.push(`breach with shields up (${b.player.shields}) at ${t.toFixed(1)}s`);
    if (lastBreach >= 0 && !upSince) out.violations.push(`breach twice in a row at ${t.toFixed(1)}s (shields never came back)`);
    if (lastBreach >= 0 && t - lastBreach < BREACH_TUNE.cooldown) out.violations.push(`breach ${(t - lastBreach).toFixed(1)}s after the last`);
    if (out.breaches.length > br.max) out.violations.push(`${out.breaches.length} breaches (max ${br.max})`);
    lastBreach = t;
    upSince = false;
    endBreach(br);
  }
  out.result = b.result ?? 'timeout';
  out.time = b.t;
  return out;
}

/** Ships for the check: the fresh newGameState() ship and a mid-game ship with two shield layers. */
function ships(): { label: string; state: GameState }[] {
  const mid = newGameState();
  mid.ship.reactor = 11;
  mid.ship.systems.shields = { level: 4, power: 4, damage: 0 };
  mid.ship.systems.weapons = { level: 3, power: 3, damage: 0 };
  mid.ship.weapons = ['burst_laser', 'pulse_laser'];
  return [{ label: 'fresh', state: newGameState() }, { label: 'mid', state: mid }];
}

/** Run the whole check. Returns failures (empty = pass) and report lines. */
export function checkBreaches(n = 60): { failures: string[]; lines: string[] } {
  const failures: string[] = [];
  const lines: string[] = [];
  for (const { label, state } of ships()) {
    for (const enemy of SHIP_CLASS_IDS) {
      const capable = boardingSource(enemy) !== null;
      for (const sector of [0, 3]) {
        let fights = 0, withBreach = 0, total = 0, warns = 0;
        for (let i = 0; i < n; i++) {
          const seed = 1000 + i * 7919;
          const f = breachFight(state, enemy, seed, sector);
          fights++;
          warns += f.warns;
          total += f.breaches.length;
          if (f.breaches.length) withBreach++;
          for (const v of f.violations) failures.push(`${label} vs ${enemy} s${sector} seed ${seed}: ${v}`);
          if (!capable && (f.warns || f.breaches.length)) failures.push(`${label} vs ${enemy}: a non-boarding hull breached`);
          if (i < 4) {
            const ref = simulate(enemy, state, seed);
            if (ref.result !== f.result || Math.abs(ref.time - f.time) > 1e-6) failures.push(`${label} vs ${enemy} seed ${seed}: breach ticker changed the fight`);
            const again = breachFight(state, enemy, seed, sector);
            if (JSON.stringify(again.breaches) !== JSON.stringify(f.breaches)) failures.push(`${label} vs ${enemy} seed ${seed}: not deterministic`);
          }
        }
        const rate = withBreach / fights;
        lines.push(`${label} vs ${enemy} (sector ${sector}): ${(rate * 100).toFixed(0)}% fights breached, ${total} breaches, ${warns} warnings`);
        const fair = (label === 'fresh' && enemy === 'raider_corvette') || (label === 'mid' && capable);
        if (fair && rate > 0.35) failures.push(`${label} vs ${enemy} s${sector}: breaches in ${(rate * 100).toFixed(0)}% of fights (too many for a fair matchup)`);
      }
    }
  }
  for (const enemy of ['raider_corvette', 'raider_gunship', 'seeder_sentinel']) {
    const any = lines.some((l) => l.includes(` vs ${enemy} `) && !/: 0% fights/.test(l));
    if (!any) failures.push(`${enemy}: never breached in any run (check is vacuous)`);
  }
  const syn = syntheticBreachChecks();
  lines.push(`synthetic: cooldown, shields-up rule and per-fight cap over 8 seeds: ${syn.length ? syn.length + ' failures' : 'ok'}`);
  failures.push(...syn);
  return { failures, lines };
}
