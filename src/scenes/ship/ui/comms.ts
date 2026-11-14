// Comms console panel: story log, comm fragments heard (play back with static), data shards (decode + read),
// relay network status (restored worlds, Lighthouses n/3) and role objective progress.

import { COLORS, type UI } from '@/engine';
import { ROLE_COLOR, ROLE_LABEL } from '@/contracts/state';
import { gs } from '@/game';
import { commStage, getComm, getShard, pickShard, ROLE_OBJECTIVES } from '@/data/story';
import { getWorld, LIGHTHOUSES, LIGHTHOUSES_NEEDED, sectorOf } from '@/systems/galaxy';
import { heardComms, markShardItemsDecoded, readShards, recordShard, undecodedShardItems } from '@/game/ext/ship';
import { ShipPanel, type Action, type Rect, type Row } from './panel';

const GOOD = '#a6e07a';
const STATIC = '#ff4fd8';

/** Deterministic 0..1 sequence from a seed (mulberry32). */
export function seqRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function storyStage(): 0 | 1 | 2 | 3 | 4 {
  const s = gs();
  const cur = s.galaxy.current;
  let sector = 0;
  try {
    sector = sectorOf(cur);
  } catch {
    sector = 0;
  }
  return commStage({ halcyonRestored: s.galaxy.restored.includes(1) || s.story.phase >= 2, lighthouses: s.story.lighthousesRestored.length, inQuiet: sector === 4, atCantor: cur === 499 });
}

export function worldName(i: number): string {
  try {
    return getWorld(i)?.name ?? `World ${i}`;
  } catch {
    return `World ${i}`;
  }
}

export const EXT_SCAN_DAY = 'ship.lastScanDay';

export class CommsPanel extends ShipPanel {
  constructor(startTab = 0) {
    super('ship_comms', 'Comms', '#6fe6ff', [
      { id: 'log', label: 'Log' },
      { id: 'frags', label: 'Fragments' },
      { id: 'shards', label: 'Data Shards' },
      { id: 'network', label: 'Network' },
      { id: 'objective', label: 'Objective' },
    ], startTab);
  }

  rows(): Row[] {
    const s = gs();
    const tab = this.tabs[this.tab]!.id;
    if (tab === 'log') {
      const ic = { story: 'i_star', mission: 'i_objective', comm: 'i_relay', note: 'i_save' } as const;
      return [...s.story.log].reverse().slice(0, 80).map((e, i) => ({ id: `log_${i}`, label: clip(e.text, 30), icon: ic[e.kind] ?? 'i_star', right: `DAY ${e.day}` }));
    }
    if (tab === 'frags') {
      const scanned = Number(s.ext[EXT_SCAN_DAY] ?? -1) === s.clock.day;
      const rows: Row[] = [{ id: 'scan', label: 'Sweep the long band', icon: 'i_relay', right: scanned ? 'TOMORROW' : 'READY', rightColor: scanned ? COLORS.muted : GOOD, dim: scanned }];
      const heard = heardComms();
      if (heard.length) rows.push({ id: 'h_heard', label: `Heard ${heard.length}`, header: true });
      for (const id of [...heard].reverse()) {
        const c = getComm(id);
        if (!c) continue;
        const where = c.worldIndex !== undefined && c.worldIndex !== null ? worldName(c.worldIndex) : c.source === 'station_x' ? 'Station X' : 'Long band';
        rows.push({ id: `comm_${id}`, label: clip(where, 18), icon: 'i_radio', right: c.source === 'console' ? 'CONSOLE' : c.source === 'planet' ? 'SURFACE' : 'STATION X' });
      }
      return rows;
    }
    if (tab === 'shards') {
      const rows: Row[] = [];
      const n = undecodedShardItems();
      if (n > 0) rows.push({ id: 'decode', label: `Decode ${n} new shard${n > 1 ? 's' : ''}`, icon: 'i_datashard', tag: 'NEW', tagColor: GOOD });
      for (const id of [...readShards()].reverse()) {
        const sh = getShard(id);
        if (sh) rows.push({ id: `shard_${id}`, label: clip(sh.title, 26), icon: 'i_datashard', right: sh.kind.toUpperCase() });
      }
      return rows;
    }
    if (tab === 'network') {
      const rows: Row[] = [
        { id: 'net_summary', label: 'Relay network', icon: 'i_relay', right: `${s.galaxy.restored.length}/499` },
        { id: 'h_lh', label: `Lighthouses ${s.story.lighthousesRestored.length}/${LIGHTHOUSES_NEEDED}`, header: true },
      ];
      for (const i of LIGHTHOUSES) {
        const on = s.story.lighthousesRestored.includes(i) || s.galaxy.restored.includes(i);
        rows.push({ id: `lh_${i}`, label: worldName(i), icon: on ? 'i_star' : 'i_lock', right: on ? 'RESTORED' : 'DARK', rightColor: on ? GOOD : COLORS.muted });
      }
      if (s.galaxy.restored.length) rows.push({ id: 'h_rest', label: 'Restored worlds', header: true });
      for (const i of [...s.galaxy.restored].reverse()) rows.push({ id: `w_${i}`, label: worldName(i), icon: 'i_relay', right: getWorld(i)?.designation ?? '' });
      return rows;
    }
    const role = s.player.role;
    return [
      { id: 'obj_role', label: role ? ROLE_OBJECTIVES[role].late.title : 'Personal objective', icon: role ? `i_role_${role}` : 'i_objective', right: `${s.story.roleObjective.progress}/${s.story.roleObjective.goal}`, rightColor: s.story.roleObjective.done ? GOOD : undefined },
      { id: 'obj_story', label: 'Current orders', icon: 'i_objective' },
      { id: 'obj_phase', label: 'Mission phase', icon: 'i_map', right: `PHASE ${s.story.phase}` },
    ];
  }

