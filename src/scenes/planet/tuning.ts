// SIGNAL TUNING: the relay mini-game. Match the relay's lost carrier wave by turning two dials (frequency and
// phase) while a live oscilloscope draws both waves. Hold the match and the carrier locks. Role perks: Engineer
// auto-lock assist (the dials pull toward the carrier when close), Scientist a clean target with readouts, Scout a
// wider tolerance, Military more time. Running out of time is a static burst and a retry with a steadier carrier,
// so the relay can always be tuned. Keyboard/gamepad (◀▶ turn, ▲▼ switch dial, E lock, X back) and mouse
// (drag a dial, wheel to turn). Deterministic target from the world seed; noise on the trace is cosmetic.

import { fxRandom, getEngine, type Co, type Modal, type UI } from '../../engine';
import { ROLE_COLOR, ROLE_LABEL, type Role } from '../../contracts/state';

export interface TuningOpts {
  seed: number;
  difficulty: number;
  role: Role;
  /** Panel subtitle, e.g. the world's name. */
  subtitle: string;
  /** Previous failed attempts on this relay (each one steadies the carrier). */
  attempts?: number;
}

const TAU = Math.PI * 2;
const F_MIN = 1, F_MAX = 6;

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const wrapPhase = (p: number): number => ((p % TAU) + TAU) % TAU;
const phaseDiff = (a: number, b: number): number => {
  const d = Math.abs(wrapPhase(a) - wrapPhase(b));
  return Math.min(d, TAU - d);
};

type Phase = 'tune' | 'locked' | 'lost';

export class TuningModal implements Modal {
  readonly id = 'signal_tuning';
  readonly blocking = true;
  closed = false;
  /** 'locked' on success, 'cancel' when the player backs out. */
  result: 'locked' | 'cancel' | null = null;
  attempts: number;

  // carrier (target) and dials
  private tf = 3;
  private tp = 0;
  private f = 2;
  private p = 0;
  private dial = 0;
  private holdT = 0;
  private lock = 0;
  private timeLeft = 30;
  private timeMax = 30;
  private phase: Phase = 'tune';
  private phaseT = 0;
  private t = 0;
  private sweep = 0;
  private tuneSfxT = 0;
  private lockSfxT = 0;
  private drag: { dial: number; x: number } | null = null;
  private readonly rand: () => number;
  private tolF: number;
  private tolP: number;
  private readonly drift: number;
  private readonly noise: number;
  private readonly assist: boolean;
  private readonly clean: boolean;
  private assistOn = false;
  private openT = 0;
  // layout (computed in draw, reused by pointer hit tests)
  private dialRects: { x: number; y: number; r: number }[] = [];

  constructor(readonly o: TuningOpts) {
    this.attempts = o.attempts ?? 0;
    this.rand = mulberry((o.seed ^ 0x51a1) + this.attempts * 7919);
    const d = Math.max(1, Math.min(5, o.difficulty));
    const tolMul = (o.role === 'scout' ? 1.5 : 1) * (1 + 0.3 * this.attempts);
    this.tolF = (0.36 - 0.03 * d) * tolMul;
    this.tolP = (0.62 - 0.05 * d) * tolMul;
    this.drift = 0.12 * (d - 1);
    this.noise = 0.1 + 0.05 * d;
    this.assist = o.role === 'engineer';
    this.clean = o.role === 'scientist';
    this.timeMax = Math.max(16, 32 - 2.5 * (d - 1)) + (o.role === 'military' ? 12 : 0) + this.attempts * 6;
    this.reset();
  }

  private reset(): void {
    this.tf = 1.6 + this.rand() * 3.6;
    this.tp = this.rand() * TAU;
    // start well away from the carrier
    this.f = this.tf + (this.rand() < 0.5 ? -1 : 1) * (1.1 + this.rand() * 1.2);
    if (this.f < F_MIN + 0.2 || this.f > F_MAX - 0.2) this.f = this.tf > 3.5 ? this.tf - 1.8 : this.tf + 1.8;
    this.p = wrapPhase(this.tp + Math.PI * (0.6 + this.rand() * 0.8));
    this.lock = 0;
    this.holdT = 0;
    this.timeLeft = this.timeMax;
    this.phase = 'tune';
    this.phaseT = 0;
  }

