// window.__game.mission: test and dev helpers for the planet scene (resolved lazily against the active scene).
//   solveGates()            open every gate instantly (solved visuals, persisted)
//   clearEnemies()          resolve every encounter unit through openEngagement(..., { auto: true }) (a cutscene:
//                           pump it). Stops at the first loss (Signal lost -> the ship). Returns the units queued
//   engage(id?, { force? }) engage one unit (nearest by default); force 'withdrew' | 'lose' skips the fight
//   fightGuardian(o?)       tuning skipped, then the relay Guardian (o.force: 'lose' | 'withdrew'); win -> RESTORED
//   restoreRelay(opts?)     the climax; opts { skipTuning = true, skipGuardian = false, force? } (a cutscene)
//   tune()                  lock the carrier if the tuning modal is open
//   complete()              restore the relay (Guardian fought) and lift off to the ship { returned: world }
//   signalLost(reason?)     run Signal lost from here ('hazard' default)
//   hazardDeath()           stand in a hazard zone (or anywhere) with 1 health: the drain runs Signal lost
//   goto(target)            teleport to 'relay' | 'beacon' | 'gate0'.. | a POI id | an encounter unit id
//   info()                  small JSON summary of the mission
// window.__game.squad (any scene):
//   levels()                squad [{ uid, species, level, integrity% }]
//   train(o?)               Training Sim engagements (auto) until the lead reaches o.lead and every squad robot
//                           o.min (or o.n fights; at most o.max). A cutscene of the current walkable scene: pump it

import type { Engine, WorldScene } from '../../engine';
import type { SignalLostReason } from '../../game';
import { gs } from '../../game';
import { squadUnits, statsOf, trainingSetup } from '../../systems/battle';
import { hashSeed } from '../../systems/battle/rng';
import { openEngagement } from '../../ui/battle';
import { bankLedger, ledger, isTaken } from './mission';
import { restoreRelay, type RestoreOpts } from './climax';
import { engageUnit, type ForcedOutcome } from './engage';
import type { PlanetScene } from './scene';

