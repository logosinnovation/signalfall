// Combat HUD: compact ability bar (Q/F skills · 1-4 robot abilities · R Partner Assist) with icons, cooldown
// sweeps, lock badges and key glyphs; robot energy and Multi-Tool heat meters; plus world-space overlays: damage
// numbers, enemy health/shield bars, reveal markers, the reboot hold ring and a mouse reticle.
// Everything is laid out against ui.w / ui.h (works from ~315 px wide up).

import { COLORS, type UI } from '../../engine';
import { ROLE_COLOR } from '../../contracts/state';
import type { Combat } from './controller';
import { ability } from './defs';

const SLOT = 18;
const STEP = 20;
const GAP = 10;

interface HudMemo {
  prevCd: Map<string, number>;
  ready: Map<string, number>;
}
const memo = new WeakMap<Combat, HudMemo>();

export function drawCombatHUD(ui: UI, c: Combat): void {
  drawWorld(ui, c);
  if (!c.hudVisible || c.scene.inCutscene || !ui.hudVisible) return;
  if (c.hurtFlash > 0) drawHurt(ui, c.hurtFlash);
  drawBar(ui, c);
  if (c.opts.hud?.vitals) drawVitals(ui, c);
}

// ───────────────────────────── world overlays ─────────────────────────────
function drawWorld(ui: UI, c: Combat): void {
  const sc = c.scene;
  for (const e of c.list) {
    const a = e.actor;
    if (a.removed || !a.visible) continue;
    const showBar = e.alive && (e.barT > 0 || e.revealT > 0 || e.analyzedT > 0 || (e.aggro && e.hp < e.maxHp));
    const h = a.headPos();
    const p = sc.toUI(h.x, h.y + 0.05, h.z);
    if (!p) continue;
    if (showBar) {
      const w = e.def.radius > 0.5 ? 26 : e.def.radius < 0.25 ? 12 : 18;
      const x = Math.round(p.x - w / 2), y = Math.round(p.y - 6);
      const wild = !e.def.hushed;
      ui.bar(x, y, w, 4, e.hp, e.maxHp, wild ? '#ffb85c' : '#ff4fd8');
      if (e.shieldMax > 0 && e.shield > 0) ui.bar(x, y - 3, w, 3, e.shield, e.shieldMax, '#6fe6ff');
      if (e.analyzedT > 0) ui.text('WEAK', p.x, y - (e.shieldMax > 0 ? 10 : 8), { font: 'small', align: 'center', color: '#ffb85c', shadow: true });
    }
    if (e.revealT > 0 && e.alive) {
      // reveal diamond (pulse scan / recon)
      const pulse = Math.sin(ui.t * 8) > 0 ? 1 : 0.6;
      const y = Math.round(p.y - (showBar ? 14 : 6));
      diamond(ui, Math.round(p.x), y, '#d2b8ff', pulse);
    }
    if (e.state === 'windup' && e.alive) {
      // exclamation telegraph
      if (Math.floor(ui.t * 10) % 2 === 0) ui.text('!', p.x, p.y - (showBar ? 16 : 10), { font: 'body', align: 'center', color: '#ff5a5f', shadow: true });
    }
  }
  // reboot hold ring
  const rh = c.rebootHold;
  if (rh) {
    const a = rh.enemy.actor;
    const h = a.headPos();
    const p = sc.toUI(h.x, h.y + 0.2, h.z);
    if (p) {
      ring(ui, p.x, p.y - 8, 9, rh.k, '#6fe6ff');
      ui.text(`Hold ${sc.input.glyph('interact')}`, p.x, p.y + 4, { font: 'small', align: 'center', color: '#c8f8ff', shadow: true });
    }
  }
  // partner knocked out
  const pb = c.partnerBrain;
  if (pb && pb.ko) {
    const h = pb.actor.headPos();
    const p = sc.toUI(h.x, h.y, h.z);
    if (p) ui.text(`${c.partnerName.toUpperCase()} DOWN ${Math.ceil(pb.koT)}`, p.x, p.y - 8, { font: 'small', align: 'center', color: '#ff5a5f', shadow: true });
  } else if (pb && pb.hp < pb.maxHp && c.aggro) {
    const h = pb.actor.headPos();
    const p = sc.toUI(h.x, h.y, h.z);
    if (p) ui.bar(Math.round(p.x - 8), Math.round(p.y - 5), 16, 3, pb.hp, pb.maxHp, '#a6e07a');
  }
  // floating numbers
  for (const f of c.fx.floats) {
    const p = sc.toUI(f.x, f.y, f.z);
    if (!p) continue;
    const k = f.t / f.dur;
    const alpha = k < 0.7 ? 1 : Math.max(0, 1 - (k - 0.7) / 0.3);
    const pop = f.t < 0.08 ? -2 : 0;
    ui.text(f.text, Math.round(p.x), Math.round(p.y + pop), { font: f.big ? 'body' : 'small', align: 'center', color: f.color, shadow: true, alpha });
  }
  // mouse reticle
  if (c.aimMouse && c.mouseWorld && !sc.inCutscene && !ui.blocking) {
    const ptr = sc.input.pointer;
    const x = Math.round(ptr.x), y = Math.round(ptr.y);
    const col = c.overheated ? '#ff5a5f' : '#c8f8ff';
    ui.rect(x - 4, y, 3, 1, col);
    ui.rect(x + 2, y, 3, 1, col);
    ui.rect(x, y - 4, 1, 3, col);
    ui.rect(x, y + 2, 1, 3, col);
  }
}

