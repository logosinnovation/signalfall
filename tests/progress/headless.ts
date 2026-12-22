// A real Engine without a browser, for tests that must run real scenes: the scene manager, UI modal stack, dialogue,
// input, saves and coroutines are the game's own. Only the WebGL renderer is replaced (nothing is drawn) and
// document.createElement returns a canvas that ignores every call. Real art, silent audio, memory storage.
//
//   const g = headless();            // engine + game layer + the named scenes
//   g.engine.scenes.warp('planet', { world: 2 });
//   g.settle();                      // advance dialogue and cutscenes until the player has control

import { art } from '../../src/art'; // first: the art library and its battle module import each other
import * as THREE from 'three';
import { Engine, getEngine, memoryStorage, Particles, resolveEnv, type WorldScene } from '../../src/engine';
import { SceneManager } from '../../src/engine/core/scenes';
import { Dialogue } from '../../src/engine/ui/dialogue';
import { UI } from '../../src/engine/ui/ui';
import { installGame } from '../../src/game';

/** An object that answers any property with a no-op function returning another such object. */
function inert(over: Record<string | symbol, unknown> = {}): unknown {
  const fn = (): unknown => undefined;
  return new Proxy(fn, {
    get: (_t, k) => (k in over ? over[k] : k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : inert()),
    set: (_t, k, v) => {
      over[k] = v;
      return true;
    },
    apply: () => inert(),
  });
}

function fakeCanvas(): unknown {
  const c: Record<string, unknown> = { width: 1, height: 1, style: {}, className: '' };
  c.getContext = (): unknown => inert({
    canvas: c, globalAlpha: 1, fillStyle: '', measureText: () => ({ width: 6 }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  });
  return c;
}

/** The parts of Renderer that scenes touch. */
function fakeRenderer(): unknown {
  const r = {
    world: new THREE.Group(), scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(32, 16 / 9, 0.5, 400), focus: new THREE.Vector3(),
    sun: new THREE.DirectionalLight(), hemi: new THREE.HemisphereLight(), sky: inert(),
    particles: new Particles(), lights: [] as THREE.PointLight[], env: resolveEnv(undefined), xrayEnabled: true, width: 1280, height: 720,
    setEnv(def: Parameters<typeof resolveEnv>[0]) { r.env = resolveEnv(def); },
    allocLight: () => new THREE.PointLight(), releaseLight: () => undefined, setXrayTargets: () => undefined, setQuality: () => undefined,
    reset() { r.particles.clear(); }, resize: () => undefined, render: () => undefined,
    project: () => ({ x: 0, y: 0, behind: true }),
  };
  return r;
}

export interface Headless {
  engine: Engine;
  /** Everything sent to console.error since the engine was made (the engine reports a scene that threw there). */
  errors: string[];
  world(): WorldScene;
  tick(n?: number): void;
  /** Advance dialogue (choices: `pick`, default the first) and scripts until nothing blocks the player. */
  settle(pick?: (choices: string[], text: string) => number, max?: number): void;
}

export function headless(install: ((e: Engine) => void)[] = []): Headless {
  const g = globalThis as Record<string, unknown>;
  g.document ??= { createElement: fakeCanvas, fullscreenElement: null };
  try {
    new Engine({ root: null as unknown as HTMLElement, storage: memoryStorage(), autoStart: false, debugHook: false });
  } catch {
    /* the constructor stops at the WebGL renderer: everything before it is set, the rest is set below */
  }
  const engine = getEngine();
  const errors: string[] = [];
  const report = console.error;
  console.error = (...a: unknown[]) => {
    const text = a.map(String).join(' ');
    if (!errors.includes(text)) report(...a);
    errors.push(text);
  };
  const w = engine as unknown as Record<string, unknown>;
  w.renderer = fakeRenderer();
  const ui = new UI(inert() as HTMLElement, {
    input: engine.input, audio: () => engine.audio, art: () => engine.art, settings: () => engine.settings.get(),
    textVar: (k) => engine.textVar(k), fast: () => engine.fast, warnOnce: (k, m) => engine.warnOnce(k, m),
  });
  w.ui = ui;
  w.dialogue = new Dialogue(ui);
  w.scenes = new SceneManager(engine);
  engine.scenes.onSwap = () => {
    engine.dialogue.forceClose();
    while (ui.modals.length) ui.pop();
  };
  engine.setArt(art);
  installGame(engine);
  for (const f of install) f(engine);
  const world = (): WorldScene => engine.current as WorldScene;
  const tick = (n = 1): void => {
    for (let i = 0; i < n; i++) engine.tick();
  };
  const settle: Headless['settle'] = (pick = () => 0, max = 20000) => {
    let calm = 0;
    for (let i = 0; i < max && calm < 3; i++) {
      const d = engine.dialogue;
      if (d.open) {
        const c = d.options();
        if (c) d.choose(pick(c, d.text));
        else d.advance();
      }
      tick();
      const sc = world();
      calm = !engine.scenes.transitioning && !d.open && !engine.ui.blocking && !sc?.inCutscene ? calm + 1 : 0;
    }
    if (calm < 3) throw new Error(`settle: still busy in ${engine.scenes.id} (modal ${engine.ui.top()?.id ?? 'none'})`);
  };
  return { engine, errors, world, tick, settle };
}
