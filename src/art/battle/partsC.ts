// Mutation parts C: body coverings, growths and surface effects.
import type { PartCtx, PartDef } from './kit';
import { botPt, bySize, sidePt, topPt } from './kit';
import { ball, chain, ln, poly, px, pxUnder, rear, taper, topRow } from './prim';

const facePt = (c: PartCtx): { x: number; y: number } =>
  c.view === 'right' ? { x: c.sil.x1 - Math.round(c.sil.w * 0.25), y: Math.round(c.sil.y0 + c.sil.h * 0.35) } : { x: Math.round(c.sil.cx), y: Math.round(c.sil.y0 + c.sil.h * 0.38) };

export const armor_plates: PartDef = {
  id: 'armor_plates', material: 'metal', pad: [0.18, 0.15, 0.18, 0],
  draw(c) {
    const L = c.front, o = bySize(c, 2, 3, 4, 5), t = bySize(c, 2, 3, 3, 4);
    const ss: (-1 | 1)[] = c.view === 'right' ? [-1] : [-1, 1];
    for (const s of ss) {
      const p = sidePt(c, s, 0.18, 0);
      poly(L, [[p.x, p.y - 1], [p.x + s * o, p.y + 1], [p.x + s * (o - 1), p.y + t + 2], [p.x - s, p.y + t + 3]], c.m.r);
      const q = sidePt(c, s, 0.5, 0);
      poly(L, [[q.x, q.y], [q.x + s * (o - 1), q.y + 1], [q.x + s * (o - 2), q.y + t + 1], [q.x, q.y + t + 1]], c.m.r);
    }
    for (const u of c.view === 'right' ? [-0.4, 0.2] : [-0.4, 0.4]) {
      const p = topPt(c, u, 0);
      poly(L, [[p.x - 2, p.y + 3], [p.x - 1, p.y - 1], [p.x + 2, p.y - 1], [p.x + 3, p.y + 3]], c.m.r);
    }
  },
};

export const shell: PartDef = {
  id: 'shell', material: 'rust', pad: [0.2, 0.3, 0.2, 0],
  draw(c) {
    const s = c.sil;
    const sm = c.size < 2, cx = c.view === 'right' ? s.cx - s.w * (sm ? 0.18 : 0.12) : s.cx;
    // small chassis: a lighter dome carried high and behind so the body stays readable
    const rx = s.w * (sm ? 0.5 : 0.58), ry = s.h * (sm ? (c.view === 'up' ? 0.4 : 0.42) : 0.62), cy = s.y0 + ry * (sm ? 0.55 : 0.75);
    const L = c.view === 'up' && c.size >= 2 ? c.front : c.back;
    ball(L, cx, cy, rx, ry, c.m.r);
    for (const k of [-0.5, 0, 0.5]) ln(L, cx + k * rx, cy - ry * 0.85 * (1 - Math.abs(k) * 0.4), cx + k * rx * 1.15, cy + ry * 0.6, c.m.r[1]!);
    ln(L, cx - rx * 0.6, cy - ry * 0.55, cx - rx * 0.2, cy - ry * 0.85, c.m.r[4]!);
  },
};

export const magma_cracks: PartDef = {
  id: 'magma_cracks', material: 'ember', pad: [0, 0, 0, 0],
  draw(c) {
    const s = c.sil, n = bySize(c, 2, 3, 4, 5);
    for (let i = 0; i < n; i++) {
      let x = s.x0 + 2 + c.rng.next() * (s.w - 4), y = s.y0 + s.h * (0.1 + c.rng.next() * 0.25);
      const len = Math.round(s.h * (0.35 + c.rng.next() * 0.3));
      for (let k = 0; k < len; k++) {
        px(c.decal, x, y, c.m.g[k % 5 === (c.t & 3) ? 2 : 1]!, true);
        y += 1; x += c.rng.next() < 0.45 ? (c.rng.next() < 0.5 ? -1 : 1) : 0;
      }
    }
  },
};

