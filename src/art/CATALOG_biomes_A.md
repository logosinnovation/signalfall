# SIGNALFALL biome art, set A: ocean, ice, magma, gas, desert

Folder: `src/art/biomes/setA` (entry `installSetA()`, called from `src/art/biomes/index.ts`). 16 px = 1 world unit.
Naming follows `BIOME_TEX_ROLES` / `BIOME_PROP_ROLES` in `src/contracts/gameplay.ts`: textures `t_<biome>_<role>`, props `prop_<biome>_<role>`.

## Conventions

- All textures are 16x16 and tile seamlessly. Tile counts below are base image plus variants; the engine picks one per tile by hash.
- **Variants edge-match the base**: every continuous field that touches the border (ripples, noise, plate layout, band rows, vein layout) is shared, and the distinctive features (shells, rocks, cracks, tracks, pebbles) sit 2 px or more inside the edge. `ground` lists plain tiles more than once, so features stay rare. `tools/out/setA/verify.ts` counts border pixels that differ from the base (at most 12 of 64, all single-pixel grain). Seams are otherwise guaranteed by periodic construction (period-16 noise, wrapped stamps) and were inspected in the 3x3, MIXED and diorama views.
- `ground_alt` is a patch tile, one clear tone step away from `ground` on purpose. Ocean and ice share the ground's periodic ripple field, so their patches blend into it; magma (cinder gravel), gas (Seeder plating) and desert (rust dune slopes) use their own pattern so the patch is easy to spot.
- `cliff` is a 16x16 side texture, periodic in both axes, so it repeats up a wall of any height with no cap or kick rows. `cliff_top` is the separate floor tile for the cap.
- `liquid` is animated (4 frames, frame 0 = `image`, loops seamlessly: waves, floes and clouds move a whole number of pixels per frame on the 16 px period). No variants.
- Emissive: the engine builds the glow from the texture's own colours wherever the mask alpha is above zero, and animated textures use a static mask built from frame 0. So glow pixels sit at fixed positions: `t_magma_liquid` marks open lava plus a red-hot rim around each crust slab (the rim is painted red in every frame; the slabs themselves stay dark and unmasked). Hazards glow only where the glow colour sits: fire-coral tips, vent core and cracks, hot-rock fissures, ion arcs, radiation glass. Water-like liquids carry no mask.
- Props are single-state sheets with an `idle_down` animation. The anchor is the bottom-centre ground contact (a 1 px outline margin surrounds the drawing, so sizes are 2 px larger than the drawn area). Outline is the full hue-matched dark outline. Light props carry an emissive mask; `prop_magma_light` flickers (3 frames at 6 fps).
- Sizes: `big` landmarks are 44 to 48 px of drawing (34x46, 34x48, 26x50 sheets).

## Look, one line each

| Biome | Ground | Signature |
|---|---|---|
| ocean | wet sand: cool grey-beige with wind ripples | turquoise caustic lagoon, pink coral rock, bleached boardwalk planks, fire-coral hazard with glowing tips |
| ice | pale blue snow with lilac shadows | blue glacier wall with lilac sediment bands, ice-slab pavers, deep water with drifting floes, glowing cyan cold vents |
| magma | black basalt plates, faint violet-brown | columnar basalt cliffs, polished obsidian path, orange-red lava with floating crust, glowing hot-rock fissures |
| gas | violet-grey riveted platform decking | verdigris Seeder diamond plating with brass studs, grating over the void, peach and violet cloud sea, ion-arc plating |
| desert | ochre sand, wind ripples | banded rust-and-ochre mesa strata, sun-baked flagstones, bubbling quicksand, glowing green radiation glass |

## Textures

