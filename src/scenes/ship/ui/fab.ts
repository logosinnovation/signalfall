// Fabricator panel ("with your robot's help"): ship systems + reactor, weapons (build / install / sell /
// reorder, max 4), hull (repair, plating), suit mods and suit paint. Clear before/after numbers everywhere.

import { COLORS, type UI } from '@/engine';
import { ITEMS, SUIT_MODS } from '@/contracts/gameplay';
import { SHIP_SYSTEMS, type ShipSystemId } from '@/contracts/state';
import { gs, playerLook } from '@/game';
import { weaponDef } from '@/systems/shipcombat/data';
import {
  applyPaint, buyPlating, buySuitMod, buyWeapon, canAfford, HULL_PER_ALLOY, HULL_SCRAP_PER_POINT, MAX_WEAPONS, missing,
  nextPlating, paintCost, promoteWeapon, REACTOR_MAX, reactorCost, repairHullAlloy, repairHullScrap, sellValue, sellWeapon,
  suitModStatus, SUIT_PAINTS, SYSTEM_COMPONENTS, SYSTEM_DESC, SYSTEM_MAX, SYSTEM_NAME, systemCost, systemEffect, systemStatus,
  upgradeReactor, upgradeSystem, weaponBlueprints, weaponCost, weaponPowerUsed, have, type Result,
} from '@/systems/upgrades';
import { ShipPanel, type Action, type Rect, type Row } from './panel';
import { ChipsTab, type ChipHost } from './fabchips';
import { chipStatusText } from '@/systems/chips';

export type FabFx = 'fabricate' | 'weapon' | 'sell' | 'paint' | 'error';

const GOOD = '#a6e07a';
const BAD = '#ff7a7f';
const SYS_ICON: Record<ShipSystemId, string> = {
  shields: 'i_ship_shields', engines: 'i_ship_engines', weapons: 'i_ship_weapons', sensors: 'i_ship_sensors', bay: 'i_ship_bay',
};

export class FabPanel extends ShipPanel {
  /** A sell waiting for its second press ('slot:id') and the seconds left to confirm it. */
  private sellArmed: string | null = null;
  private sellArmT = 0;

  constructor(private fx: (k: FabFx) => void, startTab = 0) {
    super('ship_fab', 'Fabricator', '#ffb85c', [
      { id: 'systems', label: 'Systems' },
      { id: 'weapons', label: 'Weapons' },
      { id: 'hull', label: 'Hull' },
      { id: 'suit', label: 'Suit Mods' },
      { id: 'paint', label: 'Paint' },
      { id: 'chips', label: 'Chips' },
    ], startTab);
  }

  private chips = new ChipsTab();
  private get chipHost(): ChipHost {
    return {
      say: (t, ok) => this.say(t, ok, ok ? 'build' : undefined),
      push: (m) => this.uiRef?.push(m),
      reset: () => { this.sel = 0; this.scroll = 0; },
      costChips: (ui, x, y, w, cost) => { this.costChips(ui, x, y, w, cost); },
      fx: (ok) => this.fx(ok ? 'fabricate' : 'error'),
    };
  }
  private get isChips(): boolean {
    return this.tabs[this.tab]!.id === 'chips';
  }

  override drawHeader(ui: UI, r: Rect): void {
    const s = gs();
    ui.text('Fabricator', r.x + 10, r.y + 7, { font: 'body', color: this.accent, shadow: true });
    ui.text(`WITH ${(s.robot.name || 'YOUR ROBOT').toUpperCase()}'S HELP`, r.x + 12 + ui.measure('Fabricator', 'body'), r.y + 9, { font: 'small', color: COLORS.muted });
    this.resources(ui, r.x + r.w - 22, r.y + 7);
  }

