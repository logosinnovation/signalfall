// Run a gate's visual sequence as a cutscene for a party on foot, without the real-time combat controller.

import type { GateSite } from '../../contracts/gameplay';
import type { Actor, Co, WorldScene } from '../../engine';
import { performGateSolution } from './sequences';

export interface RunGateOpts {
  /** Actors whose `controlled` flag is saved before and restored after (AI-driven allies). */
  hold?: (Actor | null | undefined)[];
  /** Runs after the sequence, also when the cutscene is cut short. */
  onDone?: () => void;
}

/** Play the gate's visual sequence as a scene cutscene (id `gate:<id>`). Ends with the tiles patched. */
export function runGateSolution(scene: WorldScene, site: GateSite, ability: string, doer: Actor, opts: RunGateOpts = {}): void {
  const restore: { a: Actor; c: boolean }[] = [];
  for (const a of opts.hold ?? []) if (a) restore.push({ a, c: a.controlled });
  function* run(): Co {
    try {
      yield* performGateSolution(scene, site, ability, doer);
    } finally {
      for (const r of restore) if (!r.a.removed) r.a.controlled = r.c;
      opts.onDone?.();
    }
  }
  scene.cutscene(run(), `gate:${site.id}`);
}
