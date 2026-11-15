// Fabricator "Routine Chips" tab: pick a robot, pick a chip, press it (forget a move first when it knows 4).
// Rules and catalog: src/systems/chips. Row ids: 'cr_<uid>' (robots), 'ch_back', 'ch_<chipId>'.

import { COLORS, Menu, type Modal, type UI } from '@/engine';
import { BATTLE_TYPES } from '@/contracts/battle';
import { gs } from '@/game';
import { move } from '@/systems/battle';
import { chip, chipStatus, chipStatusText, chipsFor, forgettable, MAX_MOVES, teachChip } from '@/systems/chips';
import { robotUids, unitOf, type Cost } from '@/systems/upgrades';
import { robotName } from '@/ui/squadinfo';
import { drawSpecies, moveStats, TYPE_COLOR, TYPE_LABEL, typeChips, MOVE_CAT_LABEL } from '@/ui/robotview';
import type { Action, Rect, Row } from './panel';

const GOOD = '#a6e07a';
const BAD = '#ff7a7f';

export interface ChipHost {
  say(text: string, ok: boolean): void;
  push(m: Modal): void;
  reset(): void;
  costChips(ui: UI, x: number, y: number, w: number, cost: Cost): void;
  fx(ok: boolean): void;
}

export class ChipsTab {
  uid: string | null = null;

  rows(): Row[] {
    const s = gs();
    if (!this.uid) {
      return [{ id: 'h_pick', label: 'Pick a robot to teach', header: true }, ...robotUids(s).map((u) => {
        const n = unitOf(s, u)?.moves.length ?? 0;
        return { id: `cr_${u}`, label: robotName(s, u), icon: u === 'lead' ? 'i_integrity' : 'i_crew', right: `Lv ${unitOf(s, u)?.level ?? 1}  ${n}/${MAX_MOVES}` };
      })];
    }
    const uid = this.uid;
    const rows: Row[] = [{ id: 'ch_back', label: `◀ Teaching ${robotName(s, uid)}`, icon: 'i_crew' }];
    const list = chipsFor(s, uid);
    for (const t of BATTLE_TYPES) {
      const of = list.filter((c) => c.type === t);
      if (!of.length) continue;
      rows.push({ id: `h_${t}`, label: `${TYPE_LABEL[t]} ROUTINES`, header: true });
      for (const c of of) {
        const st = chipStatus(s, uid, c.id);
        const right = st === 'ok' ? 'READY' : st === 'known' ? 'KNOWN' : st === 'level' ? `LV ${c.level}` : st === 'parts' ? 'NEED PARTS' : '';
        rows.push({ id: `ch_${c.id}`, label: move(c.move).name, swatch: TYPE_COLOR[c.type], right, rightColor: st === 'ok' ? '#ffe2a8' : st === 'known' ? GOOD : BAD, dim: st === 'known' || st === 'level' });
      }
    }
    return rows;
  }

  detail(ui: UI, r: Rect, row: Row, host: ChipHost, accent: string): void {
    const s = gs();
    if (row.id.startsWith('cr_') || row.id === 'ch_back') {
      const uid = row.id === 'ch_back' ? this.uid! : row.id.slice(3);
      const u = unitOf(s, uid);
      if (!u) return;
      drawSpecies(ui, u.species, r.x, r.y, 40, 40, { maxScale: 2 });
      ui.text(robotName(s, uid), r.x + 46, r.y + 2, { font: 'body', color: accent });
      ui.text(`LV ${u.level}  ${chipsFor(s, uid).length} ROUTINES FIT`, r.x + 46, r.y + 15, { font: 'small', color: COLORS.dim });
      let y = r.y + 46;
      ui.text('KNOWS', r.x, y, { font: 'small', color: COLORS.muted });
      y += 9;
      for (const m of u.moves.map((id) => move(id))) {
        ui.rect(r.x, y + 1, 3, 6, TYPE_COLOR[m.type]);
        ui.text(m.name, r.x + 6, y, { font: 'small', color: COLORS.text });
        ui.text(moveStats(m), r.x + r.w, y, { font: 'small', align: 'right', color: COLORS.dim });
        y += 9;
      }
      ui.text('A ROUTINE CHIP TEACHES ONE MOVE. ROBOTS RUN CHIPS OF THEIR OWN TYPES.', r.x, r.y + r.h - 10, { font: 'small', color: COLORS.muted });
      return;
    }
    const c = chip(row.id.slice(3));
    if (!c || !this.uid) return;
    const m = move(c.move);
    ui.text(`${m.name} Chip`, r.x, r.y, { font: 'body', color: accent });
    typeChips(ui, [m.type], r.x, r.y + 14);
    ui.text(`TIER ${c.tier}${c.universal ? '  ANY ROBOT' : ''}`, r.x + 56, r.y + 15, { font: 'small', color: COLORS.dim });
    ui.text(`${MOVE_CAT_LABEL[m.category] === 'STATUS' ? '' : MOVE_CAT_LABEL[m.category] + '  '}${moveStats(m)}`, r.x, r.y + 26, { font: 'small', color: COLORS.text });
    const lay = ui.layout(m.desc, 'small', r.w, COLORS.dim);
    ui.drawLayout(lay, r.x, r.y + 37, { font: 'small', toLine: 3 });
    const y = r.y + 40 + Math.min(3, lay.lines) * 8;
    ui.text(`FOR ${robotName(s, this.uid).toUpperCase()}: ${chipStatusText(s, this.uid, c.id).toUpperCase()}`, r.x, y, { font: 'small', color: chipStatus(s, this.uid, c.id) === 'ok' ? GOOD : BAD });
    host.costChips(ui, r.x, y + 12, r.w, c.cost);
  }

  action(row: Row, host: ChipHost): Action | null {
    if (row.id === 'ch_back') return { label: 'Back', enabled: true, run: () => { this.uid = null; host.reset(); } };
    if (row.id.startsWith('cr_')) return { label: 'Choose', enabled: true, run: () => { this.uid = row.id.slice(3); host.reset(); } };
    const uid = this.uid;
    const c = chip(row.id.slice(3));
    if (!c || !uid) return null;
    const ok = chipStatus(gs(), uid, c.id) === 'ok';
    return { label: 'Press chip', enabled: ok, run: () => this.press(uid, c.id, host) };
  }

  private press(uid: string, chipId: string, host: ChipHost): void {
    const u = unitOf(gs(), uid);
    const c = chip(chipId)!;
    const name = move(c.move).name;
    const done = (forget: number) => {
      const r = teachChip(gs(), uid, chipId, forget);
      host.say(r.ok ? `${robotName(gs(), uid)} learned ${name}.` : r.reason ?? 'Cannot press that chip.', r.ok);
      host.fx(r.ok);
    };
    if (!u || u.moves.length < MAX_MOVES) return done(-1);
    const can = forgettable(u.moves);
    const items = u.moves.map((id, i) => ({ label: `Forget ${move(id).name}`, right: moveStats(move(id)), disabled: !can[i], desc: can[i] ? move(id).desc : 'Its only move that costs no energy: it must keep it.' }));
    const menu = new Menu({ id: 'chip_forget', title: `${name}: replace which move?`, items, dim: true, accent: '#ffb85c' });
    (menu as Modal).onClose = () => {
      if (menu.result !== null && menu.result >= 0 && can[menu.result]) done(menu.result);
    };
    host.push(menu);
  }
}
