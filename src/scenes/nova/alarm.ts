// The base clock (14:00 -> 18:00, one game minute per sim second of free roam), the 17:30 nudge (non-blocking PA),
// the 18:00 alarm (camera on Station X, sirens, red strobes on every building, the PA call, crowd to shelter) and
// the Station X compound's sweeping searchlights.

import * as THREE from 'three';
import { camFollow, camPan, disposeTree, shake, type Co, type UI } from '@/engine';
import { getBeat } from '@/data/story';
import { advanceMinutes, gs, isFlag, log, setFlag, setObjective, sfxSafe } from '@/game';
import { recordComm } from '@/game/ext/ship';
import { Beam, bulb, playBeat } from './kit';
import { P } from './map';
import type { NovaScene } from './index';

export const ALARM_MINUTES = 18 * 60;
const RED = new THREE.Color('#ff3040');

interface AlarmFx {
  bulbs: THREE.Mesh[];
  beams: { b: Beam; tx: number; tz: number; ph: number; pool: { x: number; z: number } }[];
  hemi: THREE.Color;
  sirenT: number;
}
const FX = new WeakMap<NovaScene, AlarmFx>();

function fx(sc: NovaScene): AlarmFx {
  let f = FX.get(sc);
  if (f) return f;
  f = { bulbs: [], beams: [], hemi: sc.renderer.hemi.color.clone(), sirenT: 0 };
  FX.set(sc, f);
  // red strobes over every building's door side (hidden until the alarm)
  for (const b of sc.nm.built) {
    const s = b.spec;
    const m = bulb(sc.renderer.world, (s.x0 + s.x1 + 1) / 2, s.h + 0.35, s.z1 + 0.9, '#ff2a3a', 0.14, 4);
    m.visible = false;
    f.bulbs.push(m);
  }
  // searchlights on the watchtowers sweep the Station X yard
  if (sc.mode !== 'hub') {
    P.towers.forEach((t, i) => {
      const b = new Beam(sc.renderer.world, '#fff2c8', 0.07, 0.42);
      const pool = { x: t.x, z: t.z + 4 };
      f!.beams.push({ b, tx: t.x, tz: t.z, ph: i * 1.7, pool });
      sc.dir.add({ x: 0, y: 2.2, z: 0, color: '#fff0c0', intensity: 3.2, range: 6, tag: 'search', at: () => pool });
    });
  }
  sc.cleanups.push(() => {
    for (const m of f!.bulbs) {
      m.removeFromParent();
      disposeTree(m);
    }
    for (const b of f!.beams) {
      b.b.group.removeFromParent();
      disposeTree(b.b.group);
    }
    FX.delete(sc);
  });
  return f;
}

export function tickClock(sc: NovaScene, dt: number): void {
  if (!isFlag('suit_issued') || sc.inCutscene || sc.ui.blocking) return;
  sc.clockAcc += dt;
  while (sc.clockAcc >= 1) {
    sc.clockAcc -= 1;
    advanceMinutes(1);
    const m = gs().clock.minutes;
    if (m === 17 * 60 + 30 && sc.once('nova_clock_nudged')) {
      const l = getBeat('nova_clock_nudge')[0] as { t: string | string[] } | undefined;
      sc.pa.push('OKAFOR', Array.isArray(l?.t) ? l!.t.join(' ') : (l?.t ?? 'Base clock says it is getting late.'), '#b8c77a');
    }
    if (!isFlag('alarm') && m >= ALARM_MINUTES && gs().clock.day === 1) fireAlarm(sc);
  }
}

export function fireAlarm(sc: NovaScene): void {
  setFlag('alarm');
  log('story', 'At 18:00 base time the alarm sounded: report to Station X.');
  recordComm('sx_0a');
  applyAlarm(sc, true);
}