| id | size | tiles | frames | emissive | notes |
|---|---|---|---|---|---|
| `t_ocean_ground` | 16x16 | 6 | - | - | Wet sand. Variants: shell, coral bits, crab burrows. |
| `t_ocean_ground_alt` | 16x16 | 4 | - | - | Pale dry sand, coral gravel on two of the variants. |
| `t_ocean_path` | 16x16 | 5 | - | - | Driftwood boardwalk, 4 px planks with nails; knot and sand-drift variants. |
| `t_ocean_cliff` | 16x16 | 5 | - | - | Pitted pink coral limestone; coral, algae and barnacle variants. |
| `t_ocean_cliff_top` | 16x16 | 4 | - | - | Reef rock top; tide-pool and coral-inlay variants. |
| `t_ocean_liquid` | 16x16 | - | 4 @ 3 fps | - | Turquoise lagoon with moving caustic filaments. |
| `t_ocean_hazard` | 16x16 | 1 | - | yes | Fire-coral thicket on dark reef rock; glowing pink tips and polyps. |
| `t_ocean_deco` | 16x16 | 4 | - | - | Beach wrack on the ground field: starfish, kelp mat, shells, urchin. |
| `t_ice_ground` | 16x16 | 6 | - | - | Soft snow drifts. Variants: animal tracks, glints, pebbles. |
| `t_ice_ground_alt` | 16x16 | 4 | - | - | Bluer, shadowed rime crust with frost flakes. |
| `t_ice_path` | 16x16 | 4 | - | - | Staggered ice-slab pavers; crack and snow variants. |
| `t_ice_cliff` | 16x16 | 5 | - | - | Glacier face: vertical streaks, lilac bands; crack, stone and icicle variants. |
| `t_ice_cliff_top` | 16x16 | 4 | - | - | Snow cap; rock and bare-ice variants. |
| `t_ice_liquid` | 16x16 | - | 4 @ 3 fps | - | Deep icy water, pale floes drifting 4 px per frame. |
| `t_ice_hazard` | 16x16 | 1 | - | yes | Cold vent: rimed throat with a glowing cyan core and cracks. |
| `t_ice_deco` | 16x16 | 4 | - | - | Ice shards, frost flower, buried rock, drift ridge. |
| `t_magma_ground` | 16x16 | 6 | - | - | Cracked basalt plates (3x3 jittered cells); pit, ash and scorch variants. |
| `t_magma_ground_alt` | 16x16 | 4 | - | - | Pale cinder gravel flats. |
| `t_magma_path` | 16x16 | 4 | - | - | Polished obsidian slabs, purple-grey with a sheen streak. |
| `t_magma_cliff` | 16x16 | 5 | - | - | Columnar basalt, joint every 8 rows, column-specific offsets; chip, sulfur and ember-crack variants. |
| `t_magma_cliff_top` | 16x16 | 4 | - | - | Lit column tops; cinder and sulfur variants. |
| `t_magma_liquid` | 16x16 | - | 4 @ 3 fps | yes | Lava with floating crust slabs; heat waves travel diagonally. Mask = open lava plus hot crust rim. |
| `t_magma_hazard` | 16x16 | 1 | - | yes | The ground's plate fissures, some open and glowing. |
| `t_magma_deco` | 16x16 | 4 | - | - | Sulfur crystals, ash mound, obsidian shard, cold ember pit. |
| `t_gas_ground` | 16x16 | 6 | - | - | Riveted decking, 8x8 plates; scuff, vent and bolted-patch variants. |
| `t_gas_ground_alt` | 16x16 | 4 | - | - | Old Seeder plating: embossed diamonds, brass studs; worn and glyph variants. |
| `t_gas_path` | 16x16 | 4 | - | - | Bar grating over the void (cloud glow below). |
| `t_gas_cliff` | 16x16 | 5 | - | - | Platform hull side: central girder, cross-braces every 8 rows; rust, brass pipe and panel variants. |
| `t_gas_cliff_top` | 16x16 | 4 | - | - | Deck cap plate with trim groove; hatch and stain variants. |
| `t_gas_liquid` | 16x16 | - | 4 @ 2 fps | - | Cloud sea: two peach-and-violet layers drifting at 4 and 8 px per frame. |
| `t_gas_hazard` | 16x16 | 1 | - | yes | Scorched plating crossed by glowing violet ion arcs; arcs join across tile borders. |
| `t_gas_deco` | 16x16 | 4 | - | - | Painted chevrons, brass ring, round hatch, cable run. |
| `t_desert_ground` | 16x16 | 6 | - | - | Rippled ochre sand; pebble, grass-tuft and lizard-track variants. |
| `t_desert_ground_alt` | 16x16 | 4 | - | - | Rust-tinted dune slopes. |
| `t_desert_path` | 16x16 | 4 | - | - | Sun-baked flagstones with sand-filled joints. |
| `t_desert_cliff` | 16x16 | 5 | - | - | Mesa strata (7 colour bands, wobbled edges); groove, hollow and boulder variants. |
| `t_desert_cliff_top` | 16x16 | 4 | - | - | Rust caprock; sand-drift and crack variants. |
| `t_desert_liquid` | 16x16 | - | 4 @ 3 fps | - | Quicksand: slow ripples plus bubbles that swell and pop. |
| `t_desert_hazard` | 16x16 | 1 | - | yes | Radiation glass: fused green slabs on glazed sand, glowing. |
| `t_desert_deco` | 16x16 | 4 | - | - | Cracked clay, stone scatter, bleached skull, seedling cactus. |

