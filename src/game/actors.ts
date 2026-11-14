// Party actors from state: the player (paper doll + outfit + helmet), the companion robot beside them, and
// Juno + their robot once assigned. Also the helmet controller driven by atmosphere regions.

import { FollowerController, type Actor, type Engine, type WorldScene } from '../engine';
import { slotBeside } from '../systems/combat/allies';
import type { Dir4 } from '../contracts/art';
import { ROLE_COLOR } from '../contracts/state';
import { emitChange, gs, sfxSafe } from './game';
import { partnerLook, partnerRole, playerLook, robotLook } from './look';

export interface PartnerPair {
  juno: Actor;
  robot: Actor;
  junoFollow: FollowerController;
  robotFollow: FollowerController;
}

/** Spawn the player with the state's look. `at` is a spawn name or a point. */
export function spawnPlayer(scene: WorldScene, at?: string | { x: number; z: number }, facing?: Dir4): Actor {
  const s = gs();
  const a = scene.spawnPlayer({ sprite: { character: playerLook() }, at, facing, name: s.player.name });
  if (scene.playerCtl) scene.playerCtl.speedMul = s.player.role === 'scout' ? 1.15 : 1;
  return a;
}

/**
 * A follower that never stands in front of its leader on screen: the side distance widens to clear both sprites
 * (big robots such as the Military Bastion), and while the leader walks north (away from the camera) the slot moves
 * abreast instead of trailing toward the camera. Same rule as field combat's ally brains (slotBeside).
 */
export class PartyFollower extends FollowerController {
  constructor(actor: Actor, leader: Actor, private readonly o: { side: number; back: number; leaderSpeed?: number }) {
    super(actor, leader, o.leaderSpeed ? o : { side: o.side, back: o.back });
  }

  /** Keep the side the follower is physically on when the leader turns around (no crossing in front of them). */
  keepPhysicalSide = false;

  override update(dt: number): void {
    const L = this.leader, a = this.actor;
    const sp = Math.hypot(L.vx, L.vz);
    if (this.keepPhysicalSide && !this.paused) {
      const f = sp > 1 ? { x: L.vx / sp, z: L.vz / sp } : facingXZ(L.facing);
      if (Math.abs(f.x) > 0.7) {
        // walking (or facing) east/west the side slots are north/south: take the north one, behind the leader on
        // screen; south would put the robot's sprite over the leader's legs
        this.side = f.x > 0 ? -1 : 1;
      } else if (sp > 1) {
        const along = (a.x - L.x) * -f.z + (a.z - L.z) * f.x; // + on the leader's right
        if (Math.abs(along) > 0.4) this.side = along > 0 ? 1 : -1;
      }
    }
    super.update(dt);
  }

  override slot(side: number): { x: number; z: number } {
    const base = slotBeside(this.leader, side, this.o.side, this.o.back, this.actor);
    // Next to a wall or a prop the plain slot can be blocked on both sides, and the engine's fallback is "straight
    // behind": toward the camera when walking north, i.e. in front of the leader. Offer nearby free spots on the
    // same side first (a little further out, a little further north).
    const L = this.leader, a = this.actor;
    const free = (p: { x: number; z: number }): boolean => !a.host.collision.blockedAt(p.x, p.z, a.radius, a.mode, a.body.ground);
    if (free(base)) return base;
    const dx = base.x - L.x, dz = base.z - L.z;
    const len = Math.hypot(dx, dz) || 1;
    const tries = [
      { x: base.x, z: base.z - 0.6 }, { x: L.x + (dx / len) * (len + 0.6), z: L.z + (dz / len) * (len + 0.6) },
      { x: base.x, z: base.z - 1.2 }, { x: L.x + dx * 0.5, z: base.z - 0.9 },
    ];
    return tries.find(free) ?? base;
  }
}

function facingXZ(f: Dir4): { x: number; z: number } {
  return f === 'left' ? { x: -1, z: 0 } : f === 'right' ? { x: 1, z: 0 } : f === 'up' ? { x: 0, z: -1 } : { x: 0, z: 1 };
}

/** Spawn the companion robot beside the player (call after spawnPlayer). No-op before a role is chosen. */
export function spawnRobot(scene: WorldScene): Actor | null {
  const s = gs();
  if (!s.player.role) return null;
  const look = robotLook(s.player.role);
  const a = scene.spawnRobot({ sprite: look.sprite, hover: look.hover, flying: look.flying, name: s.robot.name || 'Robot' });
  a.nameplate = s.robot.name || null;
  a.nameColor = ROLE_COLOR[s.player.role];
  if (scene.player) {
    const side = scene.follower?.side ?? 1;
    const f = new PartyFollower(a, scene.player, { side: 1.1, back: 0.35, leaderSpeed: scene.playerCtl?.tuning.speed });
    f.keepPhysicalSide = true;
    f.side = side;
    f.snap();
    scene.follower = f;
  }
  return a;
}

