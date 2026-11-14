// Sprite looks derived from state: the player paper doll (appearance + outfit + helmet), the robot sprite and
// hover per role, and Juno + their robot.

import type { CharacterOpts, Outfit } from '../contracts/art';
import { PARTNER_ROLE, ROLE_COLOR, type Role } from '../contracts/state';
import { NAMED_CHARACTERS } from '../art/characters/index';
import { gs } from './game';

const OUTFIT_COLOR: Partial<Record<Outfit, string>> = {
  casual: '#3f5f9a',
  cadet: '#26346a',
  dress_uniform: '#26346a',
  jumpsuit: '#3f5f9a',
};

/** The player's paper-doll options from state. `helmet` overrides the state's helmet flag. */
export function playerLook(helmet?: boolean): CharacterOpts {
  const s = gs();
  const p = s.player;
  const suit = p.outfit === 'suit';
  const h = helmet ?? p.helmet;
  const outfit: Outfit = suit ? (h ? 'suit_helmet' : 'suit') : p.outfit;
  const roleColor = p.role ? ROLE_COLOR[p.role] : '#ffb85c';
  return {
    skin: p.appearance.skin,
    hairStyle: p.appearance.hairStyle,
    hairColor: p.appearance.hairColor,
    outfit,
    outfitColor: suit ? p.suit.color : OUTFIT_COLOR[outfit] ?? '#3f5f9a',
    accentColor: suit ? '#2fb7d6' : roleColor,
    build: 'average',
    accessory: 'none',
  };
}

export interface RobotLook {
  sprite: string;
  hover: number;
  flying: boolean;
}

/** Robot sprite per role. Scout flies high, Scientist hovers low, Engineer and Military walk. */
export function robotLook(role: Role | null, alt = false): RobotLook {
  const r = role ?? 'engineer';
  const sprite = `robot_${r}${alt ? '_alt' : ''}`;
  if (r === 'scout') return { sprite, hover: 1.05, flying: true };
  if (r === 'scientist') return { sprite, hover: 0.45, flying: false };
  return { sprite, hover: 0, flying: false };
}

/** Juno's look: suit once at Nova Galactica, helmet mirrored from the player's. */
export function partnerLook(): CharacterOpts {
  const s = gs();
  if (s.player.outfit !== 'suit') return NAMED_CHARACTERS.juno;
  return { ...NAMED_CHARACTERS.juno_suit, outfit: s.player.helmet ? 'suit_helmet' : 'suit' };
}

export function partnerRole(): Role | null {
  const s = gs();
  return s.partner.role ?? (s.player.role ? PARTNER_ROLE[s.player.role] : null);
}

/** Suggested robot names (GDD 3.4). */
export const ROBOT_DEFAULT_NAME: Readonly<Record<Role, string>> = {
  engineer: 'Rivet',
  scout: 'Swift',
  scientist: 'Petri',
  military: 'Bastion',
};
/** Juno's robot names per role. */
export const PARTNER_ROBOT_NAME: Readonly<Record<Role, string>> = {
  engineer: 'Patch',
  scout: 'Zip',
  scientist: 'Beaker',
  military: 'Brick',
};
