// Routine Chip catalog: a curated set of shared (non-signature) moves per type, pressed at the Fabricator.
// Tier from the move's strength sets the cost and the robot level needed. A few utility chips are universal.

import type { BattleType } from '../../contracts/battle';
import { hasMove, move } from '../battle';
import type { Cost } from '../upgrades/common';

export type ChipTier = 1 | 2 | 3;

export interface ChipDef {
  /** Chip id = 'chip_' + move id. */
  id: string;
  move: string;
  type: BattleType;
  tier: ChipTier;
  /** Any robot can run it (simple utility routines), not only robots of the move's type. */
  universal?: boolean;
  cost: Cost;
  /** Robot level needed to run it. */
  level: number;
}

/** Curated per type: a light hit, a mid hit, a heavy hit, and utility. Never signatures, never 0-cost basics. */
const PICKS: Readonly<Record<BattleType, readonly string[]>> = {
  kinetic: ['feint', 'grind_claw', 'plate_ram', 'shockwave', 'torque_slam', 'reinforce', 'battle_stance'],
  thermal: ['flare_shot', 'acid_spit', 'vent_flare', 'afterburn', 'thermal_lance', 'acid_mist'],
  cryo: ['freeze_ray', 'frost_glide', 'hoarfrost_bite', 'flash_freeze', 'coolant_shell', 'crystal_lattice'],
  ion: ['ion_dart', 'coil_snap', 'magnet_pull', 'ion_lance', 'overclock', 'static_buzz'],
  signal: ['jam_burst', 'survey_pulse', 'crystal_chime', 'harmonic_lance', 'weak_point', 'chaff_cloud'],
};

/** Utility routines any chassis can run. */
const UNIVERSAL = new Set(['reinforce', 'smoke_screen', 'weak_point']);

/** Main component pressed into a chip of each type. */
export const CHIP_COMPONENT: Readonly<Record<BattleType, string>> = {
  kinetic: 'servo', thermal: 'coolant', cryo: 'lens', ion: 'capacitor', signal: 'antenna',
};

export const TIER_LEVEL: Readonly<Record<ChipTier, number>> = { 1: 5, 2: 12, 3: 22 };
const TIER_SCRAP: Readonly<Record<ChipTier, number>> = { 1: 20, 2: 35, 3: 60 };

export function chipTier(power: number): ChipTier {
  return power >= 70 ? 3 : power >= 55 ? 2 : 1;
}

function chipCost(type: BattleType, tier: ChipTier): Cost {
  const items: Record<string, number> = { [CHIP_COMPONENT[type]]: tier === 1 ? 1 : 2 };
  if (tier === 3) items.logic = 1;
  return { scrap: TIER_SCRAP[tier], items };
}

function build(): ChipDef[] {
  const out: ChipDef[] = [];
  const all = new Set<string>();
  for (const ids of Object.values(PICKS)) for (const id of ids) all.add(id);
  for (const id of UNIVERSAL) all.add(id);
  for (const id of all) {
    if (!hasMove(id)) continue;
    const m = move(id);
    if (m.signature || m.cost === 0) continue;
    const tier = chipTier(m.power);
    out.push({ id: `chip_${id}`, move: id, type: m.type, tier, universal: UNIVERSAL.has(id) || undefined, cost: chipCost(m.type, tier), level: TIER_LEVEL[tier] });
  }
  const order = ['kinetic', 'thermal', 'cryo', 'ion', 'signal'];
  return out.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type) || a.tier - b.tier || move(a.move).power - move(b.move).power || a.move.localeCompare(b.move));
}

let cache: ChipDef[] | null = null;

/** Every Routine Chip, by type then tier. */
export function allChips(): readonly ChipDef[] {
  return (cache ??= build());
}

export function chip(id: string): ChipDef | undefined {
  return allChips().find((c) => c.id === id || c.move === id);
}
