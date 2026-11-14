// One-shot synth voice helpers used by SFX, jingles, voice blips and ambience events.
// A "shot" (SC) owns a small output chain (volume -> optional pan -> bus) that is torn down when its last
// source ends, so nothing leaks however often a sound is triggered.

import type { Graph } from './graph';
import { adsr } from './instruments';
import { clamp } from './util';

const FLOOR = 0.0001;

export interface ToneOpts {
  /** start offset in seconds */
  t?: number;
  /** attack seconds (>= 5 ms enforced) */
  a?: number;
  /** if set: gate envelope, sustain for `hold` seconds after the attack, then release over `r` */
  hold?: number;
  r?: number;
  /** reverb send 0..1 */
  rev?: number;
  det?: number;
  /** static low-pass cutoff, optionally gliding to lpEnd across the duration */
  lp?: number;
  lpEnd?: number;
  q?: number;
  /** tremolo [rateHz, depth 0..1] */
  trem?: [number, number];
  /** ignore pitch variation */
  fixed?: boolean;
}

export class Shot {
  readonly g: Graph;
  readonly t: number;
  readonly out: GainNode;
  readonly p: number;
  readonly rnd: () => number;
  private pending = 1;
  private readonly nodes: AudioNode[] = [];

  constructor(g: Graph, bus: AudioNode, t: number, vol: number, pan: number, pitch: number) {
    this.g = g;
    this.t = t;
    this.p = pitch;
    this.rnd = g.rnd;
    const vg = g.ctx.createGain();
    vg.gain.value = clamp(vol, 0, 2);
    this.out = vg;
    this.nodes.push(vg);
    if (Math.abs(pan) > 0.01) {
      const pn = g.ctx.createStereoPanner();
      pn.pan.value = clamp(pan, -1, 1);
      vg.connect(pn);
      pn.connect(bus);
      this.nodes.push(pn);
    } else {
      vg.connect(bus);
    }
  }

  /** Register a source that ends at tEnd. Other sources in `others` are stopped at the same time. */
  add(src: AudioScheduledSourceNode, tEnd: number, chain: AudioNode[], others: AudioScheduledSourceNode[] = []): void {
    this.pending++;
    this.g.active++;
    src.stop(tEnd);
    for (const o of others) o.stop(tEnd);
    src.onended = () => {
      this.g.active--;
      for (const n of chain) {
        try {
          n.disconnect();
        } catch {
          /* ok */
        }
      }
      this.release();
    };
  }

  release(): void {
    if (--this.pending === 0) {
      for (const n of this.nodes) {
        try {
          n.disconnect();
        } catch {
          /* ok */
        }
      }
    }
  }

  /** Call once after all voices have been scheduled. */
  seal(): void {
    this.release();
  }

  /** Connect a voice tail to the shot output, plus an optional reverb send. */
  route(tail: AudioNode, rev: number | undefined, chain: AudioNode[]): void {
    tail.connect(this.out);
    if (rev && rev > 0) {
      const sg = this.g.ctx.createGain();
      sg.gain.value = clamp(rev, 0, 1);
      tail.connect(sg);
      sg.connect(this.g.sfxRev);
      chain.push(sg);
    }
  }
}

function envelope(param: AudioParam, t: number, d: number, v: number, o: ToneOpts): number {
  const a = Math.max(0.005, o.a ?? 0.005);
  if (o.hold !== undefined) {
    const pk = Math.max(0.0005, v);
    const r = Math.max(0.02, o.r ?? 0.06);
    param.setValueAtTime(FLOOR, t);
    param.linearRampToValueAtTime(pk, t + a);
    param.setValueAtTime(pk, t + a + Math.max(0, o.hold));
    param.exponentialRampToValueAtTime(FLOOR, t + a + Math.max(0, o.hold) + r);
    return t + a + Math.max(0, o.hold) + r;
  }
  return adsr(param, t, 0, v, a, d, 0, 0);
}

function tremolo(s: Shot, tail: AudioNode, t: number, o: ToneOpts, chain: AudioNode[], extras: AudioScheduledSourceNode[]): AudioNode {
  if (!o.trem) return tail;
  const ctx = s.g.ctx;
  const tr = ctx.createGain();
  tr.gain.value = 1 - o.trem[1] / 2;
  const lfo = ctx.createOscillator();
  const lg = ctx.createGain();
  lfo.frequency.value = o.trem[0];
  lg.gain.value = o.trem[1] / 2;
  lfo.connect(lg);
  lg.connect(tr.gain);
  lfo.start(t);
  tail.connect(tr);
  chain.push(tr, lg, lfo);
  extras.push(lfo);
  return tr;
}

