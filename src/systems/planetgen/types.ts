// Planet layout types. A PlanetLayout is everything a planet mission scene needs to build a world:
// the engine MapDef plus the gameplay overlay (regions, gates, points of interest, NPCs, enemies, zones).
// All coordinates are world units (tile (col,row) covers x in [col, col+1], z in [row, row+1]); map origin is 0,0.

import type { CharacterOpts } from '../../contracts/art';
import type { AmbienceId, MusicId } from '../../contracts/audio';
import type { Biome, EnemyId, GateSite, Hazard, WorldInfo } from '../../contracts/gameplay';
import type { Role } from '../../contracts/state';
import type { EnvDef, MapDef } from '../../engine/index';

export interface Point {
  x: number;
  z: number;
}

/** Region roles in the mission graph. */
export type RegionKind = 'landing' | 'path' | 'relay' | 'side';

export interface PlanetRegion {
  index: number;
  kind: RegionKind;
  /** Region this one is entered from (-1 for the landing zone). */
  parent: number;
  /** Index into PlanetLayout.gates of the gate that leads into this region, or -1 (open pass). */
  gateIn: number;
  /**
   * Number of critical-path gates that must be open to reach this region (landing = 0, the region behind
   * gate i = i + 1; side regions inherit their parent's stage).
   */
  stage: number;
  /** A representative walkable point near the middle of the region. */
  center: Point;
  /** Walkable tile count. */
  area: number;
  /** Flags that apply to the whole region (dark, storm). Hazard patches are zones, not region flags. */
  flags: { dark?: boolean; storm?: boolean };
}

export type PoiKind =
  | 'beacon'     // landing-zone beacon (prop_beacon)
  | 'relay'      // the relay tower (prop_relay_tower); interact at PlanetLayout.relay.interact
  | 'cache'      // supply cache (prop_cache) with loot
  | 'colony'     // colony settlement centre (buildings + colonists)
  | 'colonist'   // a lone colonist away from the settlement
  | 'fragment'   // Choir fragment (prop_crystal) when world.hasFragment
  | 'nest'       // hushed charging cradle (prop_nest) guarded by an enemy group
  | 'clue'       // role-objective clue when world.roleClue
  | 'wreck';     // crashed drone wreck (prop_wreck) with salvage

export interface PlanetPoi {
  id: string;
  kind: PoiKind;
  x: number;
  z: number;
  region: number;
  /** Sprite id of the main prop (also present in map.props with the same id). */
  sprite: string;
  /** Loot for caches and wrecks (item id → count; 'scrap' is the currency). */
  loot?: Record<string, number>;
  /** Clue POIs: whose objective this serves. */
  role?: Role;
  /** Nest POIs: the enemy group id spawned around it. */
  group?: string;
  /** Interaction label suggestion. */
  label: string;
}

export interface ColonistSpawn {
  id: string;
  x: number;
  z: number;
  region: number;
  character: CharacterOpts;
  /**
   * Dialogue key into the world's storyline (src/systems/galaxy getStoryline: lines.worried / hint / thanks):
   * colonist 0 = `<storyline.id>.worried` (the storyline's speaker; `.thanks` once the relay is restored),
   * colonist 1 = `<storyline.id>.hint`, others = `<storyline.id>.colonist.<n>` (background lines; the dialogue layer
   * falls back to the hint line for keys it does not define).
   */
  lineKey: string;
  behavior: { type: 'idle'; facing: 'down' | 'up' | 'left' | 'right' } | { type: 'wander'; radius: number };
}

export interface EnemySpawn {
  id: EnemyId;
  x: number;
  z: number;
  /** Group id; members of a group aggro together ('nest_0', 'patrol_2', 'guard_1', 'relay', 'herd_0'). */
  group: string;
  /** Patrol loop (world units) for patrol groups. */
  patrol?: Point[];
}

export type ZoneKind = 'hazard' | 'dark' | 'storm';

export interface PlanetZone {
  id: string;
  kind: ZoneKind;
  /** Hazard type for hazard zones (world.hazard). */
  hazard?: Hazard;
  /** Region index the zone belongs to (-1 if it spans several). */
  region: number;
  /** Covering rectangles [x0, z0, x1, z1] in world units (also emitted as MapDef.regions with flags). */
  rects: [number, number, number, number][];
  /**
   * Dark/storm mood patch with no gate in front of it (a side region the generator scattered for atmosphere): no
   * gate solution lifts it, restoring the relay does. Absent (false) on zones behind a dark/storm gate and on hazards.
   */
  ambient?: boolean;
}

/** Semantic ambient particles (the env carries the closest engine preset). */
export type PlanetParticle = 'snow' | 'embers' | 'spores' | 'sand' | 'sparkles' | 'dust' | 'rain' | 'ash';

export interface PlanetLayout {
  worldIndex: number;
  name: string;
  biome: Biome;
  /** Seed actually used (world.seed mixed with opts.seed and the attempt number). */
  seed: number;
  cols: number;
  rows: number;
  /** Engine map: tiles, legend, props, spawns ('start', 'landing', 'relay'), lights, regions (zones), env, audio. */
  map: MapDef;
  regions: PlanetRegion[];
  /** Region index per tile (row-major, cols*rows), -1 for barrier tiles. */
  regionGrid: number[];
  /** Critical-path gates in world.gates order. gates[i].leadsTo = region index behind it. */
  gates: GateSite[];
  pois: PlanetPoi[];
  colonists: ColonistSpawn[];
  enemies: EnemySpawn[];
  zones: PlanetZone[];
  /** Critical path from spawn to the relay interact point (tile centres, through every gate). */
  path: Point[];
  spawn: Point;
  landing: { x: number; z: number; radius: number; region: number };
  relay: { x: number; z: number; interact: Point; region: number };
  bounds: { minX: number; minZ: number; maxX: number; maxZ: number };
  env: EnvDef;
  music: MusicId;
  ambience: AmbienceId;
  hazard: Hazard;
  particles: PlanetParticle[];
  /** True when the layout came from registerAuthoredLayout. */
  authored: boolean;
  /** Generation attempts used (1 = first try). */
  attempts: number;
  /** False only if every attempt failed validation (logged with console.warn). */
  valid: boolean;
}

export interface GenerateOptions {
  /** Extra seed salt (variations of the same world for tools/tests). Default 0. */
  seed?: number;
  /** Run validatePlanet and retry with new seeds on failure (default true). */
  validate?: boolean;
  /** Attempts before giving up (default 10). Later attempts use a plainer, safer recipe. */
  maxAttempts?: number;
  /** Use a registered authored layout for this world index if there is one (default true). */
  authored?: boolean;
}

export type AuthoredLayoutFn = (world: WorldInfo, opts: GenerateOptions) => PlanetLayout;

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}
