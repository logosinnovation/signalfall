// Mutation parts E: nose, fans, coils, thrusters, tail.
import type { PartDef } from './kit';
import { botPt, bySize, sidePt, topPt } from './kit';
import { ball, chain, ln, poly, px, taper } from './prim';

export const drill_nose: PartDef = {
  id: 'drill_nose', material: 'metal', pad: [0, 0, 0.6, 0.1],
  draw(c) {
    const l = bySize(c, 4, 6, 9, 12), bh = bySize(c, 4, 5, 7, 9);
    if (c.view === 'right') {
      const p = sidePt(c, 1, 0.5, 2);
      taper(c.front, p.x, p.y, p.x + l, p.y, bh, 1, c.m.r);
      for (let i = 0; i < l; i += 2) {
        const x = p.x + i + (c.t & 1), hh = (bh * (1 - i / l)) / 2;
        px(c.front, x, p.y - Math.round(hh * 0.6), c.m.r[1]!);
        px(c.front, x + 1, p.y + Math.round(hh * 0.5), c.m.r[1]!);
      }
      px(c.front, p.x + l, p.y, c.m.g[2], true);
    } else if (c.view === 'down') {
      // seen from the front the drill is a short cone pointing at the viewer: lower-center, glowing tip, dark spiral
      const x = Math.round(c.sil.cx), y = Math.round(c.sil.y0 + c.sil.h * 0.68), r = bySize(c, 2, 3, 3, 4);
      ball(c.front, x, y, r + 1, r + 1, c.metal.d);
      ball(c.front, x, y, r, r, c.m.r);
      for (let a = 0; a < 8; a++) { const th = (a / 8) * 6.28 + (c.t & 1) * 0.4; px(c.front, x + Math.cos(th) * r, y + Math.sin(th) * r, c.m.g[1]!, true); }
      px(c.front, x, y, c.m.g[2], true); px(c.front, x - 1, y - 1, c.m.r[4]!);
    } else {
      const p = botPt(c, 0, 2);
      poly(c.back, [[p.x - 2, p.y], [p.x, p.y + 3], [p.x + 2, p.y]], c.m.r);
    }
  },
};

export const cooling_fans: PartDef = {
  id: 'cooling_fans', material: 'metal', pad: [0.15, 0, 0.15, 0],
  draw(c) {
    const r = bySize(c, 2, 3, 4, 5), ss: (-1 | 1)[] = c.view === 'right' ? [1] : [-1, 1];
    const frame = [c.metal.d[0]!, c.metal.d[1]!, c.metal.d[1]!, c.metal.d[2]!, c.metal.d[3]!];
    for (const s of ss) {
      const p = c.view === 'right'
        ? { x: Math.round(c.sil.cx), y: Math.round(c.sil.y0 + c.sil.h * 0.35) }
        : sidePt(c, s, 0.3, r - 1);
      ball(c.front, p.x, p.y, r, r, frame);
      for (let k = 0; k < 4; k++) {
        const th = (k * Math.PI) / 2 + c.t * 0.45;
        ln(c.front, p.x, p.y, p.x + Math.cos(th) * (r - 0.5), p.y + Math.sin(th) * (r - 0.5), c.metal.r[k & 1 ? 4 : 3]!);
      }
      px(c.front, p.x, p.y, c.m.g[1], true);
    }
  },
};

export const ion_coils: PartDef = {
  id: 'ion_coils', material: 'ion', pad: [0.1, 0.7, 0.1, 0],
  draw(c) {
    const h = bySize(c, 5, 7, 10, 14), us = c.view === 'right' ? [-0.6, -0.05] : [-0.6, 0.6];
    const tips: [number, number][] = [];
    for (const u of us) {
      const p = topPt(c, u, 2);
      taper(c.front, p.x, p.y, p.x, p.y - h, 3, 3, c.metal.r);
      for (let y = p.y - 1; y > p.y - h; y -= 2) ln(c.front, p.x - 1, y, p.x + 1, y, c.m.r[(y & 2) ? 3 : 2]!);
      ball(c.front, p.x, p.y - h - 1, 1, 1, c.m.r, true);
      tips.push([p.x, p.y - h - 1]);
    }
    if (c.t % 3 !== 0) {
      const a = tips[0]!, b = tips[1]!, n = 4;
      let qx = a[0], qy = a[1];
      for (let i = 1; i <= n; i++) {
        const jit = i < n ? (i % 2 ? -2 : 2) * ((c.t & 1) ? 1 : -1) : 0;
        const x = a[0] + ((b[0] - a[0]) * i) / n, y = a[1] + ((b[1] - a[1]) * i) / n + jit;
        ln(c.front, qx, qy, x, y, c.m.g[i & 1 ? 2 : 1]!, true);
        qx = x; qy = y;
      }
    }
  },
};

export const thruster_pack: PartDef = {
  id: 'thruster_pack', material: 'metal', pad: [0.5, 0.2, 0.2, 0.3],
  draw(c) {
    const s = c.sil, w = bySize(c, 3, 4, 5, 7), h = bySize(c, 4, 5, 7, 9), fl = bySize(c, 3, 4, 6, 8) + (c.t & 1) * 2;
    const block = (L: typeof c.front, x: number, y: number): void => {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(L, x + i, y + j, c.metal.r[i === 0 ? 3 : i === w - 1 ? 1 : 2]!);
    };
    if (c.view === 'right') {
      const x = s.x0 - w + 1, y = Math.round(s.y0 + s.h * 0.25);
      block(c.front, x, y);
      taper(c.front, x, y + h / 2, x - fl, y + h / 2, h * 0.6, 1, c.m.g, true);
    } else {
      const L = c.front;
      for (const sd of [-1, 1] as const) {
        const p = c.view === 'up'
          ? { x: Math.round(s.cx + sd * s.w * 0.25), y: s.y0 + Math.round(s.h * 0.55) }
          : { x: sidePt(c, sd, 0.3, -1).x + sd * Math.ceil(w / 2), y: sidePt(c, sd, 0.3, 0).y };
        block(L, p.x - Math.floor(w / 2), p.y);
        taper(L, p.x, p.y + h, p.x, p.y + h + fl, w, 1, c.m.g, true);
      }
    }
  },
};

export const tail_stinger: PartDef = {
  id: 'tail_stinger', material: 'toxic', pad: [0.55, 0.65, 0.2, 0.1],
  draw(c) {
    const l = bySize(c, 6, 9, 13, 18), s = c.sil, sw = (c.t & 1) ? 1 : 0;
    const a = c.view === 'right' ? { x: s.x0 + 1, y: Math.round(s.y0 + s.h * 0.65) } : botPt(c, 0, 3);
    const L = c.view === 'up' ? c.front : c.back, dir = c.view === 'right' ? -1 : 1;
    const pts: [number, number][] = [[a.x, a.y], [a.x + dir * l * 0.5, a.y + 1], [a.x + dir * l * 0.8, a.y - l * 0.4], [a.x + dir * l * 0.45 + sw, a.y - l * 0.95]];
    chain(L, pts, [3, 3, 2, 2], c.m.r);
    const t = pts[3]!;
    poly(L, [[t[0] - 1, t[1]], [t[0] + dir * 3, t[1] - 4], [t[0] + 2, t[1] + 1]], c.m.r);
    px(L, t[0] + dir * 2, t[1] - 3, c.m.g[2], true);
  },
};
