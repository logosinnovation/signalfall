// The fixed audio graph: buses, effects, master chain, shared buffers and voice accounting.
//
//   trackGain(s) -> musicBus ----------------\
//   musicRev (convolver) -> musicBus          \
//   musicDelay (ping-pong) -> musicBus         -> duck -> pre
//   sfxBus, jingleBus, ambBus ----------------/          |
//                                                        v
//   pre -> muffle (low-pass) -> compressor -> trim (cancels compressor make-up) -> soft-clip shaper -> master -> destination
//
// Gain staging: the compressor tames dense passages and the shaper guarantees that nothing leaves
// the graph above about -1.4 dBFS (the shaper curve tops out at 0.855), whatever the sum of the buses is.

import { makeImpulse, makeNoiseBuffer, softClipCurve, mulberry32, glide, clamp } from './util';
import type { NoiseKind } from './util';

export const MUSIC_TRIM = 0.5;
export const SFX_TRIM = 0.9;
export const AMB_TRIM = 0.42;
export const MAX_VOICES = 240;

export class Graph {
  readonly ctx: AudioContext;
  readonly pre: GainNode;
  readonly duck: GainNode;
  readonly musicBus: GainNode;
  readonly sfxBus: GainNode;
  readonly jingleBus: GainNode;
  readonly ambBus: GainNode;
  readonly muffle: BiquadFilterNode;
  readonly comp: DynamicsCompressorNode;
  readonly trim: GainNode;
  readonly shaper: WaveShaperNode;
  readonly master: GainNode;
  readonly analyser: AnalyserNode;
  /** Inputs of the effect sends. */
  readonly musicRev: GainNode;
  readonly musicDel: GainNode;
  readonly sfxRev: GainNode;
  readonly noise: Record<NoiseKind, AudioBuffer>;
  /** Cosmetic random source (seeded). */
  readonly rnd: () => number;
  active = 0;

  private readonly delayL: DelayNode;
  private readonly delayR: DelayNode;
  private readonly pulseWaves = new Map<number, PeriodicWave>();
  private vol = { master: 0.9, music: 0.8, sfx: 0.9 };
  private muffleX = 0;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.rnd = mulberry32(0x5167a1);
    const mk = (v: number): GainNode => {
      const n = ctx.createGain();
      n.gain.value = v;
      return n;
    };
    this.pre = mk(1);
    this.duck = mk(1);
    this.musicBus = mk(MUSIC_TRIM * this.vol.music);
    this.sfxBus = mk(SFX_TRIM * this.vol.sfx);
    this.jingleBus = mk(SFX_TRIM * this.vol.sfx * 0.9);
    this.ambBus = mk(AMB_TRIM * this.vol.sfx);
    this.musicBus.connect(this.duck);
    this.duck.connect(this.pre);
    this.sfxBus.connect(this.pre);
    this.jingleBus.connect(this.pre);
    this.ambBus.connect(this.pre);

    this.muffle = ctx.createBiquadFilter();
    this.muffle.type = 'lowpass';
    this.muffle.frequency.value = Math.min(20000, ctx.sampleRate * 0.45);
    this.muffle.Q.value = 0.5;

    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -16;
    this.comp.knee.value = 14;
    this.comp.ratio.value = 4;
    this.comp.attack.value = 0.004;
    this.comp.release.value = 0.22;

    // DynamicsCompressorNode adds automatic make-up gain (about +7 dB for these settings); the trim cancels it
    // so that gain staging is what the numbers in this file say.
    this.trim = ctx.createGain();
    this.trim.gain.value = 0.5;
    this.shaper = ctx.createWaveShaper();
    this.shaper.curve = softClipCurve() as Float32Array<ArrayBuffer>;
    this.shaper.oversample = 'none'; // oversampling could overshoot the curve ceiling

    this.master = mk(this.vol.master);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;

    this.pre.connect(this.muffle);
    this.muffle.connect(this.comp);
    this.comp.connect(this.trim);
    this.trim.connect(this.shaper);
    this.shaper.connect(this.master);
    this.master.connect(ctx.destination);
    this.shaper.connect(this.analyser);

    this.noise = {
      white: makeNoiseBuffer(ctx, 3, 'white', 11),
      pink: makeNoiseBuffer(ctx, 4, 'pink', 23),
      brown: makeNoiseBuffer(ctx, 4, 'brown', 37),
    };

    // music reverb: long, warm
    this.musicRev = mk(1);
    const conv = ctx.createConvolver();
    conv.buffer = makeImpulse(ctx, 2.8, 101, 0.55);
    const revOut = mk(0.9);
    this.musicRev.connect(conv);
    conv.connect(revOut);
    revOut.connect(this.musicBus);

    // sfx reverb: short, brighter
    this.sfxRev = mk(1);
    const conv2 = ctx.createConvolver();
    conv2.buffer = makeImpulse(ctx, 1.25, 202, 0.8);
    const rev2Out = mk(0.8);
    this.sfxRev.connect(conv2);
    conv2.connect(rev2Out);
    rev2Out.connect(this.sfxBus);

