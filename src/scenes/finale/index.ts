// Scene 'finale': Cantor's Deep (see scene.ts). Debug: window.__game.finale.
//   start({ role?, fragments? })  canonical Phase-3 state at world 499, progress reset, warp to the landing
//   toCore()                     open both gates, warp to the core: the Warden scene plays (pump with step + advance)
//   choose(kind)                 'silence' | 'share': skip straight to the ending scene with that ending
//   skipToCredits()              ending scene, credits roll (state written as for a real ending)
//   stage()                      current finale stage (0..4)
import type { Engine } from '../../engine';
import type { Role } from '../../contracts/state';
import { gs } from '../../game';
import { FinaleScene } from './scene';
import { canonicalFinaleState, finaleStage, resetFinaleProgress, setFinaleStage } from './state';

export function install(engine: Engine): void {
  engine.register('finale', (e) => new FinaleScene(e));
  engine.registerDebug('finale', {
    start: (o: { role?: Role; fragments?: number } = {}) => {
      canonicalFinaleState({ role: o.role, fragments: o.fragments, keepFragments: o.fragments === undefined });
      resetFinaleProgress();
      engine.goto('finale', { dev: true }, 'none');
      return true;
    },
    toCore: () => {
      if (!gs().player.role) canonicalFinaleState();
      setFinaleStage(3);
      engine.goto('finale', { dev: true, core: true }, 'none');
      return true;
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
