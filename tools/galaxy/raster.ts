// Tiny anti-aliased RGBA rasterizer + 5x7 pixel font for the galaxy preview. No dependencies.

export type RGB = [number, number, number];

export function hex(c: string): RGB {
  const v = parseInt(c.replace('#', ''), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

// prettier-ignore
const GLYPHS: Record<string, string> = {
  A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110',
  C: '01110 10001 10000 10000 10000 10001 01110', D: '11110 10001 10001 10001 10001 10001 11110',
  E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000',
  G: '01110 10001 10000 10111 10001 10001 01111', H: '10001 10001 10001 11111 10001 10001 10001',
  I: '01110 00100 00100 00100 00100 00100 01110', J: '00111 00010 00010 00010 00010 10010 01100',
  K: '10001 10010 10100 11000 10100 10010 10001', L: '10000 10000 10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 11001 10101 10011 10001 10001 10001',
  O: '01110 10001 10001 10001 10001 10001 01110', P: '11110 10001 10001 11110 10000 10000 10000',
  Q: '01110 10001 10001 10001 10101 10010 01101', R: '11110 10001 10001 11110 10100 10010 10001',
  S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100',
  U: '10001 10001 10001 10001 10001 10001 01110', V: '10001 10001 10001 10001 10001 01010 00100',
  W: '10001 10001 10001 10101 10101 10101 01010', X: '10001 10001 01010 00100 01010 10001 10001',
  Y: '10001 10001 01010 00100 00100 00100 00100', Z: '11111 00001 00010 00100 01000 10000 11111',
  '0': '01110 10001 10011 10101 11001 10001 01110', '1': '00100 01100 00100 00100 00100 00100 01110',
  '2': '01110 10001 00001 00010 00100 01000 11111', '3': '11110 00001 00001 01110 00001 00001 11110',
  '4': '00010 00110 01010 10010 11111 00010 00010', '5': '11111 10000 11110 00001 00001 10001 01110',
  '6': '00110 01000 10000 11110 10001 10001 01110', '7': '11111 00001 00010 00100 01000 01000 01000',
  '8': '01110 10001 10001 01110 10001 10001 01110', '9': '01110 10001 10001 01111 00001 00010 01100',
  '-': '00000 00000 00000 11111 00000 00000 00000', '.': '00000 00000 00000 00000 00000 01100 01100',
  ':': '00000 01100 01100 00000 01100 01100 00000', "'": '00100 00100 01000 00000 00000 00000 00000',
  '/': '00001 00010 00010 00100 01000 01000 10000', '(': '00010 00100 01000 01000 01000 00100 00010',
  ')': '01000 00100 00010 00010 00010 00100 01000', '+': '00000 00100 00100 11111 00100 00100 00000',
  '=': '00000 00000 11111 00000 11111 00000 00000', ',': '00000 00000 00000 00000 01100 00100 01000',
  ' ': '00000 00000 00000 00000 00000 00000 00000',
};

export class Canvas {
  readonly data: Uint8ClampedArray;
  constructor(readonly w: number, readonly h: number) {
    this.data = new Uint8ClampedArray(w * h * 4);
  }

  private blend(x: number, y: number, c: RGB, a: number): void {
    if (a <= 0 || x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    const d = this.data;
    const ia = d[i + 3]! / 255;
    const oa = a + ia * (1 - a);
    if (oa <= 0) return;
    d[i] = (c[0] * a + d[i]! * ia * (1 - a)) / oa;
    d[i + 1] = (c[1] * a + d[i + 1]! * ia * (1 - a)) / oa;
    d[i + 2] = (c[2] * a + d[i + 2]! * ia * (1 - a)) / oa;
    d[i + 3] = oa * 255;
  }

  fillAll(fn: (x: number, y: number) => RGB): void {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const c = fn(x, y);
        const i = (y * this.w + x) * 4;
        this.data[i] = c[0];
        this.data[i + 1] = c[1];
        this.data[i + 2] = c[2];
        this.data[i + 3] = 255;
      }
  }

  disc(cx: number, cy: number, r: number, c: RGB, alpha = 1): void {
    const x0 = Math.floor(cx - r - 1), x1 = Math.ceil(cx + r + 1);
    const y0 = Math.floor(cy - r - 1), y1 = Math.ceil(cy + r + 1);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        this.blend(x, y, c, Math.min(1, Math.max(0, r - d + 0.5)) * alpha);
      }
  }

  /** Soft radial glow (alpha falls off to 0 at radius r). */
  glow(cx: number, cy: number, r: number, c: RGB, alpha: number): void {
    const x0 = Math.floor(cx - r), x1 = Math.ceil(cx + r);
    const y0 = Math.floor(cy - r), y1 = Math.ceil(cy + r);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const t = 1 - Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r;
        if (t > 0) this.blend(x, y, c, t * t * alpha);
      }
  }

  ring(cx: number, cy: number, r: number, width: number, c: RGB, alpha = 1): void {
    const o = r + width / 2 + 1;
    for (let y = Math.floor(cy - o); y <= Math.ceil(cy + o); y++)
      for (let x = Math.floor(cx - o); x <= Math.ceil(cx + o); x++) {
        const d = Math.abs(Math.hypot(x + 0.5 - cx, y + 0.5 - cy) - r);
        this.blend(x, y, c, Math.min(1, Math.max(0, width / 2 - d + 0.5)) * alpha);
      }
  }

  line(x0: number, y0: number, x1: number, y1: number, width: number, c: RGB, alpha = 1, dash?: [number, number]): void {
    const dx = x1 - x0, dy = y1 - y0;
    const len2 = dx * dx + dy * dy;
    const len = Math.sqrt(len2) || 1;
    const pad = width / 2 + 1;
    const bx0 = Math.floor(Math.min(x0, x1) - pad), bx1 = Math.ceil(Math.max(x0, x1) + pad);
    const by0 = Math.floor(Math.min(y0, y1) - pad), by1 = Math.ceil(Math.max(y0, y1) + pad);
    for (let y = by0; y <= by1; y++)
      for (let x = bx0; x <= bx1; x++) {
        const px = x + 0.5, py = y + 0.5;
        let t = len2 === 0 ? 0 : ((px - x0) * dx + (py - y0) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(px - (x0 + dx * t), py - (y0 + dy * t));
        let a = Math.min(1, Math.max(0, width / 2 - d + 0.5));
        if (dash) {
          const s = (t * len) % (dash[0] + dash[1]);
          if (s > dash[0]) a = 0;
        }
        this.blend(x, y, c, a * alpha);
      }
  }

  /** Filled ellipse region (centre cx,cy radii rx,ry), soft 1px edge. */
  ellipseFill(cx: number, cy: number, rx: number, ry: number, c: RGB, alpha: number): void {
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++)
      for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
        const d = this.ellipseDist(x + 0.5 - cx, y + 0.5 - cy, rx, ry);
        this.blend(x, y, c, Math.min(1, Math.max(0, 0.5 - d)) * alpha);
      }
  }

  ellipseStroke(cx: number, cy: number, rx: number, ry: number, width: number, c: RGB, alpha: number, dash?: [number, number]): void {
    for (let y = Math.floor(cy - ry - width - 1); y <= Math.ceil(cy + ry + width + 1); y++)
      for (let x = Math.floor(cx - rx - width - 1); x <= Math.ceil(cx + rx + width + 1); x++) {
        const dxp = x + 0.5 - cx, dyp = y + 0.5 - cy;
        const d = Math.abs(this.ellipseDist(dxp, dyp, rx, ry));
        let a = Math.min(1, Math.max(0, width / 2 - d + 0.5));
        if (a <= 0) continue;
        if (dash) {
          const ang = Math.atan2(dyp / ry, dxp / rx) + Math.PI;
          const s = ang * Math.max(rx, ry);
          if (s % (dash[0] + dash[1]) > dash[0]) a = 0;
        }
        this.blend(x, y, c, a * alpha);
      }
  }

  /** First-order signed distance (px) from an ellipse boundary: negative inside. */
  private ellipseDist(x: number, y: number, rx: number, ry: number): number {
    const nx = x / rx, ny = y / ry;
    const f = Math.sqrt(nx * nx + ny * ny);
    if (f === 0) return -Math.min(rx, ry);
    const gx = x / (rx * rx), gy = y / (ry * ry);
    const g = Math.sqrt(gx * gx + gy * gy) / f;
    return (f - 1) / g;
  }

  textWidth(s: string, scale: number): number {
    return s.length * 6 * scale - scale;
  }

  text(s: string, x: number, y: number, scale: number, c: RGB, outline: RGB | null = [8, 10, 24], alpha = 1): void {
    const draw = (ox: number, oy: number, col: RGB): void => {
      let cx = x + ox;
      for (const chRaw of s.toUpperCase()) {
        const g = GLYPHS[chRaw] ?? GLYPHS['-']!;
        const rows = g.split(' ');
        for (let ry = 0; ry < 7; ry++)
          for (let rx = 0; rx < 5; rx++)
            if (rows[ry]![rx] === '1')
              for (let sy = 0; sy < scale; sy++)
                for (let sx = 0; sx < scale; sx++) this.blend(Math.round(cx + rx * scale + sx), Math.round(y + oy + ry * scale + sy), col, alpha);
        cx += 6 * scale;
      }
    };
    if (outline) for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const) draw(ox * (scale > 1 ? 1 : 1), oy, outline);
    draw(0, 0, c);
  }

  centeredText(s: string, cx: number, y: number, scale: number, c: RGB, outline: RGB | null = [8, 10, 24], alpha = 1): void {
    this.text(s, cx - this.textWidth(s, scale) / 2, y, scale, c, outline, alpha);
  }

  diamond(cx: number, cy: number, r: number, c: RGB, alpha = 1): void {
    for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++)
      for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
        const d = Math.abs(x + 0.5 - cx) + Math.abs(y + 0.5 - cy);
        this.blend(x, y, c, Math.min(1, Math.max(0, r - d + 0.5)) * alpha);
      }
  }
}
