// Tiny pure pixel painter (no DOM) used by the placeholder art and the demo.

import type { PixelImage } from '../../contracts/art';

export type RGBA = [number, number, number, number];

export function rgba(hex: string, a = 255): RGBA {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, h.length === 8 ? parseInt(h.slice(6, 8), 16) : a];
}

export function shadeRGBA(c: RGBA, k: number): RGBA {
  return [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k), c[3]];
}

export class Pix {
  readonly data: Uint8ClampedArray;
  constructor(readonly w: number, readonly h: number) {
    this.data = new Uint8ClampedArray(w * h * 4);
  }
  static from(img: PixelImage): Pix {
    const p = new Pix(img.w, img.h);
    p.data.set(img.data);
    return p;
  }
  get(x: number, y: number): RGBA {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return [0, 0, 0, 0];
    const i = (y * this.w + x) * 4;
    return [this.data[i], this.data[i + 1], this.data[i + 2], this.data[i + 3]];
  }
  alpha(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.data[(y * this.w + x) * 4 + 3];
  }
  set(x: number, y: number, c: RGBA | string): this {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    const v = typeof c === 'string' ? rgba(c) : c;
    const i = (y * this.w + x) * 4;
    this.data[i] = v[0];
    this.data[i + 1] = v[1];
    this.data[i + 2] = v[2];
    this.data[i + 3] = v[3];
    return this;
  }
  rect(x: number, y: number, w: number, h: number, c: RGBA | string): this {
    const v = typeof c === 'string' ? rgba(c) : c;
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.set(xx, yy, v);
    return this;
  }
  /** Filled ellipse inside the box. */
  oval(x: number, y: number, w: number, h: number, c: RGBA | string): this {
    const v = typeof c === 'string' ? rgba(c) : c;
    const cx = x + w / 2, cy = y + h / 2;
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) {
        const dx = (xx + 0.5 - cx) / (w / 2), dy = (yy + 0.5 - cy) / (h / 2);
        if (dx * dx + dy * dy <= 1.05) this.set(xx, yy, v);
      }
    return this;
  }
  /** Fill with per-pixel colors from fn (null keeps the pixel). */
  each(fn: (x: number, y: number, cur: RGBA) => RGBA | string | null): this {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const c = fn(x, y, this.get(x, y));
        if (c) this.set(x, y, c);
      }
    return this;
  }
  /** Light from the upper-left: brighten pixels with an open top/left, darken open right/bottom. */
  shadeEdges(hi = 1.15, lo = 0.78): this {
    const src = new Uint8ClampedArray(this.data);
    const a = (x: number, y: number) => (x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : src[(y * this.w + x) * 4 + 3]);
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (!a(x, y)) continue;
        let k = 1;
        if (!a(x + 1, y) || !a(x, y + 1)) k = lo;
        else if (!a(x - 1, y) || !a(x, y - 1)) k = hi;
        if (k !== 1) {
          const i = (y * this.w + x) * 4;
          this.data[i] = Math.min(255, src[i] * k);
          this.data[i + 1] = Math.min(255, src[i + 1] * k);
          this.data[i + 2] = Math.min(255, src[i + 2] * k);
        }
      }
    return this;
  }
  /** 1-px outline around opaque pixels, using a dark shade of the neighbour's own hue. */
  outline(k = 0.32): this {
    const src = new Uint8ClampedArray(this.data);
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= this.w || y >= this.h ? -1 : (y * this.w + x) * 4);
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const i = at(x, y);
        if (src[i + 3]) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const j = at(x + dx, y + dy);
          if (j >= 0 && src[j + 3]) {
            this.data[i] = Math.max(14, src[j] * k);
            this.data[i + 1] = Math.max(12, src[j + 1] * k);
            this.data[i + 2] = Math.max(22, src[j + 2] * k);
            this.data[i + 3] = 255;
            break;
          }
        }
      }
    return this;
  }
  /** Mirror horizontally (new image). */
  flipped(): Pix {
    const p = new Pix(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) p.set(this.w - 1 - x, y, this.get(x, y));
    return p;
  }
  blit(src: Pix | PixelImage, dx: number, dy: number): this {
    const s = src instanceof Pix ? src : Pix.from(src);
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++) {
        const c = s.get(x, y);
        if (c[3]) this.set(dx + x, dy + y, c);
      }
    return this;
  }
  image(): PixelImage {
    return { w: this.w, h: this.h, data: this.data };
  }
}

/** Pack equal-size frames into a sheet, row-major. */
export function packSheet(frames: (Pix | PixelImage)[], cols: number): PixelImage {
  const fw = frames[0].w, fh = frames[0].h;
  const rows = Math.ceil(frames.length / cols);
  const out = new Pix(fw * cols, fh * rows);
  frames.forEach((f, i) => out.blit(f, (i % cols) * fw, Math.floor(i / cols) * fh));
  return out.image();
}

/** Deterministic per-pixel noise in [0, 1). */
export function pnoise(x: number, y: number, seed = 0): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 982451653)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
