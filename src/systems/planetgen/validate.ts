// validatePlanet: proves a layout is playable from its data alone (map tiles, legend, props, gates, POIs).
//  1. With every gate closed the relay is unreachable from the spawn (when there are gates).
//  2. Gate by gate, with gates 0..i-1 open: gate i's use point and its support props are reachable and its far
//     point is not; the far point lies in the region the gate leads to.
//  3. With every gate open the relay, every POI, colonist and the whole critical path are reachable.
//  4. Every role together with its partner (PARTNER_ROLE) can solve every gate with a level-1 ability whose
//     support props are present (GATE_SOLUTIONS + SOLUTION_PROPS).
//  5. The landing zone and the relay are not on hazard tiles or inside hazard zones; no enemy in the landing zone.
//  6. No collidable prop sits on the critical path, a gate cell or a gate's use/far point.

import { ABILITIES, ENEMY_IDS, GATE_SOLUTIONS, type GateType } from '../../contracts/gameplay';
import { PARTNER_ROLE, ROLES } from '../../contracts/state';
import type { PropDef, TileSpec } from '../../engine/index';
import type { PlanetLayout, Point, ValidationResult } from './types';

/** Support props each gate solution needs at the gate (kinds in GateSite.props). */
export const SOLUTION_PROPS: Readonly<Record<GateType, Readonly<Record<string, readonly string[]>>>> = {
  chasm: { construct: ['build_site'], demolish: ['pylon'] },
  water: { construct: ['build_site'] },
  hazard: { construct: ['build_site'] },
  rubble: { vent_route: ['vent', 'vent_exit'] },
  door: { hack: ['terminal'], track: ['keycard', 'tracks'] },
  power: { patch: ['junction'], experiment: ['junction'] },
  dark: {},
  storm: { construct: ['build_site'], weather: ['storm_pylon'] },
};

/** Visual props standing on the gate cells themselves (removed when solved). */
const ON_GATE = new Set(['door', 'rubble']);
/** Props that belong on the far side (reachable only once the gate is open). */
const FAR_SIDE = new Set(['vent_exit']);

const LEVEL1 = new Set(ABILITIES.filter((a) => a.unlockLevel <= 1).map((a) => a.id));

type Kind = 'floor' | 'wall' | 'water' | 'lava' | 'acid' | 'gap' | 'hazard';

/** Collision footprint of a prop as an AABB (engine rules), or null when it does not collide. */
export function propFootprint(p: PropDef): { minX: number; minZ: number; maxX: number; maxZ: number } | null {
  if (p.collide === false) return null;
  let w = 0, d = 0, x = 0, z = 0;
  switch (p.type) {
    case 'billboard':
    case 'extrude': {
      const r = p.radius ?? 0;
      if (r <= 0) return null;
      w = d = r * 2; x = p.x; z = p.z;
      break;
    }
    case 'box':
    case 'building': w = p.w; d = p.d; x = p.x; z = p.z; break;
    case 'dome': w = d = p.r * 1.6; x = p.x; z = p.z; break;
    case 'cylinder': w = d = p.r * 1.8; x = p.x; z = p.z; break;
    case 'lamp': w = d = 0.3; x = p.x; z = p.z; break;
    case 'sign': w = p.w ?? 1; d = 0.2; x = p.x; z = p.z; break;
    case 'fence': {
      if (!p.points.length) return null;
      const xs = p.points.map((q) => q[0]), zs = p.points.map((q) => q[1]);
      return { minX: Math.min(...xs) - 0.1, minZ: Math.min(...zs) - 0.1, maxX: Math.max(...xs) + 0.1, maxZ: Math.max(...zs) + 0.1 };
    }
  }
  return { minX: x - w / 2, minZ: z - d / 2, maxX: x + w / 2, maxZ: z + d / 2 };
}

