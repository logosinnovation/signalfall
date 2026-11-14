// Story glue for the opening scenes: play an authored beat (src/data/story) through say()/choose() with hooks the
// scene uses to stage the moment (a salute before a choice, a hug after one), a fast-mode-aware wait, and the
// few new lines the opening needed (written in the same voice: short, warm, never gendering the player).

import { choose, getEngine, jingle, music, say, sfx, shake, type Co, type CoYield, type SpeakerDef } from '@/engine';
import { JINGLE_IDS, MUSIC_IDS, SFX_IDS, type JingleId, type MusicId, type SfxId } from '@/contracts/audio';
import { runBeat, type Beat, type Line } from '@/data/story';
import { setFlag } from '@/game';

/** Wait `sec` sim-seconds; collapses to one tick in fast mode (tests and autoplay). */
export function* fw(sec: number): Co {
  if (getEngine().fast || sec <= 0) {
    yield null;
    return;
  }
  yield sec;
}

/** Tween duration that collapses in fast mode. */
export function dur(sec: number): number {
  return getEngine().fast ? 0 : sec;
}

export interface BeatHooks {
  /** Inline speakers by display name (classmates, people without a registered id). */
  speakers?: Record<string, SpeakerDef>;
  /** Runs before a choice is shown (stage a pose). */
  beforeChoice?: (key: string | undefined) => Co | void;
  /** Runs after a choice resolves, before its branch plays (stage the reaction). */
  afterChoice?: (key: string | undefined, index: number) => Co | void;
  /** Cue override: return a coroutine (or true to swallow the cue). */
  cue?: (name: string, arg?: string | number) => Co | boolean | void;
  /** Runs before a line is said (turn heads, move people). */
  beforeLine?: (line: Line) => Co | void;
}

function speakerFor(l: Line, o: BeatHooks): SpeakerDef | string | null {
  if (l.name && o.speakers?.[l.name]) return o.speakers[l.name]!;
  if (l.name && l.s && l.s !== 'player' && l.s !== 'robot' && l.s !== 'partner' && l.s !== 'partner_robot') {
    return { name: l.name, portrait: l.s === 'guard' ? 'p_guard' : 'p_crew_a', voice: l.s === 'guard' ? 'low' : 'default', color: '#a9b4c9' };
  }
  return l.s;
}

function isGen(v: unknown): v is Co {
  return !!v && typeof (v as Co).next === 'function';
}

/** Play a beat. Keyed choices are remembered as story flags. */
export function* playBeat(beat: Beat, o: BeatHooks = {}): Co {
  let lastKey: string | undefined;
  // runBeat does not pass the choice key to choose(); find it by matching the option list
  const keyFor = (options: string[]): string | undefined => {
    const find = (b: Beat): string | undefined => {
      for (const n of b) {
        if (n && typeof n === 'object' && 'choice' in n) {
          if (n.choice.join('|') === options.join('|')) return n.key;
          for (const br of n.branches) {
            const k = find(br);
            if (k) return k;
          }
        }
      }
      return undefined;
    };
    return find(beat);
  };
  yield* runBeat<CoYield>(beat, {
    say: function* (l: Line): Co {
      const pre = o.beforeLine?.(l);
      if (isGen(pre)) yield* pre;
      yield* say(speakerFor(l, o), l.t);
    },
    choose: function* (prompt, options, opts): Co<number> {
      lastKey = keyFor(options);
      const pre = o.beforeChoice?.(lastKey);
      if (isGen(pre)) yield* pre;
      const i = yield* choose(prompt, options, { speaker: opts.speaker });
      const post = o.afterChoice?.(lastKey, i);
      if (isGen(post)) yield* post;
      return i;
    },
    onChoice: (k, i) => setFlag(k, i),
    cue: (name, arg) => {
      const custom = o.cue?.(name, arg);
      if (custom === true) return;
      if (isGen(custom)) return custom;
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
          return fw(typeof arg === 'number' ? arg : 0.6);
        case 'shake':
          return shake(typeof arg === 'number' ? arg : 0.15, 0.4);
        default:
          return;
      }
    },
  });
}

// ───────────────────────────── new opening lines ─────────────────────────────

/** Cape Control (ground radio) for the takeoff. */
export const CAPE_CONTROL: SpeakerDef = { name: 'Cape Control', portrait: 'p_unknown', voice: 'radio', pitch: 0.95, color: '#6fe6ff' };
/** Moreno over the radio before she is met in person. */
export const MORENO_RADIO: SpeakerDef = { name: 'Lt. Moreno (radio)', portrait: 'p_moreno', voice: 'radio', pitch: 1.14, color: '#b8c77a' };

export const CAP_TOSS_LINE = ['Graduates of Cape Meridian.{p} Class dismissed.', 'You know what to do with those caps.'];

export const TIME_SKIP = 'An hour later. Dress coats are folded away, and the class spills into the courtyard in cadet blues.';

export const KADE_COURTYARD = {
  before: ['Specialist. Your family is waiting by the shuttle field.', 'Do not keep them waiting. I made that mistake once.'],
  after: 'The Phoenix will not wait, Specialist. Go on. Make the old place proud.',
};

export const FAMILY_AFTER: Record<'dana' | 'teo' | 'pip', string> = {
  dana: 'Go on. We will wave until you are a dot. Then we will wave at the dot.',
  teo: 'Spare gloves, left pocket. You are welcome. Now go.',
  pip: 'Call me when you get there. You promised!',
};

export const OFFICER_EARLY = 'Specialist. Say your goodbyes first. The Phoenix is not leaving without you.';
export const OFFICER_AFTER = 'Pad three, Specialist. The hatch is open and the pilot is impatient.';
export const SHUTTLE_EARLY = 'The Phoenix is still fuelling. Check in with the officer at the field first.';
export const SHUTTLE_NO_FAMILY = 'Not yet. Your family is waiting by the shuttle field.';

/** Classmates in the courtyard: one memorable line each. */
export const CLASSMATES: { name: string; line: string }[] = [
  { name: 'Cadet Okoye', line: 'I failed zero-g twice. They let me graduate anyway. I am choosing to call that faith.' },
  { name: 'Cadet Lindqvist', line: 'Somebody tell my dad to stop filming. He has filmed the same hedge for ten minutes.' },
  { name: 'Cadet Ferreira', line: 'Delta Centauri. First colonization tour. Say it slowly. It sounds even better slowly.' },
  { name: 'Cadet Abara', line: 'The Admiral smiled at you. Four years here, and he has never once smiled at me.' },
  { name: 'Cadet Haruki', line: 'Rumor says they hand out robots on the Phoenix. I hope mine likes bad jokes.' },
  { name: 'Cadet Mbeki', line: 'Write to me from the colonies. Real letters. I want to smell the dust of a new world.' },
];

/** Graduation lines shouted from the crowd (ceremony ambience, shown as floating text). */
export const CHEERS = ['Woo!', 'That is my kid!', 'Go, class!', 'Bravo!', 'Yes!'];
