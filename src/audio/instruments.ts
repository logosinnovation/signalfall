// Synth instruments. Every function schedules a short-lived node graph at time `t` and cleans it up.
// Envelope ramps are never shorter than 5 ms (no clicks) and never go to exactly 0 exponentially.

import type { Graph } from './graph';
import { mtof, clamp } from './util';

const MIN_RAMP = 0.005;
const FLOOR = 0.0001;

/**
 * Attack / decay / sustain / release on a gain param. Returns the time at which the sound is silent.
 * s === 0 means percussive: the whole decay plays out regardless of `dur`.
 */
export function adsr(p: AudioParam, t: number, dur: number, peak: number, a: number, d: number, s: number, r: number): number {
  const att = Math.max(MIN_RAMP, a);
  const pk = Math.max(0.0005, peak);
  p.setValueAtTime(FLOOR, t);
  p.linearRampToValueAtTime(pk, t + att);
  if (s <= 0.0005) {
    const dec = Math.max(0.02, d);
    p.exponentialRampToValueAtTime(FLOOR, t + att + dec);
    return t + att + dec;
  }
  const dEff = Math.max(0.01, Math.min(d, Math.max(0.01, dur - att)));
  const sus = Math.max(0.0005, pk * s);
  const tD = t + att + dEff;
  const tOff = Math.max(tD, t + dur);
  const rel = Math.max(0.012, r);
  p.exponentialRampToValueAtTime(sus, tD);
  p.setValueAtTime(sus, tOff);
  p.exponentialRampToValueAtTime(FLOOR, tOff + rel);
  return tOff + rel;
}

function vibrato(g: Graph, osc: OscillatorNode, t: number, _end: number, cents: number, rate = 5.4, delay = 0.14): OscillatorNode {
  const lfo = g.ctx.createOscillator();
  const lg = g.ctx.createGain();
  lfo.frequency.value = rate;
  lg.gain.setValueAtTime(0, t);
  lg.gain.linearRampToValueAtTime(0, t + delay);
  lg.gain.linearRampToValueAtTime(cents, t + delay + 0.25);
  lfo.connect(lg);
  lg.connect(osc.detune);
  lfo.start(t);
  return lfo;
}

// ---------------------------------------------------------------- melodic voices

export function pulse(g: Graph, dest: AudioNode, t: number, dur: number, f: number, vel: number, duty = 0.5, vib = 0): void {
  const ctx = g.ctx;
  const osc = ctx.createOscillator();
  osc.setPeriodicWave(g.pulseWave(duty));
  osc.frequency.setValueAtTime(f, t);
  const amp = ctx.createGain();
  const end = adsr(amp.gain, t, dur, 0.13 * vel, 0.006, 0.08, 0.7, 0.07);
  osc.connect(amp);
  amp.connect(dest);
  osc.start(t);
  const others: AudioScheduledSourceNode[] = [];
  if (vib > 0) others.push(vibrato(g, osc, t, end + 0.02, vib));
  g.finish(osc, end + 0.02, [amp, osc], others);
}

export function tri(g: Graph, dest: AudioNode, t: number, dur: number, f: number, vel: number): void {
  const osc = g.ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(f, t);
  const amp = g.ctx.createGain();
  const end = adsr(amp.gain, t, dur, 0.3 * vel, 0.01, 0.12, 0.78, 0.08);
  osc.connect(amp);
  amp.connect(dest);
  osc.start(t);
  g.finish(osc, end + 0.02, [amp, osc]);
}

export function sub(g: Graph, dest: AudioNode, t: number, dur: number, f: number, vel: number): void {
  const osc = g.ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(f, t);
  const amp = g.ctx.createGain();
  const end = adsr(amp.gain, t, dur, 0.34 * vel, 0.012, 0.1, 0.85, 0.1);
  osc.connect(amp);
  amp.connect(dest);
  osc.start(t);
  g.finish(osc, end + 0.02, [amp, osc]);
}

/** Plucky saw bass with a closing low-pass. */
export function sawBass(g: Graph, dest: AudioNode, t: number, dur: number, f: number, vel: number, bright = 1): void {
  const osc = g.ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(f, t);
  const lp = g.ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 3;
  lp.frequency.setValueAtTime(Math.min(8000, 200 + 1500 * vel * bright), t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(120, f * 1.6), t + 0.16);
  const amp = g.ctx.createGain();
  const end = adsr(amp.gain, t, dur, 0.2 * vel, 0.006, 0.12, 0.6, 0.07);
  osc.connect(lp);
  lp.connect(amp);
  amp.connect(dest);
  osc.start(t);
  g.finish(osc, end + 0.02, [amp, lp, osc]);
}

