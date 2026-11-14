# Galaxy system (the 500 worlds)

Pure TypeScript (no engine, DOM or three imports): runs in Node and the browser. Same seed gives byte-identical
worlds on every engine (integer map coordinates, no trig/exp/log on the generation path, own mulberry32 RNG).
Nothing runs at import time; `getGalaxy()` generates lazily and caches per seed.

```ts
import { getGalaxy, reachableNow, getStoryline, WORLD, LIGHTHOUSES } from '@/systems/galaxy';
const worlds = getGalaxy();                 // readonly WorldInfo[500] for GALAXY_SEED
const halcyon = worlds[WORLD.HALCYON];
const options = reachableNow(state);        // world indices the ship may jump to right now
const story = getStoryline(halcyon);        // title, hook, speaker, { worried, hint, thanks }
```

## Facts
- Indices: `WORLD = { NOVA: 0, HALCYON: 1, CANTOR: 499 }`, `LIGHTHOUSES = [2,3,4,5,6]` (Mireth ocean s1, Kessler's Drift ice s1,
  Pyre magma s2, Verdance jungle s2, Ashfall desert s3). Cantor's Deep is gas, sector 4. 8 special worlds in all.
- Map space is 2400 x 1400, **centred on Nova Galactica at (0,0)**: x in -1200..1200, y in -700..700 (y grows downward).
  Sectors are concentric elliptical bands (`SECTOR_EDGES` = 0.26, 0.5, 0.7, 0.86, 1.0 of the outer ellipse), outward:
  Near Reach 40 worlds, Lantern Belt 100, Driftlands 130, Far Shoals 130, The Quiet 100. Coordinates are integers.
- Halcyon is the nearest world to Nova and shares a lane with it. Cantor's Deep sits at the far east of The Quiet.
- Lanes: 2..6 per world, symmetric, `world.lanes` sorted. Sectors 0-3 are connected without entering The Quiet; The Quiet
  is connected inside itself; lanes between sector 3 and sector 4 (>= 6 of them) are **uncharted**; every lane of Cantor's
  Deep stays inside The Quiet, so it can only be reached through sector 4.
- Population: the 499 outer worlds sum to exactly `OUTER_POPULATION` = 100,000 (Nova's 1,800 + 420 are extra). Halcyon 2,012
  colonists + 304 robots. Robot-only sites and abandoned worlds have `humans: 0`; colonies have at least 3 humans.
- Fragments: 60 worlds (12%), 34 of them in sectors 0-2, none on fixed worlds. Role clues: Scout 4 Pathfinder-1 worlds
  (outward trail, sectors 1-3), Military 10, Scientist 8, Engineer 8 target worlds, all in sectors 0-3 (one role per world).
- Gates: 1-3 distinct gate types per world in critical-path order, weighted by biome, count by difficulty. Halcyon has one
  (chasm). Nova's `['door']` is unused filler (the hub has no relay mission). Every role with its partner passes every gate
  (tested against `GATE_SOLUTIONS` and level-1 abilities; Military's own storm answer is level 3, so storm is solved by the
  Scientist partner's Weather).
- Uniqueness: all names (and first words) are unique; `biome|conflict|colonyType|storylineId|gates` is unique across all
  500 worlds; storyline titles, hooks and the three colonist lines are unique per world.
- Difficulty is `sector + 1` (specials fixed; others jitter by +-1 about a quarter of the time).
- Designations are `<sector code>-<3 digits>` (NR, LB, DL, FS, TQ), specials use NG-000, NR-001, LH-002..006, TQ-499.

## API (`index.ts`)
| Name | What |
|---|---|
| `generateGalaxy(seed = GALAXY_SEED): WorldInfo[]` | fresh generation (slow path; use `getGalaxy`) |
| `getGalaxy(seed?)`, `getWorld(i, seed?)` | cached, read-only |
| `sectorOf(i)`, `neighbors(i)` | sector id, copy of the lane list |
| `isUncharted(a, b)` | exactly one endpoint is in sector 4 |
| `quietOpen(state)` | `state.story.lighthousesRestored.length >= 3` |
| `reachableNow(state)` | lane jumps from `state.galaxy.current`; Phase 1 (`navLocked`) returns only `[assigned]` (nothing when already there); uncharted lanes hidden until 3 Lighthouses |
| `relayJumpTargets(state)` | restored worlds plus Nova (always networked) other than the current one, when the current world is on the network; `[]` while locked |
| `jumpOptions(state)` | `{ index, kind: 'lane' \| 'relay' \| 'command' }[]` for the map UI |
| `shortestPath(a, b, { chartedOnly? })` | fewest jumps, both ends included, or `null` |
| `jumpFuelCost` | `1` (lane and relay jumps) |
| `criticalPath()` | Nova -> Halcyon -> cheapest 3 Lighthouses (fewest total jumps) -> Cantor: `{ path, jumps, lighthouses }`; 22 jumps with the default seed |
| `pathfinderClues()`, `roleTargets(role)` | clue / target world indices |
| `getStoryline(world)` | `{ id, title, hook, speaker, leader, lines: { worried, hint, thanks } }`; pure function of the world; unknown id gives a `[missing: id]` placeholder plus one `console.warn` |
| `STORY_TEMPLATES`, `SPECIAL_STORIES`, `compatibleTemplates`, `fillStoryline`, `storylineFor` | the library (47 generic templates + 8 handmade) |

Hint lines that name a gate type (`needs` on the template) only appear on worlds that actually have such a gate.
All text is ASCII (the engine bitmap fonts cover ASCII 32-126), lines are short, and nothing genders the player.

## Tests and preview
- `npx tsx tests/galaxy/galaxy.test.ts` (non-zero exit on failure): full invariants on the default seed plus structural checks on two other seeds.
- `npx tsx tools/galaxy/preview.ts` writes `tools/out/galaxy/galaxy.png`.
