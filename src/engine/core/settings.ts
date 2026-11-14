// Player settings, persisted separately from saves. Changes notify listeners (renderer, audio, UI).

import type { KVStorage } from './save';

export type Quality = 'low' | 'medium' | 'high';
export type TextSpeed = 'slow' | 'normal' | 'fast' | 'instant';

export interface Settings {
  /** 0..1 */
  master: number;
  music: number;
  sfx: number;
  textSpeed: TextSpeed;
  /** 0..1 multiplier for screen shake (0 = off). */
  shake: number;
  quality: Quality;
  fullscreen: boolean;
  /** See-through occlusion: walls between the camera and the party dissolve around them (default true). */
  xray: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  master: 0.8,
  music: 0.7,
  sfx: 0.8,
  textSpeed: 'normal',
  shake: 1,
  quality: 'high',
  fullscreen: false,
  xray: true,
};

/** Characters per second for each text speed. */
export const TEXT_CPS: Record<TextSpeed, number> = { slow: 28, normal: 50, fast: 90, instant: 100000 };

const KEY = 'signalfall.settings';

export class SettingsStore {
  private v: Settings;
  private fns: ((s: Settings, changed: (keyof Settings)[]) => void)[] = [];

  /** No settings were saved yet (first run on this browser): defaults came from the GPU check. */
  readonly firstRun: boolean;

  constructor(private store: KVStorage) {
    this.v = { ...DEFAULT_SETTINGS };
    let saved = false;
    try {
      const raw = store.getItem(KEY);
      if (raw) {
        saved = true;
        const parsed = JSON.parse(raw) as Partial<Settings>;
        this.v = sanitize({ ...DEFAULT_SETTINGS, ...parsed });
      }
    } catch (e) {
      console.warn('[settings] could not load; using defaults', e);
    }
    this.firstRun = !saved;
    // first run only (never over a saved setting, and not persisted until the player changes something):
    // integrated / software GPUs start on 'medium'
    if (!saved) this.v.quality = defaultQualityFor(detectRenderer());
  }

  get(): Readonly<Settings> {
    return this.v;
  }

  set(patch: Partial<Settings>): void {
    const next = sanitize({ ...this.v, ...patch });
    const changed = (Object.keys(next) as (keyof Settings)[]).filter((k) => next[k] !== this.v[k]);
    if (!changed.length) return;
    this.v = next;
    try {
      this.store.setItem(KEY, JSON.stringify(this.v));
    } catch (e) {
      console.warn('[settings] could not persist', e);
    }
    for (const f of this.fns) {
      try {
        f(this.v, changed);
      } catch (e) {
        console.error('[settings] listener threw', e);
      }
    }
  }

  onChange(fn: (s: Settings, changed: (keyof Settings)[]) => void): () => void {
    this.fns.push(fn);
    return () => {
      this.fns = this.fns.filter((f) => f !== fn);
    };
  }

  reset(): void {
    this.set({ ...DEFAULT_SETTINGS });
  }
}

/**
 * Does a WebGL renderer string look like an integrated or software GPU? (Intel UHD/Iris/HD but not Arc, SwiftShader,
 * llvmpipe, Mali, Adreno, PowerVR, Apple's low-power GPUs: "Apple GPU" and base M-series, not Pro/Max/Ultra.) Pure.
 */
export function isIntegratedGpu(renderer: string | null | undefined): boolean {
  const r = (renderer ?? '').toLowerCase();
  if (!r) return false;
  if (/swiftshader|llvmpipe|softpipe|software|basic render/.test(r)) return true;
  if (/\bmali\b|adreno|powervr/.test(r)) return true;
  if (/intel/.test(r) && !/\barc\b/.test(r)) return true;
  if (/\buhd\b|\biris\b/.test(r)) return true;
  if (/apple/.test(r)) return !/\b(pro|max|ultra)\b/.test(r);
  return false;
}

/** First-run quality for a renderer string: 'medium' on integrated/software GPUs, else the default. Pure. */
export function defaultQualityFor(renderer: string | null | undefined): Quality {
  return isIntegratedGpu(renderer) ? 'medium' : DEFAULT_SETTINGS.quality;
}

/** The WebGL renderer string from a throwaway context (null outside a browser or without WebGL). Never throws. */
export function detectRenderer(): string | null {
  try {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const s = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return s || null;
  } catch {
    return null;
  }
}

function clamp01(x: unknown, d: number): number {
  const n = typeof x === 'number' && isFinite(x) ? x : d;
  return Math.max(0, Math.min(1, n));
}

function sanitize(s: Settings): Settings {
  return {
    master: clamp01(s.master, DEFAULT_SETTINGS.master),
    music: clamp01(s.music, DEFAULT_SETTINGS.music),
    sfx: clamp01(s.sfx, DEFAULT_SETTINGS.sfx),
    textSpeed: (['slow', 'normal', 'fast', 'instant'] as const).includes(s.textSpeed) ? s.textSpeed : 'normal',
    shake: clamp01(s.shake, 1),
    quality: (['low', 'medium', 'high'] as const).includes(s.quality) ? s.quality : 'high',
    fullscreen: !!s.fullscreen,
    xray: s.xray !== false,
  };
}
