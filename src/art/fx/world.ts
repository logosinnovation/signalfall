// World and ability FX: tether line, holo-construct, ice burst, bio-foam, heal, glitch static, warp streaks,
// reboot sparkle, scan ring and relay pulse. All emissive, none outlined.

import type { SpriteSheet } from '../../contracts/art';
import { PAL, circle, ditherPick, hash2, line, polygon, setPixel } from '../lib/index';
import { type Ctx, FIRE, RNG, fxSheet, gp, ring, sparks, starburst } from './kit';

const CY = PAL.cyan, MG = PAL.magenta, GR = PAL.green, VI = PAL.violet;
const ICE = ['#6c92bc', '#92b9d8', '#b8d8ea', '#dceef8', '#f6fcff'] as const;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- tether

/** 16x5 cable segment, tiles on x with no margin. Two helix strands and a travelling bright packet; the loop is 4 frames x 4 px. */
export function tetherLine(): SpriteSheet {
  return fxSheet('fx_tether_line', 16, 5, 4, (c, f) => {
    for (let x = 0; x < 16; x++) {
      const ph = ((x + f * 4) % 16) / 16;
      const ya = 2 + Math.round(1.6 * Math.sin(ph * TAU)), yb = 2 - Math.round(1.6 * Math.sin(ph * TAU));
      gp(c, x, 2, CY[3]!, CY[2]!);
      gp(c, x, ya, CY[4]!, CY[3]!);
      if (yb !== ya) gp(c, x, yb, CY[2]!, CY[1]!);
    }
    // travelling packet
    for (let k = 0; k < 4; k++) {
      const x = (f * 4 + 6 + k) % 16;
      gp(c, x, 2, k === 3 ? '#ffffff' : k === 2 ? CY[4]! : CY[3]!, '#ffffff');
    }
    // soft shimmer rows (dithered, wrapped so the tile stays seamless)
    for (let x = 0; x < 16; x++) {
      if ((x + f) % 4 === 0) { setPixel(c.img, x, 0, CY[1]!); setPixel(c.em, x, 0, CY[0]!); }
      if ((x + f * 3 + 2) % 4 === 0) { setPixel(c.img, x, 4, CY[1]!); setPixel(c.em, x, 4, CY[0]!); }
    }
  }, { fps: 12, loop: true });
}

// ---------------------------------------------------------------- construct

/** Holo-build shimmer: corner brackets, hex frame, a scan line sweeping up and a dithered cyan fill. 24x24, loops. */
export function construct(): SpriteSheet {
  return fxSheet('fx_construct', 24, 24, 6, (c, f, n) => {
    const sweep = 21 - Math.round((f / n) * 19);
    // fill: faint cyan dither below the scan line (already "built"), denser the lower it is
    for (let y = sweep; y < 22; y++) for (let x = 3; x < 21; x++) {
      const k = (y - sweep) / 20;
      if (ditherPick(x, y, 0.1 + k * 0.22, 4)) gp(c, x, y, CY[1]!, CY[0]!);
    }
    // hex frame
    const hex: [number, number][] = [[12, 2], [20, 7], [20, 16], [12, 21], [4, 16], [4, 7]];
    for (let i = 0; i < 6; i++) {
      const a = hex[i]!, b = hex[(i + 1) % 6]!;
      const dim = (i + f) % 6 === 0;
      line(c.img, a[0], a[1], b[0], b[1], dim ? CY[4]! : CY[2]!); line(c.em, a[0], a[1], b[0], b[1], dim ? CY[4]! : CY[2]!);
    }
    for (const [x, y] of hex) gp(c, x, y, '#ffffff');
    // inner cube edges
    line(c.img, 12, 11, 12, 21, CY[1]!); line(c.em, 12, 11, 12, 21, CY[0]!);
    line(c.img, 12, 11, 20, 7, CY[1]!); line(c.em, 12, 11, 20, 7, CY[0]!);
    line(c.img, 12, 11, 4, 7, CY[1]!); line(c.em, 12, 11, 4, 7, CY[0]!);
    // corner brackets
    for (const [bx, by, sx, sy] of [[0, 0, 1, 1], [23, 0, -1, 1], [0, 23, 1, -1], [23, 23, -1, -1]] as const) {
      for (let k = 0; k < 4; k++) { gp(c, bx + sx * k, by, CY[3]!); gp(c, bx, by + sy * k, CY[3]!); }
    }
    // scan line with a bright head and a dithered trail
    for (let x = 1; x < 23; x++) gp(c, x, sweep, '#ffffff', '#ffffff');
    for (let x = 1; x < 23; x++) { if (ditherPick(x, sweep - 1, 0.7, 4)) gp(c, x, sweep - 1, CY[4]!, CY[3]!); if (ditherPick(x, sweep + 1, 0.5, 4)) gp(c, x, sweep + 1, CY[3]!, CY[2]!); }
    // rising motes
    for (let i = 0; i < 4; i++) {
      const x = 5 + Math.round(hash2(i, 3, 8) * 14), y = 22 - ((f * 4 + i * 6) % 22);
      gp(c, x, y, CY[4]!);
    }
  }, { fps: 10, loop: true });
}

