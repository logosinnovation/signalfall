// Robot dialogue portraits, 48×48, opaque: p_robot_<role> and p_robot_<role>_alt.
// Authored natively at 48×48 (never upscaled sprites): a navy glass backdrop with a role-tinted
// halo, then the robot's bust built from lit primitives (light upper-left), hand details on top,
// and one selective outline pass (portrait rule) before compositing over the backdrop.
// Partner variants reuse the sprite swap tables, so sprite and portrait always agree.

import type { PixelImage, PortraitDef } from '../../contracts/art';
import {
  PAL, RampSet, autoOutline, blit, circle, createImage, ditherPick, drawText, ellipse,
  gradientRect, hline, line, paletteSwap, plot, polygon, rect, setPixel, shadeBox, shadeCylinder,
  shadeSphere, vline, type Color,
} from '../lib/index';
import { definePortrait } from '../lib/registry';
import { SCOUT_TRIM } from './scout';
import { SCI_SHELL, SCI_TRIM } from './scientist';
import { MIL_TRIM, MIL_TRIM_ALT } from './military';
import { WARM_STEEL } from './kit';

const P = 48;
type Swap = Iterable<readonly [Color, Color]>;

// ---------------------------------------------------------------- backdrop

const BACK = ['#080b19', '#0c1124', '#111832', '#161f40', '#1b2448'];

function backdrop(halo: readonly Color[]): PixelImage {
  const img = createImage(P, P, BACK[0]!);
  gradientRect(img, 0, 0, P, P, BACK, { from: 0.95, to: 0.05, dither: 0.35 });
  // role-tinted halo behind the head (two soft dithered rings)
  for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) {
    const d = Math.hypot(x - 22, y - 18) / 24;
    if (d < 0.8 || (d < 0.86 && ditherPick(x, y, 0.5, 2))) setPixel(img, x, y, halo[0]!);
    if (d < 0.5 || (d < 0.56 && ditherPick(x, y, 0.5, 2))) setPixel(img, x, y, halo[1]!);
  }
  // faint tech grid dots
  for (let y = 3; y < P; y += 6) for (let x = 3; x < P; x += 6) plot(img, x, y, '#2a3563');
  return img;
}

function compose(bg: PixelImage, bust: PixelImage, ramps: RampSet): PixelImage {
  const out = autoOutline(bust, { ramps, selective: true, selectiveSteps: 2 });
  return blit(bg, out, 0, 0);
}

function glint(img: PixelImage, x: number, y: number): void {
  plot(img, x, y, '#ffffff'); plot(img, x + 1, y, '#ffffff'); plot(img, x, y + 1, '#ffffff');
}

// ---------------------------------------------------------------- engineer

const O = PAL.orange, ST = PAL.steel, CY = PAL.cyan, AM = PAL.amber, INK = PAL.ink;

