// SIGNALFALL art module: fx (frame-animated, emissive effects). Registered inside install() only.
// Rules: see src/art/ART_GUIDE.md. Catalog and conventions: src/art/CATALOG_ships_fx.md.

import { defineSprite } from '../lib/registry';
import * as combat from './combat';
import * as world from './world';

/** Register this folder's art with the lazy registries. Called once by src/art/index.ts. */
export function install(): void {
  defineSprite('fx_explosion_small', combat.explosionSmall);
  defineSprite('fx_explosion_big', combat.explosionBig);
  defineSprite('fx_muzzle', combat.muzzle);
  defineSprite('fx_impact', combat.impact);
  defineSprite('fx_spark', combat.spark);
  defineSprite('fx_smoke', combat.smoke);
  defineSprite('fx_shield_bubble', combat.shieldBubble);
  defineSprite('fx_bolt_player', combat.boltPlayer);
  defineSprite('fx_bolt_enemy', combat.boltEnemy);
  defineSprite('fx_laser', combat.laser);
  defineSprite('fx_missile', combat.missile);
  defineSprite('fx_ion', combat.ion);
  defineSprite('fx_beam', combat.beam);
  defineSprite('fx_tether_line', world.tetherLine);
  defineSprite('fx_construct', world.construct);
  defineSprite('fx_ice_burst', world.iceBurst);
  defineSprite('fx_foam', world.foam);
  defineSprite('fx_heal', world.heal);
  defineSprite('fx_static', world.staticFx);
  defineSprite('fx_warp', world.warp);
  defineSprite('fx_reboot', world.reboot);
  defineSprite('fx_scan_ring', world.scanRing);
  defineSprite('fx_relay_pulse', world.relayPulse);
}
