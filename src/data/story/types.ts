// Authored-beat format for SIGNALFALL. Pure data + pure helpers: no engine, DOM or three imports.
// See README.md in this folder for the full format and how scene agents play a beat.

import type { Role } from '../../contracts/state';

/** Every speaker id the game layer registers (mirrors src/game/cast.ts; tests cross-check the two). */
export const SPEAKER_IDS = [
  'castell', 'kade', 'moreno', 'okafor', 'wren', 'strand', 'juno', 'dana', 'teo', 'pip', 'lin', 'sato', 'gizmo',
  'brandt', 'tamsin', 'cora', 'warden', 'comms', 'guard', 'crew', 'officer', 'player', 'robot', 'partner', 'partner_robot',
] as const;
export type SpeakerId = (typeof SPEAKER_IDS)[number];

/** Optional delivery hint (portrait expression, blip pitch, typewriter speed). Scenes may ignore it. */
export type Mood =
  | 'neutral' | 'happy' | 'sad' | 'worried' | 'angry' | 'excited' | 'dry' | 'scared' | 'proud' | 'whisper' | 'static';

/** One spoken line (one say() call). `t` as an array means several pages of the same speaker. */
export interface Line {
  /** Registered speaker id, or null for narration (no name tag, no portrait). */
  s: SpeakerId | null;
  t: string | string[];
  mood?: Mood;
  /** Display-name override for people without a registered id (a lighthouse keeper, a colonist, Biscuit). */
  name?: string;
}

/** A branch point: the scene calls choose(prompt, choice, { speaker }) and plays branches[index]. */
export interface ChoiceNode {
  choice: string[];
  branches: Beat[];
  prompt?: string;
  speaker?: SpeakerId;
  /** If set, the scene may record the picked index under this key (flag name). */
  key?: string;
}

/** A non-spoken instruction for the scene: sound, camera, music, a pause. Unknown cues are ignored. */
export interface CueNode {
  cue: string;
  arg?: string | number;
}

export type BeatItem = Line | ChoiceNode | CueNode;
export type Beat = BeatItem[];

export function isChoice(n: BeatItem): n is ChoiceNode {
  return 'choice' in n;
}
export function isCue(n: BeatItem): n is CueNode {
  return 'cue' in n;
}
export function isLine(n: BeatItem): n is Line {
  return 's' in n;
}

/** Line builder: L('kade', 'Hello.'), L('crew', ['Page one.', 'Page two.'], 'dry'). */
export function L(s: SpeakerId | null, t: string | string[], mood?: Mood, name?: string): Line {
  const pages = paginate(t);
  const line: Line = { s, t: Array.isArray(t) || pages.length > 1 ? pages : (pages[0] ?? t) };
  if (mood) line.mood = mood;
  if (name) line.name = name;
  return line;
}
/** Narration line (no speaker). */
export function N(t: string | string[]): Line {
  const pages = paginate(t);
  return { s: null, t: Array.isArray(t) || pages.length > 1 ? pages : (pages[0] ?? t) };
}
/** Cue builder. */
export function C(cue: string, arg?: string | number): CueNode {
  return arg === undefined ? { cue } : { cue, arg };
}
/** Choice builder: pairs each option with its branch. */
export function ask(
  prompt: string | undefined, speaker: SpeakerId | undefined, options: [string, Beat][], key?: string,
): ChoiceNode {
  const node: ChoiceNode = { choice: options.map((o) => o[0]), branches: options.map((o) => o[1]) };
  if (prompt) node.prompt = prompt;
  if (speaker) node.speaker = speaker;
  if (key) node.key = key;
  return node;
}

// ───────────────────────────── Playing a beat ─────────────────────────────

export interface BeatIO<Y = unknown> {
  /** Usually: (l) => say(l.s, l.t). Build an inline speaker when l.name is set. */
  say(line: Line): Generator<Y, void, unknown>;
  /** Usually: (p, o, opts) => choose(p, o, opts). Returns the chosen index. */
  choose(prompt: string | null, options: string[], opts: { speaker?: SpeakerId }): Generator<Y, number, unknown>;
  /** Optional: handle cues ('pause', 'sfx', 'music', ...). May return a generator to wait on. */
  cue?(name: string, arg?: string | number): Generator<Y, void, unknown> | void;
  /** Optional: called when a ChoiceNode with a `key` resolves. */
  onChoice?(key: string, index: number): void;
}

/** Play a beat through scene-provided say()/choose(). Out-of-range choices fall back to the last branch. */
export function* runBeat<Y>(beat: Beat, io: BeatIO<Y>): Generator<Y, void, unknown> {
  for (const node of beat) {
    if (isChoice(node)) {
      const i = yield* io.choose(node.prompt ?? null, node.choice, { speaker: node.speaker });
      const idx = Math.max(0, Math.min(node.branches.length - 1, i | 0));
      if (node.key && io.onChoice) io.onChoice(node.key, idx);
      const branch = node.branches[idx];
      if (branch) yield* runBeat(branch, io);
    } else if (isCue(node)) {
      if (io.cue) {
        const r = io.cue(node.cue, node.arg);
        if (r) yield* r;
      }
    } else {
      yield* io.say(node);
    }
  }
}

