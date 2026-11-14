# Catalog: extra (final pieces)

All ids are registered by `src/art/extra/index.ts`. Colors are palette-derived; emissive masks are included where noted. Anchors are bottom-centre unless stated.

| id | size | frames / anims | notes |
|---|---|---|---|
| `npc_biscuit` | 16x14 | `idle_{down,up,right}` (6 fr, tail wag), `walk_{down,up,right}` (4), `sit_{down,up,right}` (4), `bark_{down,up,right}` (4, no loop), `wave_down` (5, hop-bark) | Family dog: ginger fur, cream chest and paws, floppy dark ears, red collar. Left is mirrored by the engine. Anchor (8,13). |
| `sky_delta_centauri` | 176x72 | `idle_down` (2 fr) | Intergalactic colony ship: three habitat rings, tank farm, triple engine block with cyan plumes, observation dome, two docking clamps. Emissive: windows, delta emblem, plumes, beacons. Centre anchor (far billboard). |
| `prop_choir_lattice` | 48x80 | `idle_down` (4 fr, 3 fps) | Teal crystal spire wrapped in a diamond mesh, 8 nodes that shimmer in turn, a bright band travelling up the core. Emissive core and nodes. |
| `prop_choir_bloom` | 24x28 | `idle_down` (4 fr, 3 fps) | Crystal flower; the warm core breathes (emissive halo grows on frame 2). |
| `prop_projector_screen` | 68x50 | `idle_down` (2 fr, 0.8 fps) | Station X briefing screen on two feet: the outer worlds on orbit arcs, a reticle on the dark one, a scan line. Whole picture emissive. |
| `prop_stage` | 120x30 | `idle_down` | Graduation stage platform: plank top, navy skirt with gold trim, centre steps, footlights (emissive). |
| `prop_banner_spaceforce` | 38x62 | `idle_down` (2 fr) | Tall navy banner with gold fringe and the flag emblem (orbital arc and four-point star, emissive star). |
| `prop_floodlight` | 20x52 | `idle_down` | Mast with a four-lamp bank, sodium glow (emissive). |
| `prop_searchlight` | 24x18 | `idle_down` (2 fr) | Watchtower lamp head facing right; hot emissive lens. |
| `prop_checkpoint` | 56x40 | `idle_down` (2 fr) | Concrete guard booth, lit window with a guard silhouette, hazard barrier arm, roof beacon. |
| `prop_mortarboard` | 14x12 | `idle_down` (4 fr, 7 fps) | Tumbling graduation cap with a swinging gold tassel. Anchor (7,6) for a flying actor. |
| `prop_confetti` | 28x28 | `idle_down` (8 fr, 8 fps, loop) | Falling coloured paper bits, no outline, all emissive. Centre anchor. |

Polish this wave: `enemy_crawler` and `enemy_stalker` fronts reworked (bold bent legs, three-spike crest), `prop_tracks` redrawn as boot prints that read at 1x, `prop_wreck` smoke curl removed.
