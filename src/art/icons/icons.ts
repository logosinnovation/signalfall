// SIGNALFALL UI icons, 16×16 (content inside a 1-px margin so the outline fits).
// Recipe per icon: flat shapes in palette mid-tones → directional bevel (lit top-left rim,
// shaded bottom-right, per material) → hand-placed glints → one hue-matched outline pass.
// Icons sit on navy glass panels, so every icon keeps a bright interior that carries the
// silhouette even where the dark outline melts into the panel.

import type { PixelImage } from '../../contracts/art';
import {
  PAL, RampSet, autoOutline, bevel, circle, createImage, ellipse, hline, line, plot, polygon, rect,
  stamp, vline, type Color,
} from '../lib/index';

const ST = PAL.steel, CY = PAL.cyan, AM = PAL.amber, OR = PAL.orange, VI = PAL.violet, OL = PAL.olive;
const RD = PAL.red, GR = PAL.green, INK = PAL.ink, RG = PAL.regolith;
const WOOD = ['#2e1a0e', '#5a3820', '#8a5a32', '#b07a45', '#d49a5c'] as const;
const PAPER = ['#4a4038', '#8c7f6c', '#c9bc9f', '#e8dcc0', '#fbf3df'] as const;
const NAVY = ['#0b0e1f', '#1b2448', '#2c3c6e', '#4a62a0', '#7f97cf'] as const;
const SKIN = ['#6e3d29', '#9a5f42', '#c88a63', '#e9b48f'] as const;

const RS = new RampSet([ST, CY, AM, OR, VI, OL, RD, GR, PAL.magenta, INK, RG, WOOD, PAPER, NAVY, SKIN]);

type Draw = (g: PixelImage) => void;

/** Build an icon: base shapes, bevel, details (unbevelled), outline. */
function make(base: Draw, details?: Draw, o: { bevel?: boolean } = {}): PixelImage {
  const g = createImage(16, 16);
  base(g);
  if (o.bevel !== false) bevel(g, { ramps: RS, byColor: true });
  details?.(g);
  return autoOutline(g, { ramps: RS });
}

/** ASCII icon: digits 1-4 = ramp A[1..4], a-d = ramp B[1..4], w-z = ramp C[1..4], k/n ink, W white. */
function ascii(rows: readonly string[], A: readonly Color[], B: readonly Color[] = ST, C: readonly Color[] = CY): PixelImage {
  const key: Record<string, Color> = { k: INK[2], n: INK[3], W: '#ffffff' };
  '1234'.split('').forEach((ch, i) => { key[ch] = A[Math.min(A.length - 1, i + 1)]!; });
  'abcd'.split('').forEach((ch, i) => { key[ch] = B[Math.min(B.length - 1, i + 1)]!; });
  'wxyz'.split('').forEach((ch, i) => { key[ch] = C[Math.min(C.length - 1, i + 1)]!; });
  const g = createImage(16, 16);
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  stamp(g, rows, Math.floor((16 - w) / 2), Math.floor((16 - h) / 2), key);
  return autoOutline(g, { ramps: RS });
}

function glint(g: PixelImage, x: number, y: number): void { plot(g, x, y, '#ffffff'); }

// ================================================================ status

const health = (): PixelImage => ascii([
  '..3333..3332..',
  '.3WW33333332 .'.replace(' ', '2'),
  '3W433333333322',
  '34333333333322',
  '33333333333222',
  '.333333333322.',
  '..3333333222..',
  '...33333222...',
  '....333222....',
  '.....3222.....',
  '......22......',
], RD);

const integrity = (): PixelImage => ascii([
  'dddddddddddc',
  'dcccc43ccccb',
  'dcccc43ccccb',
  'dc44444333cb',
  'dc33333322cb',
  'dcccc32ccccb',
  'dcccc32ccccb',
  '.dccc32cccb.',
  '.dcccccccbb.',
  '..dccccccb..',
  '...dccccb...',
  '....dcbb....',
  '.....bb.....',
], CY, ST);

const energy = (): PixelImage => make((g) => {
  polygon(g, [[10, 1], [3, 9], [7, 9], [5, 14], [12, 6], [8, 6], [11, 1]], AM[3]);
}, (g) => { line(g, 9, 2, 5, 7, AM[4]); glint(g, 9, 2); });

const scrap = (): PixelImage => make((g) => {
  // bent rusty plate
  polygon(g, [[1, 9], [7, 6], [14, 9], [10, 14], [2, 13]], OR[2]);
  line(g, 4, 11, 11, 9, OR[1]);
  // hex nut on top
  polygon(g, [[6, 3], [10, 2], [13, 5], [12, 9], [8, 10], [5, 7]], ST[3]);
}, (g) => {
  circle(g, 9, 6, 1.5, INK[2]);
  plot(g, 3, 12, OR[1]); plot(g, 12, 10, OR[3]);
  glint(g, 7, 4);
});

