// Gate solutions: a short, satisfying visual sequence for every ability referenced in GATE_SOLUTIONS (plus the
// other `solves` entries), ending with scene.patchTiles(gate.cells, gate.patch) and an engine event.
//
//   performGateSolution(scene, gate, abilityId, doer): Co   — run it as a cutscene (scene.cutscene(...))
//   applySolvedGate(scene, gate, abilityId)                  — instant end state (re-entering a solved map)
//   setGateBlockers(scene, gateId, objects)                  — dynamic props (rubble, door, darkness, storm) the
//                                                              sequence removes when the gate opens
//
// Emits engine event 'gate:opened' { id, type, ability, doer } at the moment the tiles are patched.

import * as THREE from 'three';
import type { SfxId } from '../../contracts/audio';
import type { GateSite } from '../../contracts/gameplay';
import { ease, fadeIn, fadeOut, fxRandom, tween, walkTo, type Actor, type Co, type FootMat, type PropDef, type TileKind, type WorldScene } from '../../engine';
import { sequenceFor, type GateSequence } from './gatelogic';

// ───────────────────────────── blockers registry ─────────────────────────────
interface BlockerEntry {
  objects: THREE.Object3D[];
  cleanup?: () => void;
}
const BLOCKERS = new WeakMap<WorldScene, Map<string, BlockerEntry>>();

/**
 * Register the dynamic objects that visually block a gate (add them with scene.addProp so they can move).
 * performGateSolution animates them away (sink, blast, slide or dissolve) and frees them; `cleanup` runs then
 * too (stop storm emitters...).
 */
export function setGateBlockers(scene: WorldScene, gateId: string, objects: THREE.Object3D[], cleanup?: () => void): void {
  let m = BLOCKERS.get(scene);
  if (!m) BLOCKERS.set(scene, (m = new Map()));
  m.set(gateId, { objects, cleanup });
}

function takeBlockers(scene: WorldScene, gateId: string): THREE.Object3D[] {
  const m = BLOCKERS.get(scene);
  const e = m?.get(gateId);
  m?.delete(gateId);
  if (!e) return [];
  try {
    e.cleanup?.();
  } catch (err) {
    console.warn('[combat] gate blocker cleanup threw', err);
  }
  return e.objects;
}

/**
 * Build default blocker visuals for a GateSite from its type and props, as dynamic props, and register them
 * (so performGateSolution removes them): sealed door billboard, rubble chunks, a darkness volume, storm debris
 * with rain and smoke, and the pylon a Military robot topples. Liquids and chasms need none (tiles show them).
 * Returns the objects. Call it once after loadMap; skip it for gates that are already solved.
 */
export function addGateBlockers(scene: WorldScene, gate: GateSite): THREE.Object3D[] {
  const objs: THREE.Object3D[] = [];
  const m = scene.map;
  const add = (def: PropDef) => objs.push(scene.addProp({ ...def, collide: false } as PropDef));
  const cells = gate.cells.map((c) => ({ ...m.center(c.col, c.row) }));
  const props = (k: string) => gate.props.filter((p) => p.kind === k);
  let cleanup: (() => void) | undefined;
  switch (gate.type) {
    case 'door':
    case 'power': {
      const doors = props('door');
      if (doors.length) for (const d of doors) add({ type: 'billboard', x: d.x, z: d.z, sprite: 'prop_door_sealed' });
      else if (gate.type === 'door') for (const c of cells) add({ type: 'box', x: c.x, z: c.z, w: 1, d: 0.5, h: 2.2, tex: 't_metal_door' });
      break;
    }
    case 'rubble': {
      for (const r of props('rubble')) add({ type: 'extrude', x: r.x, z: r.z, sprite: 'prop_rubble', depth: 4 });
      cells.forEach((c, i) => add({ type: 'box', x: c.x, z: c.z, w: 0.92, d: 0.88, h: 0.55 + (i % 3) * 0.15, tex: 't_rubble' }));
      break;
    }
    case 'dark':
      for (const c of cells) add({ type: 'box', x: c.x, z: c.z, w: 1, d: 1, h: 2.4, color: '#070918' });
      break;
    case 'storm': {
      cells.forEach((c, i) => {
        if (i % 2 === 0) add({ type: 'box', x: c.x, z: c.z, w: 0.45, d: 0.45, h: 0.3, color: '#5b6378' });
      });
      const mx = cells.reduce((a, c) => a + c.x, 0) / Math.max(1, cells.length);
      const mz = cells.reduce((a, c) => a + c.z, 0) / Math.max(1, cells.length);
      const rad = Math.max(1, Math.sqrt(cells.length) * 0.8);
      const e1 = scene.particles.emitter('rain', { rate: 120, at: { x: mx, y: 5, z: mz }, radius: rad });
      const e2 = scene.particles.emitter('smoke', { rate: 10, at: { x: mx, y: 0.6, z: mz }, radius: rad });
      cleanup = () => {
        e1.stop();
        e2.stop();
      };
      break;
    }
    case 'chasm':
      for (const p of props('pylon')) add({ type: 'billboard', x: p.x, z: p.z, sprite: 'prop_pylon' });
      break;
    default:
      break;
  }
  setGateBlockers(scene, gate.id, objs, cleanup);
  return objs;
}

const warned = new Set<string>();
function warnOnce(key: string, msg: string): void {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(msg);
}

// ───────────────────────────── sequence context ─────────────────────────────
interface Cell {
  col: number;
  row: number;
  x: number;
  z: number;
  /** Distance along the crossing (0 = near edge). */
  t: number;
}

interface Ctx {
  scene: WorldScene;
  gate: GateSite;
  ability: string;
  doer: Actor;
  instant: boolean;
  cells: Cell[];
  /** Unit vector use → far. */
  ux: number;
  uz: number;
  /** Perpendicular (right of the crossing direction). */
  px: number;
  pz: number;
  h0: number;
  deck: number;
  mid: { x: number; z: number };
  box: { minX: number; maxX: number; minZ: number; maxZ: number };
  patched: boolean;
  owned: THREE.Object3D[];
}

function makeCtx(scene: WorldScene, gate: GateSite, ability: string, doer: Actor, instant: boolean): Ctx {
  const m = scene.map;
  let ux = gate.far.x - gate.use.x, uz = gate.far.z - gate.use.z;
  if (Math.hypot(ux, uz) < 0.01) {
    ux = gate.axis === 'x' ? 1 : 0;
    uz = gate.axis === 'z' ? -1 : 0;
  }
  const l = Math.hypot(ux, uz) || 1;
  ux /= l;
  uz /= l;
  const cells: Cell[] = gate.cells.map((c) => {
    const p = m.center(c.col, c.row);
    return { col: c.col, row: c.row, x: p.x, z: p.z, t: (p.x - gate.use.x) * ux + (p.z - gate.use.z) * uz };
  });
  cells.sort((a, b) => a.t - b.t);
  const xs = cells.map((c) => c.x), zs = cells.map((c) => c.z);
  const box = cells.length
    ? { minX: Math.min(...xs) - 0.5, maxX: Math.max(...xs) + 0.5, minZ: Math.min(...zs) - 0.5, maxZ: Math.max(...zs) + 0.5 }
    : { minX: gate.use.x - 0.5, maxX: gate.use.x + 0.5, minZ: gate.use.z - 0.5, maxZ: gate.use.z + 0.5 };
  const mid = cells.length ? { x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 } : { x: (gate.use.x + gate.far.x) / 2, z: (gate.use.z + gate.far.z) / 2 };
  const h0 = Math.max(0, m.heightAt(gate.use.x, gate.use.z));
  return {
    scene, gate, ability, doer, instant, cells, ux, uz, px: -uz, pz: ux, h0, deck: gate.patch.top ?? h0, mid, box,
    patched: false, owned: [],
  };
}

