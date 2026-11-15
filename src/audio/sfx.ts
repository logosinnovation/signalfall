// Sound effects: every SfxId is a small recipe over the synth helpers in ./synth.
// Each play gets cosmetic pitch and volume variation from the seeded generator.
// Peak design level is roughly -8 dBFS before the bus; the music bus sits lower so SFX stay on top.

import type { Graph } from './graph';
import type { SfxId } from '../contracts/audio';
import { F, N, C, Shot, T } from './synth';
import { mtof } from './util';

type Recipe = (s: Shot) => void;

const hz = mtof;

const R: Record<SfxId, Recipe> = {
  // ---------------------------------------------------------------- UI
  ui_move: (s) => {
    T(s, 'square', 1300, 1100, 0.04, 0.09, { lp: 6000 });
    T(s, 'sine', 2600, 2200, 0.03, 0.04);
  },
  ui_confirm: (s) => {
    T(s, 'triangle', 880, 880, 0.1, 0.2);
    T(s, 'triangle', 1320, 1320, 0.16, 0.2, { t: 0.07 });
    F(s, 2640, 3.5, 1, 0.22, 0.05, { t: 0.07, rev: 0.3 });
  },
  ui_cancel: (s) => {
    T(s, 'triangle', 660, 520, 0.09, 0.2);
    T(s, 'triangle', 440, 330, 0.14, 0.2, { t: 0.07 });
  },
  ui_open: (s) => {
    N(s, 'white', 'bandpass', 300, 3000, 0.18, 0.14, { q: 1.2, a: 0.03 });
    T(s, 'sine', 500, 1000, 0.16, 0.12, { a: 0.02 });
  },
  ui_close: (s) => {
    N(s, 'white', 'bandpass', 3000, 300, 0.16, 0.12, { q: 1.2, a: 0.02 });
    T(s, 'sine', 900, 450, 0.14, 0.12, { a: 0.01 });
  },
  ui_error: (s) => {
    T(s, 'square', 200, 180, 0.1, 0.13, { lp: 1800 });
    T(s, 'square', 150, 140, 0.16, 0.13, { t: 0.1, lp: 1500 });
    T(s, 'sawtooth', 100, 95, 0.2, 0.08, { lp: 600 });
  },
  ui_type: (s) => {
    T(s, 'square', 2400, 2200, 0.02, 0.06, { lp: 7000 });
  },
  ui_tab: (s) => {
    T(s, 'triangle', 1000, 1500, 0.06, 0.15);
    F(s, 2000, 2, 0.8, 0.08, 0.04, { rev: 0.2 });
  },

  // ---------------------------------------------------------------- footsteps
  step_hard: (s) => {
    const k = 0.85 + s.rnd() * 0.3;
    N(s, 'white', 'lowpass', 1400 * k, 350, 0.06, 0.3);
    T(s, 'sine', 130 * k, 70, 0.08, 0.26);
  },
  step_soft: (s) => {
    const k = 0.85 + s.rnd() * 0.3;
    N(s, 'pink', 'lowpass', 700 * k, 250, 0.1, 0.26, { a: 0.008 });
    T(s, 'sine', 90 * k, 55, 0.1, 0.14);
  },
  step_metal: (s) => {
    const k = 0.9 + s.rnd() * 0.25;
    F(s, 260 * k, 2.76, 1.4, 0.2, 0.15, { rev: 0.3 });
    N(s, 'white', 'bandpass', 2800, 2000, 0.05, 0.1, { q: 2 });
    T(s, 'sine', 110, 80, 0.07, 0.15);
  },
  step_snow: (s) => {
    N(s, 'white', 'highpass', 2500, 1800, 0.07, 0.11);
    N(s, 'pink', 'bandpass', 3500, 2500, 0.07, 0.09, { t: 0.035, q: 1.5 });
    T(s, 'sine', 80, 60, 0.07, 0.07);
  },
  step_sand: (s) => {
    const k = 0.85 + s.rnd() * 0.3;
    N(s, 'pink', 'bandpass', 1200 * k, 800, 0.15, 0.15, { q: 0.8, a: 0.02 });
    N(s, 'white', 'highpass', 3000, 3000, 0.08, 0.05, { a: 0.015, t: 0.01 });
  },
  step_water: (s) => {
    const k = 0.85 + s.rnd() * 0.3;
    N(s, 'white', 'bandpass', 600, 1500, 0.15, 0.18, { q: 1.5, a: 0.01, rev: 0.2 });
    T(s, 'sine', 500 * k, 1200 * k, 0.07, 0.09, { t: 0.03 });
    T(s, 'sine', 350 * k, 900 * k, 0.06, 0.07, { t: 0.08 });
  },

  // ---------------------------------------------------------------- world
  helmet_on: (s) => {
    N(s, 'white', 'highpass', 3000, 6000, 0.3, 0.1, { a: 0.05 });
    T(s, 'sawtooth', 180, 360, 0.18, 0.1, { lp: 900, a: 0.02 });
    N(s, 'white', 'bandpass', 2500, 2500, 0.03, 0.22, { t: 0.2, q: 2 });
    T(s, 'sine', 900, 1200, 0.12, 0.1, { t: 0.24, rev: 0.2 });
  },
  helmet_off: (s) => {
    N(s, 'white', 'bandpass', 2500, 2500, 0.03, 0.22, { q: 2 });
    N(s, 'white', 'highpass', 6000, 2500, 0.35, 0.14, { t: 0.06, a: 0.06 });
    T(s, 'sawtooth', 300, 150, 0.2, 0.09, { t: 0.05, lp: 800 });
  },
  door_open: (s) => {
    N(s, 'white', 'highpass', 1500, 4000, 0.35, 0.13, { a: 0.05 });
    T(s, 'sawtooth', 140, 300, 0.35, 0.1, { lp: 600, a: 0.05 });
    N(s, 'brown', 'lowpass', 400, 120, 0.1, 0.28, { t: 0.38 });
    T(s, 'sine', 110, 70, 0.1, 0.2, { t: 0.38 });
  },
  door_close: (s) => {
    N(s, 'white', 'highpass', 4000, 1500, 0.25, 0.12, { a: 0.08 });
    T(s, 'sawtooth', 300, 140, 0.25, 0.09, { lp: 600, a: 0.04 });
    T(s, 'sine', 100, 50, 0.14, 0.34, { t: 0.24 });
    N(s, 'white', 'lowpass', 800, 200, 0.1, 0.22, { t: 0.24 });
  },
  airlock_cycle: (s) => {
    T(s, 'sine', 90, 50, 0.18, 0.32);
    N(s, 'white', 'bandpass', 800, 3000, 1.3, 0.14, { a: 0.25, t: 0.15, q: 0.9 });
    for (let i = 0; i < 6; i++) T(s, 'sine', 62, 45, 0.12, 0.2, { t: 0.3 + i * 0.18 });
    N(s, 'white', 'highpass', 6000, 2000, 1.0, 0.1, { t: 1.6, a: 0.1 });
    T(s, 'sine', 110, 55, 0.22, 0.36, { t: 2.7 });
    N(s, 'white', 'lowpass', 900, 200, 0.12, 0.2, { t: 2.7 });
  },
  alarm_siren: (s) => {
    for (let i = 0; i < 5; i++) {
      const up = i % 2 === 0;
      T(s, 'sawtooth', up ? 620 : 980, up ? 980 : 620, 0.36, 0.17, { t: i * 0.4, lp: 2600, a: 0.03, hold: 0.33, r: 0.05, fixed: true });
    }
  },
  crowd_cheer: (s) => {
    N(s, 'pink', 'bandpass', 900, 1100, 1.6, 0.22, { q: 1.2, a: 0.25, hold: 0.9, r: 0.55, rev: 0.25 });
    N(s, 'pink', 'bandpass', 1800, 2200, 1.6, 0.14, { q: 1.4, a: 0.3, hold: 0.8, r: 0.5, rev: 0.25 });
    for (let i = 0; i < 4; i++) {
      const k = 0.8 + s.rnd() * 0.6;
      T(s, 'sine', 420 * k, 820 * k, 0.28, 0.05, { t: 0.15 + i * 0.28 + s.rnd() * 0.1, a: 0.06 });
    }
  },
  applause: (s) => {
    C(s, 2.6, 34, 0.28, 2600, 0.7, { shape: true, rev: 0.25 });
    C(s, 2.6, 24, 0.2, 1500, 0.6, { shape: true, rev: 0.2 });
  },
  dog_bark: (s) => {
    for (let k = 0; k < 2; k++) {
      const dn = 1 - k * 0.1;
      T(s, 'sawtooth', 430 * dn, 260 * dn, 0.11, 0.2, { t: k * 0.22, lp: 1500, q: 2 });
      N(s, 'white', 'bandpass', 1200, 900, 0.08, 0.12, { t: k * 0.22, q: 1 });
      T(s, 'square', 215 * dn, 130 * dn, 0.1, 0.08, { t: k * 0.22, lp: 900 });
    }
  },
  sleep: (s) => {
    const ns = [79, 74, 69, 62];
    for (let i = 0; i < ns.length; i++) F(s, hz(ns[i]), 1, 1, 1.0, 0.14, { t: i * 0.28, rev: 0.6 });
    T(s, 'sine', 220, 180, 1.8, 0.1, { hold: 1.0, a: 0.4, r: 0.5, rev: 0.4 });
  },
  wake: (s) => {
    const ns = [62, 69, 74, 79];
    for (let i = 0; i < ns.length; i++) F(s, hz(ns[i]), 1, 1, 0.9, 0.14, { t: i * 0.14, rev: 0.5 });
    N(s, 'white', 'highpass', 8000, 8000, 0.5, 0.06, { a: 0.2, hold: 0.2, r: 0.2 });
  },
  thrusters: (s) => {
    N(s, 'brown', 'lowpass', 500, 300, 1.4, 0.34, { a: 0.25, hold: 0.7, r: 0.45 });
    N(s, 'white', 'bandpass', 1200, 700, 1.4, 0.1, { a: 0.3, hold: 0.7, r: 0.4, q: 0.6 });
    T(s, 'sawtooth', 55, 48, 1.4, 0.1, { lp: 200, a: 0.3, hold: 0.7, r: 0.4 });
  },
  landing: (s) => {
    N(s, 'white', 'lowpass', 1800, 300, 1.2, 0.26, { a: 0.05 });
    T(s, 'sine', 80, 35, 0.32, 0.5, { t: 1.0 });
    F(s, 200, 2.76, 1, 0.35, 0.16, { t: 1.02, rev: 0.3 });
    N(s, 'brown', 'lowpass', 300, 100, 0.4, 0.38, { t: 1.0 });
  },
  takeoff: (s) => {
    N(s, 'brown', 'lowpass', 200, 1200, 1.8, 0.34, { a: 1.0, hold: 0.55, r: 0.4 });
    N(s, 'white', 'bandpass', 300, 3000, 1.8, 0.16, { a: 1.1, hold: 0.45, r: 0.4, q: 0.7 });
    T(s, 'sawtooth', 40, 160, 1.8, 0.12, { lp: 400, a: 1.0, hold: 0.5, r: 0.4 });
  },

  // ---------------------------------------------------------------- robots
  robot_beep_engineer: (s) => {
    T(s, 'square', 520, 540, 0.07, 0.13, { lp: 3000 });
    T(s, 'square', 640, 620, 0.09, 0.13, { t: 0.09, lp: 3000 });
  },
  robot_beep_scout: (s) => {
    for (let i = 0; i < 3; i++) T(s, 'triangle', 1300 + i * 250, 1500 + i * 250, 0.06, 0.16, { t: i * 0.065 });
  },
  robot_beep_scientist: (s) => {
    T(s, 'sine', 700, 1100, 0.13, 0.18);
    T(s, 'sine', 1100, 850, 0.15, 0.18, { t: 0.11 });
    F(s, 1700, 3, 1, 0.22, 0.05, { t: 0.1, rev: 0.4 });
  },
  robot_beep_military: (s) => {
    T(s, 'square', 300, 300, 0.06, 0.15, { lp: 1800 });
    T(s, 'square', 300, 300, 0.06, 0.15, { t: 0.1, lp: 1800 });
    T(s, 'square', 200, 200, 0.1, 0.15, { t: 0.22, lp: 1500 });
  },
  robot_powerdown: (s) => {
    T(s, 'sawtooth', 900, 50, 1.0, 0.18, { lp: 2500, lpEnd: 150 });
    T(s, 'square', 400, 40, 1.0, 0.08, { lp: 1200 });
    N(s, 'white', 'bandpass', 2500, 2500, 0.03, 0.18, { q: 2 });
  },
  robot_reboot: (s) => {
    for (let i = 0; i < 5; i++) {
      const f = 200 * Math.pow(1.35, i);
      T(s, 'square', f, f, 0.07, 0.11, { t: i * 0.1, lp: 3000 });
    }
    F(s, 1200, 3.5, 1, 0.45, 0.12, { t: 0.55, rev: 0.3 });
    T(s, 'triangle', 800, 1600, 0.16, 0.1, { t: 0.6 });
  },

  // ---------------------------------------------------------------- field combat and abilities
  tool_fire: (s) => {
    T(s, 'square', 1500, 350, 0.1, 0.18, { lp: 5000 });
    N(s, 'white', 'highpass', 3000, 3000, 0.04, 0.13);
    T(s, 'sine', 200, 90, 0.09, 0.14);
  },
  tool_overheat: (s) => {
    N(s, 'white', 'highpass', 2500, 6000, 0.5, 0.14, { a: 0.05 });
    T(s, 'sawtooth', 320, 140, 0.45, 0.13, { lp: 1200, trem: [20, 0.5] });
  },
  hit_enemy: (s) => {
    N(s, 'white', 'bandpass', 2200, 1800, 0.06, 0.28, { q: 1 });
    T(s, 'sine', 220, 80, 0.13, 0.34);
    T(s, 'square', 600, 200, 0.05, 0.09, { lp: 3000 });
  },
  hit_player: (s) => {
    T(s, 'sawtooth', 170, 60, 0.2, 0.28, { lp: 900 });
    N(s, 'brown', 'lowpass', 600, 150, 0.16, 0.28);
    T(s, 'square', 120, 90, 0.1, 0.1, { t: 0.05, lp: 700 });
  },
  enemy_die: (s) => {
    T(s, 'sawtooth', 700, 70, 0.36, 0.2, { lp: 2500 });
    N(s, 'white', 'bandpass', 3000, 800, 0.3, 0.16, { q: 1 });
    F(s, 1600, 3.5, 1, 0.38, 0.07, { t: 0.1, rev: 0.3 });
  },
  explosion_small: (s) => {
    N(s, 'white', 'lowpass', 3500, 200, 0.55, 0.42);
    T(s, 'sine', 110, 38, 0.46, 0.5);
    N(s, 'brown', 'lowpass', 500, 100, 0.4, 0.28, { rev: 0.3 });
  },
  explosion_big: (s) => {
    N(s, 'white', 'lowpass', 4000, 120, 1.3, 0.46, { rev: 0.5 });
    T(s, 'sine', 90, 28, 1.1, 0.6);
    N(s, 'brown', 'lowpass', 400, 60, 1.5, 0.42, { rev: 0.6 });
    N(s, 'white', 'highpass', 2000, 2000, 0.08, 0.28);
    T(s, 'sine', 50, 25, 1.4, 0.28, { t: 0.1 });
  },
  dash: (s) => {
    N(s, 'white', 'bandpass', 600, 3500, 0.1, 0.2, { a: 0.02, q: 1 });
    N(s, 'white', 'bandpass', 3500, 800, 0.12, 0.12, { t: 0.1, q: 1 });
    T(s, 'sine', 300, 600, 0.13, 0.1);
  },
  shield_up: (s) => {
    T(s, 'sawtooth', 200, 800, 0.4, 0.09, { lp: 3000, a: 0.05 });
    T(s, 'sine', 400, 1600, 0.4, 0.14, { a: 0.05 });
    F(s, 1800, 3.5, 1, 0.45, 0.08, { t: 0.3, rev: 0.4 });
    F(s, 2700, 3.5, 1, 0.35, 0.06, { t: 0.4, rev: 0.4 });
  },
  shield_hit: (s) => {
    F(s, 700, 1.41, 3, 0.38, 0.2, { rev: 0.3 });
    N(s, 'white', 'highpass', 3000, 3000, 0.05, 0.18);
    T(s, 'triangle', 1400, 500, 0.2, 0.11);
  },
  pickup: (s) => {
    T(s, 'square', 988, 988, 0.07, 0.13, { lp: 5000 });
    T(s, 'square', 1319, 1319, 0.14, 0.13, { t: 0.06, lp: 5000 });
  },
  pickup_rare: (s) => {
    const ns = [76, 79, 83, 88, 95];
    for (let i = 0; i < ns.length; i++) F(s, hz(ns[i]), 3.5, 1, 0.55, 0.11, { t: i * 0.055, rev: 0.5 });
    N(s, 'white', 'highpass', 7000, 7000, 0.45, 0.05, { t: 0.2, a: 0.1 });
  },
  heal: (s) => {
    const ns = [67, 71, 74];
    for (let i = 0; i < ns.length; i++) T(s, 'sine', hz(ns[i]), hz(ns[i]), 0.5, 0.16, { t: i * 0.09, a: 0.02, hold: 0.25, r: 0.25, rev: 0.4 });
    F(s, hz(86), 3.5, 1, 0.4, 0.05, { t: 0.25, rev: 0.5 });
  },
  build: (s) => {
    for (let i = 0; i < 3; i++) {
      N(s, 'white', 'bandpass', 1800, 1800, 0.05, 0.2, { t: i * 0.07, q: 3 });
      T(s, 'sine', 200, 100, 0.06, 0.18, { t: i * 0.07 });
    }
    T(s, 'sine', 500, 1500, 0.2, 0.09, { t: 0.25 });
    F(s, 2000, 3.5, 1, 0.3, 0.09, { t: 0.4, rev: 0.3 });
  },
  tether: (s) => {
    T(s, 'sawtooth', 120, 700, 0.28, 0.11, { lp: 1500, a: 0.02 });
    F(s, 900, 2.01, 2, 0.32, 0.11, { t: 0.2, rev: 0.3 });
    N(s, 'white', 'bandpass', 1500, 4000, 0.2, 0.07);
  },
  scan: (s) => {
    T(s, 'sine', 400, 1800, 0.5, 0.12, { a: 0.03 });
    F(s, 1500, 3.5, 1, 0.6, 0.11, { t: 0.45, rev: 0.5 });
    F(s, 1500, 3.5, 1, 0.6, 0.07, { t: 0.72, rev: 0.5 });
  },
  weather: (s) => {
    N(s, 'pink', 'bandpass', 400, 900, 1.6, 0.22, { a: 0.5, q: 0.7, hold: 0.7, r: 0.4 });
    N(s, 'brown', 'lowpass', 300, 500, 1.6, 0.28, { a: 0.6, hold: 0.6, r: 0.4 });
  },
  cannon: (s) => {
    T(s, 'sine', 140, 34, 0.6, 0.55);
    N(s, 'white', 'lowpass', 2500, 100, 0.5, 0.42);
    N(s, 'white', 'highpass', 2500, 2500, 0.03, 0.28);
    N(s, 'brown', 'lowpass', 300, 60, 0.6, 0.32, { rev: 0.4 });
  },
  demolish: (s) => {
    T(s, 'sine', 70, 35, 0.5, 0.5);
    N(s, 'brown', 'lowpass', 600, 100, 0.9, 0.38, { rev: 0.4 });
    for (let i = 0; i < 8; i++) {
      const f = 800 + s.rnd() * 2200;
      N(s, 'white', 'bandpass', f, f * 0.8, 0.08, 0.18, { t: 0.1 + i * 0.07 + s.rnd() * 0.05, q: 1.5 });
    }
  },
  turret: (s) => {
    for (let i = 0; i < 4; i++) {
      N(s, 'white', 'highpass', 2500, 1500, 0.04, 0.2, { t: i * 0.06 });
      T(s, 'square', 900, 300, 0.05, 0.12, { t: i * 0.06, lp: 3500 });
    }
  },
  stasis: (s) => {
    F(s, 1800, 5.07, 1.5, 0.65, 0.14, { rev: 0.5 });
    T(s, 'sine', 900, 300, 0.7, 0.11, { a: 0.03 });
    N(s, 'white', 'highpass', 5000, 9000, 0.5, 0.08);
    T(s, 'sine', 220, 220, 0.9, 0.09, { hold: 0.6, a: 0.1, r: 0.2, lp: 600 });
  },
  cloak: (s) => {
    N(s, 'white', 'bandpass', 6000, 500, 0.7, 0.13, { a: 0.15, q: 2 });
    T(s, 'sine', 700, 300, 0.7, 0.11, { trem: [14, 0.6] });
    F(s, 1000, 2.01, 1, 0.5, 0.05, { rev: 0.5 });
  },

  // ---------------------------------------------------------------- relay + comms
  relay_tune: (s) => {
    T(s, 'sine', 400, 800, 0.9, 0.11, { a: 0.1, trem: [9, 0.4] });
    N(s, 'white', 'bandpass', 2500, 1500, 0.9, 0.09, { q: 0.7, a: 0.1 });
    T(s, 'triangle', 1200, 1250, 0.9, 0.04, { a: 0.1 });
  },
  relay_lock: (s) => {
    F(s, 880, 2, 1.2, 0.55, 0.2, { rev: 0.4 });
    F(s, 1320, 2, 1, 0.75, 0.17, { t: 0.12, rev: 0.4 });
    T(s, 'sine', 440, 440, 0.9, 0.13, { hold: 0.5, a: 0.05, r: 0.3, rev: 0.3 });
    T(s, 'sine', 660, 660, 0.9, 0.09, { t: 0.12, hold: 0.5, a: 0.05, r: 0.3, rev: 0.3 });
  },
  static_burst: (s) => {
    C(s, 0.4, 60, 0.3, 3000, 0.7);
    N(s, 'white', 'bandpass', 3000, 2500, 0.4, 0.15, { a: 0.01, q: 0.5 });
  },
  radio_chatter: (s) => {
    N(s, 'white', 'bandpass', 1500, 1500, 0.05, 0.2, { q: 2 });
    for (let i = 0; i < 3; i++) {
      const f = 300 + s.rnd() * 500;
      T(s, 'square', f, f * (0.9 + s.rnd() * 0.3), 0.08, 0.09, { t: 0.1 + i * 0.13, lp: 1800 });
      N(s, 'white', 'bandpass', 1700, 1700, 0.07, 0.05, { t: 0.1 + i * 0.13, q: 2 });
    }
    N(s, 'white', 'bandpass', 1500, 1500, 0.06, 0.18, { t: 0.55, q: 2 });
  },

  // ---------------------------------------------------------------- ship
  jump_charge: (s) => {
    T(s, 'sawtooth', 80, 900, 2.0, 0.14, { lp: 600, lpEnd: 4000, a: 1.7, hold: 0.2, r: 0.1, trem: [6, 0.5] });
    T(s, 'sine', 160, 1800, 2.0, 0.09, { a: 1.7, hold: 0.2, r: 0.1 });
    N(s, 'white', 'highpass', 1000, 6000, 2.0, 0.09, { a: 1.6, hold: 0.3, r: 0.1, q: 0.7 });
  },
  jump_warp: (s) => {
    N(s, 'white', 'bandpass', 200, 9000, 0.8, 0.28, { q: 1.5, a: 0.15, rev: 0.5 });
    T(s, 'sawtooth', 100, 800, 0.7, 0.09, { lp: 2500 });
    T(s, 'sine', 60, 25, 1.0, 0.55, { t: 0.5 });
    N(s, 'white', 'lowpass', 3000, 100, 1.0, 0.28, { t: 0.5, rev: 0.6 });
  },
  ship_laser: (s) => {
    T(s, 'sawtooth', 2400, 300, 0.2, 0.18, { lp: 6000 });
    N(s, 'white', 'highpass', 5000, 5000, 0.04, 0.09);
    T(s, 'square', 1800, 400, 0.12, 0.07, { lp: 4000 });
  },
  ship_missile: (s) => {
    N(s, 'white', 'lowpass', 600, 3000, 0.6, 0.22, { a: 0.15 });
    T(s, 'sine', 90, 50, 0.26, 0.34);
    N(s, 'brown', 'lowpass', 500, 200, 0.7, 0.24);
  },
  ship_ion: (s) => {
    T(s, 'square', 95, 95, 0.45, 0.13, { lp: 1200, trem: [40, 0.8], a: 0.02, hold: 0.3, r: 0.1 });
    C(s, 0.45, 40, 0.2, 2500, 0.8);
    T(s, 'sawtooth', 1200, 200, 0.2, 0.12, { lp: 3000 });
  },
  ship_hit: (s) => {
    N(s, 'brown', 'lowpass', 1500, 200, 0.36, 0.38);
    T(s, 'sine', 90, 40, 0.3, 0.5);
    N(s, 'white', 'bandpass', 1200, 600, 0.1, 0.22, { q: 1 });
  },
  ship_shield_hit: (s) => {
    F(s, 600, 1.41, 3, 0.5, 0.18, { rev: 0.4 });
    N(s, 'white', 'highpass', 4000, 4000, 0.08, 0.18);
    T(s, 'sawtooth', 900, 200, 0.25, 0.09, { lp: 2500 });
  },
  hull_breach: (s) => {
    N(s, 'white', 'highpass', 2000, 4500, 1.0, 0.28, { a: 0.05 });
    T(s, 'square', 880, 880, 0.12, 0.13, { t: 0.1, lp: 3000, fixed: true });
    T(s, 'square', 880, 880, 0.12, 0.13, { t: 0.3, lp: 3000, fixed: true });
    T(s, 'sawtooth', 70, 40, 0.9, 0.22, { lp: 300 });
    F(s, 160, 2.76, 1.5, 0.8, 0.18, { t: 0.05, rev: 0.5 });
  },
  system_down: (s) => {
    T(s, 'sawtooth', 500, 60, 0.8, 0.16, { lp: 1800, lpEnd: 150 });
    T(s, 'square', 400, 200, 0.1, 0.1);
    N(s, 'white', 'bandpass', 1500, 300, 0.4, 0.09);
    T(s, 'sine', 140, 50, 0.3, 0.28, { t: 0.6 });
  },
  system_repaired: (s) => {
    const ns = [64, 69, 76, 81];
    for (let i = 0; i < ns.length; i++) F(s, hz(ns[i]), 3, 1, 0.5, 0.12, { t: i * 0.085, rev: 0.4 });
    T(s, 'sine', hz(57), hz(57), 0.8, 0.1, { t: 0.1, hold: 0.4, a: 0.05, r: 0.3 });
  },

  // ---------------------------------------------------------------- engagements
  battle_start: (s) => {
    N(s, 'white', 'bandpass', 400, 5000, 0.45, 0.2, { a: 0.1, q: 1 });
    N(s, 'white', 'highpass', 2000, 5000, 0.2, 0.14, { t: 0.4 });
    T(s, 'sawtooth', 100, 400, 0.45, 0.1, { lp: 1500, a: 0.1 });
    T(s, 'sine', 90, 40, 0.3, 0.32, { t: 0.42 });
    F(s, 1500, 3.5, 1, 0.4, 0.07, { t: 0.45, rev: 0.4 });
  },
  battle_end: (s) => {
    N(s, 'white', 'bandpass', 4000, 300, 0.4, 0.16, { q: 1 });
    T(s, 'sine', 400, 120, 0.3, 0.14);
    F(s, 900, 2.76, 1.2, 0.35, 0.08, { t: 0.1, rev: 0.4 });
  },
  hit_kinetic: (s) => {
    N(s, 'white', 'bandpass', 1800, 900, 0.06, 0.3, { q: 1 });
    T(s, 'sine', 180, 55, 0.14, 0.4);
    T(s, 'square', 500, 150, 0.05, 0.1, { lp: 2500 });
  },
  hit_thermal: (s) => {
    N(s, 'white', 'highpass', 1500, 5000, 0.35, 0.18, { a: 0.03 });
    T(s, 'sawtooth', 500, 90, 0.3, 0.16, { lp: 2000 });
    N(s, 'brown', 'lowpass', 600, 120, 0.25, 0.3);
    T(s, 'sine', 120, 50, 0.2, 0.3);
  },
  hit_cryo: (s) => {
    F(s, 2200, 3.5, 2, 0.4, 0.14, { rev: 0.4 });
    F(s, 3300, 2.76, 1.5, 0.3, 0.1, { t: 0.03, rev: 0.4 });
    N(s, 'white', 'highpass', 5000, 5000, 0.08, 0.2);
    T(s, 'sine', 160, 70, 0.14, 0.26);
  },
  hit_ion: (s) => {
    T(s, 'square', 2400, 200, 0.14, 0.15, { lp: 6000 });
    N(s, 'white', 'bandpass', 3000, 600, 0.18, 0.2, { q: 2, trem: [60, 0.8] });
    T(s, 'sine', 140, 60, 0.16, 0.3);
  },
  hit_signal: (s) => {
    T(s, 'sine', 880, 880, 0.2, 0.15, { rev: 0.3 });
    T(s, 'sine', 1320, 1320, 0.2, 0.12, { t: 0.06, rev: 0.3 });
    N(s, 'white', 'bandpass', 2500, 1500, 0.15, 0.14, { q: 3, trem: [40, 0.9] });
    T(s, 'sine', 150, 60, 0.12, 0.26);
  },
  hit_overload: (s) => {
    N(s, 'white', 'lowpass', 5000, 150, 0.7, 0.4, { rev: 0.4 });
    T(s, 'sine', 120, 30, 0.6, 0.55);
    T(s, 'sawtooth', 600, 80, 0.35, 0.18, { lp: 3000 });
    N(s, 'white', 'highpass', 3000, 3000, 0.08, 0.3);
    F(s, 1760, 3.5, 1.5, 0.6, 0.12, { t: 0.08, rev: 0.5 });
    F(s, 2637, 3.5, 1.5, 0.6, 0.09, { t: 0.14, rev: 0.5 });
  },
  hit_dampened: (s) => {
    N(s, 'brown', 'lowpass', 500, 150, 0.12, 0.26);
    T(s, 'sine', 100, 55, 0.14, 0.3);
  },
  hit_direct: (s) => {
    N(s, 'white', 'highpass', 4000, 4000, 0.05, 0.34);
    T(s, 'square', 1800, 300, 0.07, 0.16, { lp: 5000 });
    T(s, 'sine', 200, 50, 0.2, 0.42);
    F(s, 2400, 3.5, 2, 0.3, 0.1, { t: 0.02, rev: 0.3 });
  },
  move_miss: (s) => {
    N(s, 'white', 'bandpass', 3000, 700, 0.18, 0.16, { a: 0.03, q: 1 });
    T(s, 'sine', 700, 350, 0.15, 0.07);
  },
  move_charge: (s) => {
    T(s, 'sawtooth', 120, 600, 0.6, 0.1, { lp: 2500, a: 0.1 });
    T(s, 'sine', 240, 1200, 0.6, 0.14, { a: 0.1 });
    N(s, 'white', 'bandpass', 500, 4000, 0.6, 0.1, { a: 0.2, q: 2 });
  },
  status_overheat: (s) => {
    N(s, 'white', 'highpass', 3000, 7000, 0.5, 0.14, { a: 0.05 });
    T(s, 'sawtooth', 300, 150, 0.4, 0.1, { lp: 1200, trem: [18, 0.6] });
    T(s, 'sine', 1800, 2200, 0.3, 0.07, { t: 0.1 });
  },
  status_frozen: (s) => {
    F(s, 3000, 3.5, 1.5, 0.5, 0.1, { rev: 0.5 });
    F(s, 4500, 2.76, 1, 0.4, 0.07, { t: 0.06, rev: 0.5 });
    N(s, 'white', 'highpass', 6000, 6000, 0.12, 0.15);
    T(s, 'sine', 90, 60, 0.3, 0.18, { t: 0.1 });
  },
  status_shorted: (s) => {
    for (let i = 0; i < 4; i++) T(s, 'square', 1800 - i * 300, 600, 0.04, 0.1, { t: i * 0.05, lp: 5000 });
    N(s, 'white', 'bandpass', 2500, 1800, 0.25, 0.14, { q: 2, trem: [50, 0.9] });
  },
  status_jammed: (s) => {
    T(s, 'square', 700, 700, 0.1, 0.1, { lp: 2500 });
    T(s, 'square', 700, 700, 0.1, 0.1, { t: 0.14, lp: 2500 });
    N(s, 'white', 'bandpass', 1500, 1500, 0.3, 0.14, { q: 0.8, t: 0.1 });
    T(s, 'sawtooth', 110, 90, 0.2, 0.1, { t: 0.2, lp: 500 });
  },
  status_corroded: (s) => {
    N(s, 'pink', 'bandpass', 4000, 1200, 0.45, 0.18, { q: 1.5, trem: [30, 0.7] });
    T(s, 'sawtooth', 250, 120, 0.4, 0.08, { lp: 900 });
    N(s, 'white', 'highpass', 5000, 5000, 0.2, 0.08, { t: 0.2 });
  },
  stat_up: (s) => {
    const ns = [67, 72, 76];
    for (let i = 0; i < ns.length; i++) T(s, 'triangle', hz(ns[i]), hz(ns[i]), 0.15, 0.16, { t: i * 0.06, rev: 0.25 });
    F(s, hz(91), 3.5, 1, 0.3, 0.06, { t: 0.18, rev: 0.4 });
  },
  stat_down: (s) => {
    const ns = [76, 71, 65];
    for (let i = 0; i < ns.length; i++) T(s, 'triangle', hz(ns[i]), hz(ns[i]) * 0.97, 0.18, 0.15, { t: i * 0.07, lp: 2500 });
    T(s, 'sine', 110, 60, 0.2, 0.15, { t: 0.15 });
  },
  battle_swap: (s) => {
    N(s, 'white', 'bandpass', 1200, 3500, 0.12, 0.16, { a: 0.02, q: 1 });
    N(s, 'white', 'bandpass', 3500, 800, 0.14, 0.14, { t: 0.12, q: 1 });
    T(s, 'sine', 400, 800, 0.1, 0.1);
    T(s, 'sine', 800, 400, 0.12, 0.1, { t: 0.12 });
  },
  battle_withdraw: (s) => {
    N(s, 'white', 'bandpass', 3000, 400, 0.45, 0.16, { q: 0.8 });
    T(s, 'triangle', 600, 200, 0.4, 0.12);
    T(s, 'sine', 300, 100, 0.3, 0.1, { t: 0.2 });
  },
  xp_tick: (s) => {
    T(s, 'square', 1500, 1500, 0.03, 0.09, { lp: 6000 });
    T(s, 'sine', 3000, 3000, 0.04, 0.05);
  },
  core_launch: (s) => {
    T(s, 'sine', 300, 1800, 0.35, 0.16, { a: 0.02 });
    N(s, 'white', 'bandpass', 1000, 4500, 0.3, 0.14, { a: 0.03, q: 1 });
    T(s, 'sine', 120, 50, 0.2, 0.3);
    F(s, 2200, 3.5, 1, 0.35, 0.07, { t: 0.3, rev: 0.4 });
  },
};