// ---------------------------------------------------------------- ice

export function iceBurst(): SpriteSheet {
  return fxSheet('fx_ice_burst', 32, 32, 8, (c, f, n) => {
    const cx = 15.5, cy = 15.5, t = f / (n - 1);
    if (f === 0) { starburst(c, 15, 15, 8, 5, '#ffffff', ICE[3]!); return; }
    // snowflake core: six arms that grow then fade
    const arm = 2 + 4 * Math.min(1, t * 2);
    if (t < 0.55) for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU - Math.PI / 2;
      line(c.img, Math.round(cx + Math.cos(a) * 1.5), Math.round(cy + Math.sin(a) * 1.5), Math.round(cx + Math.cos(a) * arm), Math.round(cy + Math.sin(a) * arm), i % 2 ? ICE[3]! : '#ffffff');
      line(c.em, Math.round(cx + Math.cos(a) * 1.5), Math.round(cy + Math.sin(a) * 1.5), Math.round(cx + Math.cos(a) * arm), Math.round(cy + Math.sin(a) * arm), ICE[1]!);
    }
    // shards flying out: tapered crystals with a white ridge, lit edge toward the upper-left
    const rng = new RNG(61);
    const count = 8;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rng.range(-0.15, 0.15), len = rng.range(7, 10) * (1 - t * 0.35);
      const r0 = 3 + t * rng.range(9, 13), r1 = r0 + len;
      if (t > 0.8 && i % 2) continue;
      const dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx;
      const w = 2.4 * (1 - t * 0.4);
      const lightSign = nx * -0.55 + ny * -0.65 > 0 ? 1 : -1;
      for (let s2 = r0; s2 <= r1; s2 += 0.5) {
        const frac = (s2 - r0) / (r1 - r0);
        const half = w * (frac < 0.35 ? 0.4 + frac * 1.7 : (1 - frac) * 1.5);
        for (let off = -half; off <= half; off += 0.5) {
          const x = cx + dx * s2 + nx * off, y = cy + dy * s2 + ny * off;
          const edge = Math.abs(off) > half * 0.45;
          const lit = off * lightSign > 0;
          const col = !edge ? '#ffffff' : lit ? ICE[3]! : ICE[1]!;
          gp(c, x, y, col, edge ? (lit ? ICE[1]! : ICE[0]!) : ICE[2]!);
        }
      }
    }
    sparks(c, cx, cy, 8, 4 + t * 8, 7 + t * 10, 70 + f, ['#ffffff', ICE[3]!, ICE[1]!]);
  }, { fps: 14, loop: false });
}

// ---------------------------------------------------------------- foam

/** Bio-foam: a clump of green-white bubbles that swell and shrink out of phase. 24x24, loops. */
export function foam(): SpriteSheet {
  return fxSheet('fx_foam', 24, 24, 8, (c, f, n) => {
    const bubbles: [number, number, number][] = [[7, 16, 5], [15, 16, 5.5], [11, 9, 4.5], [18, 9, 3.5], [4, 9, 3], [11, 20, 3]];
    bubbles.forEach(([bx, by, r0], i) => {
      const r = r0 + Math.sin((f / n) * TAU + i * 1.3) * 0.8;
      const cy = by - Math.round(Math.sin((f / n) * TAU + i) * 0.8);
      // body: faint green fill, lit rim, dark underside
      for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) for (let x = Math.floor(bx - r - 1); x <= Math.ceil(bx + r + 1); x++) {
        const dx = x + 0.5 - bx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy) / r;
        if (d > 1) continue;
        if (d > 0.78) {
          const lit = -dx * 0.55 - dy * 0.65 > 0;
          gp(c, x, y, lit ? '#dcffd0' : GR[2]!, lit ? GR[4]! : GR[1]!);
        } else if (ditherPick(x, y, 0.35 + (dy / r) * 0.25, 4)) {
          gp(c, x, y, GR[1]!, GR[0]!);
        }
      }
      // specular glint
      gp(c, bx - r * 0.45, cy - r * 0.5, '#ffffff', '#ffffff');
      if (r > 4) gp(c, bx - r * 0.45 + 1, cy - r * 0.5, '#e8fff0', GR[4]!);
    });
  }, { fps: 8, loop: true });
}

