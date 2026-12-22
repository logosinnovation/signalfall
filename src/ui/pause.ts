// Global pause menu. install() runs a global script that opens it on Tab / Esc / Start in any gameplay scene
// (no modal open, no cutscene, no transition). While open the scene's update is frozen (the sim really pauses).
// Pages: Resume, Status, Robot, Inventory, Crew, Log, Settings, Save, Load, Quit to Title.

import { COLORS, Confirm, Menu, type Engine, type Modal, type UI } from '../engine';
import { ABILITIES, GATE_LABEL, ITEMS, SUIT_MODS, type AbilityDef, type ItemDef } from '../contracts/gameplay';
import { ROLE_COLOR, ROLE_LABEL, SHIP_SYSTEMS, type Role, type ShipSystemId } from '../contracts/state';
import { COMMS, ROLE_CARDS, ROLE_OBJECTIVES, SHARDS, getComm, getShard } from '../data/story';
import {
  FIELD_USES, GAMEPLAY_SCENES, count, dropsText, gs, handoverText, heal, isOwnAutosave, itemDef, jingleSafe, keepBeforeSwitch, keptSaves, planSwitch,
  removeItem, resumeSave, save, sessionOnly, setAside, sfxSafe, slotInfo, slotProblem, stuckText, syncHelmet, type AnySlot, type SlotInfo,
} from '../game';
import { heardComms, readShards } from '../game/ext/ship';
import { robotStats, robotUpgradeDef } from '../systems/upgrades/robot';
import { skillWord } from '../systems/upgrades/crew';
import {
  BAD, Floaters, GOLD, GOOD, ListView, clip, drawPortrait, drawSprite, fit, keyHint, labelBar, para, safeIcon, sectionTitle,
  unclip, type Rect, type Row,
} from './kit';
import { squadPage } from './squad';
import { indexPage } from './sindex';

export type PageId = 'resume' | 'status' | 'robot' | 'squad' | 'index' | 'inventory' | 'crew' | 'log' | 'settings' | 'save' | 'load' | 'quit';

interface Card {
  icon?: string;
  iconScale?: number;
  sprite?: string;
  title: string;
  tag?: string;
  tagColor?: string;
  stats?: [string, string, string?][];
  body?: string;
  bodyColor?: string;
  foot?: string;
  footColor?: string;
}

export interface Page {
  id: PageId;
  label: string;
  icon: () => string;
  rows(): Row[];
  header?(ui: UI, r: Rect): number;
  detail(ui: UI, r: Rect, row: Row | null): void;
  activate?(row: Row): void;
  /** Footer label for the confirm key on the current row. */
  action?(row: Row | null): string | null;
  listW?: number;
  dim?(): boolean;
  /** Right on a plain row moves the selection this many rows (fast scrolling). */
  jump?: number;
}

/** What a page module (squad.ts, sindex.ts) gets from the menu. */
export interface PageHost {
  say(text: string, color?: string): void;
  confirm(text: string, onYes: () => void, yes?: string): void;
}

const QUALITIES = ['low', 'medium', 'high'] as const;
const SPEEDS = ['slow', 'normal', 'fast', 'instant'] as const;
const SYSTEM_LABEL: Record<ShipSystemId, string> = { shields: 'Shields', engines: 'Engines', weapons: 'Weapons', sensors: 'Sensors', bay: 'Robot Bay' };
const SYSTEM_DESC: Record<ShipSystemId, string> = {
  shields: 'Absorbs incoming fire. Every two powered levels add a shield layer.',
  engines: 'Charges the jump drive and helps the ship dodge.',
  weapons: 'Powers the guns. More power means more weapons armed.',
  sensors: 'Reveals enemy rooms and scans farther across the map.',
  bay: 'Launches repair drones and keeps the Robot Bay running.',
};
const LOCATION: Record<string, string> = {
  earth: 'Cape Meridian', phoenix: 'The Phoenix', nova: 'Nova Galactica', stationx: 'Station X', ship: 'The ship, in orbit',
  galaxy: 'Galaxy map', planet: 'Planet surface', finale: "Cantor's Deep", travel: 'In transit', shipcombat: 'Ship combat',
};
const USE_HEAL: Record<string, number> = { ration: 15, medkit: 35 };
/** Heal amount for a consumable; Mastered Ration Synth (ab_ration_synth_2) makes rations heal 25% more. */
function healFor(id: string): number {
  const base = USE_HEAL[id] ?? 0;
  if (id === 'ration' && gs().robot.upgrades.includes('ab_ration_synth_2')) return Math.round(base * 1.25);
  return base;
}
const KIND_LABEL: Record<string, string> = { consumable: 'SUPPLIES', component: 'COMPONENTS', good: 'TRADE GOODS', key: 'KEY ITEMS' };
const KIND_TAG: Record<string, string> = { consumable: 'SUPPLY', component: 'COMPONENT', good: 'TRADE GOOD', key: 'KEY ITEM' };

const SCENES_ALLOWED: readonly string[] = [...GAMEPLAY_SCENES, 'travel', 'shipcombat'];

let active: PauseMenu | null = null;

function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60);
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

function roleColor(): string {
  const r = gs().player.role;
  return r ? ROLE_COLOR[r] : COLORS.accent;
}

function sceneObj(engine: Engine): { inCutscene?: boolean } | null {
  return engine.current as unknown as { inCutscene?: boolean } | null;
}

/** Why saving is not possible right now (null = it is). */
function saveBlocker(engine: Engine): string | null {
  const id = engine.scenes.id;
  if (!GAMEPLAY_SCENES.includes(id)) return 'Saving is not available here.';
  if (engine.ui.has('engagement')) return 'You cannot save during an engagement.';
  if (sceneObj(engine)?.inCutscene) return 'You cannot save during a cutscene.';
  return null;
}

// ───────────────────────────── freeze ─────────────────────────────

interface Frozen {
  sc: Record<string, unknown>;
  hadUpdate: boolean;
  update: unknown;
  hadPre: boolean;
  pre: unknown;
}

function freezeScene(engine: Engine): Frozen | null {
  const sc = engine.current as unknown as Record<string, unknown> | null;
  if (!sc) return null;
  const has = (k: string) => Object.prototype.hasOwnProperty.call(sc, k);
  const f: Frozen = { sc, hadUpdate: has('update'), update: sc.update, hadPre: has('preRender'), pre: sc.preRender };
  const origPre = sc.preRender as ((a: number) => void) | undefined;
  sc.update = () => undefined;
  // with update frozen, actor positions stop changing: render at alpha 1 so nothing shimmers
  if (typeof origPre === 'function') sc.preRender = () => origPre.call(sc, 1);
  return f;
}

function unfreezeScene(f: Frozen | null): void {
  if (!f) return;
  const { sc } = f;
  if (f.hadUpdate) sc.update = f.update;
  else delete sc.update;
  if (f.hadPre) sc.preRender = f.pre;
  else delete sc.preRender;
}

// ───────────────────────────── detail card ─────────────────────────────

function drawCard(ui: UI, engine: Engine, r: Rect, c: Card, accent: string): void {
  const sc = c.iconScale ?? 2;
  const box = 40;
  ui.rect(r.x + 2, r.y + 2, box, box, '#0b0e1f', 0.9);
  ui.frame(r.x + 2, r.y + 2, box, box, accent, 0.8);
  if (c.sprite) drawSprite(ui, engine, c.sprite, r.x + 4, r.y + 4, box - 4, sc > 1 ? 2 : 1);
  else if (c.icon) safeIcon(ui, c.icon, r.x + 2 + Math.round((box - 12 * sc) / 2), r.y + 2 + Math.round((box - 12 * sc) / 2), sc);
  const tx = r.x + box + 10;
  ui.text(fit(ui, c.title, r.w - box - 14), tx, r.y + 5, { color: '#ffffff', shadow: true, markup: false });
  if (c.tag) ui.text(fit(ui, c.tag, r.w - box - 14, 'small'), tx, r.y + 19, { font: 'small', color: c.tagColor ?? accent, markup: false });
  let y = r.y + box + 10;
  const st = c.stats ?? [];
  // short detail panes (portrait screens): two stat columns so the body (and its field use) still shows
  const two = st.length > 3 && !!c.body && r.w >= 180 && r.y + r.h - (y + st.length * 11 + 5) < 36;
  const cw = two ? Math.floor(r.w / 2) : r.w;
  st.forEach(([k, v, col], i) => {
    const cx = r.x + (two ? (i % 2) * cw : 0), cy = y + (two ? Math.floor(i / 2) : i) * 11;
    ui.text(k, cx + 4, cy + 2, { font: 'small', color: COLORS.muted });
    const vx = two ? ui.measure(k, 'small') + 10 : 78;
    // very narrow columns (portrait) set the values small too
    const f = two && cw < 130 ? 'small' : 'body';
    ui.text(fit(ui, v, cw - vx - 6, f), cx + vx, cy + (f === 'small' ? 2 : 0), { font: f, color: col ?? COLORS.text, markup: false });
  });
  y += (two ? Math.ceil(st.length / 2) : st.length) * 11;
  if (c.stats?.length) {
    ui.rect(r.x + 2, y + 1, r.w - 4, 1, accent, 0.3);
    y += 5;
  }
  if (c.body) {
    const footH = c.foot ? 14 : 0;
    const lines = Math.max(1, Math.floor((r.y + r.h - y - footH) / 11));
    para(ui, c.body, r.x + 4, y, r.w - 8, lines, c.bodyColor ?? COLORS.text);
  }
  if (c.foot) ui.text(fit(ui, c.foot, r.w - 8), r.x + 4, r.y + r.h - 12, { color: c.footColor ?? GOLD, markup: false });
}

