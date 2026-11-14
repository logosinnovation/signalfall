// enemy_warden_node — a Seeder jammer spire in Cantor's Deep (hushed only; not rebootable).
// Three root claws grip the ground, a drum houses the swarmling cradle hatch, a tapering spire of
// gold-collared segments carries a pulse of jamming coils up to a tuning-fork emitter holding a
// magenta prism that throws out interference arcs. 24×36 (spire ~33 px tall), roots on row 34.
// Attack (spawn pulse): prism flares and the arcs bunch (warning), the hatch blazes open, release.

import type { SpriteSheet } from '../../contracts/art';
import {
  type Dir3, type Frame, type Inks, type MPal, type MachineSpec, GLINT_B, GLINT_S, GUNMETAL, OPTIC_CYAN,
  buildMachine, canvas, finish, fx, glowKey, ln, px, run, type Canvas, type Ink,
} from './ekit';

const IVORY = ['#4f4636', '#8a7d62', '#bdb092', '#e2d8bd', '#faf4e2'] as const;
const GOLD = ['#5e3f12', '#9a6a1e', '#d29d36', '#f2c766'] as const;
const ASH = ['#2a2231', '#574d61', '#83798c', '#aca3b2', '#d4cdd8'] as const;
export const NODE_PAL: MPal = { shell: IVORY, trim: GOLD, mech: GUNMETAL, optic: OPTIC_CYAN, hushShell: ASH };

interface P { pulse: number; wave: number; hot: boolean; glint: 0 | 1 | 2; hatch: number; slump: number; release: boolean }
const D: P = { pulse: 0, wave: 0, hot: false, glint: 0, hatch: 0, slump: 0, release: false };
const p = (o: Partial<P>): P => ({ ...D, ...o });

const CYL = '34433322221';
/** A cylinder band shaded by column (lit left), `w` wide centred on 11.5. */
function band(cv: Canvas, y: number, w: number, k: Ink, letters = CYL): void {
  const x0 = 12 - Math.ceil(w / 2);
  for (let i = 0; i < w; i++) {
    const t = w <= 1 ? 0 : i / (w - 1);
    px(cv, x0 + i, y, letters[Math.min(letters.length - 1, Math.round(t * (letters.length - 1)))]!, k);
  }
}