  /** 0 (far) .. 1 (exact): how close the dials are, inside the tolerance ellipse. */
  get closeness(): number {
    const df = (this.f - this.tf) / this.tolF;
    const dp = phaseDiff(this.p, this.tp) / this.tolP;
    return Math.max(0, 1 - Math.hypot(df, dp));
  }

  /** Overall match shown on the scope (0..1, wide range, for the meter). */
  get match(): number {
    const df = Math.abs(this.f - this.tf) / (F_MAX - F_MIN);
    const dp = phaseDiff(this.p, this.tp) / Math.PI;
    return Math.max(0, 1 - (df * 2.2 + dp * 0.8) / 1.4);
  }

  // ───────────── test hooks ─────────────
  options(): string[] {
    return ['Lock carrier', 'Back'];
  }
  choose(i: number): boolean {
    if (i === 0) {
      this.f = this.tf;
      this.p = this.tp;
      this.succeed();
      this.finish();
      return true;
    }
    if (i === 1) {
      this.result = 'cancel';
      this.closed = true;
      return true;
    }
    return false;
  }
  advance(): void {
    if (this.phase === 'locked') this.finish();
    else this.choose(0);
  }

  private finish(): void {
    this.result = 'locked';
    this.closed = true;
  }

  private succeed(): void {
    if (this.phase === 'locked') return;
    this.phase = 'locked';
    this.phaseT = 0;
    this.lock = 1;
    const e = getEngine();
    e.audio.sfx('relay_lock', { volume: 1 });
    e.ui.flash('#c8f8ff', 0.35);
  }

  private fail(): void {
    this.phase = 'lost';
    this.phaseT = 0;
    this.attempts++;
    const e = getEngine();
    e.audio.sfx('static_burst', { volume: 1 });
    e.ui.flash('#ff4fd8', 0.2);
  }

