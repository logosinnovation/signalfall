// Squad page (pause menu; also used by the Robot Bay through openSquadMenu): the lead + 2 crew slots, everyone aboard,
// a full robot card, and per-robot actions (set / clear / reorder slots, rename, inspect moves and traits).

import { COLORS, Menu, TextInput, type Engine, type MenuItem, type Modal, type UI } from '../engine';
import { ROLE_COLOR } from '../contracts/state';
import { gs } from '../game';
import {
  dutyCost, inSquad, normalizeSquad, removeFromSquad, renameRobot, setSquadSlot, swapSquad, SQUAD_CREW_MAX,
} from '../systems/upgrades';
import { BAD, GOLD, GOOD, type Row } from './kit';
import type { Page, PageHost } from './pause';
import { drawRobotDetail, drawSquadStrip } from './squaddraw';
import { robotInfo, robotName, upgradeName } from './squadinfo';
import { moveStats } from './robotview';

const STATION: Record<string, string> = { shields: 'Shields', engines: 'Engines', weapons: 'Weapons', sensors: 'Sensors', bay: 'Robot Bay' };

interface D { uid?: string; slot?: number }

function accent(): string {
  const r = gs().player.role;
  return r ? ROLE_COLOR[r] : COLORS.accent;
}

/** Notify the ship (crew walk to / leave their posts). */
function changed(engine: Engine): void {
  try {
    engine.events.emit('squad:changed', { squad: [...gs().squad] });
  } catch {
    /* optional */
  }
}

export function squadRows(): Row[] {
  const s = gs();
  const sq = normalizeSquad(s);
  const rows: Row[] = [{ id: 'h_sq', label: `SQUAD (${1 + sq.length}/3)`, header: true }];
  rows.push({ id: 'r_lead', label: robotName(s, 'lead'), icon: 'i_integrity', right: `Lv ${s.robot.level} LEAD`, rightColor: GOLD, data: { uid: 'lead', slot: -1 } });
  for (let i = 0; i < SQUAD_CREW_MAX; i++) {
    const id = sq[i];
    const c = id ? s.ship.crew.find((x) => x.id === id) : undefined;
    rows.push(c
      ? { id: `r_${c.id}`, label: c.name, icon: 'i_crew', right: `Lv ${c.level ?? 1}`, data: { uid: c.id, slot: i } }
      : { id: `slot_${i}`, label: `Slot ${i + 1}: empty`, icon: 'i_crew', right: s.ship.crew.length > sq.length ? 'SET' : '', rightColor: GOOD, color: COLORS.dim, data: { slot: i } });
  }
  const aboard = s.ship.crew.filter((c) => !inSquad(s, c.id));
  rows.push({ id: 'h_ab', label: `ABOARD (${aboard.length})`, header: true });
  if (!s.ship.crew.length) rows.push({ id: 'none', label: 'No rescued robots yet. Reboot hushed machines.', info: true, disabled: true });
  for (const c of aboard) rows.push({ id: `r_${c.id}`, label: c.name, icon: 'i_crew', right: c.station ? STATION[c.station] : `Lv ${c.level ?? 1}`, rightColor: c.station ? GOOD : COLORS.dim, data: { uid: c.id } });
  return rows;
}

function push(engine: Engine, m: Modal): void {
  engine.ui.sfx('ui_open');
  engine.ui.push(m);
}

function pick(engine: Engine, title: string, items: MenuItem[], on: (i: number) => void): void {
  const m = new Menu({ id: 'squad_menu', title, items, dim: true, accent: accent() });
  (m as Modal).onClose = () => {
    if (m.result !== null && m.result >= 0 && !items[m.result]?.disabled) on(m.result);
  };
  push(engine, m);
}

function inspect(engine: Engine, uid: string): void {
  const i = robotInfo(gs(), uid);
  if (!i) return;
  const items: MenuItem[] = [
    ...i.moves.map((m) => ({ label: m.name, right: moveStats(m), desc: `${m.type.toUpperCase()} ${m.category.toUpperCase()}. ${m.desc}` })),
    ...i.traits.map((t) => ({ label: `Trait: ${t.name}`, desc: t.desc })),
    ...i.upgrades.map((u) => ({ label: `Upgrade: ${upgradeName(u)}`, desc: 'Installed upgrade.' })),
    { label: 'Lore', desc: i.lore },
  ];
  pick(engine, `${i.name}: moves, traits, upgrades`, items, () => undefined);
}

function rename(engine: Engine, host: PageHost, uid: string): void {
  const t = new TextInput(engine.ui, { id: 'squad_rename', prompt: `Rename ${robotName(gs(), uid)}`, initial: robotName(gs(), uid), max: 12, cancelable: true, accent: accent() });
  (t as Modal).onClose = () => {
    if (t.result === null) return;
    const r = renameRobot(gs(), uid, t.result);
    host.say(r.ok ? `Renamed to ${robotName(gs(), uid)}.` : r.reason ?? 'Cannot rename.', r.ok ? GOOD : BAD);
  };
  push(engine, t);
}

