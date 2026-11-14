// MapDef: authored tile maps -> merged, textured diorama geometry (one draw call per texture per map, split
// only by shadow casting) + per-tile queries for gameplay (tileAt, walkability, heights).
//
// Coordinates: tile (col, row) covers world x in [col, col+1], z in [row, row+1] (plus MapDef.origin).
// Row 0 is the top line of `tiles` = north = -Z (far from the camera). +X is screen right.

import * as THREE from 'three';
import type { Dir4 } from '../../contracts/art';
import type { AmbienceId, MusicId } from '../../contracts/audio';
import { hash2 } from '../core/rng';
import type { EnvDef } from '../render/env';
import type { TextureBank, TileTex } from '../render/textures';
import type { PropDef } from './props';

export type TileKind = 'floor' | 'wall' | 'water' | 'lava' | 'acid' | 'gap' | 'hazard';
export type FootMat = 'hard' | 'soft' | 'metal' | 'snow' | 'sand' | 'water';

export interface TileSpec {
  /** Top texture id. */
  tex: string;
  /** Side texture id (defaults to tex). 16×N side textures repeat every N/16 units, aligned to the top edge. */
  side?: string;
  /** Block height in units (0 = floor level). Walls are usually 1–3. */
  h?: number;
  /** Default: 'wall' if h >= 1, else 'floor'. */
  kind?: TileKind;
  /** Walkable override. Default: floor/hazard true, everything else false. */
  walk?: boolean;
  /** Footstep material (audio 'step_' + mat). Default: water for liquids, else 'hard'. */
  mat?: FootMat;
  /** Emissive strength for the top (liquids default lava 1.3, acid 0.7). Uses the texture's glow mask if any. */
  glow?: number;
}

export interface SpawnDef {
  x: number;
  z: number;
  facing?: Dir4;
}

export interface LightDef {
  x: number;
  y?: number;
  z: number;
  color?: string;
  intensity?: number;
  range?: number;
}

/** Region flagged in the map itself (e.g. an interior with atmosphere). WorldScene turns these into triggers. */
export interface RegionDef {
  id: string;
  /** [x0, z0, x1, z1] in world units. */
  rect: [number, number, number, number];
  flags?: Record<string, boolean | number | string>;
}

export interface MapDef {
  id?: string;
  /** Rows of legend characters, north (row 0) to south. */
  tiles: string[];
  legend: Record<string, TileSpec>;
  /** World position of tile (0,0)'s min corner. Default [0, 0]. */
  origin?: [number, number];
  props?: PropDef[];
  spawns?: Record<string, SpawnDef>;
  lights?: LightDef[];
  regions?: RegionDef[];
  env?: EnvDef;
  /** Camera clamp rectangle. Default: the tile extents. */
  bounds?: { minX: number; minZ: number; maxX: number; maxZ: number };
  /** 'void' (default): the map edge drops away like a diorama block; 'none': no outer skirt. */
  edge?: 'void' | 'none';
  music?: MusicId | null;
  ambience?: AmbienceId | null;
  /** Variant hash seed. */
  seed?: number;
  /** Colour of gap voids (default env.voidColor, else '#040509'); e.g. a pale cloud tone over a gas giant. */
  voidColor?: string;
}

export interface TileInfo {
  col: number;
  row: number;
  spec: TileSpec;
  kind: TileKind;
  walk: boolean;
  /** Top surface height. Liquids sit slightly sunken; gaps report -VOID_DEPTH. */
  top: number;
  mat: FootMat;
  char: string;
}

export const VOID_DEPTH = 3;
const LIQUID_SINK = 0.14;
const LIQUIDS: ReadonlySet<TileKind> = new Set(['water', 'lava', 'acid']);

const MISSING_SPEC: TileSpec = { tex: '__missing__', kind: 'floor' };

function kindOf(s: TileSpec): TileKind {
  return s.kind ?? ((s.h ?? 0) >= 1 ? 'wall' : 'floor');
}

