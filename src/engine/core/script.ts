// Generator coroutines that advance inside fixed ticks (steppable, deterministic).
//
//   function* cutscene(): Co {
//     yield* say('castell', 'Welcome aboard.');
//     yield 0.5;                       // wait 0.5 sim-seconds
//     yield null;                      // wait one tick
//     yield { until: () => door.open } // poll each tick
//     yield otherCo();                 // run a nested coroutine to completion
//     const i = yield* choose('Ready?', ['Yes', 'No']);  // return values come back through yield*
//   }

export interface WaitUntil {
  readonly until: () => boolean;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type CoYield = number | null | undefined | void | WaitUntil | Generator<CoYield, any, unknown>;
export type Co<T = void> = Generator<CoYield, T, unknown>;

let tickDt = 1 / 60;
/** dt of the tick currently being processed (for helpers that tick sub-tasks). */
export function currentDt(): number {
  return tickDt;
}

function isGen(v: unknown): v is Co<unknown> {
  return !!v && typeof (v as { next?: unknown }).next === 'function' && typeof (v as { throw?: unknown }).throw === 'function';
}

/** One running coroutine (with its nested-generator stack). */
export class Task<T = unknown> {
  done = false;
  cancelled = false;
  value: T | undefined;
  label: string;
  private stack: Co<unknown>[];
  private waitT = 0;
  private pred: (() => boolean) | null = null;
  private resume: unknown = undefined;
  private doneFns: ((v: T | undefined) => void)[] = [];

  constructor(co: Co<T>, label = 'task') {
    this.stack = [co as Co<unknown>];
    this.label = label;
  }

  then(fn: (v: T | undefined) => void): this {
    if (this.done) fn(this.value);
    else this.doneFns.push(fn);
    return this;
  }

  /** Advance by dt. Returns true when finished. */
  tick(dt: number): boolean {
    if (this.done) return true;
    if (this.waitT > 0) {
      this.waitT -= dt;
      if (this.waitT > 1e-9) return false;
      this.waitT = 0;
    }
    if (this.pred) {
      let ok = false;
      try {
        ok = this.pred();
      } catch (e) {
        console.error(`[script] waitUntil predicate threw in "${this.label}"`, e);
        ok = true;
      }
      if (!ok) return false;
      this.pred = null;
    }
    for (let guard = 0; guard < 10000; guard++) {
      const top = this.stack[this.stack.length - 1];
      let r: IteratorResult<CoYield, unknown>;
      try {
        r = top.next(this.resume);
      } catch (e) {
        console.error(`[script] coroutine "${this.label}" threw`, e);
        this.finish(undefined);
        return true;
      }
      this.resume = undefined;
      if (r.done) {
        this.stack.pop();
        if (this.stack.length === 0) {
          this.finish(r.value as T);
          return true;
        }
        this.resume = r.value;
        continue;
      }
      const y = r.value;
      if (y === null || y === undefined) return false;
      if (typeof y === 'number') {
        if (y <= 0) return false;
        this.waitT = y;
        return false;
      }
      if (isGen(y)) {
        this.stack.push(y);
        continue;
      }
      if (typeof (y as WaitUntil).until === 'function') {
        const p = (y as WaitUntil).until;
        let ok = false;
        try {
          ok = p();
        } catch (e) {
          console.error(`[script] waitUntil predicate threw in "${this.label}"`, e);
          ok = true;
        }
        if (ok) continue;
        this.pred = p;
        return false;
      }
      console.warn(`[script] "${this.label}" yielded an unsupported value; treating as one tick`, y);
      return false;
    }
    console.warn(`[script] "${this.label}" ran 10000 steps in one tick; pausing it for a tick`);
    return false;
  }

  /** Stop the coroutine (runs `finally` blocks). */
  cancel(): void {
    if (this.done) return;
    this.cancelled = true;
    for (let i = this.stack.length - 1; i >= 0; i--) {
      try {
        this.stack[i].return(undefined);
      } catch (e) {
        console.warn(`[script] cancel of "${this.label}" threw in finally`, e);
      }
    }
    this.stack = [];
    this.finish(undefined);
  }

  private finish(v: T | undefined): void {
    this.done = true;
    this.value = v;
    for (const f of this.doneFns) {
      try {
        f(v);
      } catch (e) {
        console.error('[script] task completion handler threw', e);
      }
    }
    this.doneFns = [];
  }
}

/** Runs a set of tasks each tick. Scenes own one; the engine owns a global one. */
export class Scheduler {
  private tasks: Task<unknown>[] = [];

  run<T>(co: Co<T>, label?: string): Task<T> {
    const t = new Task<T>(co, label);
    this.tasks.push(t as Task<unknown>);
    return t;
  }

  /** Adopt an existing task. */
  add<T>(t: Task<T>): Task<T> {
    this.tasks.push(t as Task<unknown>);
    return t;
  }

  tick(dt: number): void {
    const prev = tickDt;
    tickDt = dt;
    // Tasks started during this tick run their first step this tick too (index loop picks them up).
    for (let i = 0; i < this.tasks.length; i++) this.tasks[i].tick(dt);
    tickDt = prev;
    if (this.tasks.some((t) => t.done)) this.tasks = this.tasks.filter((t) => !t.done);
  }

  cancelAll(): void {
    const ts = this.tasks;
    this.tasks = [];
    for (const t of ts) t.cancel();
  }

  get count(): number {
    return this.tasks.length;
  }

  get labels(): string[] {
    return this.tasks.map((t) => t.label);
  }
}

// ---------- engine-independent helpers ----------

/** Wait sim-seconds. */
export function* wait(sec: number): Co {
  yield sec;
}

/** Wait one tick. */
export function* nextTick(): Co {
  yield null;
}

/** Poll a predicate every tick. */
export function* waitUntil(pred: () => boolean): Co {
  yield { until: pred };
}

/** Run coroutines in parallel; resolves with all return values when every one has finished. */
export function* all<T = unknown>(...cos: Co<T>[]): Co<(T | undefined)[]> {
  const tasks = cos.map((c, i) => new Task<T>(c, `all#${i}`));
  try {
    for (;;) {
      const dt = currentDt();
      let alive = false;
      for (const t of tasks) if (!t.done && !t.tick(dt)) alive = true;
      if (!alive) return tasks.map((t) => t.value);
      yield null;
    }
  } finally {
    for (const t of tasks) if (!t.done) t.cancel();
  }
}

/** Run coroutines in parallel; resolves with the index of the first to finish and cancels the rest. */
export function* race(...cos: Co<unknown>[]): Co<number> {
  const tasks = cos.map((c, i) => new Task(c, `race#${i}`));
  try {
    for (;;) {
      const dt = currentDt();
      for (let i = 0; i < tasks.length; i++) if (tasks[i].tick(dt)) return i;
      yield null;
    }
  } finally {
    for (const t of tasks) if (!t.done) t.cancel();
  }
}

export type Ease = (t: number) => number;
export const ease = {
  linear: (t: number) => t,
  inOut: (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  out: (t: number) => 1 - (1 - t) * (1 - t),
  in: (t: number) => t * t,
  outBack: (t: number) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2),
};

/** Call fn(eased t in 0..1) every tick for `sec` seconds (fn(1) is always called last). */
export function* tween(sec: number, fn: (t: number) => void, e: Ease = ease.inOut): Co {
  let t = 0;
  if (sec <= 0) {
    fn(1);
    return;
  }
  for (;;) {
    t += currentDt();
    const k = Math.min(1, t / sec);
    fn(e(k));
    if (k >= 1) return;
    yield null;
  }
}
