// A tiny coroutine runner ticked from the modal's update (the scene, and the caller's script, are frozen meanwhile).
// Yield a number (seconds), null (one tick), a predicate (wait until true) or another generator (run it to the end).
export type BY = number | null | (() => boolean) | BGen<unknown>;
export type BGen<T = void> = Generator<BY, T, unknown>;

interface Frame {
  g: BGen<unknown>;
  wait: number;
  until: (() => boolean) | null;
  last: unknown;
}

export class Runner {
  private stack: Frame[] = [];
  /** Multiplier for timed waits (hurry: confirm held / auto). */
  speed = 1;
  done = true;

  start(g: BGen<unknown>): void {
    this.stack = [{ g, wait: 0, until: null, last: undefined }];
    this.done = false;
  }

  stop(): void {
    this.stack = [];
    this.done = true;
  }

  tick(dt: number): void {
    let guard = 0;
    while (this.stack.length && guard++ < 64) {
      const f = this.stack[this.stack.length - 1]!;
      if (f.wait > 0) {
        f.wait -= dt * this.speed;
        if (f.wait > 0) return;
        dt = 0;
      }
      if (f.until) {
        if (!f.until()) return;
        f.until = null;
      }
      const r = f.g.next(f.last);
      f.last = undefined;
      if (r.done) {
        this.stack.pop();
        const parent = this.stack[this.stack.length - 1];
        if (parent) parent.last = r.value;
        continue;
      }
      const y = r.value;
      if (typeof y === 'number') {
        f.wait = y;
        if (y > 0) {
          f.wait -= 0;
          return;
        }
      } else if (y === null) return;
      else if (typeof y === 'function') f.until = y as () => boolean;
      else if (y && typeof (y as BGen<unknown>).next === 'function') this.stack.push({ g: y as BGen<unknown>, wait: 0, until: null, last: undefined });
    }
    if (!this.stack.length) this.done = true;
  }
}

export function* waitS(s: number): BGen {
  yield s;
}

/** Run several generators side by side until all finish. */
export function* parallel(...gs: BGen<unknown>[]): BGen {
  const rs = gs.map((g) => {
    const r = new Runner();
    r.start(g);
    return r;
  });
  let last = 0;
  for (;;) {
    const dt = last;
    for (const r of rs) if (!r.done) r.tick(dt);
    if (rs.every((r) => r.done)) return;
    last = 1 / 60;
    yield null;
  }
}
