// npc_warden — the Warden, the Seeder mind at the core of Cantor's Deep (finale). 64×64.
// One vast machine eye held in a hexagonal lattice of bone-pale struts and gold filigree: six
// nodes at the corners, an inner ring of eight relay beads that pulse in sequence, armoured lid
// plates, and root-cables trailing below. The iris burns Hush-magenta; `calm` is the same mind
// after it has been heard (Choir cyan).
// Anims: idle_down (slow pulse, drifting gaze, one static flicker), speak (iris breathes, lids
// narrow, beads flare), calm (cyan, untroubled).

import type { SpriteSheet } from '../../contracts/art';
import { buildSheet } from '../lib/index';
import {
  type Frame, type Inks, type MPal, GUNMETAL, HUSH_OPTIC, OPTIC_CYAN, anim, canvas, finish, glitch, inksOf, ln, px, sphere, type Canvas,
} from './ekit';

const ASH = ['#241c2b', '#4f4559', '#7d7287', '#a99fb0', '#d6cfd9'] as const;
const GOLD = ['#5e3f12', '#9a6a1e', '#d29d36', '#f2c766'] as const;
/** Deep violet-black lens glass. */
const LENS = ['#0a0812', '#16121f', '#251d33', '#3a2f4d'] as const;
const WARDEN: MPal = { shell: ASH, trim: GOLD, mech: GUNMETAL, optic: HUSH_OPTIC, extraRamps: [LENS] };
const CALM: MPal = { ...WARDEN, optic: OPTIC_CYAN };

const C = 31.5;
const LIGHT = [-0.6, -0.8] as const;

interface P { look: [number, number]; pupil: number; lid: number; pulse: number; flare: boolean; sway: number }
const D: P = { look: [0, 0], pupil: 1, lid: 0, pulse: 0, flare: false, sway: 0 };
const pp = (o: Partial<P>): P => ({ ...D, ...o });

function litLetter(dx: number, dy: number, hi: string, mid: string, lo: string): string {
  const l = Math.hypot(dx, dy) || 1;
  const d = (dx * LIGHT[0] + dy * LIGHT[1]) / l;
  return d > 0.35 ? hi : d < -0.35 ? lo : mid;
}

function ring(cv: Canvas, I: Inks, r: number, hi: string, mid: string, lo: string): void {
  const seen = new Set<number>();
  for (let i = 0; i < 360; i++) {
    const t = (i / 360) * Math.PI * 2;
    const x = Math.round(C + r * Math.cos(t)), y = Math.round(C + r * Math.sin(t));
    if (seen.has(y * 64 + x)) continue;
    seen.add(y * 64 + x);
    px(cv, x, y, litLetter(x - C, y - C, hi, mid, lo), I.K);
  }
}

