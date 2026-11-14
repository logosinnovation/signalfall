// SIGNALFALL ability icons (12x12, content inside a 1-px margin so the outline fits) plus the radio, the ship
// system icons and the reactor. Same recipe as icons.ts: flat shapes in palette mid-tones, a directional bevel
// (lit top-left rim, shaded bottom-right), hand-placed glints, one hue-matched outline pass.
// Role tint: Engineer orange, Scout violet, Scientist cyan + white, Military olive.

import type { PixelImage } from '../../contracts/art';
import { defineIcon } from '../lib/registry';
import {
  PAL, RampSet, autoOutline, bevel, circle, createImage, ditherPick, ellipse, hline, line, plot, polygon, rect, vline, ellipseOutline, stamp,
  type Color,
} from '../lib/index';

const ST = PAL.steel, CY = PAL.cyan, AM = PAL.amber, OR = PAL.orange, VI = PAL.violet, OL = PAL.olive;
const RD = PAL.red, GR = PAL.green, INK = PAL.ink, MG = PAL.magenta;
const WOOD = ['#2e1a0e', '#5a3820', '#8a5a32', '#b07a45', '#d49a5c'] as const;
const NAVY = ['#0b0e1f', '#1b2448', '#2c3c6e', '#4a62a0', '#7f97cf'] as const;
const RS = new RampSet([ST, CY, AM, OR, VI, OL, RD, GR, MG, INK, PAL.regolith, NAVY, WOOD]);
const WHITE = '#ffffff';

type Draw = (g: PixelImage) => void;

function make(base: Draw, details?: Draw, o: { bevel?: boolean } = {}): PixelImage {
  const g = createImage(12, 12);
  base(g);
  if (o.bevel !== false) bevel(g, { ramps: RS, byColor: true });
  details?.(g);
  return autoOutline(g, { ramps: RS });
}

function stampAt(g: PixelImage, rows: readonly string[], x: number, y: number, key: Record<string, Color>): void {
  stamp(g, rows, x, y, key);
}

const glint = (g: PixelImage, x: number, y: number): void => plot(g, x, y, WHITE);

// ================================================================ Engineer (orange)

const construct: () => PixelImage = () => make((g) => {
  rect(g, 1, 1, 7, 4, OR[3]);       // hammer head
  rect(g, 8, 2, 2, 2, OR[2]);       // peen
  rect(g, 4, 5, 2, 5, ST[2]);       // handle
}, (g) => {
  hline(g, 2, 6, 1, OR[4]); plot(g, 2, 2, OR[4]);
  vline(g, 4, 6, 9, ST[3]); plot(g, 5, 10, ST[1]);
  plot(g, 9, 6, AM[4]); plot(g, 10, 5, AM[3]); plot(g, 10, 8, AM[4]);   // build sparks
});

const repair: () => PixelImage = () => make((g) => {
  polygon(g, [[2, 9], [7, 4], [9, 6], [4, 11]], OR[3]);
  circle(g, 8, 3, 2.6, OR[3]);
  rect(g, 8, 0, 2, 3, 0);              // jaw notch
  plot(g, 10, 3, 0);
}, (g) => {
  line(g, 3, 9, 7, 5, OR[4]);
  plot(g, 2, 10, OR[1]);
  plot(g, 2, 4, '#9be07a'); plot(g, 1, 3, '#9be07a'); plot(g, 3, 3, '#9be07a'); plot(g, 2, 2, '#9be07a'); plot(g, 2, 3, WHITE);   // + repair mark
});

const turret: () => PixelImage = () => make((g) => {
  rect(g, 1, 8, 10, 2, ST[2]);
  ellipse(g, 4.5, 7, 3.6, 3, OR[3]);
  rect(g, 7, 4, 4, 2, ST[3]);
  rect(g, 2, 7, 6, 2, OR[3]);
}, (g) => {
  hline(g, 3, 6, 5, OR[4]); plot(g, 8, 4, ST[4]);
  plot(g, 11, 4, AM[4]); plot(g, 11, 5, AM[3]);
  hline(g, 2, 9, 9, ST[1]);
  plot(g, 4, 7, INK[2]);
});