const fuel = (): PixelImage => make((g) => {
  rect(g, 4, 1, 8, 2, ST[2]);
  rect(g, 3, 3, 10, 10, GR[2]);
  rect(g, 4, 13, 8, 2, ST[2]);
}, (g) => {
  rect(g, 5, 4, 2, 8, GR[4]); rect(g, 7, 4, 1, 8, GR[3]);
  hline(g, 4, 11, 7, GR[1]);
  rect(g, 9, 9, 2, 2, GR[4]); glint(g, 5, 4);
  hline(g, 5, 10, 1, ST[4]);
});

const hull = (): PixelImage => make((g) => {
  polygon(g, [[8, 1], [13, 10], [13, 13], [8, 11], [3, 13], [3, 10]], ST[3]);
  rect(g, 6, 13, 4, 2, OR[2]);
}, (g) => {
  rect(g, 7, 4, 2, 3, CY[3]); plot(g, 7, 4, CY[4]);
  line(g, 4, 11, 7, 9, ST[2]); line(g, 12, 11, 9, 9, ST[1]);
  plot(g, 7, 14, AM[4]); plot(g, 8, 14, AM[3]);
});

// ================================================================ components

const servo = (): PixelImage => make((g) => {
  rect(g, 1, 4, 9, 9, ST[2]);
  rect(g, 10, 7, 2, 3, ST[3]);
  circle(g, 12.5, 8.5, 3, AM[3]);
}, (g) => {
  for (const [x, y] of [[12, 4], [12, 12], [15, 8], [9, 8]] as const) plot(g, x, y, AM[3]);
  circle(g, 12.5, 8.5, 1, INK[2]);
  hline(g, 2, 8, 7, ST[1]); hline(g, 2, 8, 10, ST[1]);
  rect(g, 2, 5, 2, 1, ST[4]);
});

const capacitor = (): PixelImage => make((g) => {
  rect(g, 4, 1, 8, 10, CY[2]);
  rect(g, 4, 1, 8, 2, ST[3]);
  vline(g, 6, 11, 14, ST[3]); vline(g, 10, 11, 14, ST[3]);
}, (g) => {
  vline(g, 5, 3, 9, CY[4]); vline(g, 6, 3, 9, CY[3]);
  hline(g, 4, 11, 7, CY[1]);
  plot(g, 9, 5, '#ffffff'); plot(g, 9, 4, '#ffffff'); plot(g, 10, 5, '#ffffff');
  plot(g, 6, 14, ST[1]); plot(g, 10, 14, ST[1]);
});

const alloy = (): PixelImage => make((g) => {
  polygon(g, [[3, 8], [13, 8], [14, 13], [2, 13]], ST[3]);
  polygon(g, [[5, 3], [12, 3], [13, 8], [4, 8]], ST[3]);
}, (g) => {
  hline(g, 4, 12, 8, ST[1]);
  hline(g, 6, 11, 4, ST[5]); hline(g, 4, 12, 9, ST[4]);
  glint(g, 6, 4);
});

const lens = (): PixelImage => make((g) => {
  circle(g, 7.5, 7.5, 6.5, ST[2]);
  circle(g, 7.5, 7.5, 5, CY[2]);
}, (g) => {
  circle(g, 7.5, 7.5, 4, CY[2]);
  ellipse(g, 6.5, 6.5, 3, 3, CY[3]);
  circle(g, 6, 6, 1.5, CY[4]);
  glint(g, 5, 5); plot(g, 10, 10, CY[4]);
});

const coolant = (): PixelImage => make((g) => {
  rect(g, 5, 1, 6, 2, ST[3]);
  rect(g, 4, 3, 8, 11, CY[1]);
}, (g) => {
  rect(g, 5, 4, 6, 3, '#dff6ff');
  rect(g, 5, 7, 6, 6, CY[3]); vline(g, 5, 7, 12, CY[4]); hline(g, 5, 10, 12, CY[2]);
  // snowflake
  plot(g, 8, 8, '#ffffff'); plot(g, 7, 9, '#ffffff'); plot(g, 9, 9, '#ffffff'); plot(g, 8, 10, '#ffffff'); plot(g, 8, 9, CY[4]);
  glint(g, 5, 4);
});

