// Special FX: core projectile, sync ring, level-up, swap beam, charge glow.
import { line, plot } from '../lib/index';
import { R, WHITE, clamp01, defFx, disc, ease, pick, px, ray, ring, rnd, spark } from './fxkit';

// Logic Core: a spinning hex-faced core with a bright cyan seam (6 frames, 16x16, tumbling).
defFx('core_projectile', 6, 18, 16, 16, 8, 8, (g, k) => {
  const C = R.cryo, S = R.steel, ph = (k / 6) * Math.PI * 2;
  disc(g, 8, 8, 5.4, S, 0.85, 0.15);
  const w = Math.abs(Math.cos(ph)); // face-on width shrinks as the core turns
  for (let y = 4; y <= 12; y++) for (let x = 0; x < 16; x++) {
    const dx = (x - 8) / 5, dy = (y - 8) / 5;
    if (dx * dx + dy * dy > 1) continue;
    if (Math.abs(y - 8) <= 1 && Math.abs(dx) < 0.9) plot(g, x, y, pick(C, 0.65 + (Math.abs(y - 8) === 0 ? 0.35 : 0)));
  }
  const bx = 8 + Math.sin(ph) * 3.2;
  for (let y = 5; y <= 11; y++) plot(g, Math.round(bx), y, pick(S, 0.1 + 0.2 * w));
  px(g, 6, 5, WHITE); px(g, 7, 5, pick(S, 1)); px(g, 5, 6, pick(S, 1));
  px(g, 10 - (k % 2), 11, pick(S, 0.1));
});

// Sync ring: reboot handshake, two counter-rotating dashed ellipses closing in (8 frames, 40x32).
defFx('sync_ring', 8, 12, 40, 32, 20, 16, (g, k, t) => {
  const C = R.cryo, r = 16 - ease(t) * 6;
  for (let j = 0; j < 2; j++) for (let a = 0; a < 6.28; a += 0.04) {
    const aa = a + (j ? -1 : 1) * k * 0.45;
    if (Math.floor((a * 5) / 6.28 * 2) % 2 === j) continue;
    const rr = j ? r - 3 : r;
    px(g, 20 + Math.cos(aa) * rr, 16 + Math.sin(aa) * rr * 0.62, pick(C, j ? 0.6 : 1));
  }
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + k * 0.45; spark(g, Math.round(20 + Math.cos(a) * r), Math.round(16 + Math.sin(a) * r * 0.62), k > 5 ? 1 : 0, C); }
  if (k >= 6) disc(g, 20, 16, k - 4, [pick(C, 0.4), WHITE], 1, 0.6);
});

// Level up: golden rays fanning up from the feet, then fading (8 frames, 40x48, anchor at feet).
defFx('level_up_rays', 8, 12, 40, 48, 20, 44, (g, k, t) => {
  const A = R.amber, e = ease(clamp01(t * 1.4));
  for (let i = -4; i <= 4; i++) {
    const a = -Math.PI / 2 + i * 0.2, len = (10 + (i % 2 ? 0 : 8)) * e, r0 = 3 + e * 5;
    if (k < 7) ray(g, 20, 44, a, r0, r0 + len, pick(A, 0.95 - Math.abs(i) * 0.08 - t * 0.4));
  }
  ring(g, 20, 44, 6 + e * 10, 1, A, 0.5, 0.9, 3);
  for (let i = 0; i < 5; i++) { const y = 42 - ((k * 4 + i * 7) % 36); spark(g, 8 + Math.floor(rnd(i, 7, 61) * 24), y, y % 2, A); }
});

// Swap beam: teleport column: scan lines collapse to a bright shaft (7 frames, 24x48, anchor at feet).
defFx('swap_beam', 7, 16, 24, 48, 12, 44, (g, k, t) => {
  const C = R.cryo, wd = k < 3 ? 2 + k * 3 : 9 - (k - 3) * 2, hh = k < 2 ? 18 + k * 12 : 42;
  for (let y = 44 - hh; y < 46; y++) {
    const edge = (y - (44 - hh)) / hh, w = Math.max(1, Math.round(wd * (0.5 + 0.5 * edge) * (k > 4 ? 0.7 : 1)));
    for (let x = -w; x <= w; x++) {
      if ((y + k) % 3 === 0 && Math.abs(x) === w) continue;
      plot(g, 12 + x, y, Math.abs(x) <= w * 0.35 ? WHITE : pick(C, 0.9 - Math.abs(x) / (w + 1) * 0.6));
    }
  }
  for (let i = 0; i < 6; i++) px(g, 6 + rnd(i, 1, 71) * 12, 44 - ((k * 6 + i * 9) % 40), pick(C, 1));
  line(g, 4, 45, 20, 45, pick(C, 0.4));
});

// Charge glow: energy motes drawn into a pulsing orb (6 frames, 32x32).
defFx('charge_glow', 6, 12, 32, 32, 16, 16, (g, k, t) => {
  const O = R.amber;
  disc(g, 16, 16, 3 + t * 6, O, 0.8 + t * 0.2, 0.2);
  if (k > 1) disc(g, 16, 16, 1 + t * 3, [WHITE, WHITE], 1, 1);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.28 + k * 0.3, d = 15 * (1 - ((k + i * 0.5) % 6) / 6) + 5;
    px(g, 16 + Math.cos(a) * d, 16 + Math.sin(a) * d * 0.9, i % 2 ? WHITE : pick(O, 1));
    px(g, 16 + Math.cos(a) * (d + 1.5), 16 + Math.sin(a) * (d + 1.5) * 0.9, pick(O, 0.45));
  }
});