// ───────────────────────────── tiny helpers ─────────────────────────────
function* pause(c: Ctx, sec: number): Co {
  if (!c.instant && sec > 0) yield sec;
}

function* anim(c: Ctx, sec: number, fn: (k: number) => void, e = ease.inOut): Co {
  if (c.instant) {
    fn(1);
    return;
  }
  yield* tween(sec, fn, e);
}

function sfx(c: Ctx, id: SfxId, volume = 0.8, pitch = 1): void {
  if (c.instant) return;
  try {
    c.scene.audio.sfx(id, { volume, pitch });
  } catch (e) {
    console.warn('[combat] sfx failed', e);
  }
}

function burst(c: Ctx, preset: 'sparks' | 'smoke' | 'puff' | 'sparkles' | 'snow' | 'embers' | 'glitch' | 'rain' | 'dust', x: number, y: number, z: number, n: number, radius = 0.3, color?: string): void {
  if (c.instant) return;
  c.scene.particles.burst(preset, x, y, z, n, { radius, color });
}

function shake(c: Ctx, amount: number, sec: number): void {
  if (!c.instant) c.scene.camera.shake(amount, sec);
}

/** A textured/colored box via the engine prop builder (no collision). */
function block(c: Ctx, def: Omit<Extract<PropDef, { type: 'box' }>, 'type'>): THREE.Object3D {
  const o = c.scene.addProp({ type: 'box', collide: false, ...def });
  c.owned.push(o);
  return o;
}

/** A glowing basic mesh (beams, domes, batteries) parented to the scene root. */
function glowMesh(c: Ctx, geo: THREE.BufferGeometry, color: string, opacity: number, gain = 1.6, additive = true): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(gain),
    transparent: true,
    opacity,
    depthWrite: !additive,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 4;
  c.scene.root.add(m);
  c.owned.push(m);
  return m;
}

function solidMesh(c: Ctx, geo: THREE.BufferGeometry, color: string, emissive = 0): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.2, emissive: new THREE.Color(color), emissiveIntensity: emissive });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  c.scene.root.add(m);
  c.owned.push(m);
  return m;
}

function freeMesh(m: THREE.Object3D): void {
  m.removeFromParent();
  m.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (mat) for (const mm of Array.isArray(mat) ? mat : [mat]) mm.dispose();
  });
}

function beamBetween(m: THREE.Object3D, ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number): void {
  const len = Math.max(0.001, Math.hypot(bx - ax, by - ay, bz - az));
  m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  m.scale.set(w, w, len);
  m.lookAt(bx, by, bz);
}

function findProp(c: Ctx, kinds: string[]): { x: number; z: number } | null {
  for (const k of kinds) {
    const p = c.gate.props.find((q) => q.kind === k || q.kind === `prop_${k}`);
    if (p) return { x: p.x, z: p.z };
  }
  return null;
}

/** Walk (or glide, when no path) to a point. Skipped in instant mode. */
function* goTo(c: Ctx, a: Actor, x: number, z: number, glideSec = 0.6): Co {
  if (c.instant || a.removed) return;
  if (Math.hypot(a.x - x, a.z - z) < 0.35) return;
  const ok = yield* walkTo(a, x, z);
  if (!ok) {
    const sx = a.x, sz = a.z;
    if (Math.hypot(a.x - x, a.z - z) < 3) yield* tween(glideSec, (k) => a.place(sx + (x - sx) * k, sz + (z - sz) * k));
    else {
      c.scene.particles.burst('puff', a.x, a.y + 0.2, a.z, 8, { radius: 0.3 });
      a.place(x, z);
      c.scene.particles.burst('puff', a.x, a.y + 0.2, a.z, 8, { radius: 0.3 });
    }
  }
  a.vx = a.vz = 0;
}

/** Glide in a straight line (flying robots crossing a gap, zip lines). */
function* glide(c: Ctx, a: Actor, x: number, z: number, sec: number, lift = 0): Co {
  if (c.instant || a.removed) return;
  const sx = a.x, sz = a.z, h = a.hover;
  yield* tween(sec, (k) => {
    a.place(sx + (x - sx) * k, sz + (z - sz) * k);
    a.hover = h + Math.sin(k * Math.PI) * lift;
    a.vx = (x - sx) / sec;
    a.vz = (z - sz) / sec;
  });
  a.hover = h;
  a.vx = a.vz = 0;
}

function pose(c: Ctx, a: Actor): void {
  if (c.instant) return;
  a.play('ability', { restart: true, then: 'auto' });
}

function face(c: Ctx, a: Actor, p: { x: number; z: number }): void {
  if (!c.instant) a.face(p);
}

function patch(c: Ctx): void {
  if (c.patched) return;
  c.patched = true;
  c.scene.patchTiles(c.gate.cells, tilePatch(c.gate));
  if (c.instant) return; // applySolvedGate rebuilds a known state: no event
  try {
    c.scene.engine.events.emit('gate:opened', { id: c.gate.id, type: c.gate.type, ability: c.ability, doer: c.doer.id });
  } catch (e) {
    console.warn('[combat] gate:opened listener threw', e);
  }
}

const FOOT_MATS: readonly FootMat[] = ['hard', 'soft', 'metal', 'snow', 'sand', 'water'];

/** GateSite.patch with its footstep material narrowed to an engine FootMat (unknown → 'hard'). */
export function tilePatch(gate: GateSite): { kind?: TileKind; walk?: boolean; top?: number; mat?: FootMat } {
  const p = gate.patch;
  const out: { kind?: TileKind; walk?: boolean; top?: number; mat?: FootMat } = {};
  if (p.kind) out.kind = p.kind;
  if (p.walk !== undefined) out.walk = p.walk;
  if (p.top !== undefined) out.top = p.top;
  if (p.mat !== undefined) out.mat = (FOOT_MATS as readonly string[]).includes(p.mat) ? (p.mat as FootMat) : 'hard';
  return out;
}

type BlockerStyle = 'sink' | 'blast' | 'slide' | 'dissolve';

/** World-space center of an object (props from addProp are groups at the origin with world-space geometry). */
function centerOf(o: THREE.Object3D, fallback: { x: number; z: number }): { x: number; z: number } {
  const b = new THREE.Box3().setFromObject(o);
  if (b.isEmpty()) return fallback;
  const v = b.getCenter(new THREE.Vector3());
  return { x: v.x, z: v.z };
}