function engineer(): PixelImage {
  const bg = backdrop(['#2a1520', '#3a1a1c']);
  const b = createImage(P, P);
  // antenna + bulb (behind the head)
  vline(b, 34, 4, 11, ST[2]); vline(b, 35, 4, 11, ST[1]);
  circle(b, 34.5, 3.5, 2.5, AM[3]); plot(b, 33, 2, AM[4]); plot(b, 34, 2, AM[4]); plot(b, 33, 3, AM[4]);
  // head / body box
  shadeBox(b, 9, 10, 32, 38, 5, [O[0], O[1], O[2], O[3], O[4]]);
  for (let x = 10; x < 40; x++) plot(b, x, 15, O[2]);
  // visor recess
  rect(b, 12, 18, 26, 14, INK[2]);
  hline(b, 12, 37, 18, INK[1]); vline(b, 12, 18, 31, INK[1]);
  hline(b, 13, 37, 31, INK[3]); vline(b, 37, 19, 31, INK[3]);
  for (const ex of [15, 27]) {
    rect(b, ex, 21, 8, 8, CY[3]);
    rect(b, ex + 1, 22, 6, 6, CY[3]);
    rect(b, ex + 1, 22, 3, 2, CY[4]); rect(b, ex + 1, 22, 2, 3, CY[4]);
    hline(b, ex + 1, ex + 7, 28, CY[2]); vline(b, ex + 7, 22, 28, CY[2]);
    plot(b, ex, 21, INK[2]); plot(b, ex + 7, 21, INK[2]); plot(b, ex, 28, INK[2]); plot(b, ex + 7, 28, INK[2]);
    glint(b, ex + 2, 23);
  }
  // hazard stripe band
  for (let y = 36; y < 42; y++) for (let x = 10; x < 40; x++) plot(b, x, y, ((x + y) >> 2) % 2 ? AM[3] : INK[2]);
  hline(b, 10, 39, 35, O[2]); hline(b, 10, 39, 42, O[1]);
  // bolts
  for (const [x, y] of [[12, 12], [37, 12], [12, 44], [37, 44]] as const) { plot(b, x, y, ST[4]); plot(b, x + 1, y + 1, ST[1]); plot(b, x + 1, y, ST[3]); }
  // claw shoulder (screen-right)
  shadeCylinder(b, 41, 28, 5, 20, [ST[1], ST[2], ST[3], ST[4]]);
  circle(b, 43.5, 30.5, 2.5, ST[2]); plot(b, 43, 30, ST[4]);
  // wrench raised on the screen-left (the robot's right hand)
  rect(b, 4, 4, 7, 9, ST[3]);
  rect(b, 6, 3, 3, 6, 0);
  vline(b, 4, 4, 12, ST[4]); hline(b, 4, 10, 12, ST[1]); vline(b, 10, 4, 12, ST[2]);
  shadeCylinder(b, 5, 13, 4, 18, [ST[1], ST[2], ST[3], ST[4]]);
  // fist around the handle
  shadeBox(b, 2, 29, 10, 9, 2, [O[0], O[1], O[2], O[3], O[4]]);
  hline(b, 3, 10, 33, O[1]); hline(b, 3, 10, 35, O[1]);
  return compose(bg, b, new RampSet([O, ST, CY, AM, INK]));
}

// ---------------------------------------------------------------- scout

const V = PAL.violet;

function scout(): PixelImage {
  const bg = backdrop(['#1d1436', '#271a4a']);
  const b = createImage(P, P);
  // tail fin
  polygon(b, [[22, 1], [26, 1], [28, 11], [21, 11]], V[3]);
  vline(b, 22, 2, 10, V[4]); vline(b, 27, 4, 10, V[2]);
  // wings (swept up and out), trim along the leading edge
  for (const s of [1, -1] as const) {
    const X = (x: number): number => (s === 1 ? x : 47 - x);
    polygon(b, [[X(1), 12], [X(5), 12], [X(17), 23], [X(17), 32], [X(13), 32], [X(3), 20]], V[2]);
    polygon(b, [[X(1), 12], [X(5), 12], [X(17), 23], [X(17), 26], [X(3), 15]], V[3]);
    line(b, X(1), 12, X(15), 23, SCOUT_TRIM[2]!); line(b, X(2), 12, X(16), 23, SCOUT_TRIM[3]!);
    line(b, X(3), 19, X(13), 31, V[1]);
    plot(b, X(1), 11, s === 1 ? PAL.green[3] : PAL.red[3]);
    // nacelle at the bottom corner with thruster glow
    shadeCylinder(b, s === 1 ? 4 : 38, 34, 6, 10, [ST[1], ST[2], ST[3], ST[4]]);
    rect(b, s === 1 ? 4 : 38, 44, 6, 1, INK[2]);
    rect(b, s === 1 ? 5 : 39, 45, 4, 3, CY[3]); rect(b, s === 1 ? 6 : 40, 45, 2, 3, CY[4]);
  }
  // body below the canopy
  shadeBox(b, 12, 30, 24, 18, 2, [V[0], V[1], V[2], V[3], V[4]]);
  // head / canopy
  shadeSphere(b, 23.5, 23, 13, 12, [V[1], V[2], V[3], V[4]], { ambient: 0.3 });
  // visor band with slanted eyes
  rect(b, 12, 19, 24, 9, INK[2]);
  hline(b, 13, 34, 19, INK[1]); hline(b, 12, 35, 27, INK[3]);
  plot(b, 11, 20, INK[2]); plot(b, 36, 20, INK[2]); rect(b, 11, 21, 1, 5, INK[2]); rect(b, 36, 21, 1, 5, INK[2]);
  for (const s of [1, -1] as const) {
    const X = (x: number): number => (s === 1 ? x : 47 - x);
    polygon(b, [[X(14), 21], [X(21), 23], [X(21), 25], [X(15), 24]], AM[3]);
    line(b, X(14), 21, X(20), 23, AM[4]);
    plot(b, X(20), 25, AM[2]);
  }
  glint(b, 15, 21);
  // chest chevron
  for (let i = 0; i < 6; i++) {
    plot(b, 16 + i, 35 + i, SCOUT_TRIM[3]!); plot(b, 17 + i, 35 + i, SCOUT_TRIM[2]!);
    plot(b, 31 - i, 35 + i, SCOUT_TRIM[2]!); plot(b, 30 - i, 35 + i, SCOUT_TRIM[2]!);
  }
  return compose(bg, b, new RampSet([V, ST, CY, AM, INK, SCOUT_TRIM, PAL.red, PAL.green]));
}

