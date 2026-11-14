// Toolkit self-check sheet: every lib primitive and palette ramp, rendered once.
//   npx tsx tools/art/demo.ts [--scale 4]   → tools/out/art/lib_demo.png
// Look at it after changing src/art/lib: forms must be lit from the upper-left,
// ramps must run dark/cool → light/warm, outlines must be hue-matched (not black).

import { resolve } from 'node:path';
import {
  PAL, HAIR, CLOTH, ramp, clothRamp, hairRamp, createImage, rect, ellipse, ellipseOutline,
  circleOutline, line, polygon, floodFill, gradientRect, ditherRect, shadeSphere, shadeCylinder,
  shadeBox, bevel, contactShadow, autoOutline, drawText, scaleNearest, blit, valueNoise, fbm,
  setPixel, rampAt, RampSet, type Color, type PixelImage,
} from '../../src/art/lib/index';
import { writePNG } from './png';

const argv = process.argv.slice(2);
const si = argv.indexOf('--scale');
const S = si >= 0 ? Math.max(1, parseInt(argv[si + 1] ?? '4', 10) || 4) : 4;

const W = 260, H = 300;
const img = createImage(W, H, '#23263a');
const label = (t: string, x: number, y: number): void => { drawText(img, t, x, y, '#a9b4c9'); };

// --- row 1: swatches of every master ramp
let y = 4;
label('MASTER RAMPS', 4, y); y += 8;
const named: [string, readonly Color[]][] = [
  ['INK', PAL.ink], ['STEEL', PAL.steel], ['REGO', PAL.regolith], ['CYAN', PAL.cyan], ['AMBER', PAL.amber],
  ['ORNG', PAL.orange], ['VIOL', PAL.violet], ['OLIVE', PAL.olive], ['RED', PAL.red], ['MAG', PAL.magenta],
  ['GREEN', PAL.green], ['SKIN0', PAL.skin[0]], ['SKIN1', PAL.skin[1]], ['SKIN2', PAL.skin[2]], ['SKIN3', PAL.skin[3]],
];
named.forEach(([n, r], i) => {
  const x = 4 + (i % 5) * 51, yy = y + Math.floor(i / 5) * 14;
  label(n, x, yy);
  r.forEach((c, k) => rect(img, x + 22 + k * 4, yy, 4, 6, c));
});
y += 3 * 14 + 2;

// --- row 2: generated ramps (hue shift check) — cloth + hair
label('CLOTHRAMP / HAIRRAMP (GENERATED)', 4, y); y += 8;
const gens: Color[] = [CLOTH.navy, CLOTH.teal, CLOTH.maroon, CLOTH.khaki, CLOTH.engineer, CLOTH.scout, CLOTH.military, CLOTH.white];
gens.forEach((c, i) => clothRamp(c).forEach((v, k) => rect(img, 4 + i * 32 + k * 5, y, 5, 6, v)));
y += 9;
const hairs = Object.values(HAIR);
hairs.forEach((c, i) => hairRamp(c).forEach((v, k) => rect(img, 4 + (i % 8) * 32 + k * 5, y + Math.floor(i / 8) * 9, 5, 6, v)));
y += 20;
label('RAMP(BASE, 6)', 4, y); y += 8;
['#c42a3c', '#2fb7d6', '#5fb34a', '#9c6bff', '#d9822b'].forEach((c, i) => ramp(c, 6).forEach((v, k) => rect(img, 4 + i * 40 + k * 5, y, 5, 6, v)));
y += 12;

