// window.__game.mission: test and dev helpers for the planet scene (resolved lazily against the active scene).
//   solveGates()            open every gate instantly (solved visuals, persisted)
//   clearEnemies()          remove every enemy (no rewards)
//   restoreRelay(opts?)     run the climax; opts { skipTuning = true, skipDefense = true } (a cutscene: pump dialogue)
//   tune()                  lock the carrier if the tuning modal is open
//   finishDefense()         fill the reboot ring now (the RESTORED sequence follows)
//   complete()              restore the relay (skips) and lift off to the ship { returned: world }
//   evac()                  run the downed/evacuation sequence
//   goto(target)            teleport to 'relay' | 'beacon' | 'gate0'.. | a POI id
//   info()                  small JSON summary of the mission

import type { Engine } from '../../engine';
import { gs } from '../../game';
import { bankLedger, ledger, isTaken } from './mission';
import { restoreRelay, type RestoreOpts } from './climax';
import type { PlanetScene } from './scene';

export function installMissionDebug(engine: Engine): void {
  const scene = (): PlanetScene | null => (engine.scenes.id === 'planet' ? (engine.current as unknown as PlanetScene) : null);
  const need = (): PlanetScene => {
    const s = scene();
    if (!s) throw new Error('[mission] the planet scene is not active');
    return s;
  };
  engine.registerDebug('mission', {
    solveGates: () => need().solveAllGates(),
    clearEnemies: () => {
      need().combat?.clearEnemies();
      return true;
    },
    restoreRelay: (o: RestoreOpts = {}) => {
      const s = need();
      if (s.restored || s.climaxRunning) return false;
      s.cutscene(restoreRelay(s, { skipTuning: o.skipTuning ?? true, skipDefense: o.skipDefense ?? true }), 'debug:restore');
      return true;
    },
    tune: () => {
      const m = engine.ui.top();
      if (m && m.id === 'signal_tuning' && m.choose) return m.choose(0);
      return false;
    },
    finishDefense: () => {
      const d = need().defense;
      if (!d) return false;
      d.k = 1;
      d.done = true;
      return true;
    },
    complete: () => {
      const s = need();
      s.combat?.clearEnemies();
      s.cutscene(
        (function* () {
          if (!s.restored) yield* restoreRelay(s, { skipTuning: true, skipDefense: true });
          s.leaving = true;
          bankLedger();
          engine.goto('ship', { returned: s.worldIndex }, 'fade');
          yield 1;
        })(),
        'debug:complete',
      );
      return true;
    },
    evac: () => {
      need().evac();
      return true;
    },
    goto: (target: string) => {
      const s = need();
      let p: { x: number; z: number } | null = null;
      if (target === 'relay') p = { x: s.layout.relay.interact.x, z: s.layout.relay.interact.z + 0.8 };
      else if (target === 'beacon') p = s.layout.pois.find((q) => q.kind === 'beacon') ?? s.layout.landing;
      else if (/^gate\d$/.test(target)) {
        const g = s.layout.gates[Number(target.slice(4))];
        if (g) p = g.use;
      } else {
        const q = s.layout.pois.find((x) => x.id === target);
        if (q) p = { x: q.x, z: q.z + 1.2 };
      }
      if (!p) return false;
      s.teleportPlayer(p.x, p.z);
      return true;
    },
    info: () => {
      const s = scene();
      if (!s) return { active: false };
      const st = gs();
      const l = ledger(s.worldIndex);
      return {
        active: true,
        world: s.worldIndex, name: s.world.name, biome: s.world.biome, difficulty: s.world.difficulty, authored: s.layout.authored,
        restored: s.restored, peaceful: s.peaceful, climax: s.climaxRunning, defense: s.defense ? +s.defense.k.toFixed(2) : null,
        gates: s.gates.map((g) => ({ id: g.site.id, type: g.site.type, solved: g.solved })),
        enemies: s.combat?.enemies.filter((e) => e.state !== 'gone').length ?? 0,
        pois: s.layout.pois.map((q) => ({ id: q.id, kind: q.kind, taken: isTaken(s.worldIndex, q.id) })),
        ledger: { items: { ...l.items }, scrap: l.scrap },
        relay: s.layout.relay.interact, landing: { x: s.layout.landing.x, z: s.layout.landing.z },
        player: s.player ? { x: +s.player.x.toFixed(2), z: +s.player.z.toFixed(2) } : null,
        phase: st.story.phase, lighthouses: st.story.lighthousesRestored.slice(), fragments: st.story.choirFragments,
        roleObjective: { ...st.story.roleObjective },
      };
    },
  });
}
