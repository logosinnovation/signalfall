// Robot Healing Bay panel: portrait and live stats, Repair (biogel / alloy), Frame (Chassis, Power Cell) and
// Abilities (two tiers each). Every purchase goes through src/systems/upgrades and plays an effect on the cradle.

import { COLORS, type Engine, type UI } from '@/engine';
import { ABILITIES } from '@/contracts/gameplay';
import { ROLE_COLOR, ROLE_LABEL } from '@/contracts/state';
import { gs } from '@/game';
import {
  CELLS, CHASSIS, buyRobotUpgrade, have, integrityOf, missing, repairFull, repairPlan, repairRobot, REPAIRS, robotAbilities, robotStats,
  robotUpgradeDef, robotUpgradeStatus, type RobotUpgradeDef,
} from '@/systems/upgrades';
import { xpForLevel } from '@/systems/battle';
import { ShipPanel, type Action, type Rect, type Row } from './panel';
import { repairAction, repairDetail, repairRows } from './baytabs';
import { bSquadAction, bSquadDetail, bSquadRows, simAction, simDetail, simRows } from './baysquad';

export type BayFx = 'repair' | 'upgrade' | 'error';

const GOOD = '#a6e07a';
const BAD = '#ff7a7f';

export class BayPanel extends ShipPanel {
  private shownInt = -1;
  private shownEn = -1;

  constructor(private fx: (k: BayFx) => void, startTab = 0, private engine: Engine | null = null) {
    super('ship_bay', 'Robot Bay', ROLE_COLOR[gs().player.role ?? 'engineer'], [
      { id: 'repair', label: 'Repair' },
      { id: 'frame', label: 'Frame' },
      { id: 'abilities', label: 'Abilities' },
      ...(engine ? [{ id: 'squad', label: 'Squad' }, { id: 'sim', label: 'Training Sim' }] : []),
    ], startTab);
  }

  private get tabId(): string {
    return this.tabs[this.tab]!.id;
  }

  override headerH(): number {
    return 78;
  }

  override tick(dt: number): void {
    const s = gs();
    // bars ease toward their values (number pop)
    const li = integrityOf(s, 'lead').cur;
    if (this.shownInt < 0) this.shownInt = li;
    if (this.shownEn < 0) this.shownEn = s.robot.energy;
    this.shownInt += (li - this.shownInt) * Math.min(1, dt * 6);
    this.shownEn += (s.robot.energy - this.shownEn) * Math.min(1, dt * 6);
  }

