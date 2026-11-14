// Combat FX: explosions, muzzle flash, impact, sparks, smoke, shield bubble, Multi-Tool bolts and ship weapons.

import type { SpriteSheet } from '../../contracts/art';
import { PAL, ditherPick, hash2, line, setPixel } from '../lib/index';
import {
  type Ctx, FIRE, RNG, SMOKE, dp, fireball, fxSheet, gp, ring, sparks, starburst, valueNoise,
} from './kit';

const CY = PAL.cyan, AM = PAL.amber, OR = PAL.orange, RD = PAL.red, MG = PAL.magenta, VI = PAL.violet;

// ---------------------------------------------------------------- explosions

export function explosionSmall(): SpriteSheet {
  return fxSheet('fx_explosion_small', 32, 32, 8, (c, f, n) => {
    const t = f / (n - 1);
    const R = 4 + 11 * Math.sqrt(Math.min(1, t * 1.3)) * (t > 0.7 ? 1.08 : 1);
    if (f === 0) { starburst(c, 15, 15, 7, 4, '#ffffff', FIRE[1]!); return; }
    fireball(c, 15.5, 15.5, R, t, { seed: 3, rough: 0.55, smokeAt: 0.82 });
    if (f >= 1 && f <= 4) ring(c, 15.5, 15.5, 5 + f * 2.8, FIRE[2]!, FIRE[3]!, 1, 1 - f * 0.12);
    // debris sparks flying out
    sparks(c, 15.5, 15.5, 7, 3 + f * 1.6, 5 + f * 2.2, 11 + f, [FIRE[0]!, FIRE[2]!, FIRE[3]!]);
  }, { fps: 16, loop: false });
}

export function explosionBig(): SpriteSheet {
  return fxSheet('fx_explosion_big', 64, 64, 12, (c, f, n) => {
    const t = f / (n - 1);
    if (f === 0) { starburst(c, 31, 31, 14, 8, '#ffffff', FIRE[1]!); starburst(c, 31, 31, 6, 4, '#ffffff', '#ffffff'); return; }
    // several overlapping fire lobes: a core plus staggered secondaries
    const lobes: [number, number, number, number][] = [[0, 0, 1, 0], [-9, -5, 0.62, 0.08], [10, -3, 0.66, 0.14], [-3, 9, 0.6, 0.2], [8, 8, 0.55, 0.26], [-12, 5, 0.45, 0.3]];
    for (const [dx, dy, s, delay] of lobes) {
      const lt = (t - delay) / (1 - delay);
      if (lt < 0) continue;
      const R = (4 + 17 * Math.sqrt(Math.min(1, lt * 1.2))) * s;
      fireball(c, 31.5 + dx, 31.5 + dy, R, Math.min(1, lt), { seed: 5 + dx + dy * 3, rough: 0.7, smokeAt: 0.6 });
    }
    if (f >= 1 && f <= 6) ring(c, 31.5, 31.5, 8 + f * 4.6, FIRE[2]!, FIRE[3]!, 2, Math.max(0.2, 1 - f * 0.15));
    // burning debris chunks: dark slabs with an orange lit edge, flying outward
    const rng = new RNG(77);
    for (let i = 0; i < 9; i++) {
      const a = rng.range(0, Math.PI * 2), sp = rng.range(0.8, 1.6), r = 6 + t * 26 * sp;
      const x = 31 + Math.cos(a) * r, y = 31 + Math.sin(a) * r + t * t * 6;
      if (t > 0.85 && i % 2) continue;
      dp(c, x, y, SMOKE[1]!); dp(c, x + 1, y, SMOKE[2]!); dp(c, x, y + 1, SMOKE[1]!);
      gp(c, x - 1, y - 1, t < 0.55 ? FIRE[2]! : FIRE[4]!);
    }
    sparks(c, 31.5, 31.5, 12, 6 + f * 2.4, 9 + f * 3.4, 40 + f, [FIRE[0]!, FIRE[2]!, FIRE[3]!]);
  }, { fps: 14, loop: false });
}

// ---------------------------------------------------------------- small hits

