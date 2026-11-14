// Renders the galaxy map to tools/out/galaxy/galaxy.png.   npx tsx tools/galaxy/preview.ts
import { mkdirSync } from 'node:fs';
import { writePNG } from '../art/png';
import { getGalaxy, criticalPath, isUncharted } from '../../src/systems/galaxy';
import { LIGHTHOUSES, MAP, SECTOR_EDGES, WORLD } from '../../src/systems/galaxy/constants';
import { SECTOR_NAMES } from '../../src/contracts/gameplay';
import type { Biome } from '../../src/contracts/gameplay';
import { GALAXY_SEED, ROLE_COLOR } from '../../src/contracts/state';
import { Canvas, hex } from './raster';
import type { RGB } from './raster';

const BIOME_COLOR: Record<Biome, string> = {
  terran: '#58c250', ocean: '#2d7dff', ice: '#d4ecff', magma: '#ff4d1f', gas: '#c79bff',
  desert: '#e0b04a', jungle: '#12b58b', barren: '#8b8fa0', toxic: '#d4e54a', crystal: '#ff6ad5',
};

const W = 2600;
const H = 1640;
const OX = 1300;
const OY = 870;
const mx = (x: number): number => OX + x;
const my = (y: number): number => OY + y;

const g = getGalaxy();
const cv = new Canvas(W, H);

// Background: deep navy with a soft radial lift at the hub.
cv.fillAll((x, y) => {
  const dx = (x - OX) / (W * 0.62);
  const dy = (y - OY) / (H * 0.7);
  const d = Math.min(1, Math.sqrt(dx * dx + dy * dy));
  const k = 1 - d;
  return [Math.round(7 + 16 * k), Math.round(9 + 20 * k), Math.round(24 + 36 * k)];
});
// Faint star dust (deterministic).
let s = 12345;
const rnd = (): number => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
for (let i = 0; i < 900; i++) cv.disc(rnd() * W, rnd() * H, 0.6 + rnd() * 0.5, [170, 190, 255], 0.12 + rnd() * 0.25);

// Sector bands.
const BAND_FILL: RGB[] = [hex('#4aa8c8'), hex('#5b7bd6'), hex('#8a62d0'), hex('#c25fb0'), hex('#d4506a')];
for (let sct = 4; sct >= 0; sct--) {
  const e = SECTOR_EDGES[sct]!;
  cv.ellipseFill(OX, OY, MAP.rx * e, MAP.ry * e, BAND_FILL[sct]!, 0.06 + (sct === 4 ? 0.02 : 0));
}
for (let sct = 0; sct < 5; sct++) {
  const e = SECTOR_EDGES[sct]!;
  cv.ellipseStroke(OX, OY, MAP.rx * e, MAP.ry * e, 2, BAND_FILL[sct]!, sct === 3 ? 0.9 : 0.5, sct === 3 ? [14, 8] : [3, 9]);
}

// Lanes.
const lineBase = hex('#7f93d8');
const lineQuiet = hex('#ff4fd8');
const cp = criticalPath();
const onPath = new Set<string>();
for (let i = 1; i < cp.path.length; i++) onPath.add(`${Math.min(cp.path[i - 1]!, cp.path[i]!)}-${Math.max(cp.path[i - 1]!, cp.path[i]!)}`);
for (const w of g) {
  for (const n of w.lanes) {
    if (n < w.index) continue;
    const o = g[n]!;
    if (isUncharted(w.index, n)) cv.line(mx(w.x), my(w.y), mx(o.x), my(o.y), 1.6, lineQuiet, 0.7, [6, 5]);
    else cv.line(mx(w.x), my(w.y), mx(o.x), my(o.y), 1.3, lineBase, 0.38);
  }
}
// Critical path highlight.
for (let i = 1; i < cp.path.length; i++) {
  const a = g[cp.path[i - 1]!]!, b = g[cp.path[i]!]!;
  cv.line(mx(a.x), my(a.y), mx(b.x), my(b.y), 2.6, hex('#ffe2a8'), 0.55);
}

// Worlds.
for (const w of g) {
  const pop = w.population.humans + w.population.robots;
  const r = 3 + Math.min(5, Math.sqrt(pop) / 9);
  const c = hex(BIOME_COLOR[w.biome]);
  const x = mx(w.x), y = my(w.y);
  cv.glow(x, y, r * 3.2, c, 0.35);
  cv.disc(x, y, r + 1.2, [8, 10, 24], 0.85);
  cv.disc(x, y, r, c, 1);
  if (w.hasFragment) cv.diamond(x + r + 4, y - r - 3, 3.2, [255, 255, 255], 0.95);
  if (w.roleClue) cv.disc(x - r - 3, y - r - 3, 2.4, hex(ROLE_COLOR[w.roleClue]), 0.95);
}

