// Coroutine helpers for scripts and cutscenes. They use the engine created by createEngine, so scene code can
// simply `yield* say('castell', 'Welcome aboard.')`. All of them are safe in fast mode (tests).

import type { Dir4 } from '../contracts/art';
import type { AmbienceId, JingleId, MusicId, SfxId } from '../contracts/audio';
import type { TransitionSpec } from './core/scenes';
import { tween, type Co } from './core/script';
import { getEngine, type SpeakerRef } from './engine';
import type { CoverKind } from './ui/ui';
import { Confirm, Grid, Menu, type GridCell, type MenuOpts } from './ui/widgets';
import { TextInput, type TextInputOpts } from './ui/textinput';
import type { Actor } from './world/actors';

/** Show one or more lines in the dialogue box; waits until the player advances past the last one. */
export function* say(speaker: SpeakerRef, text: string | string[]): Co {
  const e = getEngine();
  const sp = e.speaker(speaker);
  const lines = Array.isArray(text) ? text : [text];
  for (const line of lines) {
    const tok = e.dialogue.show(sp, line || ' ');
    yield { until: () => e.dialogue.isDone(tok) };
  }
}

/**
 * Ask a question with choices; returns the chosen index. prompt null keeps the last dialogue line on screen.
 * opts.cancel: index returned when the player presses cancel (default: cancel does nothing).
 */
export function* choose(prompt: string | null, options: string[], opts: { speaker?: SpeakerRef; cancel?: number } = {}): Co<number> {
  const e = getEngine();
  if (!options.length) return -1;
  const tok =
    prompt === null && e.dialogue.text
      ? e.dialogue.showChoicesOnLast(options, opts.cancel ?? null)
      : e.dialogue.show(opts.speaker !== undefined ? e.speaker(opts.speaker) : e.dialogue.speaker, prompt ?? ' ', options, opts.cancel ?? null);
  yield { until: () => e.dialogue.isDone(tok) };
  return e.dialogue.result;
}

/** Open a menu modal; returns the selected index or -1 if cancelled. */
export function* menu(opts: MenuOpts): Co<number> {
  const e = getEngine();
  const m = e.ui.push(new Menu(opts));
  e.ui.sfx('ui_open');
  yield { until: () => m.result !== null || m.closed };
  return m.result ?? -1;
}

/** Yes/No confirm dialog. */
export function* confirm(text: string, opts: { yes?: string; no?: string; defaultNo?: boolean; accent?: string } = {}): Co<boolean> {
  const e = getEngine();
  const m = e.ui.push(new Confirm(text, opts));
  e.ui.sfx('ui_open');
  yield { until: () => m.result !== null || m.closed };
  return m.result === 0;
}

/** Icon grid picker; returns the cell index or -1. */
export function* grid(opts: { title?: string; cells: GridCell[]; cols?: number; accent?: string; id?: string }): Co<number> {
  const e = getEngine();
  const g = e.ui.push(new Grid(opts));
  yield { until: () => g.result !== null || g.closed };
  return g.result ?? -1;
}

/** Text entry (name entry). Returns the string, or null if cancelled. */
export function* textInput(opts: TextInputOpts): Co<string | null> {
  const e = getEngine();
  const t = e.ui.push(new TextInput(e.ui, opts));
  yield { until: () => t.done || t.closed };
  return t.result;
}

/** Walk an actor along an A* path. Returns false if unreachable or stuck. Times out after `timeout` s. */
export function* walkTo(actor: Actor, x: number, z: number, opts: { timeout?: number; run?: boolean } = {}): Co<boolean> {
  if (actor.removed) return false;
  let done = false, ok = false;
  const wasControlled = actor.controlled;
  actor.controlled = false;
  const sp = actor.speed;
  if (opts.run) actor.speed = sp * 1.8;
  try {
    const started = actor.walkTo(x, z, (r) => {
      done = true;
      ok = r;
    });
    if (!started) return false;
    let t = 0;
    const limit = opts.timeout ?? Math.max(4, (Math.hypot(x - actor.x, z - actor.z) / Math.max(0.5, actor.speed)) * 3 + 2);
    while (!done) {
      t += 1 / 60;
      if (t > limit) {
        actor.stopWalking();
        return false;
      }
      yield null;
    }
    return ok;
  } finally {
    actor.speed = sp;
    actor.controlled = wasControlled;
    actor.vx = actor.vz = 0;
  }
}

/** Face a direction, a point or another actor (instant). */
export function* face(actor: Actor, target: Dir4 | { x: number; z: number }): Co {
  actor.face(target);
  yield null;
}

