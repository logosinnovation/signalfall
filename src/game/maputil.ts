// Tiny helpers for authoring tile rows without counting characters by hand.
//   row('W*17', 'g*11')  ->  'WWWWWWWWWWWWWWWWWggggggggggg'
// A part is either plain text or `<char>*<count>`.

export function row(...parts: string[]): string {
  let out = '';
  for (const p of parts) {
    const m = /^(.)\*(\d+)$/.exec(p);
    out += m ? m[1].repeat(Number(m[2])) : p;
  }
  return out;
}

/** Pad or trim every row to `w` characters with `fill`. */
export function fit(rows: string[], w: number, fill: string): string[] {
  return rows.map((r) => (r.length >= w ? r.slice(0, w) : r + fill.repeat(w - r.length)));
}

/** Fill a rectangle of a mutable grid (array of char arrays). */
export function paint(grid: string[][], x0: number, z0: number, x1: number, z1: number, c: string): void {
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (grid[z] && x >= 0 && x < grid[z].length) grid[z][x] = c;
}

export function grid(w: number, h: number, fill: string): string[][] {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => fill));
}

export function rows(g: string[][]): string[] {
  return g.map((r) => r.join(''));
}
