// prop_choir_lattice (48x80) and prop_choir_bloom (24x28): the Choir's living crystal. Teal glass with a warm white core.
// The lattice is a tall faceted spire wrapped in a diamond mesh of crystal bars; its nodes shimmer around the mesh over 4 frames.
// The bloom is a crystal flower whose core pulses over 4 frames.

import type { SpriteSheet } from '../../contracts/art';
import { hash2, hline, line, plot, polygon, vline } from '../lib/index';
import { prop, GLASS, SLATE } from '../env/kit';
import { AM, CY, type Img } from './xkit';

const TEAL = ['#0b2a3c', '#14506a', '#1f7e94', '#3fb0b8', '#8adfd8', '#d4fbf0'] as const;
const HOT = ['#fff3c8', '#ffe2a8', '#ffd0ff'] as const;

/** A small faceted shard: dark right face, lit left face, bright tip. Pointing up (dir -1) or sideways via the pixels given. */
function shard(img: Img, x: number, y: number, h: number, w = 3): void {
  for (let r = 0; r < h; r++) {
    const half = Math.min(Math.floor(w / 2), Math.floor((r * (w / 2 + 0.5)) / Math.max(1, h - 1) + 0.5));
    for (let k = -half; k <= half; k++) plot(img, x + k, y + r, k < 0 ? TEAL[4]! : k === 0 && r > 1 ? TEAL[3]! : TEAL[2]!);
    if (half > 0) plot(img, x + half, y + r, TEAL[1]!);
  }
  plot(img, x, y, TEAL[5]!);
}

export function latticeSheet(): SpriteSheet {
  const W = 48, H = 80, cx = 24;
  return prop('prop_choir_lattice', W, H, ({ img, em }, f) => {
    // ---- rubble of crystal at the base
    polygon(img, [[4, 77], [10, 70], [18, 72], [30, 71], [38, 69], [44, 77], [38, 79], [10, 79]], SLATE[2]!);
    for (let x = 4; x <= 44; x++) { plot(img, x, 78, SLATE[0]!); plot(img, x, 79, SLATE[0]!); }
    for (const [x, y, h] of [[8, 66, 11], [14, 70, 8], [34, 67, 10], [40, 70, 8], [28, 72, 6]] as const) shard(img, x, y, h, 3);
    // ---- the spire: a hexagonal prism whose width swells in the middle; left facet light, centre mid, right facet dark
    const top = 6, bot = 74;
    const halfW = (y: number): number => {
      const t = (y - top) / (bot - top);
      return Math.max(1, Math.round(2 + 6 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.7)));
    };
    for (let y = top; y <= bot; y++) {
      const hw = halfW(y);
      for (let x = -hw; x <= hw; x++) {
        const u = hw === 0 ? 0 : x / hw;
        let i = u < -0.45 ? 4 : u < 0.1 ? 3 : u < 0.6 ? 2 : 1;
        // horizontal growth bands: a lighter lip every ~13 px
        const band = (y - top) % 13;
        if (band === 0) i = Math.min(5, i + 1);
        if (band === 12) i = Math.max(0, i - 1);
        // sparse sparkle
        if (hash2(x + cx, y, 41) > 0.965 && i >= 3) i = 5;
        plot(img, cx + x, y, TEAL[i]!);
      }
    }
    for (let y = top; y < top + 4; y++) plot(img, cx, y, TEAL[5]!);
    // inner core line (a hot white thread up the middle) -> emissive, and a travelling bright band
    const bandY = top + 6 + ((f * 17) % 68);
    for (let y = top + 4; y <= bot - 4; y++) {
      plot(img, cx, y, (y + f * 3) % 9 < 5 ? HOT[0]! : TEAL[5]!);
      plot(em, cx, y, y > bandY - 4 && y < bandY + 4 ? HOT[0]! : (y % 3 === 0 ? CY[3]! : CY[2]!));
    }
    // ---- the diamond mesh of crystal bars, 4 tiers, each reaching further out than the last then pulling in
    const tiers: [number, number][] = [[18, 7], [30, 13], [42, 17], [54, 14], [64, 9]];
    const nodes: { x: number; y: number }[] = [];
    const bar = (x0: number, y0: number, x1: number, y1: number): void => {
      line(img, x0, y0, x1, y1, TEAL[4]!);
      line(img, x0 + 1, y0, x1 + 1, y1, TEAL[2]!);
      line(img, x0 + 1, y0 + 1, x1 + 1, y1 + 1, TEAL[1]!);
    };
    for (let k = 0; k + 1 < tiers.length; k++) {
      const [ya, aa] = tiers[k]!, [yb, ab] = tiers[k + 1]!;
      const ym = Math.round((ya + yb) / 2), am = Math.round((aa + ab) / 2) + 3;
      for (const s of [-1, 1]) {
        bar(cx + s * Math.min(aa, halfW(ya)), ya, cx + s * am, ym);
        bar(cx + s * am, ym, cx + s * Math.min(ab, halfW(yb)), yb);
        nodes.push({ x: cx + s * am, y: ym });
      }
    }
    // outer tips: shards pointing out at the widest tier
    for (const s of [-1, 1]) for (const [y, a] of [[30, 14], [42, 20], [54, 17]] as const) {
      const x = cx + s * a;
      polygon(img, [[x, y - 3], [x + s * 3, y], [x, y + 3]], TEAL[3]!);
      line(img, x, y - 3, x + s * 3, y, TEAL[5]!); line(img, x, y + 3, x + s * 3, y, TEAL[1]!);
    }
    // ---- shimmering nodes: each mesh crossing is a faceted gem; a different pair is hot every frame
    nodes.forEach((n, i) => {
      const hot = (i + f) % 4 === 0;
      const hotter = (i + f) % 4 === 1;
      polygon(img, [[n.x, n.y - 2], [n.x + 2, n.y], [n.x, n.y + 2], [n.x - 2, n.y]], TEAL[3]!);
      plot(img, n.x - 1, n.y - 1, TEAL[5]!); plot(img, n.x + 1, n.y + 1, TEAL[1]!);
      plot(img, n.x, n.y, hot ? HOT[0]! : hotter ? CY[4]! : TEAL[4]!);
      plot(em, n.x, n.y, hot ? HOT[1]! : hotter ? CY[3]! : CY[2]!);
      if (hot) { plot(em, n.x, n.y - 1, CY[3]!); plot(em, n.x, n.y + 1, CY[3]!); plot(em, n.x - 1, n.y, CY[3]!); plot(em, n.x + 1, n.y, CY[3]!); }
    });
    // crown: a triple spike with a glowing tip
    shard(img, cx - 4, 12, 9, 3); shard(img, cx + 4, 14, 8, 3);
    plot(img, cx, top - 1, HOT[0]!); plot(em, cx, top - 1, HOT[0]!); plot(em, cx, top, CY[4]!);
    hline(img, cx - 3, cx + 3, 76, TEAL[0]!); vline(img, cx, 72, 76, TEAL[0]!);
  }, { frames: 4, fps: 3, anchorX: cx, pad: 1, outline: 'selective' });
}