  rows(): Row[] {
    const s = gs();
    const tab = this.tabs[this.tab]!.id;
    if (tab === 'chips') return this.chips.rows();
    if (tab === 'systems') {
      const rows: Row[] = SHIP_SYSTEMS.map((k) => {
        const lv = s.ship.systems[k].level;
        const st = systemStatus(s, k);
        return { id: `sys_${k}`, label: SYSTEM_NAME[k], icon: SYS_ICON[k], right: st === 'max' ? 'MAX' : `LV ${lv} ▶ ${lv + 1}`, rightColor: st === 'max' ? GOOD : st === 'available' ? '#ffe2a8' : BAD };
      });
      const rmax = s.ship.reactor >= REACTOR_MAX;
      rows.push({ id: 'reactor', label: 'Reactor', icon: 'i_reactor', right: rmax ? 'MAX' : `${s.ship.reactor} ▶ ${s.ship.reactor + 1} BARS`, rightColor: rmax ? GOOD : canAfford(s, reactorCost(s.ship.reactor)) ? '#ffe2a8' : BAD });
      return rows;
    }
    if (tab === 'weapons') {
      const rows: Row[] = [{ id: 'h_installed', label: `Hardpoints ${s.ship.weapons.length}/${MAX_WEAPONS}`, header: true }];
      s.ship.weapons.forEach((id, i) => rows.push({ id: `slot_${i}`, label: weaponDef(id).name, icon: 'i_ship_weapons', right: `SLOT ${i + 1}`, rightColor: COLORS.dim }));
      rows.push({ id: 'h_blue', label: 'Blueprints', header: true });
      for (const b of weaponBlueprints(s)) {
        const ok = b.unlocked && canAfford(s, weaponCost(b.def));
        rows.push({ id: `bp_${b.def.id}`, label: b.unlocked ? b.def.name : 'Unknown blueprint', icon: b.unlocked ? 'i_ship_weapons' : 'i_lock', right: b.unlocked ? `${b.def.cost}` : 'LOCKED', rightColor: !b.unlocked ? COLORS.muted : ok ? '#ffe2a8' : BAD, dim: !b.unlocked });
      }
      return rows;
    }
    if (tab === 'hull') {
      const p = nextPlating(s);
      const full = s.ship.hull >= s.ship.hullMax;
      return [
        { id: 'hull_scrap', label: 'Patch Hull (scrap)', icon: 'i_hull', right: full ? 'INTACT' : `${HULL_SCRAP_PER_POINT * Math.min(5, s.ship.hullMax - s.ship.hull)}`, rightColor: full ? GOOD : undefined, dim: full },
        { id: 'hull_alloy', label: 'Weld Hull (alloy)', icon: 'i_alloy', right: `x${have(s, 'alloy')}`, dim: full || !have(s, 'alloy') },
        { id: 'plating', label: p ? p.name : 'Hull Plating', icon: 'i_hull', right: p ? `+${p.hull} MAX` : 'ALL FITTED', rightColor: p ? (canAfford(s, p.cost) ? '#ffe2a8' : BAD) : GOOD },
      ];
    }
    if (tab === 'suit') {
      return SUIT_MODS.map((m) => {
        const st = suitModStatus(s, m);
        return { id: `mod_${m.id}`, label: m.name, icon: m.hazard === null ? 'i_hull' : 'i_alert', right: st === 'owned' ? 'FITTED' : st === 'no_suit' ? 'NO SUIT' : `${m.cost.scrap}`, rightColor: st === 'owned' ? GOOD : st === 'available' ? '#ffe2a8' : BAD };
      });
    }
    return SUIT_PAINTS.map((p) => {
      const on = s.player.suit.color.toLowerCase() === p.color.toLowerCase();
      const c = paintCost(s, p);
      return { id: `paint_${p.id}`, label: p.name, swatch: p.color, right: on ? 'WEARING' : c ? `${c}` : 'FREE', rightColor: on ? GOOD : undefined };
    });
  }

