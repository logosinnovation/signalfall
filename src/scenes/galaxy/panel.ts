// World info panel for the galaxy map: everything a captain wants before a jump, scaled to what is known.
// Unscanned worlds show little; scanned worlds show the full survey; the panel's action button drives the jump.

import type { UI } from '@/engine';
import { ABILITIES, GATE_LABEL } from '../../contracts/gameplay';
import { ROLE_COLOR, ROLE_LABEL, type GameState } from '../../contracts/state';
import { getGalaxy, getStoryline, quietOpen, WORLD } from '../../systems/galaxy';
import {
  BIOME_LABEL, BIOME_PALETTE, COLONY_LABEL, CONFLICT_LABEL, HAZARD_LABEL, SECTOR_TINT, gateAnswer, inMist, jumpCost, routeTo,
  sectorName, sensorRange, suitHandles, suitModFor, worldStatus, type JumpKind,
} from '@/game/ext/space';
import { SUIT_MODS } from '../../contracts/gameplay';
import { planetIcon } from './planets';
import { guardianTag, squadLevel, THREAT_COLOR, THREAT_LABEL, threatTag, worldThreat } from './threat';
import type { WorldInfo } from '../../contracts/gameplay';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type ActionKind = 'jump' | 'relay' | 'command' | 'descend' | 'locked' | 'route' | 'quiet' | 'none';

export interface PanelAction {
  kind: ActionKind;
  label: string;
  enabled: boolean;
  /** Route length in jumps, for 'route'. */
  jumps?: number;
}

export function panelAction(state: GameState, i: number, targets: Map<number, JumpKind>): PanelAction {
  const g = state.galaxy;
  const w = getGalaxy(g.seed)[i];
  if (!w) return { kind: 'none', label: '', enabled: false };
  if (i === g.current) {
    const label = i === WORLD.NOVA ? 'DOCK AT NOVA' : i === WORLD.CANTOR ? 'DESCEND TO THE DEEP' : 'DESCEND';
    return { kind: 'descend', label, enabled: true };
  }
  const kind = targets.get(i);
  if (kind === 'lane') return { kind: 'jump', label: 'JUMP  -1 FUEL', enabled: true };
  if (kind === 'relay') return { kind: 'relay', label: 'RELAY JUMP  -1 FUEL', enabled: true };
  if (kind === 'command') return { kind: 'command', label: 'JUMP (ORDERS)  -1 FUEL', enabled: true };
  if (g.navLocked) return { kind: 'locked', label: 'LOCKED BY COMMAND', enabled: false };
  if (inMist(state, w)) return { kind: 'quiet', label: 'UNCHARTED', enabled: false };
  const route = routeTo(state, i);
  if (route) return { kind: 'route', label: `ROUTE: ${route.length - 1} JUMPS`, enabled: false, jumps: route.length - 1 };
  return { kind: 'quiet', label: 'NO CHARTED ROUTE', enabled: false };
}

/** Threat band + Guardian level against the squad's level (colored tags). */
function threatLines(ui: UI, x: number, y: number, iw: number, state: GameState, w: WorldInfo): number {
  const th = worldThreat(w);
  const lv = squadLevel(state);
  const tag = threatTag(lv, th.band);
  const tagTxt = THREAT_LABEL[tag];
  const tw = ui.measure(tagTxt, 'small') + 4;
  ui.text('Threat', x, y, { font: 'small', color: '#7a849c' });
  ui.rect(x + iw - tw, y - 1, tw, 7, THREAT_COLOR[tag], 0.2);
  ui.text(tagTxt, x + iw - 2, y, { font: 'small', color: THREAT_COLOR[tag], align: 'right' });
  ui.text(`Lv ${th.band[0]}-${th.band[1]}`, x + iw - tw - 4, y, { font: 'small', color: '#d6dde9', align: 'right' });
  y += 8;
  const boss = th.lighthouse ?? th.guardian;
  const gt = guardianTag(lv, boss);
  y = line(ui, x, y, iw, th.lighthouse !== null ? 'Lighthouse Guardian' : w.index === WORLD.CANTOR ? 'The Warden' : 'Relay Guardian', `Lv ${boss}`, THREAT_COLOR[gt]);
  return line(ui, x, y, iw, 'Your squad', `Lv ${lv}`, '#6fe6ff');
}

function line(ui: UI, x: number, y: number, w: number, k: string, v: string, vc = '#d6dde9'): number {
  ui.text(k, x, y, { font: 'small', color: '#7a849c' });
  ui.text(v, x + w, y, { font: 'small', color: vc, align: 'right' });
  return y + 8;
}

