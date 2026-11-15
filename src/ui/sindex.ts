// Signal Index page (pause menu): every species by index number. Seen entries show the composed sprite, name, types
// and lore; rebooted entries are marked; unseen are "???" silhouettes. Filters by sector / type / progress.
// Rows are cached per filter + progress; only the selected entry's sprite is composed.

import { COLORS, type Engine, type UI } from '../engine';
import { BATTLE_TYPES, type BattleType, type SpeciesDef } from '../contracts/battle';
import { ROLE_COLOR, type GameState } from '../contracts/state';
import { SECTOR_NAMES } from '../contracts/gameplay';
import { gs } from '../game';
import { allSpecies, species, unitFromLead } from '../systems/battle';
import { fit, GOLD, GOOD, para, type Row } from './kit';
import type { Page } from './pause';
import { drawSpecies, TYPE_COLOR, TYPE_LABEL, typeChips } from './robotview';

const SECTORS = ['All sectors', ...SECTOR_NAMES];
const TYPES = ['All types', ...BATTLE_TYPES.map((t) => TYPE_LABEL[t])];
const SHOW = ['Everything', 'Seen', 'Rebooted', 'Not seen'];
const ORIGIN: Record<SpeciesDef['origin'], string> = {
  companion: 'Academy design', hushed: 'Hushed machine', mutant: 'Mutated machine', wildlife: 'Wild machine',
  alien: 'Alien boarder', raider: 'Raider rig', guardian: 'Guardian', warden: 'The Warden',
};

const f = { sector: 0, type: 0, show: 0 };
let cacheKey = '';
let cacheRows: Row[] = [];
let sorted: SpeciesDef[] | null = null;

function all(): SpeciesDef[] {
  return (sorted ??= [...allSpecies()].sort((a, b) => a.index - b.index));
}

/** Seen ids (the Index plus everything already aboard). */
export function seenSet(s: GameState): Set<string> {
  const out = new Set<string>([...s.index.seen, ...s.index.rebooted]);
  try {
    if (s.robot.role) out.add(unitFromLead(s).species);
  } catch {
    /* no lead yet */
  }
  for (const c of s.ship.crew) if (c.species) out.add(c.species);
  return out;
}

export function indexTotals(s: GameState): { seen: number; rebooted: number; total: number } {
  return { seen: seenSet(s).size, rebooted: new Set(s.index.rebooted).size, total: all().length };
}

function matches(sp: SpeciesDef, seen: boolean, reb: boolean): boolean {
  if (f.sector > 0 && !sp.sectors.includes((f.sector - 1) as SpeciesDef['sectors'][number])) return false;
  if (f.type > 0 && !(sp.types as readonly BattleType[]).includes(BATTLE_TYPES[f.type - 1]!)) return false;
  if (f.show === 1 && !seen) return false;
  if (f.show === 2 && !reb) return false;
  if (f.show === 3 && seen) return false;
  return true;
}

function rows(): Row[] {
  const s = gs();
  const key = `${f.sector}|${f.type}|${f.show}|${s.index.seen.length}|${s.index.rebooted.length}|${s.ship.crew.length}|${s.robot.role}`;
  if (key !== cacheKey) {
    cacheKey = key;
    const seen = seenSet(s);
    const reb = new Set(s.index.rebooted);
    const out: Row[] = [];
    for (const sp of all()) {
      const sn = seen.has(sp.id), rb = reb.has(sp.id);
      if (!matches(sp, sn, rb)) continue;
      out.push({
        id: `sp_${sp.id}`, label: `${String(sp.index).padStart(3, '0')} ${sn ? sp.name : '???'}`,
        right: rb ? 'REBOOTED' : sn ? TYPE_LABEL[sp.types[0]] : '', rightColor: rb ? GOOD : sn ? TYPE_COLOR[sp.types[0]] : COLORS.muted,
        color: sn ? undefined : COLORS.muted, info: true, data: { id: sp.id, seen: sn, reb: rb },
      });
    }
    if (!out.length) out.push({ id: 'none', label: 'No entries match these filters', info: true, disabled: true });
    cacheRows = out;
  }
  const ctl = (id: string, label: string, list: string[], k: keyof typeof f): Row => ({
    id, label, ctl: { kind: 'choice', choices: list, get: () => f[k], set: (v) => { f[k] = v as number; } },
  });
  return [ctl('f_sector', 'Sector', SECTORS, 'sector'), ctl('f_type', 'Type', TYPES, 'type'), ctl('f_show', 'Show', SHOW, 'show'), { id: 'h_list', label: `ENTRIES (${cacheRows.length})`, header: true }, ...cacheRows];
}

