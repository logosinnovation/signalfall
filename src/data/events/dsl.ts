// Tiny builders so event files stay readable. Pure; no side effects.

import type { EventChoice, EventDef, EventOutcome, EventRequirement, SectorId } from '../../contracts/gameplay';
import type { Role, ShipSystemId } from '../../contracts/state';

export type OutcomeExtras = Omit<EventOutcome, 'text'>;

/** Outcome: o('Text.', { scrap: 10, hull: -2 }) */
export function o(text: string, extras: OutcomeExtras = {}): EventOutcome {
  return { text, ...extras };
}

/** Plain choice, optionally gated. */
export function ch(text: string, outcome: EventOutcome, require?: EventRequirement): EventChoice {
  const c: EventChoice = { text, outcome };
  if (require) c.require = require;
  return c;
}

/** Weighted random choice: rnd('Text', [3, o(...)], [1, o(...)]) (use withReq for a gate). */
export function rnd(text: string, ...outs: [number, EventOutcome][]): EventChoice {
  return { text, random: outs.map(([weight, outcome]) => ({ weight, outcome })) };
}

/** Add a requirement to a choice built with rnd(). */
export function gate(c: EventChoice, require: EventRequirement): EventChoice {
  return { ...c, require };
}

export const ENG: EventRequirement = { role: 'engineer' };
export const SCO: EventRequirement = { role: 'scout' };
export const SCI: EventRequirement = { role: 'scientist' };
export const MIL: EventRequirement = { role: 'military' };
export const role = (r: Role): EventRequirement => ({ role: r });
export const item = (id: string, itemCount = 1): EventRequirement => ({ item: id, itemCount });
export const crew = (n: number): EventRequirement => ({ crew: n });
export const sys = (id: ShipSystemId, level: number): EventRequirement => ({ system: { id, level } });
export const scrap = (n: number): EventRequirement => ({ scrap: n });
export const fuel = (n: number): EventRequirement => ({ fuel: n });

/** Event: ev(id, title, text, sectors, weight, tags, choices) */
export function ev(
  id: string, title: string, text: string, sectors: SectorId[], weight: number, tags: string[], choices: EventChoice[],
): EventDef {
  return { id, title, text, choices, weight, sectors, tags };
}

/** Chain-only event (weight 0, tag 'chain'): reached through an outcome's `next`. */
export function link(
  id: string, title: string, text: string, sectors: SectorId[], tags: string[], choices: EventChoice[],
): EventDef {
  return { id, title, text, choices, weight: 0, sectors, tags: ['chain', ...tags] };
}
