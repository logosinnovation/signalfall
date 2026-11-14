// The Engine: fixed 60 Hz simulation, decoupled rendering, scenes, input, UI, audio/art injection, save,
// settings, global coroutines, speakers and the debug hook.

import * as THREE from 'three';
import type { ArtLibrary, CharacterOpts, PixelImage } from '../contracts/art';
import type { AudioAPI, VoiceId } from '../contracts/audio';
import { installDebugHook, installErrorCapture, type DebugHook } from './core/debug';
import { EventBus } from './core/events';
import { Input } from './core/input';
import { RNG } from './core/rng';
import { browserStorage, SaveStore, type KVStorage } from './core/save';
import { SceneManager, type Scene, type SceneFactory, type TransitionSpec } from './core/scenes';
import { Scheduler, type Co, type Task } from './core/script';
import { SettingsStore } from './core/settings';
import { createPlaceholderArt } from './placeholder/art';
import { createSilentAudio } from './placeholder/audio';
import { Renderer } from './render/renderer';
import { TextureBank } from './render/textures';
import { Dialogue, type ResolvedSpeaker } from './ui/dialogue';
import { UI } from './ui/ui';
import { clearPropCaches } from './world/props';

export const DT = 1 / 60;
const MAX_TICKS_PER_FRAME = 8;

export interface EngineOptions {
  root: HTMLElement;
  art?: ArtLibrary;
  audio?: AudioAPI;
  /** Seed for engine.rng (default 1). */
  seed?: number;
  /** Storage for saves/settings (default localStorage with a memory fallback). */
  storage?: KVStorage;
  /** Start the rAF loop immediately (default true). */
  autoStart?: boolean;
  /** Install window.__game (default true). */
  debugHook?: boolean;
}

export interface SpeakerDef {
  name: string;
  /** Portrait id (art.portrait) — or use `character` for a paper-doll portrait. */
  portrait?: string;
  character?: CharacterOpts;
  voice?: VoiceId;
  /** Voice pitch multiplier (default 1). */
  pitch?: number;
  /** Name-tag color. */
  color?: string;
}

/** Speaker id from the registry, an inline definition, or null for narration. */
export type SpeakerRef = string | SpeakerDef | null | undefined;

let current: Engine | null = null;
/** The engine created by createEngine (coroutine helpers use it). */
export function getEngine(): Engine {
  if (!current) throw new Error('SIGNALFALL engine not created yet (call createEngine first)');
  return current;
}

export class Engine {
  readonly root: HTMLElement;
  readonly input = new Input();
  readonly events = new EventBus();
  readonly rng: RNG;
  readonly settings: SettingsStore;
  readonly save: SaveStore;
  readonly renderer: Renderer;
  readonly ui: UI;
  readonly bank: TextureBank;
  readonly scenes: SceneManager;
  /** Global coroutines (survive scene changes). */
  readonly scripts = new Scheduler();
  readonly dialogue: Dialogue;
  /** tick = fixed ticks since start; sim = simulated seconds; real = wall seconds rendered. */
  readonly time = { tick: 0, sim: 0, real: 0 };
  readonly errors: string[] = [];
  readonly warnings: string[] = [];
  readonly debugNamespaces: Record<string, unknown> = {};
  /** Extruded-sprite geometry cache (engine lifetime). */
  readonly extrudeCache = new Map<string, THREE.BufferGeometry>();
  /** Instant typewriter + transitions (tests). */
  fast = false;
  art: ArtLibrary;
  audio: AudioAPI;
  hook: DebugHook | null = null;

  private speakers = new Map<string, SpeakerDef>();
  private stateFn: () => unknown = () => null;
  private varsFn: () => Partial<Record<string, string>> = () => ({});
  private warned = new Set<string>();
  private raf = 0;
  private running = false;
  private last = 0;
  private acc = 0;
  private lastFrameDt = 0;
  private resizeObs: ResizeObserver | null = null;

