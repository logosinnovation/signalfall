// Short stingers. Music ducks under them (Graph.duckMusic) while they play.
// Notes are [beat, instrument, midi | midis, durationBeats, velocity?]. Instrument 'd:kick' etc. play drums.

import type { Graph } from './graph';
import type { JingleId } from '../contracts/audio';
import { drum, parseInst, playNote } from './instruments';
import type { DrumId } from './instruments';
import { N, Shot, T } from './synth';
import { clamp } from './util';

type JN = [number, string, number | number[], number, number?];

interface JDef {
  bpm: number;
  notes: JN[];
  /** seconds of music duck */
  len: number;
  duck: number;
  /** extra custom voices */
  extra?: (s: Shot) => void;
}

const J: Record<JingleId, JDef> = {
  role_locked: {
    bpm: 150,
    len: 2.3,
    duck: 0.22,
    notes: [
      [0, 'brass', [62, 66, 69], 0.5, 0.9],
      [0.5, 'brass', [67, 71, 74], 0.5, 0.9],
      [1, 'brass', [69, 73, 76], 0.5, 0.95],
      [1.5, 'brass', [74, 78, 81], 2.2, 1],
      [1.5, 'tri', 38, 2.2, 1],
      [1.5, 'd:crash', 0, 1, 0.8],
      [1.5, 'd:kick', 0, 1, 1],
      [0, 'd:kick', 0, 1, 0.8],
      [0.5, 'd:kick', 0, 1, 0.7],
      [1, 'd:snare', 0, 1, 0.9],
      [2.5, 'bell', 98, 1, 0.8],
      [2.75, 'bell', 102, 1, 0.7],
      [3, 'bell', 105, 1, 0.7],
    ],
  },
  item_get: {
    bpm: 180,
    len: 1.2,
    duck: 0.35,
    notes: [
      [0, 'pulse:0.25', 72, 0.25, 0.9],
      [0.25, 'pulse:0.25', 76, 0.25, 0.9],
      [0.5, 'pulse:0.25', 79, 0.25, 0.9],
      [0.75, 'pulse:0.25', 84, 1.4, 1],
      [0.75, 'bell', 96, 1, 0.7],
      [1.1, 'bell', 100, 1, 0.5],
    ],
  },
  level_up: {
    bpm: 160,
    len: 2.2,
    duck: 0.25,
    notes: [
      ...[60, 62, 64, 67, 69, 72, 76, 79].map((m, i): JN => [i * 0.25, 'pulse:0.125', m, 0.25, 0.85]),
      [2, 'brass', [72, 76, 79, 84], 2, 1],
      [2, 'tri', 48, 2, 1],
      [2, 'bell', 96, 1, 0.8],
      [2.25, 'bell', 100, 1, 0.7],
      [2.5, 'bell', 103, 1, 0.7],
      [2, 'd:crash', 0, 1, 0.7],
    ],
  },
  relay_restored: {
    bpm: 100,
    len: 3.6,
    duck: 0.2,
    notes: [
      // the signal, answered: 5 1' 2' 3' 4' 3' 2' 1' in C, ending on the tonic
      [1.0, 'bell', 79, 0.5, 0.9],
      [1.5, 'bell', 84, 0.5, 0.9],
      [2.0, 'bell', 86, 0.5, 0.9],
      [2.5, 'bell', 88, 0.5, 0.9],
      [3.0, 'bell', 89, 0.5, 0.9],
      [3.5, 'bell', 88, 0.5, 0.85],
      [4.0, 'bell', 86, 0.5, 0.85],
      [4.5, 'bell', 84, 1.5, 1],
      [1.0, 'pad:0.6', [48, 55, 64, 72], 4.5, 0.9],
      [4.5, 'pad:0.2', [36, 48, 55, 64], 2.5, 0.9],
      [4.5, 'tri', 36, 2, 0.9],
    ],
    extra: (s) => {
      // static that clears into a tone
      N(s, 'white', 'bandpass', 2500, 3500, 0.7, 0.14, { q: 0.7, a: 0.05, hold: 0.3, r: 0.3 });
      T(s, 'sine', 600, 1200, 0.9, 0.08, { t: 0.1, a: 0.3, hold: 0.2, r: 0.3 });
      T(s, 'sine', 1319, 1319, 0.8, 0.06, { t: 0.55, a: 0.2, hold: 0.2, r: 0.3, rev: 0.4, fixed: true });
    },
  },
  mission_complete: {
    bpm: 132,
    len: 3.6,
    duck: 0.2,
    notes: [
      [0, 'brass', [62, 66, 69], 0.5, 0.9],
      [0.5, 'brass', [62, 66, 69], 0.25, 0.9],
      [0.75, 'brass', [62, 66, 69], 0.25, 0.9],
      [1, 'brass', [67, 71, 74], 1, 0.95],
      [2, 'brass', [69, 73, 76], 0.5, 0.95],
      [2.5, 'brass', [71, 74, 78], 0.5, 0.95],
      [3, 'brass', [74, 78, 81, 86], 2.6, 1],
      [3, 'tri', 38, 2.6, 1],
      [3, 'd:crash', 0, 1, 0.85],
      [3, 'd:kick', 0, 1, 1],
      [0, 'pulse:0.25', 74, 0.5, 0.6],
      [2, 'pulse:0.25', 81, 0.5, 0.6],
      [3.5, 'bell', 86, 1, 0.7],
      [3.75, 'bell', 90, 1, 0.7],
      [4, 'bell', 93, 1, 0.7],
      [4.25, 'bell', 98, 1.5, 0.8],
    ],
  },
  discovery: {
    bpm: 80,
    len: 3.0,
    duck: 0.25,
    notes: [
      [0, 'glass', 67, 0.5, 0.85],
      [0.5, 'glass', 72, 0.5, 0.85],
      [1, 'glass', 74, 0.5, 0.85],
      [1.5, 'glass', 76, 0.5, 0.85],
      [2, 'glass', 78, 0.5, 0.85],
      [2.5, 'glass', 83, 1.5, 0.95],
      [0, 'pad:0.5', [48, 55, 64, 71], 4, 0.9],
      [3, 'flute', 79, 1.5, 0.8],
    ],
    extra: (s) => {
      N(s, 'white', 'highpass', 7000, 9000, 1.2, 0.05, { t: 2.2, a: 0.3, hold: 0.4, r: 0.4, rev: 0.4 });
    },
  },
  game_over: {
    bpm: 66,
    len: 4.2,
    duck: 0.1,
    notes: [
      [0, 'brass', 65, 1, 0.9],
      [1, 'brass', 62, 1, 0.9],
      [2, 'brass', 57, 1.5, 0.9],
      [0, 'tri', 38, 3.5, 0.9],
      [3.5, 'pad:0.3', [38, 45, 50, 53], 3.2, 0.9],
    ],
    extra: (s) => {
      T(s, 'sine', 300, 50, 2.2, 0.1, { t: 0.5, a: 0.2, hold: 1.4, r: 0.6, lp: 900 });
    },
  },
  save: {
    bpm: 150,
    len: 0.9,
    duck: 0.5,
    notes: [
      [0, 'bell', 84, 0.5, 0.8],
      [0.5, 'bell', 91, 0.8, 0.8],
      [0, 'd:rim', 0, 1, 0.5],
    ],
  },
  engagement_won: {
    bpm: 144,
    len: 3.2,
    duck: 0.2,
    notes: [
      [0, 'brass', [57, 60, 64], 0.5, 0.9],
      [0.5, 'brass', [59, 62, 67], 0.5, 0.9],
      [1, 'brass', [60, 64, 69], 0.5, 0.95],
      [1.5, 'brass', [64, 67, 72], 0.5, 0.95],
      [2, 'brass', [69, 72, 76, 81], 2.2, 1],
      [2, 'tri', 45, 2.2, 1],
      [2, 'd:crash', 0, 1, 0.8],
      [0, 'd:kick', 0, 1, 0.9],
      [1, 'd:snare', 0, 1, 0.85],
      [2, 'd:kick', 0, 1, 1],
      [3, 'bell', 93, 1, 0.8],
      [3.25, 'bell', 96, 1, 0.7],
      [3.5, 'bell', 100, 1.5, 0.7],
    ],
  },
  robot_rebooted: {
    bpm: 120,
    len: 2.4,
    duck: 0.3,
    notes: [
      [0, 'pulse:0.25', 57, 0.25, 0.7],
      [0.25, 'pulse:0.25', 60, 0.25, 0.75],
      [0.5, 'pulse:0.25', 64, 0.25, 0.8],
      [0.75, 'pulse:0.25', 69, 0.25, 0.85],
      [1, 'bell', 81, 1.2, 0.9],
      [1, 'pad:0.2', [57, 64, 72], 2, 0.8],
      [1.5, 'bell', 88, 1.2, 0.7],
    ],
    extra: (s) => {
      N(s, 'white', 'bandpass', 800, 3000, 0.4, 0.08, { a: 0.1, q: 1 });
      T(s, 'sine', 300, 900, 0.4, 0.08, { a: 0.1 });
    },
  },
  signal_lost: {
    bpm: 80,
    len: 4,
    duck: 0.15,
    notes: [
      // the call, falling away instead of rising
      [0, 'bell', 84, 1, 0.9],
      [0.75, 'bell', 79, 1, 0.85],
      [1.5, 'bell', 75, 1, 0.8],
      [2.25, 'bell', 72, 1.2, 0.75],
      [3, 'bell', 67, 2, 0.7],
      [0, 'pad:1.0', [48, 55, 63], 5, 0.8],
      [2.5, 'tri', 36, 3, 0.9],
    ],
    extra: (s) => {
      N(s, 'white', 'bandpass', 3500, 600, 3.2, 0.12, { a: 0.4, q: 0.7, t: 0.4 });
      T(s, 'sawtooth', 220, 40, 3, 0.07, { lp: 800, t: 0.8, a: 0.2 });
    },
  },
};