## Props

| id | size | anchor | frames | emissive | notes |
|---|---|---|---|---|---|
| `prop_ocean_big` | 34x46 | 17,46 | - | - | Sea arch of coral rock with a coral crown. |
| `prop_ocean_small` | 18x15 | 9,15 | - | yes | Giant clam, pearl glints. |
| `prop_ocean_plant` | 18x28 | 9,28 | - | - | Kelp with air bladders. |
| `prop_ocean_cluster` | 26x22 | 13,22 | - | - | Brain coral and tube corals. |
| `prop_ocean_debris` | 30x18 | 15,18 | - | - | Wreck ribs and keel in a sand drift. |
| `prop_ocean_light` | 16x32 | 8,32 | - | yes | Glass float lantern on a driftwood post. |
| `prop_ice_big` | 34x48 | 17,48 | - | - | Ice crystal spire on a snow drift. |
| `prop_ice_small` | 18x15 | 9,15 | - | - | Snow-capped lilac boulder. |
| `prop_ice_plant` | 20x28 | 10,28 | - | - | Rimed bare shrub. |
| `prop_ice_cluster` | 26x22 | 13,22 | - | - | Ice crystal cluster. |
| `prop_ice_debris` | 30x18 | 15,18 | - | - | Half-buried supply crate, signal pole, panel shard. |
| `prop_ice_light` | 16x32 | 8,32 | - | yes | Mast lamp with a glowing cyan crystal and icicles. |
| `prop_magma_big` | 34x48 | 17,48 | - | yes | Basalt spire with glowing fissures and a slag skirt. |
| `prop_magma_small` | 18x15 | 9,15 | - | yes | Basalt rock with a glowing crack. |
| `prop_magma_plant` | 18x26 | 9,26 | - | yes | Cinder bloom: charred stalks, ember petals. |
| `prop_magma_cluster` | 26x26 | 13,26 | - | - | Hexagonal basalt columns. |
| `prop_magma_debris` | 30x17 | 15,17 | - | yes | Slag heap with a bent hull plate and glowing seams. |
| `prop_magma_light` | 16x30 | 8,30 | 3 @ 6 fps | yes | Stone brazier with a flickering flame. |
| `prop_gas_big` | 26x50 | 13,50 | - | yes | Seeder spire: bronze-teal tower, brass rings, glowing slit windows. |
| `prop_gas_small` | 16x18 | 8,18 | - | yes | Gas canister with valve and status lamp. |
| `prop_gas_plant` | 20x30 | 10,30 | - | - | Sky-bladder: pink buoyant bulb on a clamped stalk. |
| `prop_gas_cluster` | 26x22 | 13,22 | - | yes | Three tanks with a brass manifold and lamps. |
| `prop_gas_debris` | 30x17 | 15,17 | - | yes | Fallen girder and buckled plating, one warm cut end. |
| `prop_gas_light` | 14x32 | 7,32 | - | yes | Seeder lamp post, peach orb in a brass cage. |
| `prop_desert_big` | 34x48 | 17,48 | - | - | Hoodoo butte: three banded pillars with caprocks. |
| `prop_desert_small` | 18x14 | 9,14 | - | - | Banded sandstone rock. |
| `prop_desert_plant` | 20x30 | 10,30 | - | - | Spined cactus with a pink flower. |
| `prop_desert_cluster` | 26x17 | 13,17 | - | - | Two agave rosettes, one in bloom. |
| `prop_desert_debris` | 30x19 | 15,19 | - | - | Cart wheel, crate and a bleached skull in the sand. |
| `prop_desert_light` | 16x30 | 8,30 | - | yes | Adobe lantern pillar with an amber niche and a rag. |

## Tools

- `npx tsx tools/out/setA/verify.ts` checks every role id: size, variants, frames, emissive, pure-magenta pixels, variant border match, and that no prop floats above its anchor.
- `npx tsx tools/out/setA/scene.ts <biome>` writes a diorama to `tools/out/art/setA_diorama_<biome>.png`.
