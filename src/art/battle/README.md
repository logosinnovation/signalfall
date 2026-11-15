# src/art/battle: species looks, mutation parts, battle icons, engagement backdrops

Import from `src/art/battle/index.ts`. Pure TypeScript (no DOM, no random, no import-time side effects).
Design: `docs/BATTLES.md`. Contract shapes: `SpriteRecipe` in `src/contracts/battle.ts`.

## API

```ts
import { composeSpecies, backdrop, installBattleArt, PART_IDS, BACKDROP_IDS } from '../art/battle/index';

installBattleArt();                       // once: registers i_type_* and i_status_* (idempotent; also exported as install())
const sheet = composeSpecies(species.sprite);   // SpriteSheet, cached by recipe
const bg = backdrop('magma', 427, 240);   // PixelImage
```

`installBattleArt()` is NOT yet called from `src/art/index.ts` (integrator: add it to INSTALLERS, or call it from the
overlay before using `art.icon('i_type_cryo')`). Icons are 12x12 and are then served by `art.icon(id)`:
`i_type_kinetic|thermal|cryo|ion|signal`, `i_status_overheat|frozen|shorted|jammed|corroded`, plus the command-bar icons `i_reset_chip` (item), `i_cmd_field_repair|scan|expose|overcharge` (role Commands), `i_assist`, `i_withdraw`, `i_swap`, `i_moves`, `i_items`.

### composeSpecies(recipe)
- `base`: `enemy_*`, `robot_*` or `crew_*` sprite id. For `enemy_X` with a `crew_X` twin, `hushed: false` returns the
  restored (working colors) look taken from the twin; `hushed: true` is the hunted look. Bases without a twin are
  drained toward steel with magenta optics when hushed.
- `hue` (degrees), `sat`, `bright`: palette mutation of the whole sheet. Part materials follow 40% of the hue shift.
- `parts`: up to 6 part ids drawn per view (down, up, right; left is mirrored by the engine). Unknown ids are skipped.
- `scale`: 0.5..3 nearest-neighbour resample of the composed frame (anchor and hover scale with it).
- Output keeps every animation of the base sheet (idle/move/attack/hurt/die/disabled/...), emissive mask included.
  Frame size grows to fit parts and is cropped to the used pixels, so `frameW/frameH/anchorX/anchorY` differ from the
  base: always read them from the returned sheet. The anchor stays on the ground contact point. `id` is
  `species_<recipe key>`. Never throws; an unknown base falls back to the crawler (or a magenta placeholder).
- Cache: `clearSpeciesCache()` for tests. `recipeKey(recipe)` is the cache key.

### Recipe guide (what to put in SpeciesDef.sprite)
| Mutation line | hue | parts |
|---|---|---|
| Thermal | 0..30 | vent_stacks, magma_cracks, cooling_fans, horns |
| Cryo | 150..200 | frost_crust, crystal_spikes, fins, tendrils |
| Ion | 60..90, 250 | ion_coils, antenna_array, eye_cluster, radar_dish |
| Kinetic | 0 | armor_plates, horns, claws, tank_treads, drill_nose, saw_blades |
| Signal | -70..-60 | signal_halo, choir_crystals, solar_fins |
| Corrosive | 70..100 | spore_pods, tail_stinger, eye_cluster, tendrils |
| Aquatic | -50..-40 | coral_growth, shell, fins |
| Aerial | -90..180 | wings, thruster_pack, extra_legs |

Tier 3-4 species can stack 3-4 parts; small chassis (swarmling) look best with 1-2. Pair the hue with `sat 0.8..1.2`.
Combining `shell` with other parts hides the body: use it alone or with `coral_growth`. On small chassis (size class 0-1) `shell` is a lighter dome carried high and, from behind, drawn behind the body; `tank_treads` are capped at 28% of body height.

### Parts (28, `PART_IDS`)
crystal_spikes, spines, antenna_array, horns, vent_stacks, radar_dish, solar_fins, signal_halo, choir_crystals,
armor_plates, shell, magma_cracks, frost_crust, coral_growth, spore_pods, eye_cluster, tendrils, extra_legs, wings,
tank_treads, fins, saw_blades, claws, drill_nose, cooling_fans, ion_coils, thruster_pack, tail_stinger.
Each is drawn per view and per chassis size class (0 tiny <=10 px, 1 small, 2 medium, 3 large) from the silhouette of
the base frame, so it sits on the body of any chassis. Glowing bits write the emissive mask. Spinning or flickering
parts follow the animation frame number.

### backdrop(id, w, h)
- ids: every `Biome` in `BIOMES` plus `ship`, `nova`, `cantor`, `sim` (`BACKDROP_IDS`). Unknown ids fall back to barren.
- Layout: sky band above the horizon at 58% of the height (`horizonY(h)`), a calm ground strip below. Robots should
  stand at about horizon + 8..14% of h; keep the command bar over the bottom 20%. Contrast is low on purpose.
- Pixel scale: draw it at `ceil(screen/3)` x `ceil(screen/3)` and scale it 3x with the robots so the pixels match
  (the 3x robot rule in BATTLES.md). Results are cached per (id, w, h); do not mutate the returned image (clone first).
- `sim` is the holographic grid (Training Sim), `ship` the cruiser interior with a viewport (boarding), `nova` and
  `cantor` are the special places.

### battleFx(id) (fx.ts)
`battleFx(id): { frames: PixelImage[]; fps: number; ax: number; ay: number } | null`, cached, null for unknown ids (`BATTLE_FX_IDS`).
Frames are 1x pixels (16..48 px, 4..10 frames, alpha 0/255); the overlay draws them at an integer scale matched to the robot they land on (3x minimum, about 1.3x the robot silhouette, pixels at most twice the robot's), one-shot, at `fps`.
`(ax, ay)` is the frame pixel to place on the target: its body center, except `level_up_rays` and `swap_beam`
(its feet / ground contact). Ids: impact_kinetic, burst_thermal, embers (loop-friendly rising motes), shards_cryo, frost,
arc_ion, ring_signal, glitch, heal_sparkle, shield_hex, buff_up, debuff_down, core_projectile (spinning Logic Core, loop it
while it travels), sync_ring, restore_burst, powerdown_sparks, level_up_rays, swap_beam, charge_glow (loop while charging).
Files: `fxreg.ts` (registry), `fxkit.ts` (disc/ring/ray/spark helpers), `fxA|B|C.ts` (effects), `fx.ts` (public).
Contact sheets: `npx tsx tools/out/art-battle/fxsheet.ts [ids]` -> fx_dark.png / fx_light.png; `iconsheet.ts`; `fixsheet.ts`.

## Files
`compose.ts` (recipe to sheet), `recolor.ts` (palette mutation, hushed/restored), `crop.ts`, `kit.ts` + `prim.ts` (part toolkit),
`parts*.ts` (28 parts), `icons.ts`, `backdrop*.ts`, `index.ts`.
Previews: `npx tsx tools/out/art-battle/preview.ts parts|species|anims`, `preview2.ts icons|backdrops`, `check.ts`.
