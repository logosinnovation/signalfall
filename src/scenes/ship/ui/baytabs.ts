// Robot Bay Repair tab: every robot aboard (lead + crew), repaired with planet goods (src/systems/upgrades/bayrepair).
// Row ids: 'fix_all', 'fix_<uid>'.

import { COLORS, type UI } from '@/engine';
import { gs } from '@/game';
import {
  BAY_REPAIRS, have, integrityOf, itemName, repairPlanFor, repairUnitFull, robotUids,
} from '@/systems/upgrades';
import { robotName } from '@/ui/squadinfo';
import { drawSpecies } from '@/ui/robotview';
import type { Action, Rect, Row } from './panel';

const GOOD = '#a6e07a';
const BAD = '#ff7a7f';

export interface BayHost {
  say(text: string, ok?: boolean): void;
  fx(k: 'repair' | 'error'): void;
}

// ── repair ──
export function repairRows(): Row[] {
  const s = gs();
  const uids = robotUids(s);
  const hurt = uids.filter((u) => { const i = integrityOf(s, u); return i.cur < i.max; });
  const rows: Row[] = [{ id: 'fix_all', label: 'Repair all', icon: 'i_integrity', right: hurt.length ? `${hurt.length} hurt` : 'FULL', rightColor: hurt.length ? '#ffe2a8' : GOOD, dim: !hurt.length }];
  rows.push({ id: 'h_robots', label: 'Robots aboard', header: true });
  for (const u of uids) {
    const i = integrityOf(s, u);
    const k = i.cur / i.max;
    rows.push({ id: `fix_${u}`, label: robotName(s, u), icon: u === 'lead' ? 'i_integrity' : 'i_crew', right: `${i.cur}/${i.max}`, rightColor: k >= 1 ? GOOD : k < 0.35 ? BAD : '#ffe2a8', dim: k >= 1 });
  }
  return rows;
}

function stock(ui: UI, x: number, y: number, w: number): void {
  const s = gs();
  const long = `IN STORAGE: ${BAY_REPAIRS.map((r) => `${itemName(r.item).toUpperCase()} ${have(s, r.item)} (+${Math.round(r.pct * 100)}%)`).join('  ')}`;
  const short = BAY_REPAIRS.map((r) => `${itemName(r.item).split(' ')[0]!.toUpperCase()} ${have(s, r.item)}`).join('  ');
  ui.text(ui.measure(long, 'small') <= w ? long : short, x, y, { font: 'small', color: COLORS.muted });
  const tip = 'PLANET GOODS REPAIR ROBOTS. A NIGHT IN THE BUNK REPAIRS EVERYONE FREE.';
  const tipShort = ['A NIGHT IN THE BUNK REPAIRS ALL.', 'BUNK: FREE REPAIRS.'].find((t) => ui.measure(t, 'small') <= w) ?? 'BUNK: FREE REPAIRS.';
  ui.text(ui.measure(tip, 'small') <= w ? tip : tipShort, x, y + 9, { font: 'small', color: COLORS.muted });
}

export function repairDetail(ui: UI, r: Rect, row: Row, accent: string): void {
  const s = gs();
  if (row.id === 'fix_all') {
    ui.text('Repair all robots', r.x, r.y, { font: 'body', color: accent });
    let y = r.y + 16;
    for (const u of robotUids(s)) {
      const i = integrityOf(s, u);
      ui.text(robotName(s, u), r.x, y, { font: 'small', color: COLORS.text });
      ui.bar(r.x + 70, y + 1, r.w - 120, 4, i.cur, i.max, i.cur >= i.max ? GOOD : '#ffb85c');
      ui.text(`${i.cur}/${i.max}`, r.x + r.w, y, { font: 'small', align: 'right', color: COLORS.dim });
      y += 9;
      if (y > r.y + r.h - 30) break;
    }
    stock(ui, r.x, r.y + r.h - 20, r.w);
    return;
  }
  const uid = row.id.slice(4);
  const i = integrityOf(s, uid);
  const crew = s.ship.crew.find((c) => c.id === uid);
  const sp = uid === 'lead' ? s.robot.species : crew?.species;
  if (sp) drawSpecies(ui, sp, r.x, r.y, 40, 40, { maxScale: 2 });
  ui.text(robotName(s, uid), r.x + 46, r.y + 4, { font: 'body', color: accent });
  const p = repairPlanFor(s, uid);
  compareInt(ui, r.x + 46, r.y + 18, r.w - 46, i.cur, p.reaches);
  ui.bar(r.x + 46, r.y + 30, r.w - 46, 5, i.cur, i.max, GOOD, { ghost: p.reaches });
  const uses = Object.entries(p.items).map(([k, n]) => `${itemName(k)} x${n}`).join(', ');
  ui.text(i.cur >= i.max ? 'FULL INTEGRITY' : p.count ? `USES ${uses}` : 'NO REPAIR GOODS IN STORAGE', r.x, r.y + 48, { font: 'small', color: i.cur >= i.max ? GOOD : p.count ? '#ffe2a8' : BAD });
  stock(ui, r.x, r.y + r.h - 20, r.w);
}

function compareInt(ui: UI, x: number, y: number, w: number, a: number, b: number): void {
  ui.text('INTEGRITY', x, y, { font: 'small', color: COLORS.muted });
  ui.text(a === b ? `${a}` : `${a} ▶ ${b}`, x + w, y, { font: 'small', align: 'right', color: a === b ? COLORS.text : GOOD });
}

export function repairAction(row: Row, host: BayHost): Action {
  const s = gs();
  const targets = row.id === 'fix_all' ? robotUids(s) : [row.id.slice(4)];
  const can = targets.some((u) => { const i = integrityOf(s, u); return i.cur < i.max && repairPlanFor(s, u).count > 0; });
  return {
    label: 'Repair', enabled: can,
    run: () => {
      let n = 0;
      for (const u of targets) if (repairUnitFull(gs(), u).ok) n++;
      if (n) { host.say(n > 1 ? `${n} robots repaired.` : `${robotName(gs(), targets.length === 1 ? targets[0]! : 'lead')} repaired.`, true); host.fx('repair'); }
      else { host.say('Nothing to repair, or no repair goods.', false); host.fx('error'); }
    },
  };
}
