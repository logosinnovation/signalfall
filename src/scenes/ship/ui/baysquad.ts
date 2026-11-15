// Robot Bay Squad and Training Sim tabs. Squad reuses the pause page's rows/detail/actions (src/ui/squad.ts).
// The sim closes the panel with request 'sim'; the scene runs the engagement and reopens the bay on this tab.

import { COLORS, type Engine, type UI } from '@/engine';
import { gs } from '@/game';
import { squadUnits } from '@/systems/battle';
import { squadAction, squadDetail, squadRows } from '@/ui/squad';
import { drawSquadStrip } from '@/ui/squaddraw';
import type { Row as KitRow } from '@/ui/kit';
import type { Action, Rect, Row } from './panel';

const GOOD = '#a6e07a';
const BAD = '#ff7a7f';

let lastKit: KitRow[] = [];

export function bSquadRows(): Row[] {
  lastKit = squadRows();
  return lastKit.map((r) => ({ id: r.id, label: r.label, icon: r.icon, right: r.right, rightColor: r.rightColor, header: r.header, dim: r.disabled }));
}

function kitRow(id: string): KitRow | null {
  return lastKit.find((r) => r.id === id) ?? null;
}

export function bSquadDetail(ui: UI, r: Rect, row: Row, accent: string): void {
  const h = drawSquadStrip(ui, r, gs(), accent, null);
  squadDetail(ui, { x: r.x, y: r.y + h + 2, w: r.w, h: r.h - h - 2 }, kitRow(row.id));
}

export function bSquadAction(engine: Engine, row: Row, say: (t: string, ok: boolean) => void): Action | null {
  const k = kitRow(row.id);
  if (!k?.data) return null;
  const d = k.data as { uid?: string; slot?: number };
  return {
    label: d.uid ? 'Options' : 'Set slot',
    enabled: true,
    run: () => squadAction(engine, { say: (t, c) => say(t, c !== BAD && c !== '#ff5a5f'), confirm: () => undefined }, d),
  };
}

// ── Training Sim ──
export function simRows(): Row[] {
  const sq = squadUnits(gs());
  const down = sq.filter((u) => u.integrity <= 0).length;
  return [
    { id: 'sim_run', label: 'Run the Training Sim', icon: 'i_star', right: down === sq.length ? 'SQUAD DOWN' : 'READY', rightColor: down === sq.length ? BAD : GOOD, dim: down === sq.length },
    { id: 'h_sq', label: 'Squad', header: true },
    ...sq.map((u, i) => ({ id: `sim_u${i}`, label: u.nickname ?? (i === 0 ? gs().robot.name : gs().ship.crew.find((c) => c.id === u.uid)?.name ?? 'Robot'), right: `Lv ${u.level}`, dim: u.integrity <= 0 })),
  ];
}

export function simDetail(ui: UI, r: Rect, accent: string): void {
  const sq = squadUnits(gs());
  const avg = Math.round(sq.reduce((a, u) => a + u.level, 0) / Math.max(1, sq.length));
  ui.text('TRAINING SIM', r.x, r.y, { font: 'body', color: accent });
  const lines = [
    'The cradle projects simulated robots for your squad to fight.',
    `Opponents near your squad's level (about Lv ${Math.max(1, avg - 2)}-${Math.max(1, avg - 1)}).`,
    'Modest XP. Nothing is lost: integrity, items and scrap stay as they are.',
    'Repeat it as often as you like.',
  ];
  let y = r.y + 16;
  for (const l of lines) {
    const lay = ui.layout(l, 'small', r.w, COLORS.dim);
    ui.drawLayout(lay, r.x, y, { font: 'small' });
    y += lay.lines * 8 + 4;
  }
  drawSquadStrip(ui, { x: r.x, y: Math.min(y + 4, r.y + r.h - 50), w: r.w, h: 48 }, gs(), accent, null);
}

export function simAction(start: () => void): Action {
  const sq = squadUnits(gs());
  return { label: 'Start', enabled: sq.some((u) => u.integrity > 0), run: start };
}