/** Animate the registered blockers away and free them. */
function* clearBlockers(c: Ctx, style: BlockerStyle, sec = 0.7): Co {
  const list = takeBlockers(c.scene, c.gate.id);
  if (!list.length) return;
  const start = list.map((o) => {
    const ctr = centerOf(o, c.mid);
    return { o, x: o.position.x, y: o.position.y, z: o.position.z, cx: ctr.x, cz: ctr.z, r: fxRandom() };
  });
  yield* anim(c, sec, (k) => {
    for (const s of start) {
      if (style === 'sink' || style === 'dissolve') s.o.position.y = s.y - k * (style === 'dissolve' ? 1.6 : 2.4);
      else if (style === 'slide') s.o.position.y = s.y + k * 2.6;
      else {
        s.o.position.x = s.x + (s.r - 0.5) * 4 * k;
        s.o.position.y = s.y + Math.sin(k * Math.PI) * 1.6 - k * 2.5;
        s.o.position.z = s.z + (s.r - 0.3) * 3 * k;
      }
    }
    if (style === 'dissolve' && !c.instant && fxRandom() < 0.4)
      for (const s of start) c.scene.particles.burst('smoke', s.cx, c.h0 + 0.4, s.cz, 1, { radius: 0.5 });
  }, style === 'blast' ? ease.out : ease.in);
  for (const s of start) c.scene.removeProp(s.o);
}

// ───────────────────────────── 3D progress bar ─────────────────────────────
interface Bar {
  set(k: number): void;
  free(): void;
}

function progressBar(c: Ctx, x: number, z: number, y: number, color: string): Bar {
  if (c.instant) return { set: () => {}, free: () => {} };
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const back = glowMesh(c, geo, '#141420', 0.85, 1, false);
  const fill = glowMesh(c, geo.clone(), color, 1, 2.2, true);
  const W = 1.4;
  back.scale.set(W + 0.08, 0.14, 0.06);
  back.position.set(x, y, z);
  fill.scale.set(0.001, 0.09, 0.08);
  fill.position.set(x - W / 2, y, z + 0.01);
  return {
    set: (k) => {
      const w = Math.max(0.001, W * Math.min(1, k));
      fill.scale.x = w;
      fill.position.x = x - W / 2 + w / 2;
    },
    free: () => {
      freeMesh(back);
      freeMesh(fill);
    },
  };
}

// ───────────────────────────── per-cell builders ─────────────────────────────
function* layDeck(c: Ctx, look: { tex?: string; color?: string; h: number; inset?: number; drop?: boolean; per?: number; sound?: SfxId; fxColor?: string }): Co {
  const inset = look.inset ?? 0;
  for (const cell of c.cells) {
    const y = c.deck - look.h;
    const o = block(c, { x: cell.x, z: cell.z, w: 1 - inset, d: 1 - inset, h: look.h, y, tex: look.tex, color: look.color });
    if (!c.instant) {
      const from = look.drop === false ? -0.6 : 1.6;
      o.position.y = from;
      burst(c, 'sparks', cell.x, c.deck + 0.1, cell.z, 6, 0.4, look.fxColor);
      sfx(c, look.sound ?? 'build', 0.5, 0.9 + fxRandom() * 0.3);
      yield* anim(c, 0.16, (k) => (o.position.y = from * (1 - k)), ease.in);
      burst(c, 'puff', cell.x, c.deck + 0.05, cell.z, 3, 0.4);
      yield* pause(c, look.per ?? 0.06);
    }
  }
}

/** Rails or wall panels along both sides of the crossing. */
function sideRails(c: Ctx, look: { tex?: string; color?: string; h: number; thick: number; glow?: number; y?: number }): THREE.Object3D[] {
  const b = c.box;
  const out: THREE.Object3D[] = [];
  const y = look.y ?? c.deck;
  if (c.gate.axis === 'z') {
    const len = b.maxZ - b.minZ, cz = (b.minZ + b.maxZ) / 2;
    for (const x of [b.minX + look.thick / 2, b.maxX - look.thick / 2])
      out.push(block(c, { x, z: cz, w: look.thick, d: len, h: look.h, y, tex: look.tex, color: look.color, glow: look.glow }));
  } else {
    const len = b.maxX - b.minX, cx = (b.minX + b.maxX) / 2;
    for (const z of [b.minZ + look.thick / 2, b.maxZ - look.thick / 2])
      out.push(block(c, { x: cx, z, w: len, d: look.thick, h: look.h, y, tex: look.tex, color: look.color, glow: look.glow }));
  }
  return out;
}

function* rise(c: Ctx, objs: THREE.Object3D[], depth: number, sec: number): Co {
  for (const o of objs) o.position.y = -depth;
  yield* anim(c, sec, (k) => {
    for (const o of objs) o.position.y = -depth * (1 - k);
  }, ease.out);
}

// ───────────────────────────── sequences ─────────────────────────────
function* seqBuild(c: Ctx, kind: 'bridge' | 'pontoon' | 'platform'): Co {
  const a = c.doer;
  yield* goTo(c, a, c.gate.use.x - c.ux * 0.3 + c.px * 0.6, c.gate.use.z - c.uz * 0.3 + c.pz * 0.6);
  face(c, a, c.mid);
  pose(c, a);
  sfx(c, 'build', 0.8);
  burst(c, 'sparks', a.x, a.y + 0.6, a.z, 10, 0.2);
  yield* pause(c, 0.35);
  if (kind === 'pontoon') {
    // floats first, then the deck
    for (const cell of c.cells) {
      const f = block(c, { x: cell.x, z: cell.z, w: 0.82, d: 0.5, h: 0.32, y: c.deck - 0.42, color: '#ff8a3d' });
      if (!c.instant) {
        f.position.y = -0.5;
        burst(c, 'puff', cell.x, c.deck, cell.z, 4, 0.4, '#c8f8ff');
        yield* anim(c, 0.12, (k) => (f.position.y = -0.5 * (1 - k)), ease.outBack);
      }
    }
    sfx(c, 'step_water', 0.8);
    yield* layDeck(c, { tex: 't_metal_floor', h: 0.1, inset: 0.04, sound: 'build' });
  } else if (kind === 'platform') {
    for (const cell of c.cells) burst(c, 'smoke', cell.x, c.deck, cell.z, 3, 0.4);
    yield* layDeck(c, { tex: 't_metal_floor', h: 0.22, inset: 0.06, sound: 'build', drop: true });
    sideRails(c, { color: '#c4531e', h: 0.12, thick: 0.08, y: c.deck });
  } else {
    yield* layDeck(c, { tex: 't_metal_floor', h: 0.14 });
    const rails = sideRails(c, { color: '#c4531e', h: 0.32, thick: 0.08, y: c.deck });
    yield* rise(c, rails, 0.4, 0.25);
  }
  patch(c);
  sfx(c, 'system_repaired', 0.7);
  burst(c, 'sparkles', c.mid.x, c.deck + 0.4, c.mid.z, 16, 0.9, '#ffc08a');
  yield* pause(c, 0.3);
}

function* seqWindbreak(c: Ctx, fortify: boolean): Co {
  const a = c.doer;
  yield* goTo(c, a, c.gate.use.x + c.px * 0.6, c.gate.use.z + c.pz * 0.6);
  face(c, a, c.mid);
  pose(c, a);
  sfx(c, fortify ? 'shield_up' : 'build', 0.8);
  yield* pause(c, 0.3);
  const walls = fortify
    ? sideRails(c, { color: '#2fb7d6', h: 1.5, thick: 0.12, glow: 1.4 })
    : sideRails(c, { tex: 't_colony_wall', h: 1.5, thick: 0.18 });
  if (!c.instant) for (const cell of c.cells) burst(c, 'sparks', cell.x, c.deck + 0.2, cell.z, 4, 0.5, fortify ? '#6fe6ff' : undefined);
  yield* rise(c, walls, 1.6, 0.55);
  shake(c, 0.08, 0.2);
  yield* clearBlockers(c, 'dissolve', 0.8);
  patch(c);
  burst(c, 'sparkles', c.mid.x, c.deck + 0.8, c.mid.z, 14, 1);
  yield* pause(c, 0.3);
}

