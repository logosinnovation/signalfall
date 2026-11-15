// Command-bar icons, 12x12 (inner 10x10; autoOutline adds the rim): item chip, role Commands, assist, withdraw, swap, moves, items.
import type { PixelImage } from '../../contracts/art';
import { type Color, PAL, circle, line, plot, stamp } from '../lib/index';

const W = '#f4f8ff';
const put = (g: PixelImage, rows: readonly string[], key: Record<string, Color>): void => stamp(g, rows, 1, 1, key);
const S = PAL.steel, C = PAL.cyan, G = PAL.green, A = PAL.amber, O = PAL.orange, V = PAL.violet, R = PAL.red;

export const ICON_DEFS_B: Record<string, (g: PixelImage) => void> = {
  i_reset_chip: (g) => put(g, [
    '..2.2.2.2.', '.33333333.', '.34444443.', '2347777432', '.347ww743.', '2347777432', '.34444443.', '.33333333.', '..2.2.2.2.', '..........',
  ], { '2': S[3]!, '3': S[2]!, '4': S[1]!, '7': C[3]!, w: W }),
  i_cmd_field_repair: (g) => {
    put(g, [
      '.......33.', '......3443', '.....344w3', '....3443..', '...3443...', '..3443....', '.3443.....', '.343......', '..3.......', '..........',
    ], { '3': S[2]!, '4': S[4]!, w: W });
    for (const [x, y] of [[2, 2], [3, 2], [4, 2], [3, 1], [3, 3]] as const) plot(g, x + 1, y + 1, G[4]);
    plot(g, 4, 3, W);
  },
  i_cmd_scan: (g) => {
    for (let a = 0; a < 6.3; a += 0.05) plot(g, 5.5 + Math.cos(a) * 4.3, 5.5 + Math.sin(a) * 4.3, C[2]);
    for (let a = 0; a < 6.3; a += 0.1) plot(g, 5.5 + Math.cos(a) * 2.2, 5.5 + Math.sin(a) * 2.2, C[1]);
    line(g, 5.5, 5.5, 9, 2, C[4]); line(g, 5.5, 5.5, 8.5, 3.5, C[3]);
    plot(g, 5, 5, W); plot(g, 6, 5, W); plot(g, 8, 7, C[4]); plot(g, 3, 7, C[3]);
  },
  i_cmd_expose: (g) => {
    for (let a = 0; a < 6.3; a += 0.05) plot(g, 5.5 + Math.cos(a) * 4.2, 5.5 + Math.sin(a) * 4.2, R[3]);
    for (const [x0, y0, x1, y1] of [[5, 0, 5, 3], [6, 8, 6, 11], [0, 5, 3, 5], [8, 6, 11, 6]] as const) line(g, x0, y0, x1, y1, A[3]);
    line(g, 5, 4, 7, 7, W); line(g, 7, 7, 6, 8, R[4]); line(g, 5, 4, 4, 6, R[4]); plot(g, 6, 5, W);
  },
  i_cmd_overcharge: (g) => put(g, [
    '..2222....', '.233332...', '23344432..', '2344432...', '.2444442..', '..24442...', '..2442....', '...242....', '...22.....', '..........',
  ], { '2': O[2]!, '3': A[3]!, '4': '#fff1b8' }),
  i_assist: (g) => put(g, [
    '.333..444.', '.353..454.', '.333..444.', '..........', '33333w4444', '3333.w.444', '3333.w.444', '3333...444', '..........', '..........',
  ], { '3': V[3]!, '5': V[4]!, '4': C[3]!, w: W }),
  i_withdraw: (g) => {
    put(g, ['.3333.....', '.3..3.....', '.3..3.....', '.3..3.....', '.3..3.....', '.3..3.....', '.3..3.....', '.3333.....', '..........', '..........'], { '3': S[3]! });
    line(g, 4, 5.5, 9, 5.5, A[3]); line(g, 4, 6.5, 9, 6.5, A[3]);
    for (let i = 0; i < 3; i++) { plot(g, 8 - i, 3 + i, A[4]); plot(g, 8 - i, 10 - i, A[4]); }
    plot(g, 10, 6, W); plot(g, 10, 7, W);
  },
  i_swap: (g) => {
    line(g, 2, 4, 9, 4, C[3]); line(g, 9, 4, 7, 2, C[4]); line(g, 9, 4, 7, 6, C[4]);
    line(g, 9, 8, 2, 8, A[3]); line(g, 2, 8, 4, 6, A[4]); line(g, 2, 8, 4, 10, A[4]);
    plot(g, 5, 3, C[2]); plot(g, 5, 9, A[2]); plot(g, 10, 4, W); plot(g, 1, 8, W);
  },
  i_moves: (g) => put(g, [
    '..........', '.2222222..', '.2..5..2..', '.2222222..', '..........', '.2222222.4', '.2..5..2.4', '.2222222.4', '..........', '..........',
  ], { '2': S[3]!, '5': A[3]!, '4': A[4]! }),
  i_items: (g) => put(g, [
    '...3333...', '....33....', '..333333..', '.34444443.', '3444ww4443', '34444444 3'.replace(' ', '4'), '3444444443', '.34444443.', '..333333..', '..........',
  ], { '3': A[2]!, '4': A[3]!, w: '#fff1b8' }),
};
