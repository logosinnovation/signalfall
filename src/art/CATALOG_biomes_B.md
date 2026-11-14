# SIGNALFALL biome set B catalog (jungle, barren, toxic, crystal, terran) and mission props

Folder: `src/art/biomes/setB` (registered through `installSetB()` from `src/art/biomes/index.ts`). 16 px = 1 world unit. Generated from the live sheets by `tools/out/setB/catalog.ts`.

Conventions

- Every biome has the full scheme from `src/contracts/gameplay.ts`: textures `t_<biome>_<role>` for each of `BIOME_TEX_ROLES` and props `prop_<biome>_<role>` for each of `BIOME_PROP_ROLES`.
- Ground variants and `deco` (and `ground_alt` where its note says so) share one periodic border field per biome, so they mix by hash without hard seams; distinctive features sit at least 2 px inside the tile. `deco` is ground plus one feature, meant to be sprinkled. `ground_alt` and `path` are different materials (own field) meant for patches and trails.
- `cliff` is 16x16 and tiles vertically for any wall height (used at h=1 and h=2). `cliff_top` is the cap.
- `liquid` is animated (4 frames @ 3 fps, no variants); barren and toxic are used by the generator as engine kind `acid`, jungle, crystal and terran as `water`. Glow in animated textures is a fixed mask on pixels that do not move.
- `hazard` is a full ground-replacement tile with an emissive mask (it is used both walkable and blocked). Glow pixels are the same in every tile.
- Props are single-state sheets with `idle_down` (animated ones list frames). Frame = drawing canvas + 1 px outline margin; anchor is the bottom centre. `big` is meant for extruded placement (about 30 px wide), the rest are billboards.
- Terran `ground`, `cliff`, `cliff_top` and `liquid` are copies of the existing `t_terran_grass`, `t_terran_rock`, `t_terran_rock_top`, `t_terran_water` under the scheme ids (resolved at first use; a small local fallback exists if the source is missing).

## Jungle

### Textures

| id | size | tiles | frames | emissive | notes |
|---|---|---|---|---|---|
| `t_jungle_ground` | 16x16 | 6 | - | - | Deep moss floor. Variants: second moss, leaf litter, ferns, magenta flowers (sparse). |
| `t_jungle_ground_alt` | 16x16 | 5 | - | - | Plum-brown loam (mud). Variants: plain, dry puddle, roots, leaves. |
| `t_jungle_path` | 16x16 | 5 | - | - | Trodden olive earth. Variants: stepping stones, roots, leaf. |
| `t_jungle_cliff` | 16x16 | 6 | - | - | Teal basalt columns with broken ledges and moss; hanging-vine, magenta-bloom and crack variants. Tiles vertically. |
| `t_jungle_cliff_top` | 16x16 | 5 | - | - | Mossy plateau with rock showing through; stone, roots and bloom variants. |
| `t_jungle_liquid` | 16x16 | - | 4 @ 3 fps | - | Animated swamp water: duckweed, two lily pads, an expanding ripple. |
| `t_jungle_hazard` | 16x16 | 1 | - | yes | Thorn thicket: fat vines with bone barbs and two glowing magenta buds (emissive). |
| `t_jungle_deco` | 16x16 | 5 | - | - | Ground plus a feature: magenta bloom patch, fern clump, toadstools, leaf pile. |

### Props

| id | frame | anchor | frames | emissive | notes |
|---|---|---|---|---|---|
| `prop_jungle_big` | 32x48 | 16,48 | 1 | - | Broad canopy tree with buttress roots, hanging vines and magenta blossoms. |
| `prop_jungle_small` | 16x14 | 8,14 | 1 | - | Mossy teal boulder with a magenta bloom. |
| `prop_jungle_plant` | 18x18 | 9,18 | 1 | - | Fern with a flower spike. |
| `prop_jungle_cluster` | 24x20 | 12,20 | 1 | - | Orchid patch on a leaf bed. |
| `prop_jungle_debris` | 26x14 | 13,14 | 1 | - | Fallen mossy log with a cut end. |
| `prop_jungle_light` | 18x32 | 9,32 | 2 @ 2 fps | yes | Lantern bloom: stalk carrying a glowing magenta bulb (2-frame pulse, drifting spores). |