function* seqZip(c: Ctx): Co {
  const robot = c.doer;
  const player = c.scene.player;
  const top = 1.5;
  // posts on both sides
  const postGeo = new THREE.CylinderGeometry(0.07, 0.09, top, 8);
  const p1 = solidMesh(c, postGeo, '#6a3fb5', 0.3);
  const p2 = solidMesh(c, postGeo.clone(), '#6a3fb5', 0.3);
  const ax = c.gate.use.x + c.px * 0.7, az = c.gate.use.z + c.pz * 0.7;
  const bx = c.gate.far.x + c.px * 0.7, bz = c.gate.far.z + c.pz * 0.7;
  p1.position.set(ax, c.h0 + top / 2, az);
  p2.position.set(bx, c.deck + top / 2, bz);
  yield* goTo(c, robot, c.gate.use.x - c.px * 0.6, c.gate.use.z - c.pz * 0.6);
  pose(c, robot);
  sfx(c, 'tether', 0.9);
  burst(c, 'sparkles', robot.x, robot.y + 0.8, robot.z, 8, 0.3, '#9c6bff');
  // fly across trailing the line
  const line = glowMesh(c, new THREE.BoxGeometry(1, 1, 1), '#9c6bff', 0.9, 2);
  const sx = robot.x, sz = robot.z;
  if (!c.instant) {
    const trail = c.scene.particles.emitter('sparkles', { rate: 30, at: () => ({ x: robot.x, y: robot.y + robot.hover + 0.4, z: robot.z }), radius: 0.15, color: '#d2b8ff' });
    const h = robot.hover;
    yield* tween(0.9, (k) => {
      robot.place(sx + (bx - sx) * k, sz + (bz - sz) * k);
      robot.hover = Math.max(h, 0.6) + Math.sin(k * Math.PI) * 0.6;
      beamBetween(line, ax, c.h0 + top, az, robot.x, robot.y + robot.hover + 0.4, robot.z, 0.05);
    });
    robot.hover = h;
    trail.stop();
  }
  beamBetween(line, ax, c.h0 + top, az, bx, c.deck + top, bz, 0.05);
  burst(c, 'sparks', bx, c.deck + top, bz, 14, 0.2);
  sfx(c, 'tether', 0.7, 1.4);
  shake(c, 0.05, 0.15);
  // the walkway (patched before anyone crosses so ground heights stay sane)
  yield* layDeck(c, { color: '#3b1f6b', h: 0.08, inset: 0.4, drop: false, per: 0.02, sound: 'step_metal' });
  patch(c);
  if (player && !c.instant && player !== robot) {
    yield* goTo(c, player, c.gate.use.x, c.gate.use.z);
    sfx(c, 'dash', 0.8, 0.8);
    burst(c, 'puff', player.x, player.y, player.z, 6, 0.3);
    yield* glide(c, player, c.gate.far.x, c.gate.far.z, 0.8, 0.5);
    burst(c, 'puff', player.x, player.y, player.z, 6, 0.3);
    sfx(c, 'step_metal', 0.8);
  }
  yield* pause(c, 0.2);
}

function* seqIce(c: Ctx, kind: 'freeze' | 'cool' | 'calm'): Co {
  const a = c.doer;
  yield* goTo(c, a, c.gate.use.x + c.px * 0.6, c.gate.use.z + c.pz * 0.6);
  face(c, a, c.mid);
  pose(c, a);
  sfx(c, 'weather', 0.9);
  const col = kind === 'freeze' ? '#c8f8ff' : kind === 'cool' ? '#ffb85c' : '#6fe6ff';
  burst(c, 'sparkles', a.x, a.y + 0.8, a.z, 12, 0.3, col);
  // weather front sweeps across the cells
  if (!c.instant) {
    const r = glowMesh(c, new THREE.RingGeometry(0.85, 1, 40), col, 0.8, 1.8);
    r.rotation.x = -Math.PI / 2;
    r.position.set(c.mid.x, c.deck + 0.08, c.mid.z);
    yield* tween(0.6, (k) => {
      r.scale.setScalar(0.2 + k * (Math.max(c.box.maxX - c.box.minX, c.box.maxZ - c.box.minZ) * 0.7 + 1));
      (r.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k);
    }, ease.out);
    freeMesh(r);
  }
  if (kind === 'calm') {
    for (let i = 0; i < 3 && !c.instant; i++) {
      for (const cell of c.cells) burst(c, 'rain', cell.x, c.deck + 3, cell.z, 4, 0.5);
      yield* pause(c, 0.25);
    }
    yield* clearBlockers(c, 'dissolve', 0.9);
    patch(c);
    for (const cell of c.cells) burst(c, 'sparkles', cell.x, c.deck + 0.6, cell.z, 4, 0.5);
    sfx(c, 'system_repaired', 0.6);
    yield* pause(c, 0.3);
    return;
  }
  for (const cell of c.cells) {
    if (kind === 'freeze') {
      burst(c, 'snow', cell.x, c.deck + 0.8, cell.z, 10, 0.5);
      const o = block(c, { x: cell.x, z: cell.z, w: 1, d: 1, h: 0.12, y: c.deck - 0.12, tex: 't_ice' });
      if (!c.instant) {
        o.position.y = -0.25;
        yield* anim(c, 0.12, (k) => (o.position.y = -0.25 * (1 - k)), ease.out);
        sfx(c, 'step_snow', 0.5, 1.3);
      }
    } else {
      burst(c, 'smoke', cell.x, c.deck + 0.1, cell.z, 6, 0.45);
      burst(c, 'rain', cell.x, c.deck + 2.5, cell.z, 5, 0.5);
      const o = block(c, { x: cell.x, z: cell.z, w: 1, d: 1, h: 0.14, y: c.deck - 0.14, tex: 't_moon_regolith_dark' });
      if (!c.instant) {
        o.position.y = -0.3;
        yield* anim(c, 0.14, (k) => (o.position.y = -0.3 * (1 - k)), ease.out);
      }
    }
    yield* pause(c, 0.05);
  }
  patch(c);
  sfx(c, kind === 'freeze' ? 'step_snow' : 'explosion_small', 0.6, kind === 'freeze' ? 0.7 : 1.4);
  burst(c, 'sparkles', c.mid.x, c.deck + 0.4, c.mid.z, 14, 0.8, col);
  yield* pause(c, 0.3);
}

