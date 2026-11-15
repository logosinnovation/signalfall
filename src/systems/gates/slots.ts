// Ability slots per role: robot abilities on keys 1-4, player skills on Q/F, gate-only player skills. Moved from the
// retired real-time combat module (src/systems/combat/defs.ts) unchanged.
import type { Role } from '../../contracts/state';

/**
 * Robot abilities on keys 1-4 per robot role. Ordered by unlock level. The Scientist robot has five robot
 * abilities: Ration Synth is not on a key — the robot casts it on its own out of combat (see README).
 */
export const ROBOT_SLOTS: Readonly<Record<Role, readonly [string, string, string, string]>> = {
  engineer: ['construct', 'repair', 'turret', 'fortify'],
  scout: ['tether', 'recon', 'dart', 'decoy'],
  scientist: ['weather', 'experiment', 'stasis', 'bloom'],
  military: ['cannon', 'demolish', 'shield_bubble', 'barrage'],
};

/** Player skills on Q (skillA) and F (skillB) per role (GDD 4.2). */
export const PLAYER_SKILLS: Readonly<Record<Role, readonly [string, string]>> = {
  engineer: ['patch', 'barricade'],
  scout: ['pulse_scan', 'cloak'],
  scientist: ['analyze', 'synthesize'],
  military: ['overcharge', 'breach'],
};

/** Gate-only player abilities and passives per role (used at gates through interact). */
export const PLAYER_GATE_SKILLS: Readonly<Record<Role, readonly string[]>> = {
  engineer: ['hack', 'dismantle', 'patch'],
  scout: ['track', 'vent_route'],
  scientist: ['scanner_light'],
  military: ['breach'],
};
