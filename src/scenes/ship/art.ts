// Ship-interior pixel art that only this scene uses: the robot charging cradle, the fabricator bench, the helm,
// the reactor/engine core, the shield emitter, the weapons breech, the drop pod, the galley counter, the duty
// board and the bridge viewscreen (one sprite per world, drawn on demand). Registered at install() through the
// art registry (defineSprite), generated lazily, deterministic (no Math.random).

import type { Biome } from '@/contracts/gameplay';
import type { SpriteSheet } from '@/contracts/art';
import { defineSprite, hasSprite, PAL, setPixel, rect, hline, vline, line, circle, ellipse, shadeCylinder, shadeBox, hash2 } from '@/art';
import { prop, glow, WOOD, NAVY, SLATE, mk, type PropCtx } from '@/art/env/kit';

const ST = PAL.steel, CY = PAL.cyan, AM = PAL.amber, OR = PAL.orange, INK = PAL.ink, RD = PAL.red, VI = PAL.violet, GR = PAL.green;
const CREAM = mk(['#6e6450', '#9c907a', '#c8bca2', '#e6dcc4', '#f6efdc', '#fffaf0'] as const);
const TEAL = mk(['#0f3638', '#17595a', '#22807c', '#3aa6a0', '#6cccc2', '#b4ece4'] as const);
const BRASS = mk(['#4a3612', '#7a5a1e', '#a8822e', '#d0a848', '#ecd07a', '#fff0b8'] as const);

function bolts(img: PropCtx['img'], pts: readonly (readonly [number, number])[]): void {
  for (const [x, y] of pts) { setPixel(img, x, y, ST[4]!); setPixel(img, x + 1, y + 1, ST[0]!); }
}

// ───────────────────────────── charging cradle ─────────────────────────────

function cradle(): SpriteSheet {
  return prop('ship_cradle', 40, 34, ({ img, em }, f) => {
    // base plinth
    shadeBox(img, 3, 24, 34, 9, 4, ST);
    rect(img, 6, 25, 28, 2, INK[2]!);
    // glowing charge ring on the plinth top (pulses)
    const ringC = f === 1 ? CY[4]! : CY[3]!;
    ellipse(img, 19.5, 26, 12, 2.2, CY[1]!);
    for (let x = 8; x <= 31; x++) {
      const on = (x + f * 3) % 4 !== 0;
      setPixel(img, x, 25, on ? ringC : CY[2]!); if (on) setPixel(em, x, 25, ringC);
      setPixel(img, x, 27, on ? ringC : CY[2]!); if (on) setPixel(em, x, 27, ringC);
    }
    // two arched cradle arms
    for (const side of [0, 1]) {
      const x = side ? 33 : 4;
      shadeCylinder(img, x, 6, 4, 19, ST, { minIndex: 1, ambient: 0.3 });
      rect(img, side ? 28 : 7, 4, 6, 3, ST[3]!);
      hline(img, side ? 28 : 7, side ? 33 : 12, 4, ST[4]!);
      // status lights along the arm
      for (let k = 0; k < 4; k++) {
        const lit = k <= (f + 1) % 4 || k === 0;
        const c = k === 3 ? AM[3]! : CY[3]!;
        setPixel(img, x + 1 + side, 9 + k * 4, lit ? c : ST[1]!);
        if (lit) setPixel(em, x + 1 + side, 9 + k * 4, c);
      }
    }
    // overhead charge bar between the arms
    rect(img, 11, 2, 18, 4, ST[2]!);
    hline(img, 11, 28, 2, ST[4]!);
    hline(img, 12, 27, 4, f === 2 ? CY[4]! : CY[3]!); hline(em, 12, 27, 4, f === 2 ? CY[4]! : CY[3]!);
    // cables
    line(img, 6, 30, 1, 33, INK[3]!);
    line(img, 34, 30, 39, 33, INK[3]!);
    bolts(img, [[5, 28], [33, 28], [12, 30], [26, 30]]);
  }, { frames: 3, fps: 3 });
}

// ───────────────────────────── fabricator bench ─────────────────────────────