  constructor(opts: EngineOptions) {
    current = this;
    this.root = opts.root;
    installErrorCapture(this.errors, this.warnings);
    this.rng = new RNG(opts.seed ?? 1);
    const store = opts.storage ?? browserStorage();
    this.settings = new SettingsStore(store);
    this.save = new SaveStore(store);
    this.art = opts.art ?? createPlaceholderArt();
    this.audio = opts.audio ?? createSilentAudio();
    this.bank = new TextureBank(() => this.art, (k, m) => this.warnOnce(k, m));
    this.renderer = new Renderer(this.root, this.settings.get().quality, (id) => this.artTexture(id));
    this.ui = new UI(this.root, {
      input: this.input,
      audio: () => this.audio,
      art: () => this.art,
      settings: () => this.settings.get(),
      textVar: (k) => this.textVar(k),
      fast: () => this.fast,
      warnOnce: (k, m) => this.warnOnce(k, m),
    });
    this.dialogue = new Dialogue(this.ui);
    this.scenes = new SceneManager(this);
    this.scenes.onSwap = () => this.betweenScenes();
    this.input.attach(window);
    this.input.onGesture(() => {
      try {
        if (!this.audio.unlocked) this.audio.unlock();
      } catch (e) {
        console.warn('[engine] audio.unlock failed', e);
      }
    });
    this.settings.onChange((s, changed) => this.applySettings(changed));
    this.applySettings(['master', 'music', 'sfx', 'quality', 'xray']);
    window.addEventListener('resize', () => this.resize());
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObs = new ResizeObserver(() => this.resize());
      this.resizeObs.observe(this.root);
    }
    this.resize();
    this.registerDebug('gfx', this.gfxDebug());
    if (opts.debugHook ?? true) this.hook = installDebugHook(this);
    if (opts.autoStart ?? true) this.start();
  }

  // ---------------- injection ----------------
  setArt(lib: ArtLibrary): void {
    this.art = lib;
    this.bank.clear();
    clearPropCaches();
    for (const g of this.extrudeCache.values()) g.dispose();
    this.extrudeCache.clear();
    this.warned.clear();
  }

  setAudio(api: AudioAPI): void {
    this.audio = api;
    this.applySettings(['master', 'music', 'sfx']);
  }

  /** Live game state for the debug hook (__game.state()). */
  setStateProvider(fn: () => unknown): void {
    this.stateFn = fn;
  }

  /** Values for {key} in text: {player} {robot} {partner} plus any other key the provider returns ({role}...). */
  setTextVars(fn: () => Partial<Record<string, string>>): void {
    this.varsFn = fn;
  }

  /** Add a namespaced helper object to window.__game (e.g. registerDebug('galaxy', {...})). */
  private gfxDebug() {
    return gfxDebugFor(this);
  }

  registerDebug(name: string, obj: unknown): void {
    this.debugNamespaces[name] = obj;
    if (this.hook) this.hook[name] = obj;
  }

  registerSpeaker(id: string, def: SpeakerDef): void {
    this.speakers.set(id, def);
  }

  state(): unknown {
    try {
      return this.stateFn();
    } catch (e) {
      console.error('[engine] state provider threw', e);
      return null;
    }
  }

  textVar(k: string): string | undefined {
    let v: string | undefined;
    try {
      const all = this.varsFn() as Record<string, unknown>;
      const raw = all && Object.prototype.hasOwnProperty.call(all, k) ? all[k] : undefined;
      v = typeof raw === 'string' ? raw : typeof raw === 'number' ? String(raw) : undefined;
    } catch (e) {
      this.warnOnce('textvars', `[engine] text vars provider threw: ${String(e)}`);
    }
    if (v) return v;
    return k === 'player' ? 'Specialist' : k === 'robot' ? 'Robot' : k === 'partner' ? 'Juno' : undefined;
  }

  /** Resolve a speaker reference to name/portrait/voice. Unknown ids warn once and show the id as the name. */
  speaker(ref: SpeakerRef): ResolvedSpeaker | null {
    if (!ref) return null;
    let def: SpeakerDef | undefined;
    if (typeof ref === 'string') {
      def = this.speakers.get(ref);
      if (!def) {
        this.warnOnce(`speaker:${ref}`, `[engine] unknown speaker "${ref}"`);
        def = { name: ref };
      }
    } else def = ref;
    let portrait: PixelImage | null = null;
    try {
      if (def.character) portrait = this.art.characterPortrait(def.character).image;
      else if (def.portrait) {
        portrait = this.art.portrait(def.portrait)?.image ?? null;
        if (!portrait) {
          this.warnOnce(`portrait:${def.portrait}`, `[engine] missing portrait "${def.portrait}"`);
          portrait = missingPortrait();
        }
      }
    } catch (e) {
      console.warn('[engine] portrait lookup failed', e);
    }
    return { name: def.name, portrait, voice: def.voice ?? 'default', pitch: def.pitch ?? 1, color: def.color ?? '#6fe6ff' };
  }

  warnOnce(key: string, msg: string): void {
    if (this.warned.has(key)) return;
    this.warned.add(key);
    console.warn(msg);
  }

  private artTexture(id: string): PixelImage | null {
    try {
      // Sky bodies (sky_*) are registered as sprites by the art library; fall back to the sprite image.
      return this.art.texture(id)?.image ?? this.art.sprite(id)?.image ?? null;
    } catch {
      return null;
    }
  }

  // ---------------- scenes ----------------
  register(id: string, factory: SceneFactory): void {
    this.scenes.register(id, factory);
  }

  goto(id: string, params?: unknown, transition: TransitionSpec = 'fade'): void {
    this.scenes.goto(id, params, transition);
  }

  get current(): Scene | null {
    return this.scenes.current;
  }

  /** Run a global coroutine (survives scene changes). */
  run<T>(co: Co<T>, label = 'global'): Task<T> {
    return this.scripts.run(co, label);
  }

  private betweenScenes(): void {
    // close modals and HUD state from the old scene; reset world rendering state
    this.dialogue.forceClose();
    while (this.ui.modals.length) this.ui.pop();
    this.input.textMode = false;
    this.input.pointerFire = false;
    this.ui.objective = null;
    this.ui.objectiveDetail = null;
    this.ui.hudVisible = true;
    this.renderer.reset();
  }

  /** UI-space point for iris transitions (scene focus, else screen center). */
  focusScreen(): { x: number; y: number } {
    const f = this.scenes.current?.focus?.();
    if (f) {
      const p = this.renderer.project(f.x, (f.y ?? 0) + 0.7, f.z);
      if (!p.behind) {
        const u = this.ui.fromCss(p.x, p.y);
        return { x: u.x, y: u.y };
      }
    }
    return { x: this.ui.w / 2, y: this.ui.h / 2 };
  }

  // ---------------- loop ----------------
  /** One fixed simulation tick. */
  tick(): void {
    this.time.tick++;
    this.time.sim += DT;
    this.input.beginTick();
    this.scenes.tick(DT);
    this.ui.update(DT);
    if (this.scenes.transitioning) this.input.consumeAll();
    this.scripts.tick(DT);
    const s = this.scenes.current;
    if (s) {
      try {
        s.update(DT);
      } catch (e) {
        console.error(`[engine] ${s.id}.update threw`, e);
      }
    }
    this.renderer.particles.tick(DT);
    this.bank.tick(DT);
    this.input.endTick();
  }

  /** Render one frame (alpha = interpolation between the last two ticks). */
  render(alpha = 1, realDt = 0): void {
    const s = this.scenes.current;
    try {
      s?.preRender?.(alpha);
    } catch (e) {
      console.error(`[engine] ${s?.id}.preRender threw`, e);
    }
    try {
      this.renderer.render(realDt || DT);
    } catch (e) {
      console.error('[engine] render failed', e);
    }
    this.ui.draw(s?.drawUI ? (ui) => s.drawUI!(ui) : null);
  }

  /** Run n ticks synchronously, then render once (works while the tab is hidden). */
  step(n = 1): void {
    for (let i = 0; i < n; i++) this.tick();
    try {
      this.audio.update(n * DT);
    } catch {
      /* audio is optional */
    }
    this.render(1);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const frame = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(frame);
      const dt = Math.min(0.25, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      this.lastFrameDt = dt;
      this.time.real += dt;
      this.acc += dt;
      let n = 0;
      while (this.acc >= DT && n < MAX_TICKS_PER_FRAME) {
        this.tick();
        this.acc -= DT;
        n++;
      }
      if (n === MAX_TICKS_PER_FRAME) this.acc = 0;
      try {
        this.audio.update(dt);
      } catch (e) {
        this.warnOnce('audio-update', `[engine] audio.update failed: ${String(e)}`);
      }
      this.render(this.acc / DT, dt);
    };
    this.raf = requestAnimationFrame(frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Real seconds of the last rendered frame. */
  get frameDt(): number {
    return this.lastFrameDt;
  }

  resize(): void {
    const w = this.root.clientWidth || window.innerWidth;
    const h = this.root.clientHeight || window.innerHeight;
    this.renderer.resize(w, h);
    this.ui.resize(w, h, window.devicePixelRatio || 1);
  }

  private applySettings(changed: string[]): void {
    const s = this.settings.get();
    if (changed.some((c) => c === 'master' || c === 'music' || c === 'sfx')) {
      try {
        this.audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx });
      } catch (e) {
        console.warn('[engine] audio.setVolumes failed', e);
      }
    }
    if (changed.includes('quality')) {
      this.renderer.setQuality(s.quality);
      this.resize();
    }
    if (changed.includes('xray')) this.renderer.xrayEnabled = s.xray;
    if (changed.includes('fullscreen')) {
      try {
        if (s.fullscreen && !document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => console.warn('[engine] fullscreen request was refused'));
        else if (!s.fullscreen && document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
      } catch (e) {
        console.warn('[engine] fullscreen failed', e);
      }
    }
  }
}