  override drawHeader(ui: UI, r: Rect): void {
    const s = gs();
    const role = s.player.role ?? 'engineer';
    const rc = ROLE_COLOR[role];
    const st = robotStats(s);
    ui.text('ROBOT BAY', r.x + 10, r.y + 6, { font: 'small', color: COLORS.muted });
    this.resources(ui, r.x + r.w - 22, r.y + 6);
    // portrait with a breathing halo
    const px = r.x + 10, py = r.y + 17;
    const glow = 0.25 + 0.15 * Math.sin(ui.t * 3);
    ui.rect(px - 2, py - 2, 52, 52, rc, glow);
    let portrait = null;
    try {
      portrait = ui.host.art().portrait(`p_robot_${role}`)?.image ?? null;
    } catch {
      portrait = null;
    }
    if (portrait) ui.image(portrait, px, py);
    else ui.rect(px, py, 48, 48, '#1b2448');
    if (st.standby) ui.text('STANDBY', px + 24, py + 40, { font: 'small', align: 'center', color: BAD });
    // name, role, level
    const tx = px + 58;
    ui.text(s.robot.name || 'Robot', tx, py + 1, { font: 'body', color: rc, shadow: true });
    ui.text(`${ROLE_LABEL[role].toUpperCase()} ROBOT`, tx, py + 13, { font: 'small', color: COLORS.dim });
    ui.text(`LV ${s.robot.level}`, tx + 118, py + 1, { font: 'body', align: 'right', color: '#ffe2a8' });
    // XP
    const lv = s.robot.level;
    const need = lv >= 50 ? null : xpForLevel(lv + 1);
    const from = xpForLevel(lv);
    ui.bar(tx, py + 22, 118, 5, need === null ? 1 : s.robot.xp - from, need === null ? 1 : Math.max(1, need - from), '#ffb85c');
    ui.text(need === null ? 'MAX LEVEL' : `XP ${s.robot.xp} / ${need}`, tx, py + 30, { font: 'small', color: COLORS.muted });
    const li = integrityOf(s, 'lead');
    // integrity + energy
    const bx = tx + 132;
    // narrow screens: the bars shrink to the room left of the panel edge; the icons stand in for the labels
    const barRoom = r.x + r.w - 16 - bx;
    const bw = Math.max(40, barRoom);
    const narrow = barRoom < 90;
    ui.icon('i_integrity', bx, py - 2);
    if (!narrow) ui.text('INTEGRITY', bx + 18, py + 2, { font: 'small', color: COLORS.dim });
    ui.text(`${li.cur}/${li.max}`, bx + bw, py + 2, { font: 'small', align: 'right', color: li.cur < li.max * 0.3 ? BAD : COLORS.text });
    ui.bar(bx, py + 10, bw, 6, this.shownInt, li.max, '#a6e07a', { segments: 10 });
    ui.icon('i_energy', bx, py + 18);
    if (!narrow) ui.text('ENERGY', bx + 18, py + 22, { font: 'small', color: COLORS.dim });
    ui.text(`${s.robot.energy}/${s.robot.energyMax}`, bx + bw, py + 22, { font: 'small', align: 'right', color: COLORS.text });
    ui.bar(bx, py + 30, bw, 6, this.shownEn, s.robot.energyMax, '#6fe6ff', { segments: 10 });
    // tiers
    const pips = (label: string, n: number, x: number) => {
      ui.text(label, x, py + 42, { font: 'small', color: COLORS.muted });
      const lw = ui.measure(label, 'small');
      for (let k = 0; k < 3; k++) ui.rect(x + lw + 4 + k * 7, py + 41, 5, 6, k < n ? rc : '#2a3044');
    };
    pips('CHASSIS', st.chassis, tx);
    pips('CELL', st.cell, tx + 70);
    const mastered = st.abilities.filter((a) => a.tier === 2).length;
    // narrow screens: drop words until the line fits the panel (it used to run past the right edge)
    const tuned = `${st.abilities.filter((a) => a.tier > 0).length}/${st.abilities.length}`;
    const room = r.x + r.w - 8 - bx;
    const line = [`ABILITIES ${tuned} TUNED • ${mastered} MASTERED`, `${tuned} TUNED • ${mastered} MASTERED`, `${tuned} TUNED • ${mastered} MAX`]
      .find((t) => ui.measure(t, 'small') <= room) ?? `${tuned} TUNED`;
    ui.text(line, bx, py + 42, { font: 'small', color: COLORS.muted });
  }

  rows(): Row[] {
    const s = gs();
    const tab = this.tabs[this.tab]!.id;
    if (tab === 'repair') return repairRows();
    if (tab === 'squad') return bSquadRows();
    if (tab === 'sim') return simRows();
    if (tab === 'repair_lead') {
      const plan = repairPlan(s);
      const full = s.robot.integrity >= s.robot.integrityMax;
      return [
        ...REPAIRS.map((r) => ({ id: `repair_${r.id}`, label: r.name, icon: r.item === 'biogel' ? 'i_biogel' : 'i_alloy', right: `x${have(s, r.item)}`, rightColor: have(s, r.item) ? COLORS.text : BAD, dim: full || !have(s, r.item) })),
        { id: 'repair_full', label: 'Full Repair', icon: 'i_integrity', right: full ? 'FULL' : plan.biogel + plan.alloy ? `${plan.biogel + plan.alloy} items` : '--', rightColor: full ? GOOD : undefined, dim: full || plan.biogel + plan.alloy === 0 },
      ];
    }
    if (tab === 'frame') {
      const rows: Row[] = [{ id: 'h_chassis', label: 'Chassis', header: true }];
      for (const u of CHASSIS) rows.push(this.upRow(u, 'i_alloy'));
      rows.push({ id: 'h_cell', label: 'Power Cell', header: true });
      for (const u of CELLS) rows.push(this.upRow(u, 'i_capacitor'));
      return rows;
    }
    const rows: Row[] = [];
    for (const a of robotAbilities(s.robot.role)) {
      rows.push({ id: `h_${a.id}`, label: `${a.name}${s.robot.level < a.unlockLevel ? ` (Lv ${a.unlockLevel})` : ''}`, header: true });
      for (const t of [1, 2]) {
        const u = robotUpgradeDef(`ab_${a.id}_${t}`);
        if (u) rows.push(this.upRow(u, a.icon, t === 1 ? `${a.name} I` : `${a.name} II`));
      }
    }
    return rows;
  }