  detail(ui: UI, r: Rect, row: Row | undefined): void {
    if (!row) return;
    if (this.isChips) return this.chips.detail(ui, r, row, this.chipHost, this.accent);
    const s = gs();
    let y = r.y;
    const title = (t: string) => {
      ui.text(t, r.x, y, { font: 'body', color: this.accent });
      y += 14;
    };
    if (row.id.startsWith('sys_')) {
      const k = row.id.slice(4) as ShipSystemId;
      const sys = s.ship.systems[k];
      title(`${SYSTEM_NAME[k]} system`);
      y += this.para(ui, r.x, y, r.w, SYSTEM_DESC[k], COLORS.dim) + 6;
      const max = sys.level >= SYSTEM_MAX[k];
      this.compare(ui, r.x, y, r.w, 'LEVEL', `${sys.level}`, max ? null : `${sys.level + 1}`);
      y += 10;
      this.compare(ui, r.x, y, r.w, 'EFFECT', systemEffect(k, sys.level).toUpperCase(), max ? null : systemEffect(k, sys.level + 1).toUpperCase());
      y += 10;
      this.compare(ui, r.x, y, r.w, 'POWER SET', `${sys.power}/${sys.level}`, null);
      y += 10;
      // level pips
      for (let i = 0; i < SYSTEM_MAX[k]; i++) ui.rect(r.x + i * 10, y + 2, 8, 5, i < sys.level ? this.accent : i === sys.level && !max ? '#5b4a2a' : '#2a3044');
      y += 12;
      const [a, b] = SYSTEM_COMPONENTS[k];
      ui.text(`BUILT FROM ${nameOf(a).toUpperCase()} AND ${nameOf(b).toUpperCase()}`, r.x, y, { font: 'small', color: COLORS.muted });
      y += 10;
      if (!max) this.costChips(ui, r.x, y, r.w, systemCost(k, sys.level));
      else ui.text('MAXIMUM LEVEL', r.x, y + 4, { font: 'small', color: GOOD });
      return;
    }
    if (row.id === 'reactor') {
      title('Reactor');
      y += this.para(ui, r.x, y, r.w, 'Total power bars to split between the five systems. More bars, more systems running at once.', COLORS.dim) + 6;
      const used = SHIP_SYSTEMS.reduce((n, kk) => n + s.ship.systems[kk].power, 0);
      const max = s.ship.reactor >= REACTOR_MAX;
      this.compare(ui, r.x, y, r.w, 'REACTOR BARS', `${s.ship.reactor}`, max ? null : `${s.ship.reactor + 1}`);
      y += 10;
      this.compare(ui, r.x, y, r.w, 'IN USE', `${used}`, null);
      y += 12;
      for (let i = 0; i < REACTOR_MAX; i++) ui.rect(r.x + i * 7, y, 5, 7, i < used ? '#6fe6ff' : i < s.ship.reactor ? '#2fb7d6' : '#2a3044', i < used ? 1 : 0.6);
      y += 14;
      if (!max) this.costChips(ui, r.x, y, r.w, reactorCost(s.ship.reactor));
      return;
    }
    if (row.id.startsWith('slot_') || row.id.startsWith('bp_')) {
      const id = row.id.startsWith('slot_') ? s.ship.weapons[Number(row.id.slice(5))]! : row.id.slice(3);
      const bp = weaponBlueprints(s).find((b) => b.def.id === id);
      if (row.id.startsWith('bp_') && bp && !bp.unlocked) {
        title('Unknown blueprint');
        const when = ['', 'once Command grants Free Navigation', 'after you restore a Lighthouse', 'when the source is triangulated'][bp.stage] ?? 'later';
        this.para(ui, r.x, y, r.w, `Fragments of a design. CORA thinks it will decode ${when}.`, COLORS.dim);
        return;
      }
      const w = weaponDef(id);
      title(w.name);
      y += this.para(ui, r.x, y, r.w, w.desc, COLORS.dim) + 4;
      const kind = w.kind === 'laser' ? 'LASER' : w.kind === 'ion' ? 'ION' : w.kind === 'missile' ? 'MISSILE' : 'BEAM';
      this.compare(ui, r.x, y, r.w, 'TYPE', kind, null); y += 9;
      this.compare(ui, r.x, y, r.w, 'DAMAGE', `${w.shots} x ${w.damage}${w.ionDamage ? ` + ION ${w.ionDamage}` : ''}`, null); y += 9;
      this.compare(ui, r.x, y, r.w, 'CHARGE', `${w.charge}s`, null); y += 9;
      this.compare(ui, r.x, y, r.w, 'POWER', `${w.power} BAR${w.power > 1 ? 'S' : ''}`, null); y += 11;
      const used = weaponPowerUsed(s.ship.weapons);
      const lvl = s.ship.systems.weapons.level;
      if (row.id.startsWith('bp_')) {
        const after = used + w.power;
        this.compare(ui, r.x, y, r.w, 'WEAPON POWER NEEDED', `${used}/${lvl}`, `${after}/${lvl}`);
        y += 10;
        if (after > lvl) { ui.text('RAISE WEAPONS LEVEL TO POWER EVERY GUN', r.x, y, { font: 'small', color: BAD }); y += 9; }
        if (s.ship.weapons.length >= MAX_WEAPONS) { ui.text('ALL HARDPOINTS FULL: SELL ONE FIRST', r.x, y, { font: 'small', color: BAD }); y += 9; }
        this.costChips(ui, r.x, y + 2, r.w, weaponCost(w));
      } else {
        const slot = Number(row.id.slice(5));
        ui.text(`SLOT ${slot + 1}: POWERED IN SLOT ORDER`, r.x, y, { font: 'small', color: COLORS.muted });
        y += 9;
        ui.text(s.ship.weapons.length > 1 ? `SELLS FOR ${sellValue(id)} SCRAP` : 'YOUR ONLY WEAPON: CANNOT SELL', r.x, y, { font: 'small', color: s.ship.weapons.length > 1 ? '#ffe2a8' : BAD });
        y += 9;
        if (slot > 0) ui.text('Q: MOVE UP ONE SLOT', r.x, y, { font: 'small', color: COLORS.muted });
      }
      return;
    }
    if (row.id.startsWith('hull_') || row.id === 'plating') {
      const ship = s.ship;
      if (row.id === 'plating') {
        const p = nextPlating(s);
        title(p?.name ?? 'Hull Plating');
        y += this.para(ui, r.x, y, r.w, 'Bolt extra alloy over the hull. Raises the maximum hull for every fight to come.', COLORS.dim) + 6;
        this.compare(ui, r.x, y, r.w, 'MAX HULL', `${ship.hullMax}`, p ? `${ship.hullMax + p.hull}` : null);
        y += 12;
        if (p) this.costChips(ui, r.x, y, r.w, p.cost);
        return;
      }
      const alloy = row.id === 'hull_alloy';
      title(alloy ? 'Weld Hull' : 'Patch Hull');
      y += this.para(ui, r.x, y, r.w, alloy ? `One Alloy Plate welds ${HULL_PER_ALLOY} hull points back on.` : `Scrap patches: ${HULL_SCRAP_PER_POINT} scrap per hull point, up to 5 at a time.`, COLORS.dim) + 6;
      const gain = alloy ? Math.min(HULL_PER_ALLOY, ship.hullMax - ship.hull) : Math.min(5, ship.hullMax - ship.hull, Math.floor(ship.scrap / HULL_SCRAP_PER_POINT));
      this.compare(ui, r.x, y, r.w, 'HULL', `${ship.hull}/${ship.hullMax}`, gain > 0 ? `${ship.hull + gain}/${ship.hullMax}` : null);
      y += 10;
      ui.bar(r.x, y, r.w, 6, ship.hull, ship.hullMax, '#ffb85c', { ghost: ship.hull + gain, segments: Math.min(20, ship.hullMax) });
      y += 12;
      this.costChips(ui, r.x, y, r.w, alloy ? { scrap: 0, items: { alloy: 1 } } : { scrap: HULL_SCRAP_PER_POINT * Math.max(1, gain), items: {} });
      return;
    }
    if (row.id.startsWith('mod_')) {
      const m = SUIT_MODS.find((x) => `mod_${x.id}` === row.id)!;
      const st = suitModStatus(s, m);
      title(m.name);
      y += this.para(ui, r.x, y, r.w, m.desc, COLORS.text) + 4;
      const hz = m.hazard ? `PROTECTS AGAINST ${m.hazard.toUpperCase()} WORLDS` : 'GENERAL PROTECTION';
      ui.text(hz, r.x, y, { font: 'small', color: COLORS.dim });
      y += 10;
      if (m.id === 'armor') { this.compare(ui, r.x, y, r.w, 'DAMAGE TAKEN', '100%', st === 'owned' ? null : '80%'); y += 10; }
      else { this.compare(ui, r.x, y, r.w, `${(m.hazard ?? '').toUpperCase()} DRAIN`, st === 'owned' ? 'NONE' : 'YES', st === 'owned' ? null : 'NONE'); y += 10; }
      if (st === 'owned') ui.text('FITTED', r.x, y + 4, { font: 'small', color: GOOD });
      else this.costChips(ui, r.x, y + 2, r.w, m.cost);
      this.suitPreview(ui, r, s.player.suit.color);
      return;
    }
    if (row.id.startsWith('paint_')) {
      const p = SUIT_PAINTS.find((x) => `paint_${x.id}` === row.id)!;
      title(p.name);
      y += this.para(ui, r.x, y, r.w, 'Cosmetic. Your robot sprays it on in one pass and polishes the visor while it is at it.', COLORS.dim) + 6;
      ui.text('BEFORE', r.x + 4, y, { font: 'small', color: COLORS.muted });
      ui.text('AFTER', r.x + 64, y, { font: 'small', color: COLORS.muted });
      this.drawSuit(ui, r.x, y + 8, s.player.suit.color);
      this.drawSuit(ui, r.x + 60, y + 8, p.color);
      const c = paintCost(s, p);
      this.costChips(ui, r.x + 124, y + 6, r.w - 124, { scrap: c, items: {} });
    }
  }