/** One note of a detuned saw pad with a filter envelope. */
export function padNote(g: Graph, dest: AudioNode, t: number, dur: number, f: number, vel: number, att = 0.4, rel = 0.9, cutLo = 380, cutHi = 2600, pan = 0): void {
  const ctx = g.ctx;
  const o1 = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  o1.type = o2.type = 'sawtooth';
  o1.frequency.setValueAtTime(f, t);
  o2.frequency.setValueAtTime(f, t);
  o1.detune.value = -7;
  o2.detune.value = 8;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.8;
  const hi = Math.min(9000, cutHi * (0.6 + 0.4 * vel));
  lp.frequency.setValueAtTime(cutLo, t);
  lp.frequency.exponentialRampToValueAtTime(hi, t + Math.max(0.05, att * 1.3));
  lp.frequency.setValueAtTime(hi, t + Math.max(att * 1.3 + 0.01, dur * 0.7));
  lp.frequency.exponentialRampToValueAtTime(Math.max(cutLo * 1.4, 200), t + dur + rel);
  const amp = ctx.createGain();
  const end = adsr(amp.gain, t, dur, 0.04 * vel, att, 0.5, 0.85, rel);
  o1.connect(lp);
  o2.connect(lp);
  lp.connect(amp);
  let tail: AudioNode = amp;
  const nodes: AudioNode[] = [amp, lp, o1, o2];
  if (Math.abs(pan) > 0.01) {
    const pn = ctx.createStereoPanner();
    pn.pan.value = clamp(pan, -1, 1);
    amp.connect(pn);
    tail = pn;
    nodes.push(pn);
  }
  tail.connect(dest);
  o1.start(t);
  o2.start(t);
  g.finish(o1, end + 0.03, nodes, [o2]);
}

export interface FmSpec {
  ratio: number;
  beta0: number;
  beta1: number;
  dec: number;
  a?: number;
  s?: number;
  rel?: number;
  peak: number;
  idxTime?: number;
}

export const FM_SPECS: Record<string, FmSpec> = {
  bell: { ratio: 3.5, beta0: 1.5, beta1: 0.12, dec: 1.5, peak: 0.15 },
  glass: { ratio: 5.07, beta0: 1.1, beta1: 0.08, dec: 1.9, peak: 0.12 },
  chime: { ratio: 2.76, beta0: 1.2, beta1: 0.1, dec: 1.1, peak: 0.14 },
  pluck: { ratio: 2, beta0: 2.2, beta1: 0.15, dec: 0.28, peak: 0.16, idxTime: 0.12 },
  marimba: { ratio: 4, beta0: 1.6, beta1: 0.02, dec: 0.22, peak: 0.2, idxTime: 0.06 },
  ep: { ratio: 1, beta0: 1.4, beta1: 0.22, dec: 1.1, peak: 0.16, idxTime: 0.5 },
  fmbass: { ratio: 1, beta0: 2.8, beta1: 0.6, dec: 0.3, a: 0.006, s: 0.5, rel: 0.08, peak: 0.24, idxTime: 0.1 },
};

export function fmVoice(g: Graph, dest: AudioNode, t: number, dur: number, f: number, vel: number, spec: FmSpec, pan = 0): void {
  const ctx = g.ctx;
  const car = ctx.createOscillator();
  const mod = ctx.createOscillator();
  car.type = 'sine';
  mod.type = 'sine';
  car.frequency.setValueAtTime(f, t);
  mod.frequency.setValueAtTime(f * spec.ratio, t);
  const mg = ctx.createGain();
  const dev0 = Math.min(4000, spec.beta0 * f * spec.ratio * (0.5 + 0.5 * vel));
  const dev1 = Math.max(0.5, spec.beta1 * f * spec.ratio);
  mg.gain.setValueAtTime(Math.max(1, dev0), t);
  mg.gain.exponentialRampToValueAtTime(dev1, t + Math.max(0.03, spec.idxTime ?? spec.dec * 0.6));
  mod.connect(mg);
  mg.connect(car.frequency);
  const amp = ctx.createGain();
  const end = adsr(amp.gain, t, dur, spec.peak * vel, spec.a ?? 0.005, spec.dec, spec.s ?? 0, spec.rel ?? 0.2);
  car.connect(amp);
  const nodes: AudioNode[] = [amp, mg, car, mod];
  let tail: AudioNode = amp;
  if (Math.abs(pan) > 0.01) {
    const pn = ctx.createStereoPanner();
    pn.pan.value = clamp(pan, -1, 1);
    amp.connect(pn);
    tail = pn;
    nodes.push(pn);
  }
  tail.connect(dest);
  car.start(t);
  mod.start(t);
  g.finish(car, end + 0.03, nodes, [mod]);
}

