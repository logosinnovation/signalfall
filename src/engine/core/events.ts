// Tiny synchronous event bus. Handlers that throw are logged and do not break other handlers.

export type Handler<T = unknown> = (payload: T) => void;

export class EventBus {
  private map = new Map<string, Set<Handler<never>>>();

  /** Subscribe; returns an unsubscribe function. */
  on<T = unknown>(type: string, fn: Handler<T>): () => void {
    let set = this.map.get(type);
    if (!set) this.map.set(type, (set = new Set()));
    set.add(fn as Handler<never>);
    return () => this.off(type, fn);
  }

  once<T = unknown>(type: string, fn: Handler<T>): () => void {
    const off = this.on<T>(type, (p) => {
      off();
      fn(p);
    });
    return off;
  }

  off<T = unknown>(type: string, fn: Handler<T>): void {
    this.map.get(type)?.delete(fn as Handler<never>);
  }

  emit<T = unknown>(type: string, payload?: T): void {
    const set = this.map.get(type);
    if (!set || set.size === 0) return;
    for (const fn of [...set]) {
      try {
        (fn as Handler<T | undefined>)(payload);
      } catch (e) {
        console.error(`[events] handler for "${type}" threw`, e);
      }
    }
  }

  clear(type?: string): void {
    if (type) this.map.delete(type);
    else this.map.clear();
  }
}