## Barren

### Textures

| id | size | tiles | frames | emissive | notes |
|---|---|---|---|---|---|
| `t_barren_ground` | 16x16 | 6 | - | - | Slate dust. Variants: scree, pebbles, cracked, rust stains. |
| `t_barren_ground_alt` | 16x16 | 4 | - | - | Iron-oxide rust dust. Variants: plain, rocks, wind drift. |
| `t_barren_path` | 16x16 | 5 | - | - | Packed gravel. Variants: flagstones, scuffs, riveted outpost plate. |
| `t_barren_cliff` | 16x16 | 6 | - | - | Stacked slate slabs with offset joints and rust seeps; crack and bolted-plate variants. Tiles vertically. |
| `t_barren_cliff_top` | 16x16 | 5 | - | - | Slate slab top with rust patches; slab, chip and rust variants. |
| `t_barren_liquid` | 16x16 | - | 4 @ 3 fps | - | Animated brine: desaturated teal with white salt flecks. |
| `t_barren_hazard` | 16x16 | 1 | - | yes | Radiation scar: glowing yellow trefoil stencil on cracked slate, two glowing fissures (emissive). |
| `t_barren_deco` | 16x16 | 5 | - | - | Ground plus a feature: bolted hatch, cable run, rust splash, crater, robot bones. |

### Props

| id | frame | anchor | frames | emissive | notes |
|---|---|---|---|---|---|
| `prop_barren_big` | 32x46 | 16,46 | 1 | - | Rust-streaked slate spire with strata. |
| `prop_barren_small` | 16x13 | 8,13 | 1 | - | Rust-stained slate boulder. |
| `prop_barren_plant` | 16x16 | 8,16 | 1 | - | Dead scrub with rust lichen. |
| `prop_barren_cluster` | 22x16 | 11,16 | 1 | - | Slate shard cluster. |
| `prop_barren_debris` | 26x17 | 13,17 | 1 | - | Torn hull plate, gear and bent robot arm from an outpost. |
| `prop_barren_light` | 16x36 | 8,36 | 2 @ 1 fps | yes | Outpost floodlight mast, amber lamp (2-frame flicker). |

## Toxic

### Textures

| id | size | tiles | frames | emissive | notes |
|---|---|---|---|---|---|
| `t_toxic_ground` | 16x16 | 6 | - | - | Bruise-plum sludge crust. Variants: olive pods, veins, glossy slicks, spots. |
| `t_toxic_ground_alt` | 16x16 | 5 | - | - | Sickly olive-green crust. Variants: bubbles, bones, drips. |
| `t_toxic_path` | 16x16 | 5 | - | - | Rotted boardwalk planks with slime. Variants: nails, slime, split plank. |
| `t_toxic_cliff` | 16x16 | 6 | - | - | Slumped, bulbous bruise-purple rock with green seepage; drip, pustule and crack variants. Tiles vertically. |
| `t_toxic_cliff_top` | 16x16 | 5 | - | - | Purple rock top; crust, spore pod and crack variants. |
| `t_toxic_liquid` | 16x16 | - | 4 @ 3 fps | yes | Animated viscous acid: slow diagonal flow, dark scum, bursting bubbles. Dim even emissive glow. |
| `t_toxic_hazard` | 16x16 | 1 | - | yes | Spore patch: puffball pods with violet freckles and drifting glowing spores (emissive). |
| `t_toxic_deco` | 16x16 | 5 | - | - | Ground plus a feature: violet toadstools, acid pool, slime splat, fungus-covered skull. |

### Props

