// Encounter units on the map: the planet's robots idle or patrol near their spawn, turn toward you when you come
// close, and start an engagement when you touch them (or press interact beside them). No combat brains: they never
// chase or attack. Withdrawn units ignore you for a while; beaten units leave (beam-up or a salvage glint).

import type { Actor } from '../../engine';
import { species } from '../../systems/battle';
import { canEngage, ENGAGE_GRACE, NOTICE_RANGE, TOUCH_RANGE, type EncounterPlan, type UnitState } from './encounters';
import type { PlanetScene } from './scene';

const HUSH_TINT = '#9aa0b0';
const HUSH_GLOW = '#ff4fd8';
/** Map body per sprite (radius, hover, flying). */
const BODY: Record<string, { r: number; hover: number; fly: boolean }> = {
  enemy_crawler: { r: 0.32, hover: 0, fly: false }, enemy_drone: { r: 0.3, hover: 0.9, fly: true },
  enemy_sentinel: { r: 0.45, hover: 0, fly: false }, enemy_brute: { r: 0.55, hover: 0, fly: false },
  enemy_swarmling: { r: 0.2, hover: 0, fly: false }, enemy_seeder: { r: 0.5, hover: 0.5, fly: true },
  enemy_raider: { r: 0.32, hover: 0, fly: false }, enemy_grazer: { r: 0.4, hover: 0, fly: false },
  enemy_stalker: { r: 0.4, hover: 0, fly: false }, enemy_glider: { r: 0.32, hover: 0.8, fly: true },
};

export interface EncounterUnit {
  plan: EncounterPlan;
  actors: Actor[];
  st: UnitState;
  stops: (() => void)[];
  rng: number;
  target: { x: number; z: number } | null;
  wait: number;
  leg: number;
}

function rnd(u: EncounterUnit): number {
  u.rng = (u.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(u.rng ^ (u.rng >>> 15), 1 | u.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Display name and level of a unit's lead robot ("Crawler Lv 3", "+1"). */
export function unitLabel(u: EncounterUnit): string {
  const e = u.plan.setup.enemies;
  const lead = e[0]!;
  const name = u.plan.setup.kind === 'raider' ? `${u.plan.setup.commander?.name ?? 'Scavenger'}'s crew` : species(lead.species).name;
  return `${name} Lv ${lead.level}${e.length > 1 ? ` +${e.length - 1}` : ''}`;
}

export class EncounterUnits {
  readonly list: EncounterUnit[] = [];
  graceUntil = 0;
  private now = 0;

  constructor(private sc: PlanetScene, plans: EncounterPlan[], onEngage: (u: EncounterUnit) => void) {
    for (const plan of plans) {
      const u: EncounterUnit = { plan, actors: [], st: { gone: false, ignoreUntil: 0 }, stops: [], rng: plan.setup.seed | 0, target: null, wait: 0, leg: 0 };
      plan.members.forEach((m, k) => {
        const b = BODY[m.sprite] ?? BODY.enemy_crawler!;
        const a = sc.addActor({
          id: `${plan.id}_${k}`, sprite: m.sprite, x: m.x, z: m.z, facing: 'down', radius: b.r, solid: false,
          mode: b.fly ? 'fly' : 'walk', hover: b.hover, bob: b.fly ? 0.08 : 0, speed: 0.8,
        });
        a.controlled = true;
        if (m.hushed) {
          a.tint(HUSH_TINT, 0.85);
          a.glowTint(HUSH_GLOW, 1);
          const em = sc.particles.emitter('glitch', {
            rate: 4, radius: b.r + 0.1, at: () => (a.removed ? null : { x: a.x, y: a.y + a.hover + a.height * 0.55, z: a.z }),
          });
          u.stops.push(() => em.stop());
        }
        u.actors.push(a);
      });
      sc.addInteractable({
        id: `enc:${plan.id}`, x: plan.x, z: plan.z, radius: 1.5, label: `Engage: ${unitLabel(u)}`, actor: u.actors[0],
        handler: () => onEngage(u),
      });
      this.list.push(u);
    }
  }

  get live(): EncounterUnit[] {
    return this.list.filter((u) => !u.st.gone);
  }

  /** Idle/patrol, face the player, and return a unit the player is touching (if an engagement may start). */
  update(dt: number): EncounterUnit | null {
    this.now += dt;
    const sc = this.sc, p = sc.player;
    if (!sc.controlActive) this.graceUntil = this.now + ENGAGE_GRACE;
    let touched: EncounterUnit | null = null;
    for (const u of this.list) {
      if (u.st.gone) continue;
      const lead = u.actors[0]!;
      const ignoring = this.now < u.st.ignoreUntil;
      const it = sc.interactables.get(`enc:${u.plan.id}`);
      if (it) it.def.enabled = !ignoring && sc.controlActive;
      const near = p ? Math.hypot(lead.x - p.x, lead.z - p.z) : 99;
      // a name and level over the lead robot when you come close (magenta: hushed; amber: wildlife/raiders)
      lead.nameplate = near < NOTICE_RANGE + 1.5 && !ignoring && sc.controlActive ? unitLabel(u) : null;
      lead.nameColor = u.plan.members[0]?.hushed ? '#ff8ad8' : '#ffb85c';
      if (p && near < NOTICE_RANGE && !ignoring) {
        for (const a of u.actors) a.face(p);
        u.target = null;
      } else if (sc.controlActive) this.wander(u, dt);
      if (!p || touched) continue;
      for (const a of u.actors) {
        if (Math.hypot(a.x - p.x, a.z - p.z) > TOUCH_RANGE + a.radius) continue;
        if (canEngage(u.st, { now: this.now, controlActive: sc.controlActive, graceUntil: this.graceUntil })) touched = u;
      }
    }
    return touched;
  }

  private wander(u: EncounterUnit, dt: number): void {
    if (u.wait > 0) {
      u.wait -= dt;
      return;
    }
    const lead = u.actors[0]!;
    const pts = u.plan.patrol;
    if (!u.target) {
      if (pts && pts.length > 1) u.target = pts[u.leg++ % pts.length]!;
      else u.target = { x: u.plan.x + (rnd(u) * 2 - 1) * 1.6, z: u.plan.z + (rnd(u) * 2 - 1) * 1.6 };
    }
    const dx = u.target.x - lead.x, dz = u.target.z - lead.z, d = Math.hypot(dx, dz);
    if (d < 0.15) {
      u.target = null;
      u.wait = 0.8 + rnd(u) * 2.2;
      return;
    }
    const sp = (pts ? 0.9 : 0.55) * dt;
    const mx = (dx / d) * Math.min(sp, d), mz = (dz / d) * Math.min(sp, d);
    const x0 = lead.x, z0 = lead.z;
    for (const a of u.actors) a.move(mx, mz);
    if (Math.hypot(lead.x - x0, lead.z - z0) < sp * 0.2) {
      // blocked: pick another spot after a short pause
      u.target = null;
      u.wait = 0.5;
    }
  }

  /** Time on the units' clock (seconds). */
  get time(): number {
    return this.now;
  }

  /** Take a unit off the map (after a win). */
  remove(u: EncounterUnit): void {
    u.st = { ...u.st, gone: true };
    for (const s of u.stops) s();
    u.stops = [];
    for (const a of u.actors) if (!a.removed) a.remove();
    this.sc.removeInteractable(`enc:${u.plan.id}`);
  }

  dispose(): void {
    for (const u of this.list) for (const s of u.stops) s();
  }
}
