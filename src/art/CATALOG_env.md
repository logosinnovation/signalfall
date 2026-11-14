# SIGNALFALL environment, props and sky catalog

Folders: `src/art/env` (textures), `src/art/props` (props), `src/art/sky` (sky bodies). 16 px = 1 world unit.

Conventions

- Textures are 16x16 unless the size column says 16x32 (two-unit walls, like `t_hab_wall`). All tile seamlessly; variants share every continuous field that touches the border, so the engine can mix them by hash.
- The 16x32 walls have their own cap and kick rows. Use the 16x16 repeating ones (`t_earth_wall_white`, `t_terran_rock`, `t_colony_wall`) for walls of any height.
- Animated textures (`frames`) have no variants. The engine builds their emissive mask from frame 0, so glow sits on pixels that do not move.
- Props are single-state sheets with an `idle_down` animation (animated ones list their frame count). The anchor is the ground contact point. Every prop keeps a 1 px transparent margin so its 1 px hue-matched outline is never clipped (fence and razor wire tile end to end on purpose).
- Sky bodies are sprite sheets (`art.sprite(id)`, one frame), far billboards with no outline and the anchor at their centre. Self-lit ones carry a glow mask. Note: `engine.artTexture` currently reads `art.texture(id)`, so it needs a fallback to `art.sprite(id)?.image` (see the integrator requests).

## Textures