// ---------------------------------------------------------------- heal

/** Rising green plus-signs and sparkles. 16x24, loops (each plus climbs 3 px per frame, wrapping). */
export function heal(): SpriteSheet {
  return fxSheet('fx_heal', 16, 24, 8, (c, f) => {
    const pluses: [number, number][] = [[3, 0], [10, 9], [6, 17]];
    for (const [px, off] of pluses) {
      const y = 23 - ((off + f * 3) % 24);
      const fade = y < 4 ? 0.5 : 1;
      const col = '#ffffff', mid = GR[4]!, edge = GR[3]!;
      if (fade < 1 && !ditherPick(px, y, 0.6, 4)) continue;
      gp(c, px, y, col); gp(c, px - 1, y, mid); gp(c, px + 1, y, mid); gp(c, px, y - 1, mid); gp(c, px, y + 1, edge);
      gp(c, px - 1, y - 1, GR[1]!, GR[0]!); // soft trail
    }
    for (let i = 0; i < 5; i++) {
      const x = Math.round(hash2(i, 1, 4) * 15), y = 23 - ((i * 5 + f * 2) % 24);
      if ((i + f) % 3 !== 0) gp(c, x, y, GR[4]!);
      else gp(c, x, y, '#ffffff');
    }
  }, { fps: 10, loop: true });
}

// ---------------------------------------------------------------- static

/** Glitch static: scanline bars, shifted blocks and magenta/cyan fringes. 24x24, 6 frames, loops. */
export function staticFx(): SpriteSheet {
  return fxSheet('fx_static', 24, 24, 6, (c, f) => {
    const rng = new RNG(900 + f * 13);
    for (let i = 0; i < 6; i++) {
      const y = rng.int(0, 23), w = rng.int(5, 20), x = rng.int(0, 24 - w);
      const col = [MG[3]!, CY[3]!, '#ffffff', MG[2]!, CY[2]!][rng.int(0, 4)]!;
      for (let k = 0; k < w; k++) if ((k + y) % 5 !== 0) gp(c, x + k, y, col);
      if (rng.chance(0.5)) for (let k = 0; k < w; k += 2) gp(c, x + k + 1, y + 1, MG[1]!, MG[1]!);
    }
    for (let i = 0; i < 3; i++) {
      const x = rng.int(0, 18), y = rng.int(0, 18), w = rng.int(3, 6), h = rng.int(2, 4);
      for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) if (ditherPick(x + k, y + j, 0.55, 4)) gp(c, x + k, y + j, i % 2 ? CY[3]! : MG[3]!);
    }
    for (let i = 0; i < 10; i++) gp(c, rng.int(0, 23), rng.int(0, 23), rng.chance(0.5) ? '#ffffff' : MG[4]!);
  }, { fps: 14, loop: true });
}

// ---------------------------------------------------------------- warp

/** Speed streaks for jump / warp. 60x40, loops over 6 frames (streaks wrap every 60 px). */
export function warp(): SpriteSheet {
  return fxSheet('fx_warp', 60, 40, 6, (c, f) => {
    const W = 60;
    const rng = new RNG(5150);
    for (let i = 0; i < 16; i++) {
      const y = 2 + Math.round((i / 15) * 35) + rng.int(-1, 1);
      const len = rng.int(10, 34), speed = i % 3 === 0 ? 2 : 1, x0 = rng.int(0, W - 1);
      const head = (x0 + f * 10 * speed) % W;
      const mid = Math.abs(y - 20) < 5;
      for (let k = 0; k < len; k++) {
        const x = (head - k + W) % W;
        const t = k / len;
        if (t > 0.55 && !ditherPick(x, y, 1 - (t - 0.55) / 0.45, 4)) continue;
        const col = k === 0 ? '#ffffff' : t < 0.3 ? (mid ? '#ffffff' : CY[4]!) : t < 0.6 ? CY[3]! : VI[3]!;
        gp(c, x, y, col, t < 0.6 ? col : VI[2]!);
      }
    }
    // the ship's own line: a hot band down the middle
    for (let k = 0; k < 18; k++) { const x = (f * 10 + 40 - k + W) % W; gp(c, x, 20, '#ffffff'); if (k < 10) gp(c, x, 21, CY[4]!); }
  }, { fps: 14, loop: true });
}

// ---------------------------------------------------------------- reboot