// Specials.
function label(i: number, text: string, dx: number, dy: number, color = '#ffffff', scale = 2): void {
  const w = g[i]!;
  const x = mx(w.x), y = my(w.y);
  cv.ring(x, y, 15, 2.4, hex(color), 0.95);
  cv.ring(x, y, 22, 1, hex(color), 0.45);
  cv.centeredText(text, x + dx, y + dy, scale, hex(color));
}
label(WORLD.NOVA, 'NOVA GALACTICA', -190, -6, '#ffe2a8', 3);
label(WORLD.HALCYON, 'HALCYON', 62, -42, '#ffffff', 2);
const LH_OFF: [number, number][] = [[0, -42], [0, 30], [0, -42], [0, 30], [0, -42]];
LIGHTHOUSES.forEach((idx, k) => label(idx, g[idx]!.name.toUpperCase(), LH_OFF[k]![0], LH_OFF[k]![1], '#ffe2a8', 2));
label(WORLD.CANTOR, "CANTOR'S DEEP", -6, -46, '#ff7ae0', 3);

// Sector names along the top, on plates.
for (let sct = 0; sct < 5; sct++) {
  const lo = sct === 0 ? 0 : SECTOR_EDGES[sct - 1]!;
  const mid = (lo + SECTOR_EDGES[sct]!) / 2;
  const name = SECTOR_NAMES[sct]!.toUpperCase();
  const y = OY - MAP.ry * Math.sqrt(Math.max(0, mid * mid)) - 20;
  const label2 = sct === 0 ? name : name;
  if (sct === 0) continue;
  cv.centeredText(label2, OX + 0, y - 22, 2, BAND_FILL[sct]!.map((v) => Math.min(255, v + 70)) as RGB, [8, 10, 24]);
}

// Title and legend.
cv.text('THE OUTER REACH', 70, 46, 5, hex('#f2f5fb'));
cv.text('SIGNALFALL  -  500 WORLDS  -  GALAXY SEED ' + GALAXY_SEED.toString(16).toUpperCase(), 74, 92, 2, hex('#a9b4c9'));
const counts = [0, 0, 0, 0, 0];
for (const w of g) counts[w.sector]!++;
let ly = H - 190;
cv.text('SECTORS', 70, ly - 6, 2, hex('#a9b4c9'));
ly += 22;
for (let sct = 0; sct < 5; sct++) {
  cv.disc(78, ly + 7, 6, BAND_FILL[sct]!, 0.9);
  cv.text(`${SECTOR_NAMES[sct]!.toUpperCase()}  (${counts[sct]})`, 98, ly, 2, hex('#d6dde9'));
  ly += 24;
}
let bx = 520;
const by = H - 80;
cv.text('BIOMES', bx, by - 34, 2, hex('#a9b4c9'));
for (const b of Object.keys(BIOME_COLOR) as Biome[]) {
  cv.disc(bx + 8, by + 8, 7, hex(BIOME_COLOR[b]), 1);
  cv.text(b.toUpperCase(), bx + 22, by, 2, hex('#d6dde9'));
  bx += 22 + cv.textWidth(b, 2) + 34;
}
const kx = 70;
const ky = 130;
cv.line(kx, ky + 8, kx + 36, ky + 8, 2.6, hex('#ffe2a8'), 0.7);
cv.text('CRITICAL PATH (' + cp.jumps + ' JUMPS)', kx + 48, ky, 2, hex('#d6dde9'));
cv.line(kx, ky + 38, kx + 36, ky + 38, 1.6, lineQuiet, 0.8, [6, 5]);
cv.text('UNCHARTED LANE (OPENS AFTER 3 LIGHTHOUSES)', kx + 48, ky + 30, 2, hex('#d6dde9'));
cv.diamond(kx + 8, ky + 68, 4, [255, 255, 255]);
cv.text('CHOIR FRAGMENT', kx + 48, ky + 60, 2, hex('#d6dde9'));
cv.disc(kx + 8, ky + 98, 3.5, hex(ROLE_COLOR.scout), 1);
cv.text('ROLE CLUE: SCOUT / ENGINEER / SCIENTIST / MILITARY (BY COLOUR)', kx + 48, ky + 90, 2, hex('#d6dde9'));

mkdirSync('tools/out/galaxy', { recursive: true });
writePNG('tools/out/galaxy/galaxy.png', { w: W, h: H, data: cv.data });
console.log('wrote tools/out/galaxy/galaxy.png', W + 'x' + H, 'critical path', cp.jumps, 'jumps', cp.path.join('>'));