// ---------------------------------------------------------------- scientist

function scientist(): PixelImage {
  const bg = backdrop(['#0d2a3a', '#103748']);
  const b = createImage(P, P);
  const SH = SCI_SHELL;
  // antenna
  vline(b, 24, 3, 8, ST[2]); circle(b, 24, 2.5, 1.6, CY[3]); plot(b, 23, 2, CY[4]);
  // side fins
  for (const s of [1, -1] as const) {
    const x0 = s === 1 ? 1 : 42;
    rect(b, x0, 20, 5, 9, SCI_TRIM[2]); rect(b, x0 + (s === 1 ? 0 : 4), 20, 1, 9, SCI_TRIM[3]);
    rect(b, x0, 18, 5, 2, CY[3]); plot(b, x0 + 1, 18, CY[4]);
  }
  shadeSphere(b, 23.5, 26, 19, 18, [SH[1], SH[2], SH[3], SH[4]], { ambient: 0.32, specular: 0.985 });
  // equator paint band and seam
  for (let x = 5; x < 43; x++) {
    plot(b, x, 39, SCI_TRIM[2], 'clip'); plot(b, x, 40, SCI_TRIM[1], 'clip'); plot(b, x, 41, SH[1], 'clip');
  }
  // the big scanner lens
  circle(b, 23.5, 23.5, 12.5, ST[1]);
  circle(b, 23.5, 23.5, 11.5, ST[3]);
  ellipse(b, 22.5, 22.5, 10.5, 10.5, ST[4], 'clip');
  circle(b, 23.5, 23.5, 10, ST[2]);
  circle(b, 23.5, 23.5, 9, INK[2]);
  shadeSphere(b, 23.5, 23.5, 8, 8, [CY[0], CY[1], CY[2], CY[3]], { ambient: 0.2 });
  // ring of focus marks
  for (let a = 0; a < 12; a++) {
    const t = (a / 12) * Math.PI * 2;
    plot(b, Math.round(23.5 + Math.cos(t) * 10.5), Math.round(23.5 + Math.sin(t) * 10.5), a % 3 ? ST[1] : CY[3]);
  }
  circle(b, 23.5, 23.5, 4, INK[3]);
  circle(b, 23.5, 23.5, 3, CY[4]);
  circle(b, 23.5, 23.5, 1.6, '#ffffff');
  rect(b, 17, 17, 3, 2, '#ffffff'); rect(b, 17, 17, 2, 3, '#ffffff'); plot(b, 29, 29, CY[4]); plot(b, 28, 30, CY[3]);
  // status light
  rect(b, 9, 36, 2, 2, AM[3]); plot(b, 9, 36, AM[4]);
  return compose(bg, b, new RampSet([SH, SCI_TRIM, ST, CY, AM, INK]));
}

// ---------------------------------------------------------------- military

const OL = PAL.olive;

