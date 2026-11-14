// Plays authored beats from src/data/story inside the space scenes (galaxy, travel): say/choose through the engine
// dialogue, cues mapped to audio. Shared by the galaxy map and travel; never throws on unknown cues.

import { choose, say, type Co } from '@/engine';
import { getBeat, runBeat, type Beat } from '../../data/story';
import { eng, gs } from '@/game';
import type { JingleId, MusicId, SfxId } from '../../contracts/audio';

function audio(fn: () => void): void {
  try {
    fn();
  } catch {
    /* audio is optional */
  }
}

/** Play a beat (by id or value). Cues: music, sfx, jingle, pause; others are ignored. */
export function* playBeat(beat: Beat | string): Co {
  const b = typeof beat === 'string' ? getBeat(beat) : beat;
  const e = eng();
  yield* runBeat(b, {
    say: (l) => say(l.name ? { name: l.name, portrait: l.s === 'warden' ? 'p_unknown' : 'p_crew_a', voice: l.s === 'warden' ? 'warden' : 'default' } : l.s, l.t),
    choose: (prompt, options, opts) => choose(prompt, options, { speaker: opts?.speaker }),
    cue: (name, arg) => {
      if (name === 'music' && typeof arg === 'string') audio(() => e.audio.playMusic(arg as MusicId, { fade: 1 }));
      else if (name === 'sfx' && typeof arg === 'string') audio(() => e.audio.sfx(arg as SfxId));
      else if (name === 'jingle' && typeof arg === 'string') audio(() => e.audio.jingle(arg as JingleId));
      else if (name === 'pause' && typeof arg === 'number' && !e.fast) return (function* (): Co { yield Math.min(2, arg); })();
      return undefined;
    },
    onChoice: (key, index) => {
      gs().story.flags[key] = index;
    },
  });
}