function* seqExperiment(c: Ctx, kind: 'foam' | 'catalyst' | 'battery'): Co {
  const a = c.doer;
  const target = kind === 'battery' ? findProp(c, ['junction', 'terminal', 'lift', 'door', 'generator']) ?? c.mid : c.mid;
  const stand = kind === 'battery'
    ? { x: target.x - c.ux * 0.9 + c.px * 0.5, z: target.z - c.uz * 0.9 + c.pz * 0.5 }
    : { x: c.gate.use.x + c.px * 0.6, z: c.gate.use.z + c.pz * 0.6 };
  yield* goTo(c, a, stand.x, stand.z);
  face(c, a, target);
  pose(c, a);
  sfx(c, 'scan', 0.7);
  burst(c, 'sparkles', a.x, a.y + 0.7, a.z, 10, 0.3, '#a6e07a');
  yield* pause(c, 0.4);
  if (kind === 'foam') {
    sfx(c, 'weather', 0.6, 1.5);
    for (const cell of c.cells) {
      burst(c, 'puff', cell.x, c.deck, cell.z, 10, 0.5, '#d8f0c8');
      const blobs: THREE.Object3D[] = [];
      blobs.push(block(c, { x: cell.x, z: cell.z, w: 1, d: 1, h: 0.18, y: c.deck - 0.18, color: '#d8f0c8' }));
      const j = (fxRandom() - 0.5) * 0.4;
      blobs.push(block(c, { x: cell.x + j, z: cell.z - j, w: 0.45, d: 0.4, h: 0.1, y: c.deck - 0.04, color: '#a6e07a' }));
      if (!c.instant) {
        for (const b of blobs) b.position.y = -0.4;
        yield* anim(c, 0.14, (k) => {
          for (const b of blobs) b.position.y = -0.4 * (1 - k);
        }, ease.outBack);
      }
      yield* pause(c, 0.04);
    }
    patch(c);
  } else if (kind === 'catalyst') {
    // a vial arcs into the rubble, then it fizzes away
    if (!c.instant) {
      const vial = glowMesh(c, new THREE.BoxGeometry(0.16, 0.24, 0.16), '#5fb34a', 1, 2.2);
      const sx = a.x, sz = a.z, sy = a.y + 0.8;
      yield* tween(0.5, (k) => vial.position.set(sx + (c.mid.x - sx) * k, sy + Math.sin(k * Math.PI) * 1.4 - k * 0.5, sz + (c.mid.z - sz) * k), ease.linear);
      freeMesh(vial);
    }
    sfx(c, 'stasis', 0.8, 0.6);
    for (let i = 0; i < 5 && !c.instant; i++) {
      for (const cell of c.cells) burst(c, 'sparkles', cell.x, c.deck + 0.4, cell.z, 3, 0.5, '#a6e07a');
      burst(c, 'smoke', c.mid.x, c.deck + 0.3, c.mid.z, 6, 0.8);
      yield* pause(c, 0.16);
    }
    yield* clearBlockers(c, 'dissolve', 1.0);
    patch(c);
  } else {
    // bio-battery hooked to the dead machine
    const bat = glowMesh(c, new THREE.BoxGeometry(0.26, 0.36, 0.26), '#5fb34a', 1, 2.4, false);
    bat.position.set(target.x - c.ux * 0.45, c.h0 + 0.18, target.z - c.uz * 0.45);
    if (!c.instant) {
      const arcs: THREE.Mesh[] = [];
      for (let i = 0; i < 3; i++) arcs.push(glowMesh(c, new THREE.BoxGeometry(1, 1, 1), '#a6e07a', 0.9, 2.4));
      for (let f = 0; f < 10; f++) {
        for (const m of arcs)
          beamBetween(m, bat.position.x, bat.position.y + 0.15, bat.position.z, target.x + (fxRandom() - 0.5) * 0.6, c.h0 + 0.3 + fxRandom() * 1.2, target.z + (fxRandom() - 0.5) * 0.6, 0.035);
        if (f % 3 === 0) sfx(c, 'static_burst', 0.25, 1.6);
        burst(c, 'sparks', target.x, c.h0 + 0.8, target.z, 3, 0.4, '#a6e07a');
        yield* pause(c, 0.08);
      }
      for (const m of arcs) freeMesh(m);
    }
    sfx(c, 'system_repaired', 0.9);
    yield* clearBlockers(c, 'slide', 0.6);
    patch(c);
    burst(c, 'sparkles', target.x, c.h0 + 1, target.z, 16, 0.6, '#a6e07a');
  }
  burst(c, 'sparkles', c.mid.x, c.deck + 0.4, c.mid.z, 12, 0.8, '#a6e07a');
  yield* pause(c, 0.3);
}

function* explode(c: Ctx, x: number, y: number, z: number, big: boolean): Co {
  if (c.instant) return;
  sfx(c, big ? 'explosion_big' : 'explosion_small', 1);
  burst(c, 'sparks', x, y + 0.3, z, big ? 30 : 16, 0.5);
  burst(c, 'smoke', x, y + 0.3, z, big ? 24 : 12, big ? 1.1 : 0.7);
  burst(c, 'embers', x, y + 0.2, z, 10, 0.6);
  shake(c, big ? 0.35 : 0.18, big ? 0.5 : 0.3);
  const light = c.scene.renderer.allocLight(x, y + 1, z, '#ffb85c', 12, 7);
  const ring = glowMesh(c, new THREE.RingGeometry(0.8, 1, 40), '#ffb85c', 1, 2.2);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, y + 0.06, z);
  yield* tween(0.35, (k) => {
    ring.scale.setScalar(0.3 + k * (big ? 3 : 2));
    (ring.material as THREE.MeshBasicMaterial).opacity = 1 - k;
    if (light) light.intensity = 12 * (1 - k);
  }, ease.out);
  freeMesh(ring);
  if (light) c.scene.renderer.releaseLight(light);
}

