// Crew roster (assign rescued robots to stations; ship combat reads state.ship.crew[].station) and Cargo
// (everything carried, with what each component is used for; rations and medkits can be used here).

import { COLORS, type UI } from '@/engine';
import { ITEMS } from '@/contracts/gameplay';
import { SHIP_SYSTEMS, ROLE_COLOR, type ShipSystemId } from '@/contracts/state';
import { gs, heal, removeItem } from '@/game';
import { assignStation, cycleStation, skillWord, STATION_BONUS, STATION_CAP, stationCount, SYSTEM_COMPONENTS, SYSTEM_NAME, WEAPON_COMPONENTS, ROLE_COMPONENT } from '@/systems/upgrades';
import { ShipPanel, type Action, type Rect, type Row } from './panel';

const GOOD = '#a6e07a';
const STATION_ICON: Record<ShipSystemId, string> = {
  shields: 'i_ship_shields', engines: 'i_ship_engines', weapons: 'i_ship_weapons', sensors: 'i_ship_sensors', bay: 'i_ship_bay',
};

/** The squad just before the last station change (a robot put on duty leaves the squad). */
let squadBefore: string[] = [];
function wasSquad(id: string): boolean {
  return squadBefore.includes(id) && !gs().squad.includes(id);
}

export class CrewPanel extends ShipPanel {
  constructor(private onChange: () => void, private focus: ShipSystemId | null = null) {
    super('ship_crew', 'Crew Roster', '#a6e07a', []);
    if (focus) {
      const i = this.rows().findIndex((r) => r.id.startsWith('crew_') && gs().ship.crew.find((c) => `crew_${c.id}` === r.id)?.station === focus);
      if (i >= 0) this.sel = i;
    }
    const first = this.rows().findIndex((r) => !r.header);
    if (this.sel === 0 && first >= 0) this.sel = first;
  }

  override hints(): string {
    return '▲▼ Select   ◀▶ / E Change station   Esc Close';
  }

  rows(): Row[] {
    const s = gs();
    const rows: Row[] = [{ id: 'h_core', label: 'Core crew', header: true }];
    rows.push({ id: 'core_player', label: s.player.name, icon: s.player.role ? `i_role_${s.player.role}` : 'i_crew', right: 'WEAPONS', dim: true });
    rows.push({ id: 'core_robot', label: s.robot.name || 'Robot', icon: 'i_integrity', right: 'SHIELDS', dim: true });
    if (s.partner.assigned) {
      rows.push({ id: 'core_juno', label: s.partner.name, icon: s.partner.role ? `i_role_${s.partner.role}` : 'i_crew', right: 'ENGINES', dim: true });
      rows.push({ id: 'core_probot', label: s.partner.robotName || 'Partner robot', icon: 'i_integrity', right: 'SENSORS', dim: true });
    }
    rows.push({ id: 'h_rescued', label: `Rescued robots ${s.ship.crew.length}`, header: true });
    for (const c of s.ship.crew) rows.push({ id: `crew_${c.id}`, label: c.name, icon: c.station ? STATION_ICON[c.station] : 'i_crew', right: c.station ? SYSTEM_NAME[c.station].toUpperCase() : s.squad.includes(c.id) ? 'IN SQUAD' : 'OFF DUTY', rightColor: c.station ? GOOD : s.squad.includes(c.id) ? '#ffe2a8' : COLORS.muted });
    return rows;
  }

  override tick(): void {
    const ui = this.uiRef;
    const row = this.current;
    if (!ui || !row?.id.startsWith('crew_')) return;
    const dir = ui.input.pressed('right') ? 1 : ui.input.pressed('left') ? -1 : 0;
    if (!dir) return;
    ui.input.consume('left', 'right');
    const s = gs();
    const c = s.ship.crew.find((m) => `crew_${m.id}` === row.id);
    if (!c) return;
    const cycle: (ShipSystemId | null)[] = [null, ...SHIP_SYSTEMS];
    let i = cycle.indexOf(c.station);
    for (let k = 0; k < cycle.length; k++) {
      i = (i + dir + cycle.length) % cycle.length;
      const st = cycle[i]!;
      if (st === null || stationCount(s, st, c.id) < STATION_CAP) break;
    }
    squadBefore = [...s.squad];
    const res = assignStation(s, c.id, cycle[i]!);
    if (res.ok) {
      this.say(`${c.name}: ${c.station ? SYSTEM_NAME[c.station] : 'off duty'}.${c.station && wasSquad(c.id) ? ' Left the squad.' : ''}`, true, 'ui_move');
      this.onChange();
    } else this.say(res.reason ?? '', false);
  }