const fortify: () => PixelImage = () => make((g) => {
  rect(g, 1, 2, 10, 8, OR[2]);
}, (g) => {
  // brick courses
  for (const y of [4, 7]) hline(g, 1, 10, y, OR[0]);
  for (const x of [4, 8]) vline(g, x, 2, 3, OR[0]);
  for (const x of [2, 6, 10]) vline(g, x, 5, 6, OR[0]);
  for (const x of [4, 8]) vline(g, x, 8, 9, OR[0]);
  hline(g, 1, 10, 2, OR[4]); hline(g, 1, 3, 3, OR[3]); hline(g, 5, 7, 3, OR[3]); hline(g, 9, 10, 3, OR[3]);
  hline(g, 3, 5, 5, OR[3]); hline(g, 7, 9, 5, OR[3]);
  // shield flare on the wall
  polygon(g, [[5, 4], [8, 4], [8, 6], [6, 8], [5, 6]], CY[3]);
  plot(g, 6, 5, CY[4]); plot(g, 6, 6, WHITE);
}, { bevel: false });

const patch: () => PixelImage = () => make((g) => {
  rect(g, 1, 1, 10, 10, ST[2]);
  rect(g, 3, 3, 6, 6, OR[3]);
}, (g) => {
  hline(g, 3, 8, 3, OR[4]); vline(g, 3, 3, 8, OR[4]);
  hline(g, 4, 8, 8, OR[1]); vline(g, 8, 4, 8, OR[1]);
  // stitches
  for (const [x, y] of [[4, 4], [7, 4], [4, 7], [7, 7]] as const) { plot(g, x, y, INK[2]); }
  plot(g, 5, 5, AM[4]); plot(g, 6, 5, AM[3]); plot(g, 5, 6, AM[3]); plot(g, 6, 6, AM[4]); // power spark
  plot(g, 1, 1, ST[4]); plot(g, 10, 10, ST[0]); plot(g, 1, 10, ST[1]); plot(g, 10, 1, ST[3]);
});

const barricade: () => PixelImage = () => make((g) => {
  rect(g, 1, 3, 10, 3, OR[3]);
  line(g, 2, 6, 1, 10, ST[2]); line(g, 9, 6, 10, 10, ST[2]);
  rect(g, 1, 7, 10, 2, ST[2]);
}, (g) => {
  for (const x of [2, 5, 8]) { plot(g, x, 3, INK[2]); plot(g, x + 1, 4, INK[2]); plot(g, x + 2, 5, INK[2]); }
  hline(g, 1, 10, 3, OR[4]);
  hline(g, 1, 10, 7, ST[4]);
  hline(g, 2, 9, 9, ST[0]);
}, { bevel: false });

const hack: () => PixelImage = () => make((g) => {
  rect(g, 1, 1, 10, 8, ST[2]);
  rect(g, 2, 2, 8, 6, NAVY[1]);
  rect(g, 4, 9, 4, 2, ST[2]);
}, (g) => {
  // > _ prompt in orange
  plot(g, 3, 3, OR[3]); plot(g, 4, 4, OR[4]); plot(g, 3, 5, OR[3]);
  hline(g, 6, 8, 5, OR[3]);
  hline(g, 3, 5, 7, NAVY[3]); plot(g, 8, 7, OR[4]);
  hline(g, 1, 10, 1, ST[4]); hline(g, 3, 8, 10, ST[1]);
}, { bevel: false });

const dismantle: () => PixelImage = () => make((g) => {
  line(g, 3, 10, 8, 3, WOOD[3]); line(g, 4, 10, 9, 3, WOOD[2]);
  polygon(g, [[1, 4], [5, 1], [10, 3], [10, 5], [6, 3], [2, 6]], ST[3]);
  rect(g, 7, 8, 4, 3, OR[2]);
}, (g) => {
  line(g, 2, 4, 5, 2, ST[5]); line(g, 6, 2, 9, 3, ST[4]);
  hline(g, 7, 10, 8, OR[4]); hline(g, 7, 10, 10, OR[1]);
  plot(g, 1, 8, OR[3]); plot(g, 1, 9, OR[2]); plot(g, 3, 2, AM[4]);
}, { bevel: false });

// ================================================================ Scout (violet)