export function muzzle(): SpriteSheet {
  return fxSheet('fx_muzzle', 16, 16, 4, (c, f) => {
    // flash points right from the barrel at (2, 8); frames shrink
    const len = [11, 9, 6, 3][f]!, hh = [4, 3, 2, 1][f]!;
    for (let k = 0; k < len; k++) {
      const half = Math.round(hh * (1 - k / len) ** 0.9);
      for (let y = 8 - half; y <= 8 + half; y++) {
        const t = Math.abs(y - 8) / Math.max(1, half), kk = k / len;
        const col = t < 0.34 && kk < 0.7 ? '#ffffff' : t < 0.7 ? FIRE[1]! : FIRE[2]!;
        gp(c, 2 + k, y, col);
      }
    }
    if (f < 3) { gp(c, 1, 8, '#ffffff'); gp(c, 2, 5 - f, FIRE[2]!); gp(c, 2, 11 + f, FIRE[2]!); gp(c, 4 + f, 4 - f, FIRE[3]!); gp(c, 4 + f, 12 + f, FIRE[3]!); }
  }, { fps: 28, loop: false, anchorX: 2, anchorY: 8 });
}

export function impact(): SpriteSheet {
  return fxSheet('fx_impact', 16, 16, 5, (c, f) => {
    const cx = 7.5, cy = 7.5;
    if (f === 0) { starburst(c, 7, 7, 4, 2, '#ffffff', FIRE[1]!); return; }
    if (f === 1) { for (let y = 5; y <= 10; y++) for (let x = 5; x <= 10; x++) if (Math.hypot(x - 7.5, y - 7.5) < 3.1) gp(c, x, y, Math.hypot(x - 7.5, y - 7.5) < 1.8 ? '#ffffff' : FIRE[1]!); }
    else ring(c, cx, cy, 2.5 + f * 1.6, f < 3 ? FIRE[1]! : FIRE[2]!, f < 3 ? FIRE[2]! : FIRE[3]!, 1, 1 - f * 0.12);
    sparks(c, cx, cy, 6, 2 + f * 0.8, 4 + f * 1.4, 21 + f, ['#ffffff', FIRE[1]!, FIRE[3]!]);
  }, { fps: 22, loop: false });
}

export function spark(): SpriteSheet {
  return fxSheet('fx_spark', 8, 8, 4, (c, f) => {
    const cx = 3.5, cy = 3.5;
    if (f === 0) { gp(c, 3, 3, '#ffffff'); gp(c, 4, 3, '#ffffff'); gp(c, 3, 4, '#ffffff'); gp(c, 4, 4, FIRE[1]!); gp(c, 2, 3, FIRE[2]!); gp(c, 5, 4, FIRE[2]!); gp(c, 3, 2, FIRE[2]!); gp(c, 4, 5, FIRE[2]!); return; }
    sparks(c, cx, cy, 5, f * 0.8, 1.8 + f * 0.9, 31 + f, ['#ffffff', FIRE[2]!, FIRE[3]!]);
    if (f === 3) setPixel(c.em, 3, 3, 0);
  }, { fps: 20, loop: false });
}

/** A column of smoke puffs drifting up and fading; dark, dithered, no glow. */
export function smoke(): SpriteSheet {
  return fxSheet('fx_smoke', 24, 24, 8, (c, f, n) => {
    const t = f / (n - 1);
    const puffs: [number, number, number][] = [[12, 18, 0], [9, 15, 0.12], [15, 14, 0.2], [11, 11, 0.3]];
    for (const [px, py, d] of puffs) {
      const lt = (t - d) / (1 - d * 0.5);
      if (lt < 0 || lt > 1) continue;
      const r = 3 + lt * 5, cy = py - lt * 9, cx = px + Math.sin(lt * 4 + px) * 1.6;
      for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        const dd = Math.hypot(dx, dy) / r + (valueNoise(x, y, 5, 2.5) - 0.5) * 0.4;
        if (dd >= 1) continue;
        const keep = (1 - dd) * (1 - lt * 0.85) * 2.8;
        if (!ditherPick(x, y, Math.min(1, keep), 4)) continue;
        const lit = -dx * 0.5 - dy * 0.6 > 0.1 * r;
        dp(c, x, y, SMOKE[lit ? 4 : 3]!);
        if (!lit && dd > 0.6) dp(c, x, y, SMOKE[2]!);
      }
    }
  }, { fps: 10, loop: false, noGlow: true });
}

// ---------------------------------------------------------------- shield bubble