  private suitPreview(ui: UI, r: Rect, color: string): void {
    this.drawSuit(ui, r.x + r.w - 48, r.y + 2, color, 1);
  }

  private drawSuit(ui: UI, x: number, y: number, color: string, scale = 2): void {
    try {
      const look = { ...playerLook(false), outfit: 'suit' as const, outfitColor: color };
      const sh = ui.host.art().character(look);
      const fr = sh.anims.idle_down?.frames[0] ?? 0;
      const cols = Math.max(1, Math.floor(sh.image.w / sh.frameW));
      ui.rect(x, y, sh.frameW * scale + 4, sh.frameH * scale + 4, '#1b2448', 0.8);
      ui.image(sh.image, x + 2, y + 2, { scale, sx: (fr % cols) * sh.frameW, sy: Math.floor(fr / cols) * sh.frameH, sw: sh.frameW, sh: sh.frameH });
    } catch {
      ui.rect(x, y, 40, 60, color);
    }
  }

  override hints(): string {
    return this.tabs[this.tab]!.id === 'weapons' ? '◀▶ Tab   ▲▼ Select   E Build/Sell   Q Move up   Esc Close' : super.hints();
  }

  override tick(dt: number): void {
    const ui = this.uiRef;
    if (!ui) return;
    const row = this.current;
    this.sellArmT = Math.max(0, this.sellArmT - dt);
    if (this.sellArmed && (!row || !row.id.startsWith('slot_') || !this.sellArmed.startsWith(`${row.id.slice(5)}:`))) this.sellArmed = null;
    if (row?.id.startsWith('slot_') && ui.input.pressed('skillA')) {
      const res = promoteWeapon(gs(), Number(row.id.slice(5)));
      if (res.ok) {
        this.sel--;
        this.say('Moved up one hardpoint.', true, 'ui_confirm');
      } else this.say(res.reason ?? '', false);
      ui.input.consume('skillA');
    }
  }