| id | size | tiles | frames | emissive | notes |
|---|---|---|---|---|---|
| `t_acid` | 16x16 | 1 | 4 @ 3 fps | yes | Animated (4 frames, 3 fps), sickly green with popping bubbles; dim, even emissive glow. |
| `t_chasm` | 16x16 | 3 | - | - | Void: near-black violet with a few faint motes. |
| `t_chasm_edge` | 16x16 | 2 | - | - | Extra: rocky lip over void (lip in rows 0-4). |
| `t_colony_floor` | 16x16 | 5 | - | - | Colony composite paving; plate and moss variants. |
| `t_colony_wall` | 16x16 | 7 | - | - | Corrugated pale-green prefab panel; patch and rust variants. |
| `t_concrete` | 16x16 | 6 | - | - | Station X rough stained concrete; crack, rust and patch variants. Mid-low value on purpose: the sodium light does the rest. |
| `t_dome_glass` | 16x16 | 6 | - | - | Cyan glass panes in a steel lattice (top and left edges). Glare and crack variants are rare. |
| `t_earth_grass` | 16x16 | 5 | - | - | Base lawn. Variants share one periodic field, so they mix freely; t_earth_grass_flowers uses the same field and blends with it. |
| `t_earth_grass_flowers` | 16x16 | 4 | - | - | Meadow patches; 1 of 4 tiles is plain grass so flowers stay sparse. |
| `t_earth_hedge` | 16x16 | 4 | - | - | Dense leaf mass; berry variant. |
| `t_earth_launchpad` | 16x16 | 5 | - | - | Concrete with an expansion joint at the bottom and right edge; plate and amber corner-marker variants. |
| `t_earth_launchpad_stripe` | 16x16 | 1 | - | - | Extra: solid amber lane stripe tile (place it explicitly). |
| `t_earth_path` | 16x16 | 4 | - | - | Stone pavers in two rows. Mortar is part of the stones; variants add moss. |
| `t_earth_plaza` | 16x16 | 11 | - | - | Polished academy tile, 8x8 cells. Inlay and medallion tiles are rare variants and stay inside the tile, so edges always match. |
| `t_earth_roof` | 16x16 | 4 | - | - | Navy shingle rows (4 px per row, 8 px scales); moss variant. |
| `t_earth_sand` | 16x16 | 4 | - | - | Ripples; shell variant. |
| `t_earth_sea` | 16x16 | 1 | 4 @ 3 fps | - | Animated, 4 frames at 3 fps, loops seamlessly (waves move 2 px per frame). No variants (the engine uses frames). |
| `t_earth_wall_white` | 16x16 | 5 | - | - | 16x16, repeats vertically for any wall height. Variants: stain, ivy. |
| `t_hab_roof` | 16x16 | 6 | - | - | White roof panels; solar array, vent and hatch variants. |
| `t_hab_wall` | 16x32 | 5 | - | yes | Library sample (16x32). Emissive light strip. |
| `t_hab_wall_lit` | 16x32 | 5 | - | yes | 16x32 habitat wall with a lit ribbon window (warm amber, emissive) plus the cyan strip. Variants change only the lower panel. |
| `t_hangar_floor` | 16x16 | 6 | - | - | Epoxy concrete with expansion joints; drain, oil and tyre-mark variants. |
| `t_hangar_floor_line` | 16x16 | 1 | - | - | Extra: amber lane stripe tile. |
| `t_ice` | 16x16 | 4 | - | - | Frozen-lake plates with pale hairline cracks; plate centres are fixed so variants edge-match. |
| `t_int_floor_carpet` | 16x16 | 5 | - | - | Quarters carpet: teal weave; rare amber rug variant. |
| `t_int_floor_lab` | 16x16 | 5 | - | - | Sterile white tile with cyan grout; drain and scuff variants. |
| `t_int_floor_tile` | 16x16 | 5 | - | - | Mess hall: cream and sage checker, 8x8 cells. |
| `t_int_soil` | 16x16 | 5 | - | - | Hydroponics bed soil; sprout and furrow variants. |
| `t_int_wall` | 16x32 | 5 | - | - | 16x32 interior wall: cream upper, dado rail, teal wainscot, navy skirting. Variants: noticeboard, wall socket. |
| `t_lava` | 16x16 | 1 | 4 @ 3 fps | yes | Animated (4 frames, 3 fps). Crust and glowing channels sit at fixed pixels; the emissive mask (own colours) covers pools and cracks. |
| `t_metal_door` | 16x32 | 1 | - | yes | 16x32 sealed bulkhead door; the red lock lamp is emissive. |
| `t_metal_door_open` | 16x32 | 1 | - | yes | Extra: open state, dark corridor, green lamp (emissive). |
| `t_moon_crater` | 16x16 | 3 | - | - | Feature tiles (the crater and rim stay inside the tile). Place deliberately or sprinkle. |
| `t_moon_metal` | 16x16 | 4 | - | - | Diamond-tread walkway with a bevelled frame; bolt and grate variants. |
| `t_moon_pad` | 16x16 | 4 | - | yes | Landing pad plate with a recessed amber lamp at the centre of every tile (emissive, same pixels in all variants). |
| `t_moon_pad_line` | 16x16 | 1 | - | - | Extra: amber lane stripe tile. |
| `t_moon_pad_plain` | 16x16 | 5 | - | - | Extra: pad plate without lamps, for the interior of large pads. |
| `t_moon_path` | 16x16 | 4 | - | - | Lilac paver walkway. |
| `t_moon_regolith` | 16x16 | 7 | - | - | Library sample, refined: 3 of the 7 tiles are plain and features are rare. |
| `t_moon_regolith_dark` | 16x16 | 4 | - | - | Darker accent ground (shadowed hollows). Does not edge-match t_moon_regolith; use it as a patch. |
| `t_phx_floor` | 16x16 | 5 | - | - | Two bevelled plates per tile. Variants: scuffed, diamond tread, hatch. |
| `t_phx_grate` | 16x16 | 4 | - | - | Dark void under lit bars; drain variant. |
| `t_phx_pad` | 16x16 | 1 | - | - | Charging pad, off (dim teal ring). |
| `t_phx_pad_lit` | 16x16 | 1 | - | yes | Charging pad, on. Emissive cyan ring and amber bolt. |
| `t_phx_stripe` | 16x16 | 2 | - | - | Amber and ink hazard stripes, 45 degrees, 8 px period. |
| `t_phx_wall` | 16x32 | 6 | - | - | 16x32 bulkhead: panel, rail, kick plate with hazard ticks. Variants: pipes, hatch, vent. |
| `t_phx_wall_window` | 16x32 | 1 | - | yes | 16x32 viewport. The pane is opaque deep space with a few emissive stars and a glass sheen (engine wall materials are not alpha-tested, so a see-through pane would render black). To show Earth, place a sky/prop billboard in front of the pane at the scene level. |
| `t_relay_base` | 16x16 | 1 | - | - | Relay platform, unpowered (dim traces). |
| `t_relay_base_lit` | 16x16 | 1 | - | yes | Extra: powered state, cyan traces (emissive). |
| `t_rubble` | 16x16 | 3 | - | - | Piled broken stone (the gate that blocks until cleared). |
| `t_ship_floor` | 16x16 | 4 | - | yes | Cruiser deck plate with an amber guide light inlaid in the left edge (emissive, shared by all variants). |
| `t_ship_floor_room` | 16x16 | 9 | - | - | Warm wood plank floor (amber and brown). 8 variants; the rug is rare. |
| `t_ship_floor_room_plum` | 16x16 | 9 | - | - | Extra room tint: plum planks. |
| `t_ship_floor_room_sage` | 16x16 | 9 | - | - | Extra room tint: sage planks. |
| `t_ship_floor_room_teal` | 16x16 | 9 | - | - | Extra room tint: teal planks. |
| `t_ship_wall` | 16x32 | 5 | - | - | 16x32 cozy bulkhead: cream, teal rail, wood wainscot, brass kick. Variants: vent, framed star chart. |
| `t_ship_wall_lamp` | 16x32 | 1 | - | yes | Extra: same wall with a warm sconce (emissive). |
| `t_ship_wall_window` | 16x32 | 1 | - | yes | 16x32 round porthole with a brass rim; the stars are emissive. |
| `t_ship_wood` | 16x16 | 4 | - | - | Bunk-wood planks; knot and nail variants. |
| `t_snow` | 16x16 | 4 | - | - | Soft drifts; track and rock variants. |
| `t_stationx_wall` | 16x32 | 5 | - | - | 16x32 bunker wall: formwork ties and slab seams. Variants: rust streak, red chevron stencil. |
| `t_stationx_wall_lamp` | 16x32 | 1 | - | yes | Extra: bunker wall with a caged sodium work lamp (emissive). |
| `t_terran_dirt` | 16x16 | 4 | - | - | Packed dirt; pebble and root variants. |
| `t_terran_grass` | 16x16 | 6 | - | - | Lush green grass (cooler than Earth); clover and flower variants. |
| `t_terran_rock` | 16x16 | 5 | - | - | 16x16 cliff face with strata lines; tiles vertically for any cliff height. Moss and fissure variants. |
| `t_terran_rock_top` | 16x16 | 4 | - | - | Top of a cliff block; moss and grass-fringe variants. |
| `t_terran_shallows` | 16x16 | 1 | 4 @ 3 fps | - | Animated shallows over a sandy bed. |
| `t_terran_tallgrass` | 16x16 | 4 | - | - | Encounter grass: dark, dense blades with lit tips; seed-head variant. |
| `t_terran_water` | 16x16 | 1 | 4 @ 3 fps | - | Animated, 4 frames at 3 fps. |
| `t_warning_stripe` | 16x16 | 2 | - | - | Red and pale-grey diagonal stripes. |