// ───────────────────────────── ability bar ─────────────────────────────
function drawBar(ui: UI, c: Combat): void {
  let m = memo.get(c);
  if (!m) memo.set(c, (m = { prevCd: new Map(), ready: new Map() }));
  const inp = c.scene.input;
  const W = STEP * 2 - 2 + GAP + STEP * 4 - 2 + GAP + SLOT;
  const x0 = Math.round(ui.w / 2 - W / 2);
  const y0 = ui.h - 31;
  const roleCol = ROLE_COLOR[c.role];
  ui.panel(x0 - 6, y0 - 10, W + 12, 39, { accent: roleCol });

  // Q / F skills + heat
  const skills = c.skillSlots;
  for (let i = 0; i < 2; i++) {
    const id = skills[i];
    slot(ui, c, m, x0 + i * STEP, y0, id, inp.glyph(i === 0 ? 'skillA' : 'skillB'), roleCol, false);
  }
  const hx = x0, hw = STEP * 2 - 2;
  const heatCol = c.overheated ? (Math.floor(ui.t * 8) % 2 ? '#ff5a5f' : '#6b1022') : c.heat > 0.7 ? '#ff8a3d' : c.heat > 0.4 ? '#ffb85c' : '#6fe6ff';
  ui.bar(hx, y0 - 6, hw, 4, c.heat, 1, heatCol);
  if (c.overheated) ui.text('HOT', hx + hw / 2, y0 - 14, { font: 'small', align: 'center', color: '#ff5a5f', shadow: true });

  // 1-4 robot abilities + energy
  const rx = x0 + STEP * 2 - 2 + GAP;
  const robotCol = ROLE_COLOR[c.robotRole];
  const slots = c.robotSlots;
  for (let i = 0; i < 4; i++) slot(ui, c, m, rx + i * STEP, y0, slots[i], inp.glyph(`ability${i + 1}` as 'ability1'), robotCol, true);
  const st = c.state;
  const ew = STEP * 4 - 2;
  ui.bar(rx, y0 - 6, ew, 4, st.robot.energy, st.robot.energyMax, '#6fe6ff', { segments: 4 });
  if (c.standby) {
    ui.rect(rx, y0, ew, SLOT, '#0b0e1f', 0.55);
    ui.text('STANDBY', rx + ew / 2, y0 + 6, { font: 'small', align: 'center', color: '#ff5a5f', shadow: true });
  }

  // R partner assist
  const ax = rx + STEP * 4 - 2 + GAP;
  const ready = c.assistCharge >= 1;
  const pcol = ROLE_COLOR[c.partnerRole];
  ui.rect(ax, y0, SLOT, SLOT, COLORS.ink);
  ui.rect(ax + 1, y0 + 1, SLOT - 2, SLOT - 2, '#1b2448');
  ui.icon(`i_role_${c.partnerRole}`, ax + 1, y0 + 1, 1, ready ? 1 : 0.55);
  if (!ready) pie(ui, ax + SLOT / 2, y0 + SLOT / 2, SLOT / 2, 1 - c.assistCharge, 'rgba(11,14,31,0.72)');
  const pulse = ready ? 0.6 + 0.4 * Math.abs(Math.sin(ui.t * 3)) : 0.5;
  ui.frame(ax, y0, SLOT, SLOT, ready ? pcol : COLORS.muted, pulse);
  ui.bar(ax, y0 - 6, SLOT, 4, c.assistCharge, 1, pcol);
  key(ui, ax + SLOT / 2, y0 + SLOT + 2, inp.glyph('assist'), ready ? pcol : COLORS.muted);
  if (ui.hover(ax, y0, SLOT, SLOT) && inp.lastDevice === 'pointer')
    ui.tooltip(`{c:${pcol}}Partner Assist{/c}{br}${c.partnerName} lends a hand: a gate solution, or a burst in a fight.${ready ? '' : `{br}{c:#a9b4c9}Ready in ${Math.ceil((1 - c.assistCharge) * 45)}s{/c}`}`, ax - 60, y0 - 46, 150);
}

function slot(ui: UI, c: Combat, m: HudMemo, x: number, y: number, id: string, glyph: string, accent: string, robot: boolean): void {
  const def = ability(id);
  const cd = c.cooldown(id);
  // effective numbers after robot upgrades (Tuned / Mastered tiers)
  const k = c.abilityStat(id);
  const cdMax = k?.cooldown ?? def?.cooldown ?? 1;
  const cost = k?.energy ?? def?.energy ?? 0;
  const locked = !!def && robot && def.unlockLevel > c.robotLevel;
  const energyShort = !!def && robot && c.state.robot.energy < cost;
  // ready flash when a cooldown completes
  const prev = m.prevCd.get(id) ?? 0;
  if (prev > 0 && cd <= 0) m.ready.set(id, ui.t);
  m.prevCd.set(id, cd);
  const flashK = Math.max(0, 1 - (ui.t - (m.ready.get(id) ?? -9)) / 0.35);

  ui.rect(x, y, SLOT, SLOT, COLORS.ink);
  ui.rect(x + 1, y + 1, SLOT - 2, SLOT - 2, '#1b2448');
  if (locked) {
    ui.icon(def!.icon, x + 1, y + 1, 1, 0.25);
    ui.icon('i_lock', x + 1, y + 1, 1, 0.9);
    ui.text(`LV${def!.unlockLevel}`, x + SLOT / 2, y + SLOT - 6, { font: 'small', align: 'center', color: '#a9b4c9', shadow: true });
  } else {
    ui.icon(def?.icon ?? 'i_star', x + 1, y + 1, 1, cd > 0 || energyShort || (robot && c.standby) ? 0.5 : 1);
    if (cd > 0 && def) {
      pie(ui, x + SLOT / 2, y + SLOT / 2, SLOT / 2, Math.min(1, cd / Math.max(0.01, cdMax)), 'rgba(11,14,31,0.7)');
      if (cd >= 1) ui.text(String(Math.ceil(cd)), x + SLOT / 2, y + 6, { font: 'small', align: 'center', color: '#f2f5fb', shadow: true });
    }
    if (energyShort && cd <= 0) ui.text(String(cost), x + SLOT - 1, y + SLOT - 6, { font: 'small', align: 'right', color: '#ff5a5f', shadow: true });
    if (robot && k && k.tier > 0) ui.text(k.tier === 2 ? '★' : '+', x + 2, y + 1, { font: 'small', color: '#ffd27a', shadow: true });
  }
  const ready = !locked && cd <= 0 && !energyShort;
  ui.frame(x, y, SLOT, SLOT, ready ? accent : COLORS.muted, ready ? 0.9 : 0.6);
  if (flashK > 0) ui.frame(x - 1, y - 1, SLOT + 2, SLOT + 2, '#ffffff', flashK);
  key(ui, x + SLOT / 2, y + SLOT + 2, glyph, ready ? COLORS.text : COLORS.muted);
  if (def && ui.hover(x, y, SLOT, SLOT) && c.scene.input.lastDevice === 'pointer') {
    const tierTxt = robot && k && k.tier > 0 ? ` {c:#ffd27a}${k.tier === 2 ? 'Mastered' : 'Tuned'}{/c}` : '';
    const costTxt = robot ? `{br}{c:#6fe6ff}${cost} energy{/c} · ${cdMax}s${tierTxt}` : def.kind === 'passive' ? '' : `{br}{c:#a9b4c9}${cdMax}s cooldown{/c}`;
    const lock = locked ? `{br}{c:#ff5a5f}Unlocks at robot level ${def.unlockLevel}{/c}` : '';
    ui.tooltip(`{c:${accent}}${def.name}{/c}{br}${def.desc}${costTxt}${lock}`, x - 70, y - 52, 160);
  }
}

function key(ui: UI, cx: number, y: number, glyph: string, color: string): void {
  ui.text(glyph, Math.round(cx), y, { font: 'small', align: 'center', color, shadow: true });
}

/** Clockwise wedge covering `frac` of a circle, starting at 12 o'clock (cooldown sweep). */
function pie(ui: UI, cx: number, cy: number, r: number, frac: number, fill: string): void {
  if (frac <= 0) return;
  const ctx = ui.ctx;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - r + 1, cy - r + 1, r * 2 - 2, r * 2 - 2);
  ctx.clip();
  ctx.fillStyle = fill;
  ctx.beginPath();
  const start = -Math.PI / 2 + (1 - Math.min(1, frac)) * Math.PI * 2;
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, r * 1.5, start, Math.PI * 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function ring(ui: UI, cx: number, cy: number, r: number, k: number, color: string): void {
  const ctx = ui.ctx;
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(11,14,31,0.85)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, k)));
  ctx.stroke();
  ctx.restore();
}