  detail(ui: UI, r: Rect, row: Row | undefined): void {
    const s = gs();
    if (!row) return;
    let y = r.y;
    if (row.id.startsWith('core_')) {
      ui.text(row.label, r.x, y, { font: 'body', color: this.accent });
      y += 14;
      this.para(ui, r.x, y, r.w, 'Core crew keep their stations in a fight: you on Weapons, your robot on Shields, Juno on Engines and their robot on Sensors. Move them during combat if you need to.', COLORS.dim);
      return;
    }
    const c = s.ship.crew.find((m) => `crew_${m.id}` === row.id);
    if (!c) {
      this.para(ui, r.x, y, r.w, 'Rebooted hushed robots join the crew here.', COLORS.dim);
      return;
    }
    // portrait: the crew sprite, scaled
    try {
      const sh = ui.host.art().sprite(c.sprite);
      if (sh) {
        const fr = sh.anims.idle_down?.frames[0] ?? 0;
        const cols = Math.max(1, Math.floor(sh.image.w / sh.frameW));
        ui.rect(r.x + r.w - sh.frameW * 2 - 4, y, sh.frameW * 2 + 4, sh.frameH * 2 + 4, '#1b2448', 0.8);
        ui.image(sh.image, r.x + r.w - sh.frameW * 2 - 2, y + 2, { scale: 2, sx: (fr % cols) * sh.frameW, sy: Math.floor(fr / cols) * sh.frameH, sw: sh.frameW, sh: sh.frameH });
      }
    } catch {
      /* optional */
    }
    ui.text(c.name, r.x, y, { font: 'body', color: this.accent });
    y += 14;
    this.compare(ui, r.x, y, r.w - 60, 'SKILL', `${skillWord(c.skill).toUpperCase()} (${c.skill})`, null); y += 10;
    this.compare(ui, r.x, y, r.w - 60, 'HEALTH', `${c.hp}`, null); y += 10;
    this.compare(ui, r.x, y, r.w - 60, 'STATION', c.station ? SYSTEM_NAME[c.station].toUpperCase() : 'OFF DUTY', null); y += 14;
    // station picker strip
    const opts: (ShipSystemId | null)[] = [null, ...SHIP_SYSTEMS];
    const bw = Math.floor((r.w - 4) / opts.length);
    opts.forEach((st, k) => {
      const bx = r.x + k * bw;
      const on = c.station === st;
      const full = st !== null && stationCount(s, st, c.id) >= STATION_CAP;
      ui.rect(bx, y, bw - 2, 16, on ? this.accent : full ? '#2a1a20' : '#1b2448', on ? 0.9 : 1);
      if (st) ui.icon(STATION_ICON[st], bx + (bw - 2) / 2 - 8, y, 1, full && !on ? 0.4 : 1);
      else ui.text('OFF', bx + (bw - 2) / 2, y + 6, { font: 'small', align: 'center', color: on ? '#0b0e1f' : COLORS.dim });
      if (ui.input.pointer.pressed && ui.hover(bx, y, bw - 2, 16) && !on && !full) {
        squadBefore = [...s.squad];
        if (assignStation(s, c.id, st).ok) {
          this.say(`${c.name}: ${st ? SYSTEM_NAME[st] : 'off duty'}.${c.station && wasSquad(c.id) ? ' Left the squad.' : ''}`, true, 'ui_confirm');
          this.onChange();
        }
      }
    });
    y += 22;
    this.para(ui, r.x, y, r.w, c.station ? STATION_BONUS[c.station] : 'Off duty: helps wherever the fight needs hands.', COLORS.dim);
  }

  action(row: Row | undefined): Action | null {
    if (!row?.id.startsWith('crew_')) return null;
    const id = row.id.slice(5);
    return {
      label: 'Next station', enabled: true,
      run: () => {
        const s = gs();
        squadBefore = [...s.squad];
        const res = cycleStation(s, id);
        const c = s.ship.crew.find((m) => m.id === id);
        if (res.ok && c) {
          this.say(`${c.name}: ${c.station ? SYSTEM_NAME[c.station] : 'off duty'}.${c.station && wasSquad(c.id) ? ' Left the squad.' : ''}`, true, 'ui_confirm');
          this.onChange();
        } else this.say(res.reason ?? '', false);
      },
    };
  }
}

