// Finale beat runner and the finale's own new lines (written in the voice of src/data/story: short, warm, never
// gendering the player, robots never named in text). The authored beats themselves come from src/data/story.

import { choose, jingle, music, say, sfx, shake, type Co, type CoYield, type SpeakerDef } from '../../engine';
import { JINGLE_IDS, MUSIC_IDS, SFX_IDS, type JingleId, type MusicId, type SfxId } from '../../contracts/audio';
import type { Role } from '../../contracts/state';
import { runBeat, type Beat, type Line } from '../../data/story';
import { gs, setFlag } from '../../game';

export const WARDEN_COLOR = '#ff4fd8';
export const CHOIR_COLOR = '#6fe6ff';

export interface FinaleBeatHooks {
  /** Custom cue handling; return a generator to wait on it, `true` when handled without waiting. */
  cue?: (name: string, arg?: string | number) => Co | true | void;
  /** Called before every line (animate whoever speaks). */
  onLine?: (l: Line) => void;
  /** The Warden currently speaks through the player's robot. */
  possessed?: () => boolean;
}

/** The Warden's voice coming out of the player's robot. */
export function wardenThroughRobot(): SpeakerDef {
  const n = gs().robot.name || 'your robot';
  return { name: `The Warden (via ${n})`, portrait: 'p_warden', voice: 'warden', pitch: 0.9, color: WARDEN_COLOR };
}

function speakerOf(l: Line, h: FinaleBeatHooks): SpeakerDef | string | null {
  if (l.s === 'warden' && h.possessed?.()) return wardenThroughRobot();
  if (l.name && l.s && l.s !== 'player' && l.s !== 'robot' && l.s !== 'partner' && l.s !== 'partner_robot')
    return { name: l.name, portrait: l.name.startsWith('Warden') ? 'p_warden' : 'p_crew_a', voice: l.name.startsWith('Warden') ? 'warden' : 'default', color: WARDEN_COLOR };
  return l.s;
}

/** Play a story beat with the finale's cue table. Keyed choices become story flags. */
export function* playFinaleBeat(beat: Beat, h: FinaleBeatHooks = {}): Co {
  yield* runBeat<CoYield>(beat, {
    say: (l) => {
      h.onLine?.(l);
      return say(speakerOf(l, h), l.t);
    },
    choose: (prompt, options, opts) => choose(prompt, options, { speaker: opts.speaker }),
    onChoice: (k, i) => setFlag(k, i),
    cue: (name, arg) => {
      const c = h.cue?.(name, arg);
      if (c === true) return;
      if (c) return c;
      switch (name) {
        case 'music':
          if (typeof arg === 'string' && (MUSIC_IDS as readonly string[]).includes(arg)) music(arg as MusicId);
          return;
        case 'sfx':
          if (typeof arg === 'string' && (SFX_IDS as readonly string[]).includes(arg)) sfx(arg as SfxId);
          return;
        case 'jingle':
          if (typeof arg === 'string' && (JINGLE_IDS as readonly string[]).includes(arg)) jingle(arg as JingleId);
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

// ───────────────────────────── new lines ─────────────────────────────

/** The robot, once the outer lattice falls quiet. */
export const LATTICE_CLEAR: Readonly<Record<Role, string>> = {
  engineer: 'Nodes down. The lattice still stands. It was built very well. I hate that I admire it.',
  scout: 'All clear! I flew a lap. Two laps. The clouds taste like static, Specialist!',
  scientist: 'Nodes inert. The chord dropped a semitone when the last one fell. I wrote that down. Twice.',
  military: 'Perimeter secure. They were guarding, not hunting. I noticed. I think you did too.',
};

/** The robot, stepping onto the core platform. */
export const CORE_APPROACH: Readonly<Record<Role, string>> = {
  engineer: 'Specialist, my hand servo is shaking. I did not know it could do that. I will hold the wrench anyway.',
  scout: 'I want to fly closer and I want to hide behind you. Both. At the same time. Is that allowed?',
  scientist: 'The signal is coming from everywhere. Including, I think, from inside my own chassis. Fascinating. Help.',
  military: 'I will stand beside you. Whatever it says. Whatever you choose. That is the whole of my orders.',
};

/** Gate two: the partner's crossing (spoken as Juno, `partner`). */
export const PARTNER_GATE: Readonly<Record<Role, string>> = {
  engineer: 'Dead power line. Okay. This one is mine. Stand back and look impressed.',
  scout: 'Too dark to see the deck? Good thing I brought someone who sees in the dark. Not me. My robot.',
  scientist: 'A dead bridge. I can wake it up. It will be grumpy. So am I. We will get along.',
  military: 'Sealed door. I have a key. It goes boom. Ears, everyone.',
};

export const GATE_ONE_NUDGE = 'The deck ends at the clouds. Our way across is ours to build. Try the crossing ahead.';
export const GATE_TWO_NUDGE = 'This crossing is not ours to open. {partner} can. Ask for Partner Assist at the gate. [R]';

export const BEACON_LINES = {
  prompt: 'Return to the ship? The Warden will wait. It is very good at waiting.',
  revisit: 'Back to orbit?',
};

export const CANCEL_LINES: [string, string][] = [
  ['partner', 'Hey. It is okay to need more time. We know where it lives now.'],
  ['robot', 'The beacon on the landing pad will take us home. The Warden will still be listening when we come back.'],
];

/** Post-game revisit: the Warden after the ending. */
export function revisitLines(ending: 'silence' | 'share' | null): [string, string][] {
  if (ending === 'share')
    return [
      ['warden', '...small one. You came back. Listen. The Choir is teaching us a new word.'],
      ['robot', 'It is "hello". They say it very slowly. I think it is the most beautiful word I know.'],
    ];
  return [
    ['robot', 'The core is dark. The platforms are quiet. Only the wind is singing now.'],
    ['partner', 'It is strange. I miss a song I only heard once.'],
  ];
}

export const DOWNED_LINES: Readonly<Record<Role, string>> = {
  engineer: 'I have you. Pulling you back to safe plating. Do not argue, I already welded the decision.',
  scout: 'Got you, got you! Back to the last safe deck. Hold on to my fin!',
  scientist: 'Vitals low. Retreating to a safer platform. Please stop doing that to my heart sensor.',
  military: 'Specialist down. Extracting. Nobody gets left in the clouds. Not on my watch.',
};
