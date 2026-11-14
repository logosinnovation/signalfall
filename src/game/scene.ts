// GameScene: the base for every walkable gameplay scene. Spawns the party from state (player, robot BESIDE the
// player, Juno + their robot once assigned), records the location for Continue, draws the exploration HUD and
// keeps the partner followers ticking. Subclasses override setup()/tick()/hud() as with WorldScene.

import { WorldScene, type Engine, type MapDef, type UI } from '../engine';
import type { Dir4 } from '../contracts/art';
import { gs, showObjective } from './game';
import { drawHud, type HudOpts } from './hud';
import { refreshPlayerSprite, spawnPartner, spawnPlayer, spawnRobot, type PartnerPair } from './actors';

export interface PartyOpts {
  robot?: boolean;
  partner?: boolean;
  facing?: Dir4;
}

export class GameScene extends WorldScene {
  partner: PartnerPair | null = null;
  hudOpts: HudOpts = {};
  /** Draw the exploration HUD (vitals etc.). */
  showHud = true;

  /** True while entering from Continue/Load ({ resume: true }): spawnParty restores the saved position. */
  protected resuming = false;

  constructor(engine: Engine, id: string) {
    super(engine, id);
  }

  override enter(params?: unknown): void {
    this.resuming = !!(params && typeof params === 'object' && (params as { resume?: boolean }).resume);
    super.enter(params);
  }

  /** loadMap + a full-map atmosphere region when `pressurized` (interiors: helmet off everywhere). */
  protected loadGameMap(def: MapDef, opts: { pressurized?: boolean } = {}): void {
    if (opts.pressurized) {
      const w = Math.max(...def.tiles.map((r) => r.length));
      const h = def.tiles.length;
      const o = def.origin ?? [0, 0];
      def = { ...def, regions: [...(def.regions ?? []), { id: 'pressurized', rect: [o[0] - 50, o[1] - 50, o[0] + w + 50, o[1] + h + 50], flags: { atmosphere: true } }] };
    }
    this.loadMap(def);
  }

  /** Spawn the player, the robot beside them and (when assigned) Juno + their robot. */
  protected spawnParty(at?: string | { x: number; z: number }, o: PartyOpts = {}): void {
    // Continue/Load: put the player back where they saved, if that spot is still open on this map
    const loc = gs().location;
    if (this.resuming && loc.scene === this.id && typeof loc.x === 'number' && typeof loc.z === 'number') {
      const t = this.map.tileAt(loc.x, loc.z);
      if (t && t.walk && !this.collision.blockedAt(loc.x, loc.z, 0.3)) at = { x: loc.x, z: loc.z };
    }
    this.resuming = false;
    spawnPlayer(this, at, o.facing);
    if (o.robot ?? true) spawnRobot(this);
    if (o.partner ?? gs().partner.assigned) this.partner = spawnPartner(this);
    const s = gs();
    s.location = { scene: this.id, spawn: typeof at === 'string' ? at : undefined };
    showObjective();
  }

  /** Re-snap the party after a teleport. */
  snapParty(): void {
    this.follower?.snap();
    this.partner?.junoFollow.snap();
    this.partner?.robotFollow.snap();
  }

  override teleportPlayer(x: number, z: number, facing?: Dir4): void {
    super.teleportPlayer(x, z, facing);
    this.partner?.junoFollow.snap();
    this.partner?.robotFollow.snap();
  }

  refreshLook(flourish = false): void {
    refreshPlayerSprite(this, flourish);
  }

  /** Pause/resume the partner followers (cutscenes that walk them around). */
  set partnerPaused(v: boolean) {
    if (!this.partner) return;
    this.partner.junoFollow.paused = v;
    this.partner.robotFollow.paused = v;
  }

  override update(dt: number): void {
    super.update(dt);
    if (this.partner) {
      const pr = this.partner;
      pr.junoFollow.side = this.follower ? (-this.follower.side as 1 | -1) : pr.junoFollow.side;
      // Juno's robot walks on Juno's far side (outward), never between Juno and the player, when that slot is free
      const out = pr.robotFollow.slot(pr.junoFollow.side);
      const ra = pr.robot;
      if (!ra.host.collision.blockedAt(out.x, out.z, ra.radius, ra.mode, ra.body.ground)) pr.robotFollow.side = pr.junoFollow.side;
      this.partner.junoFollow.update(dt);
      this.partner.robotFollow.update(dt);
    }
  }

  protected override hud(ui: UI): void {
    if (this.showHud && !this.inCutscene) drawHud(ui, this.hudOpts);
  }
}