const tether: () => PixelImage = () => make((g) => {
  circle(g, 2.5, 2.5, 2.2, VI[3]);
  circle(g, 2.5, 2.5, 0.9, 0);
  polygon(g, [[6, 6], [10, 7], [10, 10], [7, 10]], ST[3]);
}, (g) => {
  line(g, 4, 4, 7, 7, VI[4]); line(g, 5, 4, 8, 7, VI[2]);
  plot(g, 10, 7, ST[1]); line(g, 8, 8, 9, 9, ST[1]);
  plot(g, 6, 6, WHITE); plot(g, 1, 1, VI[4]);
});

const recon: () => PixelImage = () => make((g) => {
  ellipse(g, 5.5, 5.5, 5, 3.6, '#e8e0ff');
}, (g) => {
  ellipseOutline(g, 5.5, 5.5, 5, 3.6, VI[3]);
  circle(g, 5.5, 5.5, 2.4, VI[3]);
  circle(g, 5.5, 5.5, 1.6, VI[1]);
  circle(g, 5.5, 5.5, 0.6, INK[0]);
  plot(g, 4, 4, WHITE); plot(g, 5, 3, VI[4]);
  plot(g, 1, 1, VI[4]); plot(g, 2, 1, VI[3]); plot(g, 9, 1, VI[3]); plot(g, 10, 1, VI[4]); plot(g, 1, 10, VI[3]); plot(g, 10, 10, VI[3]);
}, { bevel: false });

const dart: () => PixelImage = () => make((g) => {
  polygon(g, [[1, 5], [10, 1], [6, 10], [5, 6]], VI[3]);
}, (g) => {
  line(g, 2, 5, 9, 2, VI[4]);
  line(g, 5, 6, 9, 2, VI[1]);
  polygon(g, [[5, 6], [6, 10], [7, 7]], VI[2]);
  plot(g, 10, 1, WHITE); plot(g, 1, 8, VI[4]); plot(g, 2, 9, VI[3]); plot(g, 3, 10, VI[2]);  // motion streak
});

const decoy: () => PixelImage = () => {
  // a hologram bust on a projector pad, scanlines cutting through it, a ghost twin flickering behind
  const g = createImage(12, 12);
  const key: Record<string, Color> = { a: VI[3], b: VI[4], c: VI[2], d: VI[1], s: ST[2], t: ST[4], u: ST[1], m: MG[3] };
  stampAt(g, [
    '...bbbb...',
    '..baaaac..',
    '..baaaac..',
    '...accc...',
    '.bbbbbbbc.',
    'baaaaaaaac',
    'a.a.a.a.a.',
    'c.c.c.c.c.',
    '..d.d.d.d.',
    'tssssssssu',
  ], 1, 1, key);
  plot(g, 11, 2, WHITE); plot(g, 11, 6, MG[3]); plot(g, 0, 4, VI[4]);
  return autoOutline(g, { ramps: RS });
};

const scan: () => PixelImage = () => make((g) => {
  circle(g, 5.5, 5.5, 1.4, AM[3]);
}, (g) => {
  for (let a = 0; a < 360; a += 14) {
    const x = 5.5 + Math.cos((a * Math.PI) / 180) * 3.3, y = 5.5 + Math.sin((a * Math.PI) / 180) * 3.3;
    plot(g, Math.floor(x), Math.floor(y), VI[3]);
  }
  for (let a = 0; a < 360; a += 24) {
    const x = 5.5 + Math.cos((a * Math.PI) / 180) * 4.9, y = 5.5 + Math.sin((a * Math.PI) / 180) * 4.9;
    plot(g, Math.floor(x), Math.floor(y), VI[4]);
  }
  plot(g, 5, 5, AM[4]); plot(g, 5, 4, WHITE);
}, { bevel: false });

const cloak: () => PixelImage = () => make((g) => {
  polygon(g, [[5.5, 1], [9, 4], [10, 10], [1, 10], [2, 4]], VI[3]);
}, (g) => {
  polygon(g, [[5, 3], [7, 3], [8, 6], [3, 6]], VI[0]);        // hood opening
  plot(g, 5, 4, MG[3]); plot(g, 7, 4, MG[3]);                    // eyes
  line(g, 3, 4, 5, 2, VI[4]);
  for (let y = 6; y <= 10; y++) for (let x = 1; x <= 10; x++) {
    if (y >= 7 && (x + y) % 2 === 0 && x > 5) plot(g, x, y, 0);
    if (y >= 9 && (x + y) % 2 === 1) plot(g, x, y, 0);
  }
});

