// Mutated species generator (docs/BATTLES.md "Mutations"): base chassis × mutation line × tier 1..4.
// Deterministic: a fixed iteration order (tier, then line, then chassis) gives stable Signal Index numbers after the
// 16 base species, and a fixed seed (MUTATION_SEED) drives the per-species palette jitter and part choice.
// Hushed chassis keep origin 'hushed' (rebootable, rate falling by tier); wildlife keep 'wildlife' (not rebootable).
import type { BattleType, SpeciesDef, Stats } from '../../contracts/battle';
import type { SectorId } from '../../contracts/gameplay';
import { CHASSIS, type Chassis } from './mutation_chassis';
import { MUTATION_LINES, type MutationLine } from './mutation_lines';
import { loreFor } from './mutation_lore';
import { hashSeed, makeRng, rint } from './rng';
import { BASE_SPECIES } from './species_base';

export const MUTATION_SEED = 0x5f1a11;
/** Base-stat points added on top of the chassis total by tier (spread evenly over the six stats). */
export const TIER_BONUS: readonly number[] = [0, 10, 20, 28, 36];
/** Reboot rate multiplier by tier (older mutations resist the reboot more). */
export const TIER_REBOOT: readonly number[] = [1, 0.8, 0.62, 0.46, 0.32];
/** Sectors a tier lives in (sector 0 keeps the base forms only). */
export const TIER_SECTORS: Readonly<Record<number, SectorId[]>> = { 1: [1, 2], 2: [2, 3], 3: [3, 4], 4: [4] };
/** Level a mutant learns its line move / tier 1-2 signature / tier 3-4 signature. */
const LINE_LEVELS = [5, 14, 30] as const;
const MAX_NAME = 14;
const STAT_KEYS: readonly (keyof Stats)[] = ['integrity', 'attack', 'defense', 'tech', 'shielding', 'speed'];

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function mutantId(chassis: string, line: string, tier: number): string {
  return `${chassis}_${line}_${tier}`;
}

function mutantName(c: Chassis, l: MutationLine, tier: number): string {
  const a = l.roots[tier - 1]!;
  const b = c.roots[tier - 1]!;
  // Merge a doubled joint letter ('Squall' + 'legion' → 'Squallegion').
  const n = a.slice(-1).toLowerCase() === b.charAt(0) ? `${a}${b.slice(1)}` : `${a}${b}`;
  return cap(n.length > MAX_NAME ? n.slice(0, MAX_NAME) : n);
}

function mutantTypes(base: SpeciesDef, l: MutationLine): SpeciesDef['types'] {
  if (!l.type) return [...base.types] as SpeciesDef['types'];
  const t: BattleType[] = [l.type];
  for (const x of base.types) if (!t.includes(x) && t.length < 2) t.push(x);
  return t as SpeciesDef['types'];
}

function mutantStats(base: Stats, l: MutationLine, tier: number): Stats {
  const per = TIER_BONUS[tier]! / STAT_KEYS.length;
  const out = { ...base };
  for (const k of STAT_KEYS) out[k] = Math.max(15, Math.round(base[k] + (l.shift[k] ?? 0) + per));
  return out;
}

/** Parts for the look: line preference rotated per chassis, 1..3 by tier and chassis size; 'shell' only with coral. */
function mutantParts(c: Chassis, l: MutationLine, tier: number, seed: number): string[] {
  const want = Math.max(1, Math.min(3, [1, 2, 2, 3][tier - 1]! - (c.size === 0 ? 1 : 0)));
  const r = makeRng(seed);
  const off = rint(r, 0, l.parts.length - 1);
  const rot = l.parts.map((_, i) => l.parts[(i + off) % l.parts.length]!);
  const parts: string[] = [];
  for (const p of rot) {
    if (parts.length >= want) break;
    if (p === 'shell' && parts.some((x) => x !== 'coral_growth')) continue;
    if (parts.includes('shell') && p !== 'coral_growth') continue;
    parts.push(p);
  }
  return parts;
}

function mutantLearnset(base: SpeciesDef, l: MutationLine, tier: number): SpeciesDef['learnset'] {
  const add = [
    { level: LINE_LEVELS[0], move: l.moves[0] },
    { level: LINE_LEVELS[1], move: l.moves[1] },
    ...(tier >= 3 ? [{ level: LINE_LEVELS[2], move: l.moves[2] }] : []),
  ];
  const own = new Set(add.map((a) => a.move));
  const keep = base.learnset.filter((x) => !own.has(x.move));
  return [...keep, ...add].sort((a, b) => a.level - b.level);
}

function mutant(c: Chassis, l: MutationLine, tier: number, index: number): SpeciesDef {
  const base = BASE_SPECIES.find((s) => s.id === c.id)!;
  const seed = hashSeed(MUTATION_SEED, c.id, l.id, tier);
  const r = makeRng(seed);
  const hue = Math.round(l.hue + rint(r, -6, 6));
  const sat = Math.round((l.sat + rint(r, -5, 5) / 100) * 100) / 100;
  const bright = Math.round(((l.bright ?? 1) - (tier - 1) * 0.02) * 100) / 100;
  const traits = [l.trait];
  if (base.traits[0] && base.traits[0] !== l.trait) traits.push(base.traits[0]);
  const sectors = l.quietOnly ? [4 as SectorId] : TIER_SECTORS[tier]!;
  const salvage = { ...base.salvage };
  if (tier >= 3) {
    const k = Object.keys(salvage)[0] ?? 'servo';
    salvage[k] = (salvage[k] ?? 0) + 1;
  }
  return {
    id: mutantId(c.id, l.id, tier), index, name: mutantName(c, l, tier), base: c.id, tier: tier as SpeciesDef['tier'],
    types: mutantTypes(base, l), baseStats: mutantStats(base.baseStats, l, tier), traits,
    learnset: mutantLearnset(base, l, tier),
    sprite: { base: c.sprite, hue, sat, bright, parts: mutantParts(c, l, tier, seed), ...(c.wildlife ? {} : { hushed: true }) },
    rebootable: !c.wildlife, origin: c.wildlife ? 'wildlife' : 'hushed',
    biomes: [...new Set([...l.biomes, ...c.biomes])], sectors: [...(c.sectors ?? sectors)],
    lore: loreFor(l.id, tier, c.noun), salvage,
    xpYield: Math.round(base.xpYield * (1 + 0.12 * tier)),
    rebootRate: c.wildlife ? base.rebootRate : Math.max(8, Math.round(base.rebootRate * TIER_REBOOT[tier]!)),
  };
}

function build(start: number): SpeciesDef[] {
  const out: SpeciesDef[] = [];
  for (let tier = 1; tier <= 4; tier++) {
    for (const l of MUTATION_LINES) {
      if (l.tiers && !l.tiers.includes(tier)) continue;
      for (const c of CHASSIS) {
        if (tier < c.minTier) continue;
        out.push(mutant(c, l, tier, start + out.length));
      }
    }
  }
  return out;
}

/** First Signal Index number after the base forms. */
export const MUTANT_INDEX_START = Math.max(...BASE_SPECIES.map((s) => s.index)) + 1;
export const MUTANT_SPECIES: readonly SpeciesDef[] = build(MUTANT_INDEX_START);