/** Draw the panel; returns the action button rect (for pointer hits) or null. */
export function drawPanel(ui: UI, r: Rect, state: GameState, i: number, act: PanelAction, t: number): Rect | null {
  const w = getGalaxy(state.galaxy.seed)[i];
  if (!w) return null;
  const st = worldStatus(state, i);
  const known = st !== 'dark';
  const accent = SECTOR_TINT[w.sector]!.accent;
  ui.panel(r.x, r.y, r.w, r.h, { accent, solid: false, title: known ? st.toUpperCase() : 'UNSCANNED' });
  const ctx = ui.ctx;
  const x = r.x + 7, iw = r.w - 14;
  let y = r.y + 7;
  // header: planet + name
  const big = planetIcon(w.biome, 29, w.seed, !known);
  if (st === 'restored') {
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.15 * Math.sin(t * 2);
    ctx.fillStyle = '#ffd27a';
    ctx.beginPath();
    ctx.arc(x + 15, y + 15, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.drawImage(big, Math.round(x + 15 - big.width / 2), y);
  if (!known) ui.text('?', x + 15, y + 11, { font: 'body', align: 'center', color: '#c3c0ce' });
  const tx = x + 34, tw = iw - 34;
  const name = known || w.lighthouse ? w.name : 'Unknown world';
  ui.text(name, tx, y + 1, { font: 'body', color: known ? BIOME_PALETTE[w.biome][0] : '#c3c0ce', maxWidth: tw });
  ui.text(`${w.designation}  ${sectorName(w.sector).toUpperCase()}`, tx, y + 13, { font: 'small', color: accent });
  const chips: [string, string][] = [];
  if (w.lighthouse) chips.push(['LIGHTHOUSE', '#ffd27a']);
  if (i === state.galaxy.current) chips.push(['YOU ARE HERE', '#6fe6ff']);
  if (state.galaxy.navLocked && state.galaxy.assigned === i) chips.push(['ASSIGNED', '#ffb85c']);
  let cx = tx;
  for (const [c, col] of chips.slice(0, 2)) {
    const cw = ui.measure(c, 'small') + 4;
    ui.rect(cx, y + 21, cw, 7, col, 0.18);
    ui.text(c, cx + 2, y + 22, { font: 'small', color: col });
    cx += cw + 3;
  }
  y += 34;
  if (!known) {
    const n = sensorRange(state);
    const txt = inMist(state, w)
      ? 'Inside The Quiet. No charts, no echoes. The Lighthouses could map a way in.'
      : `Unscanned. Sensors (level ${state.ship.systems.sensors.level}) reach ${n} lane${n > 1 ? 's' : ''} out, and a restored relay reveals its neighbours.`;
    const lay = ui.layout(txt, 'body', iw);
    ui.text(txt, x, y, { font: 'body', color: '#a9b4c9', maxWidth: iw });
    y += lay.lines * 11 + 4;
    y = line(ui, x, y, iw, 'Difficulty', '?');
  } else {
    y = line(ui, x, y, iw, 'Biome', BIOME_LABEL[w.biome], BIOME_PALETTE[w.biome][0]);
    y = line(ui, x, y, iw, 'Gravity', `${w.gravity.toFixed(1)} g`);
    y = line(ui, x, y, iw, 'Atmosphere', w.atmosphere.toUpperCase(), w.atmosphere === 'breathable' ? '#a6e07a' : w.atmosphere === 'toxic' ? '#c8e04a' : '#d6dde9');
    y = line(ui, x, y, iw, 'Temperature', `${w.temperatureC} C`, w.temperatureC > 60 ? '#ff8a3d' : w.temperatureC < -30 ? '#9cdcff' : '#d6dde9');
    const ok = suitHandles(state, w.hazard);
    const mod = suitModFor(w.hazard);
    const modName = SUIT_MODS.find((m) => m.id === mod)?.name ?? '';
    y = line(ui, x, y, iw, 'Hazard', w.hazard === 'none' ? 'None' : `${HAZARD_LABEL[w.hazard]} ${ok ? '✓' : '✗'}`, w.hazard === 'none' ? '#a6e07a' : ok ? '#a6e07a' : '#ff5a5f');
    if (w.hazard !== 'none' && !ok) {
      ui.text(`Suit needs ${modName}`, x + iw, y, { font: 'small', color: '#ff8a8a', align: 'right' });
      y += 8;
    }
    const pop = w.population.humans > 0 ? `${w.population.humans.toLocaleString('en-US')} + ${w.population.robots} bots` : `${w.population.robots} robots`;
    y = line(ui, x, y, iw, 'Population', pop);
    y = line(ui, x, y, iw, 'Colony', COLONY_LABEL[w.colonyType]);
    y = line(ui, x, y, iw, 'Conflict', CONFLICT_LABEL[w.conflict], '#ffb85c');
    if (i !== WORLD.NOVA) y = threatLines(ui, x, y, iw, state, w);
    // storyline
    y += 2;
    const story = getStoryline(w);
    ui.text(story.title, x, y, { font: 'body', color: '#ffe2a8', maxWidth: iw });
    y += ui.layout(story.title, 'body', iw).lines * 11;
    const hookL = ui.layout(story.hook, 'small', iw);
    const maxHook = Math.max(1, Math.min(hookL.lines, Math.floor((r.y + r.h - y - 56) / 7)));
    ui.drawLayout(hookL, x, y, { font: 'small', toLine: maxHook });
    y += maxHook * 7 + 3;
    // gates
    ui.text('GATES', x, y, { font: 'small', color: '#7a849c' });
    let gx = x + 26;
    for (const gate of w.gates) {
      const a = gateAnswer(state, gate);
      const id = a.self ?? a.partner;
      const ab = id ? ABILITIES.find((q) => q.id === id) : undefined;
      const col = a.self ? ROLE_COLOR[state.player.role ?? 'engineer'] : a.partner ? ROLE_COLOR[state.partner.role ?? 'scout'] : '#ff5a5f';
      ui.rect(gx - 1, y - 3, 14, 14, col, 0.22);
      ui.frame(gx - 1, y - 3, 14, 14, col, 0.8);
      if (ab) ui.icon(ab.icon, gx, y - 2);
      else ui.text('?', gx + 6, y, { font: 'small', align: 'center', color: '#ff5a5f' });
      gx += 16;
    }
    y += 14;
    const gateNames = w.gates.map((gt) => GATE_LABEL[gt]).join(', ');
    ui.text(gateNames || 'No gates', x, y, { font: 'small', color: '#a9b4c9', maxWidth: iw });
    y += 8;
    if (w.gates.length) {
      const answers = w.gates.map((gt) => gateAnswer(state, gt));
      const mine = answers.filter((a) => a.self).length;
      const theirs = answers.filter((a) => !a.self && a.partner).length;
      const locked = answers.filter((a) => !a.self && !a.partner);
      const parts: string[] = [];
      if (mine) parts.push(`You ${mine}`);
      if (theirs) parts.push(`${state.partner.name.split(' ')[0] ?? 'Partner'} ${theirs}`);
      if (locked.length) parts.push(`Need Lv ${Math.min(...locked.map((a) => a.lockedLevel ?? 99))}`);
      ui.text(parts.join('  '), x, y, { font: 'small', color: locked.length ? '#ffb85c' : '#a6e07a', maxWidth: iw });
      y += 8;
    }
    // difficulty
    ui.text('DIFFICULTY', x, y, { font: 'small', color: '#7a849c' });
    for (let k = 0; k < 5; k++) ui.text('★', x + iw - 40 + k * 8, y - 1, { font: 'small', color: k < w.difficulty ? '#ffb85c' : '#3a4058' });
    y += 8;
    if (w.hasFragment && w.sector >= 0) {
      ui.text('★ Odd crystal resonance detected', x, y, { font: 'small', color: '#6fe6ff', alpha: 0.6 + 0.4 * Math.sin(t * 4) });
      y += 8;
    }
    if (w.roleClue && w.roleClue === state.player.role) {
      ui.text(`★ ${ROLE_LABEL[w.roleClue]} objective lead`, x, y, { font: 'small', color: ROLE_COLOR[w.roleClue] });
      y += 8;
    }
  }
  void y;
  // action button
  if (act.kind === 'none') return null;
  const b: Rect = { x: r.x + 6, y: r.y + r.h - 22, w: r.w - 12, h: 16 };
  const hov = ui.hover(b.x, b.y, b.w, b.h);
  const col = !act.enabled ? '#5b6378' : act.kind === 'relay' ? '#ffd27a' : act.kind === 'command' ? '#ffb85c' : act.kind === 'descend' ? '#a6e07a' : '#6fe6ff';
  ui.rect(b.x, b.y, b.w, b.h, col, act.enabled ? (hov ? 0.4 : 0.22 + 0.08 * Math.sin(t * 4)) : 0.12);
  ui.frame(b.x, b.y, b.w, b.h, col, act.enabled ? 1 : 0.5);
  const lbl = act.enabled ? `${act.label}  [E]` : act.label;
  ui.text(lbl, b.x + b.w / 2, b.y + 5, { font: 'small', align: 'center', color: act.enabled ? '#f2f5fb' : '#7a849c' });
  if (act.kind === 'quiet' && !quietOpen(state)) {
    ui.text('Restore 3 Lighthouses', b.x + b.w / 2, b.y - 8, { font: 'small', align: 'center', color: '#ff4fd8' });
  }
  // every jump (lane, relay, orders) costs the same: say so above the button, with the tank before -> after
  if (act.kind === 'jump' || act.kind === 'relay' || act.kind === 'command') {
    const cost = jumpCost();
    const fuel = state.ship.fuel;
    const short = fuel < cost;
    const what = act.kind === 'relay' ? 'Relay jump' : 'Jump';
    const txt = short ? `${what}: ${cost} fuel • tank empty` : `${what}: ${cost} fuel • tank ${fuel} ▶ ${fuel - cost}`;
    ui.text(txt, b.x + b.w / 2, b.y - 8, { font: 'small', align: 'center', color: short ? '#ff5a5f' : fuel - cost <= 1 ? '#ffb85c' : '#a9b4c9' });
  }
  return b;
}