  override blockedReason(row: Row): string | null {
    const s = gs();
    if (this.isChips) return this.chips.uid && row.id.startsWith('ch_chip_') ? chipStatusText(s, this.chips.uid, row.id.slice(3)) : null;
    if (row.id.startsWith('sys_')) {
      const k = row.id.slice(4) as ShipSystemId;
      return systemStatus(s, k) === 'max' ? 'Maximum level.' : `Need ${missing(s, systemCost(k, s.ship.systems[k].level))[0]}.`;
    }
    if (row.id === 'reactor') return s.ship.reactor >= REACTOR_MAX ? 'Maximum output.' : `Need ${missing(s, reactorCost(s.ship.reactor))[0]}.`;
    if (row.id.startsWith('bp_')) {
      const b = weaponBlueprints(s).find((x) => `bp_${x.def.id}` === row.id);
      if (!b?.unlocked) return 'Blueprint not decoded yet.';
      if (s.ship.weapons.length >= MAX_WEAPONS) return 'All hardpoints full. Sell one first.';
      return `Need ${missing(s, weaponCost(b.def))[0]}.`;
    }
    if (row.id.startsWith('slot_')) return 'Keep at least one weapon installed.';
    if (row.id.startsWith('mod_')) {
      const m = SUIT_MODS.find((x) => `mod_${x.id}` === row.id)!;
      const st = suitModStatus(s, m);
      return st === 'owned' ? 'Already fitted.' : st === 'no_suit' ? 'No suit issued yet.' : `Need ${missing(s, m.cost)[0]}.`;
    }
    if (row.id === 'plating') {
      const p = nextPlating(s);
      return p ? `Need ${missing(s, p.cost)[0]}.` : 'All plating fitted.';
    }
    if (row.id.startsWith('hull_')) return s.ship.hull >= s.ship.hullMax ? 'The hull is intact.' : row.id === 'hull_alloy' ? 'Need 1 Alloy Plate.' : `Need ${HULL_SCRAP_PER_POINT} scrap per point.`;
    if (row.id.startsWith('paint_')) return 'Already wearing it, or not enough scrap.';
    return null;
  }

  private done(res: Result, okText: string, fx: FabFx, sfx: 'build' | 'ui_confirm' | 'pickup' = 'build'): void {
    if (res.ok) {
      this.say(okText, true, sfx);
      this.fx(fx);
    } else {
      this.say(res.reason ?? 'Cannot do that.', false);
      this.fx('error');
    }
  }