  update(dt: number, ui: UI): void {
    this.t += dt;
    this.openT += dt;
    this.phaseT += dt;
    this.sweep = (this.sweep + dt * 0.9) % 1;
    const inp = ui.input;
    if (this.phase === 'locked') {
      if (this.phaseT > 1.1 || (this.phaseT > 0.3 && inp.pressed('confirm'))) this.finish();
      return;
    }
    if (this.phase === 'lost') {
      if (this.phaseT > 1.2) {
        // the robot steadies the carrier: wider tolerance and a little more time on every retry
        this.tolF *= 1.18;
        this.tolP *= 1.18;
        this.timeMax += 5;
        this.reset();
      }
      return;
    }
    if (inp.pressed('cancel')) {
      ui.sfx('ui_cancel');
      this.result = 'cancel';
      this.closed = true;
      return;
    }
    // drift (harder relays wander)
    this.tp = wrapPhase(this.tp + this.drift * dt * Math.sin(this.t * 0.7));
    // dial select
    if (inp.pressed('up') || inp.pressed('down')) {
      this.dial = this.dial ? 0 : 1;
      this.holdT = 0;
      ui.sfx('ui_move', { volume: 0.6 });
    }
    // turn
    const dir = (inp.down('right') ? 1 : 0) - (inp.down('left') ? 1 : 0);
    let turning = false;
    if (dir !== 0) {
      this.holdT += dt;
      const accel = Math.min(1, 0.25 + this.holdT * 0.9);
      if (this.dial === 0) this.f = Math.max(F_MIN, Math.min(F_MAX, this.f + dir * dt * 1.6 * accel));
      else this.p = wrapPhase(this.p + dir * dt * 3.2 * accel);
      turning = true;
    } else this.holdT = 0;
    // pointer: drag a dial horizontally, wheel turns the selected dial
    const pt = inp.pointer;
    if (pt.pressed) {
      const hit = this.dialRects.findIndex((r) => Math.hypot(pt.x - r.x, pt.y - r.y) <= r.r + 6);
      if (hit >= 0) {
        this.dial = hit;
        this.drag = { dial: hit, x: pt.x };
        ui.sfx('ui_move', { volume: 0.5 });
      }
    }
    if (this.drag && pt.down) {
      const dx = pt.x - this.drag.x;
      if (dx !== 0) {
        if (this.drag.dial === 0) this.f = Math.max(F_MIN, Math.min(F_MAX, this.f + dx * 0.02));
        else this.p = wrapPhase(this.p + dx * 0.045);
        this.drag.x = pt.x;
        turning = true;
      }
    } else this.drag = null;
    if (pt.wheel) {
      const w = Math.sign(pt.wheel);
      if (this.dial === 0) this.f = Math.max(F_MIN, Math.min(F_MAX, this.f - w * 0.08));
      else this.p = wrapPhase(this.p - w * 0.16);
      turning = true;
    }
    // Engineer: the robot's auto-lock assist pulls the dials onto the carrier when close
    const df = (this.f - this.tf) / this.tolF;
    const dp = phaseDiff(this.p, this.tp) / this.tolP;
    const dist = Math.hypot(df, dp);
    this.assistOn = this.assist && dist < 2.4;
    if (this.assistOn && !turning) {
      const k = Math.min(1, dt * 1.6);
      this.f += (this.tf - this.f) * k;
      let d = wrapPhase(this.tp) - wrapPhase(this.p);
      if (d > Math.PI) d -= TAU;
      if (d < -Math.PI) d += TAU;
      this.p = wrapPhase(this.p + d * k);
    }
    // sounds while turning (pitch follows the frequency dial)
    this.tuneSfxT -= dt;
    if (turning && this.tuneSfxT <= 0) {
      ui.sfx('relay_tune', { volume: 0.35, pitch: 0.7 + (this.f - F_MIN) / (F_MAX - F_MIN) * 0.8 });
      this.tuneSfxT = 0.14;
    }
    // lock meter
    const c = this.closeness;
    if (c > 0) {
      this.lock = Math.min(1, this.lock + dt * (0.45 + c * 0.9));
      this.lockSfxT -= dt;
      if (this.lockSfxT <= 0) {
        ui.sfx('ui_type', { volume: 0.4, pitch: 0.8 + this.lock * 0.8 });
        this.lockSfxT = 0.18 - this.lock * 0.1;
      }
    } else this.lock = Math.max(0, this.lock - dt * 0.8);
    if (inp.pressed('confirm')) {
      if (c > 0.45) this.lock = 1;
      else {
        ui.sfx('ui_error', { volume: 0.5 });
        ui.flash('#ff5a5f', 0.08);
      }
    }
    if (this.lock >= 1) {
      this.succeed();
      return;
    }
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) this.fail();
  }

  // ───────────── drawing ─────────────
  draw(ui: UI): void {
    const open = Math.min(1, this.openT / 0.18);
    ui.rect(0, 0, ui.w, ui.h, '#05060b', 0.62 * open);
    const pw = Math.min(ui.w - 16, 432);
    const ph = 262;
    const px = Math.round((ui.w - pw) / 2);
    const py = Math.round((ui.h - ph) / 2 + (1 - open) * 18);
    const accent = ROLE_COLOR[this.o.role];
    ui.panel(px, py, pw, ph, { accent, solid: true });
    ui.text('SIGNAL TUNING', px + 14, py + 9, { font: 'big', color: '#c8f8ff', shadow: true });
    ui.text(this.o.subtitle, px + 14, py + 30, { font: 'small', color: '#a9b4c9' });
    // role perk chip
    const perk =
      this.o.role === 'engineer' ? (this.assistOn ? 'AUTO-LOCK ASSIST: ON' : 'AUTO-LOCK ASSIST')
      : this.o.role === 'scientist' ? 'CLEAN CARRIER READOUT'
      : this.o.role === 'scout' ? 'WIDE TOLERANCE'
      : 'EXTENDED WINDOW';
    const chip = `${ROLE_LABEL[this.o.role].toUpperCase()} • ${perk}`;
    const cw = ui.measure(chip, 'small') + 10;
    ui.rect(px + pw - cw - 10, py + 11, cw, 11, accent, this.assistOn ? 0.9 : 0.35);
    ui.text(chip, px + pw - cw - 5, py + 13, { font: 'small', color: this.assistOn ? '#141420' : '#f2f5fb' });

    // ── oscilloscope ──
    const sx = px + 14, sy = py + 46, sw = pw - 28, sh = 92;
    ui.rect(sx - 2, sy - 2, sw + 4, sh + 4, '#2fb7d6', 0.5);
    ui.rect(sx, sy, sw, sh, '#04121a', 1);
    for (let gx = 0; gx <= sw; gx += 16) ui.rect(sx + gx, sy, 1, sh, '#0f2f3a', 1);
    for (let gy = 0; gy <= sh; gy += 12) ui.rect(sx, sy + gy, sw, 1, '#0f2f3a', 1);
    ui.rect(sx, sy + Math.round(sh / 2), sw, 1, '#1a4a58', 1);
    const amp = sh * 0.36;
    const mid = sy + sh / 2;
    const lost = this.phase === 'lost';
    const locked = this.phase === 'locked';
    // target carrier (amber); noisy unless the Scientist's clean readout
    for (let i = 0; i < sw; i++) {
      const x = i / sw;
      let y = Math.sin(TAU * this.tf * x + this.tp);
      if (!this.clean && !locked) y += (Math.sin(i * 1.7 + this.t * 31) * 0.5 + (fxRandom() - 0.5)) * this.noise;
      if (lost) y = (fxRandom() - 0.5) * 2.2;
      const yy = Math.round(mid - y * amp);
      ui.rect(sx + i, yy, 1, this.clean ? 2 : 1, locked ? '#a6e07a' : '#ffb85c', locked ? 0.9 : 0.85);
    }
    // your wave (cyan, brighter as the lock builds)
    if (!lost) {
      const col = locked ? '#ffffff' : this.closeness > 0 ? '#c8f8ff' : '#6fe6ff';
      let prev = Math.round(mid - Math.sin(this.p) * amp);
      for (let i = 0; i < sw; i++) {
        const x = i / sw;
        const yy = Math.round(mid - Math.sin(TAU * this.f * x + this.p) * amp);
        const top = Math.min(prev, yy), h = Math.max(1, Math.abs(prev - yy) + 1);
        ui.rect(sx + i, top, 1, Math.min(h, sh), col, 1);
        prev = yy;
      }
    }
    // sweep trace
    const sxp = sx + Math.round(this.sweep * sw);
    for (let k = 0; k < 10; k++) ui.rect(sxp - k * 2, sy, 1, sh, '#6fe6ff', 0.22 * (1 - k / 10));
    if (lost) {
      for (let k = 0; k < 40; k++) ui.rect(sx + fxRandom() * sw, sy + fxRandom() * sh, 2 + fxRandom() * 18, 1, fxRandom() < 0.5 ? '#ff4fd8' : '#6fe6ff', 0.8);
      const jx = Math.round((fxRandom() - 0.5) * 6);
      ui.text('SIGNAL LOST', sx + sw / 2 + jx, mid - 10, { font: 'big', color: '#ff4fd8', align: 'center', shadow: true });
      ui.text('Static burst. Re-acquiring the carrier...', sx + sw / 2, mid + 12, { font: 'small', color: '#f2f5fb', align: 'center', shadow: true });
    }
    if (locked) {
      const a = Math.min(1, this.phaseT * 3);
      ui.rect(sx, sy, sw, sh, '#c8f8ff', 0.25 * (1 - this.phaseT));
      ui.text('{wave}CARRIER LOCKED{/wave}', sx + sw / 2, mid - 8, { font: 'big', color: '#ffffff', align: 'center', shadow: true, alpha: a });
    }
    // readouts in the scope corners
    const tgt = this.clean ? `TARGET ${this.tf.toFixed(2)} Hz  ${Math.round((wrapPhase(this.tp) * 180) / Math.PI)}°` : 'TARGET ?.?? Hz  ???°';
    ui.text(tgt, sx + 4, sy + 3, { font: 'small', color: '#ffb85c', alpha: 0.9 });
    ui.text('YOU', sx + sw - 4, sy + 3, { font: 'small', color: '#6fe6ff', align: 'right' });

    // ── lock meter ──
    const my = sy + sh + 10;
    ui.text('CARRIER LOCK', sx, my, { font: 'small', color: '#a9b4c9' });
    const mx = sx + 70, mw = sw - 70 - 46;
    ui.bar(mx, my, mw, 7, this.lock, 1, locked ? '#a6e07a' : '#6fe6ff', { segments: 20 });
    ui.text(`${Math.round(this.match * 100)}%`, sx + sw, my, { font: 'small', color: this.closeness > 0 ? '#c8f8ff' : '#a9b4c9', align: 'right' });

    // ── dials ──
    const dy = my + 50;
    this.dialRects = [
      { x: px + Math.round(pw * 0.3), y: dy, r: 24 },
      { x: px + Math.round(pw * 0.7), y: dy, r: 24 },
    ];
    const vals = [(this.f - F_MIN) / (F_MAX - F_MIN), wrapPhase(this.p) / TAU];
    const labels = [`FREQ ${this.f.toFixed(2)} Hz`, `PHASE ${Math.round((wrapPhase(this.p) * 180) / Math.PI)}°`];
    for (let k = 0; k < 2; k++) {
      const r = this.dialRects[k]!;
      const sel = this.dial === k;
      const ring = sel ? accent : '#5b6378';
      // body
      for (let yy = -r.r; yy <= r.r; yy++) {
        const hw = Math.floor(Math.sqrt(r.r * r.r - yy * yy));
        ui.rect(r.x - hw, r.y + yy, hw * 2 + 1, 1, yy < -r.r * 0.3 ? '#2a3044' : '#1b2448', 1);
      }
      // ticks + ring (pixel points)
      for (let a = 0; a < 360; a += 4) {
        const rad = (a * Math.PI) / 180;
        ui.rect(Math.round(r.x + Math.cos(rad) * r.r), Math.round(r.y + Math.sin(rad) * r.r), 1, 1, ring, 1);
      }
      for (let a = 0; a < 12; a++) {
        const rad = (a / 12) * TAU;
        ui.rect(Math.round(r.x + Math.cos(rad) * (r.r - 4)), Math.round(r.y + Math.sin(rad) * (r.r - 4)), 2, 2, '#a9b4c9', 0.8);
      }
      // needle (frequency spans 300°, phase a full turn)
      const ang = k === 0 ? -Math.PI * 1.25 + vals[0]! * Math.PI * 1.5 : -Math.PI / 2 + vals[1]! * TAU;
      for (let s = 0; s < r.r - 6; s++) {
        ui.rect(Math.round(r.x + Math.cos(ang) * s), Math.round(r.y + Math.sin(ang) * s), 2, 2, sel ? '#ffffff' : '#d6dde9', 1);
      }
      ui.rect(r.x - 2, r.y - 2, 5, 5, ring, 1);
      ui.text(labels[k]!, r.x, r.y + r.r + 6, { font: 'small', color: sel ? '#f2f5fb' : '#a9b4c9', align: 'center', shadow: true });
      if (sel) ui.cursor(r.x - r.r - 12 + Math.round(Math.sin(this.t * 6) * 2), r.y - 4, accent);
    }

    // ── timer + controls ──
    const ty = py + ph - 26;
    const frac = Math.max(0, this.timeLeft / this.timeMax);
    ui.bar(sx, ty, sw, 5, frac, 1, frac < 0.25 ? '#ff5a5f' : frac < 0.5 ? '#ffb85c' : '#6fe6ff');
    const g = (a: Parameters<UI['input']['glyph']>[0]): string => ui.input.glyph(a);
    ui.text(`◀ ▶ turn   ▲ ▼ switch dial   ${g('confirm')} lock   ${g('cancel')} back   mouse: drag a dial`, px + pw / 2, ty + 9, { font: 'small', color: '#7a849c', align: 'center' });
  }
}

/** Run the tuning modal until the carrier locks (true) or the player backs out (false). */
export function* runTuning(o: TuningOpts): Co<{ ok: boolean; attempts: number }> {
  const e = getEngine();
  const m = e.ui.push(new TuningModal(o));
  e.ui.sfx('ui_open');
  yield { until: () => m.closed };
  return { ok: m.result === 'locked', attempts: m.attempts };
}
