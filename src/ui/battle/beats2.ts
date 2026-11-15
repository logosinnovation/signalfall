// Beats for swaps, reboots, withdraws, XP and level-ups, Command and Assist.
import { COLORS, type UI } from '../../engine';
import { battleFx } from '../../art/battle/index';
import { statsOf, type TurnEvent } from '../../systems/battle';
import { GOLD, GOOD } from '../kit';
import { jingle, sfx } from './audio';
import { playFx, say, tween, visFor } from './beats';
import type { BGen } from './co';
import { PX } from './layout';
import { sheetFor, visOf } from './model';
import { phaseBeat, showBanner } from './banner';
import type { View } from './view';

/** Integrity the incoming robot had before the rest of this turn hit it. */
function preHp(uid: string, rest: TurnEvent[], now: number): number {
  for (const e of rest) {
    if (e.t === 'damage' && e.target.uid === uid) return e.integrity + e.amount;
    if (e.t === 'heal' && e.target.uid === uid) return e.integrity - e.amount;
  }
  return now;
}

export function* swapBeat(v: View, ev: Extract<TurnEvent, { t: 'swap' }>, rest: TurnEvent[]): BGen {
  const f = ev.side === 'player' ? v.b.player[ev.index] : v.b.enemy[ev.index];
  if (!f) return;
  const old = visFor(v, ev.side);
  const box = ev.side === 'player' ? v.pBox : v.eBox;
  const foot = v.L.ground;
  const ax = ev.side === 'player' ? v.L.px : v.L.ex;
  if (ev.side === 'player') {
    sfx('battle_swap', { volume: 0.8 });
    if (old.pose !== 'down') {
      v.fx.play('swap_beam', ax, foot);
      yield* tween(v, 0.3, (k) => (old.beam = 1 - k));
    } else yield* tween(v, 0.3, (k) => (old.alpha = 1 - k));
  } else if (old.alpha > 0) yield* tween(v, 0.25, (k) => (old.alpha = 1 - k));
  void box;
  const nv = visOf(f, ev.side);
  const hp = preHp(f.unit.uid, rest, f.unit.integrity);
  nv.hp = nv.shown = nv.ghost = hp;
  if (ev.side === 'enemy') {
    v.e = nv;
    const total = v.b.enemy.length;
    if (v.b.setup.kind === 'warden') {
      // the Warden reconfigures: it beams back in as its next form
      nv.beam = 0;
      yield* phaseBeat(v, ev.index, total, nv.name);
      v.fx.play('swap_beam', ax, foot);
      yield* tween(v, 0.7, (k) => (nv.beam = k));
      nv.beam = 1;
      v.quake = 6;
    } else {
      nv.dx = 220;
      sfx('battle_start', { volume: 0.5 });
      showBanner(v, `${total - ev.index} LEFT`, `${nv.name} steps in`, '#ff8a8f', 1.3);
      yield* tween(v, 0.4, (k) => (nv.dx = 220 * (1 - k) * (1 - k)));
      nv.dx = 0;
      v.quake = 3;
    }
  } else {
    v.p = nv;
    nv.beam = 0;
    v.fx.play('swap_beam', ax, foot);
    yield* tween(v, 0.32, (k) => (nv.beam = k));
    nv.beam = 1;
  }
  yield* say(v, ev.text);
}

/** The Logic Core in flight + the odds bar while the sync ring pulses. */
function coreOverlay(st: { x: number; y: number; on: boolean; odds: number; fill: number }) {
  return (ui: UI, v: View): void => {
    if (st.on) {
      const f = battleFx('core_projectile');
      if (f) {
        const img = f.frames[Math.floor(v.t * f.fps) % f.frames.length]!;
        ui.image(img, Math.round(st.x - f.ax * PX), Math.round(st.y - f.ay * PX), { scale: PX });
      } else {
        ui.rect(st.x - 5, st.y - 5, 10, 10, COLORS.accent);
        ui.rect(st.x - 3, st.y - 3, 6, 6, '#ffffff');
      }
    }
    // odds bar under the enemy panel
    const r = v.L.enemy;
    const y = r.y + r.h + 12;
    ui.panel(r.x, y, r.w, 22, { accent: '#ff7ae6' });
    ui.text('REBOOT SYNC', r.x + 6, y + 4, { font: 'small', color: '#ff7ae6' });
    ui.text(`${Math.round(st.odds * 100)}%`, r.x + r.w - 6, y + 4, { font: 'small', align: 'right', color: GOLD });
    ui.bar(r.x + 6, y + 12, r.w - 12, 6, st.fill, 1, '#ff7ae6', { segments: 3 });
  };
}

