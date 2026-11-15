// Robot Bay repairs for ANY robot (lead or crew), in engagement integrity (a % of the robot's battle max).
// The lead's field integrity is mapped by ratio through unitFromLead/writeLead, crew through unitFromCrew/writeCrew,
// so the two integrity scales never mix. Repairs use planet goods kept aboard. A night in the bunk repairs everyone free.

import type { RobotUnit } from '../../contracts/battle';
import type { GameState } from '../../contracts/state';
import { LEAD_UID, statsOf, unitFromCrew, unitFromLead, writeCrew, writeLead } from '../battle';
import { fail, have, itemName, OK, type Result } from './common';

export interface BayRepairDef {
  item: string;
  /** Fraction of the robot's max integrity restored per item. */
  pct: number;
}

/** Planet goods the bay turns into repairs (biogel best, samples least). */
export const BAY_REPAIRS: readonly BayRepairDef[] = [
  { item: 'biogel', pct: 0.4 },
  { item: 'alloy', pct: 0.2 },
  { item: 'sample', pct: 0.1 },
];

export function bayRepairDef(item: string): BayRepairDef | undefined {
  return BAY_REPAIRS.find((r) => r.item === item);
}

/** The robot as a battle unit (lead = 'lead', else a crew id); null if unknown. */
export function unitOf(state: GameState, uid: string): RobotUnit | null {
  if (uid === LEAD_UID) return unitFromLead(state);
  const c = state.ship.crew.find((x) => x.id === uid);
  return c ? unitFromCrew(c) : null;
}

/** Write a unit from unitOf back into the save. */
export function writeUnit(state: GameState, u: RobotUnit): void {
  if (u.uid === LEAD_UID) writeLead(state, u);
  else {
    const c = state.ship.crew.find((x) => x.id === u.uid);
    if (c) writeCrew(c, u);
  }
}

/** Current and max engagement integrity. */
export function integrityOf(state: GameState, uid: string): { cur: number; max: number } {
  const u = unitOf(state, uid);
  if (!u) return { cur: 0, max: 1 };
  return { cur: Math.max(0, u.integrity), max: Math.max(1, statsOf(u).integrity) };
}

/** Integrity restored by one item for this robot (at least 1). */
export function repairAmount(state: GameState, uid: string, item: string): number {
  const d = bayRepairDef(item);
  const { max } = integrityOf(state, uid);
  return d ? Math.max(1, Math.ceil(max * d.pct)) : 0;
}

/** Use one item on one robot. Clears its status too (the cradle flushes it). */
export function repairUnit(state: GameState, uid: string, item: string): Result {
  const d = bayRepairDef(item);
  if (!d) return fail('That does not repair robots.');
  const u = unitOf(state, uid);
  if (!u) return fail('Unknown robot.');
  const max = statsOf(u).integrity;
  if (u.integrity >= max && !u.status) return fail('Integrity is already full.');
  if (have(state, item) < 1) return fail(`Need 1 ${itemName(item)}.`);
  state.inventory[item] = have(state, item) - 1;
  u.integrity = Math.min(max, u.integrity + Math.max(1, Math.ceil(max * d.pct)));
  u.status = null;
  writeUnit(state, u);
  return OK;
}

/** Fewest items to fill one robot from what is in storage (biggest first, then the smallest that fits). */
export function repairPlanFor(state: GameState, uid: string): { items: Record<string, number>; reaches: number; count: number } {
  const { cur, max } = integrityOf(state, uid);
  const left: Record<string, number> = Object.fromEntries(BAY_REPAIRS.map((r) => [r.item, have(state, r.item)]));
  const items: Record<string, number> = {};
  let hp = cur;
  let count = 0;
  while (hp < max) {
    const need = max - hp;
    const avail = BAY_REPAIRS.filter((r) => (left[r.item] ?? 0) > 0);
    if (!avail.length) break;
    const amt = (r: BayRepairDef) => Math.max(1, Math.ceil(max * r.pct));
    // smallest item that still covers the gap, else the biggest one
    const fits = avail.filter((r) => amt(r) >= need).sort((a, b) => amt(a) - amt(b));
    const pick = fits[0] ?? avail.sort((a, b) => amt(b) - amt(a))[0]!;
    left[pick.item]!--;
    items[pick.item] = (items[pick.item] ?? 0) + 1;
    hp = Math.min(max, hp + amt(pick));
    count++;
  }
  return { items, reaches: hp, count };
}

/** Fill one robot with the plan above. */
export function repairUnitFull(state: GameState, uid: string): Result {
  const { cur, max } = integrityOf(state, uid);
  if (cur >= max) return fail('Integrity is already full.');
  const p = repairPlanFor(state, uid);
  if (!p.count) return fail('Need Biogel, Alloy Plates or Samples.');
  for (const [item, n] of Object.entries(p.items)) for (let i = 0; i < n; i++) repairUnit(state, uid, item);
  return OK;
}

/** Every robot aboard: lead first, then the crew (uids). */
export function robotUids(state: GameState): string[] {
  return [LEAD_UID, ...state.ship.crew.map((c) => c.id)];
}