const track: () => PixelImage = () => {
  const g = createImage(12, 12);
  const key: Record<string, Color> = { a: VI[3], b: VI[4], c: VI[2] };
  const print = ['.bb.', 'bbaa', 'baaa', 'aaac', '.ac.', '....', '.ba.', '.aac'];
  stampAt(g, print, 1, 1, key); stampAt(g, print, 6, 3, key);
  plot(g, 5, 10, AM[3]); plot(g, 10, 1, AM[4]); plot(g, 10, 2, AM[3]);
  return autoOutline(g, { ramps: RS });
};

const vent: () => PixelImage = () => make((g) => {
  rect(g, 1, 1, 10, 10, ST[2]);
}, (g) => {
  for (const y of [2, 4, 6, 8]) { hline(g, 2, 9, y, ST[0]); hline(g, 2, 9, y + 1, ST[3]); }
  polygon(g, [[3, 5], [7, 5], [7, 3], [10, 6], [7, 9], [7, 7], [3, 7]], VI[3]);
  hline(g, 4, 6, 5, VI[4]); plot(g, 8, 4, VI[4]); plot(g, 7, 3, WHITE);
  plot(g, 1, 1, ST[4]); plot(g, 10, 1, ST[4]); plot(g, 1, 10, ST[1]); plot(g, 10, 10, ST[1]);
}, { bevel: false });

// ================================================================ Scientist (white + cyan)

const weather: () => PixelImage = () => make((g) => {
  ellipse(g, 5.5, 4.5, 4.5, 2.6, ST[4]);
  circle(g, 4, 3, 2.2, ST[4]);
  circle(g, 7.5, 3, 2.4, ST[4]);
}, (g) => {
  hline(g, 3, 8, 2, WHITE);
  // lightning and snow
  polygon(g, [[6, 7], [8, 7], [6, 10], [7, 10], [4, 11], [5, 8]], AM[3]);
  plot(g, 6, 8, AM[4]);
  plot(g, 2, 7, CY[4]); plot(g, 2, 9, CY[3]); plot(g, 9, 9, CY[4]); plot(g, 10, 7, CY[3]); plot(g, 3, 10, CY[3]);
  hline(g, 3, 8, 6, ST[2]);
});

const rationSynth: () => PixelImage = () => make((g) => {
  rect(g, 3, 1, 6, 10, CY[3]);
}, (g) => {
  hline(g, 3, 8, 1, ST[4]); hline(g, 3, 8, 2, ST[2]); hline(g, 3, 8, 10, ST[4]); hline(g, 3, 8, 9, ST[2]);
  for (const x of [3, 5, 7]) { plot(g, x, 1, ST[1]); plot(g, x, 10, ST[1]); }
  rect(g, 4, 4, 4, 4, ST[5]); hline(g, 4, 7, 4, WHITE);
  plot(g, 5, 5, GR[3]); plot(g, 6, 5, GR[3]); plot(g, 5, 6, GR[2]); plot(g, 6, 6, GR[4]); plot(g, 6, 7, GR[3]);
  vline(g, 3, 3, 8, CY[4]); vline(g, 8, 3, 8, CY[1]);
  plot(g, 10, 3, WHITE); plot(g, 10, 2, CY[4]); plot(g, 10, 4, CY[4]); plot(g, 9, 3, CY[4]); plot(g, 11, 3, CY[4]);
  plot(g, 1, 8, CY[4]);
}, { bevel: false });

const stasis: () => PixelImage = () => make((g) => {
  polygon(g, [[2, 1], [9, 1], [5.5, 5.5]], ST[4]);
  polygon(g, [[5.5, 5.5], [2, 10], [9, 10]], ST[4]);
}, (g) => {
  polygon(g, [[3, 2], [8, 2], [5, 5]], CY[2]);
  polygon(g, [[5, 7], [3, 9], [8, 9]], CY[3]);
  vline(g, 5, 5, 7, CY[4]);
  hline(g, 2, 9, 1, ST[5]); hline(g, 2, 9, 10, ST[1]);
  plot(g, 4, 3, CY[4]); plot(g, 6, 9, CY[4]);
  plot(g, 1, 5, CY[3]); plot(g, 10, 5, CY[3]); plot(g, 1, 6, CY[2]); plot(g, 10, 6, CY[2]);   // field ticks
});