function render(q: P, I: Inks): Frame {
  const cv = canvas(64, 64);
  const k = q.flare ? I.KH : I.K;
  // root cables trailing down (behind everything)
  for (const [x0, dx] of [[24, -3], [29, -1], [35, 1], [40, 3]] as const) {
    const sw = q.sway * (x0 < 32 ? 1 : -1);
    ln(cv, x0, 50, x0 + dx + sw, 57, 'c', I.K); ln(cv, x0 + dx + sw, 57, x0 + dx * 2, 62, 'b', I.K);
    px(cv, x0 + dx * 2, 62, 'E', I.K);
  }
  // hex lattice
  const hex: [number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const t = (Math.PI / 3) * i + Math.PI / 6;
    hex.push([Math.round(C + 27 * Math.cos(t)), Math.round(C + 27 * Math.sin(t))]);
  }
  for (let i = 0; i < 6; i++) {
    const a = hex[i]!, b = hex[(i + 1) % 6]!;
    const mx = (a[0] + b[0]) / 2 - C, my = (a[1] + b[1]) / 2 - C;
    ln(cv, a[0], a[1], b[0], b[1], litLetter(mx, my, 's', 'r', 'q'), I.K);
    // bone inner face of the frame (1 px inside the gold edge)
    const ia: [number, number] = [Math.round(C + (a[0] - C) * 0.95), Math.round(C + (a[1] - C) * 0.95)];
    const ib: [number, number] = [Math.round(C + (b[0] - C) * 0.95), Math.round(C + (b[1] - C) * 0.95)];
    ln(cv, ia[0], ia[1], ib[0], ib[1], litLetter(mx, my, '3', '2', '1'), I.K);
    // spoke to the inner ring
    const sx = Math.round(C + (a[0] - C) * 0.7), sy = Math.round(C + (a[1] - C) * 0.7);
    ln(cv, a[0], a[1], sx, sy, litLetter(a[0] - C, a[1] - C, '3', '2', '1'), I.K);
  }
  // inner ring (two bands) with relay beads
  ring(cv, I, 19, '4', '3', '2');
  ring(cv, I, 18, '2', '1', '1');
  ring(cv, I, 17, 'r', 'q', 'p');
  for (let i = 0; i < 8; i++) {
    const t = (Math.PI / 4) * i - Math.PI / 2;
    const x = Math.round(C + 18.5 * Math.cos(t)), y = Math.round(C + 18.5 * Math.sin(t));
    const lit = i === q.pulse % 8 || (q.flare && i % 2 === 0);
    sphere(cv, x, y, 1.5, 1.5, I.pal.shell);
    px(cv, x, y, lit ? 'X' : 'E', k);
    if (lit) { px(cv, x + 1, y, 'F', k); px(cv, x, y + 1, 'F', k); }
  }
  // corner nodes
  hex.forEach(([x, y], i) => {
    sphere(cv, x, y, 2.5, 2.5, I.pal.shell);
    px(cv, x, y, (i + q.pulse) % 3 === 0 ? 'F' : 'E', k);
    px(cv, x - 1, y - 1, '4', I.K);
  });
  // the eye: gold bezel, dark lens, glowing iris, slit pupil
  sphere(cv, C, C, 13, 13, [GOLD[0], GOLD[1], GOLD[2], GOLD[3], GOLD[3]]);
  sphere(cv, C, C, 11, 11, [LENS[0], LENS[0], LENS[1], LENS[2], LENS[3]], { ambient: 0.05 });
  const ix = C + q.look[0], iy = C + q.look[1];
  for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) {
    const r = Math.hypot(x, y);
    if (r > 7.6) continue;
    const X = Math.round(ix + x), Y = Math.round(iy + y);
    if (Math.hypot(X - C, Y - C) > 10.5) continue;
    // radial striations
    const ang = Math.atan2(y, x);
    const stri = Math.abs(Math.sin(ang * 6)) > 0.85;
    let ch = r > 6.5 ? 'E' : r > 4.5 ? (stri ? 'E' : 'F') : r > 2.5 ? 'X' : 'F';
    if (Math.abs(x) <= (q.pupil === 0 ? 0 : q.pupil === 1 ? 0.6 : 1.6) && r < 6) ch = 'k';
    px(cv, X, Y, ch, k);
  }
  // specular glint on the lens (upper-left), not emissive
  px(cv, Math.round(C) - 6, Math.round(C) - 6, '4', I.K); px(cv, Math.round(C) - 5, Math.round(C) - 6, '3', I.K); px(cv, Math.round(C) - 6, Math.round(C) - 5, '3', I.K);
  // armoured lid plates
  const lid = 2 + q.lid;
  for (let y = 0; y < lid; y++) {
    const yy = Math.round(C) - 12 + y, yb = Math.round(C) + 12 - y;
    for (let x = -12; x <= 12; x++) {
      const X = Math.round(C) + x;
      if (Math.hypot(X - C, yy - C) <= 12.6) px(cv, X, yy, y === lid - 1 ? 'q' : x < -3 ? '4' : x > 4 ? '2' : '3', I.K);
      if (Math.hypot(X - C, yb - C) <= 12.6) px(cv, X, yb, y === lid - 1 ? 'p' : x < -3 ? '2' : '1', I.K);
    }
  }
  return finish(cv, I.rs);
}

export function wardenSheet(id: string): SpriteSheet {
  const H = inksOf(WARDEN), Q = inksOf(CALM);
  const idleP = [
    pp({ pulse: 0 }), pp({ pulse: 1, look: [-1, 0] }), pp({ pulse: 2, look: [-1, 0], sway: 1 }), pp({ pulse: 3, look: [-1, 1], sway: 1 }),
    pp({ pulse: 4, look: [0, 1] }), pp({ pulse: 5, look: [1, 0], sway: -1 }), pp({ pulse: 6, look: [1, 0], sway: -1 }), pp({ pulse: 7 }),
  ];
  const idle = idleP.map((q) => render(q, H));
  idle[5] = glitch(idle[5]!, 4242);
  const speakP = [pp({ pupil: 2, lid: 1, flare: true, pulse: 0 }), pp({ pupil: 1, lid: 2, pulse: 2 }), pp({ pupil: 0, lid: 3, flare: true, pulse: 4 }), pp({ pupil: 1, lid: 1, pulse: 6 })];
  const calmP = [pp({ pupil: 2, pulse: 0 }), pp({ pupil: 2, pulse: 2, sway: 1 }), pp({ pupil: 2, pulse: 4 }), pp({ pupil: 2, pulse: 6, sway: -1 })];
  const sheet = buildSheet(id, {
    idle_down: anim(idle, 4),
    speak: anim(speakP.map((q) => render(q, H)), 6),
    calm: anim(calmP.map((q) => render(q, Q)), 3),
  }, { anchorX: 32, anchorY: 64 });
  return sheet;
}

