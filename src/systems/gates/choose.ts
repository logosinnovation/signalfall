// Pure gate choices for a party on foot (Node-safe: type-only engine import): who opens a gate, which actor walks
// up to it, and what Construct costs. A planet calls these without the real-time combat controller.

import type { GateSite } from '../../contracts/gameplay';
import type { GameState, Role } from '../../contracts/state';
import type { Actor } from '../../engine';
import { abilityOwner, canSolve } from './logic';

/** The people and robots on foot. Partner actors are optional (Phase 0/1 scenes may not have them). */
export interface GateParty {
  player: Actor;
  robot: Actor;
  partner?: Actor | null;
  partnerRobot?: Actor | null;
}

export interface GateChoice {
  ability: string;
  /** True when the partner's kit opens it (Partner Assist, or the player has no solution of their own). */
  byPartner: boolean;
}

/**
 * Which ability opens `site`, following the planet rules: an explicit ability wins; otherwise the player's own
 * solution unless `assist` is asked for; otherwise the partner's; otherwise the player's own anyway. Null = nobody.
 */
export function pickGateSolution(
  site: GateSite,
  role: Role,
  partnerRole: Role,
  robotLevel: number,
  opts: { assist?: boolean; ability?: string } = {},
): GateChoice | null {
  if (opts.ability) return { ability: opts.ability, byPartner: false };
  const cs = canSolve(site, role, partnerRole, robotLevel);
  if (!opts.assist && cs.own) return { ability: cs.own, byPartner: false };
  if (cs.assist) return { ability: cs.assist, byPartner: true };
  if (cs.own) return { ability: cs.own, byPartner: false };
  return null;
}

/** The actor that performs `ability`: a robot ability is done by a robot, a skill by a person. */
export function gateDoer(party: GateParty, ability: string, byPartner: boolean): Actor {
  const robotJob = abilityOwner(ability) === 'robot';
  if (byPartner) return robotJob ? party.partnerRobot ?? party.robot : party.partner ?? party.player;
  return robotJob ? party.robot : party.player;
}

/**
 * Spend `cost` scrap on a Construct at a gate. With too little scrap it still builds ("built from salvage"), so a
 * gate never soft-locks. Returns the toast text for the caller to show.
 */
export function payGateScrap(state: GameState, cost: number): { paid: boolean; text: string } {
  if (state.ship.scrap >= cost) {
    state.ship.scrap -= cost;
    return { paid: true, text: `Construct: −${cost} scrap` };
  }
  return { paid: false, text: 'Low on scrap: built from salvage' };
}
