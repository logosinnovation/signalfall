// Dialogue typewriter blips: one tiny synth per voice id. Pitch steps are picked at random from a small
// per-voice set (seeded) so speech sounds like a character, not a metronome.

import type { Graph } from './graph';
import type { VoiceId } from '../contracts/audio';
import { N, Shot, T } from './synth';

interface VDef {
  steps: number[];
  play: (s: Shot) => void;
}

const V: Record<VoiceId, VDef> = {
  default: {
    steps: [-3, -1, 0, 2, 4],
    play: (s) => T(s, 'triangle', 300, 290, 0.055, 0.16, { lp: 3000 }),
  },
  low: {
    steps: [-4, -2, 0, 1, 3],
    play: (s) => {
      T(s, 'square', 140, 135, 0.07, 0.11, { lp: 900 });
      T(s, 'sine', 70, 68, 0.07, 0.1);
    },
  },
  high: {
    steps: [0, 2, 4, 5, 7],
    play: (s) => T(s, 'sine', 640, 650, 0.045, 0.17),
  },
  robot: {
    steps: [0, 3, 7],
    play: (s) => {
      T(s, 'square', 260, 260, 0.03, 0.09, { lp: 2500 });
      T(s, 'square', 390, 390, 0.035, 0.09, { t: 0.035, lp: 2500 });
    },
  },
  child: {
    steps: [0, 2, 4, 7, 9],
    play: (s) => T(s, 'triangle', 520, 650, 0.05, 0.15, { lp: 4000 }),
  },
  radio: {
    steps: [-2, 0, 1, 3],
    play: (s) => {
      N(s, 'white', 'bandpass', 1800, 1800, 0.05, 0.08, { q: 3 });
      T(s, 'square', 400, 380, 0.05, 0.06, { lp: 1800 });
    },
  },
  warden: {
    steps: [-3, -2, 0, 1],
    play: (s) => {
      T(s, 'sawtooth', 105, 95, 0.09, 0.13, { lp: 700 });
      T(s, 'sine', 52, 48, 0.09, 0.1);
    },
  },
};

export class Voices {
  private readonly last = new Map<string, number>();

  constructor(private readonly g: Graph) {}

  play(voice: VoiceId, pitch = 1): void {
    const d = V[voice] ?? V.default;
    const g = this.g;
    const now = g.ctx.currentTime;
    const prev = this.last.get(voice);
    if (prev !== undefined && now - prev < 0.02) return;
    this.last.set(voice, now);
    if (!g.take(0)) return;
    const step = d.steps[Math.floor(g.rnd() * d.steps.length)] ?? 0;
    const p = (Number.isFinite(pitch) && pitch > 0 ? pitch : 1) * Math.pow(2, step / 12);
    const s = new Shot(g, g.sfxBus, now + 0.004, 0.75 * (0.9 + g.rnd() * 0.2), 0, p);
    try {
      d.play(s);
    } finally {
      s.seal();
    }
  }
}