const logic = (): PixelImage => make((g) => {
  for (let i = 0; i < 4; i++) {
    const p = 4 + i * 2;
    vline(g, p, 1, 2, ST[3]); vline(g, p, 13, 14, ST[3]);
    hline(g, 1, 2, p, ST[3]); hline(g, 13, 14, p, ST[3]);
  }
  rect(g, 3, 3, 10, 10, NAVY[2]);
}, (g) => {
  rect(g, 6, 6, 4, 4, GR[3]); rect(g, 6, 6, 2, 2, GR[4]);
  hline(g, 4, 5, 7, GR[2]); vline(g, 8, 4, 5, GR[2]); hline(g, 10, 11, 8, GR[2]); vline(g, 7, 10, 11, GR[2]);
  plot(g, 4, 4, NAVY[4]);
});

const antenna = (): PixelImage => make((g) => {
  // dish
  polygon(g, [[2, 3], [9, 8], [6, 11], [1, 6]], ST[3]);
  vline(g, 6, 9, 13, ST[2]);
  rect(g, 3, 13, 7, 2, ST[2]);
}, (g) => {
  line(g, 5, 7, 9, 4, ST[4]); plot(g, 9, 4, CY[4]);
  // waves
  line(g, 11, 2, 12, 3, CY[3]); line(g, 12, 4, 12, 5, CY[3]);
  line(g, 13, 0, 14, 2, CY[2]); line(g, 14, 3, 14, 6, CY[2]);
});

const biogel = (): PixelImage => make((g) => {
  ellipse(g, 7.5, 9, 6, 5, GR[2]);
  ellipse(g, 7, 5, 3.5, 3, GR[2]);
}, (g) => {
  ellipse(g, 6.5, 8.5, 4, 3, GR[3]);
  circle(g, 5, 6, 1.5, GR[4]); glint(g, 5, 5);
  circle(g, 10, 11, 1, GR[4]); plot(g, 8, 12, GR[1]);
});

const quantum = (): PixelImage => make((g) => {
  rect(g, 3, 1, 10, 2, ST[3]);
  rect(g, 4, 3, 8, 10, VI[2]);
  rect(g, 3, 13, 10, 2, ST[3]);
}, (g) => {
  // copper-violet windings around a glowing cyan core
  for (let y = 3; y < 13; y += 2) { hline(g, 4, 11, y, VI[3]); plot(g, 4, y, VI[4]); plot(g, 11, y + 1, VI[1]); }
  vline(g, 7, 3, 12, CY[3]); vline(g, 8, 3, 12, CY[2]);
  for (let y = 4; y < 13; y += 2) plot(g, 7, y, CY[4]);
  hline(g, 4, 11, 1, ST[5]);
  plot(g, 13, 5, CY[4]); plot(g, 14, 5, CY[3]); plot(g, 13, 4, CY[3]); plot(g, 1, 10, CY[3]);
});

// ================================================================ goods

const ration = (): PixelImage => make((g) => {
  polygon(g, [[1, 7], [11, 2], [14, 7], [4, 13]], OR[2]);
}, (g) => {
  // crimped ends and label
  line(g, 1, 7, 4, 13, OR[4]); line(g, 11, 2, 14, 7, OR[1]);
  line(g, 5, 7, 10, 5, PAPER[4]); line(g, 6, 8, 11, 6, PAPER[3]);
  plot(g, 7, 7, RD[3]); plot(g, 8, 6, RD[3]);
});

const medkit = (): PixelImage => make((g) => {
  rect(g, 5, 1, 6, 3, ST[2]);
  rect(g, 6, 2, 4, 2, 0);
  rect(g, 1, 4, 14, 10, ST[4]);
}, (g) => {
  rect(g, 7, 6, 2, 6, RD[2]); rect(g, 5, 8, 6, 2, RD[2]);
  vline(g, 7, 6, 11, RD[3]); hline(g, 5, 10, 8, RD[3]);
  hline(g, 2, 13, 5, ST[5]);
});

const sample = (): PixelImage => make((g) => {
  // tilted test tube
  polygon(g, [[9, 0], [13, 3], [6, 13], [3, 14], [2, 11]], ST[4]);
}, (g) => {
  polygon(g, [[7, 6], [10, 7], [6, 12], [4, 13], [3, 11]], GR[3]);
  line(g, 3, 11, 7, 6, GR[4]);
  line(g, 9, 0, 13, 3, ST[2]);
  plot(g, 5, 10, '#ffffff'); plot(g, 8, 3, '#ffffff');
});

