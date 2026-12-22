// One animation beat per TurnEvent, played strictly in order. Text goes to the strip (typewriter; confirm hurries).
import { COLORS } from '../../engine';
import { move, type TurnEvent } from '../../systems/battle';
import { GOOD } from '../kit';
import { hitSfx, sfx } from './audio';
import type { BGen } from './co';
import { TYPE_COLOR } from './fxplay';
import { STATUS_COLOR, STATUS_LABEL } from './hud';
import type { Vis } from './model';
import { boxOf, type View } from './view';
import { assistBeat, commandBeat, levelBeat, rebootFail, rebootOk, rebootTry, swapBeat, withdrawBeat, xpBeat } from './beats2';

/** Typewriter line; returns when shown (and held briefly, or until confirm). */
export function* say(v: View, text: string, hold = 0.55): BGen {
  if (!text) return;
  v.line = text;
  v.lineColor = COLORS.text;
  v.reveal = 0;
  if (v.instant) {
    v.reveal = 999;
    yield 0.05;
    return;
  }
  while (v.reveal < text.length) {
    v.reveal += (v.hurry ? 400 : 60) * v.dt * v.rate;
    yield null;
  }
  v.hurry = false;
  let t = 0;
  while (t < hold && !v.hurry) {
    t += v.dt * v.rate;
    yield null;
  }
  v.hurry = false;
}

export function visFor(v: View, side: 'player' | 'enemy'): Vis {
  return side === 'player' ? v.p : v.e;
}

/** Tween helper: k goes 0..1 over sec. */
export function* tween(v: View, sec: number, f: (k: number) => void): BGen {
  if (v.instant) {
    f(1);
    return;
  }
  let t = 0;
  while (t < sec) {
    t += v.dt * v.rate;
    f(Math.min(1, t / sec));
    yield null;
  }
}

const FX_MAP: Record<string, string[]> = {
  kinetic_hit: ['impact_kinetic'], thermal_burst: ['burst_thermal', 'embers'], cryo_shards: ['shards_cryo', 'frost'],
  ion_arc: ['arc_ion'], signal_wave: ['ring_signal', 'glitch'], heal: ['heal_sparkle'], shield: ['shield_hex'],
  buff: ['buff_up'], debuff: ['debuff_down'],
};
const TYPE_FX: Record<string, string> = { kinetic: 'kinetic_hit', thermal: 'thermal_burst', cryo: 'cryo_shards', ion: 'ion_arc', signal: 'signal_wave' };

/** Type effect on a robot box (battleFx frames, procedural particles always on top for punch). */
export function playFx(v: View, fxId: string, type: string, side: 'player' | 'enemy'): void {
  const box = boxOf(v, side);
  const ids = FX_MAP[fxId] ?? FX_MAP[TYPE_FX[type] ?? 'kinetic_hit']!;
  let any = false;
  ids.forEach((id) => (any = v.fx.play(id, box.cx, box.cy, { flip: side === 'player' }) || any));
  const colors = TYPE_COLOR[fxId === 'heal' ? 'heal' : fxId === 'shield' ? 'shield' : fxId === 'buff' ? 'buff' : fxId === 'debuff' ? 'debuff' : type] ?? TYPE_COLOR.kinetic!;
  const up = type === 'thermal' || fxId === 'heal' || fxId === 'buff' ? 90 : 0;
  v.fx.burst(box.cx, box.cy, any ? 10 : 26, colors, { speed: any ? 70 : 120, up, g: up ? -40 : 160, spread: 10 });
}