/** Spawn Juno and their robot following the player (only once the partner is assigned). */
export function spawnPartner(scene: WorldScene): PartnerPair | null {
  const s = gs();
  const p = scene.player;
  const pr = partnerRole();
  if (!s.partner.assigned || !p || !pr) return null;
  const juno = scene.addActor({ id: 'juno', sprite: { character: partnerLook() }, x: p.x - 1, z: p.z + 1.2, solid: false, radius: 0.3, name: 'Juno', nameColor: '#ffb85c' });
  const look = robotLook(pr, true);
  const robot = scene.addActor({
    id: 'partner_robot', sprite: look.sprite, x: p.x - 1.8, z: p.z + 1.4, hover: look.hover,
    mode: look.flying ? 'fly' : look.hover > 0 ? 'hover' : 'walk', solid: false, radius: 0.28,
    name: s.partner.robotName || undefined, nameColor: ROLE_COLOR[pr],
  });
  const junoFollow = new PartyFollower(juno, p, { side: 1.25, back: 1.35, leaderSpeed: scene.playerCtl?.tuning.speed });
  const robotFollow = new PartyFollower(robot, juno, { side: 0.95, back: 0.5, leaderSpeed: scene.playerCtl?.tuning.speed });
  junoFollow.side = -1;
  robotFollow.side = -1; // outward: Juno's robot walks on Juno's far side from the player (GameScene keeps it there)
  junoFollow.snap();
  robotFollow.snap();
  return { juno, robot, junoFollow, robotFollow };
}

/** Swap the player's sprite to match state (outfit, helmet). With `flourish`, plays the visor animation. */
export function refreshPlayerSprite(scene: WorldScene, flourish = false): void {
  const p = scene.player;
  if (!p) return;
  p.setSprite({ character: playerLook() });
  if (flourish) {
    p.flash('#c8f8ff', 0.18);
    scene.particles.burst('sparkles', p.x, p.y + 1.25, p.z, 8, { radius: 0.25, color: '#c8f8ff' });
  }
  const j = scene.actor('juno');
  if (j) j.setSprite({ character: partnerLook() });
}

// ───────────────────────────── helmet controller ─────────────────────────────

let trackedScene: unknown = null;
const atmos = new Set<string>();

/** Desired helmet state for the current regions (only meaningful in the suit). */
function applyHelmet(engine: Engine, initial: boolean): void {
  const s = gs();
  if (s.player.outfit !== 'suit') return;
  const want = atmos.size === 0;
  if (s.player.helmet === want) return;
  s.player.helmet = want;
  try {
    engine.audio.setMuffle(want ? 0.18 : 0);
  } catch {
    /* optional */
  }
  if (!initial) sfxSafe(want ? 'helmet_on' : 'helmet_off');
  const sc = engine.current as WorldScene | null;
  if (sc && 'player' in sc) refreshPlayerSprite(sc, !initial);
  emitChange();
}

/** Recompute the helmet for the active scene from scratch (after loads, suit issue, warps). */
export function syncHelmet(engine: Engine, initial = true): void {
  if (trackedScene !== engine.current) {
    trackedScene = engine.current;
    atmos.clear();
    const sc = engine.current as WorldScene | null;
    if (sc && typeof (sc as WorldScene).regionFlags === 'function' && sc.regionFlags().atmosphere) atmos.add('__initial__');
  }
  const s = gs();
  if (s.player.outfit !== 'suit') {
    if (s.player.helmet) s.player.helmet = false;
    try {
      engine.audio.setMuffle(0);
    } catch {
      /* optional */
    }
    return;
  }
  applyHelmet(engine, initial);
  try {
    engine.audio.setMuffle(s.player.helmet ? 0.18 : 0);
  } catch {
    /* optional */
  }
}

/** Listen to region:enter/exit (flags.atmosphere): inside, the helmet slides back; outside it goes on. */
export function installHelmet(engine: Engine): void {
  type RegionEv = { scene: string; id: string; flags: Record<string, unknown>; initial?: boolean };
  engine.events.on('region:enter', (ev: unknown) => {
    const e = ev as RegionEv;
    if (!e?.flags?.atmosphere) return;
    if (trackedScene !== engine.current) {
      trackedScene = engine.current;
      atmos.clear();
    }
    atmos.delete('__initial__');
    atmos.add(e.id);
    applyHelmet(engine, !!e.initial);
  });
  engine.events.on('region:exit', (ev: unknown) => {
    const e = ev as RegionEv;
    if (!e?.flags?.atmosphere) return;
    if (trackedScene !== engine.current) return;
    atmos.delete(e.id);
    atmos.delete('__initial__');
    applyHelmet(engine, false);
  });
  engine.events.on('scene:enter', () => syncHelmet(engine, true));
}