function render(d: Dir3, q: P, I: Inks): Frame {
  const cv = canvas(24, 36);
  const s = q.slump;
  const k = q.hot ? I.KH : I.K;
  // root claws
  ln(cv, 8, 30, 4, 33, 'd', I.K); ln(cv, 4, 33, 3, 34, 'c', I.K); ln(cv, 8, 31, 5, 34, 'c', I.K);
  ln(cv, 15, 30, 19, 33, 'c', I.K); ln(cv, 19, 33, 20, 34, 'b', I.K); ln(cv, 15, 31, 18, 34, 'b', I.K);
  run(cv, 10, 13, 34, 'c', I.K);
  // drum
  for (let y = 27; y <= 33; y++) band(cv, y, 10, I.K);
  band(cv, 27, 10, I.K, '44443333222');
  run(cv, 7, 16, 28, 'r', I.K); px(cv, 7, 28, 's', I.K); px(cv, 8, 28, 's', I.K); px(cv, 16, 28, 'q', I.K);
  if (d !== 'up') {
    const hx = d === 'right' ? 12 : 10;
    for (let y = 30; y <= 32; y++) run(cv, hx, hx + 3, y, 'k', I.K);
    if (q.hatch > 0 && s === 0) {
      run(cv, hx, hx + 3, 31, q.hatch === 2 ? 'X' : 'F', k); run(cv, hx + 1, hx + 2, 30, 'E', k); run(cv, hx + 1, hx + 2, 32, 'E', k);
    } else {
      run(cv, hx, hx + 3, 31, 'b', I.K);
    }
  }
  // spire segments (tilted when slumped)
  const top = 9;
  const lean = (y: number): number => (s ? Math.round(((26 - y) / 17) * (s + 1)) : 0);
  for (let y = 26; y >= top; y--) {
    const seg = Math.floor((26 - y) / 4);
    const w = Math.max(2, 6 - Math.floor((26 - y) / 6));
    const collar = (26 - y) % 4 === 0;
    const k2 = I.K;
    const dx = lean(y);
    // band() centres on 11.5; shift by drawing then offsetting is complex, so draw by hand
    const x0 = 12 - Math.ceil((collar ? w + 2 : w) / 2) + dx;
    const ww = collar ? w + 2 : w;
    for (let i = 0; i < ww; i++) {
      const t = ww <= 1 ? 0 : i / (ww - 1);
      const letters = collar ? 'srrqqp' : CYL;
      px(cv, x0 + i, y, letters[Math.min(letters.length - 1, Math.round(t * (letters.length - 1)))]!, k2);
    }
    // coils: a glowing dot per segment, the pulse segment bright
    if (!collar && (26 - y) % 4 === 2 && s === 0) {
      const lit = seg === q.pulse % 5;
      px(cv, 11 + dx, y, lit ? 'X' : 'E', k); px(cv, 12 + dx, y, lit ? 'F' : 'E', k);
    }
  }
  // tuning-fork emitter
  const ex = 11 + lean(top - 1);
  ln(cv, ex - 2, top, ex - 3, top - 4, 'r', I.K); ln(cv, ex - 3, top - 4, ex - 2, top - 6, 's', I.K);
  ln(cv, ex + 3, top, ex + 4, top - 4, 'q', I.K); ln(cv, ex + 4, top - 4, ex + 3, top - 6, 'r', I.K);
  run(cv, ex - 2, ex + 3, top, 'q', I.K);
  // prism
  const py = top - 6;
  if (s < 2) {
    const pk = s ? I.K : k;
    px(cv, ex, py, 'F', pk); px(cv, ex + 1, py, 'E', pk);
    run(cv, ex - 1, ex + 2, py + 1, 'F', pk); px(cv, ex, py + 1, 'X', pk);
    run(cv, ex - 1, ex + 2, py + 2, 'E', pk); px(cv, ex, py + 2, 'X', pk); px(cv, ex + 1, py + 2, 'F', pk);
    run(cv, ex - 1, ex + 2, py + 3, 'E', pk); px(cv, ex + 1, py + 3, 'F', pk);
    px(cv, ex, py + 4, 'E', pk); px(cv, ex + 1, py + 4, 'E', pk);
  } else {
    run(cv, ex - 1, ex + 2, py + 3, 'b', I.K); run(cv, ex, ex + 1, py + 4, 'a', I.K);
  }
  let f = finish(cv, I.rs);
  const gk = glowKey(I.pal);
  const cyP = py + 2;
  if (s === 0 && q.wave > 0) {
    const r = q.wave === 1 ? 4 : q.wave === 2 ? 6 : 8;
    f = fx(f, ['F', 'X', 'F'], ex - r, cyP - 1, gk);
    f = fx(f, ['F', 'X', 'F'], ex + 1 + r, cyP - 1, gk);
    if (r >= 6) { f = fx(f, ['X'], ex - r + 1, cyP - 2, gk); f = fx(f, ['X'], ex + r, cyP - 2, gk); f = fx(f, ['X'], ex - r + 1, cyP + 2, gk); f = fx(f, ['X'], ex + r, cyP + 2, gk); }
  }
  if (q.glint === 1) f = fx(f, GLINT_S, ex - 1, cyP - 1, gk);
  if (q.glint === 2) f = fx(f, GLINT_B, ex - 2, cyP - 2, gk);
  if (q.release) f = fx(f, ['F.X.X.F', '.XWWWX.'], 8, 32, gk);
  return f;
}

export const NODE_SPEC: MachineSpec<P> = {
  w: 24, h: 36, anchorX: 12, anchorY: 36,
  render,
  idle: [p({ pulse: 0, wave: 1 }), p({ pulse: 1, wave: 2 }), p({ pulse: 2, wave: 3 }), p({ pulse: 3, wave: 0 }), p({ pulse: 4, wave: 1 }), p({ pulse: 0, wave: 2 }), p({ pulse: 1, wave: 3 }), p({ pulse: 2 })],
  idleFps: 6,
  glitchAt: 4,
  move: [p({ pulse: 0, wave: 1 }), p({ pulse: 1, wave: 2 }), p({ pulse: 2, wave: 3 }), p({ pulse: 3 })],
  moveFps: 6,
  attack: [
    p({ hot: true, glint: 1, wave: 1, pulse: 4, hatch: 1 }),
    p({ hot: true, glint: 2, wave: 1, pulse: 0, hatch: 1 }),
    p({ hot: true, hatch: 2, release: true, wave: 3, pulse: 1 }),
    p({ hatch: 1, pulse: 2, wave: 2 }),
  ],
  attackFps: 6,
  die: [p({ slump: 1 }), p({ slump: 2 })],
  sparkAt: [9, 3],
};

export function wardenNodeSheet(id: string): SpriteSheet {
  return buildMachine(id, NODE_SPEC, NODE_PAL, 'hushed');
}