  detail(ui: UI, r: Rect, row: Row | undefined): void {
    const s = gs();
    if (!row) {
      if (this.tabs[this.tab]!.id === 'log') this.para(ui, r.x, r.y, r.w, 'The log is empty. It will not stay that way.', COLORS.dim);
      return;
    }
    let y = r.y;
    if (row.id.startsWith('log_')) {
      const e = [...s.story.log].reverse()[Number(row.id.slice(4))];
      if (!e) return;
      ui.text(`DAY ${e.day} • ${e.kind.toUpperCase()}`, r.x, y, { font: 'small', color: this.accent });
      this.para(ui, r.x, y + 12, r.w, e.text);
      return;
    }
    if (row.id === 'scan') {
      ui.text('Long-band sweep', r.x, y, { font: 'body', color: this.accent });
      y += 14;
      this.para(ui, r.x, y, r.w, 'CORA points the big antenna at the dark and listens. Most nights it is static. Some nights it is not. One sweep per day.', COLORS.dim);
      return;
    }
    if (row.id.startsWith('comm_')) {
      const c = getComm(row.id.slice(5));
      if (!c) return;
      ui.text(row.label, r.x, y, { font: 'body', color: this.accent });
      y += 14;
      // jittery static bars
      for (let k = 0; k < 3; k++) {
        const w = 20 + ((Math.floor(ui.t * 9) * (k + 3)) % 60);
        ui.rect(r.x + ((k * 47 + Math.floor(ui.t * 13) * 7) % Math.max(1, r.w - w)), y + k * 3, w, 1, k === 1 ? STATIC : '#6fe6ff', 0.5);
      }
      y += 12;
      for (const p of c.pages) y += this.para(ui, r.x, y, r.w, p, '#c8f8ff') + 4;
      return;
    }
    if (row.id === 'decode') {
      ui.text('Decode data shards', r.x, y, { font: 'body', color: this.accent });
      this.para(ui, r.x, y + 14, r.w, 'Copy the recovered logs into the ship archive. The shards keep their trade value: Command still pays for them.', COLORS.dim);
      return;
    }
    if (row.id.startsWith('shard_')) {
      const sh = getShard(row.id.slice(6));
      if (!sh) return;
      ui.text(sh.title, r.x, y, { font: 'body', color: this.accent, maxWidth: r.w });
      y += 14;
      ui.text(sh.kind.toUpperCase(), r.x, y, { font: 'small', color: COLORS.muted });
      y += 10;
      for (const p of sh.pages) {
        if (y > r.y + r.h - 12) break;
        y += this.para(ui, r.x, y, r.w, p) + 3;
      }
      return;
    }
    if (row.id === 'net_summary') {
      ui.text('Relay network', r.x, y, { font: 'body', color: this.accent });
      y += 14;
      this.compare(ui, r.x, y, r.w, 'RELAYS RESTORED', `${s.galaxy.restored.length}`, null); y += 10;
      this.compare(ui, r.x, y, r.w, 'WORLDS VISITED', `${s.galaxy.visited.length}`, null); y += 10;
      this.compare(ui, r.x, y, r.w, 'LIGHTHOUSES', `${s.story.lighthousesRestored.length}/${LIGHTHOUSES_NEEDED}`, null); y += 10;
      this.compare(ui, r.x, y, r.w, 'ROBOTS REBOOTED', `${s.stats.robotsRebooted}`, null); y += 12;
      ui.bar(r.x, y, r.w, 6, s.galaxy.restored.length, 499, '#6fe6ff');
      y += 12;
      const quiet = s.story.lighthousesRestored.length >= LIGHTHOUSES_NEEDED;
      this.para(ui, r.x, y, r.w, quiet ? 'Three Lighthouses agree on a bearing. The source sits deep in The Quiet.' : 'Restore three Lighthouse relays and their beams will cross over the source of the silence.', COLORS.dim);
      return;
    }
    if (row.id.startsWith('lh_') || row.id.startsWith('w_')) {
      const i = Number(row.id.slice(row.id.indexOf('_') + 1));
      const w = getWorld(i);
      ui.text(w?.name ?? row.label, r.x, y, { font: 'body', color: this.accent });
      y += 14;
      if (!w) return;
      ui.text(`${w.designation} • ${w.biome.toUpperCase()} • ${['NEAR REACH', 'LANTERN BELT', 'DRIFTLANDS', 'FAR SHOALS', 'THE QUIET'][w.sector] ?? ''}`, r.x, y, { font: 'small', color: COLORS.muted });
      y += 10;
      const on = s.galaxy.restored.includes(i);
      this.compare(ui, r.x, y, r.w, 'RELAY', on ? 'RESTORED' : 'DARK', null); y += 10;
      this.compare(ui, r.x, y, r.w, 'COLONISTS', `${w.population.humans}`, null); y += 10;
      this.compare(ui, r.x, y, r.w, 'ROBOTS', `${w.population.robots}`, null); y += 12;
      this.para(ui, r.x, y, r.w, s.galaxy.visited.includes(i) || on ? w.storyline.hook : 'No contact yet.', COLORS.dim);
      return;
    }
    if (row.id === 'obj_role') {
      const role = s.player.role;
      const o = role ? ROLE_OBJECTIVES[role].late : { title: 'Personal objective', text: '' };
      ui.text(o.title, r.x, y, { font: 'body', color: role ? ROLE_COLOR[role] : this.accent });
      y += 14;
      ui.text(role ? ROLE_LABEL[role].toUpperCase() : '', r.x, y, { font: 'small', color: COLORS.muted });
      y += 10;
      y += this.para(ui, r.x, y, r.w, o.text, COLORS.dim) + 6;
      const ro = s.story.roleObjective;
      ui.bar(r.x, y, r.w, 8, ro.progress, ro.goal, role ? ROLE_COLOR[role] : '#6fe6ff', { segments: ro.goal });
      y += 12;
      ui.text(ro.done ? 'COMPLETE' : `${ro.progress} OF ${ro.goal}`, r.x, y, { font: 'small', color: ro.done ? GOOD : COLORS.text });
      return;
    }
    if (row.id === 'obj_story') {
      ui.text('Current orders', r.x, y, { font: 'body', color: this.accent });
      this.para(ui, r.x, y + 14, r.w, s.story.objective ?? 'No orders. Choose your own course.');
      return;
    }
    if (row.id === 'obj_phase') {
      const names = ['Prologue', 'Under Orders', 'Free Navigation', 'The Source'];
      const txt = [
        'Earth, and everything before the ship.',
        'Command has locked the jump drive to Halcyon. Restore its relay.',
        'The Outer Reach is open. Restore relays, rescue robots, and find the Lighthouses.',
        'The bearing is known. The source waits in The Quiet.',
      ];
      ui.text(names[s.story.phase] ?? '', r.x, y, { font: 'body', color: this.accent });
      this.para(ui, r.x, y + 14, r.w, txt[s.story.phase] ?? '', COLORS.dim);
    }
  }