// ───────────────────────────── Text helpers (also used by tests) ─────────────────────────────

/** Width of the dialogue box in characters (approximate; the body font is variable-width). */
export const BOX_CHARS = 52;
/** Lines per page we author for (the box shows 3; we stay at 2 so pages never overflow). */
export const BOX_LINES = 2;
/** Worst-case substitution lengths used when measuring. */
export const SUBST_LEN = { player: 12, robot: 12, partner: 6, partner_robot: 12 } as const;

/** Remove markup tags and substitute worst-case placeholders so length can be measured. */
export function plainText(s: string): string {
  return s
    .replace(/\{c:[^}]*\}|\{\/c\}|\{wave\}|\{\/wave\}|\{shake\}|\{\/shake\}|\{p\}/g, '')
    .replace(/\{player\}/g, 'P'.repeat(SUBST_LEN.player))
    .replace(/\{robot\}/g, 'R'.repeat(SUBST_LEN.robot))
    .replace(/\{partner\}/g, 'J'.repeat(SUBST_LEN.partner));
}

/** Greedy word-wrap line count at `width` characters (words longer than width count as extra lines). */
export function wrapLineCount(s: string, width = BOX_CHARS): number {
  const words = plainText(s).split(/\s+/).filter(Boolean);
  let lines = 1;
  let cur = 0;
  for (const w of words) {
    const len = w.length;
    if (cur === 0) cur = len;
    else if (cur + 1 + len <= width) cur += 1 + len;
    else {
      lines++;
      cur = len;
    }
    while (cur > width) {
      lines++;
      cur -= width;
    }
  }
  return lines;
}

/**
 * Split text into dialogue pages that each fit BOX_LINES lines of BOX_CHARS characters. Splits at sentence ends first
 * (never inside a {c:...} span), then at words. Text that already fits is returned unchanged. L() and N() apply this
 * automatically, so authors write natural prose and the page breaks land where a reader would pause.
 */
export function paginate(t: string | string[]): string[] {
  const input = Array.isArray(t) ? t : [t];
  const out: string[] = [];
  for (const p of input) out.push(...splitOne(p));
  return out;
}

function balanced(s: string): boolean {
  return (s.match(/\{c:/g) ?? []).length === (s.match(/\{\/c\}/g) ?? []).length;
}

function splitOne(s: string): string[] {
  if (wrapLineCount(s, BOX_CHARS) <= BOX_LINES) return [s];
  // sentences, with unbalanced colour spans glued to the next piece
  const raw = s.split(/(?<=[.!?])\s+/);
  const sentences: string[] = [];
  let carry = '';
  for (const piece of raw) {
    const joined = carry ? `${carry} ${piece}` : piece;
    if (balanced(joined)) {
      sentences.push(joined);
      carry = '';
    } else carry = joined;
  }
  if (carry) sentences.push(carry);
  const pages: string[] = [];
  let cur = '';
  const flush = (): void => {
    if (cur) pages.push(cur);
    cur = '';
  };
  for (const sent of sentences) {
    const cand = cur ? `${cur} ${sent}` : sent;
    if (wrapLineCount(cand, BOX_CHARS) <= BOX_LINES) {
      cur = cand;
      continue;
    }
    flush();
    if (wrapLineCount(sent, BOX_CHARS) <= BOX_LINES) {
      cur = sent;
      continue;
    }
    // one very long sentence: break at words
    let chunk = '';
    for (const w of sent.split(' ')) {
      const c2 = chunk ? `${chunk} ${w}` : w;
      if (wrapLineCount(c2, BOX_CHARS) <= BOX_LINES || !chunk) chunk = c2;
      else {
        pages.push(chunk);
        chunk = w;
      }
    }
    cur = chunk;
  }
  flush();
  return pages;
}

/** The pages of a line (always an array). */
export function pagesOf(t: string | string[]): string[] {
  return Array.isArray(t) ? t : [t];
}

/** Every Line in a beat, recursing into choice branches. */
export function beatLines(beat: Beat): Line[] {
  const out: Line[] = [];
  for (const n of beat) {
    if (isLine(n)) out.push(n);
    else if (isChoice(n)) for (const b of n.branches) out.push(...beatLines(b));
  }
  return out;
}

/** Every choice node in a beat (recursive). */
export function beatChoices(beat: Beat): ChoiceNode[] {
  const out: ChoiceNode[] = [];
  for (const n of beat) {
    if (isChoice(n)) {
      out.push(n);
      for (const b of n.branches) out.push(...beatChoices(b));
    }
  }
  return out;
}

/** Longest straight-line run of say() calls in a beat (a quick pacing check). */
export function beatLength(beat: Beat): number {
  return beatLines(beat).length;
}

/** Per-role content helper: `{ engineer: ..., scout: ..., scientist: ..., military: ... }`. */
export type ByRole<T> = Readonly<Record<Role, T>>;
