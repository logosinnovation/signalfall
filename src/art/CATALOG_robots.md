# Robots, NPC bots, robot portraits, icons and logo: catalog

Owned by the robots/icons/logo art agent. Source: `src/art/robots/`, `src/art/icons/`, `src/art/logo/`.
All ids register through those folders' `install()` (robot portraits and NPC bots are registered from
`robots/index.ts`). Frame sizes are in px (16 px = 1 unit). Anchor is bottom-centre unless noted.

## Role robots (`art.sprite`)

| Id | Frame | Hover | Anims | Notes |
|---|---|---|---|---|
| `robot_engineer` | 24×24 | – | idle/move × down, up, left, right (4 f) · ability (4 f, once) · hurt (4 f, once) · standby (2 f) | Orange boxy bot on treads, wrench in its right hand (left is authored). Glow: cyan eyes, amber antenna, ability sparks. |
| `robot_engineer_alt` | 24×24 | – | same | Partner: green optics, warm gunmetal. |
| `robot_scout` | 28×24 | 0.9 | idle/move × down, up, right (4 f) · ability (4 f, once) · hurt · standby | Violet winged jet, twin VTOL thrusters with cyan flames, amber visor, nav lights (green starboard, red port). Move banks the wings. Ability: wing tuck, thruster flare, recon ping arcs. |
| `robot_scout_alt` | 28×24 | 0.9 | same | Partner: gold wing trim, green visor, warm gunmetal. |
| `robot_scientist` | 24×24 | 0.45 | idle/move × down, up, right (4 f) · ability (4 f, once) · hurt · standby | White egg drone, big cyan scanner lens (iris pulses), cyan paint band, hover emitter with shimmer. Move tilts the lens forward. Ability: lens charge, scan beam, pulse ring. |
| `robot_scientist_alt` | 24×24 | 0.45 | same | Partner: warm ivory shell, teal-green paint, warm gunmetal (lens stays cyan). |
| `robot_military` | 32×32 | – | idle/move × down, up, left, right (4 f) · ability (4 f, once) · hurt · standby | Olive armored mech, the biggest. Cannon on its right shoulder (left is authored), amber scanning visor slit, stomping walk. Ability: brace, muzzle flash, recoil and smoke. |
| `robot_military_alt` | 32×32 | – | same | Partner: slate-blue trim, cyan visor, warm gunmetal (re-rendered, so the muzzle flash stays amber). |

Every role robot has an emissive mask. `ability`, `hurt` and `standby` are non-directional (the engine
resolves `play('ability')` to them in any facing). `hurt` and `ability` have `loop: false`.

## Moon-base NPC robots (`art.sprite`)

All have idle and move for down, up and right (the engine mirrors left), plus glow masks.

| Id | Frame | Hover | Idle / move | Look |
|---|---|---|---|---|
| `npc_bot_cleaner` | 16×16 | – | 2 / 2 | Round teal floor scrubber, sensor strip, blinking beacon, spinning brushes, soap sparkle. |
| `npc_bot_cargo` | 24×24 | – | 2 / 2 | Mustard forklift loader with a crate on its forks, hazard band, amber beacon. |
| `npc_bot_android` | 16×24 | – | 2 / 4 | Slim porcelain humanoid with a navy frame and cyan visor, 4-frame walk. |
| `npc_drone_security` | 16×16 | 0.8 | 4 / 2 | Navy hover sphere, sweeping red eye, stabilizer fins with red/blue lights, under-light. |
| `npc_bot_spider` | 24×16 | – | 2 / 2 | Six-legged slate maintenance crawler, three cyan eyes, welder tip, alternating gait. |
| `npc_bot_medic` | 16×24 | – | 4 / 2 | White capsule on a ball wheel, red cross, scrolling green EKG face, med satchel. |
| `npc_bot_courier` | 16×16 | – | 2 / 2 | Coral parcel box on two wheels, headlight eyes, fluttering cyan pennant. |

## Robot portraits (`art.portrait`, 48×48, opaque)

`p_robot_engineer`, `p_robot_engineer_alt`, `p_robot_scout`, `p_robot_scout_alt`,
`p_robot_scientist`, `p_robot_scientist_alt`, `p_robot_military`, `p_robot_military_alt`.
Navy glass backdrop with a role-tinted halo; the alt portraits use the same palettes as the alt sprites.

## Icons (`art.icon`, all 16×16)

| Group | Ids |
|---|---|
| Status | `i_health`, `i_integrity`, `i_energy`, `i_scrap`, `i_fuel`, `i_hull` |
| Components | `i_servo`, `i_capacitor`, `i_alloy`, `i_lens`, `i_coolant`, `i_logic`, `i_antenna`, `i_biogel`, `i_quantum` |
| Goods | `i_ration`, `i_medkit`, `i_sample`, `i_datashard` |
| Roles | `i_role_engineer`, `i_role_scout`, `i_role_scientist`, `i_role_military` |
| UI / misc | `i_objective`, `i_alert`, `i_save`, `i_lock`, `i_star`, `i_relay` (also Pip's radio), `i_fragment`, `i_crew`, `i_map`, `i_settings` |

## Logo (`art.logo()`)

240×48, transparent, binary alpha. SIGNALFALL in chunky chrome-cyan block letters with a violet
extrusion and a dark outline. The "I" is a broadcast mast with an amber beacon throwing arcs, and an
amber carrier wave under the word decays into a falling trace. Designed for a dark starfield.