export function applyAlarm(sc: NovaScene, fresh: boolean): void {
  sc.hudOpts = { ...sc.hudOpts, clock: true, alarm: true };
  sc.restoreTiles(sc.nm.gate);
  sc.patchTiles(sc.nm.gate, { walk: true });
  for (const m of fx(sc).bulbs) m.visible = true;
  for (const [i, b] of sc.nm.built.entries())
    sc.dir.add({ x: (b.spec.x0 + b.spec.x1 + 1) / 2, y: b.spec.h + 0.4, z: b.spec.z1 + 1.2, color: '#ff2a3a', intensity: 5, range: 7, tag: 'strobe', bias: 1, k: (t) => (Math.sin(t * 7 + i) > 0.2 ? 1 : 0.05) });
  try {
    sc.audio.playMusic('alarm');
  } catch {
    /* optional */
  }
  setObjective('Report to {c:red}Station X{/c}', { scene: 'nova', x: P.sxDoor.x, z: P.sxDoor.z });
  if (fresh) sc.cutscene(alarmScene(sc), 'alarm');
}

function* alarmScene(sc: NovaScene): Co {
  const p = sc.player!;
  sfxSafe('alarm_siren');
  sc.ui.flash('#ff2a3a', 0.35);
  yield* shake(0.15, 0.5);
  sc.camera.follow = null;
  yield* camPan(P.sxDoor.x, P.sxDoor.z + 2, sc.engine.fast ? 0 : 1.6);
  yield* playBeat(sc, getBeat('nova_alarm'));
  yield* camPan(p.x, p.z, sc.engine.fast ? 0 : 1.0);
  yield* camFollow(p, 0);
  sc.engine.ui.toast('ALERT: report to Station X', 'i_alert');
}

export function tickAlarm(sc: NovaScene, dt: number): void {
  const f = fx(sc);
  // searchlights: slow sweeps (faster and brighter during the alarm)
  const alarm = isFlag('alarm') && sc.mode === 'prologue';
  for (const b of f.beams) {
    const sp = alarm ? 0.9 : 0.45;
    const a = sc.t * sp + b.ph;
    b.pool.x = THREE.MathUtils.clamp(55.5 + Math.sin(a) * 7.5, 47, 63.5);
    b.pool.z = THREE.MathUtils.clamp(12 + Math.cos(a * 0.8 + b.ph) * 8, 2.5, 22);
    b.b.set({ x: b.tx + 0.35, y: 4.1, z: b.tz }, b.pool, alarm ? 1.3 : 1.1);
    b.b.setOpacity(alarm ? 0.05 : 0.035, alarm ? 0.5 : 0.38);
  }
  if (!alarm) return;
  sc.alarmT += dt;
  const k = 0.5 + 0.5 * Math.sin(sc.alarmT * 4);
  sc.renderer.hemi.color.copy(f.hemi).lerp(RED, 0.4 * k);
  const on = Math.sin(sc.alarmT * 7) > 0.2;
  for (const m of f.bulbs) m.visible = on;
  f.sirenT -= dt;
  if (f.sirenT <= 0 && !sc.inCutscene) {
    f.sirenT = 6;
    sfxSafe('alarm_siren', { volume: 0.55 });
    if (sc.once('nova_alarm_pa2')) sc.pa.push('BASE PA', 'Repeat: all Specialists report to Station X. East compound. Now.', '#ff5a5f');
  }
}

export function alarmHud(sc: NovaScene, ui: UI): void {
  if (!isFlag('alarm') || sc.mode !== 'prologue' || sc.inCutscene) return;
  const a = 0.25 + 0.25 * Math.sin(sc.alarmT * 4);
  ui.rect(0, 0, ui.w, 3, '#ff2a3a', a * 2);
  ui.rect(0, ui.h - 3, ui.w, 3, '#ff2a3a', a * 2);
  ui.rect(0, 0, 3, ui.h, '#ff2a3a', a);
  ui.rect(ui.w - 3, 0, 3, ui.h, '#ff2a3a', a);
}
