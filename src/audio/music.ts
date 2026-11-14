// Music sequencer: lookahead scheduler on AudioContext time, intensity layers, crossfades.
//
// Design notes
// - The clock is ctx.currentTime, never accumulated dt. pump() is driven both by a setInterval and by update(),
//   and schedules HORIZON seconds ahead, so a throttled hidden tab (about 1 Hz timers) still has notes queued.
// - If the scheduler ever falls behind (suspended context, long stall) it skips the missed steps instead of bursting.
// - Intensity, crossfades and stop act on live gain nodes (per layer / per track), never on queued notes, so they
//   respond immediately even though notes are queued up to HORIZON seconds ahead.

import type { Graph } from './graph';
import { clamp, clamp01, glide, holdParam, mtof, mulberry32 } from './util';
import { compileTrack, LAYERS } from './notation';
import type { Compiled, CSection, Ev, LayerId, LayerMix, TrackDef } from './notation';
import { drum, padNote, choir, parseInst, playNote } from './instruments';
import { getTrack } from './tracks';
import type { MusicId } from '../contracts/audio';

export const HORIZON = 1.4;

const DEFAULT_MIX: Record<LayerId, Required<LayerMix>> = {
  lead: { g: 1, rev: 0.28, del: 0.22 },
  harm: { g: 0.8, rev: 0.3, del: 0.15 },
  pad: { g: 0.85, rev: 0.5, del: 0 },
  bass: { g: 1, rev: 0, del: 0 },
  drive: { g: 0.9, rev: 0, del: 0 },
  arp: { g: 0.75, rev: 0.22, del: 0.38 },
  drums: { g: 1, rev: 0.1, del: 0 },
  perc: { g: 0.8, rev: 0.08, del: 0 },
  fx: { g: 0.85, rev: 0.45, del: 0.3 },
};

interface LayerNodes {
  in: GainNode;
  rev: GainNode;
  del: GainNode;
  mix: Required<LayerMix>;
}

const compiledCache = new Map<MusicId, Compiled>();
export function getCompiled(id: MusicId): Compiled | null {
  const def = getTrack(id);
  if (!def) return null;
  let c = compiledCache.get(id);
  if (!c) {
    const issues: string[] = [];
    c = compileTrack(def, issues);
    if (issues.length) console.warn(`[audio] ${issues.length} notation issue(s) in "${id}": ${issues.slice(0, 3).join('; ')}`);
    compiledCache.set(id, c);
  }
  return c;
}

class Player {
  readonly out: GainNode;
  readonly trackRev: GainNode;
  readonly trackDel: GainNode;
  readonly layers = {} as Record<LayerId, LayerNodes>;
  readonly stepDur: number;
  retired = false;
  retiredAt = 0;
  secIdx = 0;
  step = 0;
  next: number;
  loops = 0;
  private readonly sections: CSection[];
  private readonly rng: () => number;

  constructor(
    private readonly g: Graph,
    readonly id: MusicId,
    readonly def: TrackDef,
    comp: Compiled,
    startAt: number,
    fadeIn: number,
    intensity: number,
  ) {
    const ctx = g.ctx;
    this.stepDur = 60 / def.bpm / 4;
    this.next = startAt;
    this.rng = mulberry32((def.seed ?? 1) * 2654435761);
    this.sections = def.form.map((n) => comp.sections.get(n) as CSection);
    this.out = ctx.createGain();
    this.out.gain.setValueAtTime(0, ctx.currentTime);
    this.out.gain.linearRampToValueAtTime(1, ctx.currentTime + Math.max(0.02, fadeIn));
    this.out.connect(g.musicBus);
    this.trackRev = ctx.createGain();
    this.trackDel = ctx.createGain();
    this.trackRev.connect(g.musicRev);
    this.trackDel.connect(g.musicDel);
    for (const l of LAYERS) {
      const mix = { ...DEFAULT_MIX[l], ...(def.mix?.[l] ?? {}) };
      const inn = ctx.createGain();
      const rev = ctx.createGain();
      const del = ctx.createGain();
      rev.gain.value = mix.rev;
      del.gain.value = mix.del;
      inn.gain.value = 0;
      inn.connect(this.out);
      inn.connect(rev);
      inn.connect(del);
      rev.connect(this.trackRev);
      del.connect(this.trackDel);
      this.layers[l] = { in: inn, rev, del, mix };
    }
    // send buses follow the track fade
    this.trackRev.gain.setValueAtTime(0, ctx.currentTime);
    this.trackRev.gain.linearRampToValueAtTime(1, ctx.currentTime + Math.max(0.02, fadeIn));
    this.trackDel.gain.setValueAtTime(0, ctx.currentTime);
    this.trackDel.gain.linearRampToValueAtTime(1, ctx.currentTime + Math.max(0.02, fadeIn));
    this.applyIntensity(intensity, true);
  }

  tierGain(l: LayerId, x: number): number {
    const t = this.def.tiers?.[l];
    if (!t) return 1;
    const [lo, hi] = t;
    if (lo === hi) return x >= lo ? 1 : 0;
    return clamp01((x - lo) / (hi - lo));
  }

  applyIntensity(x: number, immediate = false): void {
    const now = this.g.ctx.currentTime;
    for (const l of LAYERS) {
      const L = this.layers[l];
      const v = L.mix.g * this.tierGain(l, x);
      if (immediate) L.in.gain.setValueAtTime(v, now);
      else glide(L.in.gain, v, now, 0.18);
    }
  }