const datashard = (): PixelImage => make((g) => {
  polygon(g, [[4, 1], [12, 1], [12, 11], [9, 14], [4, 14]], NAVY[3]);
}, (g) => {
  rect(g, 5, 3, 6, 2, CY[3]); hline(g, 5, 10, 3, CY[4]);
  for (let y = 7; y <= 12; y += 2) hline(g, 5, 6 + ((y * 3) % 4), y, CY[2]);
  vline(g, 10, 7, 11, VI[3]);
  rect(g, 5, 14, 5, 1, AM[3]);
});

// ================================================================ roles

const roleEngineer = (): PixelImage => make((g) => {
  // wrench, diagonal
  polygon(g, [[2, 12], [10, 4], [12, 6], [4, 14]], OR[3]);
  circle(g, 11.5, 4.5, 3.5, OR[3]);
  rect(g, 11, 1, 2, 4, 0); rect(g, 12, 3, 3, 2, 0);
  plot(g, 13, 2, 0); plot(g, 13, 3, 0);
}, (g) => { line(g, 3, 12, 9, 6, OR[4]); circle(g, 3.5, 12.5, 0.8, OR[1]); });

const roleScout = (): PixelImage => make((g) => {
  polygon(g, [[8, 1], [10, 6], [15, 11], [10, 11], [8, 14], [6, 11], [1, 11], [6, 6]], VI[3]);
}, (g) => {
  line(g, 8, 2, 8, 12, VI[4]); line(g, 2, 11, 6, 7, VI[4]);
  plot(g, 8, 5, AM[3]); plot(g, 8, 6, AM[4]);
});

const roleScientist = (): PixelImage => make((g) => {
  // flask
  rect(g, 6, 1, 4, 5, ST[4]);
  polygon(g, [[6, 5], [9, 5], [14, 13], [13, 14], [2, 14], [1, 13]], ST[4]);
}, (g) => {
  polygon(g, [[4, 10], [11, 10], [13, 13], [2, 13]], CY[3]);
  hline(g, 4, 11, 10, CY[4]);
  plot(g, 7, 11, '#ffffff'); plot(g, 10, 12, CY[4]);
  hline(g, 5, 10, 1, ST[5]);
});

const roleMilitary = (): PixelImage => make((g) => {
  polygon(g, [[2, 2], [13, 2], [13, 9], [8, 14], [7, 14], [2, 9]], OL[3]);
}, (g) => {
  for (let i = 0; i < 2; i++) {
    line(g, 4, 5 + i * 3, 7, 8 + i * 3, OL[4]); line(g, 8, 8 + i * 3, 11, 5 + i * 3, OL[4]);
    line(g, 4, 6 + i * 3, 7, 9 + i * 3, OL[1]); line(g, 8, 9 + i * 3, 11, 6 + i * 3, OL[1]);
  }
});

// ================================================================ misc UI

const objective = (): PixelImage => make((g) => {
  vline(g, 3, 1, 14, ST[3]);
  polygon(g, [[4, 1], [13, 3], [10, 5], [13, 8], [4, 8]], AM[3]);
}, (g) => {
  hline(g, 2, 5, 14, ST[2]);
  line(g, 5, 2, 11, 3, AM[4]);
  plot(g, 3, 1, ST[5]);
});

const alert = (): PixelImage => make((g) => {
  polygon(g, [[7, 1], [8, 1], [15, 14], [0, 14]], AM[3]);
}, (g) => {
  rect(g, 7, 5, 2, 5, INK[2]); rect(g, 7, 11, 2, 2, INK[2]);
  line(g, 7, 2, 2, 12, AM[4]);
});

const save = (): PixelImage => make((g) => {
  polygon(g, [[1, 1], [12, 1], [14, 3], [14, 14], [1, 14]], NAVY[3]);
}, (g) => {
  rect(g, 4, 1, 7, 5, ST[3]); rect(g, 8, 2, 2, 3, NAVY[1]);
  rect(g, 3, 8, 10, 6, PAPER[3]); hline(g, 3, 12, 8, PAPER[4]);
  hline(g, 4, 11, 10, CY[2]); hline(g, 4, 9, 12, CY[2]);
});

const lock = (): PixelImage => make((g) => {
  circle(g, 7.5, 5.5, 4.5, ST[3]);
  circle(g, 7.5, 5.5, 2.5, 0);
  rect(g, 5, 6, 6, 2, 0);
  rect(g, 2, 7, 12, 8, AM[3]);
}, (g) => {
  rect(g, 7, 9, 2, 2, INK[2]); rect(g, 7, 11, 2, 2, INK[2]);
  hline(g, 3, 12, 8, AM[4]);
});

const star = (): PixelImage => make((g) => {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 3 : 7.2;
    pts.push([7.5 + Math.cos(a) * r, 8 + Math.sin(a) * r]);
  }
  polygon(g, pts, AM[3]);
}, (g) => { plot(g, 6, 6, AM[4]); plot(g, 7, 5, '#ffffff'); plot(g, 7, 6, AM[4]); });

