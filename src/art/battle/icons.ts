// Battle icons, 12x12: five battle types and five statuses. Content lives in the inner 10x10; autoOutline adds the rim.
import type { PixelImage } from '../../contracts/art';
import { type Color, PAL, RampSet, autoOutline, circle, createImage, line, plot, polygon, rect, stamp } from '../lib/index';
import { defineIcon } from '../lib/registry';
import { ICON_DEFS_B } from './iconsB';

const RS = new RampSet([PAL.steel, PAL.cyan, PAL.amber, PAL.orange, PAL.violet, PAL.red, PAL.green, PAL.magenta, PAL.olive]);
const W = '#f4f8ff';

function icon(draw: (g: PixelImage) => void): PixelImage {
  const g = createImage(12, 12);
  draw(g);
  return autoOutline(g, { ramps: RS });
}
const put = (g: PixelImage, rows: readonly string[], key: Record<string, Color>): void => stamp(g, rows, 1, 1, key);

function kinetic(g: PixelImage): void {
  const A = PAL.amber, S = PAL.steel;
  const pts: [number, number][] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 - Math.PI / 2, r = i % 2 === 0 ? 5.2 : 2.7;
    pts.push([5.5 + Math.cos(a) * r, 5.5 + Math.sin(a) * r]);
  }
  polygon(g, pts, A[2]);
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
    const d = Math.hypot(x - 5.5, y - 5.5), lit = (5.5 - x) + (5.5 - y);
    if (g.data[(y * 12 + x) * 4 + 3] === 0) continue;
    plot(g, x, y, d < 1.8 ? W : d < 3.2 ? (lit > 0 ? A[4] : A[3]) : lit > 1 ? A[3] : lit < -1.5 ? A[1] : A[2]);
  }
  circle(g, 5, 5, 1, S[4]);
  plot(g, 5, 5, W);
}

function thermal(g: PixelImage): void {
  const O = PAL.orange, A = PAL.amber;
  put(g, [
    '....1.....',
    '....21....',
    '...233..1.',
    '...2331.21',
    '..22441.22',
    '.1244441..',
    '.1245541..',
    '.1245541..',
    '..124441..',
    '...1111...',
  ], { '1': O[1]!, '2': O[2]!, '3': O[3]!, '4': A[3]!, '5': '#fff1b8' });
}

function cryo(g: PixelImage): void {
  const C = PAL.cyan;
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI) / 3 + Math.PI / 2, dx = Math.cos(a) * 4.5, dy = Math.sin(a) * 4.5;
    line(g, 5.5 - dx, 5.5 - dy, 5.5 + dx, 5.5 + dy, C[3]);
    for (const s of [-1, 1]) {
      const bx = 5.5 + s * dx * 0.62, by = 5.5 + s * dy * 0.62, bd = a + Math.PI / 2;
      line(g, bx, by, bx + Math.cos(bd - 0.5) * s * 1.6, by + Math.sin(bd - 0.5) * s * 1.6, C[2]);
      line(g, bx, by, bx - Math.cos(bd + 0.5) * s * 1.6, by - Math.sin(bd + 0.5) * s * 1.6, C[2]);
    }
  }
  plot(g, 5, 5, W); plot(g, 6, 5, C[4]); plot(g, 5, 6, C[4]);
}

function ion(g: PixelImage): void {
  const V = PAL.violet;
  put(g, [
    '.....4444.',
    '....4443..',
    '...4443...',
    '..44433...',
    '.4444444..',
    '..3334444.',
    '....4433..',
    '...4433...',
    '..443.....',
    '..43......',
  ], { '2': V[2]!, '3': V[3]!, '4': V[4]! });
  plot(g, 8, 1, W); plot(g, 7, 2, W); plot(g, 3, 6, W);
}

function signal(g: PixelImage): void {
  const M = PAL.magenta;
  for (const [r, c] of [[3.4, M[4]], [7.2, M[3]]] as [number, Color][]) {
    for (let a = -1.57; a <= 0.02; a += 0.03) plot(g, 1 + Math.cos(a) * r, 9 + Math.sin(a) * r, c);
  }
  rect(g, 1, 8, 2, 2, W);
  plot(g, 1, 8, M[4]);
}

function overheat(g: PixelImage): void {
  const R = PAL.red, S = PAL.steel, O = PAL.orange;
  put(g, [
    '...22.....',
    '..2442.1..',
    '..2442.21.',
    '..2442.1..',
    '..2552....',
    '..2552.1..',
    '.255552.1.',
    '.255552...',
    '..2222....',
    '..........',
  ], { '2': S[3]!, '4': W, '5': R[3]!, '1': O[3]! });
  plot(g, 3, 5, R[4]); plot(g, 4, 6, R[4]); rect(g, 4, 3, 1, 3, R[3]);
}

function frozen(g: PixelImage): void {
  const C = PAL.cyan;
  put(g, [
    '...3333...',
    '..344432..',
    '.34444432.',
    '.34455432.',
    '.34555532.',
    '.34455432.',
    '.34444422.',
    '..322222..',
    '...2222...',
    '..........',
  ], { '2': C[2]!, '3': C[3]!, '4': '#bfeeff', '5': W });
}

function shorted(g: PixelImage): void {
  const A = PAL.amber, S = PAL.steel;
  put(g, [
    '.....4....',
    '....44....',
    '...443....',
    '..4433....',
    '.444444...',
    '....433...',
    '...4433...',
    '...443....',
    '..43......',
    '..4.......',
  ], { '3': A[3]!, '4': '#fff1b8' });
  plot(g, 0, 8, S[3]); plot(g, 1, 8, S[3]); plot(g, 9, 1, S[3]); plot(g, 10, 1, S[3]); plot(g, 8, 4, A[4]); plot(g, 1, 3, A[4]);
}

function jammed(g: PixelImage): void {
  const R = PAL.red, M = PAL.magenta;
  for (const x of [3, 5, 7]) { plot(g, x, 5, M[3]); plot(g, x + 1, 6, M[3]); }
  for (let a = 0; a < 6.3; a += 0.035) plot(g, 5.5 + Math.cos(a) * 4.6, 5.5 + Math.sin(a) * 4.6, R[3]);
  line(g, 2, 2, 9, 9, R[4]); line(g, 3, 2, 9, 8, R[3]);
}

function corroded(g: PixelImage): void {
  const G = PAL.green;
  put(g, [
    '....2.....',
    '...232....',
    '...2342...',
    '..234442..',
    '.23444442.',
    '.23445542.',
    '.23444442.',
    '..2344422.',
    '...22222..',
    '.1......1.',
  ], { '2': G[2]!, '3': G[3]!, '4': '#c4f070', '5': W, '1': G[1]! });
  plot(g, 8, 2, G[4]); plot(g, 1, 3, G[3]); plot(g, 7, 9, G[3]);
}

const DEFS: Record<string, (g: PixelImage) => void> = {
  i_type_kinetic: kinetic, i_type_thermal: thermal, i_type_cryo: cryo, i_type_ion: ion, i_type_signal: signal,
  i_status_overheat: overheat, i_status_frozen: frozen, i_status_shorted: shorted, i_status_jammed: jammed,
  i_status_corroded: corroded, ...ICON_DEFS_B,
};
export const BATTLE_ICON_IDS: readonly string[] = Object.keys(DEFS);

export function installIcons(): void {
  for (const id of BATTLE_ICON_IDS) defineIcon(id, () => ({ id, image: icon(DEFS[id]!) }));
}