function diamond(ui: UI, x: number, y: number, color: string, alpha: number): void {
  ui.rect(x, y - 2, 1, 1, color, alpha);
  ui.rect(x - 1, y - 1, 3, 1, color, alpha);
  ui.rect(x - 2, y, 5, 1, color, alpha);
  ui.rect(x - 1, y + 1, 3, 1, color, alpha);
  ui.rect(x, y + 2, 1, 1, color, alpha);
}

function drawHurt(ui: UI, k: number): void {
  const a = Math.min(0.5, k * 1.2);
  const t = 6;
  ui.rect(0, 0, ui.w, t, '#c42a3c', a);
  ui.rect(0, ui.h - t, ui.w, t, '#c42a3c', a);
  ui.rect(0, t, t, ui.h - t * 2, '#c42a3c', a);
  ui.rect(ui.w - t, t, t, ui.h - t * 2, '#c42a3c', a);
}

function drawVitals(ui: UI, c: Combat): void {
  const st = c.state;
  const x = 6, y = ui.w >= 440 ? ui.h - 36 : 52;
  ui.panel(x, y, 92, 30);
  ui.icon('i_health', x + 4, y + 2, 1);
  ui.bar(x + 22, y + 6, 64, 6, st.player.health, 100, st.player.health < 30 ? '#ff5a5f' : '#a6e07a');
  ui.icon('i_integrity', x + 4, y + 14, 1);
  ui.bar(x + 22, y + 19, 64, 5, st.robot.integrity, st.robot.integrityMax, '#ffb85c');
}