/** Brass-like swell: two detuned saws, opening low-pass, delayed vibrato. */
export function brass(g: Graph, dest: AudioNode, t: number, dur: number, f: number, vel: number): void {
  const ctx = g.ctx;
  const o1 = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  o1.type = o2.type = 'sawtooth';
  o1.frequency.setValueAtTime(f, t);
  o2.frequency.setValueAtTime(f, t);
  o1.detune.value = -5;
  o2.detune.value = 5;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 1.2;
  lp.frequency.setValueAtTime(420, t);
  lp.frequency.exponentialRampToValueAtTime(Math.min(7000, 900 + 2600 * vel), t + 0.11);
  lp.frequency.exponentialRampToValueAtTime(Math.min(5000, 800 + 1500 * vel), t + Math.max(0.2, dur));
  const amp = ctx.createGain();
  const end = adsr(amp.gain, t, dur, 0.085 * vel, 0.035, 0.12, 0.82, 0.12);
  o1.connect(lp);
  o2.connect(lp);
  lp.connect(amp);
  amp.connect(dest);
  o1.start(t);
  o2.start(t);
  const v = vibrato(g, o1, t, end + 0.03, 11, 5.2, 0.18);
  g.finish(o1, end + 0.03, [amp, lp, o1, o2], [o2, v]);
}

/** Soft breathy flute / whistle. */
export function flute(g: Graph, dest: AudioNode, t: number, dur: number, f: number, vel: number): void {
  const ctx = g.ctx;
  const o1 = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  o1.type = 'sine';
  o2.type = 'triangle';
  o1.frequency.setValueAtTime(f, t);
  o2.frequency.setValueAtTime(f * 2, t);
  const g2 = ctx.createGain();
  g2.gain.value = 0.18;
  o2.connect(g2);
  const amp = ctx.createGain();
  const end = adsr(amp.gain, t, dur, 0.2 * vel, 0.07, 0.15, 0.85, 0.16);
  o1.connect(amp);
  g2.connect(amp);
  amp.connect(dest);
  o1.start(t);
  o2.start(t);
  const v = vibrato(g, o1, t, end + 0.03, 9, 5.0, 0.2);
  // a puff of breath
  const ns = g.noiseSource('pink', t);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = Math.min(9000, f * 3);
  bp.Q.value = 1.5;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(FLOOR, t);
  ng.gain.linearRampToValueAtTime(0.05 * vel, t + 0.03);
  ng.gain.exponentialRampToValueAtTime(FLOOR, t + 0.2);
  ns.connect(bp);
  bp.connect(ng);
  ng.connect(dest);
  g.finish(ns, t + 0.22, [bp, ng, ns]);
  g.finish(o1, end + 0.03, [amp, g2, o1, o2], [o2, v]);
}

/** Detuned saw lead with a low-pass. */
export function sawLead(g: Graph, dest: AudioNode, t: number, dur: number, f: number, vel: number): void {
  const ctx = g.ctx;
  const o1 = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  o1.type = o2.type = 'sawtooth';
  o1.frequency.setValueAtTime(f, t);
  o2.frequency.setValueAtTime(f, t);
  o1.detune.value = -9;
  o2.detune.value = 9;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 1.4;
  lp.frequency.setValueAtTime(Math.min(9000, 1200 + 3200 * vel), t);
  lp.frequency.exponentialRampToValueAtTime(Math.min(5000, 900 + 1200 * vel), t + 0.25);
  const amp = ctx.createGain();
  const end = adsr(amp.gain, t, dur, 0.075 * vel, 0.008, 0.1, 0.75, 0.09);
  o1.connect(lp);
  o2.connect(lp);
  lp.connect(amp);
  amp.connect(dest);
  o1.start(t);
  o2.start(t);
  const v = vibrato(g, o1, t, end + 0.03, 9);
  g.finish(o1, end + 0.03, [amp, lp, o1, o2], [o2, v]);
}

const VOWELS: number[][] = [
  [700, 1100, 2600], // ah
  [330, 850, 2250], // oo
  [400, 1900, 2600], // ee-ish
];