function emptyDetail(ui: UI, r: Rect, text: string): void {
  para(ui, text, r.x + 4, r.y + 6, r.w - 8, 8, COLORS.dim);
}

// ───────────────────────────── field uses ─────────────────────────────

/** The FIELD stat row of a key-bound ability (none for gate-only ones), as the planet HUD names it. */
function fieldStat(id: string): [string, string, string?][] {
  const f = FIELD_USES[id];
  return f ? [['FIELD', f.label, GOOD]] : [];
}

/** The gate description followed by what the ability does to encounter units in the field. */
function withField(desc: string, id: string): string {
  const f = FIELD_USES[id];
  return f ? `${desc}  Field: ${f.text}` : desc;
}

// ───────────────────────────── engagement lock ─────────────────────────────

/** Pages that only look (no actions) while the menu is open over an engagement, and why. */
const ENGAGE_LOCK: Partial<Record<PageId, string>> = {
  squad: 'Read-only during an engagement.',
  inventory: 'No item use mid-engagement.',
  save: 'No saving mid-engagement.',
  load: 'No loading mid-engagement.',
  quit: 'Finish the engagement first.',
};

function engagementLock(engine: Engine, menu: PauseMenu, p: Page): Page {
  const why = ENGAGE_LOCK[p.id];
  if (!why) return p;
  const live = () => engine.ui.has('engagement');
  return {
    ...p,
    // the squad and the bag stay browsable (not greyed); save, load and quit have nothing to show
    dim: () => (live() && p.id !== 'squad' && p.id !== 'inventory') || !!p.dim?.(),
    action: (row) => (live() ? null : p.action ? p.action(row) : null),
    activate: (row) => {
      if (!live()) return p.activate?.(row);
      sfxSafe('ui_error');
      menu.say(why, BAD);
    },
    detail: (ui, r, row) => {
      p.detail(ui, r, row);
      if (!live()) return;
      ui.rect(r.x, r.y + r.h - 17, r.w, 16, '#0b0e1f', 1);
      ui.rect(r.x, r.y + r.h - 17, r.w, 1, BAD, 0.4);
      safeIcon(ui, 'i_alert', r.x + 4, r.y + r.h - 15);
      ui.text(fit(ui, why, r.w - 24), r.x + 19, r.y + r.h - 13, { color: BAD, markup: false });
    },
  };
}

// ───────────────────────────── pages ─────────────────────────────

