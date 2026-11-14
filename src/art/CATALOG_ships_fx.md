# Ships, FX and ability icons: catalog

Code lives in `src/art/ships/`, `src/art/fx/` and `src/art/icons/abilities.ts` (registered from each folder's `install()`; the icons file through one extra import and call in `icons/index.ts`). Everything is generated, deterministic (no `Math.random`, no `Date.now`), and every sprite has `idle_down` plus an emissive mask.

## Conventions

**Ships** are side views facing right (the engine mirrors enemies). One anim, `idle_down`, 4 frames looping: engine plume flicker, blinking running lights, and per-ship life (the hushed ships add scanline-jitter "static" frames, the Sentinel's halo node orbits, the Ark's relay beads chase round its lattice). Frame 0 is a complete, good-looking still, because `scenes/shipcombat/view3d.ts` currently shows only cell 0. Sheets are one row of frames. A 1-px transparent margin surrounds every hull and a selective outline (lit rim on top and left edges) is applied, tuned for black space. Emissive masks are small on purpose (engine cores, windows, optics, thin lattice lines) because the combat view applies a glow strength of 2.4 with bloom.

**FX** are centred on their anchor (`anchorX/anchorY` is the frame centre) unless noted, and use one animation:

- `idle_down` is the effect itself. `loop: false` for one-shots (explosions, bursts, hits, reboot, scan ring) and `loop: true` for continuous effects (bolts, beams, tether, foam, heal, static, warp, relay pulse, shield bubble, construct).
- `play` is an alias of `idle_down` (same frames and fps), for callers that prefer a verb.
- Projectiles (`fx_bolt_*`, `fx_laser`, `fx_missile`, `fx_ion`) face right, the head at the right edge. Rotate or mirror them in the engine.
- No outline pass: glows are lit shapes. Alpha is 0 or 255 (soft edges are dithered). Every pixel that glows is also in the emissive mask.
- **Tileable on x with no margin and no end caps:** `fx_tether_line` (period 16) and `fx_beam` (period 16). Their frames scroll 4 px per frame, so a 4-frame loop is seamless. `fx_laser` is a pointed bolt, not a tile.

**Icons** are 12x12 (content inside a 1-px margin, hue-matched dark outline, lit top-left), tinted to the owner's role: Engineer orange, Scout violet, Scientist cyan and white, Military olive. The seven non-ability icons (`i_radio`, `i_ship_*`, `i_reactor`) are also 12x12.

## Ships

| id | size | anchor | anim | Notes |
|---|---|---|---|---|
| `ship_player` | 160x64 | 80,32 | 4 f @ 8 fps | Galactic Cruiser Series 3, combat trim. Same cream hull, teal livery and brass pin-stripe as `prop_cruiser`: glass observation dome, two decks of lit portholes, brass-collared nacelle with a cyan plume, dorsal fin with comms mast, keel pod with a shield-emitter dish, dorsal twin turret, ventral missile pod, nose sensor mast. |
| `ship_player_damaged` | 160x64 | 80,32 | 4 f @ 8 fps | Drop-in swap (same size and anchor): scorched hull, a jagged breach with fire glow, torn plate, dead windows, nacelle fire, venting sparks. |
| `ship_player_damage_overlay` | 160x64 | 80,32 | 4 f @ 8 fps | The damage alone on transparent pixels (no outline), for compositing over `ship_player` or any state in between. Frames line up with `ship_player` frame for frame. |
| `ship_hushed_drone` | 80x48 | 40,24 | 4 f @ 6 fps | Drained grey-violet survey drone: domed shell, single big magenta lens, survey dish, dangling sensor pod and cables, a cracked panel, twin magenta plumes. Frame 3 is a scanline-jitter glitch frame, frame 1 a mild one. |
| `ship_hushed_picket` | 112x52 | 56,26 | 4 f @ 6 fps | Spindle hull with swept dorsal and ventral fins, a hammerhead prow carrying three magenta optics, long dorsal ion cannon, drained ventral cannon, dashed magenta Hush ring, three-nozzle tail with plumes. Static frames as the drone. |
| `ship_raider_corvette` | 120x56 | 60,28 | 4 f @ 8 fps | Patchwork scavenger: rust plate with welded stolen panels (teal cruiser paint, grey, drab), bolted cargo containers on top, two smoky stacks, amber cockpit glass, heavy mining laser, missile rack, swinging chain, tattered flag, mismatched engines with sloppy orange plumes. |
| `ship_raider_gunship` | 144x68 | 72,34 | 4 f @ 8 fps | Armoured wedge: dark iron with rust-plate prow and flank armour, red chevron band, bridge tower with amber windows, dorsal twin burst lasers, ventral twin turret, missile pod on a stub wing, a chained cargo pod slung underneath, three aft engines. |
| `ship_seeder_sentinel` | 130x72 | 65,36 | 4 f @ 5 fps | Ancient Seeder craft: slender fluted ivory hull, two long swept-back folded vanes, gold collars, one gold-bezelled cyan eye, crystal lance at the nose, cyan drive halo, and a gold shield halo ring (back half behind the hull) with a bright node orbiting it. |
| `ship_warden_ark` | 200x96 | 100,48 | 4 f @ 4 fps | The Warden's lattice ark: dark indigo keel inside a cage of pale struts with gold sockets (a cyan relay bead lights in sequence), six magenta weapon bays, the Warden's striated magenta iris in a gold bezel at the prow with a breathing slit pupil, prow blade, three cold-plume engines aft, root-cables trailing below. |

## FX

| id | size | frames | loop | Notes |
|---|---|---|---|---|
| `fx_explosion_small` | 32x32 | 8 @ 16 | no | Flash, rough fireball, shock ring, debris sparks, cooling to dark smoke. |
| `fx_explosion_big` | 64x64 | 12 @ 14 | no | Core plus staggered secondary lobes, wide shock ring, burning debris chunks, sparks, long smoke tail. |
| `fx_muzzle` | 16x16 | 4 @ 28 | no | Flash pointing right; anchor at the barrel (2,8). |
| `fx_impact` | 16x16 | 5 @ 22 | no | Hit flash, white-hot core, ring and sparks. |
| `fx_spark` | 8x8 | 4 @ 20 | no | Tiny spark burst. |
| `fx_smoke` | 24x24 | 8 @ 10 | no | Rising grey-violet puffs, dithered fade. No emissive mask. |
| `fx_shield_bubble` | 96x64 | 6 @ 8 | yes | Ellipse bubble: bright cyan rim with a highlight sweeping round, faint hex lattice, flickering cells. Scale in the engine for other hull sizes. |
| `fx_tether_line` | 16x5 | 4 @ 12 | yes | **Tileable on x.** Cyan cable: two helix strands, a bright packet running along it. |
| `fx_construct` | 24x24 | 6 @ 10 | yes | Holo-build shimmer: hex wireframe cube, corner brackets, a scan line sweeping up over a dithered cyan fill. |
| `fx_ice_burst` | 32x32 | 8 @ 14 | no | Flash, snowflake core, eight tapered ice shards, sparks. |
| `fx_foam` | 24x24 | 8 @ 8 | yes | Bio-foam: six green-white bubbles swelling out of phase, with glints. |
| `fx_heal` | 16x24 | 8 @ 10 | yes | Rising green plus signs and sparkles; each climbs 3 px per frame and wraps. |
| `fx_static` | 24x24 | 6 @ 14 | yes | Glitch: magenta and cyan scanline bars, shifted blocks, white specks. |
| `fx_warp` | 60x40 | 6 @ 14 | yes | Speed streaks (cyan to violet tails) with a hot band down the middle; streaks wrap every 60 px. |
| `fx_bolt_player` | 14x7 | 4 @ 16 | yes | Multi-Tool bolt, cyan-white, faces right. |
| `fx_bolt_enemy` | 14x7 | 4 @ 16 | yes | Hostile bolt, orange-red with a hot core, faces right. |
| `fx_laser` | 24x7 | 4 @ 16 | yes | Ship laser dash, red-white, pointed head, faces right. |
| `fx_missile` | 22x9 | 4 @ 14 | yes | Steel missile with a red nose, swept fins and a flickering flame, faces right. |
| `fx_ion` | 20x20 | 6 @ 14 | yes | Crackling cyan-violet orb with lightning arcs. |
| `fx_beam` | 16x9 | 4 @ 12 | yes | **Tileable on x.** Cyan-white beam segment with scrolling ripples. |
| `fx_reboot` | 24x24 | 8 @ 14 | no | Power-up: core swells and flashes, ring, twinkle star, rising sparkles. |
| `fx_scan_ring` | 64x64 | 8 @ 12 | no | Expanding cyan ring with tick marks and lagging echoes. |
| `fx_relay_pulse` | 32x32 | 8 @ 10 | yes | Signal arcs radiating left, right and up from an amber node, three waves per loop. |

## Icons (all 12x12)

| group | ids |
|---|---|
| Engineer (orange) | `i_ab_construct` (hammer), `i_ab_repair` (wrench), `i_ab_turret`, `i_ab_fortify` (brick wall with shield flare), `i_ab_patch`, `i_ab_barricade`, `i_ab_hack` (terminal prompt), `i_ab_dismantle` (pickaxe on rubble) |
| Scout (violet) | `i_ab_tether` (grapple ring and hook), `i_ab_recon` (eye), `i_ab_dart`, `i_ab_decoy` (hologram bust on a pad), `i_ab_scan` (pulse rings), `i_ab_cloak` (hooded cloak fading out), `i_ab_track` (boot prints), `i_ab_vent` (grille with arrow) |
| Scientist (cyan, white) | `i_ab_weather` (cloud, bolt, snow), `i_ab_ration` (foil pouch), `i_ab_stasis` (hourglass), `i_ab_experiment` (beaker with foam), `i_ab_bloom` (spore flower), `i_ab_analyze` (lens over a bar chart), `i_ab_synth` (medkit), `i_ab_light` (torch and cone) |
| Military (olive) | `i_ab_cannon`, `i_ab_demolish` (blast over bricks), `i_ab_shield` (dome), `i_ab_barrage` (falling shells), `i_ab_overcharge` (bolt in a ring), `i_ab_breach` (charge block) |
| Other | `i_radio` (Pip's handheld radio), `i_ship_shields`, `i_ship_engines`, `i_ship_weapons`, `i_ship_sensors`, `i_ship_bay`, `i_reactor` |

Every `icon` id used in `ABILITIES` (`src/contracts/gameplay.ts`) is covered (30 of 30).

## Notes for consumers

- `scenes/shipcombat/view3d.ts` clamps ships to 8.5 x 4.2 world units (136 x 67 px), so `ship_player` (160 px) and `ship_warden_ark` (200 px) are scaled down to fit and show at a non-integer pixel size. Raising `MAX_SHIP_W` to 12.5 and `MAX_SHIP_H` to 6.2, or fitting the camera to the largest ship, keeps the pixel grid honest.
- The view shows only frame 0 of `idle_down`; to play the engine flicker and static frames, step UVs through `anims.idle_down.frames` at `fps`.
- Damage states: swap `ship_player` for `ship_player_damaged` at low hull, or draw `ship_player_damage_overlay` on top of the ship sprite.
- One-shot FX (`loop: false`) do not end on a blank frame (`fx_scan_ring` ends at full size, `fx_explosion_*` on a few fading specks), so consumers should remove the sprite when the animation finishes rather than leave the last frame up.
- Plume lengths on ships are clipped by design to the frame: each ship's art is positioned so its longest plume frame ends inside the sprite, so frame 0 is never cut off at the left edge.