function* moveBeat(v: View, ev: Extract<TurnEvent, { t: 'move' }>, next: TurnEvent[]): BGen {
  const by = visFor(v, ev.by.side);
  const m = move(ev.move);
  by.energy = Math.max(0, by.energy - ev.cost);
  const selfMove = ev.by.side === ev.target.side || m.category === 'status' && (ev.fx === 'heal' || ev.fx === 'shield' || ev.fx === 'buff');
  const missed = next.find((e) => e.t === 'miss' || e.t === 'damage' || e.t === 'move');
  const dir = ev.by.side === 'player' ? 1 : -1;
  const say1 = say(v, ev.text, 0.15);
  yield* say1;
  by.pose = 'attack';
  by.poseT = 0;
  if (m.category === 'status') sfx('move_charge', { volume: 0.6 });
  if (selfMove) {
    yield* tween(v, 0.18, (k) => (by.dy = -Math.sin(k * Math.PI) * 6));
    playFx(v, ev.fx, ev.type, ev.by.side);
    yield v.instant ? 0 : 0.35;
  } else {
    // lunge toward the foe, impact on contact
    yield* tween(v, 0.14, (k) => (by.dx = dir * k * k * 34));
    if (missed?.t !== 'miss') playFx(v, ev.fx, ev.type, ev.target.side);
    if (missed?.t !== 'miss' && m.category === 'status') sfx(ev.fx === 'debuff' ? 'stat_down' : 'move_charge', { volume: 0.6 });
    yield* tween(v, 0.2, (k) => (by.dx = dir * 34 * (1 - k)));
  }
  by.dx = 0;
  by.dy = 0;
  by.pose = 'idle';
}

function* damageBeat(v: View, ev: Extract<TurnEvent, { t: 'damage' }>, lastType: string): BGen {
  const tv = visFor(v, ev.target.side);
  const box = boxOf(v, ev.target.side);
  tv.ghost = Math.max(tv.ghost, tv.shown);
  tv.hp = ev.integrity;
  tv.max = ev.max;
  tv.ghostHold = 0.45;
  tv.flash = 0.22;
  tv.pose = 'hurt';
  tv.poseT = 0;
  const big = ev.effectiveness > 1 || ev.direct;
  sfx(ev.effectiveness > 1 ? 'hit_overload' : ev.effectiveness < 1 && ev.effectiveness > 0 ? 'hit_dampened' : hitSfx(lastType), { volume: 0.9 });
  if (ev.direct) sfx('hit_direct', { volume: 0.8 });
  v.quake = big ? 6 : 3;
  const away = ev.target.side === 'player' ? -1 : 1;
  v.fx.pop(`-${ev.amount}`, box.cx, box.top - 4, big ? '#ffd166' : '#ffffff', false, 1);
  if (ev.effectiveness > 1) v.fx.pop('Overload!', box.cx, box.top - 22, '#ff8a3d', true, 1.2);
  else if (ev.effectiveness === 0) v.fx.pop('No effect.', box.cx, box.top - 18, COLORS.muted, false, 1.2);
  else if (ev.effectiveness < 1) v.fx.pop('Dampened.', box.cx, box.top - 18, '#9db2d6', false, 1.2);
  if (ev.direct) v.fx.pop('Direct hit!', box.cx, box.top - (ev.effectiveness > 1 ? 40 : 22), '#ffe2a8', ev.effectiveness <= 1, 1.2);
  if (ev.effectiveness > 1) v.tint = { color: '#ff8a3d', t: 0, dur: 0.3 };
  yield* tween(v, 0.1, (k) => (tv.dx = away * k * 10));
  yield* tween(v, 0.22, (k) => (tv.dx = away * 10 * (1 - k)));
  tv.dx = 0;
  if (tv.pose === 'hurt') tv.pose = ev.integrity > 0 ? 'idle' : 'down';
  yield* say(v, ev.text, 0.35);
}

function* missBeat(v: View, ev: Extract<TurnEvent, { t: 'miss' }>): BGen {
  const tv = visFor(v, ev.target.side);
  const box = boxOf(v, ev.target.side);
  sfx('move_miss', { volume: 0.7 });
  v.fx.pop('Miss', box.cx, box.top - 6, COLORS.dim);
  const away = ev.target.side === 'player' ? -1 : 1;
  yield* tween(v, 0.25, (k) => (tv.dx = away * Math.sin(k * Math.PI) * 16));
  tv.dx = 0;
  yield* say(v, ev.text);
}

