// Ambience beds: loops of filtered noise and quiet tones, with slow LFOs, plus sparse random events
// (drips, chirps, thunder...) driven from update(). One bed plays at a time and crossfades.

import type { Graph } from './graph';
import type { AmbienceId } from '../contracts/audio';
import { C, F, N, Shot, T } from './synth';
import { holdParam } from './util';

interface Bed {
  id: AmbienceId;
  out: GainNode;
  srcs: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  /** called from update(); schedule events relative to ctx time */
  tick?: (dt: number, now: number) => void;
}

type Builder = (g: Graph, b: Bed) => void;

function noiseLayer(g: Graph, b: Bed, kind: 'white' | 'pink' | 'brown', ft: BiquadFilterType, f: number, q: number, vol: number): { flt: BiquadFilterNode; gain: GainNode } {
  const ctx = g.ctx;
  const src = g.noiseSource(kind, ctx.currentTime);
  const flt = ctx.createBiquadFilter();
  flt.type = ft;
  flt.frequency.value = f;
  flt.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(flt);
  flt.connect(gain);
  gain.connect(b.out);
  b.srcs.push(src);
  b.nodes.push(src, flt, gain);
  return { flt, gain };
}

function toneLayer(g: Graph, b: Bed, type: OscillatorType, f: number, vol: number): { osc: OscillatorNode; gain: GainNode } {
  const ctx = g.ctx;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = f;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  osc.connect(gain);
  gain.connect(b.out);
  osc.start();
  b.srcs.push(osc);
  b.nodes.push(osc, gain);
  return { osc, gain };
}

function lfo(g: Graph, b: Bed, rate: number, depth: number, target: AudioParam): void {
  const o = g.ctx.createOscillator();
  o.frequency.value = rate;
  const gn = g.ctx.createGain();
  gn.gain.value = depth;
  o.connect(gn);
  gn.connect(target);
  o.start();
  b.srcs.push(o);
  b.nodes.push(o, gn);
}

/** Repeating random event timer keyed to audio-context time (calling update() many times per frame cannot pile events up). */
function every(g: Graph, lo: number, hi: number, fn: (now: number) => void): (dt: number, now: number) => void {
  let at = g.ctx.currentTime + lo + g.rnd() * (hi - lo) * 0.5;
  return (_dt, now) => {
    if (now >= at) {
      at = now + lo + g.rnd() * (hi - lo);
      fn(now);
    }
  };
}

function shot(g: Graph, b: Bed, pan = 0): Shot {
  return new Shot(g, b.out, g.ctx.currentTime + 0.01, 1, pan, 1);
}

function fire(s: Shot, fn: (s: Shot) => void): void {
  try {
    fn(s);
  } finally {
    s.seal();
  }
}

const PENT = [880, 988, 1175, 1319, 1480, 1760, 1976, 2349];