function* seqDemolish(c: Ctx, kind: 'blast' | 'topple'): Co {
  const a = c.doer;
  if (kind === 'blast') {
    yield* goTo(c, a, c.gate.use.x - c.ux * 0.8 + c.px * 0.4, c.gate.use.z - c.uz * 0.8 + c.pz * 0.4);
    face(c, a, c.mid);
    pose(c, a);
    yield* pause(c, 0.25);
    sfx(c, 'cannon', 1);
    if (!c.instant) {
      const shell = glowMesh(c, new THREE.BoxGeometry(0.2, 0.2, 0.2), '#ffb85c', 1, 2.6);
      const sx = a.x, sz = a.z, sy = a.y + 1.2;
      yield* tween(0.28, (k) => shell.position.set(sx + (c.mid.x - sx) * k, sy + (c.h0 + 0.6 - sy) * k, sz + (c.mid.z - sz) * k), ease.linear);
      freeMesh(shell);
    }
    yield* explode(c, c.mid.x, c.h0, c.mid.z, true);
    sfx(c, 'demolish', 0.9);
    yield* clearBlockers(c, 'blast', 0.7);
    // a little debris stays
    for (let i = 0; i < 4; i++) {
      const cell = c.cells[i % Math.max(1, c.cells.length)] ?? { x: c.mid.x, z: c.mid.z };
      const s = 0.18 + fxRandom() * 0.18;
      block(c, { x: cell.x + c.px * (fxRandom() - 0.5) * 1.6 + c.px * 0.5, z: cell.z + c.pz * (fxRandom() - 0.5) * 1.6, w: s, d: s, h: s * 0.7, y: c.h0, color: '#6c6980' });
    }
    patch(c);
    yield* pause(c, 0.4);
    return;
  }
  // topple a pylon across the chasm
  const span = Math.max(1.5, (c.cells.length ? c.cells[c.cells.length - 1].t - c.cells[0].t : 1) + 2.2);
  const near = c.cells[0] ?? { x: c.gate.use.x, z: c.gate.use.z };
  const pyl = findProp(c, ['pylon']);
  const baseX = pyl?.x ?? near.x - c.ux * 0.9, baseZ = pyl?.z ?? near.z - c.uz * 0.9;
  // hide any registered pylon blocker: ours replaces it
  for (const o of takeBlockers(c.scene, c.gate.id)) c.scene.removeProp(o);
  const T = 0.85;
  const pivot = new THREE.Group();
  pivot.position.set(baseX, c.h0 - T + 0.06, baseZ);
  c.scene.root.add(pivot);
  c.owned.push(pivot);
  const body = solidMesh(c, new THREE.BoxGeometry(T, span, T), '#a9b4c9', 0.05);
  body.removeFromParent();
  body.position.set(0, span / 2, 0);
  pivot.add(body);
  const stripe = solidMesh(c, new THREE.BoxGeometry(T + 0.02, 0.2, T + 0.02), '#ff5a5f', 0.6);
  stripe.removeFromParent();
  stripe.position.set(0, span - 0.3, 0);
  pivot.add(stripe);
  // rotation that lays +Y along the crossing direction (rotate about the axis perpendicular to it)
  const axis = new THREE.Vector3(c.uz, 0, -c.ux).normalize();
  const fall = (k: number): void => {
    pivot.quaternion.setFromAxisAngle(axis, (Math.PI / 2) * k);
  };
  // direction check: +Y rotated about (uz, 0, -ux) by +90° points along (ux, 0, uz)
  if (!c.instant) {
    yield* goTo(c, a, c.gate.use.x + c.px * 1.2, c.gate.use.z + c.pz * 1.2);
    face(c, a, { x: baseX, z: baseZ });
    pose(c, a);
    yield* pause(c, 0.3);
    sfx(c, 'cannon', 1);
    yield* explode(c, baseX, c.h0, baseZ, false);
    sfx(c, 'demolish', 0.8);
    yield* tween(0.35, (k) => fall(0.06 * Math.sin(k * Math.PI * 3)), ease.linear);
    yield* tween(1.0, (k) => fall(k), ease.in);
    shake(c, 0.3, 0.45);
    sfx(c, 'explosion_small', 0.9, 0.6);
    for (const cell of c.cells) burst(c, 'puff', cell.x, c.deck + 0.1, cell.z, 6, 0.5);
    burst(c, 'smoke', c.mid.x, c.deck, c.mid.z, 14, 1);
  } else fall(1);
  patch(c);
  yield* pause(c, 0.4);
}

function* seqWork(c: Ctx, kind: 'dismantle' | 'hack' | 'patch'): Co {
  const a = c.doer;
  const spot = kind === 'dismantle' ? c.gate.use : findProp(c, kind === 'hack' ? ['terminal', 'door'] : ['junction', 'terminal', 'lift', 'generator', 'door']) ?? c.gate.use;
  const stand = kind === 'dismantle' ? c.gate.use : { x: spot.x - c.ux * 0.7, z: spot.z - c.uz * 0.7 };
  yield* goTo(c, a, stand.x, stand.z);
  face(c, a, kind === 'dismantle' ? c.mid : spot);
  const dur = kind === 'dismantle' ? 4 : kind === 'hack' ? 2.4 : 1.6;
  const color = kind === 'hack' ? '#6fe6ff' : '#ff8a3d';
  const bx = kind === 'dismantle' ? c.mid.x : spot.x, bz = kind === 'dismantle' ? c.mid.z : spot.z;
  const bar = progressBar(c, bx, bz, c.h0 + 2.2, color);
  const blockers = kind === 'dismantle' ? takeBlockers(c.scene, c.gate.id) : [];
  const gone = new Set<number>();
  if (!c.instant) {
    let tick = 0;
    yield* tween(dur, (k) => {
      bar.set(k);
      tick++;
      if (kind === 'hack') {
        if (tick % 9 === 0) {
          sfx(c, 'ui_type', 0.4, 1 + fxRandom() * 0.6);
          burst(c, 'glitch', spot.x, c.h0 + 0.8, spot.z, 3, 0.3);
        }
      } else if (tick % (kind === 'dismantle' ? 24 : 14) === 0) {
        sfx(c, 'build', 0.6, 0.8 + fxRandom() * 0.5);
        const cell = c.cells[Math.floor(fxRandom() * c.cells.length)] ?? spot;
        burst(c, 'sparks', kind === 'dismantle' ? cell.x : spot.x, c.h0 + 0.6, kind === 'dismantle' ? cell.z : spot.z, 8, 0.3);
        a.play('ability', { restart: true, then: 'auto' });
      }
      // dismantle: pieces drop away one by one
      for (let i = 0; i < blockers.length; i++) {
        if (gone.has(i) || k < (i + 1) / (blockers.length + 1)) continue;
        gone.add(i);
        const o = blockers[i];
        const ctr = centerOf(o, c.mid);
        burst(c, 'puff', ctr.x, c.h0 + 0.3, ctr.z, 6, 0.5);
        burst(c, 'sparks', ctr.x, c.h0 + 0.5, ctr.z, 5, 0.3);
        o.position.y = -3;
      }
    }, ease.linear);
  }
  bar.free();
  for (const o of blockers) c.scene.removeProp(o);
  if (kind === 'hack') {
    sfx(c, 'relay_lock', 0.8);
    sfx(c, 'door_open', 0.9);
    yield* clearBlockers(c, 'slide', 0.6);
  } else if (kind === 'patch') {
    sfx(c, 'system_repaired', 0.9);
    const glow = glowMesh(c, new THREE.BoxGeometry(0.22, 0.22, 0.22), '#5fb34a', 1, 2.4, false);
    glow.position.set(spot.x, c.h0 + 1.3, spot.z);
    burst(c, 'sparkles', spot.x, c.h0 + 1.2, spot.z, 14, 0.4, '#a6e07a');
    yield* clearBlockers(c, 'slide', 0.6);
  } else {
    yield* clearBlockers(c, 'sink', 0.4);
    sfx(c, 'demolish', 0.5, 1.3);
  }
  patch(c);
  burst(c, 'sparkles', c.mid.x, c.deck + 0.5, c.mid.z, 12, 0.8);
  yield* pause(c, 0.3);
}

function* seqVent(c: Ctx): Co {
  const a = c.doer;
  const vent = findProp(c, ['vent']) ?? { x: c.gate.use.x + c.px * 1.4, z: c.gate.use.z + c.pz * 1.4 };
  if (!c.instant) {
    yield* goTo(c, a, vent.x - c.ux * 0.4, vent.z - c.uz * 0.4);
    face(c, a, vent);
    sfx(c, 'step_metal', 0.8, 1.2);
    burst(c, 'puff', vent.x, c.h0 + 0.2, vent.z, 8, 0.3);
    a.hide();
    for (let i = 0; i < 4; i++) {
      sfx(c, 'step_metal', 0.4, 0.8 + i * 0.1);
      burst(c, 'dust', vent.x + c.ux * (i * 0.6), c.h0 + 0.1, vent.z + c.uz * (i * 0.6), 3, 0.3);
      yield* pause(c, 0.3);
    }
    const exit = findProp(c, ['vent_exit']) ?? c.gate.far;
    a.place(exit.x, exit.z);
    a.show();
    burst(c, 'puff', a.x, a.y + 0.2, a.z, 8, 0.3);
    sfx(c, 'step_metal', 0.8);
    a.face({ x: c.mid.x, z: c.mid.z });
    yield* pause(c, 0.3);
    sfx(c, 'demolish', 0.6, 1.4);
  }
  yield* clearBlockers(c, 'sink', 0.6);
  patch(c);
  burst(c, 'puff', c.mid.x, c.deck + 0.2, c.mid.z, 10, 0.8);
  yield* pause(c, 0.2);
}

