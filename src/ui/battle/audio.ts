// Engagement audio: safe wrappers (a missing id or a throwing audio backend never breaks the screen) and the music
// tracker that lets the overlay restore the track that was playing before the engagement.
import type { Engine } from '../../engine';
import type { EngagementSetup } from '../../contracts/battle';
import type { JingleId, MusicId, SfxId } from '../../contracts/audio';

let E: Engine | null = null;
let lastMusic: MusicId | null = null;
let wrapped: unknown = null;

/** Remember every track the game asks for (the AudioAPI has no getter). Idempotent; re-wraps a swapped backend. */
export function trackMusic(engine: Engine): void {
  E = engine;
  const a = engine.audio as unknown as Record<string, unknown> | null;
  if (!a || wrapped === a) return;
  wrapped = a;
  const play = a.playMusic as ((id: MusicId, o?: unknown) => void) | undefined;
  const stop = a.stopMusic as ((f?: number) => void) | undefined;
  if (typeof play === 'function') {
    a.playMusic = (id: MusicId, o?: unknown) => {
      if (!suppress) lastMusic = id;
      play.call(a, id, o);
    };
  }
  if (typeof stop === 'function') {
    a.stopMusic = (f?: number) => {
      if (!suppress) lastMusic = null;
      stop.call(a, f);
    };
  }
}

let suppress = false;

export function currentMusic(): MusicId | null {
  return lastMusic;
}

export function musicFor(setup: EngagementSetup): MusicId {
  if (setup.music) return setup.music;
  if (setup.kind === 'warden') return 'warden';
  if (setup.kind === 'guardian' || setup.kind === 'lighthouse') return 'guardian';
  return 'engagement';
}

/** Play engagement music without overwriting the remembered field track. */
export function playBattleMusic(id: MusicId, fade = 0.6): void {
  suppress = true;
  try {
    E?.audio.playMusic(id, { fade });
  } catch (e) {
    console.warn('[battle] music failed', e);
  } finally {
    suppress = false;
  }
}

/** Put the field track back (or stop if there was none). */
export function restoreMusic(prev: MusicId | null): void {
  try {
    if (prev) E?.audio.playMusic(prev, { fade: 1 });
    else E?.audio.stopMusic(1);
  } catch (e) {
    console.warn('[battle] music restore failed', e);
  }
}

export function sfx(id: string, opts?: { volume?: number; pitch?: number; pan?: number }): void {
  try {
    E?.audio.sfx(id as SfxId, opts);
  } catch (e) {
    E?.warnOnce(`battle-sfx:${id}`, `[battle] sfx ${id} failed: ${String(e)}`);
  }
}

export function jingle(id: string): void {
  try {
    E?.audio.jingle(id as JingleId);
  } catch (e) {
    E?.warnOnce(`battle-jingle:${id}`, `[battle] jingle ${id} failed: ${String(e)}`);
  }
}

/** sfx for a hit of this type. */
export function hitSfx(type: string): string {
  return `hit_${type}`;
}

/** Re-strike the battle track from the top (Warden phase swell). */
export function restartBattleMusic(id: MusicId): void {
  suppress = true;
  try {
    E?.audio.playMusic(id, { fade: 0.2, restart: true });
  } catch (e) {
    console.warn('[battle] music restart failed', e);
  } finally {
    suppress = false;
  }
}