| id | frame | anchor | frames | emissive | notes |
|---|---|---|---|---|---|
| `prop_toxic_big` | 32x46 | 16,46 | 1 | - | Giant spotted fungus tree: green cap, violet gills, dripping slime. |
| `prop_toxic_small` | 15x14 | 7,14 | 1 | - | Bruise-purple spore pod with lime pustules. |
| `prop_toxic_plant` | 16x24 | 8,24 | 1 | - | Three slime tendrils with violet bulbs. |
| `prop_toxic_cluster` | 24x19 | 12,19 | 1 | - | Violet and green mushroom cluster. |
| `prop_toxic_debris` | 26x17 | 13,17 | 1 | - | Toppled leaking drum with an ooze puddle. |
| `prop_toxic_light` | 18x32 | 9,32 | 2 @ 2 fps | yes | Glowcap: arched stalk hanging a luminous lime bulb (2-frame pulse). |

## Crystal

### Textures

| id | size | tiles | frames | emissive | notes |
|---|---|---|---|---|---|
| `t_crystal_ground` | 16x16 | 5 | - | - | Faceted indigo stone. Variants: dust, embedded shards, glowing seam. |
| `t_crystal_ground_alt` | 16x16 | 5 | - | - | Faceted quartz (violet). Variants: grit, pink geode, pink veins. |
| `t_crystal_path` | 16x16 | 5 | - | - | Four polished slabs, bevelled. Variants: cyan inlay, pink chip, crack. |
| `t_crystal_cliff` | 16x16 | 6 | - | - | Faceted prism columns (left face lit) with cyan veins; glint, pink-vein and fracture variants. Tiles vertically. |
| `t_crystal_cliff_top` | 16x16 | 5 | - | - | Faceted stone top; cyan cluster, pink crystal and seam variants. |
| `t_crystal_liquid` | 16x16 | - | 4 @ 3 fps | yes | Animated liquid light: flowing cyan-blue with drifting motes and pink sparks. Even emissive glow. |
| `t_crystal_hazard` | 16x16 | 1 | - | yes | Resonance scar: concentric pink, cyan and violet rings with radiating cracks (emissive). |
| `t_crystal_deco` | 16x16 | 5 | - | - | Ground plus a feature: crystal spikes, light pool, geode, glittering dust. |

### Props

| id | frame | anchor | frames | emissive | notes |
|---|---|---|---|---|---|
| `prop_crystal_big` | 32x46 | 16,46 | 1 | yes | Great cyan spire with pink side crystals on a stone base (inner light lines glow). |
| `prop_crystal_small` | 14x18 | 7,18 | 1 | yes | Single cyan shard with a pink sibling. |
| `prop_crystal_plant` | 18x18 | 9,18 | 1 | yes | Spray of pink crystal needles (tips glow). |
| `prop_crystal_cluster` | 24x17 | 12,17 | 1 | yes | Low geode cluster of cyan and pink prisms. |
| `prop_crystal_debris` | 24x13 | 12,13 | 1 | - | Snapped crystals lying on their sides. |
| `prop_crystal_light` | 16x32 | 8,32 | 2 @ 2 fps | yes | Crystal lantern on a plinth: the whole prism glows (2-frame pulse, pink motes). |

## Terran

### Textures

| id | size | tiles | frames | emissive | notes |
|---|---|---|---|---|---|
| `t_terran_ground` | 16x16 | 6 | - | - | Copy of t_terran_grass (identical art, new id) so the field matches the rest of the family. |
| `t_terran_ground_alt` | 16x16 | 5 | - | - | Golden meadow, shares the grass field. Variants: seed heads, tufts, stones. |
| `t_terran_path` | 16x16 | 5 | - | - | Light packed dirt. Variants: pebbles, wheel ruts, grass tuft. |
| `t_terran_cliff` | 16x16 | 5 | - | - | Copy of t_terran_rock (strata with moss and fissure variants). Tiles vertically. |
| `t_terran_cliff_top` | 16x16 | 4 | - | - | Copy of t_terran_rock_top. |
| `t_terran_liquid` | 16x16 | - | 4 @ 3 fps | - | Copy of t_terran_water (animated). |
| `t_terran_hazard` | 16x16 | 1 | - | yes | Scorched ground split by glowing embers, a wildfire scar (emissive; the Weather ability rains it out). |
| `t_terran_deco` | 16x16 | 5 | - | - | Grass plus a feature: wildflower patch, clover, red toadstools, dandelions. |

