// Freeze the current scene while the engagement runs (same technique as the pause menu: the sim really stops, and the
// caller's own coroutine, which ticks inside scene.update, waits with it).
import type { Engine } from '../../engine';

export interface Frozen {
  sc: Record<string, unknown>;
  hadUpdate: boolean;
  update: unknown;
  hadPre: boolean;
  pre: unknown;
}

export function freezeScene(engine: Engine): Frozen | null {
  const sc = engine.current as unknown as Record<string, unknown> | null;
  if (!sc) return null;
  const has = (k: string) => Object.prototype.hasOwnProperty.call(sc, k);
  const f: Frozen = { sc, hadUpdate: has('update'), update: sc.update, hadPre: has('preRender'), pre: sc.preRender };
  const origPre = sc.preRender as ((a: number) => void) | undefined;
  sc.update = () => undefined;
  if (typeof origPre === 'function') sc.preRender = () => origPre.call(sc, 1);
  return f;
}

export function unfreezeScene(f: Frozen | null): void {
  if (!f) return;
  const { sc } = f;
  if (f.hadUpdate) sc.update = f.update;
  else delete sc.update;
  if (f.hadPre) sc.preRender = f.pre;
  else delete sc.preRender;
}
