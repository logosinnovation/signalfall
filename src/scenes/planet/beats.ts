// Story glue for the planet scene: play an authored beat (src/data/story) through say()/choose(), with inline
// speakers for people who have no registered id (Lighthouse keepers, colonists), and the cue table (music, sfx,
// jingles, pauses, a camera shake). Also the planet's own new lines (written in the same voice as src/data/story).

import { choose, jingle, music, say, sfx, shake, type Co, type CoYield, type SpeakerDef } from '../../engine';
import type { CharacterOpts } from '../../contracts/art';
import type { AmbienceId, JingleId, MusicId, SfxId } from '../../contracts/audio';
import { JINGLE_IDS, MUSIC_IDS, SFX_IDS } from '../../contracts/audio';
import type { Role } from '../../contracts/state';
import { runBeat, type Beat, type Line } from '../../data/story';
import { setFlag } from '../../game';

export interface BeatOpts {
  /** Display-name -> inline speaker (keepers, colonists). */
  speakers?: Record<string, SpeakerDef>;
  /** Called for cues the default table does not handle. */
  cue?: (name: string, arg?: string | number) => Co | void;
}

/** Inline speaker for a person drawn as a paper doll. */
export function dollSpeaker(name: string, character: CharacterOpts, voice: SpeakerDef['voice'] = 'default', pitch = 1, color = '#ffe2a8'): SpeakerDef {
  return { name, character, voice, pitch, color };
}

function speakerFor(l: Line, o: BeatOpts): SpeakerDef | string | null {
  if (l.name && o.speakers?.[l.name]) return o.speakers[l.name]!;
  if (l.name && l.s && l.s !== 'player' && l.s !== 'robot' && l.s !== 'partner' && l.s !== 'partner_robot')
    return { name: l.name, portrait: l.s === 'guard' ? 'p_crew_c' : 'p_crew_a', voice: l.s === 'guard' ? 'low' : 'default' };
  return l.s;
}

/** Play a beat; `keyed` choices are remembered as story flags. */
export function* playBeat(beat: Beat, o: BeatOpts = {}): Co {
  yield* runBeat<CoYield>(beat, {
    say: (l) => say(speakerFor(l, o), l.t),
    choose: (prompt, options, opts) => choose(prompt, options, { speaker: opts.speaker }),
    onChoice: (k, i) => setFlag(k, i),
    cue: (name, arg) => {
      const custom = o.cue?.(name, arg);
      if (custom) return custom;
      switch (name) {
        case 'music':
          if (typeof arg === 'string' && (MUSIC_IDS as readonly string[]).includes(arg)) return music(arg as MusicId);
          return;
        case 'sfx':
          if (typeof arg === 'string' && (SFX_IDS as readonly string[]).includes(arg)) return sfx(arg as SfxId);
          return;
        case 'jingle':
          if (typeof arg === 'string' && (JINGLE_IDS as readonly string[]).includes(arg)) return jingle(arg as JingleId);
          return;
        case 'pause':
          return (function* (): Co {
            yield typeof arg === 'number' ? arg : 0.6;
          })();
        case 'shake':
          return shake(typeof arg === 'number' ? arg : 0.15, 0.4);
        default:
          return;
      }
    },
  });
}

/** Short helper: a list of lines as a beat-like sequence of say() calls. */
export function* lines(list: [string | SpeakerDef | null, string | string[]][]): Co {
  for (const [s, t] of list) yield* say(s, t);
}

// ───────────────────────────── new planet lines ─────────────────────────────
// Short, warm, never gendering the player. Robots speak in status lines with personality.

/** First Choir Fragment ever found (special beat). */
export const FIRST_FRAGMENT: Beat = [
  { s: null, t: 'The crystal hums. Not in the air: in the radio. Your helmet speakers pick up a chord, faint and patient.' },
  { s: 'robot', t: 'Signal source: the crystal itself. It is broadcasting. Very quietly. Like it does not want to wake anyone.' },
  { s: 'partner', t: 'A rock that sings under its breath. Okay. I am adding that to the list of things I did not expect today.' },
  { s: 'robot', t: 'Recommend we keep it. If something out there is singing, this might be one note of the song.' },
];

