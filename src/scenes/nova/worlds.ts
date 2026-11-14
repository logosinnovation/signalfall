// Procedural pictures of the outer worlds, shared by the Observatory telescope (Nova) and the briefing projector
// (Station X). Pure pixel painting (PixelImage), deterministic (hash2), no DOM.

import { hash2, type Co, type Modal, type UI } from '@/engine';
import type { ArtLibrary, PixelImage } from '@/contracts/art';

export type WorldKind = 'earthlike' | 'ocean' | 'ice' | 'magma' | 'gas' | 'robot' | 'halcyon' | 'quiet' | 'earth';

function img(w: number, h: number): PixelImage {
  return { w, h, data: new Uint8ClampedArray(w * h * 4) };
}

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function put(o: PixelImage, x: number, y: number, c: [number, number, number], a = 255): void {
  if (x < 0 || y < 0 || x >= o.w || y >= o.h) return;
  const i = (y * o.w + x) * 4;
  if (a >= 255) {
    o.data[i] = c[0];
    o.data[i + 1] = c[1];
    o.data[i + 2] = c[2];
    o.data[i + 3] = 255;
    return;
  }
  const k = a / 255;
  o.data[i] = o.data[i] * (1 - k) + c[0] * k;
  o.data[i + 1] = o.data[i + 1] * (1 - k) + c[1] * k;
  o.data[i + 2] = o.data[i + 2] * (1 - k) + c[2] * k;
  o.data[i + 3] = Math.max(o.data[i + 3], a);
}

function vnoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed), c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x: number, y: number, seed: number): number {
  return vnoise(x, y, seed) * 0.55 + vnoise(x * 2.1, y * 2.1, seed + 7) * 0.3 + vnoise(x * 4.3, y * 4.3, seed + 13) * 0.15;
}

interface Palette {
  low: string;
  mid: string;
  high: string;
  top?: string;
  glow?: string;
  atmo?: string;
}

const PAL: Record<WorldKind, Palette> = {
  earthlike: { low: '#1d4f9a', mid: '#3d8b3a', high: '#9bbf5a', top: '#f2f5fb', atmo: '#8fd3ff' },
  earth: { low: '#1d4f9a', mid: '#3d8b3a', high: '#c9a36a', top: '#f2f5fb', atmo: '#8fd3ff' },
  halcyon: { low: '#2a6fb5', mid: '#5fb34a', high: '#d6c27a', top: '#f2f5fb', atmo: '#a8f0ff' },
  ocean: { low: '#0d2f6b', mid: '#1f63b5', high: '#3fa6e0', top: '#e8f6ff', atmo: '#7fd8ff' },
  ice: { low: '#8fb8d6', mid: '#c8e4f2', high: '#eef8ff', top: '#ffffff', atmo: '#d8f4ff' },
  magma: { low: '#1a0d0d', mid: '#3a1a14', high: '#5a2a1c', glow: '#ff7a1a' },
  gas: { low: '#8a5a2e', mid: '#c98a4a', high: '#ecc890', top: '#fff0d0' },
  robot: { low: '#3a3f52', mid: '#5b6378', high: '#8a93a8', glow: '#6fe6ff' },
  quiet: { low: '#120a1c', mid: '#24163a', high: '#3a2456', glow: '#ff4fd8' },
};

