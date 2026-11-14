// Scene registry + the single active scene + transitions (fade, iris, pixel dissolve).

import type { Engine } from '../engine';
import type { UI } from '../ui/ui';
import type { CameraRig } from '../world/camera';

export interface SceneDebug {
  player?(): { x: number; z: number } | null;
  teleport?(x: number, z: number): void;
  interactables?(): { id: string; x: number; z: number; label: string }[];
  /** Use an interactable. strict: refuse (warn, return false) when it is out of reach, disabled or the scene is
   *  locked by a cutscene/modal, like a real key press would. Returns true when the handler ran. */
  interact?(id: string, opts?: { strict?: boolean }): boolean | void;
}

export interface Scene {
  readonly id: string;
  enter(params?: unknown): void;
  exit(): void;
  /** Fixed tick (dt = 1/60). */
  update(dt: number): void;
  /** Draw this scene's HUD layer (under modals). */
  drawUI?(ui: UI): void;
  /** Every rendered frame before drawing; alpha interpolates between ticks. */
  preRender?(alpha: number): void;
  /** World point the iris transition centers on (usually the player). */
  focus?(): { x: number; y?: number; z: number } | null;
  /** Camera rig, if the scene has one (cutscene camera helpers use it). */
  readonly camera?: CameraRig;
  readonly debug?: SceneDebug;
}

export type SceneFactory = (engine: Engine) => Scene;
export type TransitionKind = 'fade' | 'iris' | 'dissolve' | 'none';
export type TransitionSpec = TransitionKind | { kind: TransitionKind; duration?: number; color?: string };

const DEFAULT_DUR: Record<TransitionKind, number> = { fade: 0.6, iris: 0.9, dissolve: 0.8, none: 0 };

interface TransState {
  phase: 'out' | 'in';
  t: number;
  dur: number;
  kind: Exclude<TransitionKind, 'none'>;
  color: string;
  id: string;
  params: unknown;
}

export class SceneManager {
  private factories = new Map<string, SceneFactory>();
  current: Scene | null = null;
  private trans: TransState | null = null;
  private pending: { id: string; params: unknown } | null = null;
  /** Called between exit() of the old scene and enter() of the new one. */
  onSwap: ((from: string | null, to: string) => void) | null = null;

  constructor(private engine: Engine) {}

  register(id: string, factory: SceneFactory): void {
    if (this.factories.has(id)) console.warn(`[scenes] "${id}" registered twice; the last one wins`);
    this.factories.set(id, factory);
  }

  has(id: string): boolean {
    return this.factories.has(id);
  }

  list(): string[] {
    return [...this.factories.keys()];
  }

  get id(): string {
    return this.current?.id ?? '';
  }

  get transitioning(): boolean {
    return !!this.trans || !!this.pending;
  }

  /** Change scene with a transition (applied at the next tick; instant in fast mode). */
  goto(id: string, params?: unknown, spec: TransitionSpec = 'fade'): void {
    if (!this.factories.has(id)) {
      console.warn(`[scenes] goto("${id}"): no such scene`);
      return;
    }
    const s = typeof spec === 'string' ? { kind: spec } : spec;
    if (s.kind === 'none' || this.engine.fast) {
      this.trans = null;
      this.pending = { id, params };
      this.engine.ui.cover = null;
      return;
    }
    if (this.trans && this.trans.phase === 'out') {
      // retarget an in-flight transition
      this.trans.id = id;
      this.trans.params = params;
      return;
    }
    const kind = s.kind;
    this.trans = { phase: 'out', t: 0, dur: (s.duration ?? DEFAULT_DUR[kind]) / 2, kind, color: s.color ?? '#05060b', id, params };
  }

  /** Immediate scene change (no transition). */
  warp(id: string, params?: unknown): void {
    if (!this.factories.has(id)) {
      console.warn(`[scenes] warp("${id}"): no such scene`);
      return;
    }
    this.trans = null;
    this.pending = null;
    this.engine.ui.cover = null;
    this.swap(id, params);
  }

  tick(dt: number): void {
    if (this.pending) {
      const p = this.pending;
      this.pending = null;
      this.swap(p.id, p.params);
    }
    const tr = this.trans;
    if (!tr) return;
    const ui = this.engine.ui;
    if (this.engine.fast) tr.t = tr.dur;
    tr.t += dt;
    const k = Math.min(1, tr.t / Math.max(1e-4, tr.dur));
    const center = this.engine.focusScreen();
    if (tr.phase === 'out') {
      ui.cover = { kind: tr.kind, amount: easeIn(k), color: tr.color, cx: center.x, cy: center.y };
      if (k >= 1) {
        this.swap(tr.id, tr.params);
        tr.phase = 'in';
        tr.t = 0;
        const c2 = this.engine.focusScreen();
        ui.cover = { kind: tr.kind, amount: 1, color: tr.color, cx: c2.x, cy: c2.y };
      }
    } else {
      ui.cover = { kind: tr.kind, amount: 1 - easeOut(k), color: tr.color, cx: center.x, cy: center.y };
      if (k >= 1) {
        ui.cover = null;
        this.trans = null;
      }
    }
  }

  private swap(id: string, params: unknown): void {
    const from = this.current;
    if (from) {
      try {
        from.exit();
      } catch (e) {
        console.error(`[scenes] ${from.id}.exit() threw`, e);
      }
    }
    this.current = null;
    this.onSwap?.(from?.id ?? null, id);
    const f = this.factories.get(id)!;
    let next: Scene | null = null;
    try {
      next = f(this.engine);
    } catch (e) {
      console.error(`[scenes] factory for "${id}" threw`, e);
      return;
    }
    this.current = next;
    try {
      next.enter(params);
    } catch (e) {
      console.error(`[scenes] ${id}.enter() threw`, e);
    }
    this.engine.events.emit('scene:enter', { id, from: from?.id ?? null, params });
  }
}

function easeIn(t: number): number {
  return t * t;
}
function easeOut(t: number): number {
  return 1 - (1 - t) * (1 - t);
}
