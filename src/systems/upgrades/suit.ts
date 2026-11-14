// Suit mods (SUIT_MODS, ids in state.player.suit.mods) and suit paint (state.player.suit.color, cosmetic).

import { SUIT_MODS, type SuitModDef } from '../../contracts/gameplay';
import { ROLE_COLOR, type GameState } from '../../contracts/state';
import { canAfford, fail, missing, OK, pay, type Result } from './common';

export function suitModStatus(state: GameState, m: SuitModDef): 'owned' | 'available' | 'unaffordable' | 'no_suit' {
  if (state.player.suit.mods.includes(m.id)) return 'owned';
  if (!state.player.suit.issued) return 'no_suit';
  return canAfford(state, m.cost) ? 'available' : 'unaffordable';
}

export function buySuitMod(state: GameState, id: string): Result {
  const m = SUIT_MODS.find((x) => x.id === id);
  if (!m) return fail('Unknown mod.');
  const st = suitModStatus(state, m);
  if (st === 'owned') return fail('Already fitted.');
  if (st === 'no_suit') return fail('No suit issued yet.');
  if (st === 'unaffordable') return fail(`Need ${missing(state, m.cost)[0]}.`);
  pay(state, m.cost);
  state.player.suit.mods.push(m.id);
  return OK;
}

/** Damage multiplier from suit mods (Armor Weave: 0.8). */
export function suitDamageMul(state: GameState): number {
  return state.player.suit.mods.includes('armor') ? 0.8 : 1;
}

export interface PaintDef {
  id: string;
  name: string;
  color: string;
}

export const PAINT_COST = 5;

export const SUIT_PAINTS: readonly PaintDef[] = [
  { id: 'engineer', name: 'Engineer Orange', color: ROLE_COLOR.engineer },
  { id: 'scout', name: 'Scout Violet', color: ROLE_COLOR.scout },
  { id: 'scientist', name: 'Scientist Cyan', color: ROLE_COLOR.scientist },
  { id: 'military', name: 'Contractor Olive', color: ROLE_COLOR.military },
  { id: 'signal', name: 'Signal Red', color: '#e8484f' },
  { id: 'nova', name: 'Nova White', color: '#dfe5ef' },
  { id: 'midnight', name: 'Midnight Navy', color: '#2b3a7a' },
  { id: 'sunflower', name: 'Sunflower', color: '#f2c230' },
  { id: 'meadow', name: 'Meadow Green', color: '#4fb35a' },
  { id: 'rose', name: 'Halcyon Rose', color: '#f07aa8' },
  { id: 'graphite', name: 'Graphite', color: '#4a4f5e' },
  { id: 'teal', name: 'Cruiser Teal', color: '#2a9d9a' },
];

/** Paint is free for your own role colour, otherwise PAINT_COST scrap. */
export function paintCost(state: GameState, p: PaintDef): number {
  const role = state.player.role;
  return role && ROLE_COLOR[role].toLowerCase() === p.color.toLowerCase() ? 0 : PAINT_COST;
}

export function applyPaint(state: GameState, id: string): Result {
  const p = SUIT_PAINTS.find((x) => x.id === id);
  if (!p) return fail('Unknown paint.');
  if (state.player.suit.color.toLowerCase() === p.color.toLowerCase()) return fail('Already wearing it.');
  const c = paintCost(state, p);
  if (state.ship.scrap < c) return fail(`Need ${c} scrap.`);
  pay(state, { scrap: c, items: {} });
  state.player.suit.color = p.color;
  return OK;
}