let coreSt = { x: 0, y: 0, on: false, odds: 0, fill: 0 };

export function* rebootTry(v: View, ev: Extract<TurnEvent, { t: 'reboot_try' }>, rest: TurnEvent[]): BGen {
  const ok = rest.some((e) => e.t === 'reboot_ok');
  coreSt = { x: v.pBox.cx, y: v.pBox.cy, on: true, odds: ev.chance, fill: 0 };
  v.overlay = coreOverlay(coreSt);
  yield* say(v, ev.text, 0.1);
  sfx('core_launch', { volume: 0.9 });
  const x0 = v.pBox.cx, y0 = v.pBox.top, x1 = v.eBox.cx, y1 = v.eBox.cy;
  yield* tween(v, 0.7, (k) => {
    coreSt.x = x0 + (x1 - x0) * k;
    coreSt.y = y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * 70;
  });
  coreSt.on = false;
  v.e.flash = 0.2;
  const pulses = ok ? 3 : Math.max(1, Math.min(2, Math.round(ev.chance * 3)));
  for (let i = 0; i < pulses; i++) {
    if (!v.fx.play('sync_ring', v.eBox.cx, v.eBox.cy)) v.fx.burst(v.eBox.cx, v.eBox.cy, 18, ['#ff7ae6', '#6fe6ff'], { speed: 80, g: 0 });
    sfx('relay_tune', { volume: 0.6, pitch: 1 + i * 0.12 });
    const from = coreSt.fill;
    yield* tween(v, 0.55, (k) => (coreSt.fill = from + (1 / 3) * k));
    v.e.shake = 0.4;
    yield v.instant ? 0 : 0.15;
  }
}

export function* rebootOk(v: View, ev: Extract<TurnEvent, { t: 'reboot_ok' }>): BGen {
  const e = v.e;
  v.fx.play('restore_burst', v.eBox.cx, v.eBox.cy);
  v.fx.burst(v.eBox.cx, v.eBox.cy, 30, ['#ffffff', '#6fe6ff', '#a6e07a', '#ffe2a8'], { speed: 130, g: 40 });
  e.flash = 0.4;
  e.sheet = sheetFor(e.speciesId, false);
  e.hushed = false;
  e.pose = 'idle';
  e.dy = 0;
  sfx('robot_reboot', { volume: 0.9 });
  sfx(`robot_beep_engineer`, { volume: 0.6, pitch: 1.3 });
  jingle('robot_rebooted');
  v.overlay = null;
  v.fx.pop('Rebooted!', v.eBox.cx, v.eBox.top - 20, GOOD, true, 1.6);
  yield* say(v, ev.text, 0.9);
  v.fx.play('swap_beam', v.L.ex, v.L.ground);
  yield* tween(v, 0.4, (k) => (e.beam = 1 - k));
}

export function* rebootFail(v: View, ev: Extract<TurnEvent, { t: 'reboot_fail' }>): BGen {
  sfx('static_burst', { volume: 0.8 });
  v.fx.play('glitch', v.eBox.cx, v.eBox.cy);
  v.fx.burst(v.eBox.cx, v.eBox.cy, 26, ['#7a849c', '#d6dde9', '#ff7ae6'], { speed: 110, g: 200 });
  v.e.shake = 1;
  v.overlay = null;
  // as loud as a success: a red static flash and a big callout, then the Hush settles back over it
  v.tint = { color: '#ff3d6a', t: 0, dur: 0.35 };
  v.quake = 3;
  v.e.flash = 0.2;
  v.fx.pop('SYNC FAILED', v.eBox.cx, v.eBox.top - 20, '#ff8a8f', true, 1.6);
  yield* say(v, ev.text, 0.8);
}

export function* withdrawBeat(v: View, ev: Extract<TurnEvent, { t: 'withdraw_ok' | 'withdraw_fail' }>): BGen {
  const p = v.p;
  sfx('battle_withdraw', { volume: 0.8 });
  if (ev.t === 'withdraw_ok') yield* tween(v, 0.45, (k) => (p.dx = -k * k * 320));
  else yield* tween(v, 0.3, (k) => (p.dx = -Math.sin(k * Math.PI) * 26));
  if (ev.t === 'withdraw_fail') p.dx = 0;
  yield* say(v, ev.text);
}

