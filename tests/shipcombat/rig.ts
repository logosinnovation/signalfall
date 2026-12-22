// Runs the real 'shipcombat' and 'travel' scenes in Node: real scene manager, input (key codes, clicks, a gamepad),
// events and scripts; the renderer, art and canvas are stand-ins. Drawn text is recorded, dialogue closes at once.

import '../../src/art'; // first: src/art and src/art/battle import each other and load only in this order
import * as THREE from 'three';
import { Engine, getEngine, memoryStorage, type Modal } from '../../src/engine';
import { createSilentAudio } from '../../src/engine/placeholder/audio';
import { newGameState, type CrewMember, type GameState, type ShipSystemId } from '../../src/contracts/state';
import { SceneManager } from '../../src/engine/core/scenes';
import { install as installCombat } from '../../src/scenes/shipcombat';
import { install as installTravel } from '../../src/scenes/travel';
import type { Battle } from '../../src/systems/shipcombat';
import type { Layout } from '../../src/scenes/shipcombat/hud';
import { bindEngine, replaceState } from '../../src/game/game';

type Handler = (e: Record<string, unknown>) => void;

/** What the tests read of the running ship fight (private in the scene). */
export interface FightView {
  id: string;
  b: Battle;
  paused: boolean;
  selWeapon: number | null;
  selCrew: string | null;
  layout: Layout;
}

export interface Rig {
  engine: Engine;
  /** Screen size in virtual px. */
  size: { w: number; h: number };
  /** Text drawn by the last draw(). */
  drawn: string[];
  /** Everything the game reported with console.error (scenes and scripts log a throw instead of passing it on). */
  errors: string[];
  modal(): (Modal & { choose(i: number): unknown; options(): string[] }) | null;
  fight(): FightView;
  tick(n?: number): void;
  /** Press and release a key by its KeyboardEvent.code. */
  key(code: string): void;
  /** Press and release a gamepad button. */
  pad(button: number): void;
  click(x: number, y: number): void;
  draw(): string[];
}

/** An object whose missing methods do nothing (a stand-in for canvas and particles). */
function quiet<T extends object>(known: T): T {
  return new Proxy(known, { get: (t, k) => (k in t ? (t as Record<PropertyKey, unknown>)[k] : () => undefined) });
}

let made: Rig | null = null;

/** The rig (one per process: scenes and coroutine helpers share the engine singleton). */
export function rig(): Rig {
  if (made) return made;
  // Engine needs a browser; its constructor registers itself first and then stops at `window`. The rest is filled in here.
  try {
    new Engine({ root: {} as HTMLElement, storage: memoryStorage() });
  } catch {
    /* no window in Node */
  }
  const engine = getEngine();
  const set = (o: object) => Object.assign(engine, o);
  const on = new Map<string, Handler>();
  engine.input.attach({ addEventListener: (t: string, f: Handler) => on.set(t, f), removeEventListener: () => undefined } as unknown as Window);
  let buttons: { pressed: boolean }[] = [];
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => (buttons.length ? [{ connected: true, buttons, axes: [0, 0] }] : []) } });

  const errors: string[] = [];
  const report = console.error;
  console.error = (...a: unknown[]) => {
    if (!String(a[0]).startsWith('FAIL [')) errors.push(a.map(String).join(' '));
    report(...a);
  };
  const size = { w: 640, h: 360 };
  const drawn: string[] = [];
  const modals: Modal[] = [];
  const open = () => modals.filter((m) => !m.closed);
  const ui = quiet({
    input: engine.input,
    get w() { return size.w; },
    get h() { return size.h; },
    text: (t: string) => void drawn.push(t),
    measure: (t: string) => t.length * 4,
    layout: (t: string) => ({ lines: 1, width: t.length * 4 }),
    hover: () => false,
    fromCss: (x: number, y: number) => ({ x, y }),
    push: <M extends Modal>(m: M): M => (modals.push(m), m),
    top: () => open().at(-1) ?? null,
  });
  const camera = new THREE.PerspectiveCamera(32, size.w / size.h);
  set({
    ui,
    audio: createSilentAudio(),
    art: { sprite: () => undefined, portrait: () => undefined, icon: () => undefined, characterPortrait: () => ({ image: null }) },
    bank: { image: () => new THREE.Texture() },
    settings: { get: () => ({ shake: 0 }) },
    renderer: {
      camera, world: new THREE.Group(), focus: new THREE.Vector3(), particles: quiet({}), setEnv: () => undefined,
      project: () => ({ x: 0, y: 0 }), allocLight: () => null, releaseLight: () => undefined,
    },
    dialogue: { show: () => 1, isDone: () => true, text: '' },
    scenes: new SceneManager(engine),
    warnOnce: () => undefined,
    focusScreen: () => ({ x: 0, y: 0 }),
    fast: true,
  });
  bindEngine(engine);
  installCombat(engine);
  installTravel(engine);

  const r: Rig = {
    engine, size, drawn, errors,
    modal: () => (open().at(-1) ?? null) as ReturnType<Rig['modal']>,
    fight: () => engine.scenes.current as unknown as FightView,
    tick(n = 1) {
      for (let i = 0; i < n; i++) {
        engine.input.beginTick();
        engine.scenes.tick(1 / 60);
        engine.scenes.current?.update(1 / 60);
        engine.input.endTick();
      }
    },
    key(code) {
      on.get('keydown')!({ code, key: code, repeat: false, preventDefault: () => undefined });
      on.get('keyup')!({ code });
      r.tick();
      r.tick();
    },
    pad(button) {
      buttons = Array.from({ length: 16 }, (_, i) => ({ pressed: i === button }));
      r.tick();
      buttons = buttons.map(() => ({ pressed: false }));
      r.tick();
      buttons = [];
    },
    click(x, y) {
      on.get('pointermove')!({ clientX: x, clientY: y, pointerType: 'mouse' });
      on.get('pointerdown')!({ clientX: x, clientY: y, button: 0 });
      on.get('pointerup')!({ button: 0 });
      r.tick();
    },
    draw() {
      camera.aspect = size.w / size.h;
      drawn.length = 0;
      const scene = engine.scenes.current as unknown as { preRender(): void; drawUI(u: unknown): void; view?: { layout(): void } };
      scene.view?.layout();
      scene.drawUI(ui);
      return drawn;
    },
  };
  return (made = r);
}

export function robot(i: number, station: ShipSystemId | null = null, hp = 100): CrewMember {
  return { id: `c${i}`, name: `Unit ${i}`, sprite: 'crew_crawler', station, skill: 1, hp };
}

/** Make `s` the live game state (tutorial done, roles and partner set) and return the live object. */
export function useState(live: GameState, crew: CrewMember[] = []): GameState {
  const s = newGameState();
  s.player.role = 'engineer';
  s.robot.role = 'engineer';
  s.partner.assigned = true;
  s.partner.role = 'scout';
  s.story.flags.shipcombat_tutorial = true;
  s.ship.crew = crew;
  replaceState(s);
  return live;
}