/** 96x64 ellipse bubble: thin bright rim, faint hex cells, a highlight sweeping round. Loops. */
export function shieldBubble(): SpriteSheet {
  return fxSheet('fx_shield_bubble', 96, 64, 6, (c, f, n) => {
    const cx = 47.5, cy = 31.5, rx = 45, ry = 29;
    for (let y = 0; y < 64; y++) for (let x = 0; x < 96; x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d = Math.hypot(dx, dy);
      if (d > 1.02 || d < 0.5) continue;
      const rim = d > 0.955;
      // hex-ish cell lattice (offset rows), cells flicker on and off per frame
      const row = Math.floor(y / 6), off = row % 2 ? 4 : 0;
      const cxh = Math.floor((x + off) / 8), cyh = row;
      const ex = (x + off) % 8, ey = y % 6;
      const edge = ey === 0 || ex === 0;
      const cellOn = hash2(cxh, cyh, 17 + (f % n)) < 0.12;
      if (rim) {
        const ang = Math.atan2(dy, dx);
        const sweep = Math.cos(ang - (f / n) * Math.PI * 2) > 0.8;
        const col = sweep ? '#ffffff' : d > 0.99 ? CY[4]! : CY[3]!;
        gp(c, x, y, col, col);
      } else if (d > 0.6 && edge && ditherPick(x, y, (d - 0.6) * 1.1, 4)) {
        gp(c, x, y, CY[1]!, CY[0]!);
      } else if (d > 0.5 && cellOn && !edge && ditherPick(x, y, 0.4 + d * 0.3, 2)) {
        gp(c, x, y, CY[1]!, CY[0]!);
      }
    }
  }, { fps: 8, loop: true });
}

// ---------------------------------------------------------------- bolts (face right, centred)

function bolt(id: string, hot: readonly [string, string, string, string]): SpriteSheet {
  return fxSheet(id, 14, 7, 4, (c, f) => {
    const [core, mid, edge, tail] = hot;
    const len = [11, 10, 12, 10][f]!;
    // head (right) is fat, tail (left) thins out with a dithered fade
    for (let k = 0; k < len; k++) {
      const x = 12 - k;
      const half = k < 2 ? 2 : k < 6 ? 1 : 0;
      for (let y = 3 - half; y <= 3 + half; y++) {
        const t = Math.abs(y - 3);
        const col = t === 0 && k < 7 ? core : t === 0 ? mid : t === 1 ? edge : tail;
        if (k > len - 4 && !ditherPick(x, y, 0.5, 4)) continue;
        gp(c, x, y, col);
      }
    }
    gp(c, 13, 3, core); gp(c, 12, 2, mid); gp(c, 12, 4, mid);
    if (f % 2) { gp(c, 4, 1, edge); gp(c, 2, 5, tail); } else { gp(c, 5, 5, edge); gp(c, 3, 1, tail); }
  }, { fps: 16, loop: true });
}

export const boltPlayer = (): SpriteSheet => bolt('fx_bolt_player', ['#ffffff', CY[4]!, CY[3]!, CY[2]!]);
export const boltEnemy = (): SpriteSheet => bolt('fx_bolt_enemy', ['#fff0e0', AM[3]!, OR[3]!, RD[2]!]);

// ---------------------------------------------------------------- ship weapons

/** Ship laser: a hot red-white dash, 24x7, pointed head, glowing tail. */
export function laser(): SpriteSheet {
  return fxSheet('fx_laser', 24, 7, 4, (c, f) => {
    const len = [21, 20, 22, 20][f]!;
    for (let k = 0; k < len; k++) {
      const x = 22 - k;
      const half = k < 3 ? 1 : k < len - 4 ? 2 : 1;
      const h = k > len - 5 ? 0 : half;
      for (let y = 3 - h; y <= 3 + h; y++) {
        const t = Math.abs(y - 3);
        let col: string = t === 0 ? '#ffffff' : t === 1 ? '#ffb3b3' : RD[3]!;
        if (k > len - 7) col = t === 0 ? '#ffb3b3' : RD[3]!;
        if (k > len - 3 && !ditherPick(x, y, 0.55, 4)) continue;
        gp(c, x, y, col, t === 2 ? RD[2]! : col);
      }
    }
    gp(c, 23, 3, '#ffffff'); gp(c, 22, 2, '#ffb3b3'); gp(c, 22, 4, '#ffb3b3');
    if (f % 2) gp(c, 8, 0, RD[3]!); else gp(c, 11, 6, RD[3]!);
  }, { fps: 16, loop: true });
}