### Props

| id | frame | anchor | frames | emissive | notes |
|---|---|---|---|---|---|
| `prop_terran_big` | 30x48 | 15,48 | 1 | - | Tall fir in four needle tiers. |
| `prop_terran_small` | 16x13 | 8,13 | 1 | - | Lichen-covered stone with a grass tuft. |
| `prop_terran_plant` | 18x18 | 9,18 | 1 | - | Fern fronds and wildflower stalks. |
| `prop_terran_cluster` | 22x22 | 11,22 | 1 | - | Reeds with cattail spikes. |
| `prop_terran_debris` | 26x16 | 13,16 | 1 | - | Split log stack and a chopping stump. |
| `prop_terran_light` | 14x34 | 7,34 | 2 @ 2 fps | yes | Wooden post with a hanging lantern (2-frame flame). |

## Mission props

Shared by every biome (neutral steel, olive, canvas, sage and the hushed greys), placed by planet generation.

| id | frame | anchor | frames | emissive | notes |
|---|---|---|---|---|---|
| `prop_build_site` | 38x24 | 19,24 | 3 @ 3 fps | yes | Construct marker: bevelled hex plate with a glowing cyan outline (chase animation) and a crosshair. Drawn in oblique so it lies on the ground. |
| `prop_rubble` | 20x24 | 10,24 | 1 | - | Broken brick wall chunk with rebar and fallen blocks. Solid silhouette (extrude-friendly). |
| `prop_cache` | 20x18 | 10,18 | 2 @ 2 fps | yes | Olive supply case with a glowing amber latch and seam light; the beacon LED blinks. |
| `prop_beacon` | 16x32 | 8,32 | 2 @ 2 fps | yes | Landing beacon: tripod mast, three amber light bands that chase, cyan strobe on top. |
| `prop_terminal` | 18x24 | 9,24 | 3 @ 2 fps | yes | Hackable terminal: scrolling cyan text on a dark screen, cursor blink, amber status LED. |
| `prop_door_sealed` | 34x34 | 17,34 | 2 @ 1 fps | yes | Sealed blast door, two leaves, hazard band, red lock lamps blinking (2 frames). |
| `prop_lift` | 32x20 | 16,20 | 2 @ 1 fps | yes | Dead lift platform: dark control post with a slowly blinking red standby LED. Low and wide. |
| `prop_storm_pylon` | 24x50 | 12,50 | 3 @ 4 fps | yes | Weather station: spinning anemometer cups (3 frames), vane, dish, cyan instrument screen, lightning rod. |
| `prop_hab_small` | 40x34 | 20,34 | 1 | yes | Colony hab module: sage drum with a dome roof, airlock door and warm windows (emissive). |
| `prop_tent` | 28x22 | 14,22 | 1 | yes | Patched canvas A-frame tent with a lantern glowing inside the door. |
| `prop_solar` | 36x24 | 18,24 | 1 | - | Solar array: three tilted panels on a rail. |
| `prop_keycard` | 12x15 | 6,15 | 2 @ 3 fps | yes | Keycard with a magenta band and amber chip; the sparkle alternates (2 frames). |
| `prop_tracks` | 34x17 | 17,17 | 1 | - | Footprint trail decal (4 boot prints, no outline, neutral dark with a pale rim) for any ground colour. |
| `prop_nest` | 32x28 | 16,28 | 3 @ 4 fps | yes | Hushed charging cradle: grey cage and base, magenta core, static jitter frames (3). |
| `prop_wreck` | 34x22 | 17,22 | 2 @ 2 fps | yes | Crashed drone: dented shell, cracked lens, bent rotor arms, sparks and a smoke curl (2 frames). |