function* seqTrack(c: Ctx): Co {
  const a = c.doer;
  let card = findProp(c, ['keycard']);
  if (!card) {
    // nearest walkable spot to the side of the door
    for (const s of [1, -1]) {
      const p = { x: c.gate.use.x + c.px * 3.5 * s - c.ux * 1.5, z: c.gate.use.z + c.pz * 3.5 * s - c.uz * 1.5 };
      const t = c.scene.map.tileAt(p.x, p.z);
      if (t && t.walk) {
        card = p;
        break;
      }
    }
    card = card ?? { x: c.gate.use.x - c.ux * 2, z: c.gate.use.z - c.uz * 2 };
  }
  if (!c.instant) {
    sfx(c, 'scan', 0.7);
    // footprints light up along the trail (planetgen 'tracks' points, else a straight line), door to keycard
    let pts = c.gate.props.filter((p) => p.kind === 'tracks').map((p) => ({ x: p.x, z: p.z }));
    if (pts.length) {
      const u = c.gate.use;
      pts.sort((p, q) => Math.hypot(p.x - u.x, p.z - u.z) - Math.hypot(q.x - u.x, q.z - u.z));
    } else {
      const sx = a.x, sz = a.z, d = Math.hypot(card.x - sx, card.z - sz);
      const n = Math.max(3, Math.floor(d / 0.9));
      for (let i = 1; i <= n; i++) pts.push({ x: sx + ((card.x - sx) * i) / (n + 1), z: sz + ((card.z - sz) * i) / (n + 1) });
    }
    let prev = { x: a.x, z: a.z };
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const ang = Math.atan2(p.x - prev.x, p.z - prev.z);
      for (const side of [-1, 1]) {
        const fp = glowMesh(c, new THREE.BoxGeometry(0.14, 0.02, 0.22), '#9c6bff', 0.85, 1.5);
        const fx = p.x + Math.cos(ang) * 0.1 * side + Math.sin(ang) * 0.18 * side;
        const fz = p.z - Math.sin(ang) * 0.1 * side + Math.cos(ang) * 0.18 * side;
        fp.position.set(fx, c.scene.map.heightAt(fx, fz) + 0.03, fz);
        fp.rotation.y = ang;
      }
      if (i % 3 === 0) burst(c, 'sparkles', p.x, c.h0 + 0.1, p.z, 2, 0.1, '#d2b8ff');
      prev = p;
      yield* pause(c, 0.06);
    }
  }
  const glow = glowMesh(c, new THREE.BoxGeometry(0.22, 0.04, 0.3), '#ffb85c', 1, 2.6, false);
  glow.position.set(card.x, c.scene.map.heightAt(card.x, card.z) + 0.25, card.z);
  if (!c.instant) {
    burst(c, 'sparkles', card.x, c.h0 + 0.4, card.z, 10, 0.2, '#ffe2a8');
    if (Math.hypot(card.x - a.x, card.z - a.z) > 7) {
      // a long trail: follow it off-screen (fade), pick the card up, come back
      yield* fadeOut(0.3);
      a.place(card.x, card.z);
      c.scene.camera.snap();
      yield* fadeIn(0.3);
      sfx(c, 'pickup', 0.9);
      burst(c, 'sparkles', card.x, c.h0 + 0.5, card.z, 14, 0.3, '#ffe2a8');
      freeMesh(glow);
      yield* pause(c, 0.5);
      yield* fadeOut(0.3);
      a.place(c.gate.use.x, c.gate.use.z);
      c.scene.camera.snap();
      yield* fadeIn(0.3);
    } else {
      yield* goTo(c, a, card.x, card.z);
      sfx(c, 'pickup', 0.9);
      burst(c, 'sparkles', card.x, c.h0 + 0.5, card.z, 14, 0.3, '#ffe2a8');
      freeMesh(glow);
      yield* pause(c, 0.25);
      yield* goTo(c, a, c.gate.use.x, c.gate.use.z);
    }
    face(c, a, c.mid);
    sfx(c, 'relay_lock', 0.7);
  } else freeMesh(glow);
  sfx(c, 'door_open', 0.9);
  yield* clearBlockers(c, 'slide', 0.6);
  patch(c);
  yield* pause(c, 0.2);
}

function* seqBreach(c: Ctx): Co {
  const a = c.doer;
  yield* goTo(c, a, c.gate.use.x, c.gate.use.z);
  face(c, a, c.mid);
  const cx = c.gate.use.x + (c.mid.x - c.gate.use.x) * 0.6, cz = c.gate.use.z + (c.mid.z - c.gate.use.z) * 0.6;
  if (!c.instant) {
    const charge = glowMesh(c, new THREE.BoxGeometry(0.24, 0.3, 0.12), '#c42a3c', 1, 1, false);
    charge.position.set(cx, c.h0 + 0.5, cz);
    const led = glowMesh(c, new THREE.BoxGeometry(0.07, 0.07, 0.07), '#ff5a5f', 1, 3);
    led.position.set(cx, c.h0 + 0.7, cz);
    sfx(c, 'build', 0.6, 1.5);
    yield* pause(c, 0.25);
    yield* goTo(c, a, c.gate.use.x - c.ux * 1.8, c.gate.use.z - c.uz * 1.8);
    face(c, a, c.mid);
    for (const gap of [0.45, 0.32, 0.2, 0.12]) {
      led.visible = true;
      sfx(c, 'ui_move', 0.7, 1.6);
      yield* pause(c, gap / 2);
      led.visible = false;
      yield* pause(c, gap / 2);
    }
    freeMesh(charge);
    freeMesh(led);
    c.scene.ui.flash('#ffe2a8', 0.15);
  }
  yield* explode(c, cx, c.h0, cz, true);
  yield* clearBlockers(c, 'blast', 0.6);
  patch(c);
  burst(c, 'smoke', c.mid.x, c.deck + 0.3, c.mid.z, 14, 1);
  yield* pause(c, 0.4);
}