/** Geometry accumulator for one material bucket. */
class Bucket {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  idx: number[] = [];
  quad(p: number[], n: [number, number, number], uv: number[]): void {
    const b = this.pos.length / 3;
    this.pos.push(...p);
    for (let i = 0; i < 4; i++) this.nor.push(n[0], n[1], n[2]);
    this.uv.push(...uv);
    this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

export class WorldMap {
  readonly def: MapDef;
  readonly cols: number;
  readonly rows: number;
  readonly ox: number;
  readonly oz: number;
  readonly group = new THREE.Group();
  private info: TileInfo[] = [];
  private warned = new Set<string>();

  constructor(def: MapDef) {
    this.def = def;
    this.rows = def.tiles.length;
    this.cols = def.tiles.reduce((m, r) => Math.max(m, r.length), 0);
    this.ox = def.origin?.[0] ?? 0;
    this.oz = def.origin?.[1] ?? 0;
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++) {
        const ch = def.tiles[r][c] ?? ' ';
        let spec = def.legend[ch];
        if (!spec) {
          if (ch === ' ') spec = { tex: '', kind: 'gap' };
          else {
            if (!this.warned.has(ch)) {
              this.warned.add(ch);
              console.warn(`[map] legend has no entry for "${ch}" (map ${def.id ?? '?'}); using placeholder floor`);
            }
            spec = MISSING_SPEC;
          }
        }
        const kind = kindOf(spec);
        const walk = spec.walk ?? (kind === 'floor' || kind === 'hazard');
        const h = spec.h ?? 0;
        const top = kind === 'gap' ? -VOID_DEPTH : LIQUIDS.has(kind) ? h - LIQUID_SINK : h;
        const mat = spec.mat ?? (kind === 'water' ? 'water' : 'hard');
        this.info.push({ col: c, row: r, spec, kind, walk, top, mat, char: ch });
      }
  }

  /** Original tile infos for cells changed at runtime (see patchCell). */
  private patched = new Map<number, TileInfo>();

  /**
   * Runtime tile change for gameplay: bridges over gaps/water, frozen water, cooled lava, cleared rubble.
   * Changes only the gameplay data (kind/walk/top/mat) that collision, pathfinding, footsteps and height
   * queries read. The caller adds the visual (a prop) and must call Collision.invalidatePaths() afterwards
   * (WorldScene.patchTiles does both). Returns false outside the map.
   */
  patchCell(col: number, row: number, patch: Partial<Pick<TileInfo, 'kind' | 'walk' | 'top' | 'mat'>>): boolean {
    const t = this.cell(col, row);
    if (!t) return false;
    const i = row * this.cols + col;
    if (!this.patched.has(i)) this.patched.set(i, t);
    this.info[i] = { ...t, ...patch };
    return true;
  }

  /** Undo patchCell for one cell. */
  restoreCell(col: number, row: number): void {
    const i = row * this.cols + col;
    const orig = this.patched.get(i);
    if (!orig) return;
    this.info[i] = orig;
    this.patched.delete(i);
  }

  /** Tile at grid coordinates, or null outside the map. */
  cell(col: number, row: number): TileInfo | null {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return null;
    return this.info[row * this.cols + col];
  }

  /** Tile under a world position, or null outside the map. */
  tileAt(x: number, z: number): TileInfo | null {
    return this.cell(Math.floor(x - this.ox), Math.floor(z - this.oz));
  }

  /** Ground height under a world position (outside = void). */
  heightAt(x: number, z: number): number {
    return this.tileAt(x, z)?.top ?? -VOID_DEPTH;
  }

  colOf(x: number): number {
    return Math.floor(x - this.ox);
  }
  rowOf(z: number): number {
    return Math.floor(z - this.oz);
  }
  /** World center of a cell. */
  center(col: number, row: number): { x: number; z: number } {
    return { x: this.ox + col + 0.5, z: this.oz + row + 0.5 };
  }

  get bounds(): { minX: number; minZ: number; maxX: number; maxZ: number } {
    return this.def.bounds ?? { minX: this.ox, minZ: this.oz, maxX: this.ox + this.cols, maxZ: this.oz + this.rows };
  }

  /** Build merged tile geometry (call once). Returns the group (also this.group). */
  build(bank: TextureBank): THREE.Group {
    const seed = this.def.seed ?? 1;
    // bucket key: texId|cast|liquidKind
    const buckets = new Map<string, { b: Bucket; tex: string; cast: boolean; kind: TileKind; glow: number; tt: TileTex }>();
    const get = (tex: string, cast: boolean, kind: TileKind, glow: number) => {
      const k = `${tex}|${cast ? 1 : 0}|${LIQUIDS.has(kind) ? kind : ''}|${glow}`;
      let e = buckets.get(k);
      if (!e) {
        const tt = bank.tile(tex);
        e = { b: new Bucket(), tex, cast, kind: LIQUIDS.has(kind) ? kind : 'floor', glow, tt };
        buckets.set(k, e);
      }
      return e;
    };
    const voidB = new Bucket();
    const edgeVoid = (this.def.edge ?? 'void') === 'void';
    const ox = this.ox, oz = this.oz;
    const E = 1e-4;

    for (const t of this.info) {
      if (t.kind === 'gap') {
        const x0 = ox + t.col, z0 = oz + t.row;
        const y = -VOID_DEPTH;
        voidB.quad([x0, y, z0 + 1, x0 + 1, y, z0 + 1, x0 + 1, y, z0, x0, y, z0], [0, 1, 0], [0, 0, 1, 0, 1, 1, 0, 1]);
        continue;
      }
      const spec = t.spec;
      const x0 = ox + t.col, z0 = oz + t.row, x1 = x0 + 1, z1 = z0 + 1;
      const y = t.top;
      const raised = y > 0.01;
      const glow = spec.glow ?? (t.kind === 'lava' ? 1.3 : t.kind === 'acid' ? 0.7 : 0);
      // ---- top ----
      const top = get(spec.tex, raised, t.kind, glow);
      const tt = top.tt;
      const cell = tt.cells > 1 ? Math.floor(hash2(t.col, t.row, seed) * tt.cells) : 0;
      const u0 = cell / tt.cells + E, u1 = (cell + 1) / tt.cells - E;
      const vTop = 1 - E, vBot = Math.max(0, 1 - 16 / tt.h) + E; // first 16 rows from the top
      top.b.quad([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0], [0, 1, 0], [u0, vBot, u1, vBot, u1, vTop, u0, vTop]);
      // ---- sides toward lower neighbours ----
      const sideTex = spec.side ?? spec.tex;
      const nbs: [number, number, number[]][] = [
        [0, 1, [0, 0, 1]], // south (+z) faces the camera
        [0, -1, [0, 0, -1]],
        [1, 0, [1, 0, 0]],
        [-1, 0, [-1, 0, 0]],
      ];
      for (const [dc, dr, n] of nbs) {
        const nb = this.cell(t.col + dc, t.row + dr);
        let nTop: number;
        if (!nb) {
          if (!edgeVoid) continue;
          nTop = -VOID_DEPTH;
        } else nTop = nb.top;
        if (nTop >= y - 1e-3) continue;
        const sb = get(sideTex, true, LIQUIDS.has(t.kind) ? 'floor' : 'floor', 0);
        const st = sb.tt;
        const th = st.h / 16; // texture height in units
        const scell = st.cells > 1 ? Math.floor(hash2(t.col * 7 + dc, t.row * 13 + dr, seed + 5) * st.cells) : 0;
        const su0 = scell / st.cells + E, su1 = (scell + 1) / st.cells - E;
        // edge endpoints (a -> b counter-clockwise seen from outside)
        let ax: number, az: number, bx: number, bz: number;
        if (dr === 1) [ax, az, bx, bz] = [x0, z1, x1, z1];
        else if (dr === -1) [ax, az, bx, bz] = [x1, z0, x0, z0];
        else if (dc === 1) [ax, az, bx, bz] = [x1, z1, x1, z0];
        else [ax, az, bx, bz] = [x0, z0, x0, z1];
        // segments of 1 unit from the top down, so trims stay aligned to the top edge
        let yy = y;
        let j = 0;
        while (yy > nTop + 1e-4 && j < 64) {
          const seg = Math.min(1, yy - nTop);
          const k = j % Math.max(1, Math.round(th));
          const vt = 1 - k / th - E;
          const vb = 1 - (k + seg) / th + E;
          sb.b.quad([ax, yy - seg, az, bx, yy - seg, bz, bx, yy, bz, ax, yy, az], n as [number, number, number], [su0, vb, su1, vb, su1, vt, su0, vt]);
          yy -= seg;
          j++;
        }
      }
    }

    for (const e of buckets.values()) {
      if (!e.b.pos.length) continue;
      const geo = e.b.build();
      const tt = e.tt;
      const mat = new THREE.MeshLambertMaterial({ map: tt.map });
      if (e.glow > 0) {
        mat.emissive.set('#ffffff');
        mat.emissiveMap = tt.emissiveMap ?? tt.map;
        mat.emissiveIntensity = e.glow;
      } else if (tt.emissiveMap) {
        mat.emissive.set('#ffffff');
        mat.emissiveMap = tt.emissiveMap;
        mat.emissiveIntensity = 2.2;
      }
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      mesh.castShadow = e.cast;
      mesh.name = `tiles:${e.tex}`;
      this.group.add(mesh);
    }
    if (voidB.pos.length) {
      const m = new THREE.Mesh(voidB.build(), new THREE.MeshBasicMaterial({ color: this.def.voidColor ?? this.def.env?.voidColor ?? '#040509' }));
      m.name = 'tiles:void';
      this.group.add(m);
    }
    return this.group;
  }
}
