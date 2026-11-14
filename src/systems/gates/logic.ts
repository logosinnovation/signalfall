// Gate logic (pure, moved from src/systems/combat): who can solve which gate, which visual sequence plays for each ability × gate type, and the
// hazard drain rule. Imports contracts only so Node checks can load it.

import { ABILITIES, GATE_SOLUTIONS, type GateSite, type GateType, type Hazard } from '../../contracts/gameplay';
import type { GameState, Role } from '../../contracts/state';
import { HAZARD_DRAIN, HAZARD_MOD, SCIENTIST_HAZARD_MUL } from './hazards';

/** Visual sequence ids used by performGateSolution. */
export type GateSequence =
  | 'bridge' | 'pontoon' | 'platform' | 'windbreak' | 'fortify'
  | 'zip'
  | 'freeze' | 'cool' | 'calm'
  | 'foam' | 'catalyst' | 'battery'
  | 'blast' | 'topple'
  | 'dismantle' | 'vent' | 'hack' | 'track' | 'breach'
  | 'recon' | 'light' | 'patch' | 'bubble';

/** ability id → gate type → sequence. Covers every pair in GATE_SOLUTIONS plus the other `solves` entries. */
export const GATE_SEQUENCES: Readonly<Record<string, Partial<Record<GateType, GateSequence>>>> = {
  construct: { chasm: 'bridge', water: 'pontoon', hazard: 'platform', storm: 'windbreak' },
  fortify: { storm: 'fortify' },
  tether: { chasm: 'zip', water: 'zip' },
  weather: { water: 'freeze', hazard: 'cool', storm: 'calm' },
  experiment: { chasm: 'foam', rubble: 'catalyst', power: 'battery' },
  demolish: { rubble: 'blast', chasm: 'topple' },
  dismantle: { rubble: 'dismantle' },
  vent_route: { rubble: 'vent' },
  hack: { door: 'hack' },
  track: { door: 'track' },
  breach: { door: 'breach', rubble: 'breach' },
  recon: { dark: 'recon' },
  scanner_light: { dark: 'light' },
  patch: { power: 'patch' },
  shield_bubble: { storm: 'bubble' },
};

export function sequenceFor(abilityId: string, type: GateType): GateSequence | null {
  return GATE_SEQUENCES[abilityId]?.[type] ?? null;
}

function unlocked(abilityId: string, robotLevel: number): boolean {
  const a = ABILITIES.find((x) => x.id === abilityId);
  if (!a) return false;
  return a.owner === 'player' || a.unlockLevel <= robotLevel;
}

/** Every ability of `role` that can open a gate of this type at this robot level (primary table entry first). */
export function solversFor(type: GateType, role: Role, robotLevel: number): string[] {
  const out: string[] = [];
  const primary = GATE_SOLUTIONS[type][role];
  if (primary && unlocked(primary, robotLevel)) out.push(primary);
  for (const a of ABILITIES) {
    if (a.role !== role || !a.solves.includes(type) || out.includes(a.id)) continue;
    if (!sequenceFor(a.id, type)) continue;
    if (unlocked(a.id, robotLevel)) out.push(a.id);
  }
  return out;
}

/**
 * Which ability the player's own kit (own) and the partner's Partner Assist (assist) would use on this gate.
 * Robot abilities need robotLevel >= unlockLevel (the partner's robot is assumed to share the level).
 */
export function canSolve(
  gate: GateSite | GateType,
  role: Role,
  partnerRole: Role,
  robotLevel: number,
): { own?: string; assist?: string } {
  const type = typeof gate === 'string' ? gate : gate.type;
  const own = solversFor(type, role, robotLevel)[0];
  const assist = solversFor(type, partnerRole, robotLevel)[0];
  const r: { own?: string; assist?: string } = {};
  if (own) r.own = own;
  if (assist) r.assist = assist;
  return r;
}

/** Owner of an ability: 'player' skills are done by a person, 'robot' abilities by a robot. */
export function abilityOwner(abilityId: string): 'player' | 'robot' {
  return ABILITIES.find((a) => a.id === abilityId)?.owner ?? 'robot';
}

/**
 * Health drained this tick by a hazard zone: 0 with the matching suit mod; Scientists drain half.
 * Pure — does not write state.
 */
export function hazardDrain(state: GameState, zone: Hazard, dt: number): number {
  if (zone === 'none') return 0;
  const mod = HAZARD_MOD[zone];
  if (state.player.suit.mods.includes(mod)) return 0;
  let rate = HAZARD_DRAIN[zone];
  if (state.player.role === 'scientist') rate *= SCIENTIST_HAZARD_MUL;
  return rate * dt;
}

/** Scrap Construct spends (3; 2 once the robot's Construct is Mastered: `ab_construct_2`). Used in fights and at gates. */
export function constructScrap(state: GameState): number {
  return state.robot.upgrades?.includes('ab_construct_2') ? 2 : 3;
}