function* seqDark(c: Ctx, kind: 'recon' | 'light'): Co {
  const a = c.doer;
  if (kind === 'recon') {
    yield* goTo(c, a, c.gate.use.x, c.gate.use.z);
    pose(c, a);
    sfx(c, 'thrusters', 0.8, 1.3);
    const sx = a.x, sz = a.z, h = a.hover;
    const ex = c.gate.far.x + c.ux * 2.5, ez = c.gate.far.z + c.uz * 2.5;
    if (!c.instant) {
      const trail = c.scene.particles.emitter('sparkles', { rate: 26, at: () => ({ x: a.x, y: a.y + a.hover + 0.3, z: a.z }), radius: 0.2, color: '#d2b8ff' });
      let pinged = 0;
      yield* tween(1.3, (k) => {
        a.place(sx + (ex - sx) * k, sz + (ez - sz) * k);
        a.hover = Math.max(h, 0.6) + Math.sin(k * Math.PI) * 1.2;
        if (k > pinged / 3 && pinged < 3) {
          pinged++;
          sfx(c, 'scan', 0.6, 0.9 + pinged * 0.1);
          c.scene.particles.burst('sparkles', a.x, c.deck + 0.3, a.z, 12, { radius: 1.4, color: '#d2b8ff' });
        }
      }, ease.inOut);
      trail.stop();
    }
    yield* clearBlockers(c, 'dissolve', 0.7);
    patch(c);
    if (!c.instant) {
      yield* tween(0.9, (k) => {
        a.place(ex + (sx - ex) * k, ez + (sz - ez) * k);
        a.hover = Math.max(h, 0.6) + Math.sin(k * Math.PI) * 0.6;
      });
      a.hover = h;
    }
  } else {
    yield* goTo(c, a, c.gate.use.x, c.gate.use.z);
    face(c, a, c.mid);
    sfx(c, 'scan', 0.9);
    if (!c.instant) {
      const light = c.scene.renderer.allocLight(a.x, a.y + 1.2, a.z, '#6fe6ff', 6, 8);
      const beams: THREE.Mesh[] = [];
      for (let i = 0; i < 3; i++) beams.push(glowMesh(c, new THREE.BoxGeometry(1, 1, 1), '#6fe6ff', 0.35, 1.4));
      yield* tween(1.2, (k) => {
        for (let i = 0; i < beams.length; i++) {
          const off = (i - 1) * 0.6;
          const tx = a.x + (c.mid.x - a.x) * (0.3 + k * 1.2) + c.px * off, tz = a.z + (c.mid.z - a.z) * (0.3 + k * 1.2) + c.pz * off;
          beamBetween(beams[i], a.x, a.y + 0.9, a.z, tx, c.deck + 0.1, tz, 0.08);
        }
        if (light) light.position.set(a.x + (c.mid.x - a.x) * k, a.y + 1.2, a.z + (c.mid.z - a.z) * k);
      });
      for (const b of beams) freeMesh(b);
      if (light) c.scene.renderer.releaseLight(light);
    }
    yield* clearBlockers(c, 'dissolve', 0.6);
    patch(c);
  }
  // a guide strip of small lights through the dark
  for (const cell of c.cells) {
    const m = glowMesh(c, new THREE.BoxGeometry(0.1, 0.04, 0.1), kind === 'recon' ? '#9c6bff' : '#6fe6ff', 1, 2.4, false);
    m.position.set(cell.x + c.px * 0.35, c.deck + 0.03, cell.z + c.pz * 0.35);
    burst(c, 'sparkles', cell.x, c.deck + 0.3, cell.z, 3, 0.4);
  }
  yield* pause(c, 0.3);
}

function* seqBubble(c: Ctx): Co {
  const a = c.doer;
  yield* goTo(c, a, c.gate.use.x + c.px * 0.6, c.gate.use.z + c.pz * 0.6);
  face(c, a, c.mid);
  pose(c, a);
  sfx(c, 'shield_up', 1);
  const span = Math.max(c.box.maxX - c.box.minX, c.box.maxZ - c.box.minZ);
  const R = span / 2 + 1.2;
  const dome = glowMesh(c, new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), '#6fe6ff', 0.2, 1.3);
  dome.position.set(c.mid.x, c.deck, c.mid.z);
  yield* anim(c, 0.6, (k) => dome.scale.set(R * k + 0.01, R * 0.7 * k + 0.01, R * k + 0.01), ease.outBack);
  burst(c, 'sparkles', c.mid.x, c.deck + 1, c.mid.z, 20, R * 0.6);
  yield* clearBlockers(c, 'dissolve', 0.8);
  patch(c);
  yield* pause(c, 0.3);
}

function* seqGeneric(c: Ctx): Co {
  warnOnce(`seq:${c.ability}:${c.gate.type}`, `[combat] no gate sequence for ability "${c.ability}" on a ${c.gate.type} gate; using a generic effect`);
  burst(c, 'sparkles', c.mid.x, c.deck + 0.6, c.mid.z, 20, 0.9);
  sfx(c, 'system_repaired', 0.8);
  yield* pause(c, 0.4);
  yield* clearBlockers(c, 'sink', 0.5);
  patch(c);
}

function sequence(c: Ctx, seq: GateSequence | null): Co {
  switch (seq) {
    case 'bridge': return seqBuild(c, 'bridge');
    case 'pontoon': return seqBuild(c, 'pontoon');
    case 'platform': return seqBuild(c, 'platform');
    case 'windbreak': return seqWindbreak(c, false);
    case 'fortify': return seqWindbreak(c, true);
    case 'zip': return seqZip(c);
    case 'freeze': return seqIce(c, 'freeze');
    case 'cool': return seqIce(c, 'cool');
    case 'calm': return seqIce(c, 'calm');
    case 'foam': return seqExperiment(c, 'foam');
    case 'catalyst': return seqExperiment(c, 'catalyst');
    case 'battery': return seqExperiment(c, 'battery');
    case 'blast': return seqDemolish(c, 'blast');
    case 'topple': return seqDemolish(c, 'topple');
    case 'dismantle': return seqWork(c, 'dismantle');
    case 'hack': return seqWork(c, 'hack');
    case 'patch': return seqWork(c, 'patch');
    case 'vent': return seqVent(c);
    case 'track': return seqTrack(c);
    case 'breach': return seqBreach(c);
    case 'recon': return seqDark(c, 'recon');
    case 'light': return seqDark(c, 'light');
    case 'bubble': return seqBubble(c);
    default: return seqGeneric(c);
  }
}

/**
 * Play the visual solution of `abilityId` on `gate`, performed by `doer` (the robot for robot abilities, a person
 * for player skills). Ends with scene.patchTiles(gate.cells, gate.patch). Run it with scene.cutscene(...).
 * Never throws: an unknown ability/gate pair plays a generic effect and still opens the gate.
 */
export function* performGateSolution(scene: WorldScene, gate: GateSite, abilityId: string, doer: Actor): Co {
  const c = makeCtx(scene, gate, abilityId, doer, false);
  // the scene's follower must not drag the robot back while the sequence moves it
  const fol = scene.follower && scene.follower.actor === doer ? scene.follower : null;
  const wasPaused = fol?.paused ?? false;
  if (fol) fol.paused = true;
  // combat AI (attachCombat) leaves actors with data.gateBusy alone
  const busy = [doer, scene.player].filter((a): a is Actor => !!a);
  for (const a of busy) a.data.gateBusy = true;
  try {
    yield* sequence(c, sequenceFor(abilityId, gate.type));
  } finally {
    for (const a of busy) delete a.data.gateBusy;
    if (fol) fol.paused = wasPaused;
    // whatever happened (cancelled script, error), the gate must end up passable
    if (!c.patched) patch(c);
    if (!doer.removed) {
      doer.play(null);
      doer.show();
    }
  }
}

/** Instantly build the solved state of a gate (visuals + patch), e.g. when a solved map is re-entered. */
export function applySolvedGate(scene: WorldScene, gate: GateSite, abilityId: string): void {
  const doer = scene.player ?? scene.robot;
  if (!doer) {
    scene.patchTiles(gate.cells, tilePatch(gate));
    return;
  }
  const c = makeCtx(scene, gate, abilityId, doer, true);
  const co = sequence(c, sequenceFor(abilityId, gate.type));
  try {
    for (let i = 0, r = co.next(); !r.done && i < 10000; i++) r = co.next();
  } catch (e) {
    console.warn('[combat] applySolvedGate failed; patching anyway', e);
  }
  if (!c.patched) patch(c);
}
