// Small helpers shared by the audio engine: seeded PRNG, pitch maths, generated buffers.
// No Math.random anywhere in src/audio: cosmetic variation uses a seeded generator.

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const mtof = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);
export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);
export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const finite = (x: number, fallback = 0): number => (Number.isFinite(x) ? x : fallback);

/** Fold a midi note into [lo, lo+12). */
export function toRange(n: number, lo: number): number {
  while (n < lo) n += 12;
  while (n >= lo + 12) n -= 12;
  return n;
}

export type NoiseKind = 'white' | 'pink' | 'brown';

/** A seamless looping noise buffer (end cross-faded into the start). */
export function makeNoiseBuffer(ctx: BaseAudioContext, seconds: number, kind: NoiseKind, seed: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  const r = mulberry32(seed);
  if (kind === 'white') {
    for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
  } else if (kind === 'pink') {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = r() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
  } else {
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = r() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    }
  }
  // normalise then cross-fade the seam
  let peak = 0;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(d[i]));
  const norm = peak > 0 ? 0.95 / peak : 1;
  for (let i = 0; i < len; i++) d[i] *= norm;
  const xf = Math.min(Math.floor(ctx.sampleRate * 0.2), Math.floor(len / 4));
  for (let i = 0; i < xf; i++) {
    const a = i / xf; // 0 -> 1
    const head = d[i];
    const tail = d[len - xf + i];
    // fade tail out, head in (equal power); result stored in the tail region, head region untouched
    d[len - xf + i] = tail * Math.cos(a * Math.PI * 0.5) + head * Math.sin(a * Math.PI * 0.5);
  }
  return buf;
}

/** Generated stereo impulse response: pre-delay, exponential decay, progressive high-frequency damping. */
export function makeImpulse(ctx: BaseAudioContext, seconds: number, seed: number, brightness = 0.7): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, len, sr);
  const pre = Math.floor(sr * 0.014);
  const k = 6.9 / seconds; // -60 dB at `seconds`
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const r = mulberry32(seed + ch * 7919);
    let lp = 0;
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / sr;
      const env = Math.exp(-k * t);
      const alpha = clamp(brightness * Math.exp(-t * 1.6) + 0.06, 0.05, 1);
      lp += (r() * 2 - 1 - lp) * alpha;
      // soft attack so the tail does not click in
      const att = Math.min(1, (i - pre) / (sr * 0.004));
      d[i] = lp * env * att;
    }
  }
  return buf;
}

export function softClipCurve(n = 4097, ceiling = 0.89): Float32Array {
  // Transparent below the knee, then a smooth tanh shoulder. Input is clamped to [-1, 1] by the
  // WaveShaper, so the output can never exceed the value at |x| = 1 (about -1.4 dBFS).
  const knee = 0.6;
  const span = ceiling - knee;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const ax = Math.abs(x);
    const y = ax <= knee ? ax : knee + span * Math.tanh((ax - knee) / span);
    c[i] = x < 0 ? -y : y;
  }
  return c;
}

/** Hold a param's current value at `now` so that later ramps start from it (cancelAndHold where available). */
export function holdParam(p: AudioParam, now: number): void {
  const anyP = p as AudioParam & { cancelAndHoldAtTime?: (t: number) => AudioParam };
  if (typeof anyP.cancelAndHoldAtTime === 'function') {
    anyP.cancelAndHoldAtTime(now);
  } else {
    const v = p.value;
    p.cancelScheduledValues(now);
    p.setValueAtTime(Number.isFinite(v) ? v : 0, now);
  }
}

/** Smoothly move a param to `v` over `tc` (time constant), starting from its current value. */
export function glide(p: AudioParam, v: number, now: number, tc = 0.05): void {
  holdParam(p, now);
  p.setTargetAtTime(finite(v), now, Math.max(0.005, tc));
}