  private upRow(u: RobotUpgradeDef, icon: string, label = u.name): Row {
    const st = robotUpgradeStatus(gs(), u);
    const right = st === 'owned' ? 'INSTALLED' : st === 'locked_level' ? `LV ${u.level}` : st === 'locked_prev' ? 'LOCKED' : st === 'unaffordable' ? 'NEED PARTS' : 'READY';
    const rc = st === 'owned' ? GOOD : st === 'available' ? '#ffe2a8' : BAD;
    return { id: u.id, label, icon, right, rightColor: rc, dim: st === 'locked_level' || st === 'locked_prev' };
  }

  detail(ui: UI, r: Rect, row: Row | undefined): void {
    const s = gs();
    if (!row) return;
    if (this.tabId === 'squad') return bSquadDetail(ui, r, row, this.accent);
    if (this.tabId === 'sim') return simDetail(ui, r, this.accent);
    if (row.id.startsWith('fix_')) return repairDetail(ui, r, row, this.accent);
    let y = r.y;
    if (row.id.startsWith('repair_')) {
      const kind = row.id.slice(7);
      const rep = REPAIRS.find((x) => x.id === kind);
      ui.text(row.label, r.x, y, { font: 'body', color: this.accent });
      y += 14;
      y += this.para(ui, r.x, y, r.w, rep?.desc ?? 'Use your stored Biogel first, then Alloy Plates, until integrity is full.', COLORS.dim) + 6;
      let after = s.robot.integrity;
      let cost = { scrap: 0, items: {} as Record<string, number> };
      if (rep) {
        after = Math.min(s.robot.integrityMax, s.robot.integrity + rep.amount);
        cost = { scrap: 0, items: { [rep.item]: 1 } };
      } else {
        const p = repairPlan(s);
        after = p.reaches;
        cost = { scrap: 0, items: { biogel: p.biogel, alloy: p.alloy } };
      }
      this.compare(ui, r.x, y, r.w, 'INTEGRITY', `${s.robot.integrity}`, `${after}`);
      y += 12;
      ui.bar(r.x, y, r.w, 5, s.robot.integrity, s.robot.integrityMax, '#a6e07a', { ghost: after });
      y += 12;
      this.costChips(ui, r.x, y, r.w, cost, 'USES');
      y += 32;
      ui.text(`IN STORAGE: BIOGEL ${have(s, 'biogel')} • ALLOY ${have(s, 'alloy')}`, r.x, y, { font: 'small', color: COLORS.muted });
      y += 9;
      ui.text('PLANET GOODS YOU BRING BACK ARE KEPT HERE.', r.x, y, { font: 'small', color: COLORS.muted });
      return;
    }
    const u = robotUpgradeDef(row.id);
    if (!u) {
      ui.text(row.label, r.x, y, { font: 'body', color: this.accent });
      return;
    }
    const st = robotUpgradeStatus(s, u);
    ui.text(u.name, r.x, y, { font: 'body', color: this.accent });
    if (st === 'owned') ui.text('INSTALLED', r.x + r.w, y + 2, { font: 'small', align: 'right', color: GOOD });
    y += 14;
    if (u.kind === 'ability') {
      const a = ABILITIES.find((x) => x.id === u.ability)!;
      ui.icon(a.icon, r.x, y);
      y += this.para(ui, r.x + 16, y + 1, r.w - 16, a.desc, COLORS.dim) + 4;
      y += this.para(ui, r.x, y, r.w, u.desc, COLORS.text) + 6;
      const cur = robotStats(s).abilities.find((x) => x.id === a.id)!;
      const owned = st === 'owned';
      const cdAfter = owned ? null : `${Math.round(a.cooldown * (u.cooldownMul ?? 1) * 10) / 10}s`;
      const enAfter = owned ? null : `${Math.round(a.energy * (u.energyMul ?? 1))}`;
      this.compare(ui, r.x, y, r.w, 'COOLDOWN', `${cur.cooldown}s`, cdAfter);
      y += 10;
      this.compare(ui, r.x, y, r.w, 'ENERGY', `${cur.energy}`, enAfter);
      y += 10;
      if ((u.powerMul ?? 1) > 1) {
        this.compare(ui, r.x, y, r.w, 'STRENGTH', `${Math.round(cur.powerMul * 100)}%`, owned ? null : `${Math.round((u.powerMul ?? 1) * 100)}%`);
        y += 10;
      }
    } else {
      y += this.para(ui, r.x, y, r.w, u.desc, COLORS.dim) + 6;
      if (u.integrity) this.compare(ui, r.x, y, r.w, 'MAX INTEGRITY', `${s.robot.integrityMax}`, st === 'owned' ? null : `${s.robot.integrityMax + u.integrity}`);
      if (u.energy) this.compare(ui, r.x, y, r.w, 'MAX ENERGY', `${s.robot.energyMax}`, st === 'owned' ? null : `${s.robot.energyMax + u.energy}`);
      y += 12;
    }
    const lvOk = s.robot.level >= u.level;
    ui.text(`REQUIRES ROBOT LEVEL ${u.level}`, r.x, y + 2, { font: 'small', color: lvOk ? COLORS.muted : BAD });
    if (u.requires && !s.robot.upgrades.includes(u.requires)) ui.text(`AND ${robotUpgradeDef(u.requires)?.name.toUpperCase() ?? ''}`, r.x, y + 10, { font: 'small', color: BAD });
    y += u.requires && !s.robot.upgrades.includes(u.requires) ? 20 : 12;
    if (st !== 'owned') this.costChips(ui, r.x, y, r.w, u.cost);
  }

