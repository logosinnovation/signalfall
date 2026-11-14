// window.__game debug hook (tests depend on it) + global error capture.

import type { Engine } from '../engine';
import { isAction } from './input';

export interface DebugHook {
  engine: unknown;
  state(): unknown;
  scene(): string;
  step(ticks?: number): void;
  render(): void;
  warp(sceneId: string, params?: unknown): void;
  press(action: string): void;
  hold(action: string, ticks: number): void;
  axis(x: number, y: number, ticks: number): void;
  typeText(text: string): void;
  dialogue(): { open: boolean; speaker: string; text: string; choices: string[] | null };
  advance(): void;
  choose(index: number): void;
  modal(): string | null;
  player(): { x: number; z: number } | null;
  teleport(x: number, z: number): void;
  interactables(): { id: string; x: number; z: number; label: string }[];
  /** Use an interactable; { strict: true } checks reach, enabled and cutscene/modal locks first. */
  interact(id: string, opts?: { strict?: boolean }): boolean;
  fast(on: boolean): void;
  errors: string[];
  warnings: string[];
  [ns: string]: unknown;
}

function fmt(args: unknown[]): string {
  return args
    .map((a) => {
      if (a instanceof Error) return `${a.name}: ${a.message}${a.stack ? `\n${a.stack.split('\n').slice(1, 4).join('\n')}` : ''}`;
      if (typeof a === 'string') return a;
      try {
        return JSON.stringify(a);
      } catch {
        return String(a);
      }
    })
    .join(' ')
    .slice(0, 2000);
}

let captureInstalled = false;

/** Mirror console.error/warn, window errors and unhandled rejections into the arrays. */
export function installErrorCapture(errors: string[], warnings: string[]): void {
  if (captureInstalled || typeof window === 'undefined') return;
  captureInstalled = true;
  const origErr = console.error.bind(console);
  const origWarn = console.warn.bind(console);
  console.error = (...args: unknown[]) => {
    if (errors.length < 500) errors.push(fmt(args));
    origErr(...args);
  };
  console.warn = (...args: unknown[]) => {
    if (warnings.length < 500) warnings.push(fmt(args));
    origWarn(...args);
  };
  window.addEventListener('error', (e) => {
    if (errors.length < 500) errors.push(`window.onerror: ${e.message} @ ${e.filename}:${e.lineno}`);
  });
  window.addEventListener('unhandledrejection', (e) => {
    if (errors.length < 500) errors.push(`unhandledrejection: ${fmt([e.reason])}`);
  });
}

export function installDebugHook(engine: Engine): DebugHook {
  const hook: DebugHook = {
    engine,
    errors: engine.errors,
    warnings: engine.warnings,
    state: () => engine.state(),
    scene: () => engine.scenes.id,
    step: (ticks = 1) => engine.step(Math.max(0, Math.floor(ticks))),
    render: () => engine.render(),
    warp: (id, params) => {
      engine.scenes.warp(id, params);
      engine.render();
    },
    press: (a) => {
      if (isAction(a)) engine.input.injectPress(a);
      else console.warn(`[debug] press: unknown action "${a}"`);
    },
    hold: (a, ticks) => {
      if (isAction(a)) engine.input.injectHold(a, ticks);
      else console.warn(`[debug] hold: unknown action "${a}"`);
    },
    axis: (x, y, ticks) => engine.input.injectAxisFor(x, y, ticks),
    typeText: (text) => {
      const top = engine.ui.top() as { type?: (t: string) => void } | null;
      if (top && typeof top.type === 'function') top.type(text);
      else engine.input.injectText(text);
    },
    dialogue: () => {
      const d = engine.dialogue;
      const open = d.open;
      return {
        open,
        speaker: open ? d.speaker?.name ?? '' : '',
        text: open ? d.pageText : '',
        choices: open ? d.options() : null,
      };
    },
    advance: () => engine.dialogue.advance(),
    choose: (i) => {
      const top = engine.ui.top();
      if (top?.choose) {
        if (!top.choose(i)) console.warn(`[debug] choose(${i}): not a valid option for "${top.id}"`);
      } else console.warn('[debug] choose: no menu or choice is open');
    },
    modal: () => engine.ui.top()?.id ?? null,
    player: () => engine.scenes.current?.debug?.player?.() ?? null,
    teleport: (x, z) => engine.scenes.current?.debug?.teleport?.(x, z),
    interactables: () => engine.scenes.current?.debug?.interactables?.() ?? [],
    interact: (id, opts) => {
      const d = engine.scenes.current?.debug;
      if (d?.interact) return d.interact(id, opts) !== false;
      console.warn('[debug] interact: the current scene has no interactables');
      return false;
    },
    fast: (on) => {
      engine.fast = !!on;
    },
  };
  for (const [k, v] of Object.entries(engine.debugNamespaces)) hook[k] = v;
  if (typeof window !== 'undefined') (window as unknown as { __game: DebugHook }).__game = hook;
  return hook;
}