const relay = (): PixelImage => make((g) => {
  // lattice mast
  polygon(g, [[7, 4], [8, 4], [11, 14], [4, 14]], ST[3]);
  polygon(g, [[7, 7], [8, 7], [9, 14], [6, 14]], 0);
}, (g) => {
  line(g, 6, 9, 9, 12, ST[2]); line(g, 9, 9, 6, 12, ST[2]);
  circle(g, 7.5, 3, 1.5, CY[3]); plot(g, 7, 2, '#ffffff');
  // signal arcs
  for (const s of [1, -1] as const) {
    const x = (v: number): number => (s === 1 ? v : 15 - v);
    vline(g, x(11), 2, 4, CY[3]); plot(g, x(10), 1, CY[3]); plot(g, x(10), 5, CY[3]);
    vline(g, x(13), 1, 5, CY[2]); plot(g, x(12), 0, CY[2]); plot(g, x(12), 6, CY[2]);
  }
});

const fragment = (): PixelImage => make((g) => {
  polygon(g, [[8, 0], [12, 5], [10, 14], [5, 14], [3, 6]], CY[3]);
  polygon(g, [[8, 0], [12, 5], [10, 14], [8, 14]], VI[3]);
}, (g) => {
  line(g, 8, 1, 8, 13, '#e8f6ff');
  line(g, 4, 6, 7, 3, CY[4]);
  plot(g, 13, 2, '#ffffff'); plot(g, 13, 1, CY[4]); plot(g, 14, 2, CY[4]); plot(g, 12, 2, CY[4]); plot(g, 13, 3, CY[4]);
  plot(g, 2, 11, VI[4]);
});

const crew = (): PixelImage => make((g) => {
  // back figure
  circle(g, 10.5, 4.5, 2.5, SKIN[2]);
  rect(g, 7, 8, 8, 6, NAVY[3]);
  // front figure
  circle(g, 5.5, 6, 2.8, SKIN[3]);
  rect(g, 1, 10, 9, 5, CY[2]);
}, (g) => {
  hline(g, 3, 8, 3, '#45291b'); hline(g, 4, 7, 4, '#45291b');
  hline(g, 9, 12, 2, '#24202e');
  plot(g, 5, 11, CY[4]); plot(g, 5, 12, CY[4]);
});

const map = (): PixelImage => make((g) => {
  polygon(g, [[1, 3], [5, 1], [10, 3], [14, 1], [14, 12], [10, 14], [5, 12], [1, 14]], PAPER[3]);
}, (g) => {
  line(g, 5, 2, 5, 12, PAPER[2]); line(g, 10, 4, 10, 13, PAPER[2]);
  for (const [x, y] of [[3, 11], [4, 9], [6, 8], [8, 9], [9, 7]] as const) plot(g, x, y, RD[2]);
  circle(g, 11, 5, 1.6, RD[3]); plot(g, 10, 4, RD[4]); vline(g, 11, 7, 8, RD[2]);
  plot(g, 2, 5, GR[3]); plot(g, 3, 5, GR[3]); plot(g, 12, 11, CY[2]); plot(g, 13, 10, CY[2]);
});

const settings = (): PixelImage => make((g) => {
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const x = 7.5 + Math.cos(a) * 5.6, y = 7.5 + Math.sin(a) * 5.6;
    rect(g, Math.round(x - 1), Math.round(y - 1), 2, 2, ST[3]);
  }
  circle(g, 7.5, 7.5, 5, ST[3]);
  circle(g, 7.5, 7.5, 2, 0);
}, (g) => { plot(g, 5, 4, ST[5]); });

/** Every icon this folder provides, by id. */
export const ICONS: Readonly<Record<string, () => PixelImage>> = {
  i_health: health, i_integrity: integrity, i_energy: energy, i_scrap: scrap, i_fuel: fuel, i_hull: hull,
  i_servo: servo, i_capacitor: capacitor, i_alloy: alloy, i_lens: lens, i_coolant: coolant, i_logic: logic,
  i_antenna: antenna, i_biogel: biogel, i_quantum: quantum,
  i_ration: ration, i_medkit: medkit, i_sample: sample, i_datashard: datashard,
  i_role_engineer: roleEngineer, i_role_scout: roleScout, i_role_scientist: roleScientist, i_role_military: roleMilitary,
  i_objective: objective, i_alert: alert, i_save: save, i_lock: lock, i_star: star, i_relay: relay,
  i_fragment: fragment, i_crew: crew, i_map: map, i_settings: settings,
};

