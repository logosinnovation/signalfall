// SIGNALFALL art module: ships (side view, facing right). Registered inside install() only.
// Rules: see src/art/ART_GUIDE.md. Catalog: src/art/CATALOG_ships_fx.md.

import { defineSprite } from '../lib/registry';
import { playerShip, playerShipDamaged, playerDamageOverlay } from './player';
import { droneShip, picketShip } from './hushed';
import { corvetteShip, gunshipShip } from './raiders';
import { sentinelShip, arkShip } from './ancients';

/** Register this folder's art with the lazy registries. Called once by src/art/index.ts. */
export function install(): void {
  defineSprite('ship_player', playerShip);
  defineSprite('ship_player_damaged', playerShipDamaged);
  defineSprite('ship_player_damage_overlay', playerDamageOverlay);
  defineSprite('ship_hushed_drone', droneShip);
  defineSprite('ship_hushed_picket', picketShip);
  defineSprite('ship_raider_corvette', corvetteShip);
  defineSprite('ship_raider_gunship', gunshipShip);
  defineSprite('ship_seeder_sentinel', sentinelShip);
  defineSprite('ship_warden_ark', arkShip);
}
