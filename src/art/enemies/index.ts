// SIGNALFALL art module: enemies (enemies art agent).
// enemy_<id> for every ENEMY_IDS entry, crew_<id> rebooted variants of the rebootable machines,
// and npc_warden (the Seeder mind, finale). See src/art/CATALOG_enemies.md.
// Rules: register inside install() only (no import-time side effects). See src/art/ART_GUIDE.md.

import { defineSprite } from '../lib/registry';
import { crawlerSheet } from './crawler';
import { droneSheet } from './drone';
import { swarmlingSheet } from './swarmling';
import { sentinelSheet } from './sentinel';
import { bruteSheet } from './brute';
import { seederSheet } from './seeder';
import { wardenNodeSheet } from './warden_node';
import { raiderSheet } from './raider';
import { grazerSheet } from './grazer';
import { stalkerSheet } from './stalker';
import { gliderSheet } from './glider';
import { wardenSheet } from './warden';

/** Register this folder's art with the lazy registries. Called once by src/art/index.ts. */
export function install(): void {
  defineSprite('enemy_crawler', () => crawlerSheet('enemy_crawler', 'hushed'));
  defineSprite('crew_crawler', () => crawlerSheet('crew_crawler', 'crew'));
  defineSprite('enemy_drone', () => droneSheet('enemy_drone', 'hushed'));
  defineSprite('crew_drone', () => droneSheet('crew_drone', 'crew'));
  defineSprite('enemy_swarmling', () => swarmlingSheet('enemy_swarmling', 'hushed'));
  defineSprite('crew_swarmling', () => swarmlingSheet('crew_swarmling', 'crew'));
  defineSprite('enemy_sentinel', () => sentinelSheet('enemy_sentinel', 'hushed'));
  defineSprite('crew_sentinel', () => sentinelSheet('crew_sentinel', 'crew'));
  defineSprite('enemy_brute', () => bruteSheet('enemy_brute', 'hushed'));
  defineSprite('crew_brute', () => bruteSheet('crew_brute', 'crew'));
  defineSprite('enemy_seeder', () => seederSheet('enemy_seeder', 'hushed'));
  defineSprite('crew_seeder', () => seederSheet('crew_seeder', 'crew'));
  defineSprite('enemy_warden_node', () => wardenNodeSheet('enemy_warden_node'));
  defineSprite('enemy_raider', () => raiderSheet('enemy_raider'));
  defineSprite('enemy_grazer', () => grazerSheet('enemy_grazer'));
  defineSprite('enemy_stalker', () => stalkerSheet('enemy_stalker'));
  defineSprite('enemy_glider', () => gliderSheet('enemy_glider'));
  defineSprite('npc_warden', () => wardenSheet('npc_warden'));
}
