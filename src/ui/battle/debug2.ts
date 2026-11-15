// Debug helpers for screenshots and key-driven checks: boss setups (lighthouse / warden / raider boarding) and squad prep
// (heal, set level, put rebooted crew in the squad). Debug only (window.__game.battle.*).
import type { EngagementSetup } from '../../contracts/battle';
import { gs } from '../../game';
import { getWorld } from '../../systems/galaxy/travel';
import {
  boardingSetup, createUnit, crewFromUnit, lighthouseGuardianFor, statsOf, unitFromCrew, wardenSetup, xpForLevel,
} from '../../systems/battle';

/** Boss / boarding sample setups, or null for kinds debug.ts already builds. */
export function bossSetup(kind: string, level: number, seed: number, species?: string): EngagementSetup | null {
  if (kind === 'lighthouse') {
    const w = getWorld(2);
    return w ? lighthouseGuardianFor(w) : null;
  }
  if (kind === 'warden') return wardenSetup(seed);
  if (kind === 'raider' || kind === 'seeder' || kind === 'alien') {
    const s = boardingSetup(kind, level, seed);
    if (kind === 'raider' && !s.commander) s.commander = { name: 'Vex', sprite: 'enemy_raider' };
    if (species) s.enemies = [createUnit(species, level, seed)];
    return s;
  }
  return null;
}

export interface PrepOpts {
  level?: number;
  crew?: string[];
  /** false: add the crew to the ship (up to 8) but leave state.squad as it is (squad-screen tests). Default true. */
  inSquad?: boolean;
  heal?: boolean;
  /** Lead starts this many XP short of the next level. */
  xpToNext?: number;
}

/** Ready the live squad: lead level, crew members (created and put in the squad), full repair. */
export function prepSquad(o: PrepOpts = {}): string {
  const s = gs();
  const r = s.robot;
  if (o.level) {
    r.level = o.level;
    r.xp = xpForLevel(o.level);
    if (o.xpToNext) r.xp = Math.max(r.xp, xpForLevel(o.level + 1) - o.xpToNext);
  }
  if (o.crew) {
    const join = o.inSquad !== false;
    if (join) s.squad = [];
    o.crew.slice(0, join ? 2 : 8).forEach((sp, i) => {
      const id = `dbg_crew_${sp}_${i}`;
      let c = s.ship.crew.find((x) => x.id === id);
      if (!c) {
        c = crewFromUnit(createUnit(sp, o.level ?? r.level ?? 5, 777 + i, { uid: id }));
        s.ship.crew.push(c);
      }
      if (join) s.squad.push(id);
    });
  }
  if (o.heal !== false) {
    r.integrity = r.integrityMax;
    r.energy = r.energyMax;
    r.status = null;
    const ids = o.crew && o.inSquad === false ? [...s.squad, ...o.crew.map((sp, i) => `dbg_crew_${sp}_${i}`)] : s.squad;
    for (const id of ids) {
      const c = s.ship.crew.find((x) => x.id === id);
      if (!c) continue;
      c.status = null;
      c.integrity = statsOf(unitFromCrew(c)).integrity;
    }
  }
  return `lead Lv ${r.level}; squad ${s.squad.join(',') || '-'}; crew ${s.ship.crew.length}`;
}
