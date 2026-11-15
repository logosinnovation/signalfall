// Synthetic breach scenarios (no simulation step): shields and fight time are set by hand so the "never twice in a
// row" rules are exercised directly. Used by checkBreaches() (breachcheck.ts).

import { newGameState } from '../../contracts/state';
import { BREACH_TUNE, type BreachSignal, createBreach, endBreach, tickBreach } from './breach';
import { createBattle } from './sim';

const DT = 0.1;

function rig(sector: number, seed: number) {
  const b = createBattle(newGameState(), 'raider_gunship', seed);
  const br = createBreach('raider_gunship', seed, sector);
  b.t = BREACH_TUNE.minTime + 5;
  const log: { t: number; sig: Exclude<BreachSignal, null>; shields: number }[] = [];
  /** Hold the shields at `layers` for `secs`; returns the signals seen. Landed breaches are resolved as won at once. */
  const hold = (layers: number, secs: number): void => {
    for (let n = Math.round(secs / DT); n > 0; n--) {
      b.player.shields = layers;
      b.t += DT;
      const sig = tickBreach(br, b, DT);
      if (!sig) continue;
      log.push({ t: b.t, sig, shields: b.player.shields });
      if (sig === 'breach') endBreach(br);
      if (sig === 'warn') {
        // keep the shields down through the warning so it lands
        for (let k = Math.ceil(BREACH_TUNE.warn / DT) + 1; k > 0 && br.phase === 'warning'; k--) {
          b.t += DT;
          const s2 = tickBreach(br, b, DT);
          if (s2) log.push({ t: b.t, sig: s2, shields: b.player.shields });
          if (s2 === 'breach') endBreach(br);
        }
      }
    }
  };
  /** Shields down 3 s, up 0.5 s, repeated for `secs`. */
  const toggle = (secs: number): void => {
    for (let t = 0; t < secs; t += 3.5) {
      hold(0, 3);
      hold(1, 0.5);
    }
  };
  const breaches = () => log.filter((x) => x.sig === 'breach');
  return { b, br, log, hold, toggle, breaches };
}

/** Returns failures (empty = pass). */
export function syntheticBreachChecks(seeds = [1, 2, 3, 4, 5, 6, 7, 8]): string[] {
  const fail: string[] = [];
  for (const seed of seeds) {
    // A: after a breach, shields held at 0 for 300 s never open another window
    {
      const r = rig(3, seed);
      r.toggle(600);
      const first = r.breaches()[0];
      if (!first) fail.push(`seed ${seed}: no breach in 600 s of shield toggling`);
      else {
        const n = r.log.length;
        r.hold(0, 300);
        if (r.log.length !== n) fail.push(`seed ${seed}: a warning with shields never back up after a breach`);
      }
    }
    // B: toggling inside the cooldown gives nothing; afterwards sector 3 allows a 2nd breach but never a 3rd
    for (const sector of [0, 3]) {
      const r = rig(sector, seed);
      while (!r.breaches().length && r.b.t < 2000) r.toggle(3.5);
      const t1 = r.breaches()[0]?.t ?? 0;
      const n = r.log.length;
      r.toggle(BREACH_TUNE.cooldown - 6);
      if (r.log.length !== n) fail.push(`s${sector} seed ${seed}: warning inside the cooldown`);
      r.toggle(1500);
      const bs = r.breaches();
      const want = sector >= BREACH_TUNE.lateSector ? BREACH_TUNE.maxLate : BREACH_TUNE.maxEarly;
      if (bs.length !== want) fail.push(`s${sector} seed ${seed}: ${bs.length} breaches, expected exactly ${want}`);
      if (bs.length > 1 && bs[1].t - t1 < BREACH_TUNE.cooldown) fail.push(`s${sector} seed ${seed}: second breach ${(bs[1].t - t1).toFixed(1)} s after the first`);
      for (const x of bs) if (x.shields > 0) fail.push(`s${sector} seed ${seed}: breach with shields up`);
    }
  }
  return fail;
}