export function installMissionDebug(engine: Engine): void {
  const scene = (): PlanetScene | null => (engine.scenes.id === 'planet' ? (engine.current as unknown as PlanetScene) : null);
  const need = (): PlanetScene => {
    const s = scene();
    if (!s) throw new Error('[mission] the planet scene is not active');
    return s;
  };
  const relay = (s: PlanetScene, o: RestoreOpts): boolean => {
    if (s.restored || s.climaxRunning) return false;
    s.cutscene(restoreRelay(s, { skipTuning: o.skipTuning ?? true, skipGuardian: o.skipGuardian ?? false, force: o.force }), 'debug:restore');
    return true;
  };
  engine.registerDebug('mission', {
    solveGates: () => need().solveAllGates(),
    clearEnemies: () => {
      const s = need();
      const list = s.units?.live ?? [];
      if (!list.length) return 0;
      s.cutscene(
        (function* () {
          const was = s.autoEngage;
          s.autoEngage = true; // every engagement through openEngagement(..., { auto: true })
          try {
            for (const u of list) {
              if (u.st.gone) continue;
              const o = yield* engageUnit(s, u);
              if (o === 'lose') return;
            }
          } finally {
            s.autoEngage = was;
          }
        })(),
        'debug:clear',
      );
      return list.length;
    },
    engage: (id?: string, o: { force?: ForcedOutcome } = {}) => {
      const s = need();
      const p = s.player;
      const live = s.units?.live ?? [];
      const u = id ? live.find((x) => x.plan.id === id) : p
        ? live.slice().sort((a, b) => Math.hypot(a.actors[0]!.x - p.x, a.actors[0]!.z - p.z) - Math.hypot(b.actors[0]!.x - p.x, b.actors[0]!.z - p.z))[0]
        : live[0];
      if (!u || s.inCutscene) return false;
      s.cutscene(engageUnit(s, u, o.force), `debug:engage:${u.plan.id}`);
      return u.plan.id;
    },
    fightGuardian: (o: { force?: ForcedOutcome } = {}) => relay(need(), { skipTuning: true, force: o.force }),
    restoreRelay: (o: RestoreOpts = {}) => relay(need(), o),
    tune: () => {
      const m = engine.ui.top();
      if (m && m.id === 'signal_tuning' && m.choose) return m.choose(0);
      return false;
    },
    complete: () => {
      const s = need();
      s.cutscene(
        (function* () {
          if (!s.restored) yield* restoreRelay(s, { skipTuning: true });
          if (!s.restored) return; // Guardian lost: Signal lost already sent you home
          s.leaving = true;
          bankLedger();
          engine.goto('ship', { returned: s.worldIndex }, 'fade');
          yield 1;
        })(),
        'debug:complete',
      );
      return true;
    },
    signalLost: (reason: SignalLostReason = 'hazard') => {
      need().lost(reason);
      return true;
    },
    hazardDeath: () => {
      const s = need();
      const z = s.layout.zones.find((q) => q.kind === 'hazard' && q.hazard && q.hazard !== 'none');
      if (z) {
        const [x0, z0, x1, z1] = z.rects[0]!;
        s.teleportPlayer((x0 + x1) / 2, (z0 + z1) / 2);
      }
      const st = gs();
      st.player.health = 0.05;
      st.player.suit.mods = [];
      return z ? z.hazard : null;
    },
    goto: (target: string) => {
      const s = need();
      let p: { x: number; z: number } | null = null;
      const unit = s.units?.live.find((u) => u.plan.id === target);
      if (target === 'relay') p = { x: s.layout.relay.interact.x, z: s.layout.relay.interact.z + 0.8 };
      else if (target === 'beacon') p = s.layout.pois.find((q) => q.kind === 'beacon') ?? s.layout.landing;
      else if (unit) p = { x: unit.actors[0]!.x, z: unit.actors[0]!.z + 1.6 };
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
      const live = s.units?.live ?? [];
      return {
        active: true,
        world: s.worldIndex, name: s.world.name, biome: s.world.biome, difficulty: s.world.difficulty, authored: s.layout.authored,
        restored: s.restored, peaceful: s.peaceful, climax: s.climaxRunning, guardian: !!s.guardianActor,
        gates: s.gates.map((g) => ({ id: g.site.id, type: g.site.type, solved: g.solved })),
        enemies: live.length,
        hidden: !!s.units && s.units.time < s.units.hiddenUntil, field: s.field.slots().map((f) => ({ id: f.id, key: f.key, locked: f.locked, cd: +f.cd.toFixed(1) })),
        units: live.map((u) => ({
          id: u.plan.id, kind: u.plan.setup.kind, x: +u.actors[0]!.x.toFixed(1), z: +u.actors[0]!.z.toFixed(1),
          enemies: u.plan.setup.enemies.map((e) => `${e.species}:${e.level}`), ignoring: u.st.ignoreUntil > (s.units?.time ?? 0),
          held: (u.st.heldUntil ?? 0) > (s.units?.time ?? 0), lured: !!u.lure, scanned: u.scanned, strike: u.st.strike ?? null, label: u.actors[0]!.nameplate,
        })),
        pois: s.layout.pois.map((q) => ({ id: q.id, kind: q.kind, taken: isTaken(s.worldIndex, q.id) })),
        ledger: { items: { ...l.items }, scrap: l.scrap },
        relay: s.layout.relay.interact, landing: { x: s.layout.landing.x, z: s.layout.landing.z },
        player: s.player ? { x: +s.player.x.toFixed(2), z: +s.player.z.toFixed(2) } : null,
        phase: st.story.phase, lighthouses: st.story.lighthousesRestored.slice(), fragments: st.story.choirFragments,
        roleObjective: { ...st.story.roleObjective },
      };
    },
  });
  installSquadDebug(engine);
}

function installSquadDebug(engine: Engine): void {
  let trainN = 0;
  engine.registerDebug('squad', {
    levels: () => squadUnits(gs()).map((u) => ({ uid: u.uid, species: u.species, level: u.level, integrity: Math.round((100 * u.integrity) / statsOf(u).integrity) })),
    /** Training Sim engagements, auto-resolved inside one cutscene of the current walkable scene (pump it). */
    train: (o: { lead?: number; min?: number; n?: number; max?: number } = {}) => {
      const w = engine.current as WorldScene | null;
      if (!w || !('cutscene' in w) || w.inCutscene) return false;
      const max = o.max ?? 400;
      w.cutscene(
        (function* () {
          for (let i = 0; i < max; i++) {
            const squad = squadUnits(gs());
            const goal = o.lead !== undefined || o.min !== undefined;
            if (goal && squad[0]!.level >= (o.lead ?? 0) && Math.min(...squad.map((u) => u.level)) >= (o.min ?? 0)) return;
            if (!goal && i >= (o.n ?? 1)) return;
            yield* openEngagement(engine, trainingSetup(squad, hashSeed('autoplay-sim', trainN++)), { auto: true });
          }
        })(),
        'debug:train',
      );
      return true;
    },
  });
}
