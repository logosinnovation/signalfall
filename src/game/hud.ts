// Exploration HUD: health (bottom-left), robot name + integrity/energy, base clock (top-centre) when enabled,
// scrap/fuel (bottom-right) aboard the ship and from Phase 2. The objective tracker (top-left) and toasts
// (top-right) are drawn by the engine. Everything is anchored to ui.w / ui.h.

import type { UI } from '../engine';
import { ROLE_COLOR } from '../contracts/state';
import { clockText, gs } from './game';

export interface HudOpts {
  /** Show the base clock (Nova Galactica). */
  clock?: boolean;
  /** Clock label (default 'BASE TIME'). */
  clockLabel?: string;
  /** Force the scrap/fuel readout (ship). Shown automatically from Phase 2. */
  resources?: boolean;
  /** Alarm state (the clock pulses red). */
  alarm?: boolean;
}

const DIM = '#a9b4c9';
const RED = '#ff5a5f';

export function drawHud(ui: UI, o: HudOpts = {}): void {
  const s = gs();
  const t = ui.t;
  // ── vitals panel ──
  const role = s.player.role;
  const hasRobot = !!role;
  const pw = 128;
  const ph = hasRobot ? 44 : 22;
  const px = 8;
  const py = ui.h - ph - 8;
  ui.panel(px, py, pw, ph, { accent: role ? ROLE_COLOR[role] : undefined });
  const hp = s.player.health;
  const low = hp <= 25;
  ui.icon('i_health', px + 5, py + 3, 1, low ? 0.6 + 0.4 * Math.abs(Math.sin(t * 5)) : 1);
  ui.bar(px + 24, py + 8, 70, 6, hp, 100, low ? RED : '#ff7a7f', { segments: 10 });
  ui.text(`${hp}%`, px + pw - 6, py + 7, { font: 'small', align: 'right', color: low ? RED : '#f2f5fb' });
  if (hasRobot) {
    const rc = ROLE_COLOR[role];
    ui.rect(px + 5, py + 22, pw - 10, 1, '#2fb7d6', 0.35);
    ui.text(s.robot.name || 'Robot', px + 6, py + 26, { font: 'small', color: rc });
    ui.text(`LV ${s.robot.level}`, px + pw - 6, py + 26, { font: 'small', align: 'right', color: DIM });
    ui.text('INT', px + 6, py + 35, { font: 'small', color: DIM });
    ui.bar(px + 20, py + 36, 42, 4, s.robot.integrity, s.robot.integrityMax, '#a6e07a');
    ui.text('EN', px + 67, py + 35, { font: 'small', color: DIM });
    ui.bar(px + 79, py + 36, 42, 4, s.robot.energy, s.robot.energyMax, '#6fe6ff');
  }
  // ── base clock ──
  if (o.clock) {
    const label = o.clockLabel ?? 'BASE TIME';
    const time = clockText();
    const w = 74;
    const x = Math.round(ui.w / 2 - w / 2);
    const y = 6;
    const pulse = o.alarm ? 0.5 + 0.5 * Math.sin(t * 8) : 0;
    ui.panel(x, y, w, 24, { accent: o.alarm ? RED : '#ffb85c' });
    if (o.alarm) ui.rect(x + 1, y + 1, w - 2, 22, RED, 0.18 * pulse);
    ui.text(label, x + w / 2, y + 4, { font: 'small', align: 'center', color: o.alarm ? RED : DIM });
    ui.text(time, x + w / 2, y + 12, { font: 'body', align: 'center', color: o.alarm ? '#ffb3b3' : '#ffe2a8' });
  }
  // ── scrap / fuel ──
  if (o.resources || s.story.phase >= 2) {
    const w = 96, h = 22;
    const x = ui.w - w - 8, y = ui.h - h - 8;
    ui.panel(x, y, w, h);
    ui.icon('i_scrap', x + 4, y + 3);
    ui.text(String(s.ship.scrap), x + 22, y + 7, { font: 'body', color: '#ffe2a8' });
    ui.icon('i_fuel', x + 50, y + 3);
    ui.text(String(s.ship.fuel), x + 68, y + 7, { font: 'body', color: '#c8f8ff' });
  }
}
