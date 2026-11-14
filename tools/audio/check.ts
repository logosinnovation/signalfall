// Offline checks for src/audio. Run:  npx tsx tools/audio/check.ts
//   1. every track compiles without notation issues and every loop body is at least 60 s
//   2. the "unanswered signal" motif rises, ends off the tonic (title) and resolves (ending)
//   3. a smoke test: a fake AudioContext drives createAudio() through every id and rejects bad parameter values
// Exits with a non-zero code on any failure.

import { MUSIC_IDS, JINGLE_IDS, SFX_IDS, AMBIENCE_IDS, VOICE_IDS } from '../../src/contracts/audio';
import { compileTrack, MODES, secondsOf } from '../../src/audio/notation';
import { TRACKS } from '../../src/audio/tracks';
import { CALL } from '../../src/audio/tracks/story';

let failures = 0;
const fail = (msg: string): void => {
  failures++;
  console.log('  FAIL ' + msg);
};

// ------------------------------------------------------------------ 1. composition
console.log('Tracks');
for (const id of MUSIC_IDS) {
  const def = TRACKS[id];
  if (!def) {
    fail(`${id}: missing`);
    continue;
  }
  const issues: string[] = [];
  const comp = compileTrack(def, issues);
  for (const i of issues) fail(`${id}: ${i}`);
  const total = secondsOf(def, comp, 0, def.form.length);
  const loop = secondsOf(def, comp, def.loopFrom, def.form.length);
  let notes = 0;
  const layers = new Set<string>();
  for (const s of comp.sections.values()) {
    for (const e of s.ev) {
      if (!e) continue;
      for (const x of e) {
        notes++;
        layers.add(x.layer);
      }
    }
  }
  const ok = loop >= 60;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${id.padEnd(15)} bpm ${String(def.bpm).padStart(3)}  total ${total.toFixed(1).padStart(6)} s  loop ${loop.toFixed(1).padStart(6)} s  events ${notes}  layers ${[...layers].join(',')}`);
  if (!ok) failures++;
  // layer instrument coverage
  for (const sec of Object.values(def.sections)) {
    for (const l of ['lead', 'harm', 'fx', 'pad', 'bass', 'drive', 'arp'] as const) {
      const used = (sec as unknown as Record<string, unknown>)[l];
      if (used && !(sec.inst?.[l] ?? def.inst[l])) fail(`${id}: layer ${l} used without instrument`);
    }
  }
}

// ------------------------------------------------------------------ 2. the motif
console.log('Motif');
{
  const degs = CALL.split(/\s+/).map((t) => {
    const m = /^([1-7])(['\,]*)/.exec(t)!;
    return Number(m[1]) - 1 + 7 * ((m[2].match(/'/g)?.length ?? 0) - (m[2].match(/,/g)?.length ?? 0));
  });
  const rising = degs.every((d, i) => i === 0 || d > degs[i - 1]);
  const last = ((degs[degs.length - 1] % 7) + 7) % 7;
  console.log(`  call = ${CALL}   scale-degree indices ${degs.join(' ')}`);
  if (degs.length !== 5) fail('call must have 5 notes');
  if (!rising) fail('call must rise');
  if (last === 0) fail('call must not end on the tonic');
  const ans = TRACKS.ending.phrases.ans;
  if (!/1'h\.$/.test(ans)) fail('ending answer must land on the tonic');
  console.log('  ok: rises, ends on degree ' + (last + 1) + ' (unresolved); ending lands on 1');
  void MODES;
}

// ------------------------------------------------------------------ 2b. harmony report (informational)
const NN = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
console.log('Harmony: lead/harm notes on beats that clash with the chord (a semitone from a chord tone, not a chord tone)');
{
  for (const id of MUSIC_IDS) {
    const def = TRACKS[id];
    const comp = compileTrack(def, []);
    let beats = 0;
    let chordTone = 0;
    const clashes: string[] = [];
    for (const name of new Set(def.form)) {
      const sec = comp.sections.get(name);
      if (!sec) continue;
      for (let s = 0; s < sec.steps; s++) {
        const evs = sec.ev[s];
        if (!evs || s % 4 !== 0) continue;
        const c = sec.chordAt[s];
        if (!c) continue;
        const pcs = c.ints.map((i) => (def.key + c.root + i) % 12);
        for (const e of evs) {
          if (e.layer !== 'lead' && e.layer !== 'harm') continue;
          if (e.steps < 3) continue;
          const pc = e.notes[0] % 12;
          beats++;
          if (pcs.includes(pc)) {
            chordTone++;
            continue;
          }
          const semi = pcs.some((p) => Math.abs(((p - pc + 18) % 12) - 6) === 1);
          if (semi) clashes.push(`${e.layer[0]}${name}:${Math.floor(s / 16) + 1}.${(s % 16) / 4 + 1}[${NN[pc]}/${NN[(def.key + c.root) % 12]}${c.ints.length > 3 ? '7' : ''}]`);
        }
      }
    }
    console.log(`  ${id.padEnd(15)} ${chordTone}/${beats} on chord tones; semitone clashes: ${clashes.length ? clashes.slice(0, 40).join(' ') : 'none'}`);
  }
}

// ------------------------------------------------------------------ 3. smoke test with a fake AudioContext
console.log('Smoke test');

class FakeParam {
  value = 0;
  private lastT = -1;
  private check(v: number, what: string, t?: number): void {
    if (!Number.isFinite(v)) throw new Error(`non-finite value in ${what}`);
    if (t !== undefined && !Number.isFinite(t)) throw new Error(`non-finite time in ${what}`);
  }
  setValueAtTime(v: number, t: number): this { this.check(v, 'setValueAtTime', t); this.lastT = t; this.value = v; return this; }
  linearRampToValueAtTime(v: number, t: number): this { this.check(v, 'linearRamp', t); this.value = v; return this; }
  exponentialRampToValueAtTime(v: number, t: number): this {
    this.check(v, 'expRamp', t);
    if (v <= 0) throw new Error('exponentialRamp to non-positive value ' + v);
    this.value = v;
    return this;
  }
  setTargetAtTime(v: number, t: number, tc: number): this { this.check(v, 'setTarget', t); if (!(tc > 0)) throw new Error('setTarget time constant must be > 0'); this.value = v; return this; }
  cancelScheduledValues(): this { return this; }
  cancelAndHoldAtTime(): this { return this; }
}

const stops: { t: number; node: Record<string, unknown> }[] = [];
let nodeCount = 0;
let peakLive = 0;
let liveSources = 0;
const nodeLog = { created: 0, started: 0, stopped: 0 };

function makeNode(kind: string): Record<string, unknown> {
  nodeCount++;
  nodeLog.created++;
  const target: Record<string, unknown> = {
    __kind: kind,
    connect(x: unknown) { return x; },
    disconnect() { /* noop */ },
    start(t?: number) {
      if (t !== undefined && !Number.isFinite(t)) throw new Error('start time not finite');
      nodeLog.started++;
      liveSources++;
    },
    stop(t?: number) {
      if (t !== undefined && !Number.isFinite(t)) throw new Error('stop time not finite');
      nodeLog.stopped++;
      liveSources--;
      stops.push({ t: t ?? 0, node: target });
    },
    setPeriodicWave() { /* noop */ },
    type: 'sine',
    oversample: 'none',
    curve: null,
    buffer: null,
    loop: false,
    fftSize: 1024,
    frequencyBinCount: 512,
    getFloatTimeDomainData(a: Float32Array) { a.fill(0); },
    getByteTimeDomainData(a: Uint8Array) { a.fill(128); },
    onended: null,
  };
  return new Proxy(target, {
    get(t, p: string) {
      if (p in t) return t[p];
      // any other property is an AudioParam
      const prm = new FakeParam();
      t[p] = prm;
      return prm;
    },
    set(t, p: string, v: unknown) {
      t[p] = v;
      return true;
    },
  });
}

class FakeBuffer {
  private ch: Float32Array[];
  constructor(public numberOfChannels: number, public length: number, public sampleRate: number) {
    this.ch = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  }
  get duration(): number { return this.length / this.sampleRate; }
  getChannelData(i: number): Float32Array { return this.ch[i]; }
}

class FakeCtx {
  constructor() { (globalThis as unknown as Record<string, unknown>).__lastFakeCtx = this; }
  currentTime = 0;
  sampleRate = 48000;
  state = 'running';
  destination = makeNode('dest');
  resume(): Promise<void> { return Promise.resolve(); }
  addEventListener(): void { /* noop */ }
  createBuffer(c: number, l: number, sr: number): FakeBuffer { return new FakeBuffer(c, l, sr); }
  createPeriodicWave(re: Float32Array, im: Float32Array): object {
    for (const x of re) if (!Number.isFinite(x)) throw new Error('bad wave');
    for (const x of im) if (!Number.isFinite(x)) throw new Error('bad wave');
    return {};
  }
  createGain() { return makeNode('gain'); }
  createOscillator() { return makeNode('osc'); }
  createBiquadFilter() { return makeNode('biquad'); }
  createBufferSource() { return makeNode('bufsrc'); }
  createDynamicsCompressor() { return makeNode('comp'); }
  createWaveShaper() { return makeNode('shaper'); }
  createConvolver() { return makeNode('conv'); }
  createDelay() { return makeNode('delay'); }
  createStereoPanner() { return makeNode('pan'); }
  createAnalyser() { return makeNode('analyser'); }
  createChannelMerger() { return makeNode('merger'); }
}

const g = globalThis as unknown as Record<string, unknown>;
g.AudioContext = FakeCtx;
g.window = g;
const timers: { fn: () => void; ms: number }[] = [];
g.setInterval = (fn: () => void, ms: number) => { timers.push({ fn, ms }); return timers.length; };
g.clearInterval = () => { /* noop */ };

const { createAudio, getAudioDebug } = await import('../../src/audio/index');
const warnings: string[] = [];
const origWarn = console.warn;
const origErr = console.error;
let errors = 0;
console.warn = (...a: unknown[]) => { warnings.push(a.join(' ')); };
console.error = (...a: unknown[]) => { errors++; origErr(...a); };

try {
  const audio = createAudio();
  // before unlock everything is a safe no-op
  for (const id of SFX_IDS) audio.sfx(id);
  audio.playMusic('title');
  audio.setIntensity(0.5);
  audio.setMuffle(0.4);
  audio.ambience('wind');
  audio.update(0.016);
  audio.unlock();
  if (!audio.unlocked) fail('unlock did not take');
  const ctx = (g as { __lastFakeCtx?: FakeCtx }).__lastFakeCtx;
  const pump = (seconds: number): void => {
    const step = 0.016;
    for (let t = 0; t < seconds; t += step) {
      if (ctx) ctx.currentTime += step;
      audio.update(step);
      for (const tm of timers) tm.fn();
      if (ctx) {
        for (let i = stops.length - 1; i >= 0; i--) {
          if (stops[i].t <= ctx.currentTime) {
            const n = stops[i].node;
            stops.splice(i, 1);
            if (typeof n.onended === 'function') (n.onended as () => void)();
          }
        }
      }
      peakLive = Math.max(peakLive, stops.length);
    }
  };
  pump(2);
  for (const id of MUSIC_IDS) {
    audio.playMusic(id, { fade: 0.3 });
    audio.setIntensity(0);
    pump(3);
    peakLive = 0;
    audio.setIntensity(1);
    pump(12);
    console.log(`  voices scheduled at full intensity (incl. 1.4 s lookahead): peak ${peakLive}  ${id}`);
  }
  audio.playMusic('combat', { restart: true });
  pump(2);
  audio.stopMusic(0.5);
  pump(2);
  for (const id of JINGLE_IDS) { audio.jingle(id); pump(0.5); }
  for (const id of SFX_IDS) { audio.sfx(id, { volume: 0.8, pitch: 1.1, pan: -0.3 }); pump(0.1); }
  for (const id of AMBIENCE_IDS) { audio.ambience(id, 0.3); pump(2); }
  audio.ambience(null, 0.2);
  pump(1);
  for (const v of VOICE_IDS) { audio.voice(v, 1.2); pump(0.1); }
  audio.setVolumes({ master: 0.5, music: 0.3, sfx: 1 });
  audio.setMuffle(1);
  audio.setMuffle(0);
  // hidden-tab style jump: a long stall must not burst or throw
  audio.playMusic('title', { restart: true });
  pump(1);
  if (ctx) ctx.currentTime += 120;
  pump(2);
  // ---- contract behaviour
  {
    const a2 = createAudio();
    a2.setIntensity(0.7);
    a2.setVolumes({ music: 0.5 });
    a2.playMusic('title'); // before unlock: remembered
    a2.playMusic('earth'); // the last request wins
    a2.unlock();
    a2.unlock(); // repeated unlock is safe
    const ctx2 = (g as { __lastFakeCtx?: FakeCtx }).__lastFakeCtx as FakeCtx;
    const dbg2 = getAudioDebug(a2);
    const run2 = (sec: number): void => {
      for (let t = 0; t < sec; t += 0.016) {
        ctx2.currentTime += 0.016;
        a2.update(0.016);
        for (const tm of timers) tm.fn();
      }
    };
    run2(0.5);
    if (dbg2?.info()?.id !== 'earth') fail('music requested before unlock should start on unlock (last request wins)');
    if (dbg2?.info()?.intensity !== 0.7) fail('intensity set before unlock should be applied on unlock');
    const players = dbg2?.info()?.players;
    a2.playMusic('earth');
    run2(0.2);
    if (dbg2?.info()?.players !== players) fail('re-requesting the playing track must be a no-op');
    a2.playMusic('earth', { restart: true });
    if ((dbg2?.info()?.players ?? 0) <= (players ?? 0)) fail('restart:true must start a fresh player');
    a2.stopMusic(0.2);
    run2(0.5);
    if (dbg2?.info()?.id !== null) fail('stopMusic should clear the current track');
    a2.playMusic('earth');
    run2(0.2);
    if (dbg2?.info()?.id !== 'earth') fail('a stopped track must be playable again');
    a2.ambience('wind');
    run2(0.2);
    if (dbg2?.ambience() !== 'wind') fail('ambience should switch');
    a2.ambience(null);
    if (dbg2?.ambience() !== null) fail('ambience(null) should stop the bed');
    console.log('  ok: contract behaviour (pre-unlock memory, no-op re-request, restart, stop/replay, ambience)');
  }
  console.log(`  ok: all ids ran. nodes created ${nodeCount}, sources started ${nodeLog.started}, peak simultaneously scheduled ${peakLive}`);
} catch (e) {
  fail('smoke test threw: ' + (e instanceof Error ? e.stack : String(e)));
}
console.warn = origWarn;
console.error = origErr;
if (warnings.length) {
  console.log('  warnings:');
  for (const w of warnings.slice(0, 20)) console.log('   - ' + w);
  failures += warnings.length;
}
if (errors) failures += errors;

console.log(failures ? `\n${failures} problem(s)` : '\nall checks passed');
process.exit(failures ? 1 : 0);
