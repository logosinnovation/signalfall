// Compact music notation and the compiler that turns a TrackDef into per-step events.
//
// MELODY TOKENS (one phrase = whitespace separated tokens, bars are 16 steps = sixteenth notes):
//   [acc]degree[octave marks]duration[.][!]      e.g.  5e  1'e  b3'q.  4,h!
//   acc: b or #   degree: 1-7 (scale degree of the track's mode)   marks: ' up an octave, , down
//   duration: w=16 h=8 q=4 e=2 s=1 steps, a trailing dot adds half, ! accents
//   rests: rq  re  rh. ...      '|' is ignored (visual bar lines)
// PHRASE REFERENCES in a section layer:  name  name@2 (diatonic shift)  name+ / name- (octave)  name/2 (first 2 bars)
//   '.' = one bar of rest, '.3' = three bars of rest
// CHORDS: "<semitones above tonic><quality>[:beats]"   e.g.  0M7  9m7  7sus4:2   (default 4 beats = 1 bar)
//   qualities: M m M7 m7 d7 sus2 sus4 dim dim7 m7b5 m9 M9 d9 add9 madd9 pw aug m6 M6 sus4d7
// BASS TOKENS: R root, O octave, F fifth, L fifth below, T third, S seventh, D root an octave down; durations as above
// ARP: index patterns over chord tones ("0 1 2 3 ..."), '.' = rest

import { toRange } from './util';
import type { DrumId } from './instruments';
import type { MusicId } from '../contracts/audio';

export type LayerId = 'lead' | 'harm' | 'pad' | 'bass' | 'drive' | 'arp' | 'drums' | 'perc' | 'fx';
export const LAYERS: readonly LayerId[] = ['lead', 'harm', 'pad', 'bass', 'drive', 'arp', 'drums', 'perc', 'fx'];

export type ModeName = 'major' | 'minor' | 'dorian' | 'phrygian' | 'lydian' | 'mixolydian' | 'harmMinor' | 'phrygDom' | 'lydDom' | 'locrian' | 'wholeTone';
export const MODES: Record<ModeName, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  harmMinor: [0, 2, 3, 5, 7, 8, 11],
  phrygDom: [0, 1, 4, 5, 7, 8, 10],
  lydDom: [0, 2, 4, 6, 7, 9, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
  wholeTone: [0, 2, 4, 6, 8, 10, 11],
};

export interface LayerMix {
  g?: number;
  rev?: number;
  del?: number;
}

export interface SectionDef {
  chords: string;
  rep?: number;
  lead?: string;
  harm?: string;
  fx?: string;
  pad?: string;
  bass?: string;
  drive?: string;
  arp?: string;
  drums?: string;
  inst?: Partial<Record<LayerId, string>>;
  /** Drum fill every n bars (default 4); 0 disables. */
  fill?: number;
  crash?: boolean;
}

export interface TrackDef {
  id: MusicId;
  bpm: number;
  /** Tonic as a midi note. */
  key: number;
  mode: ModeName;
  swing?: number;
  inst: Partial<Record<LayerId, string>>;
  /** Semitone shift per melodic layer. */
  shift?: Partial<Record<LayerId, number>>;
  mix?: Partial<Record<LayerId, LayerMix>>;
  /** [fromIntensity, toIntensity] over which a layer fades in (or out, if reversed). Absent = always on. */
  tiers?: Partial<Record<LayerId, [number, number]>>;
  phrases: Record<string, string>;
  sections: Record<string, SectionDef>;
  form: string[];
  loopFrom: number;
  seed?: number;
}

export interface Ev {
  layer: LayerId;
  inst: string;
  steps: number;
  vel: number;
  notes: number[];
  gate: number;
  drum?: DrumId;
  /** pad attack override, in seconds */
  att?: number;
}

export interface CSection {
  name: string;
  steps: number;
  bars: number;
  ev: (Ev[] | undefined)[];
  /** chord sounding at each step (analysis / tools) */
  chordAt: Chord[];
}

export interface Compiled {
  sections: Map<string, CSection>;
}

// ---------------------------------------------------------------- tables