export function* xpBeat(v: View, ev: Extract<TurnEvent, { t: 'xp' }>): BGen {
  if (ev.uid === v.p.uid) {
    const from = v.p.xp, to = from + ev.amount;
    let ticks = 0;
    yield* tween(v, Math.min(1, 0.3 + ev.amount / 200), (k) => {
      v.p.xp = Math.round(from + (to - from) * k);
      if (Math.floor(k * 8) > ticks) {
        ticks = Math.floor(k * 8);
        sfx('xp_tick', { volume: 0.4, pitch: 1 + k * 0.4 });
      }
    });
  }
  yield* say(v, ev.text, 0.3);
}

const SHORT: Record<string, string> = { Integrity: 'INT', Attack: 'ATK', Defense: 'DEF', Tech: 'TEC', Shielding: 'SHD', Speed: 'SPD' };

export function* levelBeat(v: View, ev: Extract<TurnEvent, { t: 'level_up' }>): BGen {
  const f = v.b.player.find((x) => x.unit.uid === ev.uid);
  jingle('level_up');
  if (ev.uid === v.p.uid) {
    v.p.level = ev.level;
    v.fx.play('level_up_rays', v.L.px, v.L.ground);
    v.p.flash = 0.3;
  }
  if (f) {
    const a = statsOf({ ...f.unit, level: ev.level - 1 }), b = statsOf({ ...f.unit, level: ev.level });
    const rows: [string, number, number][] = [
      ['Integrity', a.integrity, b.integrity], ['Attack', a.attack, b.attack], ['Defense', a.defense, b.defense],
      ['Tech', a.tech, b.tech], ['Shielding', a.shielding, b.shielding], ['Speed', a.speed, b.speed],
    ];
    // a flat two-row panel over the idle command bar: it never covers either robot, on any screen shape
    v.overlay = (ui: UI, vv: View) => {
      const L = vv.L, cols = 3;
      const x = L.bar.x, w = L.bar.w, y = L.bar.y - 1, h = L.h - y - 3;
      const cw = Math.floor((w - 12) / cols);
      ui.panel(x, y, w, h, { accent: GOLD, solid: true, title: `LEVEL ${ev.level}` });
      rows.forEach(([n, o, nn], i) => {
        const cx = x + 8 + (i % cols) * cw, yy = y + 6 + Math.floor(i / cols) * 11;
        // tight columns (portrait / narrow) use the short stat tags
        ui.text(cw < 112 ? SHORT[n] ?? n : n, cx, yy, { color: COLORS.dim });
        ui.text(`${nn}`, cx + cw - 30, yy, { align: 'right', color: COLORS.text });
        ui.text(`+${nn - o}`, cx + cw - 8, yy, { align: 'right', color: nn > o ? GOOD : COLORS.muted });
      });
    };
  }
  yield* say(v, ev.text, 1.4);
  v.overlay = null;
}

export function* commandBeat(v: View, ev: Extract<TurnEvent, { t: 'command' }>): BGen {
  if (ev.id === 'scan' || ev.id === 'expose') {
    sfx('scan', { volume: 0.8 });
    playFx(v, ev.id === 'scan' ? 'signal_wave' : 'debuff', 'signal', 'enemy');
    v.revealed = true;
  } else if (ev.id === 'overcharge') {
    sfx('move_charge', { volume: 0.9 });
    v.fx.play('charge_glow', v.pBox.cx, v.pBox.cy, { loop: 2 });
  } else {
    sfx('build', { volume: 0.7 });
    playFx(v, 'heal', 'kinetic', 'player');
  }
  v.fx.pop(ev.name, v.pBox.cx, v.pBox.top - 14, COLORS.accent);
  yield* say(v, ev.text, 0.4);
}

export function* assistBeat(v: View, ev: Extract<TurnEvent, { t: 'assist' }>): BGen {
  sfx('robot_beep_scout', { volume: 0.6 });
  v.fx.burst(0, v.pBox.cy - 30, 30, ['#ff7ae6', '#ffffff'], { speed: 30, g: 0, spread: 2 });
  v.fx.pop('ASSIST', v.pBox.cx, v.pBox.top - 18, '#ff7ae6', true, 1.2);
  yield* say(v, ev.text, 0.4);
}