const experiment: () => PixelImage = () => make((g) => {
  rect(g, 2, 5, 7, 6, ST[4]);
  rect(g, 2, 5, 7, 1, ST[3]);
}, (g) => {
  rect(g, 3, 7, 5, 3, CY[3]); hline(g, 3, 7, 7, CY[4]); hline(g, 3, 7, 9, CY[2]);
  // foam bubbles spilling over the rim
  circle(g, 4, 3.5, 1.5, GR[3]); circle(g, 7, 3, 1.8, GR[4]); circle(g, 9.5, 5.5, 1.2, GR[3]);
  plot(g, 6, 2, WHITE); plot(g, 3, 3, GR[4]); plot(g, 5, 8, WHITE);
}, { bevel: false });

const bloom: () => PixelImage = () => make((g) => {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    circle(g, 5.5 + Math.cos(a) * 2.9, 4.5 + Math.sin(a) * 2.9, 1.7, CY[3]);
  }
  circle(g, 5.5, 4.5, 1.8, AM[3]);
  vline(g, 5, 8, 10, GR[3]); vline(g, 6, 8, 10, GR[2]);
  polygon(g, [[6, 9], [10, 7], [9, 10]], GR[3]);
}, (g) => {
  plot(g, 5, 4, AM[4]); plot(g, 5, 1, CY[4]); plot(g, 3, 2, CY[4]); plot(g, 8, 2, CY[2]);
  plot(g, 10, 2, WHITE); plot(g, 1, 8, WHITE);
});

const analyze: () => PixelImage = () => make((g) => {
  circle(g, 4.5, 4.5, 4, ST[4]);
  line(g, 7, 7, 10, 10, ST[2]); line(g, 8, 7, 10, 9, ST[2]);
}, (g) => {
  circle(g, 4.5, 4.5, 2.8, CY[2]);
  rect(g, 3, 5, 1, 2, CY[4]); rect(g, 5, 3, 1, 4, WHITE); rect(g, 7, 4, 1, 3, CY[4]);
  hline(g, 3, 7, 7, CY[1]);
  glint(g, 2, 2);
  line(g, 8, 9, 9, 10, ST[1]);
}, { bevel: false });

const synth: () => PixelImage = () => make((g) => {
  rect(g, 1, 3, 10, 7, ST[4]);
  rect(g, 4, 1, 4, 2, ST[3]);
}, (g) => {
  rect(g, 5, 4, 2, 5, RD[2]); rect(g, 3, 6, 6, 2, RD[2]);
  vline(g, 5, 4, 8, RD[3]); hline(g, 3, 8, 6, RD[3]);
  hline(g, 2, 10, 3, ST[5]);
  plot(g, 10, 4, CY[4]); plot(g, 10, 5, CY[3]); plot(g, 9, 4, CY[3]); plot(g, 1, 9, CY[3]);
  hline(g, 2, 10, 9, ST[1]);
}, { bevel: false });

const light: () => PixelImage = () => make((g) => {
  rect(g, 1, 3, 4, 5, ST[3]);
  rect(g, 4, 2, 2, 7, ST[2]);
}, (g) => {
  polygon(g, [[6, 4], [11, 1], [11, 10], [6, 7]], CY[2]);
  for (let y = 2; y <= 9; y++) for (let x = 7; x <= 10; x++) if ((x + y) % 2 === 0) plot(g, x, y, CY[3]);
  hline(g, 6, 9, 5, CY[4]); hline(g, 6, 9, 6, WHITE);
  hline(g, 1, 3, 3, ST[5]); plot(g, 2, 5, AM[4]);
  line(g, 6, 3, 11, 0, CY[4]);
}, { bevel: true });

// ================================================================ Military (olive)

const cannon: () => PixelImage = () => make((g) => {
  rect(g, 1, 4, 3, 5, ST[2]);          // breech
  rect(g, 3, 3, 6, 5, OL[3]);          // barrel
  rect(g, 8, 2, 2, 7, OL[2]);          // muzzle brake
}, (g) => {
  hline(g, 3, 8, 3, OL[4]); hline(g, 1, 3, 4, ST[4]);
  vline(g, 8, 2, 8, OL[4]);
  hline(g, 3, 8, 7, OL[1]);
  // muzzle flash
  plot(g, 10, 5, AM[4]); plot(g, 11, 5, AM[3]); plot(g, 10, 4, AM[3]); plot(g, 10, 6, AM[3]); plot(g, 11, 4, AM[4]); plot(g, 11, 6, AM[4]);
  plot(g, 5, 5, INK[2]); plot(g, 6, 5, INK[2]);
});