function fabBench(): SpriteSheet {
  return prop('ship_fab_bench', 48, 40, ({ img, em }, f) => {
    // bench body
    shadeBox(img, 2, 22, 44, 17, 5, SLATE);
    rect(img, 4, 28, 40, 1, SLATE[0]!);
    for (let x = 6; x < 44; x += 9) { rect(img, x, 30, 6, 6, SLATE[1]!); hline(img, x, x + 5, 30, SLATE[3]!); setPixel(img, x + 5, 33, AM[3]!); setPixel(em, x + 5, 33, AM[3]!); }
    // work surface: a glowing build plate with a half-built part
    rect(img, 14, 22, 18, 4, INK[2]!);
    for (let x = 15; x < 31; x++) { const c = (x + f) % 3 === 0 ? CY[4]! : CY[2]!; setPixel(img, x, 23, c); setPixel(em, x, 23, c); }
    rect(img, 20, 19, 6, 4, OR[2]!); hline(img, 20, 25, 19, OR[4]!); rect(img, 21, 20, 2, 2, ST[3]!);
    // robotic arm from the back right: base, two segments, welder tip
    shadeCylinder(img, 37, 10, 5, 13, ST, { minIndex: 1 });
    const ex = 34 - f, ey = 6 + (f % 2);
    line(img, 39, 10, ex, ey, ST[3]!); line(img, 40, 10, ex + 1, ey, ST[2]!);
    line(img, ex, ey, 24 + f, 16, ST[3]!); line(img, ex + 1, ey, 25 + f, 16, ST[1]!);
    circle(img, ex, ey, 1.6, AM[2]!);
    const tx = 24 + f, ty = 17;
    glow({ img, em }, tx, ty, '#ffffff', AM[4]!);
    if (f !== 1) { glow({ img, em }, tx - 1, ty + 1, AM[4]!); glow({ img, em }, tx + 2, ty - 1, AM[3]!); glow({ img, em }, tx - 2, ty - 1, CY[4]!); }
    // tool rack on the left back
    rect(img, 3, 6, 10, 15, WOOD[1]!); hline(img, 3, 12, 6, WOOD[3]!);
    for (const [x, c] of [[5, ST[4]!], [8, OR[3]!], [11, CY[3]!]] as const) { vline(img, x, 8, 14, c); setPixel(img, x, 15, INK[2]!); }
    // little screen
    rect(img, 4, 16, 8, 4, INK[1]!); hline(img, 5, 10, 17, GR[3]!); hline(em, 5, 10, 17, GR[3]!); hline(img, 5, 7 + f, 18, GR[4]!); hline(em, 5, 7 + f, 18, GR[4]!);
    bolts(img, [[4, 36], [42, 36]]);
  }, { frames: 3, fps: 6 });
}

// ───────────────────────────── helm ─────────────────────────────

function helm(): SpriteSheet {
  return prop('ship_helm', 36, 30, ({ img, em }, f) => {
    // pedestal
    shadeCylinder(img, 14, 16, 8, 13, CREAM, { minIndex: 1 });
    hline(img, 13, 22, 28, CREAM[0]!);
    // angled console top
    shadeBox(img, 2, 8, 32, 9, 4, CREAM);
    hline(img, 2, 33, 12, TEAL[3]!); hline(img, 2, 33, 13, TEAL[2]!);
    // holo star chart above the console
    for (let y = 0; y < 7; y++) for (let x = 6; x < 30; x++) {
      if (hash2(x, y, 7 + f) < 0.06) glow({ img, em }, x, y, CY[3]!);
    }
    ellipse(img, 18, 3.5, 10, 2.6, CY[1]!);
    for (let a = 0; a < 24; a++) {
      const r = (a / 24) * Math.PI * 2 + f * 0.4;
      const x = Math.round(18 + Math.cos(r) * 10), y = Math.round(3.5 + Math.sin(r) * 2.6);
      glow({ img, em }, x, y, a % 3 === 0 ? CY[4]! : CY[2]!);
    }
    glow({ img, em }, 18, 3, AM[4]!);
    // screens and buttons on the console face
    for (const x of [5, 25]) { rect(img, x, 9, 6, 3, INK[1]!); hline(img, x, x + 5, 10, CY[3]!); hline(em, x, x + 5, 10, CY[3]!); }
    // yoke
    rect(img, 15, 9, 6, 2, ST[1]!); hline(img, 14, 22, 9, ST[3]!); vline(img, 14, 8, 10, ST[3]!); vline(img, 22, 8, 10, ST[3]!);
    for (const [x, c] of [[12, RD[3]!], [24, GR[4]!], [13, AM[3]!]] as const) glow({ img, em }, x, 14, c);
    if (f === 1) glow({ img, em }, 23, 14, AM[4]!);
  }, { frames: 3, fps: 3 });
}