export const frost_crust: PartDef = {
  id: 'frost_crust', material: 'frost', pad: [0.1, 0.25, 0.1, 0.3],
  draw(c) {
    const L = c.front, n = bySize(c, 3, 4, 5, 7), h = bySize(c, 2, 3, 4, 5);
    for (const { p, u } of topRow(c, n, 0)) {
      const w = 2 + (c.rng.next() * 2 | 0);
      poly(L, [[p.x - w, p.y + 2], [p.x - 1, p.y - h], [p.x + 1, p.y - h + 1], [p.x + w, p.y + 2]], c.m.r);
      void u;
    }
    for (let i = 0; i < n; i++) {
      const p = botPt(c, -0.7 + (1.4 * i) / Math.max(1, n - 1), 1), l = 2 + (c.rng.next() * h | 0) + 1;
      taper(c.back, p.x, p.y, p.x, p.y + l, 2, 1, c.m.r);
    }
    for (let i = 0; i < n * 3; i++) pxUnder(c.decal, c.sil.x0 + c.rng.next() * c.sil.w, c.sil.y0 + c.rng.next() * c.sil.h * 0.5, c.m.r[4]!);
  },
};

export const coral_growth: PartDef = {
  id: 'coral_growth', material: 'coral', pad: [0.2, 0.55, 0.2, 0],
  draw(c) {
    const L = rear(c), len = bySize(c, 4, 6, 8, 11);
    const grow = (x: number, y: number, ang: number, l: number, d: number): void => {
      const x1 = x + Math.cos(ang) * l, y1 = y + Math.sin(ang) * l;
      taper(L, x, y, x1, y1, d ? 2 : 3, d ? 1 : 2, c.m.r);
      if (d < 2) { grow(x1, y1, ang - 0.6, l * 0.65, d + 1); grow(x1, y1, ang + 0.6, l * 0.65, d + 1); }
      else px(L, x1, y1 - 1, c.m.r[4]!);
    };
    for (const { p, u } of topRow(c, 3)) grow(p.x, p.y + 1, -Math.PI / 2 + u * 0.5, len * (0.8 + c.rng.next() * 0.4), 0);
  },
};

export const spore_pods: PartDef = {
  id: 'spore_pods', material: 'bio', pad: [0.2, 0.6, 0.2, 0],
  draw(c) {
    const L = rear(c), r = bySize(c, 1, 2, 2, 3), len = bySize(c, 4, 6, 8, 10);
    for (const { p, u, k } of topRow(c, 3)) {
      const sway = ((c.t + (k * 4 | 0)) & 1) ? 1 : 0, x1 = p.x + Math.round(u * 3) + sway, y1 = p.y - len * (0.7 + k * 0.3);
      chain(L, [[p.x, p.y + 1], [p.x + u * 2, (p.y + y1) / 2], [x1, y1]], [2, 1, 1], c.m.r);
      ball(L, x1, y1 - r, r, r, c.m.r);
      px(L, x1 - 1 + (r > 1 ? 1 : 0), y1 - r, c.m.g[2], true);
    }
  },
};

export const eye_cluster: PartDef = {
  id: 'eye_cluster', material: 'toxic', pad: [0, 0, 0, 0],
  draw(c) {
    const f = facePt(c), L = c.front, r = bySize(c, 0, 1, 1, 2), n = bySize(c, 3, 3, 4, 5);
    const spots: [number, number][] = [[0, 0], [-2 - r, 1], [2 + r, 1], [-1, -2 - r], [1 + r, -2 - r]];
    if (c.view === 'up') spots.length = 2;
    spots.slice(0, n).forEach(([dx, dy], i) => {
      if (i === 2 && (c.t % 6) === 5) return;
      const x = f.x + dx - (c.view === 'right' ? 1 : 0), y = f.y + dy;
      px(L, x, y + r + 1, c.metal.d[0]!);
      for (let a = 0; a <= r; a++) for (let b = 0; b <= r; b++) px(L, x + a, y + b, c.m.g[a === 0 && b === 0 ? 2 : 1]!, true);
      px(L, x - 1, y, c.metal.d[0]!);
    });
  },
};

export const tendrils: PartDef = {
  id: 'tendrils', material: 'ion', pad: [0.15, 0, 0.15, 0.55],
  draw(c) {
    const n = bySize(c, 3, 4, 5, 6), len = bySize(c, 4, 6, 9, 12);
    for (let i = 0; i < n; i++) {
      const u = -0.7 + (1.4 * i) / Math.max(1, n - 1), p = botPt(c, u, 2), ph = c.t * 0.9 + i * 1.3;
      const pts: [number, number][] = [[p.x, p.y]];
      for (let k = 1; k <= 3; k++) pts.push([p.x + Math.sin(ph + k) * k * 0.9, p.y + (len * k) / 3]);
      chain(c.back, pts, [2, 2, 1, 1], c.m.r);
      const e = pts[3]!;
      px(c.back, e[0], e[1] + 1, c.m.g[(i + c.t) % 3]!, true);
    }
  },
};
