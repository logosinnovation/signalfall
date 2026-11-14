// Canonical scene-entry states. applyChapter('nova', 'scout') produces the state a player would have on first
// arriving at that scene with that role. Used by ?scene=, __game.cheat.chapter() and autoplay recovery.

import { newGameState, PARTNER_ROLE, ROLE_COLOR, ROLES, type Role } from '../contracts/state';
import { addItem, emitChange, gs, replaceState, setFlag, setObjective } from './game';
import { PARTNER_ROBOT_NAME, ROBOT_DEFAULT_NAME } from './look';

export const CHAPTERS = ['title', 'newgame', 'earth', 'phoenix', 'nova', 'stationx', 'ship', 'galaxy', 'planet'] as const;
export type ChapterId = (typeof CHAPTERS)[number];

/** Lock in a role: player role, robot role + default name, partner role + robot name, suit paint. */
export function setRole(role: Role, robotName?: string): void {
  const s = gs();
  s.player.role = role;
  s.robot.role = role;
  s.robot.name = robotName ?? (s.robot.name || ROBOT_DEFAULT_NAME[role]);
  const pr = PARTNER_ROLE[role];
  s.partner.role = pr;
  s.partner.robotName = PARTNER_ROBOT_NAME[pr];
  s.player.suit.color = ROLE_COLOR[role];
  s.story.roleObjective = { progress: 0, goal: role === 'engineer' ? 6 : role === 'scout' ? 4 : 5, done: false };
  emitChange();
}

type Step = (role: Role) => void;

const STEPS: Record<Exclude<ChapterId, 'title' | 'newgame'>, Step> = {
  earth: () => {
    const s = gs();
    s.player.outfit = 'cadet';
    s.story.phase = 0;
    s.story.chapter = 'earth';
    setObjective(null);
  },
  phoenix: () => {
    const s = gs();
    setFlag('earth_grad');
    setFlag('earth_family');
    setFlag('earth_plan');
    if (!s.inventory.radio_half) addItem('radio_half', 1, { silent: true });
    s.story.chapter = 'phoenix';
    setObjective(null);
  },
  nova: (role) => {
    const s = gs();
    setRole(role);
    setFlag('phoenix_done');
    s.story.phase = 1;
    s.story.chapter = 'nova';
    s.clock = { day: 1, minutes: 14 * 60 };
    setObjective('Find Quartermaster {c:olive}Okafor{/c} at the airlock');
  },
  stationx: () => {
    const s = gs();
    setFlag('suit_issued');
    s.player.outfit = 'suit';
    s.player.helmet = true;
    s.player.suit.issued = true;
    setFlag('alarm');
    s.clock.minutes = Math.max(s.clock.minutes, 18 * 60);
    s.story.chapter = 'stationx';
    setObjective('Report to {c:red}Station X{/c}');
  },
  ship: () => {
    const s = gs();
    setFlag('seated');
    setFlag('briefed');
    s.partner.assigned = true;
    s.story.chapter = 'ship';
    setObjective('Get to your ship');
  },
  galaxy: () => {
    const s = gs();
    setFlag('cora_met');
    setFlag('first_sleep');
    s.player.health = 100;
    s.clock = { day: 2, minutes: 7 * 60 };
    s.galaxy.current = 1;
    if (!s.galaxy.visited.includes(1)) s.galaxy.visited.push(1);
    s.stats.worldsVisited = Math.max(1, s.stats.worldsVisited);
    s.story.chapter = 'halcyon';
    setObjective('Take the helm and descend to {c:green}Halcyon{/c}');
  },
  planet: () => {
    setObjective('Restore the {c:cyan}Halcyon relay{/c}');
  },
};

const ORDER: Exclude<ChapterId, 'title' | 'newgame'>[] = ['earth', 'phoenix', 'nova', 'stationx', 'ship', 'galaxy', 'planet'];

/** Reset to a fresh game and apply every step up to and including `id`. */
export function applyChapter(id: string, role: Role = 'engineer'): boolean {
  if (!ROLES.includes(role)) role = 'engineer';
  replaceState(newGameState());
  const s = gs();
  s.player.name = 'Avery';
  s.player.outfit = 'cadet';
  if (id === 'title' || id === 'newgame') {
    s.location = { scene: id };
    emitChange();
    return true;
  }
  const i = ORDER.indexOf(id as (typeof ORDER)[number]);
  if (i < 0) {
    console.warn(`[game] applyChapter: unknown chapter "${id}"`);
    return false;
  }
  for (let k = 0; k <= i; k++) STEPS[ORDER[k]](role);
  s.location = { scene: id };
  emitChange();
  return true;
}