const QUAL: Record<string, number[]> = {
  M: [0, 4, 7],
  m: [0, 3, 7],
  M7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  d7: [0, 4, 7, 10],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  sus4d7: [0, 5, 7, 10],
  dim: [0, 3, 6],
  dim7: [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10],
  m9: [0, 3, 7, 10, 14],
  M9: [0, 4, 7, 11, 14],
  d9: [0, 4, 7, 10, 14],
  add9: [0, 4, 7, 14],
  madd9: [0, 3, 7, 14],
  pw: [0, 7, 12],
  aug: [0, 4, 8],
  m6: [0, 3, 7, 9],
  M6: [0, 4, 7, 9],
};

const DUR: Record<string, number> = { w: 16, h: 8, q: 4, e: 2, s: 1 };

const BASS_LIB: Record<string, string> = {
  root4: 'Rq Rq Rq Rq',
  root8: 'Re Re Re Re Re Re Re Re',
  offbeat: 're Re re Re re Re re Re',
  oct8: 'Re Oe Re Oe Re Oe Re Oe',
  pump: 'Re Re Oe Re Re Re Oe Re',
  gallop: 'Re Rs Rs Re Rs Rs Re Rs Rs Re Rs Rs',
  walk: 'Rq Tq Fq Tq',
  walk2: 'Rq Fq Oq Fq',
  synco: 'Re rs Rs re Re Re rs Rs Oe Fe',
  half: 'Rh Rh',
  tresillo: 'Rq. Rq. Rq',
  march: 'Re re Re re Re re Re re',
  ostinato: 'Rs Rs Os Rs Rs Rs Os Rs Rs Rs Os Rs Rs Rs Os Rs',
  drive: 'Rs Rs Os Rs Rs Os Rs Rs Rs Rs Os Rs Rs Os Fs Rs',
  arpb: 'Re Fe Oe Fe Re Fe Oe Fe',
  bossa: 'Rq. Fe Oq Fq',
  funk: 'Rs rs Rs Rs rs Os rs Rs Re Rs rs Fs Rs Os rs',
  pulse4: 'Rq re Re Rq re Re',
  slow: 'Rh. re Re',
  heartbeat: 'Rq re Re rq Re Re',
  root16: 'Rs Rs Rs Rs Rs Rs Rs Rs Rs Rs Rs Rs Rs Rs Rs Rs',
  hold: 'hold',
};

const ARP_LIB: Record<string, string> = {
  up: '0 1 2 3 0 1 2 3 0 1 2 3 0 1 2 3',
  updown: '0 1 2 3 4 3 2 1 0 1 2 3 4 3 2 1',
  broken: '0 2 1 3 0 2 1 3 0 2 1 3 0 2 1 3',
  sparkle: '0 . 2 . 4 . 2 . 3 . 5 . 3 . 1 .',
  gallop: '0 . 0 0 2 . 2 2 1 . 1 1 3 . 3 3',
  smooth: '0 1 2 1 2 3 2 3 4 3 2 1 2 1 0 1',
  repeat: '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0',
  octave: '0 0 3 0 0 0 3 0 0 0 3 0 0 0 3 0',
  cascade: '5 4 3 2 1 0 . . 5 4 3 2 1 0 . .',
  shimmer: '4 2 3 1 2 0 1 -1 4 2 3 1 2 0 1 -1',
  lilt: '0 . 1 2 . 1 2 . 0 . 1 2 . 1 2 .',
};

interface DrumStyle {
  rows: Partial<Record<'k' | 's' | 'c' | 'h' | 'o' | 't' | 'u' | 'r' | 'g', string>>;
  fill: 'tom' | 'snare' | 'none';
}

