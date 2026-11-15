// Routine Chip rules: who can run which chip, and pressing + teaching one (pay, learn, forget one at 4). Pure.

import type { GameState } from '../../contracts/state';
import { move, species } from '../battle';
import { canAfford, fail, missing, OK, pay, type Result } from '../upgrades/common';
import { unitOf, writeUnit } from '../upgrades/bayrepair';
import { allChips, chip, type ChipDef } from './catalog';

export const MAX_MOVES = 4;

export type ChipStatus = 'ok' | 'known' | 'type' | 'level' | 'parts' | 'unknown';

/** Can this species run this chip at all (type match, or a universal utility routine)? */
export function speciesCanRun(speciesId: string, c: ChipDef): boolean {
  if (c.universal) return true;
  return (species(speciesId).types as readonly string[]).includes(c.type);
}

/** Chips this robot's species can run (any level). */
export function chipsFor(state: GameState, uid: string): ChipDef[] {
  const u = unitOf(state, uid);
  return u ? allChips().filter((c) => speciesCanRun(u.species, c)) : [];
}

/** Why a robot can or cannot be taught a chip right now. */
export function chipStatus(state: GameState, uid: string, chipId: string): ChipStatus {
  const c = chip(chipId);
  const u = unitOf(state, uid);
  if (!c || !u) return 'unknown';
  if (u.moves.includes(c.move)) return 'known';
  if (!speciesCanRun(u.species, c)) return 'type';
  if (u.level < c.level) return 'level';
  if (!canAfford(state, c.cost)) return 'parts';
  return 'ok';
}

export function chipStatusText(state: GameState, uid: string, chipId: string): string {
  const c = chip(chipId);
  switch (chipStatus(state, uid, chipId)) {
    case 'ok': return 'Ready to press.';
    case 'known': return 'Already knows this move.';
    case 'type': return `Only ${c?.type ?? ''} robots can run this routine.`;
    case 'level': return `Needs robot level ${c?.level ?? 0}.`;
    case 'parts': return `Need ${c ? missing(state, c.cost)[0] ?? 'more parts' : 'parts'}.`;
    default: return 'Unknown chip.';
  }
}

/** Which move slots may be overwritten (never the robot's only 0-cost move). */
export function forgettable(moves: readonly string[]): boolean[] {
  const basics = moves.filter((m) => move(m).cost === 0).length;
  return moves.map((m) => move(m).cost > 0 || basics > 1);
}

/**
 * Press the chip and teach it. With 4 moves known, `forget` (0..3) names the move it replaces; it must be
 * forgettable. Pays the cost only on success.
 */
export function teachChip(state: GameState, uid: string, chipId: string, forget = -1): Result {
  const st = chipStatus(state, uid, chipId);
  if (st !== 'ok') return fail(chipStatusText(state, uid, chipId));
  const c = chip(chipId)!;
  const u = unitOf(state, uid)!;
  if (u.moves.length >= MAX_MOVES) {
    if (forget < 0 || forget >= u.moves.length) return fail('Pick a move to forget first.');
    if (!forgettable(u.moves)[forget]) return fail('A robot must keep one move that costs no energy.');
    u.moves[forget] = c.move;
  } else u.moves.push(c.move);
  pay(state, c.cost);
  writeUnit(state, u);
  return OK;
}

