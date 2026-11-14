# Planet generation (`src/systems/planetgen`)

Pure, deterministic planet-surface generator. `WorldInfo` → `PlanetLayout` (engine `MapDef` + the gameplay overlay).
No DOM, no three.js values (engine **types** only), no `Math.random`/`Date.now`; runs in the browser and in Node.

```ts
import { generatePlanet, validatePlanet, registerAuthoredLayout, regionAt } from '@/systems/planetgen';

const layout = generatePlanet(world);          // deterministic for (world, opts.seed)
scene.loadMap(layout.map);                     // tiles, legend, props, spawns, lights, zone regions, env, music
for (const g of layout.gates) { /* g.cells closed; patchTiles(g.cells, g.patch) when solved */ }
```

## API

| Export | What it does |
|---|---|
| `generatePlanet(world, opts?)` | Builds the layout. Uses a registered authored layout for `world.index` if any. Validates and retries with derived seeds (later attempts use a plainer recipe). Never throws; on total failure it returns the last layout with `valid: false` and logs one `console.warn`. |
| `validatePlanet(layout)` | `{ ok, errors }`. Works from the layout data alone (see Validation). |
| `registerAuthoredLayout(index, fn \| null)` | Hand-authored layouts (Halcyon, lighthouses, Cantor's Deep). `fn(world, opts) => PlanetLayout`; it may call `generatePlanet(world, { authored: false })` and edit the result. `null` removes it. Also `getAuthoredLayout`, `hasAuthoredLayout`. |
| `regionAt(layout, x, z)` | Region index at a world position (-1 for barrier). |
| `GATE_PATCH` | Tile patch per gate type (also copied into every `GateSite.patch`). |
| `SOLUTION_PROPS` | Support props each solving ability needs at a gate. |
| `GATE_PROP_SPRITE`, `gatePropKinds(type, gapBiome)` | Sprite per support-prop kind; kinds a gate offers. |
| `BIOME_STYLE`, `PARTICLE_PRESET`, `enemyWeights`, `mapSize`, `propFootprint` | Tables and helpers (tools, tests, scenes). |
| `planetgenDebug.lastFailure` | Why the most recent rejected attempt stopped (diagnostics only). |

`GenerateOptions`: `seed` (salt for variations, default 0), `validate` (default true), `maxAttempts` (default 10), `authored` (default true).

## PlanetLayout

| Field | Meaning |
|---|---|
| `map` | Engine `MapDef`. 48×48 (difficulty 1) to 72×72 (difficulty 5), +6 per level. Spawns `start`/`landing` (pad centre) and `relay` (interact point). `regions` = zone rectangles with flags `{ zone, dark: true }`, `{ zone, storm: true }`, `{ zone, hazard: 'heat' \| ... }`. ≤ 8 `lights`. `edge: 'void'`. |
| `regions[]` | `{ index, kind: 'landing'\|'path'\|'relay'\|'side', parent, gateIn, stage, center, area, flags }`. `stage` = gates that must be open to reach it. |
| `regionGrid` | Region per tile (row-major), -1 for barrier and gate cells. |
| `gates[]` | Contract `GateSite`s in `world.gates` order: `cells` (closed, non-walkable), `patch`, `use` (near side, adjacent to the band), `far` (first tile past it), `axis`, `props`, `leadsTo`. |
| `pois[]` | `beacon`, `relay`, `cache` (with `loot`), `colony`, `colonist` (lone camper), `fragment` (when `hasFragment`), `nest` (with enemy `group`), `clue` (with `role`, when `roleClue`), `wreck` (with salvage `loot`). Each POI's prop is in `map.props` with the POI `id`. |
| `colonists[]` | Paper-doll NPCs: `character: CharacterOpts` (outfit `colonist`), `lineKey`, `behavior`. |
| `enemies[]` | `{ id: EnemyId, x, z, group, patrol? }`. Groups: `nest_N`, `patrol_N` (with a patrol loop), `guard_N` (beyond gate N), `relay`, `herd_N` (grazers). Never within 9 units of the spawn or in the landing region. |
| `zones[]` | `{ id, kind: 'hazard'\|'dark'\|'storm', hazard?, region, rects, ambient? }`. Hazard patches are walkable `hazard` tiles. The region behind a dark/storm gate is a dark/storm zone. Dark/storm mood patches on side regions with no gate in front of them carry `ambient: true` (also `flags.ambient` on their `MapDef` regions): only restoring the relay lifts them. |
| `path` | Critical path (tile centres) from spawn through every gate to the relay interact point. |
| `spawn`, `landing {x,z,radius,region}`, `relay {x,z,interact,region}`, `bounds` | Key points. |
| `env`, `music`, `ambience`, `hazard`, `particles` | Biome look and audio. `particles` is semantic (`spores`, `sand`, `ash`...); `env.particles` holds the closest engine preset. |
| `authored`, `attempts`, `valid` | Provenance. |

## Gates and support props

Gate cells are a band 3 tiles wide across a carved neck (thickness: chasm 2, water 3, hazard 3, rubble 2, dark 2, storm 2, door 1, power 1). Legend characters: `C` chasm (gap), `W` water, `H` hazard (lava, acid, or a non-walkable hazard tile by biome), `R` rubble (floor-level `t_rubble`, non-walkable; the chunks are props), `D` door, `E` power door, `G` power gap (gas giants), `K` dark threshold, `S` storm front. All closed cells are non-walkable; `patch` makes them `floor` and walkable.

`GateSite.props[].kind` (sprite in `GATE_PROP_SPRITE`):

| Gate | Kinds | Used by |
|---|---|---|
| chasm | `build_site`, `pylon` | Construct bridge, Demolish topple (Tether and Experiment need nothing) |
| water | `build_site` | Construct pontoon (Tether, Weather need nothing) |
| hazard | `build_site` | Construct platform (Weather needs nothing) |
| rubble | `rubble` (×2, on the cells), `vent`, `vent_exit` (far side) | Vent Route (Dismantle, Experiment, Demolish, Breach need nothing) |
| door | `door` (on the cells), `terminal`, `keycard`, `tracks` (trail from the keycard to the door, every other tile) | Hack; Track (Breach needs nothing) |
| power | `door` or `lift` (gas), `junction` (`prop_solar` dead power array) | Patch, Experiment bio-battery |
| storm | `build_site`, `storm_pylon` | Construct windbreak, Weather |
| dark | — | Recon, Scanner Light |

Engine note: static map props with an `id` only get a marker object (their visuals are merged/instanced and cannot be
removed). So everything that changes when a gate is solved is **not** baked into `map.props`; the planet scene spawns it
with `addProp` from `GateSite.props`: `door`, `rubble` (one chunk per cell), `lift`, `pylon` (it topples), plus the
role-specific `build_site`, `keycard` and `tracks`. Persistent props (`terminal`, `vent`, `vent_exit`, `junction`,
`storm_pylon`) are in `map.props` with id `gate_<i>_<kind>`, no collision when set into a wall. Keycards always sit
somewhere reachable before their door (the door's own region or its side regions).

## How it works

1. **Region graph.** A g×g macro grid (g 4–6, cells ~11–16 tiles). The critical chain (gates + 1 regions; 2 with an open pass when there are no gates) is a self-avoiding walk chosen for spread. Side regions hang off it. Spare cells grow the chain regions first, then sides; 10–18 % become wild (cliff massif, lake, or void by biome).
2. **Terrain field.** Jittered seed per cell, domain-warped Voronoi ownership. Tiles within a noisy margin of a seed of another region become barrier: cliffs (h 1 rim, h 2 inside), liquid (rivers/shores), or void (gas giants). Gated boundaries use the gate's material (a chasm canyon, a river, a lava/acid flow). Wavy map border.
3. **Necks.** Every tree edge carves a 3-wide crossing between the two seeds; chain edges get the gate band at the middle of the barrier run. The crossing is sealed so a carved tile only touches floor of its own side. Gas giants get metal walkways; liquid crossings get causeways.
4. **Interior.** Rock outcrops and ponds, then every tile not connected to the landing zone is filled.
5. **Content.** Landing pad (4×4, lamps, beacon south or east of the pad, toward the camera, so the shuttle on the pad's north half never hides it), relay (far end of its region, on a relay base), POIs (weighted by region kind and stage, with fallbacks), colony (3×2 `t_colony_wall` buildings with `t_hab_roof`, lit windows when not abandoned, `t_colony_floor` plaza; each building is kept only if every key point stays reachable), main trail (A*, drawn as `path` tiles), spur reservations to every POI/NPC, gate support props, ground variety, zones, decor props (big extruded props hugging walls and in groves, small collidable props, plants, clusters, lights along the trail, props on cliff tops), enemies.
6. **Validation** and deterministic retries.

Collidable props are never placed on reserved tiles (trail ±1, spurs ±1, corridors, pads, doorsteps), so no prop blocks a route.

### Art ids used
Tiles `t_<biome>_{ground, ground_alt, path, cliff, cliff_top, liquid, hazard, deco}`, plus `t_lava`/`t_acid`/`t_terran_water` when the biome's own liquid differs, `t_moon_pad(_plain)`, `t_relay_base`, `t_colony_floor`, `t_moon_metal`, `t_chasm`, `t_rubble`. Props `prop_<biome>_{big, small, plant, cluster, debris, light}` mixed with existing ones (`prop_tree_round`, `prop_tree_palm`, `prop_rock_*`, `prop_bush*`, `prop_flowers`), all `MISSION_PROPS`, `prop_relay_tower`, `prop_crystal`, `prop_pylon`, `prop_vent`, clue props `prop_antenna` / `prop_tent` / `prop_dish` / `prop_crate`, colony `prop_cargo_stack`.

### Colonist dialogue keys
Keys point into the world's storyline (`getStoryline(world).lines` from `src/systems/galaxy`): colonist 0 =
`<storyline.id>.worried` (the storyline speaker; play `.thanks` after the relay is restored), colonist 1 =
`<storyline.id>.hint`, others = `<storyline.id>.colonist.<n>` (background lines; fall back to the hint line).

## Validation (`validatePlanet`)
1. With every gate closed the relay is unreachable (when there are gates).
2. For gate i with gates 0..i-1 open: its use point and support props are reachable, its far point is not, `vent_exit` lies on the far side, and the far point is in `leadsTo`. With gate i open, its far point is reachable.
3. With all gates open: relay, every POI, colonist and critical-path tile is reachable.
4. Every role plus its partner (`PARTNER_ROLE`) has a level-1 solution (`GATE_SOLUTIONS`, `ABILITIES.unlockLevel`) for every gate, with that solution's support props present.
5. No hazard tile or hazard zone at the landing zone or the relay; no enemy in the landing zone; enemy ids are valid.
6. No collidable prop on gate cells, use/far points or the critical path. Collision footprints follow the engine (`radius` → box 2r, buildings w×d).

## Tools and tests
```bash
cd <project root>
npx tsx tests/planetgen/planets.test.ts            # 1200 synthetic + 125 edge-case planets; --quick, --galaxy (all 500 worlds)
npx tsx tools/planetgen/preview.ts                  # one PNG per biome → tools/out/planetgen/planet_<biome>.png
npx tsx tools/planetgen/preview.ts --biome ice --gates chasm,door,storm --d 5 --seed 3 --out ice_test
npx tsx tools/planetgen/preview.ts --sheet --scale 8          # + contact sheet of all biomes
npx tsx tools/planetgen/preview.ts --galaxy --world 42        # a real galaxy world
```
The preview draws with the real art via `src/art`, oblique raised blocks and props, plus overlays: gate cells and labels, use (white) and far (gate colour) points, support props, keycard trail, POIs, colonists (green), enemies (red; grazers orange), critical path (cyan), zones (dark violet / storm cyan / hazard red tint). Art ids that are not drawn yet use existing stand-ins or flat colours (`--no-alias` to see the raw state).

Measured (Node, best of two runs, shared machine): median ~15 ms, p95 ~31 ms CPU per planet; single 72×72 planets that
need a retry can exceed 60 ms. About 2 % of layouts need a second attempt; the plain fallback recipe was never needed.
All 500 galaxy worlds validate (~27 ms average wall time under load). Critical path over the galaxy: median 31 / 42 / 57
tiles for 1 / 2 / 3 gates.