/** Tone: oscillator gliding f0 -> f1 (exponentially) over d seconds. */
export function T(s: Shot, w: OscillatorType, f0: number, f1: number, d: number, v: number, o: ToneOpts = {}): void {
  const g = s.g;
  if (!g.take(1)) return;
  const ctx = g.ctx;
  const t = s.t + (o.t ?? 0);
  const p = o.fixed ? 1 : s.p;
  const osc = ctx.createOscillator();
  osc.type = w;
  osc.frequency.setValueAtTime(Math.max(1, f0 * p), t);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1 * p), t + Math.max(0.02, d));
  if (o.det) osc.detune.value = o.det;
  const chain: AudioNode[] = [osc];
  const extras: AudioScheduledSourceNode[] = [];
  let tail: AudioNode = osc;
  if (o.lp) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = o.q ?? 0.7;
    lp.frequency.setValueAtTime(clamp(o.lp, 40, 18000), t);
    if (o.lpEnd) lp.frequency.exponentialRampToValueAtTime(clamp(o.lpEnd, 40, 18000), t + Math.max(0.02, d));
    tail.connect(lp);
    tail = lp;
    chain.push(lp);
  }
  const amp = ctx.createGain();
  const end = envelope(amp.gain, t, d, v, o);
  tail.connect(amp);
  chain.push(amp);
  tail = tremolo(s, amp, t, o, chain, extras);
  s.route(tail, o.rev, chain);
  osc.start(t);
  s.add(osc, end + 0.03, chain, extras);
}

export interface NoiseOpts extends ToneOpts {
  kind?: 'white' | 'pink' | 'brown';
}

/** Noise through a filter sweeping f0 -> f1. */
export function N(s: Shot, kind: 'white' | 'pink' | 'brown', ft: BiquadFilterType, f0: number, f1: number, d: number, v: number, o: ToneOpts = {}): void {
  const g = s.g;
  if (!g.take(1)) return;
  const ctx = g.ctx;
  const t = s.t + (o.t ?? 0);
  const src = g.noiseSource(kind, t);
  const flt = ctx.createBiquadFilter();
  flt.type = ft;
  flt.Q.value = o.q ?? 0.8;
  const pf = o.fixed ? 1 : s.p;
  flt.frequency.setValueAtTime(clamp(f0 * pf, 30, 18000), t);
  if (f1 !== f0) flt.frequency.exponentialRampToValueAtTime(clamp(f1 * pf, 30, 18000), t + Math.max(0.02, d));
  const amp = ctx.createGain();
  const end = envelope(amp.gain, t, d, v, o);
  src.connect(flt);
  flt.connect(amp);
  const chain: AudioNode[] = [src, flt, amp];
  const extras: AudioScheduledSourceNode[] = [];
  const tail = tremolo(s, amp, t, o, chain, extras);
  s.route(tail, o.rev, chain);
  s.add(src, end + 0.03, chain, extras);
}

/** FM voice: carrier f, modulator f*ratio, index beta decaying over the sound. */
export function F(s: Shot, f: number, ratio: number, beta: number, d: number, v: number, o: ToneOpts = {}): void {
  const g = s.g;
  if (!g.take(1)) return;
  const ctx = g.ctx;
  const t = s.t + (o.t ?? 0);
  const fr = Math.max(20, f * (o.fixed ? 1 : s.p));
  const car = ctx.createOscillator();
  const mod = ctx.createOscillator();
  car.frequency.setValueAtTime(fr, t);
  mod.frequency.setValueAtTime(fr * ratio, t);
  const mg = ctx.createGain();
  const dev0 = Math.min(5000, beta * fr * ratio);
  mg.gain.setValueAtTime(Math.max(1, dev0), t);
  mg.gain.exponentialRampToValueAtTime(Math.max(0.5, dev0 * 0.08), t + Math.max(0.05, d * 0.7));
  mod.connect(mg);
  mg.connect(car.frequency);
  const amp = ctx.createGain();
  const end = envelope(amp.gain, t, d, v, o);
  car.connect(amp);
  const chain: AudioNode[] = [car, mod, mg, amp];
  const extras: AudioScheduledSourceNode[] = [mod];
  const tail = tremolo(s, amp, t, o, chain, extras);
  s.route(tail, o.rev, chain);
  car.start(t);
  mod.start(t);
  s.add(car, end + 0.03, chain, extras);
}

/** Crackle: random clicks through a band-pass over d seconds (applause, static). */
export function C(s: Shot, d: number, density: number, v: number, f: number, q: number, o: ToneOpts & { shape?: boolean } = {}): void {
  const g = s.g;
  if (!g.take(1)) return;
  const ctx = g.ctx;
  const t = s.t + (o.t ?? 0);
  const src = g.noiseSource('white', t);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = clamp(f * s.p, 200, 16000);
  bp.Q.value = q;
  const amp = ctx.createGain();
  const n = Math.max(1, Math.min(Math.floor(density * d), Math.floor(d / 0.03)));
  const slot = d / n;
  const len = Math.min(0.03, slot * 0.8 - 0.005);
  amp.gain.setValueAtTime(FLOOR, t);
  for (let i = 0; i < n; i++) {
    const tt = t + i * slot + s.rnd() * slot * 0.1;
    const shape = o.shape ? Math.pow(Math.sin(Math.PI * ((i + 0.5) / n)), 0.6) : 1;
    const a = Math.max(0.0005, v * (0.35 + s.rnd() * 0.65) * shape);
    amp.gain.setValueAtTime(FLOOR, tt);
    amp.gain.linearRampToValueAtTime(a, tt + 0.005);
    amp.gain.exponentialRampToValueAtTime(FLOOR, tt + 0.005 + len);
  }
  src.connect(bp);
  bp.connect(amp);
  const chain: AudioNode[] = [src, bp, amp];
  s.route(amp, o.rev, chain);
  s.add(src, t + d + 0.05, chain);
}
