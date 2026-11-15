// Mutation parts D: limbs and side-mounted gear.
import type { PartDef } from './kit';
import { bySize, sidePt } from './kit';
import { ball, chain, ln, poly, px, taper } from './prim';

export const extra_legs: PartDef = {
  id: 'extra_legs', material: 'metal', pad: [0.55, 0.1, 0.55, 0],
  draw(c) {
    const pairs = bySize(c, 1, 2, 2, 3), len = bySize(c, 5, 7, 10, 14), gy = c.sil.y1;
    for (let i = 0; i < pairs; i++) {
      for (const s of (c.view === 'right' ? [1] : [-1, 1]) as (-1 | 1)[]) {
        const hip = c.view === 'right'
          ? { x: c.sil.x0 + 2 + (i * (c.sil.w - 5)) / Math.max(1, pairs), y: gy - 3 }
          : sidePt(c, s, 0.6 + i * 0.12, 3);
        const sp = c.view === 'right' ? (i % 2 ? 1 : -1) : s, k = len * (1 - i * 0.18);
        const knee: [number, number] = [hip.x + sp * k * 0.55, hip.y - k * 0.35];
        const foot: [number, number] = [hip.x + sp * k * 0.85, gy];
        chain(c.back, [[hip.x, hip.y], knee, foot], [3, 2, 1], c.metal.r);
        px(c.back, knee[0], knee[1], c.metal.r[4]!);
        px(c.back, foot[0], gy, c.metal.d[0]!);
      }
    }
  },
};

export const wings: PartDef = {
  id: 'wings', material: 'ion', pad: [0.75, 0.75, 0.75, 0],
  draw(c) {
    const span = bySize(c, 6, 9, 13, 19), flap = Math.sin((c.t * Math.PI) / 2);
    const ss: (-1 | 1)[] = c.view === 'right' ? [-1, -1] : [-1, 1];
    ss.forEach((s, i) => {
      const L = c.view === 'up' ? c.front : c.view === 'right' && i === 0 ? c.front : c.back;
      const r = sidePt(c, c.view === 'right' ? -1 : s, 0.28, 0), off = c.view === 'right' && i === 1 ? 2 : 0;
      const rx = r.x + off, ry = r.y - off, lift = span * (0.62 + flap * 0.18);
      const tip: [number, number] = [rx + s * span * 0.95, ry - lift];
      const b: [number, number] = [rx + s * span * 0.8, ry + span * 0.05];
      const m: [number, number] = [rx + s * span * 0.45, ry + span * 0.3];
      const t2: [number, number] = [rx + s * 2, ry + span * 0.25];
      poly(L, [[rx, ry], tip, b, m, t2], c.m.r);
      ln(L, rx, ry, tip[0], tip[1], c.m.r[4]!);
      ln(L, rx, ry, b[0], b[1], c.m.r[3]!);
      ln(L, rx, ry, m[0], m[1], c.m.r[1]!);
      px(L, tip[0], tip[1], c.m.g[2], true);
    });
  },
};

export const tank_treads: PartDef = {
  id: 'tank_treads', material: 'metal', pad: [0.12, 0, 0.12, 0],
  draw(c) {
    const s = c.sil, th = Math.max(2, Math.min(bySize(c, 3, 4, 5, 6), Math.round(s.h * 0.28))), y0 = s.y1 - th + 1;
    const wd = Math.round(s.w * (c.size < 2 ? 0.2 : 0.3));
    const blocks: [number, number][] = c.view === 'right' ? [[s.x0 - 1, s.x1 + 1]] : [[s.x0 - 1, s.x0 + wd], [s.x1 - wd, s.x1 + 1]];
    for (const [a, b] of blocks) {
      for (let y = y0; y <= s.y1; y++) {
        for (let x = a; x <= b; x++) px(c.front, x, y, c.metal.d[y === y0 ? 3 : y === s.y1 ? 0 : 1]!);
      }
      for (let x = a + 1; x < b; x++) if (((x + c.t * 2) & 3) === 0) px(c.front, x, y0 + 1, c.metal.d[2]!);
      const r = Math.max(1, (th - 1) / 2);
      for (const x of [a + r + 1, b - r - 1, (a + b) / 2]) ball(c.front, Math.round(x), y0 + th / 2, r, r, c.metal.r);
    }
  },
};

