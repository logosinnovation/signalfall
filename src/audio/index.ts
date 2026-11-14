// SIGNALFALL audio: procedural Web Audio, no samples. Implements AudioAPI from src/contracts/audio.ts.
//
// - Nothing touches Web Audio until unlock() (first user gesture). Every call before that is a safe no-op, except
//   that the latest music / ambience request, volumes, muffle and intensity are remembered and applied on unlock.
// - After unlock a setInterval pump (plus update()) keeps the lookahead sequencer fed, also in hidden tabs.
// - No Math.random: all cosmetic variation comes from a seeded generator.

import type { AmbienceId, AudioAPI, JingleId, MusicId, SfxId, VoiceId } from '../contracts/audio';
import { Graph } from './graph';
import { Music } from './music';
import type { MusicInfo } from './music';
import { Sfx } from './sfx';
import { Jingles } from './jingles';
import { Voices } from './voices';
import { Ambience } from './ambience';

interface Internals {
  ctx(): AudioContext | null;
  analyser(): AnalyserNode | null;
  info(): MusicInfo | null;
  ambience(): AmbienceId | null;
}

const internals = new WeakMap<AudioAPI, Internals>();

/** Dev/diagnostic access (jukebox meter, tests). Returns null for objects not made by createAudio(). */
export function getAudioDebug(a: AudioAPI): Internals | null {
  return internals.get(a) ?? null;
}

export function createAudio(): AudioAPI {
  let g: Graph | null = null;
  let music: Music | null = null;
  let sfx: Sfx | null = null;
  let jingles: Jingles | null = null;
  let voices: Voices | null = null;
  let amb: Ambience | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let warned = 0;
  let resumeWait = 0;

  // state remembered while locked
  let pendMusic: { id: MusicId; fade?: number; restart?: boolean } | null = null;
  let pendAmb: { id: AmbienceId | null; fade?: number } | null = null;
  const vol: { master?: number; music?: number; sfx?: number } = {};
  let muffle = 0;
  let intensity = 0;

  const warn = (what: string, e: unknown): void => {
    if (warned++ < 3) console.warn(`[audio] ${what}: ${e instanceof Error ? e.message : String(e)}`);
  };

  const pump = (): void => {
    if (!g || !music) return;
    try {
      music.pump();
    } catch (e) {
      warn('pump', e);
    }
  };

  const api: AudioAPI = {
    get unlocked(): boolean {
      return g !== null;
    },

    unlock(): void {
      try {
        if (g) {
          if (g.ctx.state === 'suspended') void g.ctx.resume().catch(() => undefined);
          return;
        }
        const w = globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
        const AC = w.AudioContext ?? w.webkitAudioContext;
        if (!AC) return;
        const ctx = new AC({ latencyHint: 'interactive' });
        if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
        g = new Graph(ctx);
        music = new Music(g);
        sfx = new Sfx(g);
        jingles = new Jingles(g);
        voices = new Voices(g);
        amb = new Ambience(g);
        g.setVolumes(vol);
        g.setMuffle(muffle);
        music.setIntensity(intensity);
        if (pendAmb) amb.set(pendAmb.id, pendAmb.fade ?? 0.5);
        if (pendMusic) music.play(pendMusic.id, pendMusic.fade ?? 0.6, pendMusic.restart ?? false);
        pendAmb = null;
        pendMusic = null;
        timer = setInterval(pump, 90);
      } catch (e) {
        g = null;
        music = null;
        warn('unlock failed', e);
      }
    },

    playMusic(id: MusicId, opts?: { fade?: number; restart?: boolean }): void {
      if (!g || !music) {
        pendMusic = { id, fade: opts?.fade, restart: opts?.restart };
        return;
      }
      try {
        music.play(id, opts?.fade ?? 1.2, opts?.restart ?? false);
      } catch (e) {
        warn('playMusic', e);
      }
    },

    stopMusic(fade?: number): void {
      pendMusic = null;
      if (!music) return;
      try {
        music.stop(fade ?? 1);
      } catch (e) {
        warn('stopMusic', e);
      }
    },

    setIntensity(x: number): void {
      intensity = Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;
      if (music) {
        try {
          music.setIntensity(intensity);
        } catch (e) {
          warn('setIntensity', e);
        }
      }
    },

    jingle(id: JingleId): void {
      if (!jingles) return;
      try {
        jingles.play(id);
      } catch (e) {
        warn('jingle', e);
      }
    },

    sfx(id: SfxId, opts?: { volume?: number; pitch?: number; pan?: number }): void {
      if (!sfx) return;
      try {
        sfx.play(id, opts);
      } catch (e) {
        warn('sfx ' + id, e);
      }
    },

    ambience(id: AmbienceId | null, fade?: number): void {
      if (!amb) {
        pendAmb = { id, fade };
        return;
      }
      try {
        amb.set(id, fade ?? 1.5);
      } catch (e) {
        warn('ambience', e);
      }
    },

    voice(voice: VoiceId, pitch?: number): void {
      if (!voices) return;
      try {
        voices.play(voice, pitch ?? 1);
      } catch (e) {
        warn('voice', e);
      }
    },

    setVolumes(v: { master?: number; music?: number; sfx?: number }): void {
      if (v.master !== undefined) vol.master = v.master;
      if (v.music !== undefined) vol.music = v.music;
      if (v.sfx !== undefined) vol.sfx = v.sfx;
      if (!g) return;
      try {
        g.setVolumes(v);
      } catch (e) {
        warn('setVolumes', e);
      }
    },

    setMuffle(x: number): void {
      muffle = Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;
      if (!g) return;
      try {
        g.setMuffle(muffle);
      } catch (e) {
        warn('setMuffle', e);
      }
    },

    update(dt: number): void {
      if (!g) return;
      try {
        pump();
        if (amb) amb.update(dt);
        // a context that was suspended (tab switch, OS) is resumed here; browsers allow it after a prior gesture
        if (g.ctx.state === 'suspended') {
          resumeWait -= dt;
          if (resumeWait <= 0) {
            resumeWait = 1;
            void g.ctx.resume().catch(() => undefined);
          }
        }
      } catch (e) {
        warn('update', e);
      }
    },
  };

  internals.set(api, {
    ctx: () => (g ? g.ctx : null),
    analyser: () => (g ? g.analyser : null),
    info: () => (music ? music.info() : null),
    ambience: () => (amb ? amb.id : null),
  });
  void timer;
  return api;
}