export function bloomSheet(): SpriteSheet {
  const W = 24, H = 28, cx = 12;
  return prop('prop_choir_bloom', W, H, ({ img, em }, f) => {
    const pulse = [0, 1, 2, 1][f % 4]!;
    // crystal stem and a split root
    vline(img, cx, 14, 26, TEAL[2]!); vline(img, cx - 1, 15, 26, TEAL[3]!); vline(img, cx + 1, 16, 26, TEAL[1]!);
    line(img, cx - 1, 22, cx - 5, 20, TEAL[3]!); plot(img, cx - 5, 19, TEAL[5]!);
    line(img, cx + 1, 23, cx + 5, 21, TEAL[2]!); plot(img, cx + 5, 20, TEAL[4]!);
    polygon(img, [[3, 27], [6, 24], [10, 25], [14, 24], [19, 25], [21, 27]], SLATE[2]!);
    hline(img, 3, 21, 27, SLATE[0]!);
    for (const [x, y, h] of [[5, 23, 4], [18, 23, 4]] as const) shard(img, x, y, h, 1 + 2 * 0 + 1);
    // petals: five pointed crystal blades fanning out, left-lit
    const petals: [number, number][] = [[-10, 8], [-6, 3], [0, 0], [6, 3], [10, 8]];
    for (const [dx, y] of petals) {
      const tip = { x: cx + dx, y: y + 1 }, base = { x: cx + Math.sign(dx) * 1, y: 15 };
      polygon(img, [[base.x - 3, base.y], [tip.x, tip.y], [base.x + 3, base.y]], dx < 0 ? TEAL[3]! : dx > 0 ? TEAL[2]! : TEAL[3]!);
      line(img, base.x - 3, base.y, tip.x, tip.y, dx <= 0 ? TEAL[5]! : TEAL[4]!);
      line(img, base.x + 3, base.y, tip.x, tip.y, TEAL[1]!);
      plot(img, tip.x, tip.y, TEAL[5]!);
    }
    // glowing core that breathes, with a halo only on the emissive layer
    const r = 2 + (pulse === 2 ? 1 : 0);
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const d = Math.hypot(x, y);
      if (d > r + 0.2) continue;
      const c = d < 1.2 ? HOT[0]! : pulse ? HOT[1]! : AM[4]!;
      plot(img, cx + x, 13 + y, c); plot(em, cx + x, 13 + y, d < 1.2 ? HOT[0]! : HOT[1]!);
    }
    // front cup: two broad petals curling over the lower half of the core
    polygon(img, [[cx - 7, 17], [cx - 5, 11], [cx - 1, 16]], TEAL[3]!); line(img, cx - 7, 17, cx - 5, 11, TEAL[5]!); line(img, cx - 1, 16, cx - 5, 11, TEAL[2]!);
    polygon(img, [[cx + 7, 17], [cx + 5, 11], [cx + 1, 16]], TEAL[2]!); line(img, cx + 7, 17, cx + 5, 11, TEAL[4]!); line(img, cx + 1, 16, cx + 5, 11, TEAL[1]!);
    for (const x of [cx - 5, cx + 5]) { plot(img, x, 11, TEAL[5]!); plot(em, x, 11, CY[2]!); }
    if (pulse) for (const [x, y] of [[0, -4], [4, 0], [0, 4], [-4, 0]] as const) plot(em, cx + x, 13 + y, CY[3]!);
    if (pulse === 2) for (const [x, y] of [[3, -3], [-3, -3], [3, 3], [-3, 3]] as const) plot(em, cx + x, 13 + y, CY[2]!);
  }, { frames: 4, fps: 3, anchorX: cx, pad: 1, outline: 'selective' });
}

void GLASS;