export const fins: PartDef = {
  id: 'fins', material: 'crystal', pad: [0.35, 0.5, 0.35, 0],
  draw(c) {
    const h = bySize(c, 4, 6, 9, 13), L = c.view === 'down' ? c.back : c.front;
    const top = c.sil.top(Math.round(c.sil.cx)), cx = c.view === 'right' ? c.sil.cx - c.sil.w * 0.15 : c.sil.cx;
    const w = bySize(c, 2, 3, 4, 6), sw = c.view === 'right' ? -1 : 0;
    poly(L, [[cx - w, top + 2], [cx + sw * h * 0.6, top - h], [cx + w * 0.4, top + 1]], c.m.r);
    ln(L, cx - w + 1, top + 1, cx + sw * h * 0.5, top - h + 1, c.m.r[4]!);
    if (c.view !== 'right') {
      for (const s of [-1, 1] as const) {
        const p = sidePt(c, s, 0.45, 0);
        poly(c.back, [[p.x, p.y - 1], [p.x + s * h * 0.7, p.y - h * 0.2], [p.x + s * h * 0.55, p.y + h * 0.45], [p.x, p.y + 2]], c.m.r);
        ln(c.back, p.x, p.y, p.x + s * h * 0.6, p.y + 1, c.m.r[1]!);
      }
    }
  },
};

export const saw_blades: PartDef = {
  id: 'saw_blades', material: 'metal', pad: [0.4, 0, 0.4, 0],
  draw(c) {
    const r = bySize(c, 3, 4, 5, 7);
    const spots = c.view === 'right'
      ? [{ x: c.sil.cx - c.sil.w * 0.1, y: c.sil.y0 + c.sil.h * 0.5, s: 1 }]
      : ([-1, 1] as const).map((s) => ({ ...sidePt(c, s, 0.5, 0), s }));
    for (const p of spots) {
      const cx = c.view === 'right' ? p.x : p.x + p.s * (r - 1), cy = p.y;
      for (let a = 0; a < 8; a++) {
        const th = ((a + (c.t & 1) * 0.5) / 8) * Math.PI * 2;
        ln(c.front, cx, cy, cx + Math.cos(th) * (r + 1), cy + Math.sin(th) * (r + 1), c.metal.r[a & 1 ? 4 : 3]!);
      }
      ball(c.front, cx, cy, r - 1, r - 1, c.metal.r);
      px(c.front, cx, cy, c.m.g[1], true);
    }
  },
};

export const claws: PartDef = {
  id: 'claws', material: 'rust', pad: [0.3, 0.1, 0.55, 0.25],
  draw(c) {
    const l = bySize(c, 4, 6, 9, 12), open = (c.t & 1) ? 1 : 0, rt = c.view === 'right';
    const arms = rt ? [{ s: 1 as const, p: sidePt(c, 1, 0.5, 1) }] : ([-1, 1] as const).map((s) => ({ s, p: sidePt(c, s, 0.5, 1) }));
    for (const { s, p } of arms) {
      const e: [number, number] = rt ? [p.x + l * 0.7, p.y + 1] : [p.x + s * l * 0.55, p.y + l * 0.35];
      const t: [number, number] = rt ? [e[0] + l * 0.5, e[1] + 1] : [e[0] + s * l * 0.15, e[1] + l * 0.55];
      chain(c.front, [[p.x, p.y], e, t], [3, 3, 2], c.m.r);
      for (const k of [-1, 1]) {
        const o = k * (1 + open);
        taper(c.front, t[0], t[1], t[0] + (rt ? l * 0.45 : o), t[1] + (rt ? o : l * 0.4), 2, 1, c.m.r);
      }
    }
  },
};
