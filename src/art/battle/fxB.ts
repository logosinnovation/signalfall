// Support FX: heal, shield, buffs, restore, power-down.
import { line, plot } from '../lib/index';
import { R, WHITE, clamp01, defFx, disc, ease, pick, px, ring, rnd } from './fxkit';

// Heal: rising green plus-sparkles (8 frames, 32x40).
defFx('heal_sparkle', 8, 12, 32, 40, 16, 22, (g, k) => {
  const G = R.green;
  for (let i = 0; i < 6; i++) {
    const ph = (k + i * 1.3) % 8, x = 5 + rnd(i, 1, 31) * 22, y = 34 - ph * 4.2;
    const u = 1 - Math.abs(ph - 4) / 4.5;
    if (i % 2 === 0) { // plus shape
      const c = pick(G, 0.4 + u * 0.6);
      for (const [ox, oy] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [-2, 0], [2, 0], [0, -2], [0, 2]] as const) plot(g, x + ox, y + oy, G[1]!);
      plot(g, x, y, WHITE); plot(g, x - 1, y, c); plot(g, x + 1, y, c); plot(g, x, y - 1, c); plot(g, x, y + 1, c);
    } else { px(g, x, y, pick(G, 0.9)); px(g, x, y + 1, pick(G, 0.5)); }
  }
  if (k > 1 && k < 6) ring(g, 16, 30, 11, 1, G, 0.4, 0.9, 3);
});

// Shield: hexagon lattice dome flashing in (7 frames, 40x40).
defFx('shield_hex', 7, 14, 40, 40, 20, 20, (g, k, t) => {
  const C = R.cryo, up = Math.min(1, k / 2), fade = k > 4 ? 1 - (k - 4) / 3 : 1;
  const rad = 16 * (0.6 + 0.4 * ease(up));
  for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
    const dx = (x - 20) / rad, dy = (y - 20) / (rad * 1.05), d = Math.hypot(dx, dy);
    if (d > 1 || d < 0.9) continue;
    if (rnd(x, y, 41) > fade + 0.1) continue;
    plot(g, x, y, pick(C, 0.35 + (1 - d) * 5 + (dx + dy < 0 ? 0.25 : 0)));
  }
  const s = 6; // hex cell lattice
  for (let cy = -3; cy <= 3; cy++) for (let cx = -3; cx <= 3; cx++) {
    const hx = 20 + cx * s * 1.5, hy = 20 + cy * s * 1.7 + (cx & 1 ? s * 0.85 : 0);
    if (Math.hypot(hx - 20, hy - 20) > rad - 3.5 || rnd(cx + 9, cy + 9, k) > fade) continue;
    for (let a = 0; a < 6; a++) {
      const a0 = (a / 6) * 6.28, a1 = ((a + 1) / 6) * 6.28;
      line(g, hx + Math.cos(a0) * 3.6, hy + Math.sin(a0) * 3.4, hx + Math.cos(a1) * 3.6, hy + Math.sin(a1) * 3.4, pick(C, 0.45 + ((cx + cy + k) & 1) * 0.3), 'normal');
    }
  }
  if (k === 1 || k === 2) ring(g, 20, 20, rad + 1, 1, [WHITE, WHITE], 0.5, 1);
});

