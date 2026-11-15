// Enemy arrival by engagement kind: wild robots slide in; Guardians beam down with a quake; a Lighthouse Guardian
// descends in a column of beacon light; the Warden wakes in the dark; boarders come through a breach under red alert.
import type { UI } from '../../engine';
import { bannerBeat } from './banner';
import { sfx } from './audio';
import { tween } from './beats';
import type { BGen } from './co';
import type { View } from './view';

/** A vertical column of light over the enemy anchor (k = 0..1 open, fades with fade). */
function lightColumn(st: { k: number; fade: number; color: string }) {
  return (ui: UI, v: View): void => {
    const a = st.fade;
    if (a <= 0) return;
    const w = Math.round(30 + 50 * st.k);
    const x = v.L.ex - w / 2;
    const h = Math.round(v.L.ground * st.k);
    ui.rect(x, 0, w, h, st.color, 0.22 * a);
    ui.rect(x + w / 4, 0, w / 2, h, st.color, 0.3 * a);
    ui.rect(v.L.ex - 2, 0, 4, h, '#ffffff', 0.7 * a);
    if (st.k >= 1) ui.rect(x - 20, v.L.ground - 4, w + 40, 6, st.color, 0.5 * a);
  };
}

export function* enemyArrival(v: View, kind: string, title: string): BGen {
  const e = v.e;
  if (kind === 'lighthouse') {
    const st = { k: 0, fade: 1, color: '#ffe08a' };
    v.overlay = lightColumn(st);
    sfx('crystal_hum', { volume: 0.8 });
    yield* tween(v, 0.5, (k) => (st.k = k));
    sfx('explosion_big', { volume: 0.5 });
    yield* tween(v, 0.9, (k) => (e.beam = k));
    e.beam = 1;
    v.quake = 6;
    v.tint = { color: '#ffe08a', t: 0, dur: 0.6 };
    yield* tween(v, 0.4, (k) => (st.fade = 1 - k));
    v.overlay = null;
    yield* bannerBeat(v, 'LIGHTHOUSE GUARDIAN', title, '#ffe08a', 1.5);
    return;
  }
  if (kind === 'warden') {
    v.tint = { color: '#05060f', t: 0, dur: 1.4 };
    sfx('static_burst', { volume: 0.7 });
    yield v.instant ? 0 : 0.35;
    for (let i = 0; i < 3; i++) {
      v.fx.burst(v.L.ex + (i - 1) * 30, v.L.ground - 50 - i * 14, 14, ['#c08bff', '#ff7ae6'], { speed: 40, g: 0, spread: 6 });
      sfx('robot_powerdown', { volume: 0.4, pitch: 0.6 + i * 0.15 });
      yield v.instant ? 0 : 0.18;
    }
    v.fx.play('swap_beam', v.L.ex, v.L.ground);
    yield* tween(v, 1.0, (k) => (e.beam = k));
    e.beam = 1;
    sfx('explosion_big', { volume: 0.9 });
    v.quake = 11;
    v.tint = { color: '#c08bff', t: 0, dur: 0.7 };
    yield* bannerBeat(v, title.toUpperCase(), `Phase I of ${v.b.enemy.length}`, '#c08bff', 1.8);
    return;
  }
  if (kind === 'guardian') {
    v.fx.play('swap_beam', v.L.ex, v.L.ground);
    v.fx.play('ring_signal', v.L.ex, v.L.ground - 40);
    sfx('explosion_big', { volume: 0.6 });
    yield* tween(v, 0.6, (k) => (e.beam = k));
    e.beam = 1;
    v.quake = 7;
    v.tint = { color: '#ff3d6a', t: 0, dur: 0.5 };
    yield* bannerBeat(v, 'RELAY GUARDIAN', title, '#ff3d6a', 1.3);
    return;
  }
  if (kind === 'boarding') {
    sfx('hull_breach', { volume: 0.8 });
    sfx('alarm_siren', { volume: 0.5 });
    for (let i = 0; i < 2; i++) {
      v.tint = { color: '#ff2a3d', t: 0, dur: 0.3 };
      yield v.instant ? 0 : 0.3;
    }
    v.quake = 5;
    yield* tween(v, 0.4, (k) => (e.dx = 240 * (1 - k) * (1 - k)));
    e.dx = 0;
    yield* bannerBeat(v, 'BOARDERS', `${v.b.enemy.length > 1 ? `${v.b.enemy.length} intruders` : 'Intruder'} on deck`, '#ff5a5a', 1.2);
    return;
  }
  yield* tween(v, 0.45, (k) => (e.dx = 240 * (1 - k) * (1 - k)));
  e.dx = 0;
}

/** Whether this kind beams its enemy in (starts invisible) rather than sliding in from the right. */
export function beamsIn(kind: string): boolean {
  return kind === 'guardian' || kind === 'lighthouse' || kind === 'warden';
}
