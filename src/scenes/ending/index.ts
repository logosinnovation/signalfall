// Scene 'ending' { ending: 'silence' | 'share', skipTo?: 'credits' } (see scene.ts). Debug: window.__game.ending.
//   phase()    current phase: core | network | montage | epilogue | pip | credits | end
//   skip()     jump to the credits at the next phase boundary
//   toTitle()  leave for the title now
import type { Engine } from '../../engine';
import { EndingScene } from './scene';

export function install(engine: Engine): void {
  engine.register('ending', (e) => new EndingScene(e));
  const cur = (): EndingScene | null => (engine.current instanceof EndingScene ? engine.current : null);
  engine.registerDebug('ending', {
    phase: () => cur()?.phase ?? null,
    skip: () => {
      const s = cur();
      if (!s) return false;
      s.skip = true;
      return true;
    },
    toTitle: () => {
      engine.goto('title', undefined, 'fade');
      return true;
    },
  });
}
