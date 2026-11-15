// Read model for robot screens: one robot (lead or crew) as display data. Pure apart from the save read.

import type { BattleType, MoveDef } from '../contracts/battle';
import type { GameState, ShipSystemId } from '../contracts/state';
import { hasMove, move, species, statsOf, trait, xpForLevel } from '../systems/battle';
import { unitOf } from '../systems/upgrades';

export interface RobotInfo {
  uid: string;
  name: string;
  speciesId: string;
  speciesName: string;
  index: number;
  level: number;
  xp: number;
  xpFrom: number;
  xpTo: number;
  integrity: number;
  integrityMax: number;
  types: BattleType[];
  stats: [string, number][];
  moves: MoveDef[];
  traits: { name: string; desc: string }[];
  upgrades: string[];
  station: ShipSystemId | null;
  status: string | null;
  lore: string;
}

const UPGRADE_NAME: Record<string, string> = {
  chassis_1: 'Chassis Mk I', chassis_2: 'Chassis Mk II', chassis_3: 'Chassis Mk III', cell_1: 'Power Cell Mk I',
  cell_2: 'Power Cell Mk II', cell_3: 'Power Cell Mk III', power_1: 'Power Cell Mk I', power_2: 'Power Cell Mk II',
  power_3: 'Power Cell Mk III',
};

export function upgradeName(id: string): string {
  if (UPGRADE_NAME[id]) return UPGRADE_NAME[id]!;
  if (id.startsWith('mod_')) return `${id.slice(4).replace(/^\w/, (c) => c.toUpperCase())} Module`;
  if (id.startsWith('ab_')) return `Ability tune (${id.slice(3).replace(/_\d$/, '').replace(/_/g, ' ')})`;
  return id.replace(/_/g, ' ');
}

export function robotName(state: GameState, uid: string): string {
  if (uid === 'lead') return state.robot.name || 'Your robot';
  return state.ship.crew.find((c) => c.id === uid)?.name ?? 'Robot';
}

export function robotInfo(state: GameState, uid: string): RobotInfo | null {
  const u = unitOf(state, uid);
  if (!u) return null;
  const sp = species(u.species);
  const st = statsOf(u);
  const crew = uid === 'lead' ? null : state.ship.crew.find((c) => c.id === uid) ?? null;
  return {
    uid,
    name: robotName(state, uid),
    speciesId: sp.id,
    speciesName: sp.name,
    index: sp.index,
    level: u.level,
    xp: u.xp,
    xpFrom: xpForLevel(u.level),
    xpTo: xpForLevel(Math.min(50, u.level + 1)),
    integrity: Math.max(0, Math.min(st.integrity, u.integrity)),
    integrityMax: st.integrity,
    types: [...sp.types],
    stats: [['ATK', st.attack], ['DEF', st.defense], ['TEC', st.tech], ['SHD', st.shielding], ['SPD', st.speed]],
    moves: u.moves.filter((m) => hasMove(m)).map((m) => move(m)),
    traits: sp.traits.map((t) => {
      const d = trait(t);
      return { name: d.name, desc: d.desc };
    }),
    upgrades: [...(uid === 'lead' ? state.robot.upgrades : u.upgrades ?? [])],
    station: crew?.station ?? null,
    status: u.status ?? null,
    lore: sp.lore,
  };
}
