// Mission state for the planet scene: what persists per world (solved gates, collected points of interest, cleared
// nests) under state.ext, the per-mission loot ledger (banked at the relay or the beacon, lost on evacuation), the
// role-objective counter and the restore rewards. Pure state helpers over the live GameState (no scene objects).

import { ITEMS } from '../../contracts/gameplay';
import type { Role } from '../../contracts/state';
import { addItem, addScrap, eng, gs, jingleSafe, log } from '../../game';

export interface WorldMission {
  /** gate id -> ability id that opened it. */
  gates: Record<string, string>;
  /** POI / pickup ids already taken (caches, wrecks, fragments, clues, nests disabled). */
  taken: string[];
  /** Times the party landed here. */
  landings: number;
}

const key = (world: number): string => `planet.w${world}`;

/** Persistent mission record of a world (created on first use). */
export function worldMission(world: number): WorldMission {
  const s = gs();
  let m = s.ext[key(world)] as WorldMission | undefined;
  if (!m || typeof m !== 'object') {
    m = { gates: {}, taken: [], landings: 0 };
    s.ext[key(world)] = m;
  }
  m.gates ??= {};
  m.taken ??= [];
  m.landings ??= 0;
  return m;
}

export function isTaken(world: number, id: string): boolean {
  return worldMission(world).taken.includes(id);
}
export function markTaken(world: number, id: string): void {
  const m = worldMission(world);
  if (!m.taken.includes(id)) m.taken.push(id);
}

export function isRestored(world: number): boolean {
  return gs().galaxy.restored.includes(world);
}

// ───────────────────────────── loot ledger ─────────────────────────────

export interface Ledger {
  world: number;
  items: Record<string, number>;
  scrap: number;
}

const LEDGER = 'planet.ledger';

/** The unbanked loot of the current mission (kept in state so Continue keeps it). */
export function ledger(world: number): Ledger {
  const s = gs();
  let l = s.ext[LEDGER] as Ledger | undefined;
  if (!l || typeof l !== 'object' || l.world !== world) {
    // loot from another world that never got banked is banked now (it was carried back to the ship)
    if (l && typeof l === 'object' && l.world !== world) bankLedger(true);
    l = { world, items: {}, scrap: 0 };
    s.ext[LEDGER] = l;
  }
  return l;
}

export function ledgerAdd(world: number, loot: Record<string, number> | undefined, scrap = 0): void {
  const l = ledger(world);
  for (const [id, n] of Object.entries(loot ?? {})) {
    if (!n || n <= 0) continue;
    if (id === 'scrap') l.scrap += n;
    else l.items[id] = (l.items[id] ?? 0) + n;
  }
  l.scrap += Math.max(0, scrap);
}

export function ledgerCount(world: number): number {
  const l = ledger(world);
  return Object.values(l.items).reduce((a, b) => a + b, 0) + (l.scrap > 0 ? 1 : 0);
}

/** Move the ledger into the inventory and scrap. Returns a short summary ("" when empty). */
export function bankLedger(silent = false): string {
  const s = gs();
  const l = s.ext[LEDGER] as Ledger | undefined;
  if (!l || typeof l !== 'object') return '';
  const parts: string[] = [];
  for (const [id, n] of Object.entries(l.items)) {
    if (n <= 0) continue;
    addItem(id, n, { silent: true });
    parts.push(`${ITEMS.find((i) => i.id === id)?.name ?? id} x${n}`);
  }
  if (l.scrap > 0) {
    addScrap(l.scrap);
    parts.unshift(`${l.scrap} scrap`);
  }
  s.ext[LEDGER] = { world: l.world, items: {}, scrap: 0 };
  const text = parts.join(', ');
  if (text && !silent) {
    eng().ui.toast(`Banked: ${parts.length > 3 ? `${parts.slice(0, 3).join(', ')} +${parts.length - 3}` : text}`, 'i_scrap');
    log('mission', `Banked mission loot: ${text}.`);
  }
  return text;
}

/** Lose the unbanked loot (evacuation). Returns how many stacks were lost. */
export function loseLedger(world: number): number {
  const n = ledgerCount(world);
  gs().ext[LEDGER] = { world, items: {}, scrap: 0 };
  return n;
}

// ───────────────────────────── role objective ─────────────────────────────

/** Add progress to the role objective once; toast + 'discovery' jingle when it completes. */
export function bumpRoleObjective(n = 1, what = ''): void {
  const ro = gs().story.roleObjective;
  if (ro.done && ro.progress >= ro.goal) return;
  ro.progress = Math.min(ro.goal, ro.progress + n);
  const e = eng();
  if (ro.progress >= ro.goal && !ro.done) {
    ro.done = true;
    e.ui.toast('Role objective complete!', 'i_star');
    jingleSafe('discovery');
    log('mission', 'Completed the role objective.');
  } else {
    e.ui.toast(`${what || 'Role objective'}: ${ro.progress}/${ro.goal}`, 'i_star');
  }
}

export function role(): Role {
  return gs().player.role ?? 'engineer';
}

// ───────────────────────────── loot tables (seeded) ─────────────────────────────

const COMPONENTS_BY_TIER: readonly string[][] = [
  ['servo', 'capacitor', 'alloy', 'coolant', 'biogel'],
  ['servo', 'capacitor', 'alloy', 'coolant', 'biogel', 'lens', 'antenna', 'logic'],
  ['lens', 'antenna', 'logic', 'capacitor', 'coolant', 'quantum'],
];

/** Restore rewards: scrap, two fuel cells, components by difficulty. Deterministic from the world seed. */
export function restoreRewards(world: { seed: number; difficulty: number }): { scrap: number; items: Record<string, number> } {
  let h = (world.seed ^ 0x9e3779b9) >>> 0;
  const next = (): number => {
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
    h ^= h + Math.imul(h ^ (h >>> 7), 0x297a2d39);
    return ((h ^ (h >>> 14)) >>> 0) / 4294967296;
  };
  const d = world.difficulty;
  const items: Record<string, number> = { fuel_cell: 2 }; // a restored colony tops off the tanks (balance: 2 cells)
  const tier = COMPONENTS_BY_TIER[d >= 4 ? 2 : d >= 2 ? 1 : 0]!;
  const n = 1 + Math.ceil(d / 2);
  for (let i = 0; i < n; i++) {
    const id = tier[Math.floor(next() * tier.length)]!;
    items[id] = (items[id] ?? 0) + 1;
  }
  if (d >= 3 && next() < 0.5) items.medkit = 1;
  return { scrap: 10 + d * 8, items };
}