  override blockedReason(row: Row): string | null {
    const s = gs();
    if (row.id.startsWith('fix_')) return 'Already full, or no repair goods in storage (Biogel, Alloy Plate, Sample).';
    if (row.id.startsWith('repair_')) return s.robot.integrity >= s.robot.integrityMax ? 'Integrity is already full.' : 'Need Biogel or Alloy Plate.';
    const u = robotUpgradeDef(row.id);
    if (!u) return null;
    const st = robotUpgradeStatus(s, u);
    if (st === 'owned') return 'Already installed.';
    return buyRobotUpgradeDry(u);
  }

  action(row: Row | undefined): Action | null {
    if (!row) return null;
    if (this.tabId === 'squad') return this.engine ? bSquadAction(this.engine, row, (t, ok) => this.say(t, ok)) : null;
    if (this.tabId === 'sim') return simAction(() => { this.request = 'sim'; this.close(); });
    if (row.id.startsWith('fix_')) return repairAction(row, { say: (t, ok) => this.say(t, ok ?? true, ok === false ? undefined : 'heal'), fx: (k) => this.fx(k) });
    const s = gs();
    if (row.id.startsWith('repair_')) {
      const kind = row.id.slice(7);
      const full = s.robot.integrity >= s.robot.integrityMax;
      const can = kind === 'full' ? repairPlan(s).biogel + repairPlan(s).alloy > 0 : have(s, kind) > 0;
      return {
        label: 'Repair',
        enabled: !full && can,
        run: () => {
          const before = s.robot.integrity;
          const res = kind === 'full' ? repairFull(s) : repairRobot(s, kind as 'biogel' | 'alloy');
          if (res.ok) {
            this.say(`Integrity ${before} ▶ ${s.robot.integrity}`, true, 'heal');
            this.fx('repair');
          } else {
            this.say(res.reason ?? 'Cannot repair.', false);
            this.fx('error');
          }
        },
      };
    }
    const u = robotUpgradeDef(row.id);
    if (!u) return null;
    const st = robotUpgradeStatus(s, u);
    if (st === 'owned') return { label: 'Installed', enabled: false, run: () => undefined };
    return {
      label: 'Install',
      enabled: st === 'available',
      run: () => {
        const res = buyRobotUpgrade(s, u.id);
        if (res.ok) {
          this.say(`${u.name} installed.`, true, 'build');
          this.fx('upgrade');
        } else {
          this.say(res.reason ?? 'Cannot install.', false);
          this.fx('error');
        }
      },
    };
  }
}

/** Reason text for a blocked upgrade without buying it. */
function buyRobotUpgradeDry(u: RobotUpgradeDef): string {
  const s = gs();
  const st = robotUpgradeStatus(s, u);
  if (st === 'locked_prev') return `Install ${robotUpgradeDef(u.requires!)?.name ?? 'the previous tier'} first.`;
  if (st === 'locked_level') return `Needs robot level ${u.level}.`;
  if (st === 'unaffordable') {
    return `Need ${missing(s, u.cost)[0] ?? 'more parts'}.`;
  }
  return 'Not available.';
}