/** A shaded pixel planet of diameter d (light from the upper left). */
export function paintPlanet(kind: WorldKind, d: number, seed = 1): PixelImage {
  const o = img(d, d);
  const pal = PAL[kind];
  const low = hex(pal.low), mid = hex(pal.mid), high = hex(pal.high);
  const top = pal.top ? hex(pal.top) : high;
  const glow = pal.glow ? hex(pal.glow) : null;
  const atmo = pal.atmo ? hex(pal.atmo) : null;
  const r = d / 2 - 1;
  const L = [-0.55, -0.5, 0.67];
  for (let y = 0; y < d; y++)
    for (let x = 0; x < d; x++) {
      const nx = (x + 0.5 - d / 2) / r, ny = (y + 0.5 - d / 2) / r;
      const rr = nx * nx + ny * ny;
      if (rr > 1) continue;
      const nz = Math.sqrt(1 - rr);
      let light = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
      light = Math.round((light * 0.9 + 0.1) * 4) / 4; // 5 bands: pixel-art shading
      const u = (nx / (nz + 0.6)) * 2.2 + seed * 3.1, v = (ny / (nz + 0.6)) * 2.2;
      let base: [number, number, number];
      let emissive = false;
      const n = fbm(u * 1.4, v * 1.4, seed);
      switch (kind) {
        case 'gas': {
          const band = Math.sin(ny * 11 + fbm(u, v * 0.3, seed) * 3.2);
          base = band > 0.45 ? top : band > -0.1 ? high : band > -0.6 ? mid : low;
          if (Math.hypot(nx - 0.25, ny - 0.3) < 0.13) base = hex('#d0603a');
          break;
        }
        case 'magma': {
          const crack = Math.abs(fbm(u * 2, v * 2, seed) - 0.5);
          if (crack < 0.035) {
            base = glow!;
            emissive = true;
          } else base = n > 0.55 ? high : n > 0.42 ? mid : low;
          break;
        }
        case 'robot': {
          base = n > 0.55 ? high : n > 0.4 ? mid : low;
          const gx = Math.floor(u * 8), gy = Math.floor(v * 8);
          if (hash2(gx, gy, seed + 3) > 0.84 && (x + y) % 3 === 0) {
            base = glow!;
            emissive = true;
          }
          break;
        }
        case 'quiet': {
          base = n > 0.6 ? high : n > 0.45 ? mid : low;
          if (Math.abs(n - 0.5) < 0.01) {
            base = glow!;
            emissive = true;
          }
          break;
        }
        case 'ice': {
          base = n > 0.62 ? top : n > 0.48 ? high : n > 0.36 ? mid : low;
          if (Math.abs(fbm(u * 3, v * 3, seed + 4) - 0.5) < 0.02) base = hex('#6f9fc0');
          break;
        }
        case 'ocean': {
          base = n > 0.68 ? hex('#3d8b3a') : n > 0.5 ? high : n > 0.35 ? mid : low;
          break;
        }
        default: {
          base = n > 0.62 ? high : n > 0.5 ? mid : low;
          if (Math.abs(ny) > 0.86) base = top;
        }
      }
      // clouds for living worlds
      if ((kind === 'earthlike' || kind === 'ocean' || kind === 'halcyon' || kind === 'earth') && fbm(u * 2.4 + 9, v * 3.2, seed + 21) > 0.64) base = top;
      const k = emissive ? 1 : light;
      put(o, x, y, [base[0] * k, base[1] * k, base[2] * k]);
      if (atmo && rr > 0.86) put(o, x, y, atmo, Math.round(120 * light + 40));
    }
  return o;
}

/** Copy src into dst at (x, y), skipping transparent pixels. */
export function blit(dst: PixelImage, src: PixelImage, x0: number, y0: number, sx = 0, sy = 0, sw = src.w, sh = src.h): void {
  for (let y = 0; y < sh; y++)
    for (let x = 0; x < sw; x++) {
      const si = ((sy + y) * src.w + sx + x) * 4;
      const a = src.data[si + 3];
      if (!a) continue;
      put(dst, x0 + x, y0 + y, [src.data[si], src.data[si + 1], src.data[si + 2]], a);
    }
}

function stars(o: PixelImage, seed: number, density = 0.012): void {
  for (let y = 0; y < o.h; y++)
    for (let x = 0; x < o.w; x++) {
      const h = hash2(x, y, seed);
      if (h < density) {
        const b = 120 + Math.round(hash2(y, x, seed + 1) * 135);
        put(o, x, y, [b, b, Math.min(255, b + 20)]);
      }
    }
}

function ring(o: PixelImage, cx: number, cy: number, rx: number, ry: number, col: string, front: boolean): void {
  const c = hex(col);
  for (let t = 0; t < 720; t++) {
    const a = (t / 720) * Math.PI * 2;
    const s = Math.sin(a);
    if (front !== s > 0) continue;
    for (let w = 0; w < 3; w++) put(o, Math.round(cx + Math.cos(a) * (rx + w)), Math.round(cy + s * (ry + w * 0.35)), c, w === 1 ? 255 : 170);
  }
}