  retire(now: number, fade: number): void {
    if (this.retired) return;
    this.retired = true;
    this.retiredAt = now + fade;
    const f = Math.max(0.03, fade);
    for (const p of [this.out.gain, this.trackRev.gain, this.trackDel.gain]) {
      holdParam(p, now);
      p.linearRampToValueAtTime(0, now + f);
    }
  }

  dispose(): void {
    for (const l of LAYERS) {
      const L = this.layers[l];
      L.in.disconnect();
      L.rev.disconnect();
      L.del.disconnect();
    }
    this.out.disconnect();
    this.trackRev.disconnect();
    this.trackDel.disconnect();
  }

  /** Schedule every step that starts before now + HORIZON. */
  run(now: number): void {
    if (this.retired) return;
    const lag = now - this.next;
    if (lag > 0.3) {
      const missed = Math.floor(lag / this.stepDur);
      for (let i = 0; i < missed; i++) this.advance();
      this.next += missed * this.stepDur;
    }
    let guard = 0;
    while (this.next < now + HORIZON && guard++ < 128) {
      this.fire(now);
    }
  }

  private advance(): void {
    const sec = this.sections[this.secIdx];
    this.step++;
    if (!sec || this.step >= sec.steps) {
      this.step = 0;
      this.secIdx++;
      if (this.secIdx >= this.sections.length) {
        this.secIdx = this.def.loopFrom;
        this.loops++;
      }
    }
  }

  private fire(now: number): void {
    const sec = this.sections[this.secIdx];
    const swing = this.def.swing ?? 0;
    const t = this.next + (this.step % 2 === 1 ? swing * this.stepDur : 0);
    const evs = sec?.ev[this.step];
    if (evs) {
      // a step that is already clearly in the past would fire as a flam with its attack gone: drop short notes,
      // but let long ones (chords, bass holds) start late rather than lose them
      const late = now - t;
      for (const e of evs) {
        if (late > 0.04 && e.steps < 6) continue;
        this.play(e, Math.max(t, now));
      }
    }
    this.advance();
    this.next += this.stepDur;
  }

  private play(e: Ev, t: number): void {
    const g = this.g;
    const L = this.layers[e.layer];
    const prio = e.layer === 'arp' || e.layer === 'perc' ? 0 : e.layer === 'bass' || e.layer === 'drums' || e.layer === 'lead' ? 2 : 1;
    if (!g.take(prio)) return;
    const vel = clamp(e.vel * (0.93 + this.rng() * 0.12), 0.05, 1);
    if (e.drum) {
      drum(g, L.in, t, e.drum, vel);
      return;
    }
    const dur = Math.max(0.04, e.steps * this.stepDur * e.gate);
    const spec = parseInst(e.inst);
    if (e.layer === 'pad' && e.notes.length > 1 && (spec.name === 'pad' || spec.name === 'choir')) {
      const n = e.notes.length;
      const stab = e.att !== undefined && e.att < 0.05;
      for (let i = 0; i < n; i++) {
        const pan = (i / (n - 1) - 0.5) * 0.8;
        if (spec.name === 'choir') choir(g, L.in, t, dur, mtof(e.notes[i]), vel, Number.isNaN(spec.param) ? 0 : spec.param, pan);
        else padNote(g, L.in, t, dur, mtof(e.notes[i]), vel, e.att ?? (Number.isNaN(spec.param) ? 0.4 : spec.param), stab ? 0.12 : 0.9, 380, 2600, pan);
      }
      return;
    }
    for (const m of e.notes) playNote(g, spec, L.in, t, dur, m, vel);
  }
}

export interface MusicInfo {
  id: MusicId | null;
  section: string;
  bar: number;
  loops: number;
  intensity: number;
  players: number;
}

export class Music {
  private players: Player[] = [];
  private current: Player | null = null;
  intensity = 0;

  constructor(private readonly g: Graph) {}

  play(id: MusicId, fade = 1.2, restart = false): boolean {
    const now = this.g.ctx.currentTime;
    if (this.current && this.current.id === id && !this.current.retired && !restart) return true;
    const def = getTrack(id);
    const comp = getCompiled(id);
    if (!def || !comp) {
      console.warn(`[audio] music "${id}" is not available`);
      return false;
    }
    const f = Math.max(0, fade);
    if (this.current) this.current.retire(now, f);
    const p = new Player(this.g, id, def, comp, now + 0.08, this.current ? f : Math.min(f, 0.6), this.intensity);
    this.g.setTempo(def.bpm);
    this.players.push(p);
    this.current = p;
    this.pump();
    return true;
  }

  stop(fade = 1): void {
    if (this.current) this.current.retire(this.g.ctx.currentTime, Math.max(0.03, fade));
    this.current = null;
  }

  setIntensity(x: number): void {
    this.intensity = clamp01(x);
    if (this.current) this.current.applyIntensity(this.intensity);
  }

  get playingId(): MusicId | null {
    return this.current ? this.current.id : null;
  }

  pump(): void {
    const now = this.g.ctx.currentTime;
    for (const p of this.players) p.run(now);
    // dispose players whose fade and tail are over (tail: reverb/delay + release)
    for (let i = this.players.length - 1; i >= 0; i--) {
      const p = this.players[i];
      if (p.retired && now > p.retiredAt + 5) {
        p.dispose();
        this.players.splice(i, 1);
      }
    }
  }

  info(): MusicInfo {
    const p = this.current;
    return {
      id: p ? p.id : null,
      section: p ? p.def.form[p.secIdx] : '',
      bar: p ? Math.floor(p.step / 16) : 0,
      loops: p ? p.loops : 0,
      intensity: this.intensity,
      players: this.players.length,
    };
  }
}