function military(alt: boolean): PixelImage {
  const bg = backdrop(['#1a2114', '#222c18']);
  const b = createImage(P, P);
  const S = alt ? WARM_STEEL : ST;
  const TR = alt ? MIL_TRIM_ALT : MIL_TRIM;
  const VZ = alt ? [CY[1], CY[2], CY[3], CY[4]] : [AM[1], AM[2], AM[3], AM[4]];
  // antenna (screen-right)
  vline(b, 42, 2, 13, S[2]!); plot(b, 42, 1, PAL.red[3]); plot(b, 42, 2, PAL.red[4]);
  // right pauldron
  shadeSphere(b, 43, 33, 7, 8, [OL[1], OL[2], OL[3], OL[4]], { ambient: 0.3 });
  // hull
  shadeBox(b, 10, 12, 33, 36, 5, [OL[0], OL[1], OL[2], OL[3], OL[4]]);
  hline(b, 11, 41, 17, OL[2]);
  // visor slit
  rect(b, 14, 20, 26, 8, INK[2]);
  hline(b, 14, 39, 20, INK[1]); hline(b, 14, 39, 27, INK[3]);
  rect(b, 15, 22, 24, 4, VZ[1]!);
  hline(b, 15, 38, 22, VZ[2]!);
  rect(b, 24, 22, 7, 4, VZ[2]!); hline(b, 25, 29, 23, VZ[3]!); hline(b, 25, 29, 24, VZ[3]!);
  plot(b, 26, 23, '#ffffff'); plot(b, 27, 23, '#ffffff');
  // chest plate with trim chevrons and a stencil number
  rect(b, 15, 31, 24, 17, OL[3]);
  hline(b, 15, 38, 31, OL[4]); vline(b, 15, 31, 47, OL[4]); vline(b, 38, 32, 47, OL[2]);
  for (let i = 0; i < 4; i++) {
    line(b, 17 + i, 34, 20 + i, 37, TR[2]!); line(b, 31 + i, 37, 34 + i, 34, TR[2]!);
  }
  hline(b, 17, 37, 39, TR[1]!);
  drawText(b, '07', 22, 41, TR[3]!);
  // seams and rivets
  for (const [x, y] of [[12, 14], [40, 14], [12, 30], [40, 30]] as const) { plot(b, x, y, S[4]!); plot(b, x + 1, y + 1, S[1]!); }
  // shoulder cannon (screen-left = robot's right shoulder)
  shadeBox(b, 0, 26, 15, 12, 3, [OL[0], OL[1], OL[2], OL[3], OL[4]]);
  rect(b, 3, 31, 4, 3, INK[2]); plot(b, 4, 32, PAL.red[3]);
  shadeCylinder(b, 4, 5, 7, 21, [S[1]!, S[2]!, S[3]!, S[4]!]);
  shadeCylinder(b, 2, 1, 11, 6, [S[1]!, S[2]!, S[3]!, S[4]!]);
  rect(b, 4, 3, 2, 2, INK[2]); rect(b, 9, 3, 2, 2, INK[2]);
  hline(b, 2, 12, 0, S[4]!);
  hline(b, 4, 10, 12, S[1]!); hline(b, 4, 10, 18, S[1]!);
  return compose(bg, b, new RampSet([OL, TR, S, CY, AM, INK, PAL.red]));
}

// ---------------------------------------------------------------- registration

function def(id: string, f: () => PixelImage): void {
  definePortrait(id, (): PortraitDef => ({ id, image: f() }));
}

/** Register the robot portraits. Swap tables come from robots/index.ts (passed in to avoid a cycle). */
export function installRobotPortraits(swaps?: { engineer: Swap; scout: Swap; scientist: Swap }): void {
  def('p_robot_engineer', engineer);
  def('p_robot_scout', scout);
  def('p_robot_scientist', scientist);
  def('p_robot_military', () => military(false));
  def('p_robot_military_alt', () => military(true));
  if (swaps) {
    def('p_robot_engineer_alt', () => paletteSwap(engineer(), swaps.engineer));
    def('p_robot_scout_alt', () => paletteSwap(scout(), swaps.scout));
    def('p_robot_scientist_alt', () => paletteSwap(scientist(), swaps.scientist));
  }
}