/** Rendering debug helpers (window.__game.gfx): see README "Debug hook". */
function gfxDebugFor(e: Engine) {
  const r = e.renderer;
  return {
    /** Get/set see-through occlusion globally (runtime only; the player setting is settings.xray). */
    xray: (on?: boolean): boolean => {
      if (on !== undefined) r.xrayEnabled = on;
      return r.xrayEnabled;
    },
    /** Get/set the glow look ('crisp' | 'legacy'). */
    glow: (mode?: 'crisp' | 'legacy'): string => {
      if (mode) r.setGlowMode(mode);
      return r.glowMode;
    },
    /** The Renderer itself (inspection / profiling only). */
    renderer: () => r,
    /** Average ms of n GPU-synced calls of fn (profiling helper). */
    time: (fn: () => void, n = 30): number => {
      const gl = r.gl.getContext();
      const px = new Uint8Array(4);
      fn();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const t0 = performance.now();
      for (let i = 0; i < n; i++) {
        fn();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      }
      return +((performance.now() - t0) / n).toFixed(2);
    },
    /** Renderer stats of the last frame (calls are measured before post-processing). */
    stats: () => r.stats(),
    /** Average ms per rendered frame over n synchronous renders (GPU-synced with readPixels), plus buffer size. */
    perf: (n = 30) => {
      const gl = r.gl.getContext();
      const px = new Uint8Array(4);
      e.render(1);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const t0 = performance.now();
      for (let i = 0; i < n; i++) {
        e.render(1, 1 / 60);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      }
      const ms = (performance.now() - t0) / n;
      const st = r.stats();
      return { ms: +ms.toFixed(2), fps: +(1000 / ms).toFixed(1), buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight], pixelRatio: r.pixelRatio, quality: r.quality, ...st };
    },
    /** Frame-time breakdown (ms): full frame, then with one feature off at a time. */
    profile: (n = 30) => {
      const gl = r.gl.getContext();
      const px = new Uint8Array(4);
      const time = (fn: () => void) => {
        fn();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const t0 = performance.now();
        for (let i = 0; i < n; i++) {
          fn();
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        }
        return +((performance.now() - t0) / n).toFixed(2);
      };
      const frame = () => r.render(1 / 60);
      const P = r.debugPasses();
      const out: Record<string, number> = {};
      out.full = time(frame);
      out.withUI = time(() => e.render(1, 1 / 60));
      const without = (k: keyof typeof P) => {
        const was = P[k].enabled;
        P[k].enabled = false;
        out[`no_${k}`] = time(frame);
        P[k].enabled = was;
      };
      without('bloom');
      without('tiltH');
      const cs = r.sun.castShadow;
      r.sun.castShadow = false;
      out.no_shadows = time(frame);
      r.sun.castShadow = cs;
      const x = r.xrayEnabled;
      r.xrayEnabled = false;
      out.no_xray = time(frame);
      r.xrayEnabled = x;
      const hidden = r.lights.filter((l) => l.intensity === 0 && l.visible);
      for (const l of hidden) l.visible = false;
      out.no_idleLights = time(frame);
      for (const l of hidden) l.visible = true;
      const ms = r.sun.shadow.mapSize.x;
      const setMap = (n: number) => {
        r.sun.shadow.mapSize.set(n, n);
        r.sun.shadow.map?.dispose();
        r.sun.shadow.map = null;
      };
      setMap(2048);
      out.shadow2048 = time(frame);
      setMap(ms);
      P.sky.enabled = false;
      out.no_sky = time(frame);
      P.sky.enabled = true;
      P.main.enabled = false;
      out.no_world = time(frame);
      P.main.enabled = true;
      return out;
    },
    /** JPEG data URL of every canvas under the root (WebGL + UI) composited at drawing-buffer size. */
    capture: (quality = 0.8): string => {
      e.render(1);
      const cs = [...e.root.querySelectorAll('canvas')] as HTMLCanvasElement[];
      const w = r.gl.getContext().drawingBufferWidth, h = r.gl.getContext().drawingBufferHeight;
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const g = out.getContext('2d')!;
      for (const c of cs) g.drawImage(c, 0, 0, w, h);
      return out.toDataURL('image/jpeg', quality);
    },
  };
}

let missingP: PixelImage | null = null;
function missingPortrait(): PixelImage {
  if (missingP) return missingP;
  const w = 48, h = 48;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const inHead = Math.hypot(x - 24, y - 19) < 11 || (y > 30 && Math.abs(x - 24) < 16 - (y - 30) * -0.3);
      const c = inHead ? [255, 0, 220] : [30, 0, 30];
      data[i] = c[0];
      data[i + 1] = c[1];
      data[i + 2] = c[2];
      data[i + 3] = 255;
    }
  return (missingP = { w, h, data });
}

/** Create the engine (one per page). */
export function createEngine(opts: EngineOptions): Engine {
  return new Engine(opts);
}