/** A world framed on a dark backdrop (projector slide or telescope). */
export function worldPicture(kind: WorldKind, w: number, h: number, art?: ArtLibrary | null, seed = 3): PixelImage {
  const o = img(w, h);
  const bg = hex(kind === 'quiet' ? '#08040e' : '#05070f');
  for (let i = 0; i < w * h; i++) {
    o.data[i * 4] = bg[0];
    o.data[i * 4 + 1] = bg[1];
    o.data[i * 4 + 2] = bg[2];
    o.data[i * 4 + 3] = 255;
  }
  stars(o, seed + 40);
  const d = Math.round(Math.min(w, h) * 0.62) | 1;
  const cx = Math.round(w / 2), cy = Math.round(h / 2);
  let planet: PixelImage | null = null;
  if (kind === 'halcyon' && art) {
    try {
      const sp = art.sprite('sky_halcyon');
      if (sp) planet = scaleNearest(sp.image, d / Math.max(sp.image.w, sp.image.h));
    } catch {
      planet = null;
    }
  }
  if (!planet) planet = paintPlanet(kind, d, seed);
  if (kind === 'gas') ring(o, cx, cy, d * 0.78, d * 0.18, '#d6c27a', false);
  blit(o, planet, cx - Math.floor(planet.w / 2), cy - Math.floor(planet.h / 2));
  if (kind === 'gas') ring(o, cx, cy, d * 0.78, d * 0.18, '#ecd8a0', true);
  if (kind === 'robot') {
    // a tiny terraforming platform in orbit
    for (let i = 0; i < 6; i++) put(o, cx + Math.round(d * 0.62) + i, cy - Math.round(d * 0.4), hex('#a9b4c9'));
    put(o, cx + Math.round(d * 0.62) + 2, cy - Math.round(d * 0.4) - 1, hex('#6fe6ff'));
  }
  return o;
}

export function scaleNearest(src: PixelImage, s: number): PixelImage {
  const w = Math.max(1, Math.round(src.w * s)), h = Math.max(1, Math.round(src.h * s));
  const o = img(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const si = (Math.min(src.h - 1, Math.floor(y / s)) * src.w + Math.min(src.w - 1, Math.floor(x / s))) * 4;
      const di = (y * w + x) * 4;
      o.data[di] = src.data[si];
      o.data[di + 1] = src.data[si + 1];
      o.data[di + 2] = src.data[si + 2];
      o.data[di + 3] = src.data[si + 3];
    }
  return o;
}

/** Projector slide: picture + display chrome (frame, corner ticks, scanlines, status pips). */
export function slide(kind: WorldKind | 'static' | 'network' | 'ship' | 'blank', w: number, h: number, art?: ArtLibrary | null, frame = 0): PixelImage {
  let o: PixelImage;
  if (kind === 'static' || kind === 'blank') {
    o = img(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const v = kind === 'blank' ? 18 : Math.round(hash2(x, y + frame * 977, 5) * 200 * (hash2(0, y + frame * 31, 9) > 0.85 ? 1.2 : 0.7));
        put(o, x, y, kind === 'blank' ? [10, 14, 28] : [v * 0.85, v * 0.8, v]);
      }
    if (kind === 'static') for (let x = 0; x < w; x++) put(o, x, (frame * 7) % h, [255, 79, 216], 180);
  } else if (kind === 'network') {
    o = worldPicture('quiet', w, h, null, 11);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) put(o, x, y, [5, 7, 15], 200);
    // the colony network: dots linked to Nova (left); every link dark, every dot red
    const nova: [number, number] = [Math.round(w * 0.12), Math.round(h * 0.55)];
    const pts: [number, number][] = [];
    for (let i = 0; i < 26; i++) pts.push([Math.round(w * (0.3 + hash2(i, 1, 77) * 0.62)), Math.round(h * (0.12 + hash2(i, 2, 77) * 0.76))]);
    for (const [x, y] of pts) {
      const steps = Math.max(Math.abs(x - nova[0]), Math.abs(y - nova[1]));
      for (let t = 0; t <= steps; t += 3) put(o, Math.round(nova[0] + ((x - nova[0]) * t) / steps), Math.round(nova[1] + ((y - nova[1]) * t) / steps), [70, 40, 90], 160);
    }
    for (const [x, y] of pts) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) put(o, x + dx, y + dy, [255, 90, 95]);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [0, -1], [2, 1], [1, 2]]) put(o, nova[0] + dx, nova[1] + dy, [111, 230, 255]);
  } else if (kind === 'ship') {
    o = worldPicture('earth', w, h, null, 2);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) put(o, x, y, [5, 7, 15], 120);
    let ship: PixelImage | null = null;
    try {
      const sp = art?.sprite('sky_delta_centauri') ?? art?.sprite('prop_cruiser');
      if (sp) {
        const fi = sp.anims.idle_down?.frames[0] ?? 0;
        const cols = Math.max(1, Math.floor(sp.image.w / sp.frameW));
        const f = img(sp.frameW, sp.frameH);
        blit(f, sp.image, 0, 0, (fi % cols) * sp.frameW, Math.floor(fi / cols) * sp.frameH, sp.frameW, sp.frameH);
        ship = scaleNearest(f, Math.min((w * 0.7) / sp.frameW, (h * 0.5) / sp.frameH));
      }
    } catch {
      ship = null;
    }
    if (ship) blit(o, ship, Math.round(w / 2 - ship.w / 2), Math.round(h / 2 - ship.h / 2));
    // a red "cancelled" bar across it
    for (let y = Math.round(h * 0.8); y < Math.round(h * 0.8) + 3; y++) for (let x = Math.round(w * 0.15); x < Math.round(w * 0.85); x++) put(o, x, y, [255, 90, 95]);
  } else o = worldPicture(kind, w, h, art, kind.length * 7 + 3);
  // chrome
  const c = hex('#6fe6ff');
  for (let x = 0; x < w; x++) {
    put(o, x, 0, c, 200);
    put(o, x, h - 1, c, 200);
  }
  for (let y = 0; y < h; y++) {
    put(o, 0, y, c, 200);
    put(o, w - 1, y, c, 200);
  }
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x++) put(o, x, y, [0, 0, 0], 40);
  for (let i = 0; i < 3; i++) put(o, w - 4 - i * 3, 3, i === 0 ? [255, 90, 95] : [111, 230, 255]);
  return o;
}