  action(row: Row | undefined): Action | null {
    if (!row || row.header) return null;
    const s = gs();
    if (row.id === 'scan') {
      const scanned = Number(s.ext[EXT_SCAN_DAY] ?? -1) === s.clock.day;
      return { label: 'Sweep', enabled: !scanned, run: () => { this.request = 'scan'; this.close(); } };
    }
    if (row.id.startsWith('comm_')) return { label: 'Play back', enabled: true, run: () => { this.request = `play:${row.id.slice(5)}`; this.close(); } };
    if (row.id.startsWith('shard_')) return { label: 'Read aloud', enabled: true, run: () => { this.request = `shard:${row.id.slice(6)}`; this.close(); } };
    if (row.id === 'decode') {
      return {
        label: 'Decode', enabled: true,
        run: () => {
          const n = undecodedShardItems();
          const rng = seqRng(s.clock.day * 977 + readShards().length * 31 + 7);
          let got = 0;
          let sector: 0 | 1 | 2 | 3 | 4 = 0;
          try {
            sector = sectorOf(s.galaxy.current) as 0 | 1 | 2 | 3 | 4;
          } catch {
            sector = 0;
          }
          for (let k = 0; k < n; k++) {
            const sh = pickShard(rng, sector, storyStage(), readShards());
            if (!sh) break;
            recordShard(sh.id);
            got++;
          }
          markShardItemsDecoded(n);
          if (got) this.say(`Decoded ${got} new log${got > 1 ? 's' : ''}.`, true, 'relay_lock');
          else this.say('Nothing new on them. Command will still pay.', true, 'ui_confirm');
        },
      };
    }
    return null;
  }
}

function clip(t: string, n: number): string {
  const plain = t.replace(/\{[^}]*\}/g, '');
  return plain.length > n ? `${plain.slice(0, n - 1)}…` : plain;
}
