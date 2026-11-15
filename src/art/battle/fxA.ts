// Attack FX, part 1: kinetic, thermal, embers, cryo shards, frost.
import { line, plot } from '../lib/index';
import { R, WHITE, clamp01, defFx, disc, ease, pick, px, ray, rnd, spark } from './fxkit';

// Kinetic: starburst shock with debris, flash to fade (7 frames, 32x32, center 16,16).
defFx('impact_kinetic', 7, 18, 32, 32, 16, 16, (g, k, t) => {
  const A = R.kin, e = ease(t);
  if (k < 2) disc(g, 16, 16, 5 - k, A, 1, 0.5);
  if (k === 0) disc(g, 16, 16, 3, [WHITE, WHITE], 1, 1);
  const spikes = 8;
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * Math.PI * 2 + 0.2, long = i % 2 === 0;
    const r0 = 2 + e * 8, r1 = r0 + (long ? 7 : 4) * (1 - t * 0.7);
    if (k < 6) ray(g, 16, 16, a, r0, r1, pick(A, 1 - t * 0.8));
  }
  for (let i = 0; i < 6; i++) { // debris chunks fly out and drop
    const a = rnd(i, 1, 7) * 6.28, d = 4 + e * (9 + rnd(i, 2, 7) * 6);
    if (k > 1 && k < 6) px(g, 16 + Math.cos(a) * d, 16 + Math.sin(a) * d + t * t * 5, pick(R.steel, 0.8 - t * 0.4));
  }
  if (k >= 1 && k <= 3) spark(g, 16, 16, 3 - k, A);
});

// Thermal: fireball bloom then smoke-dark collapse (8 frames, 40x40).
defFx('burst_thermal', 8, 16, 40, 40, 20, 22, (g, k, t) => {
  const O = R.therm, grow = k < 4 ? 5 + k * 3.2 : 15 - (k - 4) * 1.5;
  if (k < 7) {
    for (let i = 0; i < 7; i++) { // lobes
      const a = (i / 7) * 6.28 + k * 0.4, rr = grow * (0.55 + rnd(i, k, 3) * 0.3);
      disc(g, 20 + Math.cos(a) * grow * 0.45, 22 + Math.sin(a) * grow * 0.4 - k * 0.7, rr * 0.62, O, 1 - t * 0.55, 0.1);
    }
    disc(g, 20, 22 - k * 0.5, grow * 0.55, R.amber, 1 - t * 0.6, 0.35);
    if (k < 5) disc(g, 20, 22, Math.max(1, 5 - k), [WHITE, WHITE], 1, 1);
  } else for (let i = 0; i < 5; i++) px(g, 12 + i * 4 + rnd(i, 9, 2) * 2, 8 - rnd(i, 8, 2) * 3, pick(O, 0.25));
  for (let i = 0; i < 5; i++) if (k > 1 && k < 7) px(g, 20 + (rnd(i, 4, 5) - 0.5) * 34 * ease(t), 22 - rnd(i, 5, 5) * 20 * ease(t), pick(R.amber, 0.9));
});

// Embers: lingering burn motes rising off the target (6 frames, 24x32).
defFx('embers', 6, 10, 24, 32, 12, 24, (g, k, t) => {
  for (let i = 0; i < 9; i++) {
    const x = 5 + rnd(i, 1, 9) * 14 + Math.sin(k * 0.9 + i) * 1.5, y0 = 26 - rnd(i, 2, 9) * 8;
    const y = y0 - (k + rnd(i, 3, 9) * 3) * 3, u = clamp01(1 - ((y0 - y) / 22));
    if (y > 1) { px(g, x, y, pick(R.therm, 0.35 + u * 0.65)); if (u > 0.7 && i % 2) px(g, x, y + 1, pick(R.therm, 0.3)); }
  }
});

// Cryo shards: crystal spikes shooting out and shattering (7 frames, 36x36).
defFx('shards_cryo', 7, 16, 36, 36, 18, 18, (g, k, t) => {
  const C = R.cryo;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.28 + 0.3, len = (3 + (i % 3) * 3) * (k < 4 ? ease(k / 3) : 1), r0 = 2 + (k > 3 ? (k - 3) * 3.5 : 0);
    if (k === 6 && i % 2) continue;
    ray(g, 18, 18, a, r0, r0 + len, pick(C, 0.55));
    ray(g, 18, 18, a + 0.12, r0 + 1, r0 + len * 0.7, pick(C, 0.9));
    px(g, 18 + Math.cos(a) * (r0 + len + 1), 18 + Math.sin(a) * (r0 + len + 1), WHITE);
  }
  if (k < 3) disc(g, 18, 18, 4 - k, C, 1, 0.5);
  if (k >= 3) for (let i = 0; i < 6; i++) px(g, 18 + (rnd(i, 1, 4) - 0.5) * 30 * ease(t), 18 + (rnd(i, 2, 4) - 0.5) * 30 * ease(t) + (k - 3) * 1.5, pick(C, 0.8));
});