const BUILD: Record<AmbienceId, Builder> = {
  wind: (g, b) => {
    const w1 = noiseLayer(g, b, 'pink', 'bandpass', 500, 0.8, 0.5);
    lfo(g, b, 0.13, 250, w1.flt.frequency);
    lfo(g, b, 0.09, 0.2, w1.gain.gain);
    const w2 = noiseLayer(g, b, 'white', 'bandpass', 1400, 1.2, 0.1);
    lfo(g, b, 0.21, 500, w2.flt.frequency);
    lfo(g, b, 0.07, 0.07, w2.gain.gain);
    noiseLayer(g, b, 'brown', 'lowpass', 160, 0.7, 0.55);
  },
  base_hum: (g, b) => {
    toneLayer(g, b, 'sine', 60, 0.2);
    toneLayer(g, b, 'sine', 120, 0.1);
    toneLayer(g, b, 'sine', 180, 0.04);
    toneLayer(g, b, 'triangle', 59.6, 0.08);
    noiseLayer(g, b, 'pink', 'lowpass', 500, 0.6, 0.1);
    noiseLayer(g, b, 'white', 'highpass', 6000, 0.6, 0.008);
    b.tick = every(g, 3, 8, () => {
      const f = 1200 + g.rnd() * 900;
      fire(shot(g, b, g.rnd() - 0.5), (s) => {
        T(s, 'sine', f, f, 0.06, 0.05, { rev: 0.3, fixed: true });
        T(s, 'sine', f * 1.5, f * 1.5, 0.08, 0.04, { t: 0.09, rev: 0.3, fixed: true });
      });
    });
  },
  ship_hum: (g, b) => {
    toneLayer(g, b, 'sine', 55, 0.22);
    toneLayer(g, b, 'triangle', 110, 0.08);
    toneLayer(g, b, 'triangle', 110.5, 0.06);
    const air = noiseLayer(g, b, 'pink', 'bandpass', 900, 0.6, 0.1);
    lfo(g, b, 0.08, 0.05, air.gain.gain);
    noiseLayer(g, b, 'brown', 'lowpass', 300, 0.7, 0.18);
    b.tick = every(g, 5, 12, () => {
      fire(shot(g, b, g.rnd() - 0.5), (s) => {
        F(s, 180 + g.rnd() * 80, 2.76, 1.2, 0.3, 0.05, { rev: 0.3 });
      });
    });
  },
  ocean: (g, b) => {
    const a = noiseLayer(g, b, 'brown', 'lowpass', 600, 0.6, 0.55);
    lfo(g, b, 0.11, 0.3, a.gain.gain);
    lfo(g, b, 0.11, 250, a.flt.frequency);
    const c = noiseLayer(g, b, 'pink', 'bandpass', 2500, 0.5, 0.15);
    lfo(g, b, 0.13, 0.12, c.gain.gain);
    noiseLayer(g, b, 'white', 'lowpass', 3000, 0.5, 0.04);
  },
  lava: (g, b) => {
    const a = noiseLayer(g, b, 'brown', 'lowpass', 180, 0.7, 0.8);
    lfo(g, b, 0.2, 0.2, a.gain.gain);
    const c = noiseLayer(g, b, 'pink', 'bandpass', 1500, 3, 0.04);
    lfo(g, b, 7, 0.03, c.gain.gain);
    b.tick = every(g, 0.4, 2.2, () => {
      const f = 90 + g.rnd() * 160;
      fire(shot(g, b, g.rnd() - 0.5), (s) => {
        T(s, 'sine', f, f * 1.6, 0.07, 0.18, { rev: 0.2, fixed: true });
        if (g.rnd() < 0.3) C(s, 0.25, 30, 0.12, 2200, 1);
      });
    });
  },
  jungle: (g, b) => {
    const w = noiseLayer(g, b, 'pink', 'lowpass', 900, 0.6, 0.14);
    lfo(g, b, 0.1, 0.05, w.gain.gain);
    const i1 = toneLayer(g, b, 'sine', 4200, 0.012);
    lfo(g, b, 22, 0.011, i1.gain.gain);
    const i2 = toneLayer(g, b, 'sine', 3300, 0.01);
    lfo(g, b, 17, 0.009, i2.gain.gain);
    b.tick = every(g, 1.5, 5, () => {
      const n = 2 + Math.floor(g.rnd() * 3);
      const base = 1900 + g.rnd() * 1200;
      fire(shot(g, b, g.rnd() * 1.6 - 0.8), (s) => {
        for (let i = 0; i < n; i++) T(s, 'sine', base, base * (1.3 + g.rnd() * 0.4), 0.07, 0.07, { t: i * 0.1, a: 0.01, rev: 0.4, fixed: true });
      });
    });
  },
  storm: (g, b) => {
    const a = noiseLayer(g, b, 'pink', 'bandpass', 600, 0.5, 0.5);
    lfo(g, b, 0.15, 350, a.flt.frequency);
    const c = noiseLayer(g, b, 'brown', 'lowpass', 250, 0.7, 0.65);
    lfo(g, b, 0.1, 0.22, c.gain.gain);
    noiseLayer(g, b, 'white', 'highpass', 4000, 0.5, 0.1);
    b.tick = every(g, 7, 16, () => {
      fire(shot(g, b, g.rnd() - 0.5), (s) => {
        N(s, 'white', 'lowpass', 3000, 200, 0.3, 0.3, { t: 0, a: 0.01 });
        N(s, 'brown', 'lowpass', 400, 80, 2.6, 0.55, { t: 0.1, a: 0.3, rev: 0.6 });
      });
    });
  },
  space: (g, b) => {
    toneLayer(g, b, 'sine', 40, 0.3);
    toneLayer(g, b, 'sine', 40.6, 0.26);
    const a = toneLayer(g, b, 'sine', 110, 0.05);
    lfo(g, b, 0.05, 0.04, a.gain.gain);
    const c = toneLayer(g, b, 'sine', 164.8, 0.04);
    lfo(g, b, 0.07, 0.03, c.gain.gain);
    const h = noiseLayer(g, b, 'white', 'bandpass', 6500, 8, 0.012);
    lfo(g, b, 0.1, 0.008, h.gain.gain);
    b.tick = every(g, 8, 20, () => {
      const f = 1000 + g.rnd() * 900;
      fire(shot(g, b, g.rnd() * 1.4 - 0.7), (s) => F(s, f, 3.5, 0.8, 2.5, 0.03, { rev: 0.8 }));
    });
  },
  crowd: (g, b) => {
    const a = noiseLayer(g, b, 'pink', 'bandpass', 500, 0.9, 0.34);
    lfo(g, b, 0.31, 0.12, a.gain.gain);
    const c = noiseLayer(g, b, 'pink', 'bandpass', 1100, 1.2, 0.24);
    lfo(g, b, 0.23, 0.09, c.gain.gain);
    const d = noiseLayer(g, b, 'pink', 'bandpass', 2200, 1.5, 0.1);
    lfo(g, b, 0.17, 0.05, d.gain.gain);
    b.tick = every(g, 0.5, 3, () => {
      const f = 250 + g.rnd() * 250;
      fire(shot(g, b, g.rnd() * 1.6 - 0.8), (s) => T(s, 'triangle', f, f * 1.2, 0.09, 0.035, { lp: 1800, rev: 0.3, fixed: true }));
    });
  },
  cave: (g, b) => {
    noiseLayer(g, b, 'brown', 'lowpass', 150, 0.7, 0.75);
    toneLayer(g, b, 'sine', 50, 0.14);
    noiseLayer(g, b, 'pink', 'bandpass', 300, 0.5, 0.05);
    b.tick = every(g, 1, 4, () => {
      const f = 1300 + g.rnd() * 600;
      fire(shot(g, b, g.rnd() * 1.4 - 0.7), (s) => T(s, 'sine', f, f * 0.6, 0.1, 0.1, { rev: 0.7, fixed: true }));
    });
  },
  toxic: (g, b) => {
    const a = noiseLayer(g, b, 'pink', 'bandpass', 400, 0.6, 0.28);
    lfo(g, b, 0.2, 150, a.flt.frequency);
    toneLayer(g, b, 'sine', 233, 0.045);
    toneLayer(g, b, 'sine', 235, 0.045);
    noiseLayer(g, b, 'white', 'highpass', 5000, 0.5, 0.035);
    b.tick = every(g, 0.2, 1.2, () => {
      const f = 300 + g.rnd() * 400;
      fire(shot(g, b, g.rnd() * 1.4 - 0.7), (s) => T(s, 'sine', f, f * 1.7, 0.06, 0.13, { rev: 0.2, fixed: true }));
    });
  },
  crystal_hum: (g, b) => {
    toneLayer(g, b, 'sine', 440, 0.05);
    toneLayer(g, b, 'sine', 441.2, 0.05);
    const a = toneLayer(g, b, 'sine', 659.3, 0.04);
    lfo(g, b, 0.17, 0.015, a.gain.gain);
    const c = toneLayer(g, b, 'sine', 880, 0.03);
    lfo(g, b, 0.11, 0.012, c.gain.gain);
    toneLayer(g, b, 'sine', 1318.5, 0.018);
    noiseLayer(g, b, 'white', 'bandpass', 8000, 10, 0.01);
    b.tick = every(g, 1.5, 5, () => {
      const f = PENT[Math.floor(g.rnd() * PENT.length)];
      fire(shot(g, b, g.rnd() * 1.6 - 0.8), (s) => F(s, f, 5.07, 0.8, 2, 0.05, { rev: 0.8, fixed: true }));
    });
  },
};