/** Pad-like choir: detuned saws through three formant band-passes. */
export function choir(g: Graph, dest: AudioNode, t: number, dur: number, f: number, vel: number, vowel = 0, pan = 0): void {
  const ctx = g.ctx;
  const o1 = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  o1.type = o2.type = 'sawtooth';
  o1.frequency.setValueAtTime(f, t);
  o2.frequency.setValueAtTime(f, t);
  o1.detune.value = -11;
  o2.detune.value = 12;
  const mix = ctx.createGain();
  mix.gain.value = 1;
  o1.connect(mix);
  o2.connect(mix);
  const amp = ctx.createGain();
  const att = Math.min(1.2, Math.max(0.5, dur * 0.3));
  const end = adsr(amp.gain, t, dur, 0.12 * vel, att, 0.6, 0.85, 1.4);
  const fs = VOWELS[Math.abs(Math.round(vowel)) % VOWELS.length];
  const gains = [1, 0.55, 0.28];
  const nodes: AudioNode[] = [mix, amp, o1, o2];
  for (let i = 0; i < 3; i++) {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = fs[i];
    bp.Q.value = 5 + i * 2;
    const gg = ctx.createGain();
    gg.gain.value = gains[i] * (i === 0 ? 1.6 : 1);
    mix.connect(bp);
    bp.connect(gg);
    gg.connect(amp);
    nodes.push(bp, gg);
  }
  let tail: AudioNode = amp;
  if (Math.abs(pan) > 0.01) {
    const pn = ctx.createStereoPanner();
    pn.pan.value = clamp(pan, -1, 1);
    amp.connect(pn);
    tail = pn;
    nodes.push(pn);
  }
  tail.connect(dest);
  o1.start(t);
  o2.start(t);
  const v = vibrato(g, o1, t, end + 0.03, 8, 4.6, 0.3);
  g.finish(o1, end + 0.04, nodes, [o2, v]);
}

// ---------------------------------------------------------------- drums

function noiseHit(g: Graph, dest: AudioNode, t: number, o: { kind?: 'white' | 'pink' | 'brown'; ft: BiquadFilterType; f: number; f2?: number; q?: number; peak: number; a?: number; d: number; f3?: number }): void {
  const src = g.noiseSource(o.kind ?? 'white', t);
  const flt = g.ctx.createBiquadFilter();
  flt.type = o.ft;
  flt.Q.value = o.q ?? 0.8;
  flt.frequency.setValueAtTime(o.f, t);
  if (o.f2) flt.frequency.exponentialRampToValueAtTime(o.f2, t + o.d);
  const amp = g.ctx.createGain();
  const a = Math.max(MIN_RAMP, o.a ?? MIN_RAMP);
  amp.gain.setValueAtTime(FLOOR, t);
  amp.gain.linearRampToValueAtTime(Math.max(0.0005, o.peak), t + a);
  amp.gain.exponentialRampToValueAtTime(FLOOR, t + a + o.d);
  src.connect(flt);
  flt.connect(amp);
  amp.connect(dest);
  g.finish(src, t + a + o.d + 0.03, [flt, amp, src]);
}

function sineHit(g: Graph, dest: AudioNode, t: number, o: { f0: number; f1: number; sweep: number; peak: number; d: number; type?: OscillatorType }): void {
  const osc = g.ctx.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.f0, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + o.sweep);
  const amp = g.ctx.createGain();
  amp.gain.setValueAtTime(FLOOR, t);
  amp.gain.linearRampToValueAtTime(Math.max(0.0005, o.peak), t + MIN_RAMP);
  amp.gain.exponentialRampToValueAtTime(FLOOR, t + MIN_RAMP + o.d);
  osc.connect(amp);
  amp.connect(dest);
  osc.start(t);
  g.finish(osc, t + MIN_RAMP + o.d + 0.03, [amp, osc]);
}

export type DrumId = 'kick' | 'snare' | 'hat' | 'ohat' | 'clap' | 'tom' | 'tomlo' | 'rim' | 'shaker' | 'crash' | 'kick2';