// Frost: ice crust creeping up the target, then glinting (6 frames, 28x32).
defFx('frost', 6, 10, 28, 32, 14, 16, (g, k, t) => {
  const C = R.cryo;
  for (let y = 0; y < 32; y++) for (let x = 0; x < 28; x++) {
    const dx = (x - 14) / 11, dy = (y - 17) / 14, d = Math.hypot(dx, dy * 0.9);
    const edge = d > 0.78 && d < 1.0 + rnd(x, y, 1) * 0.1;
    const grow = clamp01(k / 3), reach = (1 - (y - 3) / 28);
    if (!edge || rnd(x, y, 6) > grow * 1.15 - (1 - reach) * 0.5) continue;
    plot(g, x, y, pick(C, 0.25 + rnd(x, y, 2) * 0.55 + (x + y < 30 ? 0.15 : 0)));
  }
  if (k >= 3) for (let i = 0; i < 3; i++) if ((k + i) % 3 === 0) spark(g, 6 + i * 8, 8 + (i % 2) * 14, 1 + (k % 2), C);
  line(g, 4, 28, 24, 28, pick(C, 0.35));
});

// Ion: forked lightning arcs crackling across the target (6 frames, 36x40).
defFx('arc_ion', 6, 20, 36, 40, 18, 20, (g, k) => {
  const V = R.ion;
  for (let b = 0; b < 3; b++) {
    let x = 18 + (b - 1) * 7, y = 2;
    const pts: [number, number][] = [[x, y]];
    for (let s = 0; s < 7; s++) { x += (rnd(b * 9 + s, k, 11) - 0.5) * 9; y += 5; pts.push([Math.max(2, Math.min(33, x)), y]); }
    for (let s = 0; s < pts.length - 1; s++) {
      const [x0, y0] = pts[s]!, [x1, y1] = pts[s + 1]!;
      line(g, x0 - 1, y0, x1 - 1, y1, pick(V, 0.45));
      line(g, x0 + 1, y0, x1 + 1, y1, pick(V, 0.45));
    }
    for (let s = 0; s < pts.length - 1; s++) line(g, pts[s]![0], pts[s]![1], pts[s + 1]![0], pts[s + 1]![1], s % 2 ? WHITE : pick(V, 1));
    if (k % 2 === b % 2) { const m = pts[3]!; line(g, m[0], m[1], m[0] + (b - 1) * 7 + 6, m[1] + 6, pick(V, 0.85)); }
  }
  for (let i = 0; i < 5; i++) spark(g, 4 + Math.floor(rnd(i, k, 13) * 28), 4 + Math.floor(rnd(k, i, 14) * 32), 0, V);
});

// Signal: broadcast rings with a bright wave dot pattern (7 frames, 40x40).
defFx('ring_signal', 7, 14, 40, 40, 20, 20, (g, k, t) => {
  const M = R.sig;
  for (let i = 0; i < 3; i++) {
    const r = 3 + (k - i * 2) * 3;
    if (r < 3 || r > 19) continue;
    const u = 1 - clamp01((k - i * 2) / 6) * 0.6;
    for (let a = 0; a < 6.28; a += 0.05) {
      if (Math.floor(a * 6) % 5 === i) continue; // gaps give a broadcast wave look
      px(g, 20 + Math.cos(a) * r, 20 + Math.sin(a) * r * 0.9, pick(M, u));
      if (r > 5) px(g, 20 + Math.cos(a) * (r - 1), 20 + Math.sin(a) * (r - 1) * 0.9, pick(M, u * 0.5));
    }
  }
  if (k < 4) spark(g, 20, 20, 3 - k, M);
});

// Glitch: displaced scanline slabs and magenta static (6 frames, 32x32).
defFx('glitch', 6, 14, 32, 32, 16, 16, (g, k) => {
  const M = R.sig;
  for (let y = 2; y < 30; y += 2) {
    const h = rnd(y, k, 21);
    if (h < 0.45) continue;
    const off = Math.floor((rnd(y, k, 22) - 0.5) * 16), len = 4 + Math.floor(rnd(y, k, 23) * 14);
    const col = h > 0.85 ? WHITE : h > 0.65 ? pick(R.cryo, 0.7) : pick(M, 0.6 + rnd(y, k, 24) * 0.4);
    for (let x = 0; x < len; x++) { px(g, 16 + off + x - len / 2, y, col); px(g, 16 + off + x - len / 2, y + 1, pick(M, 0.25)); }
  }
  for (let i = 0; i < 8; i++) px(g, rnd(i, k, 25) * 32, rnd(k, i, 26) * 32, i % 3 ? pick(M, 0.9) : WHITE);
});
