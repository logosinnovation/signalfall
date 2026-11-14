// localStorage save slots. Every storage access is wrapped in try/catch (private mode, quota, disabled storage).

export const SAVE_SLOTS = ['autosave', 'slot1', 'slot2', 'slot3'] as const;
export type SaveSlot = (typeof SAVE_SLOTS)[number];

export interface SaveMeta {
  slot: SaveSlot;
  /** Wall-clock ms when written (metadata only, not simulation). */
  savedAt: number;
  /** Free-form label shown in load menus ("Nova Galactica — Day 1"). */
  label: string;
  scene: string;
  playtimeSec: number;
  version: number;
}

export interface SaveFile<S = unknown> {
  meta: SaveMeta;
  state: S;
}

const PREFIX = 'signalfall.save.';

/** Minimal storage facade so tests can swap in memory storage. */
export interface KVStorage {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export function memoryStorage(): KVStorage {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
}

export function browserStorage(): KVStorage {
  try {
    if (typeof localStorage !== 'undefined') {
      const probe = '__sf_probe__';
      localStorage.setItem(probe, '1');
      localStorage.removeItem(probe);
      return localStorage;
    }
  } catch {
    /* storage disabled */
  }
  console.warn('[save] localStorage unavailable; saves will last only for this session');
  return memoryStorage();
}

export class SaveStore {
  constructor(private store: KVStorage) {}

  /** Write a save. Returns false (and warns) if storage failed. */
  write<S>(slot: SaveSlot, state: S, meta: Partial<Omit<SaveMeta, 'slot'>> = {}): boolean {
    const file: SaveFile<S> = {
      meta: {
        slot,
        savedAt: meta.savedAt ?? Date.now(),
        label: meta.label ?? '',
        scene: meta.scene ?? '',
        playtimeSec: meta.playtimeSec ?? 0,
        version: meta.version ?? 1,
      },
      state,
    };
    try {
      this.store.setItem(PREFIX + slot, JSON.stringify(file));
      return true;
    } catch (e) {
      console.warn(`[save] write ${slot} failed`, e);
      return false;
    }
  }

  read<S = unknown>(slot: SaveSlot): SaveFile<S> | null {
    try {
      const raw = this.store.getItem(PREFIX + slot);
      if (!raw) return null;
      const f = JSON.parse(raw) as SaveFile<S>;
      if (!f || typeof f !== 'object' || !f.meta) return null;
      return f;
    } catch (e) {
      console.warn(`[save] read ${slot} failed`, e);
      return null;
    }
  }

  exists(slot: SaveSlot): boolean {
    return this.read(slot) !== null;
  }

  remove(slot: SaveSlot): void {
    try {
      this.store.removeItem(PREFIX + slot);
    } catch (e) {
      console.warn(`[save] remove ${slot} failed`, e);
    }
  }

  /** Metadata for every slot (null where empty). */
  list(): Record<SaveSlot, SaveMeta | null> {
    const out = {} as Record<SaveSlot, SaveMeta | null>;
    for (const s of SAVE_SLOTS) out[s] = this.read(s)?.meta ?? null;
    return out;
  }

  /** Newest save across all slots ("Continue"). */
  latest<S = unknown>(): SaveFile<S> | null {
    let best: SaveFile<S> | null = null;
    for (const s of SAVE_SLOTS) {
      const f = this.read<S>(s);
      if (f && (!best || f.meta.savedAt > best.meta.savedAt)) best = f;
    }
    return best;
  }
}