export function drum(g: Graph, dest: AudioNode, t: number, id: DrumId, vel: number): void {
  switch (id) {
    case 'kick':
      sineHit(g, dest, t, { f0: 150, f1: 42, sweep: 0.09, peak: 0.5 * vel, d: 0.22 });
      noiseHit(g, dest, t, { ft: 'lowpass', f: 1800, peak: 0.06 * vel, d: 0.02 });
      break;
    case 'kick2': // tighter, punchier
      sineHit(g, dest, t, { f0: 190, f1: 52, sweep: 0.06, peak: 0.46 * vel, d: 0.14 });
      noiseHit(g, dest, t, { ft: 'highpass', f: 2200, peak: 0.06 * vel, d: 0.015 });
      break;
    case 'snare':
      sineHit(g, dest, t, { f0: 240, f1: 170, sweep: 0.05, peak: 0.2 * vel, d: 0.1, type: 'triangle' });
      noiseHit(g, dest, t, { ft: 'bandpass', f: 3400, q: 0.7, peak: 0.3 * vel, d: 0.15 });
      break;
    case 'hat':
      noiseHit(g, dest, t, { ft: 'highpass', f: 7200, q: 0.6, peak: 0.11 * vel, d: 0.04 });
      break;
    case 'ohat':
      noiseHit(g, dest, t, { ft: 'highpass', f: 6500, q: 0.6, peak: 0.1 * vel, d: 0.2 });
      break;
    case 'clap':
      for (let i = 0; i < 3; i++) noiseHit(g, dest, t + i * 0.011, { ft: 'bandpass', f: 1300, q: 1.1, peak: 0.2 * vel, d: i === 2 ? 0.16 : 0.025 });
      break;
    case 'tom':
      sineHit(g, dest, t, { f0: 260, f1: 150, sweep: 0.12, peak: 0.34 * vel, d: 0.22 });
      break;
    case 'tomlo':
      sineHit(g, dest, t, { f0: 160, f1: 90, sweep: 0.14, peak: 0.38 * vel, d: 0.3 });
      break;
    case 'rim':
      sineHit(g, dest, t, { f0: 1700, f1: 1100, sweep: 0.02, peak: 0.12 * vel, d: 0.03, type: 'square' });
      noiseHit(g, dest, t, { ft: 'highpass', f: 3000, peak: 0.07 * vel, d: 0.03 });
      break;
    case 'shaker':
      noiseHit(g, dest, t, { ft: 'bandpass', f: 6200, q: 1.2, peak: 0.07 * vel, a: 0.012, d: 0.05 });
      break;
    case 'crash':
      noiseHit(g, dest, t, { ft: 'highpass', f: 4200, q: 0.5, peak: 0.11 * vel, d: 1.3 });
      break;
  }
}

// ---------------------------------------------------------------- dispatcher

export interface InstSpec {
  name: string;
  param: number;
}

const specCache = new Map<string, InstSpec>();
export function parseInst(s: string): InstSpec {
  let r = specCache.get(s);
  if (!r) {
    const [name, p] = s.split(':');
    r = { name, param: p === undefined ? NaN : Number(p) };
    specCache.set(s, r);
  }
  return r;
}

/** Play one pitched note on a named instrument. */
export function playNote(g: Graph, spec: InstSpec, dest: AudioNode, t: number, dur: number, midi: number, vel: number): void {
  const f = mtof(midi);
  const p = spec.param;
  switch (spec.name) {
    case 'pulse':
      pulse(g, dest, t, dur, f, vel, Number.isNaN(p) ? 0.5 : p);
      break;
    case 'pulsev': // pulse with vibrato
      pulse(g, dest, t, dur, f, vel, Number.isNaN(p) ? 0.25 : p, 14);
      break;
    case 'tri':
      tri(g, dest, t, dur, f, vel);
      break;
    case 'sub':
      sub(g, dest, t, dur, f, vel);
      break;
    case 'sawbass':
      sawBass(g, dest, t, dur, f, vel, Number.isNaN(p) ? 1 : p);
      break;
    case 'pad':
      padNote(g, dest, t, dur, f, vel, Number.isNaN(p) ? 0.4 : p, 0.9, 380, 2600, 0);
      break;
    case 'brass':
      brass(g, dest, t, dur, f, vel);
      break;
    case 'flute':
      flute(g, dest, t, dur, f, vel);
      break;
    case 'sawlead':
      sawLead(g, dest, t, dur, f, vel);
      break;
    case 'choir':
      choir(g, dest, t, dur, f, vel, Number.isNaN(p) ? 0 : p);
      break;
    default: {
      const fm = FM_SPECS[spec.name];
      if (fm) fmVoice(g, dest, t, dur, f, vel, fm);
      else pulse(g, dest, t, dur, f, vel, 0.5);
    }
  }
}