// ───────────────────────────── engine / reactor core ─────────────────────────────

function engineCore(): SpriteSheet {
  return prop('ship_engine_core', 34, 52, ({ img, em }, f) => {
    // floor ring
    shadeBox(img, 3, 42, 28, 9, 4, ST);
    // housing rings top and bottom
    shadeCylinder(img, 5, 38, 24, 5, BRASS, { minIndex: 1 });
    shadeCylinder(img, 5, 4, 24, 5, BRASS, { minIndex: 1 });
    // glass column with a pulsing plasma core
    shadeCylinder(img, 8, 9, 18, 29, mk(['#0a2a3a', '#0f4a60', '#1a6f8a', '#2fa0bc', '#7ad8ea', '#c8f8ff'] as const), { minIndex: 0, ambient: 0.4 });
    for (let y = 9; y < 38; y++) {
      const w = 3 + Math.round(2 * Math.sin((y + f * 4) * 0.45));
      for (let x = 17 - w; x <= 16 + w; x++) {
        const c = Math.abs(x - 16.5) < w - 1.5 ? AM[4]! : AM[3]!;
        setPixel(img, x, y, c); setPixel(em, x, y, c);
      }
    }
    // cage struts
    for (const x of [9, 16, 24]) vline(img, x, 9, 37, BRASS[2]!);
    // gauges
    for (const [x, c] of [[6, CY[3]!], [27, AM[3]!]] as const) { rect(img, x, 45, 2, 2, c); rect(em, x, 45, 2, 2, c); }
    hline(img, 12, 21, 1, ST[3]!); vline(img, 16, 0, 3, ST[2]!);
  }, { frames: 4, fps: 6 });
}

// ───────────────────────────── shield emitter ─────────────────────────────

function shieldEmitter(): SpriteSheet {
  return prop('ship_shield_emitter', 32, 44, ({ img, em }, f) => {
    shadeBox(img, 6, 34, 20, 9, 3, ST);
    shadeCylinder(img, 13, 18, 6, 17, ST, { minIndex: 1 });
    // fork prongs
    line(img, 13, 18, 8, 10, ST[3]!); line(img, 18, 18, 23, 10, ST[3]!);
    line(img, 12, 18, 7, 10, ST[1]!); line(img, 19, 18, 24, 10, ST[1]!);
    // orb
    const r = 6 + (f === 1 ? 0.6 : 0);
    circle(img, 15.5, 9, r, CY[2]!);
    circle(img, 15.5, 9, r - 1.5, CY[3]!);
    circle(img, 14.5, 8, 2.5, CY[4]!);
    for (let y = 1; y < 17; y++) for (let x = 8; x < 24; x++) {
      const d = Math.hypot(x - 15.5, y - 9);
      if (d <= r) setPixel(em, x, y, d < r - 2 ? CY[3]! : CY[2]!);
    }
    // hex sparkle around the orb
    for (let a = 0; a < 6; a++) {
      const ang = (a / 6) * Math.PI * 2 + f * 0.5;
      glow({ img, em }, Math.round(15.5 + Math.cos(ang) * (r + 3)), Math.round(9 + Math.sin(ang) * (r + 3)), CY[4]!);
    }
    for (const x of [9, 22]) glow({ img, em }, x, 38, f === 2 && x === 22 ? AM[4]! : GR[4]!);
  }, { frames: 3, fps: 4 });
}

// ───────────────────────────── weapons breech ─────────────────────────────