export function validatePlanet(L: PlanetLayout): ValidationResult {
  const errors: string[] = [];
  const err = (m: string): void => { if (errors.length < 40) errors.push(m); };
  const map = L.map;
  const rows = map.tiles.length;
  const cols = rows ? map.tiles[0]!.length : 0;
  if (rows !== L.rows || cols !== L.cols) err(`map size ${cols}x${rows} != layout ${L.cols}x${L.rows}`);
  if (map.tiles.some((r) => r.length !== cols)) err('ragged tile rows');
  const n = cols * rows;
  const kind: Kind[] = new Array(n);
  const walk0 = new Uint8Array(n);
  for (let r = 0; r < rows; r++) {
    const line = map.tiles[r]!;
    for (let c = 0; c < cols; c++) {
      const ch = line[c] ?? ' ';
      let spec: TileSpec | undefined = map.legend[ch];
      if (!spec) {
        if (ch !== ' ') err(`legend missing '${ch}'`);
        spec = { tex: '', kind: 'gap' };
      }
      const k: Kind = spec.kind ?? ((spec.h ?? 0) >= 1 ? 'wall' : 'floor');
      kind[r * cols + c] = k;
      walk0[r * cols + c] = (spec.walk ?? (k === 'floor' || k === 'hazard')) ? 1 : 0;
    }
  }
  const idx = (p: Point): number => {
    const c = Math.floor(p.x), r = Math.floor(p.z);
    return c >= 0 && r >= 0 && c < cols && r < rows ? r * cols + c : -1;
  };
  // Prop blocking (conservative AABB overlap with tile interiors).
  const blocked = new Uint8Array(n);
  for (const p of map.props ?? []) {
    const f = propFootprint(p);
    if (!f) continue;
    const e = 0.02;
    for (let r = Math.floor(f.minZ + e); r <= Math.floor(f.maxZ - e); r++) {
      for (let c = Math.floor(f.minX + e); c <= Math.floor(f.maxX - e); c++) {
        if (c >= 0 && r >= 0 && c < cols && r < rows) blocked[r * cols + c] = 1;
      }
    }
  }
  // Gates.
  const gateOf = new Int16Array(n).fill(-1);
  const gateWalk: boolean[] = [];
  L.gates.forEach((g, gi) => {
    if (!g.cells.length) err(`${g.id}: no cells`);
    for (const c of g.cells) {
      const i = c.row * cols + c.col;
      if (i < 0 || i >= n) { err(`${g.id}: cell out of map`); continue; }
      gateOf[i] = gi;
      if (walk0[i]) err(`${g.id}: cell ${c.col},${c.row} is walkable while closed`);
      if (blocked[i]) err(`${g.id}: collidable prop on gate cell ${c.col},${c.row}`);
    }
    const pk = g.patch.kind;
    gateWalk.push(g.patch.walk ?? (pk === 'floor' || pk === 'hazard'));
    if (!gateWalk[gi]) err(`${g.id}: patch does not make the cells walkable`);
    if (g.type !== L.gates[gi]!.type) err('gate order');
  });
  const bfs = (openUpTo: number): Uint8Array => {
    const seen = new Uint8Array(n);
    const q = new Int32Array(n);
    let qh = 0, qt = 0;
    const pass = (i: number): boolean => {
      if (blocked[i]) return false;
      const g = gateOf[i]!;
      if (g >= 0) return g < openUpTo && gateWalk[g]!;
      return walk0[i] === 1;
    };
    const s = idx(L.spawn);
    if (s >= 0 && pass(s)) { seen[s] = 1; q[qt++] = s; }
    while (qh < qt) {
      const i = q[qh++]!;
      const c = i % cols, r = (i - c) / cols;
      const nb = [c > 0 ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, r > 0 ? i - cols : -1, r < rows - 1 ? i + cols : -1];
      for (const j of nb) if (j >= 0 && !seen[j] && pass(j)) { seen[j] = 1; q[qt++] = j; }
    }
    return seen;
  };
  const near = (seen: Uint8Array, p: Point): boolean => {
    const i = idx(p);
    if (i < 0) return false;
    if (seen[i]) return true;
    const c = i % cols, r = (i - c) / cols;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const cc = c + dc, rr = r + dr;
      if (cc >= 0 && rr >= 0 && cc < cols && rr < rows && seen[rr * cols + cc]) return true;
    }
    return false;
  };
  const exact = (seen: Uint8Array, p: Point): boolean => {
    const i = idx(p);
    return i >= 0 && seen[i] === 1;
  };

  const si = idx(L.spawn);
  if (si < 0 || !walk0[si] || blocked[si]) err('spawn is not on a free walkable tile');
  const G = L.gates.length;
  const closed = bfs(0);
  if (G > 0 && near(closed, L.relay.interact)) err('relay reachable with all gates closed');
  for (let gi = 0; gi < G; gi++) {
    const g = L.gates[gi]!;
    const seen = gi === 0 ? closed : bfs(gi);
    if (!exact(seen, g.use)) err(`${g.id} (${g.type}): use point not reachable at stage ${gi}`);
    if (exact(seen, g.far)) err(`${g.id} (${g.type}): far side reachable before it is solved`);
    const fi = idx(g.far);
    if (fi >= 0 && L.regionGrid[fi] !== g.leadsTo) err(`${g.id}: far point region ${L.regionGrid[fi]} != leadsTo ${g.leadsTo}`);
    const after = bfs(gi + 1);
    for (const p of g.props) {
      if (ON_GATE.has(p.kind)) continue;
      const ok = FAR_SIDE.has(p.kind) ? near(after, p) && !near(seen, p) : near(seen, p);
      if (!ok) err(`${g.id}: support prop '${p.kind}' at ${p.x.toFixed(1)},${p.z.toFixed(1)} misplaced (stage ${gi})`);
    }
    if (!exact(after, g.far)) err(`${g.id} (${g.type}): far point not reachable once solved`);
    if (blocked[idx(g.use)] || blocked[idx(g.far)]) err(`${g.id}: prop blocks the use/far point`);
    // Role solvability.
    const kinds = new Set(g.props.map((p) => p.kind));
    for (const role of ROLES) {
      const opts = [GATE_SOLUTIONS[g.type][role], GATE_SOLUTIONS[g.type][PARTNER_ROLE[role]]].filter((a): a is string => !!a);
      const ok = opts.some((a) => LEVEL1.has(a) && (SOLUTION_PROPS[g.type][a] ?? []).every((k) => kinds.has(k)));
      if (!ok) err(`${g.id} (${g.type}): ${role} + ${PARTNER_ROLE[role]} cannot solve it`);
    }
  }
  const open = G === 0 ? closed : bfs(G);
  if (!near(open, L.relay.interact)) err('relay interact point unreachable with all gates open');
  if (!exact(open, L.relay.interact)) err('relay interact point is not on a free walkable tile');
  for (const p of L.pois) if (!near(open, p)) err(`poi ${p.id} unreachable`);
  for (const c of L.colonists) if (!near(open, c)) err(`colonist ${c.id} unreachable`);
  for (const p of L.path) {
    const i = idx(p);
    if (i < 0 || blocked[i]) { err(`critical path blocked at ${p.x},${p.z}`); break; }
    if (!open[i]) { err(`critical path tile ${p.x},${p.z} unreachable`); break; }
  }
  // Hazards and the landing zone.
  const hazardKinds = new Set<Kind>(['hazard', 'lava', 'acid']);
  const inZone = (p: Point, k: string): boolean =>
    L.zones.some((z) => z.kind === k && z.rects.some(([x0, z0, x1, z1]) => p.x >= x0 && p.x < x1 && p.z >= z0 && p.z < z1));
  const landR = L.landing.radius;
  for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
    const p = { x: L.spawn.x + dx, z: L.spawn.z + dz };
    const i = idx(p);
    if (i >= 0 && hazardKinds.has(kind[i]!) && walk0[i]) { err('hazard floor in the landing zone'); dz = dx = 99; }
  }
  if (inZone(L.spawn, 'hazard')) err('spawn inside a hazard zone');
  for (const p of [{ x: L.relay.x, z: L.relay.z }, L.relay.interact]) {
    const i = idx(p);
    if (i >= 0 && hazardKinds.has(kind[i]!)) err('relay on a hazard tile');
    if (inZone(p, 'hazard')) err('relay inside a hazard zone');
  }
  for (const e of L.enemies) {
    if (!(ENEMY_IDS as readonly string[]).includes(e.id)) err(`unknown enemy id ${e.id}`);
    const i = idx(e);
    if (i < 0) { err(`enemy ${e.id} off map`); continue; }
    if (Math.hypot(e.x - L.spawn.x, e.z - L.spawn.z) < landR + 2 || L.regionGrid[i] === L.landing.region) err(`enemy ${e.id} (${e.group}) inside the landing zone`);
  }
  return { ok: errors.length === 0, errors };
}