// --- row 3: forms (sphere, cylinder, box) — light from upper-left, no pillow shading
label('SHADESPHERE  SHADECYLINDER  SHADEBOX  BEVEL', 4, y); y += 8;
const orange = PAL.orange;
shadeSphere(img, 16, y + 12, 10, 10, orange.slice(1), { dither: 0.3 });
shadeSphere(img, 44, y + 14, 8, 6, PAL.cyan.slice(1), { specular: 0.97 });
shadeCylinder(img, 60, y + 2, 10, 22, PAL.steel.slice(1));
shadeBox(img, 78, y + 2, 20, 22, 6, PAL.violet);
const bev = createImage(28, 24);
ellipse(bev, 13.5, 11.5, 12, 10, PAL.olive[2]);
rect(bev, 6, 6, 8, 6, PAL.amber[2]);
bevel(bev, { byColor: true });
blit(img, bev, 104, y);
// contact shadow demo: a wall face meeting a floor
const cs = createImage(30, 24);
rect(cs, 0, 0, 30, 14, PAL.steel[4]);
rect(cs, 0, 14, 30, 10, PAL.regolith[3]);
contactShadow(cs, 0, 29, 14, 3, { dither: true, dir: 'down', steps: 2 });
blit(img, cs, 136, y);
label('CONTACT', 136, y + 25);
// auto outline: plain vs selective
const blob = createImage(22, 24);
ellipse(blob, 10.5, 9, 7, 7, PAL.orange[3]);
rect(blob, 5, 14, 12, 7, PAL.steel[2]);
shadeSphere(blob, 10.5, 9, 7, 7, PAL.orange.slice(1), { mode: 'clip' });
blit(img, autoOutline(blob), 172, y);
blit(img, autoOutline(blob, { selective: true }), 196, y);
label('OUTL  SELOUT', 172, y + 25);
y += 34;

// --- row 4: raster primitives
label('LINE POLYGON ELLIPSEOUTLINE FLOODFILL GRADIENT DITHER', 4, y); y += 8;
for (let k = 0; k < 6; k++) line(img, 4, y + 20, 4 + k * 5, y, PAL.cyan[2 + (k % 3)]);
polygon(img, [[40, y + 22], [50, y], [62, y + 18], [52, y + 12]], PAL.red[2]);
ellipseOutline(img, 76, y + 11, 9, 10, PAL.amber[3]);
circleOutline(img, 76, y + 11, 4, PAL.amber[2]);
floodFill(img, 76, y + 2, PAL.amber[1]);
gradientRect(img, 92, y, 30, 22, PAL.violet.slice(1), { dither: 0.5 });
gradientRect(img, 126, y, 30, 22, PAL.cyan, { dir: 'h', from: 0, to: 1 });
ditherRect(img, 160, y, 14, 22, PAL.ink[3], PAL.steel[2], 0.25);
ditherRect(img, 176, y, 14, 22, PAL.ink[3], PAL.steel[2], 0.5);
ditherRect(img, 192, y, 14, 22, PAL.ink[3], PAL.steel[2], 0.75);
y += 28;

// --- row 5: noise (periodic, tiled 2×2 to show it wraps)
label('VALUENOISE / FBM PERIODIC 16 (2X2 TILED)', 4, y); y += 8;
const tileN = (f: (x: number, y: number) => number): PixelImage => {
  const t = createImage(16, 16);
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) setPixel(t, i, j, rampAt(PAL.regolith, f(i, j), i, j, 0.4));
  return t;
};
const n1 = tileN((i, j) => valueNoise(i, j, 7, 4, 16));
const n2 = tileN((i, j) => fbm(i, j, 9, 8, 3, 16));
for (let k = 0; k < 4; k++) {
  blit(img, n1, 4 + (k % 2) * 16, y + Math.floor(k / 2) * 16);
  blit(img, n2, 44 + (k % 2) * 16, y + Math.floor(k / 2) * 16);
}
// RampSet stepping: each column steps a color down and up its ramp.
const rs = new RampSet([PAL.orange, PAL.steel, PAL.cyan]);
[PAL.orange[2], PAL.steel[3], PAL.cyan[2]].forEach((c, i) => {
  for (let d = -2; d <= 2; d++) rect(img, 90 + i * 12, y + 14 + d * 6, 10, 6, rs.step(c, d));
});
label('RAMPSET.STEP -2..+2', 130, y + 12);

const out = resolve(import.meta.dirname, '../out/art/lib_demo.png');
writePNG(out, scaleNearest(img, S));
console.log(`lib demo → ${out}`);
