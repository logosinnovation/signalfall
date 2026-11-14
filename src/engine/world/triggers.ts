// Trigger regions (rect/circle) with enter/exit callbacks or coroutines, one-shot support and region flags
// (e.g. { atmosphere: true } for interiors), plus interactables (labelled use-points).

import type { Co } from '../core/script';
import type { Actor } from './actors';

export type RegionFlags = Record<string, boolean | number | string>;

export interface TriggerDef {
  id?: string;
  /** [x0, z0, x1, z1] in world units. */
  rect?: [number, number, number, number];
  /** [x, z, r]. */
  circle?: [number, number, number];
  /** Fire onEnter only the first time. */
  once?: boolean;
  flags?: RegionFlags;
  /** Return a coroutine to run it (as a cutscene when `cutscene` is true). */
  onEnter?: (t: Trigger) => Co<unknown> | void;
  onExit?: (t: Trigger) => Co<unknown> | void;
  /** Lock player control while the onEnter coroutine runs. */
  cutscene?: boolean;
  enabled?: boolean;
}

export class Trigger {
  readonly id: string;
  inside = false;
  fired = false;
  enabled: boolean;
  constructor(readonly def: TriggerDef, id: string) {
    this.id = id;
    this.enabled = def.enabled ?? true;
  }
  contains(x: number, z: number): boolean {
    const d = this.def;
    if (d.rect) {
      const [x0, z0, x1, z1] = d.rect;
      return x >= Math.min(x0, x1) && x <= Math.max(x0, x1) && z >= Math.min(z0, z1) && z <= Math.max(z0, z1);
    }
    if (d.circle) {
      const [cx, cz, r] = d.circle;
      return (x - cx) * (x - cx) + (z - cz) * (z - cz) <= r * r;
    }
    return false;
  }
  get flags(): RegionFlags {
    return this.def.flags ?? {};
  }
}

export interface InteractableDef {
  id: string;
  x: number;
  z: number;
  /** Use radius (default 1.2). */
  radius?: number;
  /** Prompt text ("Talk", "Use terminal"). */
  label: string;
  /** Runs when used. Return a coroutine for multi-step interactions. */
  handler: () => Co<unknown> | void;
  /** Static flag or predicate. Disabled interactables show no prompt. */
  enabled?: boolean | (() => boolean);
  /** Track an actor's position (NPC talk points). */
  actor?: Actor;
  /** Prompt height above the ground (default 1.6, or the actor's head). */
  y?: number;
  /** Lock player control and hide prompts while the handler runs (default true). */
  lock?: boolean;
}

export class Interactable {
  constructor(public def: InteractableDef) {}
  get id(): string {
    return this.def.id;
  }
  get x(): number {
    return this.def.actor ? this.def.actor.x : this.def.x;
  }
  get z(): number {
    return this.def.actor ? this.def.actor.z : this.def.z;
  }
  get label(): string {
    return this.def.label;
  }
  get radius(): number {
    return this.def.radius ?? 1.2;
  }
  get enabled(): boolean {
    const e = this.def.enabled;
    if (this.def.actor && (this.def.actor.removed || !this.def.actor.visible)) return false;
    return typeof e === 'function' ? !!e() : e ?? true;
  }
  /** Enable/disable at runtime (a boolean or a predicate). */
  set enabled(v: boolean | (() => boolean)) {
    this.def.enabled = v;
  }
  /** Change the prompt text at runtime. */
  set label(v: string) {
    this.def.label = v;
  }
}
