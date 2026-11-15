// Finale state glue: persisted progress (state.ext['finale.*'] + reserved flags), the canonical dev/test state
// for Cantor's Deep, and the gate picks (chosen at runtime with canSolve so every role + partner pair works).

import { GATE_TYPES, type GateType } from '../../contracts/gameplay';
import { PARTNER_ROLE, ROLES, type Role } from '../../contracts/state';
import { canSolve } from '../../systems/gates';
import { WORLD } from '../../systems/galaxy';
import { applyChapter, emitChange, gs, isFlag, setFlag } from '../../game';

export const CANTOR = WORLD.CANTOR as number;

/**
 * Progress through the finale: 0 landing, 1 outer lattice quiet, 2 gate one, 3 gate two (core open: the Warden
 * checkpoint; Signal lost there resumes at the core), 4 Warden beaten and heard (the choice).
 */
export type FinaleStage = 0 | 1 | 2 | 3 | 4;
const K_STAGE = 'finale.stage';
const K_GATES = 'finale.gates';

export function finaleStage(): FinaleStage {
  const v = gs().ext[K_STAGE];
  return (typeof v === 'number' && v >= 0 && v <= 4 ? v : 0) as FinaleStage;
}
export function setFinaleStage(n: FinaleStage): void {
  if (n > finaleStage()) gs().ext[K_STAGE] = n;
}
/** Solved gate id -> ability id. */
export function solvedGates(): Record<string, string> {
  const v = gs().ext[K_GATES];
  if (v && typeof v === 'object') return v as Record<string, string>;
  const o: Record<string, string> = {};
  gs().ext[K_GATES] = o;
  return o;
}
export function resetFinaleProgress(): void {
  delete gs().ext[K_STAGE];
  delete gs().ext[K_GATES];
  // the lattice packs (lattice.ts) and the Warden checkpoint (warden.ts)
  for (const k of ['finale.lattice', 'finale.landings', 'finale.wardenTries', 'finale.wardenBeaten']) delete gs().ext[k];
}

export function playerRole(): Role {
  return gs().player.role ?? 'engineer';
}
export function partnerRoleOf(role: Role): Role {
  return gs().partner.role ?? PARTNER_ROLE[role];
}

/** Gate one: a crossing your own team can make. Gate two: one only your partner can open. */
export function pickGates(role: Role, partner: Role, level: number): { own: GateType; assist: GateType } {
  const order: GateType[] = ['chasm', ...GATE_TYPES.filter((g) => g !== 'chasm')];
  const own = order.find((g) => canSolve(g, role, partner, level).own) ?? 'chasm';
  const pref: GateType[] = ['power', 'dark', 'door', 'rubble', 'water', 'hazard', 'storm', 'chasm'];
  const assist = pref.find((g) => g !== own && !canSolve(g, role, partner, level).own && canSolve(g, role, partner, level).assist)
    ?? pref.find((g) => g !== own && canSolve(g, role, partner, level).assist)
    ?? 'power';
  return { own, assist };
}

/** Role from the dev URL (?role=) when the state has none. */
function urlRole(): Role {
  try {
    const r = new URLSearchParams(window.location.search).get('role') as Role | null;
    return r && ROLES.includes(r) ? r : 'engineer';
  } catch {
    return 'engineer';
  }
}

/**
 * Canonical "arrived at Cantor's Deep" state: the spine through Halcyon, Phase 3, three Lighthouses, the Warden Ark
 * beaten, the partner aboard, standing over world 499. Keeps the current role (or the URL's) and the fragment count
 * unless told otherwise.
 */
export function canonicalFinaleState(opts: { role?: Role; fragments?: number; keepFragments?: boolean } = {}): void {
  const prev = gs();
  const role = opts.role ?? prev.player.role ?? urlRole();
  const frags = opts.fragments ?? (opts.keepFragments ? prev.story.choirFragments : 0);
  const name = prev.player.name || 'Avery';
  const roleDone = prev.story.roleObjective.done;
  applyChapter('planet', role);
  const s = gs();
  s.player.name = name;
  s.player.outfit = 'suit';
  s.player.suit.issued = true;
  s.player.health = 100;
  s.partner.assigned = true;
  s.story.phase = 3;
  s.story.chapter = 'finale';
  s.story.choirFragments = Math.max(0, frags);
  s.story.roleObjective.done = roleDone;
  s.story.lighthousesRestored = [2, 3, 4];
  for (const f of ['halcyon_landed', 'relay_halcyon', 'triangulated', 'warden_ark_defeated', 'suit_issued', 'alarm', 'briefed', 'cora_met', 'first_sleep']) setFlag(f);
  s.galaxy.navLocked = false;
  s.galaxy.assigned = null;
  s.galaxy.restored = [1, 2, 3, 4];
  s.galaxy.visited = [0, 1, 2, 3, 4, CANTOR];
  s.galaxy.current = CANTOR;
  s.stats.relaysRestored = 4;
  s.robot.level = Math.max(s.robot.level, 4);
  s.ship.scrap = Math.max(s.ship.scrap, 30);
  s.location = { scene: 'finale', worldIndex: CANTOR };
  emitChange();
}

/** The state is plausible for the finale (a real save or a dev warp that already went through canonicalFinaleState). */
export function finaleStateReady(): boolean {
  const s = gs();
  return !!s.player.role && s.partner.assigned && !!s.robot.role;
}

export function gameComplete(): boolean {
  return isFlag('game_complete');
}
