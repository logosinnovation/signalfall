// Scripted boss patterns (Lighthouse Guardians, Warden phases). Readable on purpose: the player can learn the beat.
//  - opener: used on the boss's first action;
//  - big: the charged signature, started on every `every`-th action (so it fires the action after: a telegraph);
//  - guard: a shield/mend used once (guardMax) when integrity drops below guardBelow.
// Off-beat the normal AI picks among the other moves.
import { usableMoves } from './ai';
import type { BattleState, Fighter } from './types';

export interface BossScript {
  big: string;
  every: number;
  guard?: string;
  guardBelow?: number;
  guardMax?: number;
  opener?: string;
}

export const BOSS_SCRIPTS: Readonly<Record<string, BossScript>> = {
  lh_morrowlamp: { big: 'fathom_beam', every: 3, guard: 'brine_veil', guardBelow: 0.45, guardMax: 1 },
  lh_stillbell: { big: 'glacier_knell', every: 3, opener: 'stillness', guard: 'stillness', guardBelow: 0.35, guardMax: 1 },
  lh_cinderwake: { big: 'eruption_knell', every: 3, guard: 'vent_mend', guardBelow: 0.35, guardMax: 1 },
  lh_briarlight: { big: 'bloom_flare', every: 3, guard: 'root_mend', guardBelow: 0.4, guardMax: 1 },
  lh_ashglass: { big: 'sun_lens', every: 3, guard: 'silt_veil', guardBelow: 0.5, guardMax: 1 },
  warden_lattice: { big: 'choir_dirge', every: 3, opener: 'hush_wave' },
  warden_unfolded: { big: 'last_light', every: 3, opener: 'unfolding' },
  warden_heart: { big: 'last_light', every: 3, guard: 'choir_dirge', guardBelow: 0.3, guardMax: 1 },
};

/** Moves the free AI must not pick for this fighter (the scripted ones). */
export function scriptedOnly(f: Fighter): string[] {
  const sc = BOSS_SCRIPTS[f.unit.species];
  return sc ? [sc.big, ...(sc.guard ? [sc.guard] : []), ...(sc.opener ? [sc.opener] : [])] : [];
}

/** The scripted move for this action, or null to let the AI choose. Advances the fighter's beat counter. */
export function scriptedMove(_s: BattleState, f: Fighter): string | null {
  const sc = BOSS_SCRIPTS[f.unit.species];
  if (!sc) return null;
  if (f.charging) return f.charging;
  const n = (f.scriptTurn ?? 0) + 1;
  f.scriptTurn = n;
  const usable = usableMoves(f);
  const can = (m: string | undefined): m is string => !!m && f.unit.moves.includes(m) && usable.includes(m);
  const hp = f.unit.integrity / f.maxIntegrity;
  if (n === 1 && can(sc.opener)) return sc.opener;
  if (can(sc.guard) && (f.guardUses ?? 0) < (sc.guardMax ?? 1) && hp < (sc.guardBelow ?? 0) && f.shieldTurns === 0) {
    f.guardUses = (f.guardUses ?? 0) + 1;
    return sc.guard;
  }
  if (n % sc.every === 0 && can(sc.big)) return sc.big;
  return null;
}