export class Ambience {
  private current: Bed | null = null;
  private currentId: AmbienceId | null = null;

  constructor(private readonly g: Graph) {}

  get id(): AmbienceId | null {
    return this.currentId;
  }

  set(id: AmbienceId | null, fade = 1.5): void {
    if (id === this.currentId) return;
    const g = this.g;
    const now = g.ctx.currentTime;
    const f = Math.max(0.05, fade);
    if (this.current) this.retire(this.current, now, f);
    this.current = null;
    this.currentId = id;
    if (!id) return;
    const build = BUILD[id];
    if (!build) return;
    const out = g.ctx.createGain();
    out.gain.setValueAtTime(0, now);
    out.gain.linearRampToValueAtTime(1, now + f);
    out.connect(g.ambBus);
    const bed: Bed = { id, out, srcs: [], nodes: [out] };
    build(g, bed);
    this.current = bed;
  }

  private retire(bed: Bed, now: number, fade: number): void {
    bed.tick = undefined;
    holdParam(bed.out.gain, now);
    bed.out.gain.linearRampToValueAtTime(0, now + fade);
    const end = now + fade + 0.1;
    let alive = bed.srcs.length;
    const done = (): void => {
      if (--alive <= 0) {
        for (const n of bed.nodes) {
          try {
            n.disconnect();
          } catch {
            /* ok */
          }
        }
      }
    };
    for (const s of bed.srcs) {
      s.onended = done;
      s.stop(end);
    }
  }

  update(dt: number): void {
    const b = this.current;
    if (b && b.tick) b.tick(Math.min(dt, 0.25), this.g.ctx.currentTime);
  }
}