/** Ship missile: steel body, red nose, swept fins, orange exhaust flame. 22x9, faces right. */
export function missile(): SpriteSheet {
  return fxSheet('fx_missile', 22, 9, 4, (c, f) => {
    // body x 8..19 y 3..5
    const B = PAL.steel;
    for (let x = 8; x <= 17; x++) { dp(c, x, 3, B[4]!); dp(c, x, 4, B[3]!); dp(c, x, 5, B[1]!); }
    dp(c, 18, 3, RD[3]!); dp(c, 18, 4, RD[2]!); dp(c, 18, 5, RD[1]!);
    dp(c, 19, 4, RD[3]!); dp(c, 19, 3, RD[3]!); dp(c, 20, 4, RD[2]!);
    // fins
    for (const [x, y] of [[8, 2], [9, 2], [8, 1], [8, 6], [9, 6], [8, 7]] as const) dp(c, x, y, x === 8 && (y === 1 || y === 7) ? B[2]! : B[3]!);
    dp(c, 12, 3, B[1]!); dp(c, 12, 4, B[1]!); dp(c, 12, 5, B[0]!);
    // flame
    const len = [7, 5, 8, 6][f]!;
    for (let k = 0; k < len; k++) {
      const x = 7 - k;
      if (x < 0) break;
      const half = k < 2 ? 1 : 0;
      for (let y = 4 - half; y <= 4 + half; y++) {
        if (k > len - 3 && !ditherPick(x, y, 0.5, 4)) continue;
        const col = k < 2 ? '#ffffff' : k < 4 ? AM[4]! : k < 6 ? AM[3]! : OR[3]!;
        gp(c, x, y, col);
      }
    }
    if (f % 2) gp(c, 2, 3, OR[2]!); else gp(c, 2, 5, OR[2]!);
  }, { fps: 14, loop: true });
}

/** Ion orb: a crackling violet-blue ball with arcing lightning. 20x20. */
export function ion(): SpriteSheet {
  return fxSheet('fx_ion', 20, 20, 6, (c, f) => {
    const cx = 9.5, cy = 9.5;
    const pulse = [5.2, 5.8, 6.2, 5.8, 5.2, 4.8][f]!;
    for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const n = (valueNoise(x + f * 3, y - f * 2, 9, 2.5) - 0.5) * 1.6;
      const dd = d + n;
      if (dd > pulse) continue;
      const k = dd / pulse;
      const col = k < 0.3 ? '#ffffff' : k < 0.55 ? CY[4]! : k < 0.8 ? CY[3]! : VI[3]!;
      gp(c, x, y, col, col);
    }
    ring(c, cx, cy, pulse + 1.6, VI[3]!, VI[2]!, 1, 0.55);
    // lightning arcs
    const rng = new RNG(100 + f * 7);
    for (let i = 0; i < 3; i++) {
      let x = cx, y = cy;
      const a = rng.range(0, Math.PI * 2);
      for (let k = 0; k < 8; k++) {
        x += Math.cos(a + rng.range(-0.7, 0.7)) * 1.3; y += Math.sin(a + rng.range(-0.7, 0.7)) * 1.3;
        if (k >= 3) gp(c, x, y, k > 6 ? VI[4]! : CY[4]!);
      }
    }
  }, { fps: 14, loop: true });
}

/** Beam segment: tileable along x (period 16), 16x9, with energy ripples that scroll 4 px per frame. */
export function beam(): SpriteSheet {
  return fxSheet('fx_beam', 16, 9, 4, (c, f) => {
    for (let x = 0; x < 16; x++) {
      const ph = ((x + f * 4) % 16) / 16;
      const ripple = Math.cos(ph * Math.PI * 2) * 0.5 + 0.5;
      const half = ripple > 0.8 ? 3 : 2;
      for (let y = 4 - half; y <= 4 + half; y++) {
        const t = Math.abs(y - 4);
        const col = t === 0 ? '#ffffff' : t === 1 ? (ripple > 0.5 ? CY[4]! : '#e6fbff') : t === 2 ? CY[3]! : CY[2]!;
        gp(c, x, y, col);
      }
      if (hash2(x, f, 5) < 0.12) gp(c, x, 4 - (half + 1), CY[2]!, CY[1]!);
    }
    line(c.img, 0, 4, 15, 4, '#ffffff'); line(c.em, 0, 4, 15, 4, '#ffffff');
  }, { fps: 12, loop: true });
}

void MG; void RD;
export type { Ctx };
