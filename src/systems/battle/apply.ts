// Applying engagements to the save: squad units, write-back, results, and "Signal lost".
import type { EngagementResult, RobotUnit } from '../../contracts/battle';
import type { GameState } from '../../contracts/state';
import { species } from './data';
import { engagementResult } from './engine';
import { freeRobotId } from './robot_ids';
import { energyMaxOf, statsOf } from './stats';
import type { BattleState } from './types';
import { LEAD_UID, crewFromUnit, unitFromCrew, unitFromLead, writeCrew, writeLead } from './units';

export const SQUAD_MAX = 3;
/** Free repair floor after Signal lost (fraction of max integrity). */
export const SIGNAL_LOST_FLOOR = 0.5;
export const SIGNAL_LOST_SCRAP = 0.1;

/** The squad as units: lead first, then up to 2 crew from state.squad (unknown ids skipped). */
export function squadUnits(state: GameState): RobotUnit[] {
  const out = [unitFromLead(state)];
  for (const id of state.squad ?? []) {
    const c = state.ship.crew.find((x) => x.id === id);
    if (c && out.length < SQUAD_MAX) out.push(unitFromCrew(c));
  }
  return out;
}

/** Writes a finished engagement into the save: squad units, items used, salvage, rebooted crew, Signal Index, stats. */
export function applyEngagement(state: GameState, s: BattleState, opts: { worldIndex?: number } = {}): EngagementResult {
  const training = s.setup.kind === 'training';
  for (const f of s.player) {
    const u = f.unit;
    u.energy = energyMaxOf(u); // energy refills after every engagement
    if (u.uid === LEAD_UID) {
      if (training) restoreFrom(u, unitFromLead(state));
      writeLead(state, u);
    } else {
      const c = state.ship.crew.find((x) => x.id === u.uid);
      if (!c) continue;
      if (training) restoreFrom(u, unitFromCrew(c));
      writeCrew(c, u);
    }
  }
  // Training Sim: XP is kept; integrity, status, items, salvage, rebooted crew and the Signal Index are not touched.
  if (training) return engagementResult(s);
  for (const [id, n] of Object.entries(s.itemsUsed)) state.inventory[id] = Math.max(0, (state.inventory[id] ?? 0) - n);
  for (const [id, n] of Object.entries(s.salvaged)) state.inventory[id] = (state.inventory[id] ?? 0) + n;
  if (s.outcome === 'win' && s.setup.rewards) {
    state.ship.scrap += s.setup.rewards.scrap ?? 0;
    for (const [id, n] of Object.entries(s.setup.rewards.items ?? {})) state.inventory[id] = (state.inventory[id] ?? 0) + n;
  }
  for (const u of s.rebooted) {
    // seeded fights replay exactly, so the same pack fought twice hands out the same id twice
    u.uid = freeRobotId(state, u.uid);
    if (opts.worldIndex !== undefined) u.rebootedOn = opts.worldIndex;
    state.ship.crew.push(crewFromUnit(u));
    if (state.squad.length < SQUAD_MAX - 1) state.squad.push(u.uid);
    if (!state.index.rebooted.includes(u.species)) state.index.rebooted.push(u.species);
    state.stats.robotsRebooted++;
  }
  for (const id of s.seen) if (!state.index.seen.includes(id)) state.index.seen.push(id);
  const downed = s.enemy.filter((f) => f.unit.integrity <= 0).length - s.rebooted.length;
  if (downed > 0) {
    state.stats.enemiesDisabled += downed;
    state.stats.robotsSalvaged += s.enemy.filter((f) => f.unit.integrity <= 0 && species(f.unit.species).origin === 'hushed').length - s.rebooted.length;
  }
  return engagementResult(s);
}

/**
 * Signal lost: the squad (or you) went down. CORA recovers you; you wake in your bunk at full health, robots come back
 * at the free floor (50% integrity, statuses cleared), and 10% of scrap is lost. The scene change is the caller's job.
 */
export function applySignalLost(state: GameState): { scrapLost: number } {
  state.player.health = 100;
  const lead = unitFromLead(state);
  lead.integrity = Math.max(lead.integrity, Math.ceil(statsOf(lead).integrity * SIGNAL_LOST_FLOOR));
  lead.status = null;
  lead.energy = energyMaxOf(lead);
  writeLead(state, lead);
  for (const c of state.ship.crew) {
    const u = unitFromCrew(c);
    u.integrity = Math.max(u.integrity, Math.ceil(statsOf(u).integrity * SIGNAL_LOST_FLOOR));
    u.status = null;
    writeCrew(c, u);
  }
  const scrapLost = Math.floor(state.ship.scrap * SIGNAL_LOST_SCRAP);
  state.ship.scrap -= scrapLost;
  return { scrapLost };
}

/** Training Sim: the unit gets back its pre-sim integrity ratio (at its possibly new level) and status. */
function restoreFrom(u: RobotUnit, before: RobotUnit): void {
  const ratio = before.integrity / Math.max(1, statsOf(before).integrity);
  u.integrity = Math.max(1, Math.min(statsOf(u).integrity, Math.round(statsOf(u).integrity * ratio)));
  u.status = before.status;
}

/** Full repair of a unit (Robot Bay, sleep). */
export function restoreUnit(u: RobotUnit): void {
  u.integrity = statsOf(u).integrity;
  u.energy = energyMaxOf(u);
  u.status = null;
}
