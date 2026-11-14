// Robot sprites: robot_<role> and robot_<role>_alt (partner palette), the moon-base NPC bots
// (npc_bot_*, npc_drone_*) and the robot dialogue portraits (p_robot_*).
// Owned by the robots art agent. Rules: register inside install() only (no import-time
// side effects); see src/art/ART_GUIDE.md.
//
// Partner variants follow one rule so the pair never blur together: same chassis and role
// colour, warm gunmetal instead of cool steel, green (or cyan) optics, and a different trim.

import { defineSprite } from '../lib/registry';
import { ENGINEER_ALT_SWAP, engineerSheet } from './engineer';
import { SCOUT_ALT_SWAP, scoutSheet } from './scout';
import { SCIENTIST_ALT_SWAP, scientistSheet } from './scientist';
import { militarySheet } from './military';
import { installNpcBots } from './npc';
import { installRobotPortraits } from './portraits';

/** Register this folder's art with the lazy registries. Called once by src/art/index.ts. */
export function install(): void {
  defineSprite('robot_engineer', () => engineerSheet('robot_engineer'));
  defineSprite('robot_engineer_alt', () => engineerSheet('robot_engineer_alt', ENGINEER_ALT_SWAP));
  defineSprite('robot_scout', () => scoutSheet('robot_scout'));
  defineSprite('robot_scout_alt', () => scoutSheet('robot_scout_alt', SCOUT_ALT_SWAP));
  defineSprite('robot_scientist', () => scientistSheet('robot_scientist'));
  defineSprite('robot_scientist_alt', () => scientistSheet('robot_scientist_alt', SCIENTIST_ALT_SWAP));
  defineSprite('robot_military', () => militarySheet('robot_military'));
  defineSprite('robot_military_alt', () => militarySheet('robot_military_alt', true));
  installNpcBots();
  installRobotPortraits({ engineer: ENGINEER_ALT_SWAP, scout: SCOUT_ALT_SWAP, scientist: SCIENTIST_ALT_SWAP });
}