function* statusBeat(v: View, ev: Extract<TurnEvent, { t: 'status' }>): BGen {
  const tv = visFor(v, ev.target.side);
  const box = boxOf(v, ev.target.side);
  tv.status = ev.status;
  if (ev.status) {
    sfx(`status_${ev.status}`, { volume: 0.8 });
    const c = STATUS_COLOR[ev.status] ?? '#ffffff';
    v.fx.burst(box.cx, box.cy, 18, [c, '#ffffff'], { speed: 60, up: 40, g: -20, spread: 12 });
    v.fx.pop(STATUS_LABEL[ev.status] ?? ev.status, box.cx, box.top - 10, c);
    if (ev.status === 'overheat') v.fx.play('embers', box.cx, box.cy);
    if (ev.status === 'frozen') v.fx.play('frost', box.cx, box.cy);
    if (ev.status === 'shorted') v.fx.play('arc_ion', box.cx, box.cy);
    if (ev.status === 'jammed' || ev.status === 'corroded') v.fx.play('glitch', box.cx, box.cy);
    tv.flash = 0.12;
  } else v.fx.burst(box.cx, box.cy, 12, ['#ffffff', GOOD], { speed: 50, up: 30, g: -30 });
  yield* say(v, ev.text);
}

const STAT_SHORT: Record<string, string> = {
  attack: 'ATK', defense: 'DEF', tech: 'TECH', shielding: 'SHLD', speed: 'SPD', accuracy: 'ACC', evasion: 'EVA', shield: 'SHIELD',
};

function* statBeat(v: View, ev: Extract<TurnEvent, { t: 'stat' }>): BGen {
  const tv = visFor(v, ev.target.side);
  const box = boxOf(v, ev.target.side);
  tv.stages = { ...tv.stages, [ev.stat]: ev.now };
  const up = ev.stages > 0 || ev.stat === 'shield';
  if (ev.stat === 'shield') {
    v.fx.play('shield_hex', box.cx, box.cy);
    sfx('shield_up', { volume: 0.7 });
  } else if (ev.stages !== 0) {
    if (!v.fx.play(up ? 'buff_up' : 'debuff_down', box.cx, box.cy)) {
      v.fx.burst(box.cx, box.cy, 16, up ? TYPE_COLOR.buff! : TYPE_COLOR.debuff!, { speed: 30, up: up ? 80 : -60, g: 0 });
    }
    sfx(up ? 'stat_up' : 'stat_down', { volume: 0.8 });
  }
  const arrows = ev.stat === 'shield' ? '' : (up ? '▲' : '▼').repeat(Math.min(3, Math.abs(ev.stages) || 1));
  v.fx.pop(`${STAT_SHORT[ev.stat] ?? ev.stat} ${arrows}`.trim(), box.cx, box.top - 8, up ? GOOD : '#ff8a8f');
  yield* say(v, ev.text);
}

function* healBeat(v: View, ev: Extract<TurnEvent, { t: 'heal' }>): BGen {
  const tv = visFor(v, ev.target.side);
  const box = boxOf(v, ev.target.side);
  tv.hp = ev.integrity;
  tv.max = ev.max;
  if (!v.fx.play('heal_sparkle', box.cx, box.cy)) v.fx.burst(box.cx, box.cy, 20, TYPE_COLOR.heal!, { speed: 40, up: 70, g: -30 });
  sfx('heal', { volume: 0.7 });
  if (ev.amount > 0) v.fx.pop(`+${ev.amount}`, box.cx, box.top - 4, GOOD);
  yield* say(v, ev.text);
}