function weaponRack(): SpriteSheet {
  return prop('ship_weapon_rack', 40, 34, ({ img, em }, f) => {
    shadeBox(img, 2, 18, 36, 15, 4, SLATE);
    // turret breech: big cylinder lying left-right
    shadeCylinder(img, 6, 6, 28, 12, mk(['#2a1a1a', '#4a2a28', '#6e3c36', '#94524a', '#bc7468', '#e0a294'] as const), { minIndex: 1 });
    for (const x of [10, 18, 26]) vline(img, x, 6, 17, INK[3]!);
    // ammo cells in the rack
    for (let k = 0; k < 5; k++) {
      const x = 5 + k * 6;
      rect(img, x, 22, 4, 8, k < 4 ? OR[2]! : ST[1]!); hline(img, x, x + 3, 22, OR[4]!);
      const lit = (k + f) % 5 !== 0;
      if (lit) glow({ img, em }, x + 1, 28, RD[3]!);
    }
    // warning light
    glow({ img, em }, 35, 8, f === 0 ? RD[4]! : RD[2]!);
    glow({ img, em }, 35, 9, f === 0 ? RD[3]! : RD[1]!);
    bolts(img, [[3, 30], [35, 30]]);
  }, { frames: 3, fps: 4 });
}

// ───────────────────────────── drop pod ─────────────────────────────

function dropPod(): SpriteSheet {
  return prop('ship_drop_pod', 56, 44, ({ img, em }, f) => {
    // landing struts
    for (const x of [10, 44]) { line(img, x, 32, x - 4 + (x > 20 ? 8 : 0), 42, ST[2]!); rect(img, x - 6 + (x > 20 ? 8 : 0), 41, 6, 2, ST[1]!); }
    // hull: cream capsule with teal livery
    for (let y = 6; y < 36; y++) for (let x = 4; x < 52; x++) {
      const u = (x - 28) / 24, v = (y - 21) / 15;
      if (u * u + v * v > 1) continue;
      const lit = 0.55 - u * 0.35 - v * 0.45;
      const i = Math.max(0, Math.min(5, Math.round(lit * 5)));
      setPixel(img, x, y, CREAM[i]!);
    }
    for (let x = 6; x < 50; x++) { setPixel(img, x, 24, TEAL[2]!); setPixel(img, x, 25, TEAL[3]!); }
    // canopy window
    ellipse(img, 22, 15, 8, 4, INK[2]!);
    ellipse(img, 22, 15, 6.5, 3, CY[1]!);
    hline(img, 18, 24, 13, CY[4]!); hline(em, 18, 24, 13, CY[3]!);
    // hatch
    rect(img, 34, 14, 9, 12, CREAM[2]!); hline(img, 34, 42, 14, CREAM[4]!); vline(img, 42, 14, 25, CREAM[1]!);
    glow({ img, em }, 41, 18, f ? GR[4]! : GR[2]!);
    // thruster glow underneath
    for (const x of [16, 28, 40]) { rect(img, x - 2, 34, 4, 2, ST[1]!); glow({ img, em }, x, 36, f ? AM[4]! : AM[3]!); glow({ img, em }, x - 1, 36, AM[2]!); }
    // running lights
    glow({ img, em }, 5, 21, f ? RD[4]! : RD[2]!);
    glow({ img, em }, 51, 21, f ? GR[2]! : GR[4]!);
  }, { frames: 2, fps: 2 });
}

// ───────────────────────────── galley counter ─────────────────────────────

function galley(): SpriteSheet {
  return prop('ship_galley', 40, 30, ({ img, em }, f) => {
    shadeBox(img, 1, 12, 38, 17, 4, WOOD);
    for (let x = 4; x < 38; x += 9) { rect(img, x, 18, 7, 9, WOOD[1]!); hline(img, x, x + 6, 18, WOOD[3]!); setPixel(img, x + 5, 22, BRASS[4]!); }
    // kettle (CORA's pride) with steam
    shadeCylinder(img, 6, 5, 8, 8, ST, { minIndex: 1 });
    rect(img, 7, 3, 6, 2, ST[3]!); hline(img, 8, 11, 2, ST[4]!);
    line(img, 14, 8, 17, 6, ST[2]!);
    glow({ img, em }, 9, 10, f ? RD[3]! : AM[3]!);
    for (let k = 0; k < 3; k++) setPixel(img, 17 + ((k + f) % 2), 4 - k, W(k));
    // nine mugs (four are yours)
    const mugs = ['#ff8a3d', '#6fe6ff', '#9c6bff', '#a6e07a', '#ffb85c', '#f07aa8', '#f2f5fb', '#ff8a3d', '#6fe6ff'];
    mugs.forEach((c, k) => { const x = 20 + (k % 5) * 3, y = k < 5 ? 9 : 6; rect(img, x, y, 2, 3, c); setPixel(img, x + 2, y + 1, c); });
    // snack drawers labels
    for (let x = 4; x < 38; x += 9) hline(img, x + 1, x + 3, 25, CREAM[4]!);
  }, { frames: 2, fps: 2 });
}