export function reboot(): SpriteSheet {
  return fxSheet('fx_reboot', 24, 24, 8, (c, f, n) => {
    const cx = 11.5, cy = 11.5, t = f / (n - 1);
    // power-up core: swells, flashes, settles
    const core = [1.2, 2.4, 3.4, 4.2, 3.4, 2.4, 1.6, 0.8][f]!;
    circle(c.img, cx, cy, core, CY[3]!); circle(c.em, cx, cy, core, CY[3]!);
    if (core > 1.8) { circle(c.img, cx, cy, core - 1.4, CY[4]!); circle(c.em, cx, cy, core - 1.4, CY[4]!); }
    if (core > 3) { circle(c.img, cx, cy, core - 2.6, '#ffffff'); circle(c.em, cx, cy, core - 2.6, '#ffffff'); }
    // expanding ring
    if (f >= 2) ring(c, cx, cy, 3 + (f - 2) * 2.7, f < 5 ? CY[4]! : CY[3]!, CY[3]!, 1, 1 - (f - 2) * 0.14);
    // twinkle star
    if (f >= 1 && f <= 5) starburst(c, 11, 11, 2 + f, 1 + (f > 3 ? 0 : 1), '#ffffff', CY[4]!);
    // rising sparkles
    for (let i = 0; i < 6; i++) {
      const a = hash2(i, 2, 6) * TAU, r = 4 + t * 8 + i;
      if (f < 2) continue;
      gp(c, cx + Math.cos(a) * r, cy + Math.sin(a) * r - f * 0.6, i % 2 ? '#ffffff' : CY[4]!);
    }
  }, { fps: 14, loop: false });
}

// ---------------------------------------------------------------- scan ring

/** Expanding scan ring with a lagging echo. 64x64, one-shot. */
export function scanRing(): SpriteSheet {
  return fxSheet('fx_scan_ring', 64, 64, 8, (c, f, n) => {
    const t = f / (n - 1), cx = 31.5, cy = 31.5;
    const r = 6 + t * 25;
    ring(c, cx, cy, r, '#ffffff', CY[4]!, 2, 1);
    ring(c, cx, cy, r + 0.5, CY[3]!, CY[3]!, 1, 1);
    if (f >= 2) ring(c, cx, cy, r * 0.74, CY[2]!, CY[1]!, 1, 0.55 - t * 0.3);
    if (f >= 4) ring(c, cx, cy, r * 0.5, CY[1]!, CY[0]!, 1, 0.4 - t * 0.2);
    // tick marks around the lead ring
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + t * 0.6;
      const x = cx + Math.cos(a) * (r + 2.5), y = cy + Math.sin(a) * (r + 2.5);
      gp(c, x, y, CY[4]!);
    }
    if (f < 2) circle(c.img, cx, cy, 2 - f, '#ffffff'), circle(c.em, cx, cy, 2 - f, '#ffffff');
  }, { fps: 12, loop: false });
}

// ---------------------------------------------------------------- relay pulse

/** Signal arcs radiating from a relay node: arcs left, right and above, three waves per loop. 32x32, loops. */
export function relayPulse(): SpriteSheet {
  return fxSheet('fx_relay_pulse', 32, 32, 8, (c, f, n) => {
    const cx = 15.5, cy = 15.5;
    for (let k = 0; k < 3; k++) {
      const ph = ((f / n) + k / 3) % 1;
      const r = 3 + ph * 13;
      const keep = ph < 0.15 ? ph / 0.15 : 1 - (ph - 0.15) / 0.85 * 0.8;
      for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        if (Math.abs(Math.hypot(dx, dy) - r) > 0.55) continue;
        const ang = Math.atan2(dy, dx);
        const inArc = Math.abs(ang) < 0.75 || Math.abs(Math.abs(ang) - Math.PI) < 0.75 || Math.abs(ang + Math.PI / 2) < 0.7;
        if (!inArc || !ditherPick(x, y, keep, 4)) continue;
        gp(c, x, y, ph < 0.4 ? CY[4]! : CY[3]!, ph < 0.6 ? CY[3]! : CY[2]!);
      }
    }
    // node
    const pulse = [2.2, 2.6, 2.2, 1.8, 1.8, 1.8, 1.8, 1.8][f]!;
    circle(c.img, cx, cy, pulse, PAL.amber[3]!); circle(c.em, cx, cy, pulse, PAL.amber[3]!);
    circle(c.img, cx, cy, pulse - 1.1, PAL.amber[4]!); circle(c.em, cx, cy, pulse - 1.1, '#ffffff');
  }, { fps: 10, loop: true });
}

void FIRE; void GR; export type { Ctx };