function* energyBeat(v: View, ev: Extract<TurnEvent, { t: 'energy' }>): BGen {
  const tv = visFor(v, ev.target.side);
  const box = boxOf(v, ev.target.side);
  tv.energy = ev.energy;
  tv.emax = ev.max;
  if (ev.amount !== 0) v.fx.pop(`${ev.amount > 0 ? '+' : ''}${ev.amount} EN`, box.cx, box.top - 4, '#6fb8ff');
  if (ev.amount > 0) v.fx.play('charge_glow', box.cx, box.cy);
  yield* say(v, ev.text);
}

function* downBeat(v: View, ev: Extract<TurnEvent, { t: 'powered_down' }>): BGen {
  const tv = visFor(v, ev.target.side);
  const box = boxOf(v, ev.target.side);
  tv.hp = 0;
  tv.pose = 'down';
  tv.poseT = 0;
  sfx('robot_powerdown', { volume: 0.9 });
  if (!v.fx.play('powerdown_sparks', box.cx, box.cy)) v.fx.burst(box.cx, box.cy, 24, ['#ffd166', '#ffffff', '#ff8a3d'], { speed: 90 });
  yield* tween(v, 0.35, (k) => (tv.dy = k * 6));
  yield* say(v, ev.text, 0.5);
}

function* itemBeat(v: View, ev: Extract<TurnEvent, { t: 'item' }>): BGen {
  const box = boxOf(v, ev.target.side);
  sfx('pickup', { volume: 0.7 });
  v.fx.burst(box.cx, box.top, 10, ['#ffffff', '#6fe6ff'], { speed: 40, up: 50, g: -20 });
  yield* say(v, ev.text);
}

export interface BeatHooks {
  /** A learn choice is needed now (the modal opens the learn page after the queue). */
  onLearn?: () => void;
}

/** Play a whole turn's events in order. */
export function* playEvents(v: View, evs0: TurnEvent[], hooks: BeatHooks = {}): BGen {
  let lastType = 'kinetic';
  // the reboot verdict plays right after the attempt (the engine lists XP for the rebooted robot first)
  const evs = [...evs0];
  const ti = evs.findIndex((e) => e.t === 'reboot_try');
  const vi = evs.findIndex((e) => e.t === 'reboot_ok' || e.t === 'reboot_fail');
  if (ti >= 0 && vi > ti + 1) evs.splice(ti + 1, 0, evs.splice(vi, 1)[0]!);
  for (let i = 0; i < evs.length; i++) {
    const ev = evs[i]!;
    const rest = evs.slice(i + 1);
    switch (ev.t) {
      case 'move': lastType = ev.type; yield* moveBeat(v, ev, rest); break;
      case 'damage': yield* damageBeat(v, ev, lastType); break;
      case 'miss': yield* missBeat(v, ev); break;
      case 'status': yield* statusBeat(v, ev); break;
      case 'stat': yield* statBeat(v, ev); break;
      case 'heal': yield* healBeat(v, ev); break;
      case 'energy': yield* energyBeat(v, ev); break;
      case 'powered_down': yield* downBeat(v, ev); break;
      case 'swap': yield* swapBeat(v, ev, rest); break;
      case 'reboot_try': yield* rebootTry(v, ev, rest); break;
      case 'reboot_ok': yield* rebootOk(v, ev); break;
      case 'reboot_fail': yield* rebootFail(v, ev); break;
      case 'withdraw_ok': case 'withdraw_fail': yield* withdrawBeat(v, ev); break;
      case 'xp': yield* xpBeat(v, ev); break;
      case 'level_up': yield* levelBeat(v, ev); break;
      case 'learn_move': if (ev.needsChoice) hooks.onLearn?.(); yield* say(v, ev.text, 0.6); break;
      case 'command': yield* commandBeat(v, ev); break;
      case 'assist': yield* assistBeat(v, ev); break;
      case 'item': yield* itemBeat(v, ev); break;
      case 'end': sfx('battle_end', { volume: 0.8 }); yield* say(v, ev.text, 0.6); break;
      default: yield* say(v, (ev as { text: string }).text); break;
    }
  }
}
