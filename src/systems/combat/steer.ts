// Steering for actors the combat system drives directly (enemies, robots in a fight, the partner): straight line
// when clear, otherwise A* on the tile grid with a cached path. Writes actor.vx/vz so walk animations play.

import { dirTo, type Actor } from '../../engine';

export interface Nav {
  path: { x: number; z: number }[] | null;
  repath: number;
  tx: number;
  tz: number;
}

export function newNav(): Nav {
  return { path: null, repath: 0, tx: 0, tz: 0 };
}

/**
 * Move `a` toward (tx, tz) at `speed` for one tick. Returns true when within `stop` of the target.
 * Face the movement direction unless `face` is false.
 */
export function steer(a: Actor, nav: Nav, tx: number, tz: number, speed: number, dt: number, stop = 0.15, face = true): boolean {
  const dx0 = tx - a.x, dz0 = tz - a.z;
  const d0 = Math.hypot(dx0, dz0);
  if (d0 <= stop || speed <= 0) {
    a.vx = a.vz = 0;
    return d0 <= stop;
  }
  const col = a.host.collision;
  let gx = tx, gz = tz;
  if (!col.clearLine(a.x, a.z, tx, tz, a.radius * 0.9, a.mode, a.body.ground)) {
    nav.repath -= dt;
    if (!nav.path || nav.repath <= 0 || Math.hypot(nav.tx - tx, nav.tz - tz) > 1.2) {
      nav.path = col.findPath(a.x, a.z, tx, tz, { mode: a.mode, r: a.radius, maxNodes: 1600 });
      nav.repath = 0.7;
      nav.tx = tx;
      nav.tz = tz;
    }
    const p = nav.path;
    if (p) {
      while (p.length > 1 && Math.hypot(p[0].x - a.x, p[0].z - a.z) < 0.3) p.shift();
      // skip ahead to the furthest visible waypoint
      while (p.length > 1 && col.clearLine(a.x, a.z, p[1].x, p[1].z, a.radius * 0.9, a.mode, a.body.ground)) p.shift();
      if (p.length) {
        gx = p[0].x;
        gz = p[0].z;
      }
    }
  } else nav.path = null;
  const dx = gx - a.x, dz = gz - a.z;
  const d = Math.hypot(dx, dz) || 1;
  const step = Math.min(speed * dt, d);
  const ox = a.x, oz = a.z;
  a.move((dx / d) * step, (dz / d) * step);
  a.vx = (a.x - ox) / dt;
  a.vz = (a.z - oz) / dt;
  if (face) a.facing = dirTo(dx, dz, a.facing);
  return false;
}

/** Move by a velocity for one tick with collision; returns true if blocked. Updates vx/vz. */
export function slide(a: Actor, vx: number, vz: number, dt: number): boolean {
  const ox = a.x, oz = a.z;
  const hit = a.move(vx * dt, vz * dt);
  a.vx = (a.x - ox) / dt;
  a.vz = (a.z - oz) / dt;
  return hit;
}

export function dist(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
