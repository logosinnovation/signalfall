// Robot ids: every robot in a save (the lead and the crew) has its own. Squad slots, repairs, stations, upgrades and XP
// all look robots up by id, so two robots sharing one would act as a single robot.
import type { GameState } from '../../contracts/state';
import { LEAD_UID } from './units';

/** `id` if no robot in the save uses it yet, else `id` with the first free number behind it (deterministic). */
export function freeRobotId(state: GameState, id: string): string {
  const taken = new Set<string>([LEAD_UID, ...state.ship.crew.map((c) => c.id), ...(state.squad ?? [])]);
  if (id && !taken.has(id)) return id;
  for (let n = 2; ; n++) if (!taken.has(`${id || 'robot'}_${n}`)) return `${id || 'robot'}_${n}`;
}

/**
 * Repairs a loaded save in place: gives every crew robot its own id. Older builds could reboot the same robot of a pack
 * twice under one id. The first robot with an id keeps it (every lookup found that one, so it holds the progress); later
 * ones get a new id, and a squad that lists the id twice gets the second robot in the second place. No robot, name,
 * level, station or item is changed. Safe to call on any save, any number of times. Returns how many ids changed.
 */
export function repairRobotIds(state: GameState): number {
  const owners = new Map<string, string[]>([[LEAD_UID, []]]);
  let changed = 0;
  for (const c of state.ship.crew) {
    const old = c.id;
    const twins = owners.get(old);
    if (twins || !old) {
      c.id = freeRobotId(state, old);
      changed++;
    }
    if (twins) twins.push(c.id);
    else owners.set(old, [c.id]);
  }
  // the n-th mention of an id in the squad is the n-th robot that had it (no such robot: the mention goes)
  const used = new Map<string, number>();
  state.squad = (state.squad ?? []).flatMap((id) => {
    const n = used.get(id) ?? 0;
    used.set(id, n + 1);
    const twins = owners.get(id);
    return !twins ? [id] : twins[n] !== undefined ? [twins[n]!] : [];
  });
  return changed;
}