    // tempo-synced ping-pong delay
    this.musicDel = mk(1);
    this.delayL = ctx.createDelay(2);
    this.delayR = ctx.createDelay(2);
    this.delayL.delayTime.value = 0.375;
    this.delayR.delayTime.value = 0.375;
    const fbL = mk(0.42);
    const fbR = mk(0.42);
    const lpL = ctx.createBiquadFilter();
    const lpR = ctx.createBiquadFilter();
    lpL.type = lpR.type = 'lowpass';
    lpL.frequency.value = lpR.frequency.value = 3200;
    const panL = ctx.createStereoPanner();
    const panR = ctx.createStereoPanner();
    panL.pan.value = -0.7;
    panR.pan.value = 0.7;
    const delOut = mk(0.75);
    this.musicDel.connect(this.delayL);
    this.delayL.connect(fbL);
    fbL.connect(lpL);
    lpL.connect(this.delayR);
    this.delayR.connect(fbR);
    fbR.connect(lpR);
    lpR.connect(this.delayL);
    this.delayL.connect(panL);
    this.delayR.connect(panR);
    panL.connect(delOut);
    panR.connect(delOut);
    delOut.connect(this.musicBus);
  }

  /** Cached band-limited pulse wave for a duty cycle (quantised to 1/64). */
  pulseWave(duty: number): PeriodicWave {
    const q = Math.round(clamp(duty, 0.04, 0.96) * 64) / 64;
    let w = this.pulseWaves.get(q);
    if (!w) {
      const n = 48;
      const re = new Float32Array(n + 1);
      const im = new Float32Array(n + 1);
      for (let k = 1; k <= n; k++) {
        re[k] = Math.sin(2 * Math.PI * k * q) / (Math.PI * k);
        im[k] = (1 - Math.cos(2 * Math.PI * k * q)) / (Math.PI * k);
      }
      w = this.ctx.createPeriodicWave(re, im);
      this.pulseWaves.set(q, w);
    }
    return w;
  }

  /** Delay time follows the current track: dotted eighth note. */
  setTempo(bpm: number): void {
    const t = clamp((60 / bpm) * 0.75, 0.1, 1.9);
    const now = this.ctx.currentTime;
    this.delayL.delayTime.setTargetAtTime(t, now, 0.15);
    this.delayR.delayTime.setTargetAtTime(t, now, 0.15);
  }

  setVolumes(v: { master?: number; music?: number; sfx?: number }): void {
    const now = this.ctx.currentTime;
    if (v.master !== undefined) this.vol.master = clamp(v.master, 0, 1);
    if (v.music !== undefined) this.vol.music = clamp(v.music, 0, 1);
    if (v.sfx !== undefined) this.vol.sfx = clamp(v.sfx, 0, 1);
    glide(this.master.gain, this.vol.master, now, 0.03);
    glide(this.musicBus.gain, MUSIC_TRIM * this.vol.music, now, 0.03);
    glide(this.sfxBus.gain, SFX_TRIM * this.vol.sfx, now, 0.03);
    glide(this.jingleBus.gain, SFX_TRIM * this.vol.sfx * 0.9, now, 0.03);
    glide(this.ambBus.gain, AMB_TRIM * this.vol.sfx, now, 0.03);
  }

  /** 0..1 : 20 kHz down to about 450 Hz, exponential. */
  setMuffle(x: number): void {
    this.muffleX = clamp(x, 0, 1);
    const top = Math.min(20000, this.ctx.sampleRate * 0.45);
    const f = top * Math.pow(450 / top, this.muffleX);
    glide(this.muffle.frequency, f, this.ctx.currentTime, 0.06);
    this.muffle.Q.setTargetAtTime(0.5 + this.muffleX * 0.7, this.ctx.currentTime, 0.06);
  }

  /** Duck the music bus: used under jingles. */
  duckMusic(level: number, holdSeconds: number, release = 0.5): void {
    const now = this.ctx.currentTime;
    const p = this.duck.gain;
    glide(p, level, now, 0.04);
    p.setTargetAtTime(1, now + Math.max(0.05, holdSeconds), Math.max(0.05, release / 3));
  }

  /** Reserve a voice slot; returns false when the budget is spent. */
  take(priority = 1): boolean {
    const cap = priority >= 2 ? MAX_VOICES + 40 : priority === 1 ? MAX_VOICES : MAX_VOICES - 70;
    if (this.active >= cap) return false;
    return true;
  }

  /** Stop `src` at tEnd and disconnect `nodes` afterwards; counts the voice. */
  finish(src: AudioScheduledSourceNode, tEnd: number, nodes: AudioNode[], others: AudioScheduledSourceNode[] = []): void {
    this.active++;
    src.stop(tEnd);
    for (const o of others) o.stop(tEnd);
    src.onended = () => {
      this.active--;
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          /* already disconnected */
        }
      }
    };
  }

  /** Looping noise source with a random read offset. */
  noiseSource(kind: NoiseKind, t: number, loop = true): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise[kind];
    s.loop = loop;
    // the buffer's tail is cross-faded into its first 0.2 s, so the loop must restart after that region
    if (loop) s.loopStart = 0.2;
    const off = 0.2 + this.rnd() * Math.max(0.1, s.buffer.duration - 0.9);
    s.start(t, off);
    return s;
  }
}