  action(row: Row | undefined): Action | null {
    if (!row || row.header) return null;
    if (this.isChips) return this.chips.action(row, this.chipHost);
    const s = gs();
    if (row.id.startsWith('sys_')) {
      const k = row.id.slice(4) as ShipSystemId;
      const st = systemStatus(s, k);
      return { label: st === 'max' ? 'Max level' : 'Upgrade', enabled: st === 'available', run: () => this.done(upgradeSystem(s, k), `${SYSTEM_NAME[k]} raised to level ${s.ship.systems[k].level}.`, 'fabricate') };
    }
    if (row.id === 'reactor') {
      const ok = s.ship.reactor < REACTOR_MAX && canAfford(s, reactorCost(s.ship.reactor));
      return { label: 'Upgrade', enabled: ok, run: () => this.done(upgradeReactor(s), `Reactor now ${s.ship.reactor} bars.`, 'fabricate') };
    }
    if (row.id.startsWith('bp_')) {
      const id = row.id.slice(3);
      const b = weaponBlueprints(s).find((x) => x.def.id === id);
      const ok = !!b?.unlocked && s.ship.weapons.length < MAX_WEAPONS && canAfford(s, weaponCost(b.def));
      return { label: 'Build + install', enabled: ok, run: () => this.done(buyWeapon(s, id), `${weaponDef(id).name} installed in slot ${s.ship.weapons.length}.`, 'weapon') };
    }
    if (row.id.startsWith('slot_')) {
      const slot = Number(row.id.slice(5));
      const id = s.ship.weapons[slot] ?? '';
      const armed = this.sellArmed === `${slot}:${id}` && this.sellArmT > 0;
      return {
        label: armed ? 'Confirm sell' : `Sell +${sellValue(id)}`, enabled: s.ship.weapons.length > 1,
        run: () => {
          const name = weaponDef(id).name;
          if (!armed) {
            // selling is the one destructive choice here: ask for a second press
            this.sellArmed = `${slot}:${id}`;
            this.sellArmT = 3;
            this.say(`Press again to sell the ${name} for ${sellValue(id)} scrap.`, true, 'ui_move');
            return;
          }
          this.sellArmed = null;
          this.done(sellWeapon(s, slot), `Sold ${name} for ${sellValue(id)} scrap.`, 'sell', 'pickup');
          this.sel = Math.max(1, Math.min(this.sel, s.ship.weapons.length));
        },
      };
    }
    if (row.id === 'hull_scrap') return { label: 'Patch', enabled: s.ship.hull < s.ship.hullMax && s.ship.scrap >= HULL_SCRAP_PER_POINT, run: () => this.done(repairHullScrap(s), `Hull ${s.ship.hull}/${s.ship.hullMax}.`, 'fabricate') };
    if (row.id === 'hull_alloy') return { label: 'Weld', enabled: s.ship.hull < s.ship.hullMax && have(s, 'alloy') > 0, run: () => this.done(repairHullAlloy(s), `Hull ${s.ship.hull}/${s.ship.hullMax}.`, 'fabricate') };
    if (row.id === 'plating') {
      const p = nextPlating(s);
      return { label: p ? 'Fit plating' : 'All fitted', enabled: !!p && canAfford(s, p.cost), run: () => this.done(buyPlating(s), `Max hull now ${s.ship.hullMax}.`, 'fabricate') };
    }
    if (row.id.startsWith('mod_')) {
      const m = SUIT_MODS.find((x) => `mod_${x.id}` === row.id)!;
      const st = suitModStatus(s, m);
      return { label: st === 'owned' ? 'Fitted' : 'Fit to suit', enabled: st === 'available', run: () => this.done(buySuitMod(s, m.id), `${m.name} fitted to your suit.`, 'fabricate') };
    }
    if (row.id.startsWith('paint_')) {
      const p = SUIT_PAINTS.find((x) => `paint_${x.id}` === row.id)!;
      const on = s.player.suit.color.toLowerCase() === p.color.toLowerCase();
      return { label: on ? 'Wearing' : 'Paint suit', enabled: !on && s.ship.scrap >= paintCost(s, p), run: () => this.done(applyPaint(s, p.id), `Suit painted ${p.name}.`, 'paint', 'ui_confirm') };
    }
    return null;
  }
}

function nameOf(id: string): string {
  return ITEMS.find((i) => i.id === id)?.name ?? id;
}