function detail(ui: UI, r: { x: number; y: number; w: number; h: number }, row: Row | null): void {
  const d = row?.data as { id: string; seen: boolean; reb: boolean } | undefined;
  const ac = gs().player.role ? ROLE_COLOR[gs().player.role!] : COLORS.accent;
  if (!d) {
    para(ui, 'Every robot species you meet in an engagement is logged here. Rebooted robots are marked. Left/right on a filter changes it; right in the list skips 10 entries.', r.x + 4, r.y + 6, r.w - 8, 8, COLORS.dim);
    return;
  }
  const sp = species(d.id);
  const box = Math.min(72, Math.floor(r.w * 0.4));
  ui.rect(r.x, r.y + 2, box, box, '#0b0e1f', 0.9);
  ui.frame(r.x, r.y + 2, box, box, d.reb ? GOOD : ac, 0.7);
  drawSpecies(ui, sp.id, r.x + 2, r.y + 4, box - 4, box - 4, { sil: !d.seen, maxScale: 4 });
  const tx = r.x + box + 6, tw = r.w - box - 8;
  ui.text(`No. ${String(sp.index).padStart(3, '0')}`, tx, r.y + 3, { font: 'small', color: COLORS.muted });
  ui.text(fit(ui, d.seen ? sp.name : '???', tw), tx, r.y + 12, { color: '#ffffff', shadow: true, markup: false });
  if (!d.seen) {
    ui.text('NOT YET SEEN', tx, r.y + 26, { font: 'small', color: COLORS.dim });
    return;
  }
  typeChips(ui, sp.types, tx, r.y + 26);
  ui.text(fit(ui, ORIGIN[sp.origin] + (sp.tier ? `  TIER ${sp.tier}` : ''), tw, 'small'), tx, r.y + 38, { font: 'small', color: ac });
  if (d.reb) ui.text('REBOOTED  ✓', tx, r.y + 48, { font: 'small', color: GOOD });
  else if (sp.rebootable) ui.text('CAN BE REBOOTED', tx, r.y + 48, { font: 'small', color: GOLD });
  let y = r.y + box + 8;
  const secs = sp.sectors.length >= 5 ? 'Everywhere' : sp.sectors.map((x) => SECTOR_NAMES[x]).join(', ');
  ui.text('FOUND', r.x, y, { font: 'small', color: COLORS.muted });
  ui.text(fit(ui, secs || 'Unknown', r.w - 40, 'small'), r.x + 36, y, { font: 'small', color: COLORS.text, markup: false });
  y += 12;
  para(ui, sp.lore, r.x, y, r.w, Math.max(1, Math.floor((r.y + r.h - y) / 11)), COLORS.text);
}

export function indexPage(_engine: Engine): Page {
  return {
    id: 'index', label: 'Signal Index', icon: () => 'i_datashard', listW: 160, jump: 10,
    header(ui, r) {
      const t = indexTotals(gs());
      ui.text('SIGNAL INDEX', r.x + 2, r.y + 3, { color: GOLD, shadow: true });
      const txt = `SEEN ${t.seen}/${t.total}   REBOOTED ${t.rebooted}`;
      ui.text(txt, r.x + r.w - 2, r.y + 5, { font: 'small', align: 'right', color: COLORS.text });
      ui.bar(r.x + 2, r.y + 15, r.w - 4, 3, t.seen, t.total, '#6fe6ff');
      return 22;
    },
    rows,
    detail,
    action: () => null,
  };
}