(`t_metal_floor` belongs to the art library; it is a quality-bar sample.)

## Props

| id | frame | anchor | frames | emissive | notes |
|---|---|---|---|---|---|
| `prop_antenna` | 18x52 | 9,52 | 2 @ 1.5 fps | yes | Lattice mast with a blinking red beacon (2 frames). |
| `prop_barrel` | 16x20 | 8,20 | 1 @ 4 fps | - | Orange drum with a hazard band. |
| `prop_bench` | 34x18 | 17,18 | 1 @ 4 fps | - | Wood and steel bench. |
| `prop_bunk` | 34x30 | 17,30 | 1 @ 4 fps | - | Two-tier bunk (teal and amber blankets). |
| `prop_bush` | 16x16 | 8,16 | 1 @ 4 fps | - | Round bush. |
| `prop_bush_berries` | 16x16 | 8,16 | 1 @ 4 fps | - | Extra: bush with red berries. |
| `prop_cargo_stack` | 34x34 | 17,34 | 1 @ 4 fps | - | Three stacked containers (orange, blue, olive). |
| `prop_chair` | 14x18 | 7,18 | 1 @ 4 fps | - | Teal swivel chair. |
| `prop_console` | 18x24 | 9,24 | 3 @ 2 fps | yes | Teal screen console; 3-frame scan line (emissive). |
| `prop_crate` | 16x16 | 8,16 | 1 @ 4 fps | - | Wood crate with steel corner brackets. |
| `prop_cruiser` | 138x60 | 69,60 | 2 @ 1.5 fps | yes | Galactic Cruiser Series 3, side view facing right: cream hull, teal livery, lit portholes, observation dome, nacelle (emissive, 2 frames). |
| `prop_crystal` | 18x30 | 9,30 | 4 @ 3 fps | yes | Choir fragment: cyan prism with violet shards; the glowing core pulses (4 frames, emissive). |
| `prop_dish` | 32x34 | 16,34 | 1 @ 4 fps | yes | Parabolic dish with an emissive feed LED. |
| `prop_fence` | 16x16 | 8,16 | 1 @ 4 fps | - | White picket fence segment; tiles end to end. |
| `prop_flag_spaceforce` | 26x46 | 13,46 | 2 @ 1.6 fps | - | Original Space Force flag: navy field, white orbital arc and amber star. 2-frame wave. |
| `prop_flowers` | 16x14 | 8,14 | 1 @ 4 fps | - | Flower clump. |
| `prop_hydro_plants` | 32x28 | 16,28 | 1 @ 4 fps | yes | Hydroponic rack with a magenta grow-light bar (emissive). |
| `prop_lamp_post` | 16x42 | 8,42 | 1 @ 4 fps | yes | Navy cast-iron lantern (Cape Meridian). Glass is emissive amber. |
| `prop_locker` | 16x32 | 8,32 | 1 @ 4 fps | yes | Steel locker with a cyan service band. |
| `prop_plant_pot` | 16x22 | 8,22 | 1 @ 4 fps | - | Terracotta pot with a leafy plant. |
| `prop_podium` | 18x22 | 9,22 | 1 @ 4 fps | - | Navy lectern with a gold seal. |
| `prop_pylon` | 16x34 | 8,34 | 4 @ 2 fps | yes | Steel pylon with a glowing cyan orb (4-frame pulse, emissive). |
| `prop_razorwire` | 16x18 | 8,18 | 1 @ 4 fps | - | Razor-wire segment; tiles end to end. |
| `prop_relay_tower` | 34x84 | 17,84 | 4 @ 3 fps | yes | Tall relay tower with a pulsing cyan beacon (4 frames, emissive). |
| `prop_rock_big` | 32x24 | 16,24 | 1 @ 4 fps | - | Large boulder with a crack. |
| `prop_rock_big_moon` | 32x24 | 16,24 | 1 @ 4 fps | - | Extra: large regolith-coloured rock. |
| `prop_rock_small` | 16x13 | 8,13 | 1 @ 4 fps | - | Small boulder (warm grey). |
| `prop_rock_small_moon` | 16x13 | 8,13 | 1 @ 4 fps | - | Extra: small regolith-coloured rock. |
| `prop_rover` | 44x28 | 22,28 | 1 @ 4 fps | yes | Moon buggy, side view facing right; headlamp and nav light (emissive). |
| `prop_screen_wall` | 52x36 | 26,36 | 3 @ 2 fps | yes | Wall display: radar sweep, bars and trace (3 frames, emissive). |
| `prop_shuttle_phoenix` | 106x48 | 53,48 | 2 @ 2 fps | yes | The Phoenix, side view facing right: flame emblem on the fin, cockpit, portholes, engines (emissive, 2-frame flicker). |
| `prop_sign_post` | 18x26 | 9,26 | 1 @ 4 fps | - | Wooden two-way signpost (tick marks instead of text). |
| `prop_streetlight_moon` | 20x50 | 10,50 | 1 @ 4 fps | yes | Tall white composite pole with a cold cyan lamp (emissive). |
| `prop_table` | 34x22 | 17,22 | 1 @ 4 fps | yes | Wood table with a mug, plate and datapad. |
| `prop_tree_palm` | 32x48 | 16,48 | 1 @ 4 fps | - | Palm with a curved trunk and drooping fronds. |
| `prop_tree_round` | 32x42 | 16,42 | 1 @ 4 fps | - | Original rounded-canopy tree (extrude or billboard). |
| `prop_vent` | 16x18 | 8,18 | 1 @ 4 fps | - | Louvred vent stack. |
| `prop_watchtower` | 36x70 | 18,70 | 1 @ 4 fps | yes | Station X tower: sodium window strip, searchlight and strobe (emissive). |