/** The action menu for a squad row (pause page and Robot Bay). */
export function squadAction(engine: Engine, host: PageHost, d: D): void {
  const s = gs();
  const res = (ok: boolean, why?: string, msg?: string) => {
    host.say(ok ? msg ?? 'Squad updated.' : why ?? 'Cannot do that.', ok ? GOOD : BAD);
    if (ok) changed(engine);
  };
  if (!d.uid && d.slot !== undefined) {
    const free = s.ship.crew.filter((c) => !inSquad(s, c.id));
    if (!free.length) return host.say('Nobody aboard to add.', BAD);
    const items = free.map((c) => ({ label: c.name, right: `Lv ${c.level ?? 1}`, desc: dutyCost(s, c.id) ? `On ${STATION[c.station!]} duty. ${dutyCost(s, c.id)!.text}` : 'Off duty: joins at no cost to the ship.' }));
    return pick(engine, `Squad slot ${d.slot + 1}`, items, (i) => {
      const r = setSquadSlot(gs(), d.slot!, free[i]!.id);
      res(r.ok, r.reason, `${free[i]!.name} joins the squad.`);
    });
  }
  const uid = d.uid!;
  const opts: [string, () => void, string?][] = [];
  if (uid !== 'lead') {
    if (inSquad(s, uid)) {
      opts.push(['Remove from squad', () => { const r = removeFromSquad(gs(), uid); res(r.ok, r.reason, `${robotName(gs(), uid)} stands down.`); }]);
      if (s.squad.length > 1) opts.push(['Swap slot order', () => { const r = swapSquad(gs()); res(r.ok, r.reason); }]);
    } else {
      const cost = dutyCost(s, uid);
      for (let k = 0; k < SQUAD_CREW_MAX; k++) {
        const cur = s.squad[k];
        const label = cur ? `Replace ${robotName(s, cur)} (slot ${k + 1})` : `Add to squad (slot ${k + 1})`;
        opts.push([label, () => { const r = setSquadSlot(gs(), k, uid); res(r.ok, r.reason, `${robotName(gs(), uid)} joins the squad.`); }, cost ? `Leaves ${STATION[cost.station]} duty. ${cost.text}` : 'Off duty: no cost to the ship.']);
        if (!cur) break;
      }
    }
  }
  opts.push(['Rename', () => rename(engine, host, uid)]);
  opts.push(['Moves, traits, upgrades', () => inspect(engine, uid)]);
  pick(engine, robotName(s, uid), opts.map(([label, , desc]) => ({ label, desc })), (i) => opts[i]![1]());
}

export function squadDetail(ui: UI, r: { x: number; y: number; w: number; h: number }, row: Row | null): void {
  const d = row?.data as D | undefined;
  const s = gs();
  if (!d?.uid) {
    ui.text(d?.slot !== undefined ? 'Pick a robot aboard for this slot.' : 'Your named robot leads; two rescued robots fight beside it.', r.x + 4, r.y + 6, { color: COLORS.dim });
    ui.text('Squad robots leave their duty station.', r.x + 4, r.y + 18, { font: 'small', color: COLORS.muted });
    return;
  }
  const info = robotInfo(s, d.uid);
  if (!info) return;
  const cost = d.uid !== 'lead' ? dutyCost(s, d.uid) : null;
  const note = d.uid === 'lead' ? { text: 'Your named robot always leads.', color: GOLD }
    : inSquad(s, d.uid) ? { text: 'In the squad: off duty while it fights.', color: GOOD }
    : cost ? { text: `On ${STATION[cost.station]} duty. Joining: ${cost.text.replace(/^Loses: /, 'ship loses ')}`, color: '#ffb85c' }
    : { text: 'Off duty: joins the squad at no cost.', color: COLORS.dim };
  drawRobotDetail(ui, r, info, accent(), note);
}

/** The pause-menu page. */
export function squadPage(engine: Engine, host: PageHost): Page {
  return {
    id: 'squad', label: 'Squad', icon: () => 'i_crew', listW: 150,
    // the strip needs room; narrow screens show the same facts in the list and the card
    header: (ui, r) => (r.w >= 300 ? drawSquadStrip(ui, r, gs(), accent(), null) : 0),
    rows: squadRows,
    detail: (ui, r, row) => squadDetail(ui, r, row),
    activate: (row) => squadAction(engine, host, row.data as D),
    action: (row) => (row?.data ? ((row.data as D).uid ? 'Options' : 'Set slot') : null),
  };
}