// ───────────────────────────── telescope modal ─────────────────────────────

export interface TelescopeView {
  kind: WorldKind;
  title: string;
  text: string;
}

/** Full-screen telescope eyepiece: left/right cycle the views, confirm/cancel close. Blocking modal. */
export class TelescopeModal implements Modal {
  readonly id = 'telescope';
  closed = false;
  private i = 0;
  private t = 0;
  private pics = new Map<number, PixelImage>();
  constructor(private views: TelescopeView[], private art: ArtLibrary | null) {}

  private pic(i: number, d: number): PixelImage {
    let p = this.pics.get(i);
    if (!p) {
      const v = this.views[i];
      const base = worldPicture(v.kind, d, d, this.art, i * 5 + 2);
      // round eyepiece mask + reticle
      const r = d / 2;
      for (let y = 0; y < d; y++)
        for (let x = 0; x < d; x++) {
          const q = Math.hypot(x + 0.5 - r, y + 0.5 - r);
          const k = (y * d + x) * 4;
          if (q > r) base.data[k + 3] = 0;
          else if (q > r - 2) {
            base.data[k] = 20;
            base.data[k + 1] = 24;
            base.data[k + 2] = 40;
          }
        }
      for (let s = -r + 6; s < r - 6; s += 2) {
        put(base, Math.round(r), Math.round(r + s), [111, 230, 255], 60);
        put(base, Math.round(r + s), Math.round(r), [111, 230, 255], 60);
      }
      p = base;
      this.pics.set(i, p);
    }
    return p;
  }

  update(dt: number, ui: UI): void {
    this.t += dt;
    const inp = ui.input;
    if (inp.pressed('left') || inp.pressed('up')) this.go(-1, ui);
    else if (inp.pressed('right') || inp.pressed('down')) this.go(1, ui);
    else if (inp.pressed('confirm') || inp.pressed('interact')) {
      if (this.i < this.views.length - 1) this.go(1, ui);
      else this.close(ui);
    } else if (inp.pressed('cancel')) this.close(ui);
  }

  private go(d: number, ui: UI): void {
    this.i = (this.i + d + this.views.length) % this.views.length;
    this.t = 0;
    ui.sfx('ui_move', { volume: 0.6 });
  }

  private close(ui?: UI): void {
    this.closed = true;
    ui?.sfx('ui_close');
  }

  draw(ui: UI): void {
    ui.rect(0, 0, ui.w, ui.h, '#020308', 0.94);
    const d = Math.min(220, ui.h - 110) | 0;
    const p = this.pic(this.i, d);
    const a = Math.min(1, this.t / 0.35);
    const x = Math.round(ui.w / 2 - d / 2), y = 28;
    ui.image(p, x, y, { alpha: a });
    const v = this.views[this.i];
    ui.text(v.title, ui.w / 2, y + d + 10, { font: 'big', align: 'center', color: '#6fe6ff', shadow: true });
    ui.text(v.text, ui.w / 2, y + d + 34, { font: 'body', align: 'center', color: '#d6dde9', maxWidth: Math.min(ui.w - 40, 420) });
    ui.text(`◀ ${this.i + 1} / ${this.views.length} ▶     ${ui.input.glyph('cancel')} Step back`, ui.w / 2, ui.h - 18, { font: 'small', align: 'center', color: '#8a93a8' });
  }

  choose(): boolean {
    this.closed = true;
    return true;
  }
  advance(): void {
    if (this.i < this.views.length - 1) this.i++;
    else this.closed = true;
  }
  options(): string[] | null {
    return ['Step back'];
  }
}

/** Open the telescope and wait until it closes. */
export function* lookThroughTelescope(ui: UI, views: TelescopeView[], art: ArtLibrary | null): Co {
  const m = new TelescopeModal(views, art);
  ui.push(m);
  yield { until: () => m.closed };
}