## Sky

| id | size | anchor | emissive | notes |
|---|---|---|---|---|
| `sky_earth` | 96x96 | 48,48 | yes | 96x96 Earth, lit from the upper left, terminator lower right, cloud bands, polar caps; emissive city lights on the dark side. |
| `sky_earth_small` | 32x32 | 16,16 | - | 32x32 Earth for the Phoenix viewport and distant views. |
| `sky_halcyon` | 80x80 | 40,40 | - | 80x80 Halcyon from orbit: green land, gold deserts, teal oceans. |
| `sky_moon` | 64x64 | 32,32 | - | 64x64 Moon with maria and craters, terminator lower right. |
| `sky_nebula_a` | 128x96 | 64,48 | yes | 128x96 violet and magenta dithered cloud (self-lit). |
| `sky_nebula_b` | 128x96 | 64,48 | yes | 128x96 teal and blue dithered cloud (self-lit). |
| `sky_ringed_planet` | 112x72 | 56,36 | - | 112x72 banded gas giant with a tilted ring crossing its disc. |
| `sky_stars_tile` | 64x64 | 32,32 | yes | 64x64 star field, tiles seamlessly (self-lit). |
| `sky_sun` | 96x96 | 48,48 | yes | 96x96 glow (self-lit, dithered halo). |