/** Cosmetic pitch variation (fraction either way), per id. Musical cues stay close to pitch. */
const JITTER: Partial<Record<SfxId, number>> = {
  ui_type: 0.1,
  ui_move: 0.04,
  step_hard: 0.04,
  step_soft: 0.04,
  step_metal: 0.04,
  step_snow: 0.05,
  step_sand: 0.05,
  step_water: 0.05,
  ui_confirm: 0.01,
  ui_cancel: 0.01,
  ui_tab: 0.02,
  pickup: 0.015,
  pickup_rare: 0.008,
  heal: 0.008,
  relay_lock: 0.005,
  system_repaired: 0.005,
  sleep: 0.005,
  wake: 0.005,
  alarm_siren: 0,
  hull_breach: 0.01,
  robot_reboot: 0.02,
  ship_laser: 0.06,
  tool_fire: 0.07,
  hit_enemy: 0.08,
  stat_up: 0.005,
  stat_down: 0.005,
  xp_tick: 0.01,
  hit_kinetic: 0.06,
  hit_direct: 0.04,
  turret: 0.05,
  dog_bark: 0.08,
};

/** Minimum gap between two plays of the same id (seconds). */
const MIN_GAP: Partial<Record<SfxId, number>> = {
  ui_type: 0.016,
  ui_move: 0.03,
  step_hard: 0.12,
  step_soft: 0.12,
  step_metal: 0.12,
  step_snow: 0.12,
  step_sand: 0.12,
  step_water: 0.12,
  tool_fire: 0.04,
  turret: 0.05,
  static_burst: 0.08,
  radio_chatter: 0.25,
};

export class Sfx {
  private readonly last = new Map<string, number>();

  constructor(private readonly g: Graph) {}

  play(id: SfxId, opts?: { volume?: number; pitch?: number; pan?: number }): void {
    const recipe = R[id];
    if (!recipe) return;
    const g = this.g;
    const now = g.ctx.currentTime;
    const gap = MIN_GAP[id] ?? 0.025;
    const prev = this.last.get(id);
    if (prev !== undefined && now - prev < gap) return;
    this.last.set(id, now);
    if (!g.take(1)) return;
    const jit = JITTER[id] ?? 0.03;
    const pitch = (opts?.pitch ?? 1) * (1 + (g.rnd() - 0.5) * 2 * jit);
    const vol = (opts?.volume ?? 1) * (0.92 + g.rnd() * 0.12);
    const s = new Shot(g, g.sfxBus, now + 0.005, vol, opts?.pan ?? 0, pitch);
    try {
      recipe(s);
    } finally {
      s.seal();
    }
  }
}