/** Later fragments. */
export const MORE_FRAGMENT: Record<Role, string> = {
  engineer: 'Another fragment. Same carrier, different note. I am building a little shelf for them.',
  scout: 'Another one! It hums higher than the last. I think they want to be together.',
  scientist: 'Fragment logged. Harmonic offset from the others: exact. These were cut from one song.',
  military: 'Fragment secured. It is singing again. I have decided to allow it.',
};

/** Scientist analysis line (role objective). */
export const ANALYZE_FRAGMENT = 'Spectral analysis: a lattice of voices compressed into crystal. It is not a rock. It is a recording.';
export const ANALYZE_SAMPLE = 'Hush sample analyzed: a standing wave in the local radio band. It points east. Every sample does.';

/** Your robot as the signal goes (Signal lost: the squad powered down, or you went down in a hazard). */
export const LOST_LINES: Record<Role, { squad: string; hazard: string }> = {
  engineer: { squad: 'Squad is powering down. Calling CORA. We regroup in the bunk and try again.', hazard: 'Specialist down. Lifting. You are heavier than a strut, but I have lifted worse.' },
  scout: { squad: 'We are out of moves! CORA! CORA, bring us home! Sorry. Next time we train first!', hazard: 'No no no. Hold on! I have you. CORA is coming. Hold on!' },
  scientist: { squad: 'All squad readings flat. Signal going. CORA will recover us. Note to self: train.', hazard: 'Vitals critical. Calling CORA. Please keep breathing; it is very important for the data.' },
  military: { squad: 'Squad down. Signal going. We fall back, we rest, we come back stronger.', hazard: 'Specialist down. Extracting. Nobody touches my Specialist.' },
};

/** Colonists after the relay (celebration one-liners for generated worlds). */
export const CELEBRATE: string[] = [
  'The radio is talking! I forgot how much noise a family makes.',
  'My robot just waved at me. It has never waved before. I am not crying.',
  'Somebody start the music. Somebody please start the music.',
  'You did it. Whatever you did, you did it. Thank you.',
  'I called my sister. She did not even know anything was wrong. That is the best part.',
  'Our machines are coming home from the ridge. Slowly. Like they are a little embarrassed.',
];

/** Trade greeting at a restored colony. */
export const TRADE_HELLO: string[] = [
  'Market is open! For you, everything at a friendly price. Friendlier than for my cousin.',
  'We pooled what we had. It is not much, but it is honest.',
  'Fuel, parts, a little food. Take what keeps you flying.',
];

/** A role clue found by someone else (keyed by the clue's role, not the player's). */
export const CLUE_OTHER: Record<Role, string> = {
  scout: 'Old survey gear. A Scout would read more into the tracks around it than I can.',
  scientist: 'Instrument cluster. Readings beyond me. A Scientist would love this.',
  military: 'Equipment cache. Tactical markings. Somebody planned a fight here.',
  engineer: 'A field kit with relay schematics. An Engineer would be very excited right now.',
};

/** Nest disabled line. */
export const NEST_DOWN = 'Cradle powered down. Nothing else will be charged in there tonight.';

/** Robot hint when a gate has nobody able to open it right now (should never happen). */
export const GATE_WAIT = 'Give it a moment. Energy is recharging. We will get through.';

/** Robot when the player tries the beacon before the relay on Halcyon (Phase 1). */
export const HALCYON_EARLY_LEAVE = 'Command wants that relay lit before we lift off. But it is your call.';

export function isAmbience(id: string): id is AmbienceId {
  return ['wind', 'base_hum', 'ship_hum', 'ocean', 'lava', 'jungle', 'storm', 'space', 'crowd', 'cave', 'toxic', 'crystal_hum'].includes(id);
}