const DRUM_LIB: Record<string, DrumStyle> = {
  soft: { rows: { k: '8.......6.......', r: '........6.......', h: '5.3.5.3.5.3.5.3.' }, fill: 'none' },
  half: { rows: { k: '9.......9..5....', s: '........9.......', h: '6.6.6.6.6.6.6.6.' }, fill: 'tom' },
  backbeat: { rows: { k: '9.....5.9.5.....', s: '....9.......9...', h: '7.5.7.5.7.5.7.5.' }, fill: 'tom' },
  bounce: { rows: { k: '9.....6.9.....6.', s: '....9.......9..5', h: '5.7.5.7.5.7.5.7.', r: '..4...4...4...4.' }, fill: 'snare' },
  four: { rows: { k: '9...9...9...9...', c: '....8.......8...', h: '..7...7...7...7.', o: '..............5.' }, fill: 'tom' },
  funk: { rows: { k: '9.....5...9.5...', s: '....9..4.4..9..5', h: '7577757577757575' }, fill: 'snare' },
  groove: { rows: { k: '9...5..6..9.....', s: '....9.......9...', h: '6.5.6.5.6.5.6.5.', g: '.3.3.3.3.3.3.3.3' }, fill: 'tom' },
  march: { rows: { k: '9.......9.......', s: '6.5.6.5.6.5.6.9.', r: '....4.......4...' }, fill: 'snare' },
  marchslow: { rows: { k: '9...............', s: '....5.......6...', t: '..........6.....' }, fill: 'snare' },
  drive: { rows: { k: '9..59..59..59.59', s: '....9.......9...', h: '8545854585458545' }, fill: 'snare' },
  rush: { rows: { k: '9.5.9.5.9.5.9.5.', s: '....9.......9...', c: '..............7.', h: '8.6.8.6.8.6.8.6.' }, fill: 'snare' },
  tribal: { rows: { k: '9..5..9...9.....', t: '......5...5..6..', u: '.........5..7...', h: '5.3.5.3.5.3.5.3.' }, fill: 'tom' },
  heat: { rows: { k: '9.......9.5.....', u: '......6.........', c: '........7.......', h: '4.3.4.3.4.3.4.3.', g: '.3.3.3.3.3.3.3.3' }, fill: 'tom' },
  ship: { rows: { k: '8.......8.......', r: '....5.......5...', h: '4.3.4.3.4.3.4.3.', g: '.2.2.2.2.2.2.2.2' }, fill: 'none' },
  shuffle: { rows: { k: '9.....5.....9...', s: '....9.......9...', h: '6.5.6.5.6.5.6.5.', r: '......3.....3...' }, fill: 'tom' },
  pulse: { rows: { k: '9...9...9...9...', h: '..5...5...5...5.' }, fill: 'none' },
  epic: { rows: { k: '9.......9.9.....', u: '....8.......8...', t: '..6.............', c: '....6.......6...', h: '5.5.5.5.5.5.5.5.' }, fill: 'tom' },
  timp: { rows: { u: '9.......7.......', t: '........7.5.....' }, fill: 'tom' },
  taiko: { rows: { u: '9.......9.......', t: '....5...5...7.5.', k: '9.......9.......' }, fill: 'tom' },
  urgent: { rows: { k: '9.9.9.9.9.9.9.9.', s: '....9.......9...', h: '5555555555555555', r: '..6...6...6...6.' }, fill: 'snare' },
  none: { rows: {}, fill: 'none' },
};

const PAD_STYLES = new Set(['hold', 'swell', 'off', 'pulse', 'stab', 'push']);

// ---------------------------------------------------------------- parsing

interface PNote {
  step: number;
  dur: number;
  idx: number; // diatonic index, 0 = tonic of octave 0
  acc: number;
  ac: boolean;
}
interface Phrase {
  notes: PNote[];
  steps: number;
}

