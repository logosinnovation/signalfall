// Mutation parts A: things that grow from the top of the body.
import type { PartDef } from './kit';
import { bySize, topPt } from './kit';
import { chain, px, rear, shard, taper, topRow } from './prim';

export const crystal_spikes: PartDef = {
  id: 'crystal_spikes', material: 'crystal', pad: [0.1, 0.55, 0.1, 0],
  draw(c) {
    const L = rear(c), n = bySize(c, 3, 4, 5, 6), hh = bySize(c, 4, 6, 8, 11), w = bySize(c, 3, 3, 4, 5);
    for (const { p, u, k } of topRow(c, n)) {
      const tall = c.view === 'right' ? 1 - k * 0.5 : 1 - Math.abs(u) * 0.55;
      const h = Math.round(hh * (0.55 + 0.45 * tall) * (0.85 + c.rng.next() * 0.3));
      shard(L, p.x, p.y + 1, w, h, Math.round(u * 2), c.m.r, false);
      px(L, p.x + Math.round(u * 2), p.y + 1 - h, c.m.g[2], true);
    }
  },
};

export const spines: PartDef = {
  id: 'spines', material: 'bone', pad: [0.25, 0.5, 0.25, 0],
  draw(c) {
    const L = rear(c), n = bySize(c, 4, 5, 7, 9), len = bySize(c, 4, 6, 8, 11);
    for (const { p, u } of topRow(c, n)) {
      const l = len * (0.7 + c.rng.next() * 0.5);
      const dx = c.view === 'right' ? -l * 0.45 : u * l * 0.7, dy = -l * 0.9;
      taper(L, p.x, p.y + 1, p.x + dx, p.y + dy, 2, 1, c.m.r);
    }
  },
};

export const antenna_array: PartDef = {
  id: 'antenna_array', material: 'metal', pad: [0.2, 0.7, 0.2, 0],
  draw(c) {
    const L = rear(c), len = bySize(c, 6, 8, 11, 14);
    [-0.55, 0.05, 0.6].forEach((u, i) => {
      const p = topPt(c, c.view === 'right' ? u - 0.3 : u), l = len * (0.7 + i * 0.18) * (i === 1 ? 1.15 : 1);
      const sway = c.view === 'right' ? -1 : Math.sign(u || 1), x1 = p.x + sway * Math.round(l * 0.25), y1 = p.y - l;
      chain(L, [[p.x, p.y + 1], [p.x + sway, p.y - l * 0.5], [x1, y1]], [2, 1, 1], c.metal.r);
      px(L, x1, y1 - 1, c.m.g[(c.t + i) % 3 === 0 ? 2 : 1], true); px(L, x1, y1 - 2, c.m.g[1], true); px(L, x1 + 1, y1 - 1, c.m.g[0], true);
    });
  },
};

export const horns: PartDef = {
  id: 'horns', material: 'bone', pad: [0.3, 0.55, 0.3, 0],
  draw(c) {
    const len = bySize(c, 5, 7, 10, 14), w = bySize(c, 2, 3, 4, 5);
    const pairs = c.view === 'right' ? [{ u: 0.25, s: 1, far: false }, { u: -0.1, s: 1, far: true }] : [{ u: -0.62, s: -1, far: false }, { u: 0.62, s: 1, far: false }];
    for (const h of pairs) {
      const L = h.far ? c.back : c.front, p = topPt(c, h.u), s = h.s;
      const p1: [number, number] = [p.x + s * len * 0.35, p.y - len * 0.55];
      const p2: [number, number] = [p1[0] + (c.view === 'right' ? len * 0.35 : -s * len * 0.12), p1[1] - len * 0.4];
      chain(L, [[p.x, p.y + 1], p1, p2], [w, w * 0.7, 1], c.m.r);
    }
  },
};