function W(k: number): string {
  return ['#dfe5ef', '#c0c8d6', '#a9b4c9'][k] ?? '#dfe5ef';
}

// ───────────────────────────── duty board ─────────────────────────────

function dutyBoard(): SpriteSheet {
  return prop('ship_duty_board', 30, 34, ({ img, em }, f) => {
    vline(img, 6, 22, 33, ST[1]!); vline(img, 23, 22, 33, ST[1]!);
    shadeBox(img, 1, 1, 28, 23, 2, NAVY);
    rect(img, 3, 4, 24, 18, INK[1]!);
    const cols = [CY[3]!, OR[3]!, VI[3]!, GR[4]!, AM[3]!];
    for (let k = 0; k < 5; k++) {
      const y = 5 + k * 3;
      glow({ img, em }, 5, y, cols[k]!);
      hline(img, 7, 14 + ((k * 3) % 5), y, ST[3]!);
      const on = (k + f) % 4 !== 0;
      if (on) glow({ img, em }, 23, y, GR[4]!);
    }
  }, { frames: 2, fps: 1.5 });
}

// ───────────────────────────── bridge viewscreen ─────────────────────────────

const BIOME_COLORS: Readonly<Record<Biome, [string, string, string]>> = {
  terran: ['#2f7d3a', '#3a8fb0', '#d8c27a'],
  ocean: ['#1a5f9e', '#2fb7d6', '#e6f4ff'],
  ice: ['#b8d8ea', '#f6fcff', '#6c92bc'],
  magma: ['#3a1410', '#ff6a2a', '#ffb85c'],
  gas: ['#c4924a', '#e8c48a', '#8a5a2a'],
  desert: ['#c3a46e', '#eed6a4', '#9b7250'],
  jungle: ['#1f6d2c', '#46913f', '#2a7f8a'],
  barren: ['#6c6980', '#a5a2b3', '#454257'],
  toxic: ['#5a7a1e', '#b8d84a', '#3a4a1a'],
  crystal: ['#6a3fb5', '#c8f8ff', '#9c6bff'],
};

export interface ViewSpec {
  id: string;
  kind: 'dock' | 'world';
  biome?: Biome;
  seed?: number;
  ringed?: boolean;
}