function buildPages(engine: Engine, menu: PauseMenu): Page[] {
  const S = gs;
  const accent = () => roleColor();
  const msg = (text: string, color: string = GOLD) => menu.say(text, color);

  // ── resume ──
  const resume: Page = {
    id: 'resume', label: 'Resume', icon: () => 'i_star',
    rows: () => [],
    detail(ui, r) {
      const s = S();
      let y = r.y + 4;
      sectionTitle(ui, 'OBJECTIVE', r.x + 2, y, r.w - 4, '#ffb85c');
      y += 11;
      y = para(ui, s.story.objective ?? 'No objective right now. Explore, talk to people.', r.x + 4, y, r.w - 8, 4, COLORS.text) + 6;
      sectionTitle(ui, 'WHERE', r.x + 2, y, r.w - 4);
      y += 11;
      ui.text(LOCATION[engine.scenes.id] ?? LOCATION[s.location.scene] ?? 'Somewhere', r.x + 4, y, { color: COLORS.text });
      ui.text(`Day ${s.clock.day}`, r.x + r.w - 4, y, { align: 'right', color: GOLD });
      y += 12;
      ui.text(`Time played ${fmtTime(s.playtimeSec)}`, r.x + 4, y, { color: COLORS.dim });
      y += 16;
      sectionTitle(ui, 'SO FAR', r.x + 2, y, r.w - 4);
      y += 12;
      const st = s.stats;
      const items: [string, number][] = [
        ['Jumps', st.jumps], ['Worlds visited', st.worldsVisited], ['Relays restored', st.relaysRestored],
        ['Robots rebooted', st.robotsRebooted], ['Robots defeated', st.enemiesDisabled], ['Signals lost', st.evacuations],
      ];
      const colW = Math.floor((r.w - 8) / 2);
      items.forEach(([k, v], i) => {
        const x = r.x + 4 + (i % 2) * colW, yy = y + Math.floor(i / 2) * 13;
        ui.text(k, x, yy + 2, { font: 'small', color: COLORS.muted });
        ui.text(String(v), x + colW - 12, yy, { align: 'right', color: '#ffffff' });
      });
      y += 3 * 13 + 6;
      sectionTitle(ui, 'COMPANIONS', r.x + 2, y, r.w - 4);
      y += 12;
      const rc = s.player.role ? ROLE_COLOR[s.player.role] : COLORS.accent;
      ui.text(`${s.robot.name || 'Your robot'}  -  level ${s.robot.level}`, r.x + 4, y, { color: rc, markup: false });
      ui.text(`${s.robot.integrity}/${s.robot.integrityMax} integrity`, r.x + r.w - 4, y, { align: 'right', color: COLORS.dim });
      y += 12;
      if (s.partner.assigned) ui.text(`${s.partner.name}${s.partner.robotName ? `  and ${s.partner.robotName}` : ''}`, r.x + 4, y, { color: COLORS.text, markup: false });
      else ui.text('Your partner joins you at Station X.', r.x + 4, y, { color: COLORS.muted });
      y += 18;
      const ink = ui.input;
      let kx = r.x + 4;
      kx += keyHint(ui, kx, Math.min(y, r.y + r.h - 12), ink.glyph('menu'), 'Back to the game');
    },
  };

  // ── status ──
  const status: Page = {
    id: 'status', label: 'Status', icon: () => (S().player.role ? `i_role_${S().player.role}` : 'i_health'),
    header(ui, r) {
      const s = S();
      const ac = accent();
      drawPortrait(ui, engine, { speaker: 'player' }, r.x + 3, r.y + 3, 1, ac);
      const tx = r.x + 62;
      ui.text(s.player.name || 'Specialist', tx, r.y + 3, { font: 'body', color: '#ffffff', shadow: true, markup: false });
      const roleTxt = s.player.role ? ROLE_LABEL[s.player.role] : 'Cadet';
      ui.text(roleTxt.toUpperCase(), tx, r.y + 16, { font: 'small', color: ac });
      if (s.partner.assigned) ui.text(`PARTNER ${s.partner.name.split(' ')[0].toUpperCase()}${s.partner.role ? ` - ${s.partner.role.toUpperCase()}` : ''}`, r.x + r.w - 4, r.y + 16, { font: 'small', align: 'right', color: COLORS.dim });
      labelBar(ui, tx, r.y + 26, r.w - 66, 'HEALTH', s.player.health, 100, s.player.health <= 25 ? BAD : '#ff7a7f', `${s.player.health}`, 10);
      const outfit = s.player.outfit === 'suit' ? (s.player.helmet ? 'Suit, helmet on' : 'Suit, helmet off') : s.player.outfit.replace('_', ' ');
      ui.text(`Wearing: ${outfit}`, tx, r.y + 44, { font: 'small', color: COLORS.dim });
      ui.rect(r.x, r.y + 56, r.w, 1, ac, 0.35);
      return 60;
    },
    rows() {
      const s = S();
      const rows: Row[] = [];
      const role = s.player.role;
      rows.push({ id: 'h_skills', label: 'ROLE SKILLS', header: true });
      const skills = role ? ABILITIES.filter((a) => a.owner === 'player' && a.role === role) : [];
      let slot = 0;
      for (const a of skills) {
        const key = a.kind === 'passive' ? 'Passive' : slot === 0 ? (slot++, 'Q') : slot === 1 ? (slot++, 'F') : 'At a gate';
        rows.push({ id: `skill_${a.id}`, label: a.name, icon: a.icon, right: key, data: { kind: 'skill', a, key } });
      }
      if (!skills.length) rows.push({ id: 'noskill', label: 'No role chosen yet', info: true, disabled: true });
      rows.push({ id: 'h_suit', label: 'SUIT', header: true });
      rows.push({ id: 'suit', label: 'Space suit', icon: 'i_hull', right: s.player.suit.issued ? 'Issued' : 'Not issued', rightColor: s.player.suit.issued ? GOOD : COLORS.muted, data: { kind: 'suit' }, info: true });
      for (const m of SUIT_MODS) {
        const have = s.player.suit.mods.includes(m.id);
        rows.push({ id: `mod_${m.id}`, label: m.name, right: have ? '✓ Fitted' : 'Not fitted', rightColor: have ? GOOD : COLORS.muted, disabled: !have && !s.player.suit.issued, data: { kind: 'mod', m, have }, info: true });
      }
      rows.push({ id: 'h_obj', label: 'ROLE OBJECTIVE', header: true });
      const ro = s.story.roleObjective;
      rows.push({ id: 'obj', label: role ? ROLE_OBJECTIVES[role][s.story.flags.briefed ? 'late' : 'early'].title : 'Not assigned', icon: 'i_objective', right: `${Math.min(ro.progress, ro.goal)}/${ro.goal}`, rightColor: ro.done ? GOOD : COLORS.dim, data: { kind: 'obj' }, info: true });
      return rows;
    },
    detail(ui, r, row) {
      const s = S();
      const ac = accent();
      const d = row?.data as { kind: string; a?: AbilityDef; key?: string; m?: (typeof SUIT_MODS)[number]; have?: boolean } | undefined;
      if (!row || !d) return emptyDetail(ui, r, 'Your role gives you skills in the field. Q and F trigger them.');
      if (d.kind === 'skill' && d.a) {
        const a = d.a;
        drawCard(ui, engine, r, {
          icon: a.icon, title: a.name, tag: a.kind.toUpperCase(), tagColor: ac,
          stats: [['KEY', d.key === 'Passive' ? 'Always on' : d.key === 'At a gate' ? 'Used at a gate' : (d.key ?? '-')], ['COOLDOWN', a.kind === 'passive' ? '-' : `${a.cooldown}s`], ['OPENS', a.solves.length ? a.solves.map((g) => GATE_LABEL[g]).join(', ') : 'No gates'], ...fieldStat(a.id)],
          body: withField(a.desc, a.id),
        }, ac);
      } else if (d.kind === 'suit') {
        drawCard(ui, engine, r, {
          icon: 'i_hull', title: 'Space suit', tag: s.player.suit.issued ? 'ISSUED' : 'NOT ISSUED', tagColor: s.player.suit.issued ? GOOD : COLORS.muted,
          stats: [['PAINT', s.player.suit.color.toUpperCase(), s.player.suit.color], ['MODS', `${s.player.suit.mods.length}/${SUIT_MODS.length}`]],
          body: s.player.suit.issued ? 'Your helmet goes on in thin air and slides back where it is safe. Mods are fitted at the ship Fabricator.' : 'Okafor issues your suit on Nova Galactica.',
        }, ac);
      } else if (d.kind === 'mod' && d.m) {
        drawCard(ui, engine, r, {
          icon: 'i_hull', title: d.m.name, tag: d.have ? 'FITTED' : 'NOT FITTED', tagColor: d.have ? GOOD : COLORS.muted,
          stats: [['PROTECTS', d.m.hazard ? d.m.hazard[0].toUpperCase() + d.m.hazard.slice(1) : 'General']],
          body: d.m.desc, foot: d.have ? undefined : 'Fit it at the ship Fabricator.', footColor: COLORS.dim,
        }, ac);
      } else if (d.kind === 'obj') {
        const role = s.player.role;
        const o = role ? ROLE_OBJECTIVES[role][s.story.flags.briefed ? 'late' : 'early'] : null;
        const ro = s.story.roleObjective;
        drawCard(ui, engine, r, {
          icon: role ? `i_role_${role}` : 'i_objective', title: o?.title ?? 'Role objective', tag: ro.done ? 'COMPLETE' : 'IN PROGRESS', tagColor: ro.done ? GOOD : '#ffb85c',
          stats: [['PROGRESS', `${Math.min(ro.progress, ro.goal)} of ${ro.goal}`, ro.done ? GOOD : undefined]],
          body: o?.text ?? '',
        }, ac);
        ui.bar(r.x + 4, r.y + r.h - 12, r.w - 8, 6, ro.progress, Math.max(1, ro.goal), ro.done ? GOOD : ac, { segments: Math.min(10, ro.goal) });
      }
    },
  };

  // ── robot ──
  const robot: Page = {
    id: 'robot', label: 'Robot', icon: () => 'i_integrity',
    header(ui, r) {
      const s = S();
      const ac = accent();
      const st = robotStats(s);
      drawPortrait(ui, engine, { portraitId: s.robot.role ? `p_robot_${s.robot.role}` : undefined }, r.x + 3, r.y + 3, 1, ac);
      const tx = r.x + 62;
      ui.text(s.robot.name || 'Your robot', tx, r.y + 3, { color: '#ffffff', shadow: true, markup: false });
      ui.text(`LEVEL ${st.level}${st.standby ? '  STANDBY' : ''}`, r.x + r.w - 4, r.y + 5, { font: 'small', align: 'right', color: st.standby ? BAD : ac });
      const xpTxt = st.xpNext === null ? 'MAX' : `${s.robot.xp - st.xpLevel}/${st.xpNext - st.xpLevel}`;
      labelBar(ui, tx, r.y + 14, r.w - 66, 'XP', st.xpNext === null ? 1 : s.robot.xp - st.xpLevel, st.xpNext === null ? 1 : Math.max(1, st.xpNext - st.xpLevel), '#ffe2a8', xpTxt);
      const bw = Math.floor((r.w - 66 - 8) / 2);
      labelBar(ui, tx, r.y + 33, bw, 'INTEGRITY', st.integrity, st.integrityMax, GOOD);
      labelBar(ui, tx + bw + 8, r.y + 33, bw, 'ENERGY', st.energy, st.energyMax, COLORS.accent);
      ui.text(`Chassis Mk ${['-', 'I', 'II', 'III'][st.chassis]}   Power cell Mk ${['-', 'I', 'II', 'III'][st.cell]}`, tx, r.y + 52, { font: 'small', color: COLORS.dim });
      ui.rect(r.x, r.y + 60, r.w, 1, ac, 0.35);
      return 64;
    },
    rows() {
      const s = S();
      const rows: Row[] = [];
      if (!s.robot.role) return [{ id: 'none', label: 'No robot assigned yet', info: true, disabled: true }];
      const st = robotStats(s);
      rows.push({ id: 'h_design', label: 'DESIGN', header: true });
      rows.push({ id: 'design', label: `${ROLE_CARDS[s.robot.role].role} robot`, icon: `i_role_${s.robot.role}`, info: true, data: { kind: 'design' } });
      rows.push({ id: 'h_ab', label: 'ABILITIES', header: true });
      st.abilities.forEach((a, i) => {
        rows.push({
          id: `ab_${a.id}`, label: a.name, icon: a.icon, disabled: !a.unlocked, info: true,
          right: a.unlocked ? (a.tier ? ['', 'TUNED', 'MASTER'][a.tier] : `${a.energy} EN`) : `LV ${a.unlockLevel}`,
          rightColor: a.unlocked ? (a.tier ? GOLD : COLORS.dim) : BAD, data: { kind: 'ab', a, i },
        });
      });
      rows.push({ id: 'h_up', label: 'INSTALLED UPGRADES', header: true });
      const ups = s.robot.upgrades ?? [];
      if (!ups.length) rows.push({ id: 'noup', label: 'None yet. The Robot Bay fits them.', info: true, disabled: true });
      for (const id of ups) {
        const u = robotUpgradeDef(id);
        rows.push({ id: `up_${id}`, label: u?.name ?? id, icon: u?.kind === 'cell' ? 'i_energy' : u?.kind === 'chassis' ? 'i_integrity' : 'i_star', info: true, data: { kind: 'up', u } });
      }
      return rows;
    },
    detail(ui, r, row) {
      const s = S();
      const ac = accent();
      const d = row?.data as { kind: string; a?: ReturnType<typeof robotStats>['abilities'][number]; i?: number; u?: ReturnType<typeof robotUpgradeDef> } | undefined;
      if (!row || !d) return emptyDetail(ui, r, 'Assign a robot at the Phoenix to see it here.');
      if (d.kind === 'design' && s.robot.role) {
        const c = ROLE_CARDS[s.robot.role];
        drawCard(ui, engine, r, {
          icon: `i_role_${s.robot.role}`, title: `${s.robot.name || c.defaultName}`, tag: c.robot.toUpperCase(), tagColor: ac,
          body: `${c.ability}.  Tradeoff: ${c.tradeoff}`, bodyColor: GOLD,
          foot: `Press ${ui.input.glyph('ask')} in the field to ask for a hint.`, footColor: COLORS.dim,
        }, ac);
      } else if (d.kind === 'ab' && d.a) {
        const a = d.a;
        const def = ABILITIES.find((x) => x.id === a.id);
        const tier = ['Base', 'Tuned', 'Mastered'][a.tier];
        drawCard(ui, engine, r, {
          icon: a.icon, title: a.name, tag: (def?.kind ?? '').toUpperCase(), tagColor: ac,
          stats: [
            ['UNLOCKS', `Robot level ${a.unlockLevel}`, a.unlocked ? GOOD : BAD],
            ['ENERGY', `${a.energy}`], ['COOLDOWN', `${a.cooldown}s`], ['TIER', tier, a.tier ? GOLD : undefined],
            ['KEY', d.i !== undefined && d.i < 4 ? `${ui.input.glyph(('ability' + (d.i + 1)) as 'ability1')}` : '-'],
            ['OPENS', def?.solves.length ? def.solves.map((g) => GATE_LABEL[g]).join(', ') : 'No gates'],
            ...fieldStat(a.id),
          ],
          body: withField(a.mastery ? `${def?.desc ?? ''} ${a.mastery}` : def?.desc ?? '', a.id),
          foot: a.unlocked ? undefined : `Locked until level ${a.unlockLevel}.`, footColor: BAD,
        }, ac);
      } else if (d.kind === 'up' && d.u) {
        drawCard(ui, engine, r, { icon: 'i_star', title: d.u.name, tag: d.u.kind.toUpperCase(), tagColor: GOLD, body: d.u.desc }, ac);
      }
    },
  };

  // ── inventory ──
  const itemRows = (): Row[] => {
    const rows: Row[] = [];
    for (const kind of ['consumable', 'component', 'good', 'key'] as const) {
      const list = ITEMS.filter((i) => i.kind === kind && count(i.id) > 0);
      if (!list.length) continue;
      rows.push({ id: `h_${kind}`, label: KIND_LABEL[kind], header: true });
      for (const it of list) rows.push({ id: it.id, label: it.name, icon: it.icon, right: `x${count(it.id)}`, rightColor: '#ffffff', data: it });
    }
    // unknown ids still show (never lose an item from view)
    const known = new Set(ITEMS.map((i) => i.id));
    const extra = Object.entries(S().inventory).filter(([id, n]) => !known.has(id) && n > 0);
    if (extra.length) {
      rows.push({ id: 'h_other', label: 'OTHER', header: true });
      for (const [id, n] of extra) rows.push({ id, label: id, icon: 'i_sample', right: `x${n}`, info: true });
    }
    if (!rows.length) rows.push({ id: 'empty', label: 'Your pack is empty', info: true, disabled: true });
    return rows;
  };
  const inventory: Page = {
    id: 'inventory', label: 'Inventory', icon: () => 'i_servo',
    header(ui, r) {
      const s = S();
      const w = Math.floor(r.w / 4);
      const cells: [string, string, string, string][] = [
        ['i_scrap', 'SCRAP', String(s.ship.scrap), GOLD], ['i_fuel', 'FUEL', String(s.ship.fuel), '#c8f8ff'],
        ['i_hull', 'HULL', `${s.ship.hull}/${s.ship.hullMax}`, '#ffffff'], ['i_health', 'HEALTH', `${s.player.health}%`, s.player.health <= 25 ? BAD : '#ffffff'],
      ];
      cells.forEach(([ic, k, v, col], i) => {
        const x = r.x + i * w;
        safeIcon(ui, ic, x + 2, r.y + 2);
        ui.text(k, x + 17, r.y + 1, { font: 'small', color: COLORS.muted });
        ui.text(v, x + 17, r.y + 9, { color: col });
      });
      ui.rect(r.x, r.y + 22, r.w, 1, accent(), 0.35);
      return 26;
    },
    rows: itemRows,
    detail(ui, r, row) {
      const it = row?.data as ItemDef | undefined;
      if (!it) return emptyDetail(ui, r, 'Rations and Medkits can be used from here. Components are spent at the ship Fabricator and Robot Bay.');
      const n = count(it.id);
      const h = healFor(it.id);
      const full = S().player.health >= 100;
      drawCard(ui, engine, r, {
        icon: it.icon, title: it.name, tag: `${KIND_TAG[it.kind] ?? it.kind.toUpperCase()}  ${'★'.repeat(it.rarity)}`, tagColor: it.rarity >= 3 ? GOLD : accent(),
        stats: [['OWNED', String(n), '#ffffff'], ['VALUE', it.value ? `${it.value} scrap` : 'Not for sale']],
        body: it.desc,
        foot: h ? (full ? 'Health is already full.' : `${ui.input.glyph('confirm')}: Use  (+${h} health)`) : undefined,
        footColor: h && full ? COLORS.muted : GOOD,
      }, accent());
    },
    action: (row) => (row && USE_HEAL[row.id] ? 'Use' : null),
    activate(row) {
      const h = healFor(row.id);
      if (!h) return;
      const s = S();
      if (s.player.health >= 100) {
        sfxSafe('ui_error');
        msg('Health is already full.', COLORS.muted);
        return;
      }
      if (removeItem(row.id, 1) < 1) return;
      const before = s.player.health;
      heal(h);
      sfxSafe('heal');
      engine.ui.flash('#a6e07a', 0.18);
      menu.floaters.add(`+${s.player.health - before}`, menu.floatX, menu.floatY, GOOD);
      msg(`${itemDef(row.id)?.name ?? row.id} used.`, GOOD);
    },
  };

  // ── crew ──
  const crew: Page = {
    id: 'crew', label: 'Crew', icon: () => 'i_crew',
    header(ui, r) {
      const s = S();
      const ac = accent();
      if (s.partner.assigned) {
        drawPortrait(ui, engine, { speaker: 'partner' }, r.x + 3, r.y + 3, 1, ac);
        const tx = r.x + 62;
        ui.text(s.partner.name, tx, r.y + 4, { color: '#ffffff', shadow: true, markup: false });
        ui.text(`${s.partner.role ? ROLE_LABEL[s.partner.role].toUpperCase() : 'PARTNER'}${s.partner.robotName ? `  -  ROBOT ${s.partner.robotName.toUpperCase()}` : ''}`, tx, r.y + 17, { font: 'small', color: COLORS.dim });
        labelBar(ui, tx, r.y + 29, Math.floor((r.w - 66) / 2) - 4, 'HULL', s.ship.hull, s.ship.hullMax, GOOD);
        labelBar(ui, tx + Math.floor((r.w - 66) / 2) + 4, r.y + 29, Math.floor((r.w - 66) / 2) - 4, 'REACTOR', s.ship.reactor, Math.max(s.ship.reactor, 8), COLORS.accent, String(s.ship.reactor));
      } else {
        ui.text('No partner yet', r.x + 4, r.y + 6, { color: COLORS.dim });
        labelBar(ui, r.x + 4, r.y + 20, r.w - 8, 'HULL', s.ship.hull, s.ship.hullMax, GOOD);
      }
      ui.rect(r.x, r.y + 56, r.w, 1, ac, 0.35);
      return 60;
    },
    rows() {
      const s = S();
      const rows: Row[] = [{ id: 'h_crew', label: `RESCUED ROBOTS (${s.ship.crew.length})`, header: true }];
      if (!s.ship.crew.length) rows.push({ id: 'nocrew', label: 'None yet. Reboot hushed machines.', info: true, disabled: true });
      for (const c of s.ship.crew) rows.push({ id: `c_${c.id}`, label: c.name, sprite: c.sprite, right: c.station ? SYSTEM_LABEL[c.station] : 'Idle', rightColor: c.station ? GOOD : COLORS.muted, info: true, data: { kind: 'crew', c } });
      rows.push({ id: 'h_sys', label: 'SHIP STATIONS', header: true });
      for (const id of SHIP_SYSTEMS) {
        const sys = s.ship.systems[id];
        const m = s.ship.crew.find((c) => c.station === id);
        rows.push({ id: `s_${id}`, label: SYSTEM_LABEL[id], icon: `i_ship_${id}`, right: `Lv ${sys?.level ?? 0}`, rightColor: sys?.damage ? BAD : COLORS.dim, info: true, data: { kind: 'sys', id, m } });
      }
      return rows;
    },
    detail(ui, r, row) {
      const s = S();
      const d = row?.data as { kind: string; c?: (typeof s.ship.crew)[number]; id?: ShipSystemId } | undefined;
      if (!row || !d) return emptyDetail(ui, r, 'Robots you reboot in the field can man ship stations. Assign them at the ship Crew panel.');
      if (d.kind === 'crew' && d.c) {
        const c = d.c;
        drawCard(ui, engine, r, {
          sprite: c.sprite, title: c.name, tag: c.station ? `MANNING ${SYSTEM_LABEL[c.station].toUpperCase()}` : 'WAITING FOR A STATION', tagColor: c.station ? GOOD : COLORS.muted,
          stats: [['SKILL', skillWord(c.skill) + ' ' + '★'.repeat(Math.max(1, Math.min(3, c.skill))), GOLD], ['CONDITION', `${Math.round(c.hp)} hp`]],
          body: c.station ? 'A steady hand on the console. Stations with crew run better.' : 'Give it a station on the ship and it will start earning its keep.',
        }, accent());
      } else if (d.kind === 'sys' && d.id) {
        const sys = s.ship.systems[d.id];
        const m = s.ship.crew.filter((c) => c.station === d.id);
        drawCard(ui, engine, r, {
          icon: `i_ship_${d.id}`, title: SYSTEM_LABEL[d.id], tag: sys?.damage ? 'DAMAGED' : 'ONLINE', tagColor: sys?.damage ? BAD : GOOD,
          stats: [['LEVEL', String(sys?.level ?? 0)], ['POWER', `${sys?.power ?? 0} bars`], ['DAMAGE', sys?.damage ? `${sys.damage} bars` : 'None', sys?.damage ? BAD : undefined], ['MANNED BY', m.length ? m.map((x) => x.name).join(', ') : 'Nobody']],
          body: SYSTEM_DESC[d.id],
        }, accent());
      }
    },
  };

  // ── log ──
  const log: Page = {
    id: 'log', label: 'Log', icon: () => 'i_datashard',
    rows() {
      const s = S();
      const rows: Row[] = [];
      rows.push({ id: 'h_obj', label: 'OBJECTIVE', header: true });
      rows.push({ id: 'objective', label: s.story.objective ?? 'None right now', icon: 'i_objective', info: true, data: { kind: 'obj' } });
      const comms = heardComms();
      rows.push({ id: 'h_comm', label: `COMMS HEARD ${comms.length}/${COMMS.length}`, header: true });
      if (!comms.length) rows.push({ id: 'nocomm', label: 'Nothing but static so far', info: true, disabled: true });
      comms.forEach((id, i) => {
        const c = getComm(id);
        if (c) rows.push({ id: `comm_${id}`, label: `Fragment ${i + 1}`, icon: 'i_radio', right: c.source === 'station_x' ? 'Station X' : c.source === 'console' ? 'Ship' : 'Planet', info: true, data: { kind: 'comm', id } });
      });
      const shards = readShards();
      rows.push({ id: 'h_shard', label: `DATA SHARDS ${shards.length}/${SHARDS.length}`, header: true });
      if (!shards.length) rows.push({ id: 'noshard', label: 'Decode shards at the ship Comms', info: true, disabled: true });
      for (const id of shards) {
        const sh = getShard(id);
        if (sh) rows.push({ id: `shard_${id}`, label: sh.title, icon: 'i_datashard', data: { kind: 'shard', id } });
      }
      rows.push({ id: 'h_story', label: 'STORY LOG', header: true });
      const entries = s.story.log.slice(-40).reverse();
      if (!entries.length) rows.push({ id: 'nostory', label: 'Nothing recorded yet', info: true, disabled: true });
      entries.forEach((e, i) => rows.push({ id: `log_${s.story.log.length - i}`, label: `D${e.day}  ${e.text}`, color: e.kind === 'mission' ? GOLD : e.kind === 'comm' ? COLORS.accent : undefined, info: true, data: { kind: 'log', e } }));
      return rows;
    },
    detail(ui, r, row) {
      const s = S();
      const d = row?.data as { kind: string; id?: string; e?: (typeof s.story.log)[number] } | undefined;
      if (!row || !d) return emptyDetail(ui, r, 'Everything you have learned is kept here.');
      if (d.kind === 'obj') {
        drawCard(ui, engine, r, { icon: 'i_objective', title: 'Current objective', tag: 'MISSION', tagColor: '#ffb85c', body: s.story.objective ?? 'No objective right now. Explore and talk to people.' }, accent());
      } else if (d.kind === 'comm' && d.id) {
        const c = getComm(d.id);
        drawCard(ui, engine, r, { icon: 'i_radio', title: 'Broken transmission', tag: c ? (c.source === 'station_x' ? 'STATION X' : c.source === 'console' ? 'SHIP CONSOLE' : 'PLANET') : '', tagColor: COLORS.accent, body: (c?.pages ?? []).join('  ') }, accent());
      } else if (d.kind === 'shard' && d.id) {
        const sh = getShard(d.id);
        drawCard(ui, engine, r, {
          icon: 'i_datashard', title: sh?.title ?? 'Data shard', tag: (sh?.kind ?? '').toUpperCase(), tagColor: GOLD,
          stats: [['PAGES', String(sh?.pages.length ?? 0)]], body: sh?.pages[0] ?? '',
          foot: `${ui.input.glyph('confirm')}: Read`, footColor: GOOD,
        }, accent());
      } else if (d.kind === 'log' && d.e) {
        drawCard(ui, engine, r, { icon: 'i_star', title: `Day ${d.e.day}`, tag: d.e.kind.toUpperCase(), tagColor: COLORS.accent, body: d.e.text }, accent());
      }
    },
    action: (row) => ((row?.data as { kind?: string } | undefined)?.kind === 'shard' ? 'Read' : null),
    activate(row) {
      const d = row.data as { kind?: string; id?: string } | undefined;
      if (d?.kind !== 'shard' || !d.id) return;
      const sh = getShard(d.id);
      if (!sh) return;
      sfxSafe('ui_open');
      engine.ui.push(new Reader(sh.title, sh.pages, sh.kind));
    },
  };

  // ── settings ──
  const sg = () => engine.settings;
  const slider = (id: string, label: string, key: 'master' | 'music' | 'sfx' | 'shake', step: number): Row => ({
    id, label, ctl: { kind: 'slider', min: 0, max: 1, step, get: () => sg().get()[key], set: (v) => sg().set({ [key]: v as number }) },
  });
  const CONTROLS: [string, string][] = [
    ['Move', 'WASD / Arrows / D-pad'], ['Interact, confirm', 'E / Space / A'], ['Back, cancel', 'Esc / X / B'], ['Pause menu', 'Tab / Esc / Start'],
    ['Fire Multi-Tool', 'J / Mouse / RT'], ['Dash', 'Shift / X'], ['Robot abilities', '1-4 / LT, R3'], ['Role skills', 'Q F / LB RB'],
    ['Partner Assist', 'R / L3'], ['Ask robot for a hint', 'H / Y'], ['Galaxy map', 'M / Back'],
  ];
  const settings: Page = {
    id: 'settings', label: 'Settings', icon: () => 'i_settings', listW: 262,
    rows() {
      const rows: Row[] = [{ id: 'h_audio', label: 'AUDIO', header: true }];
      rows.push(slider('master', 'Master volume', 'master', 0.1), slider('music', 'Music', 'music', 0.1), slider('sfx', 'Effects', 'sfx', 0.1));
      rows.push({ id: 'h_game', label: 'GAME', header: true });
      rows.push({ id: 'speed', label: 'Text speed', ctl: { kind: 'choice', choices: [...SPEEDS], get: () => Math.max(0, SPEEDS.indexOf(sg().get().textSpeed)), set: (v) => sg().set({ textSpeed: SPEEDS[v as number] }) } });
      rows.push(slider('shake', 'Screen shake', 'shake', 0.25));
      rows.push({ id: 'quality', label: 'Quality', ctl: { kind: 'choice', choices: [...QUALITIES], get: () => Math.max(0, QUALITIES.indexOf(sg().get().quality)), set: (v) => sg().set({ quality: QUALITIES[v as number] }) } });
      rows.push({ id: 'fullscreen', label: 'Fullscreen', ctl: { kind: 'toggle', get: () => sg().get().fullscreen, set: (v) => sg().set({ fullscreen: !!v }) } });
      rows.push({ id: 'h_ctl', label: 'CONTROLS', header: true });
      CONTROLS.forEach(([k, v], i) => rows.push({ id: `ctl_${i}`, label: k, right: v, info: true }));
      return rows;
    },
    detail(ui, r, row) {
      const t: Record<string, string> = {
        master: 'Overall loudness.', music: 'Music only.', sfx: 'Sound effects: footsteps, tools, UI.', speed: 'How fast dialogue text types out.',
        shake: 'Camera shake strength. Set it to 0 to turn shake off.', quality: 'Lower quality renders smaller shadows. Try it if the game stutters.', fullscreen: 'Fill the whole screen.',
      };
      const id = row?.id ?? '';
      if (id.startsWith('ctl_')) {
        const [k, v] = CONTROLS[Number(id.slice(4))] ?? ['', ''];
        sectionTitle(ui, 'CONTROLS', r.x + 2, r.y + 4, r.w - 4, accent());
        ui.text(k, r.x + 4, r.y + 18, { color: '#ffffff', shadow: true, markup: false });
        ui.text(v, r.x + 4, r.y + 31, { color: GOLD, markup: false });
        para(ui, 'Keyboard, mouse and gamepad all work at any time. The game follows whichever you touched last.', r.x + 4, r.y + 50, r.w - 8, 5, COLORS.dim);
        return;
      }
      sectionTitle(ui, row?.label.toUpperCase() ?? 'SETTINGS', r.x + 2, r.y + 4, r.w - 4, accent());
      para(ui, t[id] ?? 'Left and right change a value. Settings save by themselves.', r.x + 4, r.y + 18, r.w - 8, 6, COLORS.text);
    },
  };

  // ── save / load ──
  const slotName = (s: string) => (s === 'autosave' ? 'Autosave' : s.startsWith('slot') ? `Slot ${s.slice(4)}` : 'Kept game');
  const canResume = (i: SlotInfo) => i.state === 'ok' && GAMEPLAY_SCENES.includes(i.meta!.scene);
  const slotDetail = (ui: UI, r: Rect, slot: AnySlot, mode: 'save' | 'load') => {
    const info = slotInfo(slot);
    const { meta } = info;
    const ac = accent();
    sectionTitle(ui, slotName(slot).toUpperCase(), r.x + 2, r.y + 4, r.w - 4, ac);
    const bad = slotProblem(info);
    if (bad) para(ui, bad, r.x + 4, r.y + 20, r.w - 8, 5, BAD);
    else if (!meta) {
      para(ui, mode === 'save' ? 'Empty slot.' : 'Nothing saved here.', r.x + 4, r.y + 20, r.w - 8, 2, COLORS.dim);
    } else {
      para(ui, meta.label || 'Saved game', r.x + 4, r.y + 20, r.w - 8, 3, '#ffffff');
      ui.text(`Played ${fmtTime(meta.playtimeSec)}`, r.x + 4, r.y + 46, { color: COLORS.dim });
      let when = '';
      try {
        const d = new Date(meta.savedAt);
        when = `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      } catch {
        when = '';
      }
      ui.text(when, r.x + 4, r.y + 58, { color: COLORS.muted });
      if (mode === 'load' && !canResume(info)) ui.text('This save cannot be resumed.', r.x + 4, r.y + 74, { color: BAD });
    }
    if (mode === 'save') {
      const why = saveBlocker(engine);
      if (slot === 'autosave') para(ui, 'The game writes the autosave for you each time you enter a new place.', r.x + 4, r.y + 84, r.w - 8, 3, COLORS.dim);
      else if (why) para(ui, why, r.x + 4, r.y + 84, r.w - 8, 3, BAD);
      else if (info.state !== 'newer') ui.text(`${ui.input.glyph('confirm')}: ${info.state === 'empty' ? 'Save here' : 'Overwrite'}`, r.x + 4, r.y + 84, { color: GOOD });
      if (sessionOnly(engine.save)) para(ui, 'This browser gives the game no storage. Saves last only until you close the page.', r.x + 4, r.y + 122, r.w - 8, 4, GOLD);
    } else if (canResume(info)) {
      ui.text(`${ui.input.glyph('confirm')}: Load`, r.x + 4, r.y + 84, { color: GOOD });
      if (slotName(slot) === 'Kept game') para(ui, 'Kept because another game took over the autosave.', r.x + 4, r.y + 100, r.w - 8, 3, COLORS.dim);
    }
  };
  const slotRow = (slot: AnySlot, more: Partial<Row>): Row => {
    const { state, meta } = slotInfo(slot);
    const right = state === 'newer' ? 'Newer version' : state === 'unreadable' ? 'Damaged' : meta ? fit(menu.ui(), meta.label.split('—')[0].trim() || 'Saved', 110) : 'Empty';
    return { id: slot, label: slotName(slot), icon: 'i_save', right, data: { slot }, ...more };
  };
  const slotRows = (mode: 'save' | 'load'): Row[] => {
    const why = saveBlocker(engine);
    const rows: Row[] = [{ id: 'h_slots', label: mode === 'save' ? 'SAVE SLOTS' : 'SAVED GAMES', header: true }];
    if (mode === 'save') {
      for (const id of ['slot1', 'slot2', 'slot3'] as const) rows.push(slotRow(id, { disabled: !!why || slotInfo(id).state === 'newer' }));
      rows.push({ id: 'h_auto', label: 'AUTOSAVE', header: true }, slotRow('autosave', { info: true }));
      return rows;
    }
    for (const id of ['autosave', 'slot1', 'slot2', 'slot3'] as const) rows.push(slotRow(id, { disabled: !canResume(slotInfo(id)) }));
    const kept = keptSaves();
    if (kept.length) rows.push({ id: 'h_kept', label: 'KEPT GAMES', header: true });
    for (const k of kept) rows.push(slotRow(k.slot, { label: k.file ? `Day ${k.file.state.clock.day}` : 'Kept game', disabled: !canResume(k) }));
    return rows;
  };
  const saveP: Page = {
    id: 'save', label: 'Save', icon: () => 'i_save', dim: () => !!saveBlocker(engine),
    rows: () => slotRows('save'),
    detail: (ui, r, row) => slotDetail(ui, r, (row?.data as { slot: AnySlot } | undefined)?.slot ?? 'slot1', 'save'),
    action: () => 'Save',
    activate(row) {
      const slot = (row.data as { slot: string }).slot as 'slot1' | 'slot2' | 'slot3';
      const why = saveBlocker(engine);
      if (why) {
        sfxSafe('ui_error');
        msg(why, BAD);
        return;
      }
      const doSave = () => {
        if (save(slot)) {
          jingleSafe('save');
          engine.ui.flash('#c8f8ff', 0.2);
          engine.ui.toast(`Saved to ${slotName(slot)}`, 'i_save');
          msg(`Saved to ${slotName(slot)}.`, GOOD);
        } else {
          sfxSafe('ui_error');
          msg('Could not save. Storage may be full or blocked.', BAD);
        }
      };
      if (slotInfo(slot).state !== 'empty') menu.confirm(`Overwrite ${slotName(slot)}?`, doSave, 'Overwrite');
      else doSave();
    },
  };
  const loadP: Page = {
    id: 'load', label: 'Load', icon: () => 'i_relay',
    rows: () => slotRows('load'),
    detail: (ui, r, row) => slotDetail(ui, r, (row?.data as { slot: AnySlot } | undefined)?.slot ?? 'autosave', 'load'),
    action: () => 'Load',
    activate(row) {
      const target = slotInfo((row.data as { slot: AnySlot }).slot); // exactly this is loaded, whatever a second tab does to the slot
      const name = slotName(target.slot);
      const ask = (title: string, desc: string, yes: string, onYes: () => void) => {
        const c = new Menu({ id: 'pause_confirm', title, w: Math.min(240, menu.ui().w - 16), dim: true, index: 1, accent: accent(), items: [{ label: yes, desc }, { label: 'Cancel', desc }] });
        (c as Modal).onClose = () => {
          if (c.result === 0) onYes();
        };
        sfxSafe('ui_open');
        engine.ui.push(c);
      };
      const go = () => {
        if (resumeSave(target)) return menu.leave();
        sfxSafe('ui_error');
        msg('That save could not be read.', BAD);
      };
      // Going back to the current game's own last autosave gives up what came after. Any other save sets it aside first.
      const own = isOwnAutosave(target);
      const aside = !own && !saveBlocker(engine);
      const stakes = () => {
        const plan = planSwitch(target, aside);
        if (aside) return `Your current game is kept in the Load list${dropsText(plan)}.`;
        const since = own && name === 'Kept game' ? 'This is the last autosave of your current game. Progress since then is lost.' : 'Progress since the last autosave is lost.';
        return plan ? `${since} ${handoverText(plan)}` : since;
      };
      const open = () => {
        const text = stakes();
        ask(`Load ${name === 'Kept game' ? 'this kept game' : name}?`, text, 'Load', () => {
          if (stakes() !== text) return open(); // a second tab saved meanwhile: other games are at stake now
          const left = aside ? setAside(target) : keepBeforeSwitch(target) ? 'kept' : 'lost';
          if (left === 'kept') return go();
          const then = left === 'autosave' ? 'Your current game stays in the autosave.' : 'Your current game cannot be kept: progress since the last autosave is lost.';
          ask('Storage is full', `${then} ${stuckText(planSwitch(target), 'The loaded game')}`.trim(), 'Load anyway', go);
        });
      };
      open();
    },
  };

  // ── quit ──
  const quit: Page = {
    id: 'quit', label: 'Quit to Title', icon: () => 'i_alert',
    rows: () => [{ id: 'quit', label: 'Quit to Title', icon: 'i_alert', color: BAD }],
    detail(ui, r) {
      sectionTitle(ui, 'QUIT TO TITLE', r.x + 2, r.y + 4, r.w - 4, BAD);
      para(ui, 'Return to the title screen. Progress since your last save or autosave will be lost.', r.x + 4, r.y + 18, r.w - 8, 5, COLORS.text);
      const a = engine.save.list().autosave;
      ui.text(a ? `Autosave: ${fit(ui, a.label, r.w - 60)}` : 'No autosave yet.', r.x + 4, r.y + 62, { color: COLORS.dim, markup: false });
    },
    action: () => 'Quit',
    activate() {
      menu.confirm('Quit to the title screen?', () => {
        menu.leave();
        engine.goto('title', undefined, 'fade');
      }, 'Quit');
    },
  };

  const pages = [resume, status, robot, squadPage(engine, menu), indexPage(engine), inventory, crew, log, settings, saveP, loadP, quit];
  return pages.map((p) => engagementLock(engine, menu, p));
}

// ───────────────────────────── shard reader ─────────────────────────────

class Reader implements Modal {
  readonly id = 'shard_reader';
  closed = false;
  private page = 0;
  private t = 0;
  constructor(private title: string, private pages: string[], private kind: string) {}
  advance(): void {
    if (this.page < this.pages.length - 1) this.page++;
    else this.closed = true;
  }
  update(dt: number, ui: UI): void {
    this.t += dt;
    const inp = ui.input;
    if (inp.pressed('confirm') || inp.pointer.pressed) {
      ui.sfx(this.page < this.pages.length - 1 ? 'ui_tab' : 'ui_close');
      this.advance();
    } else if (inp.pressed('cancel') || inp.pointer.rightPressed || inp.pressed('menu')) {
      ui.sfx('ui_cancel');
      this.closed = true;
    } else if ((inp.pressed('left') || inp.pressed('skillA')) && this.page > 0) {
      this.page--;
      ui.sfx('ui_tab');
    }
  }
  draw(ui: UI): void {
    const k = Math.min(1, this.t / 0.15);
    ui.rect(0, 0, ui.w, ui.h, '#05060b', 0.55 * k);
    const w = Math.min(ui.w - 24, 380), h = 118;
    const x = Math.round((ui.w - w) / 2), y = Math.round((ui.h - h) / 2 + (1 - k) * 8);
    ui.panel(x, y, w, h, { accent: GOLD, alpha: 0.3 + 0.7 * k });
    safeIcon(ui, 'i_datashard', x + 8, y + 7);
    ui.text(fit(ui, this.title, w - 80), x + 26, y + 9, { color: GOLD, shadow: true, markup: false });
    ui.text(this.kind.toUpperCase(), x + w - 10, y + 10, { font: 'small', align: 'right', color: COLORS.muted });
    ui.rect(x + 8, y + 22, w - 16, 1, GOLD, 0.35);
    para(ui, this.pages[this.page] ?? '', x + 10, y + 30, w - 20, 5, COLORS.text);
    ui.text(`${this.page + 1}/${this.pages.length}`, x + 10, y + h - 14, { font: 'small', color: COLORS.muted });
    const more = this.page < this.pages.length - 1;
    ui.text(`${ui.input.glyph('confirm')}: ${more ? 'Next' : 'Close'}`, x + w - 10, y + h - 15, { align: 'right', color: COLORS.dim });
  }
}

// ───────────────────────────── the menu ─────────────────────────────

class PauseMenu implements Modal {
  readonly id = 'pause';
  blocking = true;
  closed = false;
  readonly floaters = new Floaters();
  floatX = 0;
  floatY = 0;
  private pages: Page[];
  private lists = new Map<PageId, ListView>();
  private pageIdx = 0;
  private focus: 'nav' | 'content' = 'nav';
  private openT = 0;
  private closeT = -1;
  private pageT = 0;
  private leaving = false;
  private frozen: Frozen | null = null;
  private msgText = '';
  private msgColor: string = GOLD;
  private msgT = 0;
  private navRects: Rect[] = [];
  private contentRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private footAction: string | null = null;
  private lastUI: UI;
  private did = false;

  constructor(private engine: Engine, page?: PageId) {
    this.lastUI = engine.ui;
    this.pages = buildPages(engine, this);
    for (const p of this.pages) this.lists.set(p.id, new ListView(engine));
    if (page) this.setPage(this.pages.findIndex((p) => p.id === page), false);
    // pages start with a content focus when they have nothing to do on the nav
    this.freeze();
  }

  ui(): UI {
    return this.lastUI;
  }

  private freeze(): void {
    this.frozen = freezeScene(this.engine);
    try {
      this.engine.audio.setMuffle(0.55);
    } catch {
      /* optional */
    }
    this.engine.ui.sfx('ui_open');
  }

  onClose(): void {
    if (this.did) return;
    this.did = true;
    unfreezeScene(this.frozen);
    this.frozen = null;
    try {
      syncHelmet(this.engine, true);
    } catch {
      try {
        this.engine.audio.setMuffle(0);
      } catch {
        /* optional */
      }
    }
    if (active === this) active = null;
  }

  say(text: string, color: string = GOLD): void {
    this.msgText = text;
    this.msgColor = color;
    this.msgT = 2.6;
  }

  /** Close with a fade (sound included). */
  requestClose(): void {
    if (this.closeT >= 0) return;
    this.closeT = 0;
    this.engine.ui.sfx('ui_close');
  }

  /** A scene change follows: keep frozen and ignore input until the swap pops the menu. */
  leave(): void {
    this.leaving = true;
  }

  confirm(text: string, onYes: () => void, yes = 'Yes'): void {
    const c = new Confirm(text, { id: 'pause_confirm', yes, no: 'Cancel', defaultNo: true, accent: roleColor() });
    (c as Modal).onClose = () => {
      if (c.result === 0) onYes();
    };
    this.engine.ui.sfx('ui_open');
    this.engine.ui.push(c);
  }

  /** Switch to a page by id (debug). */
  goTo(id: PageId): void {
    const i = this.pages.findIndex((p) => p.id === id);
    if (i >= 0 && i !== this.pageIdx) this.setPage(i, false);
  }

  options(): string[] {
    return this.pages.map((p) => p.label);
  }
  choose(i: number): boolean {
    if (i < 0 || i >= this.pages.length) return false;
    if (i === 0) this.requestClose();
    else this.setPage(i, true);
    return true;
  }
  setPage(i: number, sound: boolean): void {
    if (i < 0 || i >= this.pages.length) return;
    if (i !== this.pageIdx) {
      this.pageIdx = i;
      this.pageT = 0;
      this.lists.get(this.pages[i].id)?.replay();
      if (sound) this.engine.ui.sfx('ui_tab');
    }
  }
  get pageId(): PageId {
    return this.pages[this.pageIdx].id;
  }

  private get page(): Page {
    return this.pages[this.pageIdx];
  }
  private get list(): ListView {
    return this.lists.get(this.page.id)!;
  }

  update(dt: number, ui: UI): void {
    this.lastUI = ui;
    this.openT += dt;
    this.pageT += dt;
    this.msgT = Math.max(0, this.msgT - dt);
    this.floaters.update(dt);
    if (this.closeT >= 0) {
      this.closeT += dt;
      if (this.closeT >= 0.12 || this.engine.fast) this.closed = true;
      return;
    }
    const moved = ui.pointerMoved();
    if (this.leaving) return;
    const inp = ui.input;
    const page = this.page;
    const list = this.list;
    list.setRows(page.rows());
    // pointer on the nav
    const p = inp.pointer;
    if (p.pressed) {
      this.navRects.forEach((r, i) => {
        if (ui.hover(r.x, r.y, r.w, r.h)) {
          if (i === this.pageIdx && i !== 0 && this.list.rows.length) {
            this.focus = 'content';
            ui.sfx('ui_confirm');
          } else if (i === 0) this.requestClose();
          else {
            this.setPage(i, true);
            this.focus = 'nav';
          }
        }
      });
    }
    if (this.closeT >= 0) return;
    // tabs and close
    if (inp.pressed('menu') && !inp.pressed('cancel')) {
      this.requestClose();
      return;
    }
    if (inp.pressed('skillA')) this.setPage((this.pageIdx + this.pages.length - 1) % this.pages.length, true);
    if (inp.pressed('skillB')) this.setPage((this.pageIdx + 1) % this.pages.length, true);
    const cur = this.page;
    const ev = this.list.update(ui, this.focus === 'content', moved, dt);
    if (ev.clicked) this.focus = 'content';
    this.footAction = cur.action ? cur.action(this.list.selected) : null;
    if (ev.activate && cur.activate) {
      const c = this.contentRect;
      this.floatX = c.x + c.w - 30;
      this.floatY = c.y + 20;
      cur.activate(ev.activate);
    }
    if (this.focus === 'nav') {
      if (inp.repeat('up')) this.setPage((this.pageIdx + this.pages.length - 1) % this.pages.length, true);
      if (inp.repeat('down')) this.setPage((this.pageIdx + 1) % this.pages.length, true);
      if (inp.pressed('confirm') || inp.pressed('right')) {
        if (this.pageIdx === 0) {
          if (inp.pressed('confirm')) this.requestClose();
        } else if (this.list.rows.length) {
          this.focus = 'content';
          this.list.fix(1);
          ui.sfx('ui_confirm');
        }
      } else if (inp.pressed('cancel')) this.requestClose();
    } else {
      if (ev.edge === 'right' && cur.jump) this.list.jump(ui, cur.jump);
      else if (inp.pressed('cancel') || ev.edge === 'left' || p.rightPressed) {
        this.focus = 'nav';
        ui.sfx('ui_cancel');
      }
    }
    // ListView only sees keys while focused; the menu consumes the rest
    inp.consume('confirm', 'cancel', 'menu', 'interact');
  }

  draw(ui: UI): void {
    this.lastUI = ui;
    const closing = this.closeT >= 0 ? Math.min(1, this.closeT / 0.12) : 0;
    const k0 = Math.min(1, this.openT / 0.16);
    const k = Math.max(0, (1 - (1 - k0) * (1 - k0)) * (1 - closing));
    const ac = roleColor();
    const s = gs();
    // backdrop
    ui.rect(0, 0, ui.w, ui.h, '#05060b', 0.58 * k);
    ui.rect(0, 0, ui.w, 28, '#05060b', 0.3 * k);
    ui.rect(0, ui.h - 28, ui.w, 28, '#05060b', 0.3 * k);
    const pw = Math.min(ui.w - 16, 600), ph = Math.min(ui.h - 16, 340);
    const px = Math.round((ui.w - pw) / 2), py = Math.round((ui.h - ph) / 2 + (1 - k) * 12);
    ui.panel(px, py, pw, ph, { accent: ac, alpha: Math.max(0.05, k) });
    // header
    ui.text('PAUSED', px + 12, py + 7, { color: ac, shadow: true });
    const loc = LOCATION[this.engine.scenes.id] ?? LOCATION[s.location.scene] ?? '';
    ui.text(`${loc}  -  Day ${s.clock.day}`, px + 66, py + 9, { font: 'small', color: COLORS.dim, markup: false });
    let rx = px + pw - 12;
    const fw = ui.measure(String(s.ship.fuel));
    ui.text(String(s.ship.fuel), rx, py + 8, { align: 'right', color: '#c8f8ff' });
    ui.icon('i_fuel', rx - fw - 15, py + 5);
    rx -= fw + 26;
    const sw2 = ui.measure(String(s.ship.scrap));
    ui.text(String(s.ship.scrap), rx, py + 8, { align: 'right', color: GOLD });
    ui.icon('i_scrap', rx - sw2 - 15, py + 5);
    ui.rect(px + 8, py + 23, pw - 16, 1, ac, 0.45);
    // nav
    // narrow screens: icon-only nav, and the list stacks above the detail
    const slim = pw < 440;
    const nx = px + 8, ny = py + 29, nw = slim ? 22 : 104, rowH = 17;
    this.navRects = [];
    this.pages.forEach((pg, i) => {
      const y = ny + i * rowH + (i === this.pages.length - 1 ? 4 : 0);
      const r = { x: nx, y, w: nw, h: rowH - 1 };
      this.navRects.push(r);
      const sel = i === this.pageIdx;
      const hov = ui.hover(r.x, r.y, r.w, r.h);
      if (sel) {
        ui.rect(r.x, r.y, r.w, r.h, ac, this.focus === 'nav' ? 0.28 : 0.14);
        ui.rect(r.x, r.y, 2, r.h, ac);
      } else if (hov) ui.rect(r.x, r.y, r.w, r.h, '#ffffff', 0.07);
      const dim = pg.dim?.();
      safeIcon(ui, pg.icon(), r.x + 6, r.y + 2, 1, dim ? 0.45 : 1);
      if (!slim) ui.text(pg.label, r.x + 24, r.y + 4, { color: dim ? COLORS.muted : sel ? '#ffffff' : i === this.pages.length - 1 ? '#ff9ea1' : COLORS.text });
      if (sel && this.focus === 'nav') ui.cursor(r.x + 5, r.y + 4, ac);
    });
    ui.rect(nx + nw + 6, py + 29, 1, ph - 29 - 22, ac, 0.3);
    // content
    const cx = nx + nw + 12, cy = py + 29, cw = px + pw - 8 - cx, ch = ph - 29 - 22;
    this.contentRect = { x: cx, y: cy, w: cw, h: ch };
    const page = this.page;
    const slide = Math.round((1 - Math.min(1, this.pageT / 0.12)) * 8);
    clip(ui, { x: cx - 2, y: cy - 2, w: cw + 4, h: ch + 4 });
    ui.ctx.translate(slide, 0);
    let hh = 0;
    if (page.header) hh = page.header(ui, { x: cx, y: cy, w: cw, h: ch });
    const body: Rect = { x: cx, y: cy + hh, w: cw, h: ch - hh };
    const list = this.list;
    if (slim && (list.rows.length || page.id !== 'resume')) {
      const lh = Math.max(56, Math.floor(body.h * 0.4));
      list.draw(ui, { x: body.x, y: body.y, w: cw, h: lh }, this.focus === 'content', ac);
      ui.rect(body.x, body.y + lh + 2, cw, 1, ac, 0.2);
      page.detail(ui, { x: body.x, y: body.y + lh + 6, w: cw, h: body.h - lh - 6 }, list.selected);
    } else if (list.rows.length || page.id !== 'resume') {
      const lw = Math.min(cw - 100, page.listW ?? Math.max(150, Math.min(210, Math.floor(cw * 0.46))));
      list.draw(ui, { x: body.x, y: body.y, w: lw, h: body.h }, this.focus === 'content', ac);
      ui.rect(body.x + lw + 3, body.y, 1, body.h, ac, 0.2);
      page.detail(ui, { x: body.x + lw + 8, y: body.y, w: cw - lw - 8, h: body.h }, list.selected);
    } else page.detail(ui, body, null);
    unclip(ui);
    this.floaters.draw(ui);
    // footer
    const fy = py + ph - 16;
    ui.rect(px + 8, fy - 3, pw - 16, 1, ac, 0.3);
    let x = px + 12;
    const g = ui.input.glyph.bind(ui.input);
    if (this.focus === 'nav') {
      x += keyHint(ui, x, fy + 1, g('confirm'), this.pageIdx === 0 ? 'Resume' : 'Open', k);
      x += keyHint(ui, x, fy + 1, `${g('skillA')}/${g('skillB')}`, 'Page', k);
    } else {
      x += keyHint(ui, x, fy + 1, g('confirm'), this.footAction ?? 'Select', k);
      x += keyHint(ui, x, fy + 1, g('cancel'), 'Back', k);
    }
    x += keyHint(ui, x, fy + 1, g('menu'), 'Resume', k);
    if (this.msgT > 0) ui.text(this.msgText, px + pw - 12, fy + 1, { align: 'right', color: this.msgColor, alpha: Math.min(1, this.msgT * 2), markup: false });
  }
}

// ───────────────────────────── install ─────────────────────────────

function open(engine: Engine, page?: PageId): PauseMenu | null {
  if (active && !active.closed) return active;
  const m = new PauseMenu(engine, page);
  active = m;
  engine.ui.push(m);
  return m;
}

/** Open the menu over a running engagement (the engagement calls this on the player's turn; the turn waits under
 *  the menu, which keeps Squad / Signal Index read-only and blocks Save, Load, Quit and item use). */
export function openPause(engine: Engine, page?: PageId): boolean {
  if (!engine.ui.has('engagement') || engine.scenes.transitioning) return false;
  return !!open(engine, page);
}

/** Why the pause menu may not open right now (null = it may). */
function openBlocker(engine: Engine): string | null {
  const id = engine.scenes.id;
  if (!SCENES_ALLOWED.includes(id)) return 'scene';
  if (engine.ui.blocking) return 'modal';
  if (engine.scenes.transitioning) return 'transition';
  if (engine.ui.cover && engine.ui.cover.amount > 0) return 'cover';
  if (sceneObj(engine)?.inCutscene) return 'cutscene';
  return null;
}

export function installPause(engine: Engine): void {
  engine.events.on('scene:enter', () => {
    active = null;
  });
  engine.run(
    (function* () {
      for (;;) {
        yield null;
        const inp = engine.input;
        if (!inp.pressed('menu')) continue;
        if (openBlocker(engine)) continue;
        // ship combat uses Esc to clear a selection: only Tab / Start open the menu there
        if (engine.scenes.id === 'shipcombat' && inp.pressed('cancel')) continue;
        inp.consume('menu', 'cancel');
        open(engine);
      }
    })(),
    'ui-pause',
  );
  engine.registerDebug('ui', {
    openPause: (page?: PageId) => !!open(engine, page),
    close: () => {
      engine.ui.pop('pause');
      engine.ui.pop('shop');
      engine.ui.pop('shard_reader');
    },
    page: (id: PageId) => {
      const m = open(engine, id);
      m?.goTo(id);
      return m?.pageId ?? null;
    },
    isOpen: () => !!active && !active.closed,
    blocker: () => openBlocker(engine),
  });
}
