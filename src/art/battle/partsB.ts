// Mutation parts B: stacks, dishes, fins and halos above the body.
import type { PartDef } from './kit';
import { bySize, topPt } from './kit';
import { ball, ln, poly, px, rear, shard, taper } from './prim';

export const vent_stacks: PartDef = {
  id: 'vent_stacks', material: 'ember', pad: [0.1, 0.7, 0.1, 0],
  draw(c) {
    const w = bySize(c, 2, 3, 3, 4), h = bySize(c, 4, 6, 8, 10), L = c.front;
    const us = c.view === 'right' ? [-0.55, -0.1] : [-0.55, 0.55];
    us.forEach((u, i) => {
      const p = topPt(c, u, 2), x0 = p.x - Math.floor(w / 2), y1 = p.y, y0 = y1 - h - (i ? 0 : 2);
      for (let y = y0; y <= y1; y++) for (let x = x0; x < x0 + w; x++) {
        const edge = x === x0 ? 3 : x === x0 + w - 1 ? 1 : 2;
        px(L, x, y, c.metal.r[Math.min(4, edge + 1)]!);
      }
      for (let x = x0; x < x0 + w; x++) px(L, x, y0, c.metal.r[4]!);
      for (let x = x0 + 1; x < x0 + w - 1; x++) px(L, x, y0, c.m.g[(c.t & 1) + 1]!, true);
      px(L, x0 + (w > 2 ? 1 : 0), y0 + 2, c.m.g[0], true);
      for (let k = 1; k <= 3; k++) {
        const sx = p.x + (((c.t + k + i) & 1) ? 1 : -1) * (k > 1 ? 1 : 0);
        px(L, sx, y0 - k - ((c.t + i) & 1), c.metal.r[k === 3 ? 1 : 2]!);
      }
    });
  },
};

export const radar_dish: PartDef = {
  id: 'radar_dish', material: 'metal', pad: [0.3, 0.7, 0.3, 0],
  draw(c) {
    const p = topPt(c, c.view === 'right' ? -0.3 : 0), L = rear(c), mast = bySize(c, 3, 4, 5, 7), rx0 = bySize(c, 3, 4, 6, 8);
    ln(L, p.x, p.y + 1, p.x, p.y - mast, c.metal.r[1]!);
    const rx = Math.max(1, Math.round(rx0 * Math.abs(Math.cos((c.t * Math.PI) / 4)))), ry = Math.max(2, Math.round(rx0 * 0.55));
    ball(L, p.x, p.y - mast - ry, rx, ry, c.metal.r);
    if (rx > 1) ball(L, p.x + 1, p.y - mast - ry, Math.max(1, rx - 1), Math.max(1, ry - 1), c.metal.d);
    px(L, p.x + 1, p.y - mast - ry, c.m.g[2], true);
  },
};

export const solar_fins: PartDef = {
  id: 'solar_fins', material: 'gold', pad: [0.55, 0.5, 0.55, 0],
  draw(c) {
    const L = c.view === 'up' ? c.front : c.back, n = bySize(c, 2, 3, 3, 4), len = bySize(c, 5, 8, 11, 15);
    const cells: [number, number][] = [];
    for (let i = 0; i < n; i++) cells.push([c.view === 'right' ? -1 : -1 - i * 0.0, i]);
    const sides = c.view === 'right' ? [1] : [-1, 1];
    for (const s of sides) for (let i = 0; i < n; i++) {
      const ang = -0.5 - (i / Math.max(1, n - 1)) * 1.1, tx = Math.cos(ang) * len, ty = Math.sin(ang) * len;
      const p = topPt(c, (c.view === 'right' ? -0.6 : 0.3 * s), 2), ex = (c.view === 'right' ? -1 : s) * Math.abs(tx), w = bySize(c, 2, 3, 4, 5);
      const bx = p.x, by = p.y;
      poly(L, [[bx, by], [bx + ex, by + ty], [bx + ex + (ex > 0 ? -w : w), by + ty + w], [bx + (ex > 0 ? 1 : -1), by + 2]], c.m.r);
      px(L, bx + ex * 0.6, by + ty * 0.6, c.m.g[0], true);
    }
  },
};

export const signal_halo: PartDef = {
  id: 'signal_halo', material: 'signal', pad: [0.2, 0.75, 0.2, 0],
  draw(c) {
    const L = c.front, p = topPt(c, c.view === 'right' ? -0.15 : 0), rx = bySize(c, 4, 6, 8, 11), ry = Math.max(1, Math.round(rx * 0.32));
    const cy = p.y - bySize(c, 4, 5, 7, 9);
    for (let a = 0; a < 48; a++) {
      const th = (a / 48) * Math.PI * 2, x = p.x + Math.cos(th) * rx, y = cy + Math.sin(th) * ry;
      const back = Math.sin(th) < 0;
      if (a % 2 === 0 || !back) px(L, x, y, back ? c.m.r[2]! : c.m.g[1]!, !back);
    }
    const th = (c.t / 4) * Math.PI * 2;
    px(L, p.x + Math.cos(th) * rx, cy + Math.sin(th) * ry, c.m.g[2], true);
    px(L, p.x + Math.cos(th + Math.PI) * rx, cy + Math.sin(th + Math.PI) * ry, c.m.g[2], true);
  },
};

export const choir_crystals: PartDef = {
  id: 'choir_crystals', material: 'signal', pad: [0.45, 0.75, 0.45, 0.1],
  draw(c) {
    const L = c.front, p = topPt(c, 0, 0), n = 5, r = bySize(c, 6, 8, 11, 15), cy = p.y - bySize(c, 2, 3, 4, 6);
    for (let i = 0; i < n; i++) {
      const th = ((i + c.t * 0.25) / n) * Math.PI * 2, fr = Math.sin(th) > 0;
      const x = p.x + Math.cos(th) * r, y = cy + Math.sin(th) * r * 0.35, h = bySize(c, 3, 4, 5, 7) + (fr ? 1 : -1);
      shard(L, Math.round(x), Math.round(y) + Math.floor(h / 2), bySize(c, 2, 3, 3, 4), h, 0, c.m.r, true);
      px(L, x, y - h * 0.3, c.m.g[2], true);
    }
    taper(L, p.x, p.y, p.x, cy - 1, 1, 1, c.m.r, true);
  },
};
