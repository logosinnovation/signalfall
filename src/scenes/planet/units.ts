// Encounter units on the map: the planet's robots idle or patrol near their spawn, turn toward you when you come
// close, and start an engagement when you touch them (or press interact beside them). No combat brains: they never
// chase or attack. Withdrawn units ignore you for a while; beaten units leave (beam-up or a salvage glint).

import type { Actor } from '../../engine';
import type { GameScene } from '../../game';
import { species, weaknessesOf } from '../../systems/battle';
import { canEngage, ENGAGE_GRACE, NOTICE_RANGE, TOUCH_RANGE, type EncounterPlan, type UnitState } from './encounters';

/** What EncounterUnits needs from its scene (the planet scene, or the finale's outer lattice). */
export type UnitHost = Pick<GameScene, 'addActor' | 'particles' | 'addInteractable' | 'interactables' | 'removeInteractable' | 'controlActive' | 'player'>;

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
  /** Field ability lure: walk to this spot until `until` (units' clock). */
  lure: { x: number; z: number; until: number } | null;
  /** Field ability scan: the nameplate shows types (and weak points). */
  scanned: boolean;
  /** Held look applied (restored when the hold ends). */
  heldLook: boolean;
}

function rnd(u: EncounterUnit): number {
  u.rng = (u.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(u.rng ^ (u.rng >>> 15), 1 | u.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Display name and level of a unit's lead robot ("Crawler Lv 3", "+1"). */
export function unitLabel(u: EncounterUnit): string {
  const base = unitName(u);
  if (!u.scanned) return base;
  const sp = species(u.plan.setup.enemies[0]!.species);
  const cap = (t: string): string => t[0]!.toUpperCase() + t.slice(1);
  const weak = weaknessesOf(sp.types, sp.traits).slice(0, 2).map(cap).join('/');
  return `${base} • ${sp.types.map(cap).join('/')}${weak ? ` • weak ${weak}` : ''}`;
}

function unitName(u: EncounterUnit): string {
  const e = u.plan.setup.enemies;
  const lead = e[0]!;
  const name = u.plan.setup.kind === 'raider' ? `${u.plan.setup.commander?.name ?? 'Scavenger'}'s crew` : species(lead.species).name;
  return `${name} Lv ${lead.level}${e.length > 1 ? ` +${e.length - 1}` : ''}`;
}

export class EncounterUnits {
  readonly list: EncounterUnit[] = [];
  graceUntil = 0;
  private now = 0;

  /** Field ability cloak / ward / fog: units do not notice you until this time. */
  hiddenUntil = 0;
  /** No wander targets inside this circle (the relay while its Guardian is up). */
  keepOut: { x: number; z: number; r: number } | null = null;

  constructor(private sc: UnitHost, plans: EncounterPlan[], onEngage: (u: EncounterUnit) => void) {
    for (const plan of plans) {
      const u: EncounterUnit = { plan, actors: [], st: { gone: false, ignoreUntil: 0 }, stops: [], rng: plan.setup.seed | 0, target: null, wait: 0, leg: 0, lure: null, scanned: false, heldLook: false };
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
    const sc = this.sc, p = sc.player;
    // the units' clock (withdraw ignore, holds, lures, cloak, cooldowns) only runs while you have control, so a
    // cutscene, dialogue or modal never eats a withdraw window
    if (sc.controlActive) this.now += dt;
    else this.graceUntil = this.now + ENGAGE_GRACE;
    const hidden = this.now < this.hiddenUntil;
    let touched: EncounterUnit | null = null;
    for (const u of this.list) {
      if (u.st.gone) continue;
      const lead = u.actors[0]!;
      const ignoring = this.now < u.st.ignoreUntil;
      const held = this.now < (u.st.heldUntil ?? 0);
      if (u.heldLook && !held) this.release(u);
      if (u.lure && this.now >= u.lure.until) u.lure = null;
      const it = sc.interactables.get(`enc:${u.plan.id}`);
      if (it) it.def.enabled = !ignoring && !held && !hidden && sc.controlActive;
      const near = p ? Math.hypot(lead.x - p.x, lead.z - p.z) : 99;
      // a name and level over the lead robot when you come close (magenta: hushed; amber: wildlife/raiders)
      const show = (near < NOTICE_RANGE + 1.5 && !ignoring && !hidden) || (u.scanned && near < 18);
      lead.nameplate = show && sc.controlActive ? unitLabel(u) + (held ? ' (held)' : '') : null;
      lead.nameColor = u.plan.members[0]?.hushed ? '#ff8ad8' : '#ffb85c';
      if (held) continue;
      if (u.lure && sc.controlActive) this.walkTo(u, u.lure, dt, 1.3);
      else if (p && near < NOTICE_RANGE && !ignoring && !hidden) {
        for (const a of u.actors) a.face(p);
        u.target = null;
      } else if (sc.controlActive) this.wander(u, dt);
      if (!p || touched) continue;
      for (const a of u.actors) {
        if (Math.hypot(a.x - p.x, a.z - p.z) > TOUCH_RANGE + a.radius) continue;
        if (canEngage(u.st, { now: this.now, controlActive: sc.controlActive, graceUntil: this.graceUntil, hidden })) touched = u;
      }
    }
    return touched;
  }

  /** Field hold: the unit freezes in place (ice-blue tint) for `sec`. */
  hold(u: EncounterUnit, sec: number): void {
    u.st = { ...u.st, heldUntil: this.now + sec };
    u.target = null;
    u.lure = null;
    u.heldLook = true;
    for (const a of u.actors) {
      a.tint('#9fe8ff', 0.6);
      a.flash('#ffffff', 0.15);
    }
  }

  /** Field lure: the unit walks to (x, z) and ignores you for `sec`. */
  lureTo(u: EncounterUnit, x: number, z: number, sec: number): void {
    if (this.now < (u.st.heldUntil ?? 0)) return;
    u.lure = { x, z, until: this.now + sec };
    u.st = { ...u.st, ignoreUntil: Math.max(u.st.ignoreUntil, this.now + sec) };
  }

  private release(u: EncounterUnit): void {
    u.heldLook = false;
    u.actors.forEach((a, k) => (u.plan.members[k]?.hushed ? a.tint(HUSH_TINT, 0.85) : a.tint('#ffffff', 0)));
  }

  private walkTo(u: EncounterUnit, t: { x: number; z: number }, dt: number, speed: number): void {
    const lead = u.actors[0]!;
    const dx = t.x - lead.x, dz = t.z - lead.z, d = Math.hypot(dx, dz);
    if (d < 0.3) return;
    const sp = Math.min(speed * dt, d);
    for (const a of u.actors) {
      a.move((dx / d) * sp, (dz / d) * sp);
      a.face({ x: t.x, z: t.z });
    }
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
      const k = this.keepOut;
      if (k && Math.hypot(u.target.x - k.x, u.target.z - k.z) < k.r) u.target = { x: u.plan.x, z: u.plan.z };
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

  /**
   * Clear the ground around (x, z) (the relay Guardian's build-up): units within `r` walk off home (snapped back if
   * home is outside the circle) and ignore you for a while; units whose home is inside the circle stand down and leave.
   */
  clearAround(x: number, z: number, r: number): void {
    for (const u of this.live) {
      const l = u.actors[0]!;
      if (Math.hypot(l.x - x, l.z - z) > r && Math.hypot(u.plan.x - x, u.plan.z - z) > r) continue;
      if (Math.hypot(u.plan.x - x, u.plan.z - z) <= r) {
        for (const a of u.actors) this.sc.particles.burst('sparkles', a.x, 0.8, a.z, 10, { radius: 0.4, color: '#6fe6ff' });
        this.remove(u);
        continue;
      }
      u.actors.forEach((a, k) => a.place(u.plan.members[k]?.x ?? u.plan.x, u.plan.members[k]?.z ?? u.plan.z));
      u.target = null;
      u.lure = null;
      u.st = { ...u.st, ignoreUntil: Math.max(u.st.ignoreUntil, this.now + 6) };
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