const NOTE_RE = /^([b#]?)([1-7])([',]*)([whqes])(\.?)(!?)$/;
const REST_RE = /^r([whqes])(\.?)$/;

function durOf(letter: string, dot: string): number {
  const base = DUR[letter] ?? 4;
  return dot ? base * 1.5 : base;
}

function parsePhrase(text: string, where: string, issues: string[], ref?: (tok: string) => Phrase | null): Phrase {
  const notes: PNote[] = [];
  let step = 0;
  for (const tok of text.split(/\s+/)) {
    if (!tok || tok === '|') continue;
    const m = NOTE_RE.exec(tok);
    if (m) {
      const oct = (m[3].match(/'/g)?.length ?? 0) - (m[3].match(/,/g)?.length ?? 0);
      const d = durOf(m[4], m[5]);
      notes.push({ step, dur: d, idx: Number(m[2]) - 1 + oct * 7, acc: m[1] === 'b' ? -1 : m[1] === '#' ? 1 : 0, ac: m[6] === '!' });
      step += d;
      continue;
    }
    const r = REST_RE.exec(tok);
    if (r) {
      step += durOf(r[1], r[2]);
      continue;
    }
    // a nested reference to another phrase of the same track, e.g. "call@2"
    const sub = ref ? ref(tok) : null;
    if (sub) {
      for (const n of sub.notes) notes.push({ ...n, step: step + n.step });
      step += sub.steps;
      continue;
    }
    issues.push(`bad melody token "${tok}" in ${where}`);
  }
  return { notes, steps: step };
}

function scaleMidi(mode: number[], key: number, idx: number, acc: number): number {
  const oct = Math.floor(idx / 7);
  const deg = ((idx % 7) + 7) % 7;
  return key + oct * 12 + mode[deg] + acc;
}

export interface Chord {
  root: number;
  ints: number[];
  start: number;
  steps: number;
}

function parseChords(str: string, rep: number, where: string, issues: string[]): Chord[] {
  const one: { root: number; ints: number[]; steps: number }[] = [];
  for (const tok of str.split(/\s+/)) {
    if (!tok || tok === '|') continue;
    const m = /^(-?\d+)([A-Za-z][A-Za-z0-9]*)?(?::(\d+))?$/.exec(tok);
    if (!m) {
      issues.push(`bad chord "${tok}" in ${where}`);
      continue;
    }
    const q = m[2] ?? 'M';
    const ints = QUAL[q];
    if (!ints) {
      issues.push(`unknown chord quality "${q}" in ${where}`);
      continue;
    }
    one.push({ root: Number(m[1]), ints, steps: (m[3] ? Number(m[3]) : 4) * 4 });
  }
  const out: Chord[] = [];
  let at = 0;
  for (let r = 0; r < Math.max(1, rep); r++) {
    for (const c of one) {
      out.push({ root: c.root, ints: c.ints, start: at, steps: c.steps });
      at += c.steps;
    }
  }
  return out;
}

// ---------------------------------------------------------------- compile

const LAYER_GATE: Record<LayerId, number> = { lead: 0.94, harm: 0.92, pad: 1, bass: 0.9, drive: 0.85, arp: 0.7, drums: 1, perc: 1, fx: 0.96 };

function push(ev: (Ev[] | undefined)[], step: number, e: Ev): void {
  if (step < 0 || step >= ev.length) return;
  const a = ev[step];
  if (a) a.push(e);
  else ev[step] = [e];
}

function applyRef(ph: Phrase, ref: string, issues: string[], where: string): Phrase {
  // ref already resolved by name; apply transforms
  const re = /([@/])(-?\d+)|([+-])/g;
  let shift = 0;
  let oct = 0;
  let bars = Infinity;
  let m: RegExpExecArray | null;
  while ((m = re.exec(ref)) !== null) {
    if (m[1] === '@') shift += Number(m[2]);
    else if (m[1] === '/') bars = Number(m[2]);
    else if (m[3] === '+') oct++;
    else if (m[3] === '-') oct--;
    else issues.push(`bad phrase suffix in ${where}`);
  }
  if (shift === 0 && oct === 0 && !Number.isFinite(bars)) return ph;
  const limit = Number.isFinite(bars) ? bars * 16 : Infinity;
  return {
    steps: Number.isFinite(bars) ? Math.min(ph.steps, bars * 16) : ph.steps,
    notes: ph.notes.filter((n) => n.step < limit).map((n) => ({ ...n, idx: n.idx + shift + oct * 7 })),
  };
}

function splitRef(token: string): { name: string; suffix: string } {
  const m = /^([A-Za-z][A-Za-z0-9]*)(.*)$/.exec(token);
  return m ? { name: m[1], suffix: m[2] } : { name: token, suffix: '' };
}

export function compileTrack(def: TrackDef, issues: string[] = []): Compiled {
  const modeInts = MODES[def.mode];
  const phraseCache = new Map<string, Phrase>();
  const resolving = new Set<string>();
  const getPhrase = (name: string): Phrase | null => {
    let p = phraseCache.get(name);
    if (!p) {
      const text = def.phrases[name];
      if (text === undefined) {
        issues.push(`${def.id}: unknown phrase "${name}"`);
        return null;
      }
      if (resolving.has(name)) {
        issues.push(`${def.id}: phrase "${name}" refers to itself`);
        return null;
      }
      resolving.add(name);
      const nested = (tok: string): Phrase | null => {
        const { name: pn, suffix } = splitRef(tok);
        if (def.phrases[pn] === undefined) return null;
        const base = getPhrase(pn);
        return base ? applyRef(base, suffix, issues, `${def.id}.${name}`) : null;
      };
      p = parsePhrase(text, `${def.id}.${name}`, issues, nested);
      resolving.delete(name);
      if (p.steps % 16 !== 0) issues.push(`${def.id}: phrase "${name}" is ${p.steps} steps (not whole bars)`);
      phraseCache.set(name, p);
    }
    return p;
  };

  const out: Compiled = { sections: new Map() };
  for (const name of new Set(def.form)) {
    const sd = def.sections[name];
    if (!sd) {
      issues.push(`${def.id}: form uses unknown section "${name}"`);
      continue;
    }
    const where = `${def.id}.${name}`;
    const chords = parseChords(sd.chords, sd.rep ?? 1, where, issues);
    const steps = chords.length ? chords[chords.length - 1].start + chords[chords.length - 1].steps : 0;
    if (steps % 16 !== 0) issues.push(`${where}: chords total ${steps} steps (not whole bars)`);
    const ev: (Ev[] | undefined)[] = new Array(steps);
    const chordAt: Chord[] = new Array(steps);
    for (const c of chords) for (let s = c.start; s < c.start + c.steps; s++) chordAt[s] = c;
    const instFor = (l: LayerId): string | undefined => sd.inst?.[l] ?? def.inst[l];
    const shiftOf = (l: LayerId): number => def.shift?.[l] ?? 0;

    // ---- melodic layers
    const melody = (layer: LayerId, text: string | undefined): void => {
      if (!text) return;
      const inst = instFor(layer);
      if (!inst) {
        issues.push(`${where}: layer ${layer} has no instrument`);
        return;
      }
      let cursor = 0;
      let guard = 0;
      const toks = text.split(/\s+/).filter((t) => t && t !== '|');
      if (!toks.length) return;
      let firstPass = 0;
      for (const tok of toks) {
        if (tok[0] === '.') firstPass += (tok.length > 1 ? Number(tok.slice(1)) : 1) * 16;
        else {
          const sp = splitRef(tok);
          const bp = getPhrase(sp.name);
          if (bp) firstPass += applyRef(bp, sp.suffix, [], where).steps;
        }
      }
      if (firstPass !== steps) issues.push(`${where}: ${layer} covers ${firstPass / 16} bars but the section is ${steps / 16}`);
      while (cursor < steps && guard++ < 200) {
        for (const tok of toks) {
          if (cursor >= steps) break;
          if (tok[0] === '.') {
            cursor += (tok.length > 1 ? Number(tok.slice(1)) : 1) * 16;
            continue;
          }
          const { name: pn, suffix } = splitRef(tok);
          const base = getPhrase(pn);
          if (!base) continue;
          const ph = applyRef(base, suffix, issues, `${where}.${layer}`);
          for (const n of ph.notes) {
            push(ev, cursor + n.step, {
              layer,
              inst,
              steps: n.dur,
              vel: n.ac ? 1 : 0.82,
              notes: [scaleMidi(modeInts, def.key + shiftOf(layer), n.idx, n.acc)],
              gate: LAYER_GATE[layer],
            });
          }
          cursor += ph.steps;
        }
        if (toks.every((t) => t[0] !== '.' && (getPhrase(splitRef(t).name)?.steps ?? 0) === 0)) break;
      }
    };
    melody('lead', sd.lead);
    melody('harm', sd.harm);
    melody('fx', sd.fx);

    // ---- pad
    if (sd.pad && instFor('pad')) {
      const style = sd.pad;
      if (!PAD_STYLES.has(style)) issues.push(`${where}: unknown pad style "${style}"`);
      const inst = instFor('pad') as string;
      const voicing = (c: Chord): number[] => {
        const base = toRange(def.key + c.root, 48) + shiftOf('pad');
        return c.ints.map((i) => base + i);
      };
      if (style === 'hold' || style === 'swell') {
        for (const c of chords) {
          push(ev, c.start, { layer: 'pad', inst, steps: c.steps, vel: 0.8, notes: voicing(c), gate: 1, att: style === 'swell' ? 0.9 : undefined });
        }
      } else {
        const pats: Record<string, { at: number[]; len: number }> = {
          off: { at: [2, 6, 10, 14], len: 2 },
          pulse: { at: [0, 2, 4, 6, 8, 10, 12, 14], len: 2 },
          stab: { at: [0, 6, 10], len: 2 },
          push: { at: [0, 3, 6, 10, 12], len: 2 },
        };
        const pt = pats[style] ?? pats.off;
        for (let s = 0; s < steps; s++) {
          if (!pt.at.includes(s % 16)) continue;
          const c = chordAt[s];
          if (c) push(ev, s, { layer: 'pad', inst, steps: pt.len, vel: 0.7, notes: voicing(c), gate: 0.7, att: 0.01 });
        }
      }
    }

    // ---- bass / drive
    const bassLayer = (layer: 'bass' | 'drive', spec: string | undefined): void => {
      if (!spec) return;
      const inst = instFor(layer);
      if (!inst) {
        issues.push(`${where}: layer ${layer} has no instrument`);
        return;
      }
      const text = BASS_LIB[spec] ?? spec;
      const rootNote = (c: Chord): number => toRange(def.key + c.root, 31) + shiftOf(layer);
      if (text === 'hold') {
        for (const c of chords) push(ev, c.start, { layer, inst, steps: c.steps, vel: 0.85, notes: [rootNote(c)], gate: 1 });
        return;
      }
      // parse the one/two bar pattern
      const pat: { at: number; dur: number; role: string; ac: boolean }[] = [];
      let at = 0;
      for (const tok of text.split(/\s+/)) {
        if (!tok) continue;
        const m = /^([ROFLTSD])([whqes])(\.?)(!?)$/.exec(tok);
        if (m) {
          const d = durOf(m[2], m[3]);
          pat.push({ at, dur: d, role: m[1], ac: m[4] === '!' });
          at += d;
          continue;
        }
        const r = REST_RE.exec(tok);
        if (r) {
          at += durOf(r[1], r[2]);
          continue;
        }
        issues.push(`${where}: bad bass token "${tok}" (${spec})`);
      }
      if (at % 16 !== 0) issues.push(`${where}: bass pattern "${spec}" is ${at} steps`);
      const period = Math.max(16, at);
      for (let base = 0; base < steps; base += period) {
        for (const p of pat) {
          const s = base + p.at;
          if (s >= steps) continue;
          const c = chordAt[s];
          if (!c) continue;
          const r = rootNote(c);
          let n = r;
          switch (p.role) {
            case 'O': n = r + 12; break;
            case 'F': n = r + (c.ints[2] ?? 7); break;
            case 'L': n = r + (c.ints[2] ?? 7) - 12; break;
            case 'T': n = r + (c.ints[1] ?? 4); break;
            case 'S': n = r + (c.ints[3] ?? 10); break;
            case 'D': n = r - 12; break;
          }
          while (n < 24) n += 12;
          push(ev, s, { layer, inst, steps: p.dur, vel: p.ac ? 1 : 0.85, notes: [n], gate: LAYER_GATE[layer] });
        }
      }
    };
    bassLayer('bass', sd.bass);
    bassLayer('drive', sd.drive);

    // ---- arpeggio
    if (sd.arp && instFor('arp')) {
      const [nm, rs, os] = sd.arp.split(':');
      const rate = rs ? Math.max(1, Number(rs)) : 1;
      const octs = os ? Number(os) : 0;
      const patText = ARP_LIB[nm] ?? nm;
      const pat = patText.split(/\s+/).filter(Boolean);
      const inst = instFor('arp') as string;
      if (!ARP_LIB[nm] && !/^[-\d.\s]+$/.test(nm)) issues.push(`${where}: unknown arp "${nm}"`);
      for (let s = 0; s < steps; s += rate) {
        const tok = pat[Math.floor((s % 16) / rate) % pat.length];
        if (tok === undefined || tok === '.') continue;
        const c = chordAt[s];
        if (!c) continue;
        const idx = Number(tok);
        if (!Number.isFinite(idx)) continue;
        const base = toRange(def.key + c.root, 60) + shiftOf('arp') + octs * 12;
        const n = c.ints.length;
        const oct = Math.floor(idx / n);
        const tone = ((idx % n) + n) % n;
        push(ev, s, { layer: 'arp', inst, steps: rate, vel: (s % 4 === 0 ? 0.9 : 0.7) * (rate > 1 ? 1 : 0.9), notes: [base + c.ints[tone] + oct * 12], gate: LAYER_GATE.arp });
      }
    }

    // ---- drums
    if (sd.drums) {
      const style = DRUM_LIB[sd.drums];
      if (!style) {
        issues.push(`${where}: unknown drum style "${sd.drums}"`);
      } else {
        const fillEvery = sd.fill ?? 4;
        const bars = steps / 16;
        const rowMap: Record<string, { drum: DrumId; layer: LayerId }> = {
          k: { drum: 'kick', layer: 'drums' },
          s: { drum: 'snare', layer: 'drums' },
          c: { drum: 'clap', layer: 'drums' },
          h: { drum: 'hat', layer: 'perc' },
          o: { drum: 'ohat', layer: 'perc' },
          t: { drum: 'tom', layer: 'drums' },
          u: { drum: 'tomlo', layer: 'drums' },
          r: { drum: 'rim', layer: 'perc' },
          g: { drum: 'shaker', layer: 'perc' },
        };
        const add = (step: number, drumId: DrumId, layer: LayerId, v: number): void =>
          push(ev, step, { layer, inst: 'drum', steps: 1, vel: v, notes: [], gate: 1, drum: drumId });
        for (let b = 0; b < bars; b++) {
          const isFill = fillEvery > 0 && style.fill !== 'none' && (b + 1) % fillEvery === 0;
          for (const key of Object.keys(style.rows)) {
            const row = (style.rows as Record<string, string>)[key];
            const rm = rowMap[key];
            const bar = row.length >= 32 ? row.slice((b % 2) * 16, (b % 2) * 16 + 16) : row;
            for (let i = 0; i < 16; i++) {
              const ch = bar[i];
              if (!ch || ch === '.') continue;
              if (isFill && i >= (style.fill === 'snare' ? 8 : 12) && (key === 'k' || key === 's' || key === 'c')) continue;
              add(b * 16 + i, rm.drum, rm.layer, Number(ch) / 9);
            }
          }
          if (isFill) {
            if (style.fill === 'tom') {
              add(b * 16 + 12, 'tom', 'drums', 0.7);
              add(b * 16 + 13, 'tom', 'drums', 0.75);
              add(b * 16 + 14, 'tomlo', 'drums', 0.85);
              add(b * 16 + 15, 'tomlo', 'drums', 0.95);
            } else if (style.fill === 'snare') {
              const v = [0.35, 0.4, 0.5, 0.55, 0.65, 0.75, 0.85, 1];
              for (let i = 0; i < 8; i++) add(b * 16 + 8 + i, 'snare', 'drums', v[i]);
            }
            if (b + 1 < bars) add((b + 1) * 16, 'crash', 'drums', 0.7);
          }
        }
        if (sd.crash) add(0, 'crash', 'drums', 0.85);
      }
    }

    out.sections.set(name, { name, steps, bars: steps / 16, ev, chordAt });
  }
  return out;
}

export function secondsOf(def: TrackDef, comp: Compiled, from: number, to: number): number {
  let steps = 0;
  for (let i = from; i < to; i++) steps += comp.sections.get(def.form[i])?.steps ?? 0;
  return steps * (60 / def.bpm / 4);
}