export class Jingles {
  private readonly input: GainNode;

  constructor(private readonly g: Graph) {
    const ctx = g.ctx;
    this.input = ctx.createGain();
    this.input.gain.value = 1;
    this.input.connect(g.jingleBus);
    const send = ctx.createGain();
    send.gain.value = 0.3;
    this.input.connect(send);
    send.connect(g.sfxRev);
  }

  play(id: JingleId): void {
    const def = J[id];
    if (!def) return;
    const g = this.g;
    const t0 = g.ctx.currentTime + 0.03;
    const beat = 60 / def.bpm;
    g.duckMusic(clamp(def.duck, 0.05, 1), def.len, 0.6);
    for (const [b, inst, midi, durB, vel] of def.notes) {
      const t = t0 + b * beat;
      const dur = Math.max(0.05, durB * beat);
      const v = vel ?? 0.9;
      if (inst.startsWith('d:')) {
        if (g.take(2)) drum(g, this.input, t, inst.slice(2) as DrumId, v);
        continue;
      }
      const spec = parseInst(inst);
      const ms = Array.isArray(midi) ? midi : [midi];
      for (const m of ms) if (g.take(2)) playNote(g, spec, this.input, t, dur, m, v);
    }
    if (def.extra) {
      const s = new Shot(g, g.jingleBus, t0, 1, 0, 1);
      try {
        def.extra(s);
      } finally {
        s.seal();
      }
    }
  }
}