// Buff: amber/green chevrons rising (6 frames, 24x36). Debuff: red chevrons falling.
const chev = (g: Parameters<typeof plot>[0], x: number, y: number, up: boolean, c: string | number, hi: string | number): void => {
  const d = up ? 1 : -1;
  for (let i = 0; i < 4; i++) { plot(g, x - i, y + i * d, c); plot(g, x + i, y + i * d, c); }
  plot(g, x, y, hi);
};
defFx('buff_up', 6, 12, 24, 36, 12, 18, (g, k) => {
  for (let i = 0; i < 3; i++) {
    const y = 32 - ((k * 3.2 + i * 10) % 31), u = clamp01(1 - Math.abs(y - 16) / 16);
    chev(g, 12, y, true, pick(R.green, 0.45 + u * 0.4), pick(R.green, 1));
    chev(g, 12, y + 1, true, pick(R.green, 0.2 + u * 0.3), pick(R.green, 0.3));
  }
  for (let i = 0; i < 4; i++) px(g, 4 + rnd(i, 3, 5) * 16, 30 - ((k * 4 + i * 8) % 28), WHITE);
});
defFx('debuff_down', 6, 12, 24, 36, 12, 18, (g, k) => {
  for (let i = 0; i < 3; i++) {
    const y = 4 + ((k * 3.2 + i * 10) % 31), u = clamp01(1 - Math.abs(y - 18) / 16);
    chev(g, 12, y, false, pick(R.red, 0.4 + u * 0.4), pick(R.red, 1));
    chev(g, 12, y - 1, false, pick(R.red, 0.15 + u * 0.3), pick(R.red, 0.3));
  }
  for (let i = 0; i < 4; i++) px(g, 4 + rnd(i, 4, 5) * 16, 4 + ((k * 4 + i * 8) % 28), pick(R.red, 0.55));
});

// Restore: grey shell cracks and full color floods back out in a rainbow burst (8 frames, 40x40).
defFx('restore_burst', 8, 14, 40, 40, 20, 20, (g, k, t) => {
  const hues = [R.red, R.amber, R.green, R.cryo, R.ion, R.sig];
  const e = ease(t);
  if (k < 3) disc(g, 20, 20, 3 + k * 2, [pick(R.steel, 0.6), WHITE], 1, 0.4);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.28 + 0.1, r0 = 3 + e * 9, r1 = r0 + 4 + (i % 2) * 4 * (1 - t);
    const rp = hues[i % 6]!;
    for (let r = r0; r <= r1 && k > 0 && k < 7; r += 0.7) px(g, 20 + Math.cos(a) * r, 20 + Math.sin(a) * r, pick(rp, 0.9 - (r - r0) / 12 - t * 0.3));
    if (k > 1 && k < 7) px(g, 20 + Math.cos(a) * (r1 + 2), 20 + Math.sin(a) * (r1 + 2), WHITE);
  }
  if (k >= 2) for (let a = 0; a < 6.28; a += 0.03) {
    const rr = 4 + e * 14, hp = hues[Math.floor((a / 6.28) * 6 + k * 0.5) % 6]!;
    for (let q = 0; q < 2; q++) px(g, 20 + Math.cos(a) * (rr - q), 20 + Math.sin(a) * (rr - q), q ? pick(hp, 0.6) : pick(hp, 1 - t * 0.35));
  }
});

// Power-down: sparks dying, smoke curl and a dimming flash (8 frames, 32x40).
defFx('powerdown_sparks', 8, 12, 32, 40, 16, 28, (g, k, t) => {
  const A = R.amber;
  for (let i = 0; i < 10; i++) {
    const a = rnd(i, 1, 51) * 3.14 + 3.14, sp = 2 + rnd(i, 2, 51) * 5, x = 16 + Math.cos(a) * sp * k * 0.9, y = 24 + Math.sin(a) * sp * k * 0.7 + k * k * 0.35;
    if (k > 0 && k < 7 - (i % 3)) { px(g, x, y, pick(A, 1 - t)); if (i % 2 && k < 4) px(g, x - Math.cos(a), y - Math.sin(a), pick(A, 0.4)); }
  }
  if (k < 3) for (const s of [-1, 1]) line(g, 16, 24, 16 + s * (4 + k * 2), 20 - k * 2, k % 2 ? WHITE : pick(R.cryo, 0.9));
  for (let i = 0; i < 3; i++) if (k > 2) disc(g, 14 + i * 2 + Math.sin(k + i) * 2, 22 - (k - 2) * 2.4 - i * 3, 1.4 + (k - 2) * 0.3, [pick(R.steel, 0.15), pick(R.steel, 0.35), pick(R.steel, 0.5)], 0.7, 0.1);
});
