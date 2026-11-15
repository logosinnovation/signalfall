// Scene 'finale': Cantor's Deep (see scene.ts). Debug: window.__game.finale.
//   start({ role?, fragments?, level? })  canonical Phase-3 state at world 499, progress reset, warp to the landing
//                                         (level: set the lead robot's level, e.g. 50 for a hand-played run)
//   toCore()                     open both gates, warp to the core: the Warden build-up + engagement + scene play
//   warden({ force? })           jump straight to the Warden (the checkpoint: core, short build-up, engagement);
//                                force 'win' | 'lose' skips the engagement screen with that outcome
//   packs()                      live lattice packs: [{ id, group, label }]
//   engage(i = 0, force?)        start an engagement with live pack i (force 'win' | 'withdrew' | 'lose')
//   solveGates()                 open every unsolved crossing instantly
//   auto(on)                     engagements resolve instantly with the greedy policy
//   choose(kind)                 'silence' | 'share': skip straight to the ending scene with that ending
//   skipToCredits()              ending scene, credits roll (state written as for a real ending)
//   stage()                      current finale stage (0..4); warden() state: wardenState()
import type { Engine } from '../../engine';
import type { Role } from '../../contracts/state';
import { gs } from '../../game';
import { restoreUnit, unitFromLead, writeLead, xpForLevel } from '../../systems/battle';
import { unitLabel } from '../planet/units';
import type { ForcedOutcome } from './engage';
import { resetLattice } from './lattice';
import { FinaleScene } from './scene';
import { canonicalFinaleState, finaleStage, resetFinaleProgress, setFinaleStage } from './state';
import { resetWarden, wardenBeaten, wardenTries } from './warden';

function setLeadLevel(level: number): void {
  const s = gs();
  const lv = Math.max(1, Math.min(50, Math.round(level)));
  s.robot.level = lv;
  s.robot.xp = xpForLevel(lv);
  const u = unitFromLead(s);
  restoreUnit(u);
  writeLead(s, u);
}

export function install(engine: Engine): void {
  engine.register('finale', (e) => new FinaleScene(e));
  const scene = (): FinaleScene | null => (engine.scenes.id === 'finale' ? (engine.current as unknown as FinaleScene) : null);
  const need = (): FinaleScene => {
    const s = scene();
    if (!s) throw new Error('[finale] the finale scene is not active');
    return s;
  };
  engine.registerDebug('finale', {
    start: (o: { role?: Role; fragments?: number; level?: number } = {}) => {
      canonicalFinaleState({ role: o.role, fragments: o.fragments, keepFragments: o.fragments === undefined });
      resetFinaleProgress();
      resetLattice();
      resetWarden();
      if (o.level) setLeadLevel(o.level);
      engine.goto('finale', { dev: true }, 'none');
      return true;
    },
    toCore: () => {
      if (!gs().player.role) canonicalFinaleState();
      setFinaleStage(3);
      engine.goto('finale', { dev: true, core: true }, 'none');
      return true;
    },
    warden: (o: { force?: ForcedOutcome } = {}) => {
      if (!gs().player.role) canonicalFinaleState();
      setFinaleStage(3);
      delete gs().ext['finale.wardenBeaten'];
      if (!wardenTries()) gs().ext['finale.wardenTries'] = 1; // the checkpoint: short build-up
      engine.goto('finale', { dev: true, core: true, forceWarden: o.force }, 'none');
      return true;
    },
    wardenState: () => ({ tries: wardenTries(), beaten: wardenBeaten(), stage: finaleStage() }),
    packs: () => (scene()?.lattice?.units?.live ?? []).map((u) => ({ id: u.plan.id, group: u.plan.group, label: unitLabel(u) })),
    engage: (i = 0, force?: ForcedOutcome) => {
      const sc = need();
      const u = sc.lattice?.units?.live[i];
      if (!u) return false;
      sc.engage(u, force);
      return true;
    },
    solveGates: () => {
      need().gates?.solveAll();
      return true;
    },
    auto: (on = true) => {
      need().autoEngage = !!on;
      return on;
    },
    choose: (kind: 'silence' | 'share' = 'silence') => {
      const k = kind === 'share' ? 'share' : 'silence';
      if (!gs().player.role) canonicalFinaleState();
      setFinaleStage(4);
      engine.goto('ending', { ending: k }, 'none');
      return k;
    },
    skipToCredits: () => {
      if (!gs().player.role) canonicalFinaleState();
      const k = gs().story.ending ?? 'silence';
      engine.goto('ending', { ending: k, skipTo: 'credits' }, 'none');
      return k;
    },
    stage: () => finaleStage(),
  });
}