function viewscreen(v: ViewSpec): SpriteSheet {
  return prop(v.id, 72, 40, ({ img, em }, f) => {
    // brass bezel
    rect(img, 0, 0, 72, 38, BRASS[2]!);
    hline(img, 0, 71, 0, BRASS[4]!); vline(img, 0, 0, 37, BRASS[3]!); hline(img, 0, 71, 37, BRASS[0]!); vline(img, 71, 0, 37, BRASS[1]!);
    rect(img, 2, 2, 68, 34, INK[0]!);
    const sx = 3, sy = 3, sw = 66, sh = 32;
    const put = (x: number, y: number, c: string) => { if (x >= sx && y >= sy && x < sx + sw && y < sy + sh) { setPixel(img, x, y, c); setPixel(em, x, y, c); } };
    // stars
    for (let y = sy; y < sy + sh; y++) for (let x = sx; x < sx + sw; x++) {
      const h = hash2(x, y, (v.seed ?? 3) + 11);
      put(x, y, h < 0.03 ? (h < 0.008 ? '#ffffff' : '#7a849c') : '#060a1c');
    }
    if (v.kind === 'dock') {
      // Nova Galactica hangar: deck floor in perspective, clamps, the moon and Earth beyond the doors
      for (let y = 22; y < sy + sh; y++) for (let x = sx; x < sx + sw; x++) {
        const k = ((x - 36) * 6) / Math.max(1, y - 18);
        put(x, y, Math.abs(k % 6) < 0.6 ? '#5b6378' : y % 4 === 0 ? '#2a3044' : '#3a3f52');
      }
      for (let x = sx; x < sx + sw; x++) put(x, 21, '#8d8a9c');
      // door frame
      for (let y = sy; y < 22; y++) { put(sx + 6, y, '#5b6378'); put(sx + sw - 7, y, '#5b6378'); }
      for (let x = sx + 6; x < sx + sw - 6; x++) put(x, sy + 1, '#5b6378');
      // Earth
      for (let y = 5; y < 16; y++) for (let x = 44; x < 56; x++) {
        const d = Math.hypot(x - 50, y - 10.5);
        if (d < 5.2) put(x, y, hash2(x, y, 4) < 0.35 ? '#f2f5fb' : x + y < 58 ? '#3a8fb0' : '#2f7d3a');
      }
      // guide lights blink
      for (let x = sx + 4; x < sx + sw - 4; x += 6) put(x, 30, (x / 6 + f) % 2 < 1 ? '#ffb85c' : '#8a4b12');
    } else {
      const [a, b, c] = BIOME_COLORS[v.biome ?? 'terran'];
      const cx = 36, cy = 30, r = 22;
      for (let y = sy; y < sy + sh; y++) for (let x = sx; x < sx + sw; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > r) { if (d < r + 1.6) put(x, y, '#6fe6ff'); continue; }
        const n = hash2(Math.floor(x / 3), Math.floor(y / 2), v.seed ?? 1);
        const band = Math.sin((y + (v.seed ?? 0) % 7) * 0.7 + n * 2);
        let col = band > 0.3 ? b : band < -0.5 ? c : a;
        // terminator: night side lower right
        const lit = ((cx - x) * 0.6 + (cy - y) * 0.8) / r;
        if (lit < -0.35) col = '#0b0e1f';
        else if (lit < -0.15 && (x + y) % 2 === 0) col = '#0b0e1f';
        put(x, y, col);
      }
      if (v.ringed) for (let x = sx; x < sx + sw; x++) { const y = Math.round(22 + (x - 36) * 0.12); put(x, y, '#ecd07a'); }
      // HUD overlay: scan line moving down
      const ly = sy + ((f * 11) % sh);
      for (let x = sx; x < sx + sw; x += 2) put(x, ly, '#2fb7d6');
    }
    // corner brackets of the HUD
    for (const [x, y, dx, dy] of [[4, 4, 1, 1], [67, 4, -1, 1], [4, 33, 1, -1], [67, 33, -1, -1]] as const) {
      put(x, y, '#6fe6ff'); put(x + dx, y, '#6fe6ff'); put(x, y + dy, '#6fe6ff');
    }
    // stand rivets
    for (const x of [6, 65]) { setPixel(img, x, 38, ST[2]!); setPixel(img, x, 39, ST[1]!); }
  }, { frames: 3, fps: 2, outline: 'none' });
}

/** Register (once) and return the viewscreen sprite id for a dock or world view. */
export function viewscreenSprite(v: Omit<ViewSpec, 'id'>): string {
  const id = v.kind === 'dock' ? 'ship_view_dock' : `ship_view_${v.biome ?? 'terran'}_${(v.seed ?? 0) % 997}${v.ringed ? '_r' : ''}`;
  if (!hasSprite(id)) defineSprite(id, () => viewscreen({ ...v, id }));
  return id;
}

let installed = false;
export function installShipArt(): void {
  if (installed) return;
  installed = true;
  defineSprite('ship_cradle', cradle);
  defineSprite('ship_fab_bench', fabBench);
  defineSprite('ship_helm', helm);
  defineSprite('ship_engine_core', engineCore);
  defineSprite('ship_shield_emitter', shieldEmitter);
  defineSprite('ship_weapon_rack', weaponRack);
  defineSprite('ship_drop_pod', dropPod);
  defineSprite('ship_galley', galley);
  defineSprite('ship_duty_board', dutyBoard);
}