const demolish: () => PixelImage = () => make((g) => {
  rect(g, 1, 6, 5, 4, OL[3]); rect(g, 6, 7, 5, 3, OL[3]); rect(g, 2, 3, 4, 3, OL[2]);
}, (g) => {
  // blast star
  polygon(g, [[7, 0], [8, 3], [11, 2], [9, 5], [11, 8], [8, 7], [6, 10], [5, 7], [1, 8], [4, 5], [2, 2], [5, 3]], AM[3]);
  polygon(g, [[7, 2], [8, 4], [9, 4], [8, 6], [6, 6], [6, 4]], AM[4]);
  plot(g, 7, 4, WHITE); plot(g, 7, 5, WHITE);
  hline(g, 1, 5, 6, OL[4]); hline(g, 6, 10, 7, OL[4]);
  plot(g, 10, 10, OL[1]); plot(g, 1, 9, OL[1]);
}, { bevel: false });

const shield: () => PixelImage = () => make((g) => {
  ellipse(g, 5.5, 9, 4.9, 7.8, OL[3]);
  rect(g, 0, 10, 12, 2, 0);
  rect(g, 0, 9, 12, 1, 0);
  rect(g, 0, 10, 12, 1, 0);
}, (g) => {
  rect(g, 1, 9, 10, 2, ST[2]); hline(g, 1, 10, 9, ST[4]); hline(g, 2, 9, 10, ST[1]);
  ellipseOutline(g, 5.5, 9, 4.9, 7.8, OL[4], 'clip');
  for (let y = 2; y <= 8; y++) for (let x = 2; x <= 9; x++) {
    const d = Math.hypot((x - 5.5) / 4, (y - 8.5) / 6.4);
    if (d < 0.8) { if (x < 6 && y < 6) plot(g, x, y, OL[4]); else if (x > 6 && y > 5) plot(g, x, y, OL[2]); else plot(g, x, y, OL[3]); }
  }
  hline(g, 4, 6, 3, WHITE); plot(g, 3, 4, WHITE);
  plot(g, 6, 6, CY[4]); plot(g, 5, 5, CY[3]); plot(g, 7, 7, CY[3]); plot(g, 5, 7, CY[3]); plot(g, 7, 5, CY[3]);
}, { bevel: false });

const barrage: () => PixelImage = () => make((g) => {
  for (const [x, y] of [[1, 2], [5, 1], [9, 3]] as const) {
    rect(g, x, y, 2, 5, OL[3]);
    rect(g, x, y + 5, 2, 2, AM[3]);
  }
}, (g) => {
  for (const [x, y] of [[1, 2], [5, 1], [9, 3]] as const) {
    vline(g, x, y, y + 4, OL[4]); vline(g, x + 1, y, y + 4, OL[2]);
    hline(g, x, x + 1, y + 1, ST[3]);
    plot(g, x, y + 5, AM[4]); plot(g, x + 1, y + 5, AM[3]); plot(g, x, y + 6, OR[3]); plot(g, x + 1, y + 6, OR[2]);
    plot(g, x, y - 1, ST[1]);
  }
  hline(g, 0, 11, 10, AM[3]); hline(g, 1, 4, 9, OR[3]); hline(g, 6, 9, 9, AM[4]);
  plot(g, 3, 10, WHITE); plot(g, 8, 10, WHITE);
}, { bevel: false });

const overcharge: () => PixelImage = () => make((g) => {
  circle(g, 5.5, 5.5, 5, OL[1]);
}, (g) => {
  ellipseOutline(g, 5.5, 5.5, 5, 5, OL[3]);
  ellipseOutline(g, 5.5, 5.5, 5, 5, OL[4], 'clip');
  polygon(g, [[7, 1], [2, 6], [5, 6], [4, 10], [9, 4], [6, 4], [8, 1]], AM[3]);
  polygon(g, [[7, 2], [4, 6], [6, 6], [5, 8], [7, 5], [5, 5]], AM[4]);
  plot(g, 6, 3, WHITE); plot(g, 5, 7, WHITE);
  plot(g, 1, 2, AM[4]); plot(g, 10, 9, AM[3]);
}, { bevel: false });