function coverCenter(at?: { x: number; z: number }): { x: number; y: number } {
  const e = getEngine();
  if (at) {
    const p = e.renderer.project(at.x, 0.7, at.z);
    const u = e.ui.fromCss(p.x, p.y);
    return { x: u.x, y: u.y };
  }
  return e.focusScreen();
}

function* cover(kind: CoverKind, from: number, to: number, sec: number, color: string, at?: { x: number; z: number }): Co {
  const e = getEngine();
  const c = coverCenter(at);
  const d = e.fast ? 0 : sec;
  e.ui.cover = { kind, amount: from, color, cx: c.x, cy: c.y };
  yield* tween(d, (t) => {
    if (e.ui.cover) e.ui.cover.amount = from + (to - from) * t;
  });
  if (to <= 0) e.ui.cover = null;
}

export function* fadeOut(sec = 0.5, color = '#05060b'): Co {
  yield* cover('fade', 0, 1, sec, color);
}
export function* fadeIn(sec = 0.5, color = '#05060b'): Co {
  yield* cover('fade', 1, 0, sec, getEngine().ui.cover?.color ?? color);
}
/** Close an iris onto the player (or `at`). */
export function* irisOut(sec = 0.6, at?: { x: number; z: number }, color = '#05060b'): Co {
  yield* cover('iris', 0, 1, sec, color, at);
}
export function* irisIn(sec = 0.6, at?: { x: number; z: number }, color = '#05060b'): Co {
  yield* cover('iris', 1, 0, sec, color, at);
}
export function* dissolveOut(sec = 0.6, color = '#05060b'): Co {
  yield* cover('dissolve', 0, 1, sec, color);
}
export function* dissolveIn(sec = 0.6, color = '#05060b'): Co {
  yield* cover('dissolve', 1, 0, sec, color);
}

/** Full-screen color flash (non-blocking). */
export function* flash(color = '#ffffff', sec = 0.25): Co {
  getEngine().ui.flash(color, sec);
  yield null;
}

/** Camera shake (non-blocking; scaled by the shake setting). */
export function* shake(amount = 0.15, sec = 0.4): Co {
  getEngine().scenes.current?.camera?.shake(amount, sec);
  yield null;
}

/** Pan the camera to a point (stops following). */
export function* camPan(x: number, z: number, sec = 1): Co {
  const cam = getEngine().scenes.current?.camera;
  if (!cam) return;
  cam.follow = null;
  const x0 = cam.x, z0 = cam.z;
  yield* tween(getEngine().fast ? 0 : sec, (t) => {
    cam.x = x0 + (x - x0) * t;
    cam.z = z0 + (z - z0) * t;
  });
}

/** Resume following an actor (smoothly). */
export function* camFollow(actor: Actor, sec = 0.6): Co {
  const cam = getEngine().scenes.current?.camera;
  if (!cam) return;
  cam.follow = actor;
  if (sec > 0 && !getEngine().fast) yield sec;
}

export function* camZoom(zoom: number, sec = 0.8): Co {
  const cam = getEngine().scenes.current?.camera;
  if (!cam) return;
  cam.zoomTo(zoom, getEngine().fast ? 0 : sec);
  if (sec > 0 && !getEngine().fast) yield sec;
}

/** Area banner. Non-blocking unless opts.wait. */
export function* banner(title: string, subtitle = '', opts: { dur?: number; wait?: boolean } = {}): Co {
  const e = getEngine();
  const dur = opts.dur ?? 3;
  e.ui.banner(title, subtitle, dur);
  if (opts.wait && !e.fast) yield dur;
}

export function* toast(text: string, icon?: string): Co {
  getEngine().ui.toast(text, icon);
}

export function* sfx(id: SfxId, opts?: { volume?: number; pitch?: number; pan?: number }): Co {
  try {
    getEngine().audio.sfx(id, opts);
  } catch (e) {
    console.warn('[cutscene] sfx failed', e);
  }
}

export function* music(id: MusicId | null, opts?: { fade?: number; restart?: boolean }): Co {
  try {
    const a = getEngine().audio;
    if (id) a.playMusic(id, opts);
    else a.stopMusic(opts?.fade);
  } catch (e) {
    console.warn('[cutscene] music failed', e);
  }
}

export function* jingle(id: JingleId): Co {
  try {
    getEngine().audio.jingle(id);
  } catch (e) {
    console.warn('[cutscene] jingle failed', e);
  }
}

export function* ambience(id: AmbienceId | null, fade?: number): Co {
  try {
    getEngine().audio.ambience(id, fade);
  } catch (e) {
    console.warn('[cutscene] ambience failed', e);
  }
}

/** Request a scene change from a script (the current scene's coroutines stop when it exits). */
export function* gotoScene(id: string, params?: unknown, transition: TransitionSpec = 'fade'): Co {
  getEngine().goto(id, params, transition);
  yield null;
}