// ───────────────────────────── cargo ─────────────────────────────

/** What a component is used for aboard (derived from the upgrade tables). */
export function usesOf(id: string): string[] {
  const out: string[] = [];
  for (const k of SHIP_SYSTEMS) if (SYSTEM_COMPONENTS[k].includes(id)) out.push(`${SYSTEM_NAME[k]} upgrades`);
  if (Object.values(WEAPON_COMPONENTS).some((c) => c[id])) out.push('Weapon fabrication');
  if (id === 'alloy') out.push('Robot chassis', 'Hull repair and plating', 'Robot repair');
  if (id === 'biogel') out.push('Robot repair');
  if (id === 'capacitor') out.push('Robot power cells', 'Reactor');
  if (id === 'logic') out.push('Robot ability tiers');
  if (id === 'quantum') out.push('Top-tier upgrades', 'Reactor');
  for (const [role, comp] of Object.entries(ROLE_COMPONENT)) if (comp === id) out.push(`${role[0]!.toUpperCase()}${role.slice(1)} robot abilities`);
  return [...new Set(out)];
}

export class CargoPanel extends ShipPanel {
  constructor() {
    super('ship_cargo', 'Cargo Hold', '#ffb85c', [
      { id: 'component', label: 'Components' },
      { id: 'good', label: 'Goods' },
      { id: 'key', label: 'Keepsakes' },
    ]);
  }

  rows(): Row[] {
    const s = gs();
    const kind = this.tabs[this.tab]!.id;
    const kinds = kind === 'good' ? ['good', 'consumable'] : [kind];
    return ITEMS.filter((i) => kinds.includes(i.kind) && (s.inventory[i.id] ?? 0) > 0).map((i) => ({ id: i.id, label: i.name, icon: i.icon, right: `x${s.inventory[i.id]}`, rightColor: i.rarity >= 3 ? '#d2b8ff' : undefined }));
  }

  detail(ui: UI, r: Rect, row: Row | undefined): void {
    if (!row) {
      this.para(ui, r.x, r.y, r.w, 'Empty shelves. Planets will fix that.', COLORS.dim);
      return;
    }
    const s = gs();
    const it = ITEMS.find((i) => i.id === row.id);
    if (!it) return;
    let y = r.y;
    ui.icon(it.icon, r.x, y - 2, 2);
    ui.text(it.name, r.x + 38, y + 2, { font: 'body', color: this.accent });
    ui.text(['', 'COMMON', 'UNCOMMON', 'RARE'][it.rarity] ?? '', r.x + 38, y + 15, { font: 'small', color: it.rarity >= 3 ? '#d2b8ff' : COLORS.muted });
    y += 36;
    y += this.para(ui, r.x, y, r.w, it.desc) + 6;
    this.compare(ui, r.x, y, r.w, 'IN HOLD', `${s.inventory[it.id] ?? 0}`, null); y += 10;
    if (it.value) { this.compare(ui, r.x, y, r.w, 'TRADE VALUE', `${it.value} SCRAP`, null); y += 12; }
    const uses = usesOf(it.id);
    if (uses.length) {
      ui.text('USED FOR', r.x, y, { font: 'small', color: COLORS.muted });
      y += 9;
      for (const u of uses) { ui.text(`• ${u}`, r.x + 4, y, { font: 'small', color: COLORS.dim }); y += 8; }
    }
    if (it.id === 'ration' || it.id === 'medkit') this.compare(ui, r.x, y + 4, r.w, 'HEALTH', `${s.player.health}`, `${Math.min(100, s.player.health + (it.id === 'ration' ? 15 : 35))}`);
  }

  action(row: Row | undefined): Action | null {
    if (!row || (row.id !== 'ration' && row.id !== 'medkit')) return null;
    const s = gs();
    return {
      label: 'Use', enabled: s.player.health < 100,
      run: () => {
        if (removeItem(row.id, 1)) {
          heal(row.id === 'ration' ? 15 : 35);
          this.say(`Health ${s.player.health}.`, true, 'heal');
        }
      },
    };
  }

  override blockedReason(): string {
    return 'Health is already full.';
  }
}

export { ROLE_COLOR };