const breach: () => PixelImage = () => make((g) => {
  rect(g, 1, 4, 8, 6, OL[3]);
  rect(g, 8, 5, 2, 4, ST[2]);
}, (g) => {
  hline(g, 1, 8, 4, OL[4]); vline(g, 1, 4, 9, OL[4]);
  rect(g, 2, 5, 4, 3, INK[1]);
  plot(g, 3, 6, RD[3]); plot(g, 5, 6, RD[3]); plot(g, 4, 6, RD[2]);
  hline(g, 2, 8, 9, OL[1]);
  line(g, 9, 4, 10, 2, ST[3]); plot(g, 10, 1, AM[4]); plot(g, 11, 2, AM[3]); plot(g, 9, 1, AM[3]);
  for (const x of [3, 6]) plot(g, x, 9, ST[2]);
}, { bevel: false });

// ================================================================ radio, ship systems, reactor

const radio: () => PixelImage = () => make((g) => {
  rect(g, 2, 3, 7, 8, AM[2]);
  line(g, 7, 3, 9, 0, ST[3]);
}, (g) => {
  hline(g, 2, 8, 3, AM[4]); vline(g, 2, 3, 10, AM[3]);
  hline(g, 2, 8, 10, AM[0]); vline(g, 8, 4, 10, AM[1]);
  rect(g, 3, 4, 5, 2, NAVY[1]); plot(g, 4, 4, CY[3]); plot(g, 5, 4, CY[4]); plot(g, 7, 5, CY[2]);
  for (const y of [7, 9]) for (const x of [4, 6]) plot(g, x, y, INK[2]);
  circle(g, 7, 8, 0.5, ST[4]);
  plot(g, 9, 0, RD[3]);
  plot(g, 10, 2, CY[3]); plot(g, 11, 1, CY[2]); plot(g, 11, 3, CY[2]);
}, { bevel: false });

const shipShields: () => PixelImage = () => make((g) => {
  circle(g, 5.5, 5.5, 5, CY[1]);
}, (g) => {
  circle(g, 5.5, 5.5, 3.8, NAVY[1]);
  ellipseOutline(g, 5.5, 5.5, 5, 5, CY[3]);
  ellipseOutline(g, 5.5, 5.5, 5, 5, CY[4], 'clip');
  polygon(g, [[4, 6], [7, 5], [9, 6], [7, 7], [4, 7]], ST[4]);
  plot(g, 8, 6, CY[4]); plot(g, 3, 3, WHITE); plot(g, 4, 2, CY[4]); plot(g, 2, 4, CY[4]);
  plot(g, 9, 9, CY[2]); plot(g, 8, 10, CY[2]);
}, { bevel: false });

const shipEngines: () => PixelImage = () => make((g) => {
  polygon(g, [[5, 2], [10, 3], [10, 9], [5, 10]], ST[2]);
  rect(g, 4, 3, 2, 6, ST[3]);
}, (g) => {
  vline(g, 5, 3, 8, ST[4]); hline(g, 6, 9, 3, ST[4]); hline(g, 6, 9, 9, ST[0]);
  vline(g, 8, 4, 8, ST[1]);
  polygon(g, [[4, 4], [0, 6], [4, 8]], AM[3]);
  line(g, 4, 6, 1, 6, WHITE); plot(g, 3, 5, AM[4]); plot(g, 3, 7, AM[4]); plot(g, 1, 4, OR[3]); plot(g, 1, 8, OR[3]);
});

const shipWeapons: () => PixelImage = () => make((g) => {
  circle(g, 5.5, 5.5, 4.8, RD[2]);
}, (g) => {
  circle(g, 5.5, 5.5, 3.2, INK[1]);
  ellipseOutline(g, 5.5, 5.5, 4.8, 4.8, RD[3], 'clip');
  hline(g, 0, 2, 5, RD[4]); hline(g, 9, 11, 5, RD[4]); vline(g, 5, 0, 2, RD[4]); vline(g, 5, 9, 11, RD[3]);
  hline(g, 0, 2, 6, RD[2]); hline(g, 9, 11, 6, RD[2]); vline(g, 6, 0, 2, RD[3]); vline(g, 6, 9, 11, RD[2]);
  plot(g, 5, 5, WHITE); plot(g, 6, 5, AM[4]); plot(g, 5, 6, AM[4]); plot(g, 6, 6, AM[3]);
  ellipseOutline(g, 5.5, 5.5, 2.2, 2.2, RD[3]);
}, { bevel: false });

