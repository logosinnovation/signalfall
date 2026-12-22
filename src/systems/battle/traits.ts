// Traits (passives) and the type chart helper. Trait effects are applied by the engine (engine/*.ts).
import { BATTLE_TYPES, TYPE_STRONG, type BattleType, type TraitDef } from '../../contracts/battle';

export const TRAITS: readonly TraitDef[] = [
  // companions
  { id: 'resourceful', name: 'Resourceful', desc: 'Repair items and repair moves restore 25% more.' },
  { id: 'keen_optics', name: 'Keen Optics', desc: 'Direct hits land twice as often.' },
  { id: 'analyst', name: 'Analyst', desc: 'Status effects from its moves land 30% more often.' },
  { id: 'heavy_frame', name: 'Heavy Frame', desc: 'Physical damage taken is reduced by 15%.' },
  // hushed / mechanical
  { id: 'grounded', name: 'Grounded', desc: 'Ion moves have no effect.' },
  { id: 'plated', name: 'Plated', desc: 'Physical damage taken is reduced by 15%.' },
  { id: 'heat_sink', name: 'Heat Sink', desc: 'Thermal damage taken is halved; cannot Overheat.' },
  { id: 'frost_hull', name: 'Frost Hull', desc: 'Cannot be Frozen.' },
  { id: 'static_skin', name: 'Static Skin', desc: 'Physical attackers may be Shorted (20%).' },
  { id: 'swarm_mind', name: 'Swarm Mind', desc: 'Multi-hit moves strike one extra time.' },
  { id: 'sturdy', name: 'Sturdy', desc: 'From full integrity, a single hit leaves it at 1.' },
  { id: 'capacitor_bank', name: 'Capacitor Bank', desc: 'Regains 10 extra energy each turn.' },
  { id: 'hush_shroud', name: 'Hush Shroud', desc: 'Signal damage taken is halved.' },
  { id: 'ancient_core', name: 'Ancient Core', desc: 'Stat drops from enemy moves are ignored.' },
  // wildlife
  { id: 'regrowth', name: 'Regrowth', desc: 'Restores 1/16 of its integrity each turn.' },
  { id: 'predator', name: 'Predator', desc: 'Deals 20% more damage to targets below half integrity.' },
  { id: 'skyborne', name: 'Skyborne', desc: 'Evasion +1 at the start of an engagement.' },
  // raider
  { id: 'scrap_fed', name: 'Scrap-fed', desc: 'Drops extra salvage when defeated.' },
  { id: 'overclocked', name: 'Overclocked', desc: 'Speed +1 at the start of an engagement.' },
  // mutation lines
  { id: 'caustic_hide', name: 'Caustic Hide', desc: 'Physical attackers may be Corroded (20%).' },
  { id: 'tide_skin', name: 'Tide Skin', desc: 'Cryo damage taken is halved.' },
  { id: 'burrower', name: 'Burrower', desc: 'Kinetic damage taken is reduced by 25%.' },
  { id: 'choir_link', name: 'Choir Link', desc: 'Its Signal moves hit 20% harder.' },
  // bosses and boarders
  { id: 'beacon_core', name: 'Beacon Core', desc: 'A Lighthouse heart: cannot be Frozen or Shorted.' },
  { id: 'void_adapted', name: 'Void-adapted', desc: 'Restores 1/16 of its integrity each turn; cannot Overheat.' },
];

const TRAIT_MAP = new Map(TRAITS.map((t) => [t.id, t]));
export function traitDef(id: string): TraitDef | undefined {
  return TRAIT_MAP.get(id);
}

/** Type multiplier of one attack type against one defender type (2, 0.5 or 1). */
export function typeVs(att: BattleType, def: BattleType): number {
  if (TYPE_STRONG[att].includes(def)) return 2;
  if (TYPE_STRONG[def].includes(att)) return 0.5;
  return 1;
}

/** Full effectiveness against a defender (types multiply; traits may grant immunity). */
export function effectiveness(att: BattleType, defTypes: readonly BattleType[], defTraits: readonly string[] = []): number {
  if (att === 'ion' && defTraits.includes('grounded')) return 0;
  let m = 1;
  for (const d of defTypes) m *= typeVs(att, d);
  return m;
}

/** Traits that soften one attack type (trait id → type, damage multiplier). */
const SOFTENS: Readonly<Record<string, readonly [BattleType, number]>> = {
  heat_sink: ['thermal', 0.5],
  hush_shroud: ['signal', 0.5],
  tide_skin: ['cryo', 0.5],
  burrower: ['kinetic', 0.75],
};

/** What an attack type really does to this defender: the type chart times the traits that soften that type. */
export function netEffectiveness(att: BattleType, defTypes: readonly BattleType[], defTraits: readonly string[]): number {
  let m = effectiveness(att, defTypes, defTraits);
  for (const t of defTraits) if (SOFTENS[t]?.[0] === att) m *= SOFTENS[t]![1];
  return m;
}

/** Types that hit this defender for more than ×1 (its weakness, for Scan/Expose). Always pass the traits: they grant immunity. */
export function weaknessesOf(defTypes: readonly BattleType[], defTraits: readonly string[] = []): BattleType[] {
  return BATTLE_TYPES.filter((t) => netEffectiveness(t, defTypes, defTraits) > 1);
}