const shipSensors: () => PixelImage = () => make((g) => {
  polygon(g, [[1, 3], [7, 7], [4, 10], [1, 6]], ST[3]);
  vline(g, 4, 8, 10, ST[2]);
}, (g) => {
  line(g, 3, 6, 7, 3, ST[4]); plot(g, 7, 3, CY[4]); plot(g, 6, 3, WHITE);
  rect(g, 2, 10, 5, 1, ST[1]);
  line(g, 9, 2, 10, 3, CY[3]); line(g, 10, 4, 10, 6, CY[3]);
  line(g, 10, 0, 11, 2, CY[2]); line(g, 11, 3, 11, 7, CY[2]);
});

const shipBay: () => PixelImage = () => make((g) => {
  rect(g, 1, 2, 10, 9, ST[2]);
}, (g) => {
  rect(g, 4, 3, 4, 7, AM[2]);
  rect(g, 5, 4, 2, 6, AM[3]); plot(g, 5, 4, AM[4]); plot(g, 6, 4, AM[4]);
  rect(g, 2, 3, 2, 7, ST[1]); rect(g, 8, 3, 2, 7, ST[1]);
  hline(g, 1, 10, 2, ST[4]); hline(g, 1, 10, 10, ST[0]);
  for (const y of [5, 7, 9]) { plot(g, 2, y, ST[3]); plot(g, 9, y, ST[3]); }
  plot(g, 5, 1, AM[3]); plot(g, 6, 1, AM[3]);
}, { bevel: false });

const reactor: () => PixelImage = () => make((g) => {
  polygon(g, [[3, 1], [8, 1], [11, 5.5], [8, 10], [3, 10], [0, 5.5]], ST[2]);
}, (g) => {
  polygon(g, [[4, 3], [7, 3], [9, 5], [7, 8], [4, 8], [2, 5]], NAVY[1]);
  circle(g, 5.5, 5.5, 2.4, CY[2]);
  circle(g, 5.5, 5.5, 1.5, CY[4]);
  plot(g, 5, 5, WHITE); plot(g, 6, 5, WHITE);
  hline(g, 3, 8, 1, ST[5]); plot(g, 1, 5, ST[4]);
  plot(g, 3, 1, AM[4]); plot(g, 8, 10, AM[3]);
  plot(g, 5, 2, CY[3]); plot(g, 6, 9, CY[3]);
}, { bevel: true });

/** Every icon this file provides, by id. */
export const ABILITY_ICONS: Readonly<Record<string, () => PixelImage>> = {
  i_ab_construct: construct, i_ab_repair: repair, i_ab_turret: turret, i_ab_fortify: fortify,
  i_ab_tether: tether, i_ab_recon: recon, i_ab_dart: dart, i_ab_decoy: decoy,
  i_ab_weather: weather, i_ab_ration: rationSynth, i_ab_stasis: stasis, i_ab_experiment: experiment, i_ab_bloom: bloom,
  i_ab_cannon: cannon, i_ab_demolish: demolish, i_ab_shield: shield, i_ab_barrage: barrage,
  i_ab_patch: patch, i_ab_barricade: barricade, i_ab_hack: hack, i_ab_dismantle: dismantle,
  i_ab_scan: scan, i_ab_cloak: cloak, i_ab_track: track, i_ab_vent: vent,
  i_ab_analyze: analyze, i_ab_synth: synth, i_ab_light: light,
  i_ab_overcharge: overcharge, i_ab_breach: breach,
  i_radio: radio, i_ship_shields: shipShields, i_ship_engines: shipEngines, i_ship_weapons: shipWeapons,
  i_ship_sensors: shipSensors, i_ship_bay: shipBay, i_reactor: reactor,
};

export type { Color };

/** Register the ability / ship-system icons (called from icons/index.ts install()). */
export function installAbilityIcons(): void {
  for (const id of Object.keys(ABILITY_ICONS)) {
    const f = ABILITY_ICONS[id]!;
    defineIcon(id, () => ({ id, image: f() }));
  }
}
