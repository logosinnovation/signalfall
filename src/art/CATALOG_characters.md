# Characters and portraits catalog

The code for this catalog lives in two folders:
- `src/art/characters/` holds the paper doll, the named presets and the `npc_*` sprites.
- `src/art/portraits/` holds the 48×48 busts and the `p_*` portraits.

## Paper doll: `art.character(opts)`

Every frame is 16×24, anchored at (8, 24), and the feet sit on row 22. Rows 0 and 23 and columns 0 and 15 always stay empty for the outline. Light comes from the upper left, and the outline is hue-matched by `autoOutline`.

**Animations.** The engine mirrors left from right.

| Anim | Frames | fps | Loop | Notes |
|---|---|---|---|---|
| `idle_down`, `idle_up`, `idle_right` | 2 | 1.6 | yes | Breathing: the upper body settles down 1 px. |
| `walk_down`, `walk_up`, `walk_right` | 4 | 8 | yes | The frames run contact, pass, contact, pass. The lifted foot alternates and the arms swing opposite the legs. |
| `sit_down` | 2 | 1.6 | yes | Seated, facing the camera. The lap comes toward the viewer and the hands rest on it. |
| `salute_down` | 2 | 6 | no | Raises the arm, then holds the hand at the brow. |
| `wave_down` | 2 | 5 | yes | The arm is raised, the hand rocks, and the face smiles. |
| `hurt` | 2 | 8 | no | Arms flung out and eyes squeezed shut, then a flinch. |
| `ko` | 2 | 5 | no | Kneels with eyes closed, then slumps with the head bowed. |

**Options.** Every value in `src/contracts/art.ts` is supported. Unknown values fall back and never throw.
- `skin`: 0 to 3.
- `hairStyle`: `short`, `buzz`, `curly`, `long`, `bun`, `ponytail`, `mohawk`, `bald`, `braids` and `afro`. Each is hand-drawn in the down, up and right views in `hair.ts`.
- `hairColor`: any hex value, used as the base of the hair ramp.
- `outfit`: the 13 outfits are listed in the table below.
- `outfitColor` and `accentColor`: any hex values.
- `build`:
  - `average` is the default.
  - `tall` has 1 px longer legs and its crowns and hats are squashed to fit.
  - `broad` has a torso 2 px wider.
  - `small` uses the kid body.
- `accessory`: `none`, `glasses`, `beard`, `headset` (with a green glowing mic LED), `cap` and `visor` (a glowing cyan band). A cap on a cadet, dress-uniform or officer outfit becomes a service cap with a gold band.

**Outfits.** The defaults apply when `outfitColor` or `accentColor` is not given.

| Outfit | Look |
|---|---|
| `casual` | One of four sub-styles, picked by a hash of `outfitColor`: a tee and jeans, a hoodie and joggers, an open jacket over a tee, or a V-neck sweater and chinos. |
| `cadet` | Space Force navy tunic with a stand collar and gold piping, gold cuffs, a gold-striped trouser seam and a sleeve patch in the accent colour. |
| `dress_uniform` | Navy double-breasted coat with gold piping, gold epaulettes, a medal rack, white gloves, a white belt and dress shoes. |
| `officer` | Tunic in `outfitColor` (midnight by default), shoulder boards in the accent colour, a leather cross-strap and a badge. |
| `jumpsuit` | One piece in `outfitColor` (Engineer orange by default) with rolled sleeves, a zip, a utility belt and pouch, and knee pads. |
| `suit` | White space-suit shell with the helmet off. The steel collar ring shows. `outfitColor` paints the shoulder pads, cuffs and knee pads. The chest panel LEDs glow, and the life-support pack shows in the up and right views. |
| `suit_helmet` | The suit plus a full helmet with a paint stripe, a blue visor with a white and cyan glint, and a glowing side lamp. Hair and face accessories are hidden. |
| `labcoat` | Knee-length white coat over a shirt in `outfitColor` and a tie in `accentColor`, with pens in the pocket. |
| `colonist` | Utility vest in `outfitColor` over a rolled-sleeve shirt, a scarf in `accentColor`, a leather belt, cargo pants and boots. |
| `guard` | Station X guard: a steel helmet with an amber visor band, armour plates, shoulder pads and an armband. |
| `chef` | Double-breasted whites, a toque, a neckerchief in `accentColor` and an apron in `outfitColor`. |
| `pilot` | Flight suit with a shearling collar, a harness, a patch and amber goggles pushed up on the head. |
| `kid` | Kid body: a striped tee, shorts, socks and sneakers. |

**Exports from `src/art/characters/index.ts`.**
- `NAMED_CHARACTERS`
- `NamedCharacter`
- `dollSheet(opts, id?)`
- `renderPose`
- `DOLL_ANIMS`, exported from `doll.ts` for frame checks.

## Named NPC presets: `NAMED_CHARACTERS`

Each preset is registered as the sprite `npc_<name>`. Use `art.sprite('npc_kade')`, or call `art.character(NAMED_CHARACTERS.kade)`.

| Key | Sprite id | Who | Preset |
|---|---|---|---|
| castell | `npc_castell` | Dr. Imani Castell, Robotics Corps lead | Skin 2, dark bun, lab coat with an orange shirt and tie, glasses |
| kade | `npc_kade` | Admiral Yusuf Kade | Skin 2, silver short hair, beard, dress uniform, tall |
| moreno | `npc_moreno` | Lt. Ana "Ace" Moreno, pilot | Skin 1, black ponytail, olive flight suit with goggles |
| okafor | `npc_okafor` | Quartermaster Bram Okafor | Skin 3, buzz cut, beard, olive officer uniform with amber boards, broad (matches the engine demo) |
| wren | `npc_wren` | Wren Vale, comms | Skin 0, auburn short hair, teal jumpsuit, headset |
| strand | `npc_strand` | Col. Ruth Adebayo-Strand | Skin 3, braids, dark olive officer uniform with orange, tall |
| juno | `npc_juno` | Juno Reyes, partner | Skin 1, brown curls, blue jumpsuit with amber accents |
| juno_suit | `npc_juno_suit` | Juno in the base suit | The same look, in a suit with helmet off and cyan paint |
| dana | `npc_dana` | Mom | Skin 1, long brown hair, rose casual |
| teo | `npc_teo` | Dad | Skin 1, black short hair, green casual, glasses, broad |
| pip | `npc_pip` | Younger sibling, gender-neutral | Kid outfit, brown curls, mustard tee |
| lin | `npc_lin` | Chef Lin | Skin 0, chef whites, teal apron, broad |
| sato | `npc_sato` | Dr. Hiro Sato, hydroponics | Skin 0, grey buzz cut, lab coat with green, glasses, tall |
| gizmo | `npc_gizmo` | "Gizmo" Haddad, robotics tech | Skin 2, mohawk, orange jumpsuit, cyan visor |
| brandt | `npc_brandt` | Mayor Ottilie Brandt | Skin 0, platinum bun, lilac colonist vest with a gold scarf, glasses |
| tamsin | `npc_tamsin` | Halcyon colony kid | Kid outfit, afro, green tee |
| guard | `npc_guard` | Station X guard | Guard outfit, broad |
| crew_a | `npc_crew_a` | Base crew | Orange jumpsuit, ponytail |
| crew_b | `npc_crew_b` | Base crew | Violet-painted suit, blonde |
| crew_c | `npc_crew_c` | Base crew | Olive jumpsuit, bald, headset, broad |
| crew_d | `npc_crew_d` | Base crew | Orange-painted suit with helmet |
| colonist_a | `npc_colonist_a` | Halcyon colonist | Sand vest, cap |
| colonist_b | `npc_colonist_b` | Halcyon colonist | Olive vest, braids |
| cadet_a | `npc_cadet_a` | Academy cadet | Cadet uniform |
| cadet_b | `npc_cadet_b` | Academy cadet | Cadet uniform, bun, service cap |

`npc_doll_proof` is kept from the art-library proof, using a cadet look.

## Portraits (48×48)

`art.characterPortrait(opts)` paints a bust for any paper-doll look from the same ramps, hair and outfit as the sprite, with a slight smile. Helmeted suits show the face through a tinted visor with glints.

Every portrait shares one background: deep-navy glass with a key glow from the upper left, fine scanlines and a cool rim light on the right edge.

| Id | Character | Expression and details |
|---|---|---|
| `p_castell` | Dr. Imani Castell | Warm smile, glasses, bun, orange earrings, lab coat |
| `p_kade` | Admiral Yusuf Kade | Formal and older, silver hair and beard, wrinkles, dress uniform with epaulettes and medals |
| `p_moreno` | Ana "Ace" Moreno | Smirk, brow scar, goggles on her head, flight harness |
| `p_okafor` | Bram Okafor | Smile, beard, stylus behind the ear, officer boards and cross-strap |
| `p_wren` | Wren Vale | Worried, freckles, headset with mic |
| `p_strand` | Col. Ruth Adebayo-Strand | Stern, braids, thick brows, olive officer uniform |
| `p_juno` | Juno Reyes, in the suit | Big grin, freckles, curls, suit ring and chest panel, warm rim light |
| `p_dana` | Mom | Smile, long hair, earrings |
| `p_teo` | Dad | Warm, glasses, stubble, hoodie |
| `p_pip` | Younger sibling, gender-neutral | Joyful closed-eye grin, freckles, kid proportions |
| `p_lin` | Chef Lin | Joyful grin, toque, neckerchief |
| `p_sato` | Dr. Hiro Sato | Warm and older, grey buzz cut, glasses, green tie |
| `p_gizmo` | "Gizmo" Haddad | Grin, mohawk crest, cyan visor band, grease smudge |
| `p_brandt` | Mayor Ottilie Brandt | Worried and older, platinum bun, glasses, gold scarf |
| `p_tamsin` | Colony kid | Worried, afro, kid proportions |
| `p_guard` | Station X guard | Stern, helmet with amber visor band, armour, sodium-orange rim light |
| `p_crew_a`, `p_crew_b`, `p_crew_c` | Generic base crew | Neutral, smile and focused |
| `p_cora` | CORA, ship computer | Console screen face: two arc eyes (one raised, for dry humour), a speech-waveform mouth and status pips |
| `p_warden` | The Warden, Seeder mind | An ancient machine eye in carved stone with a bronze glyph ring, violet fibred iris, slit pupil and amber core |
| `p_unknown` | Broken comms | A silhouette dissolving into static, with tear lines and magenta and cyan chroma fringes |

**Exports from `src/art/portraits/index.ts`.**
- `bustImage(opts, traits)`
- `BustTraits`. Its fields are `expression`, `age`, `face`, `eyeColor`, `brows`, `freckles`, `wrinkles`, `stubble`, `scar`, `lashes`, `lips`, `earrings`, `stylus`, `smudge`, `rim`, `glow` and `noHat`.
- `Expression`. Its values are `neutral`, `warm`, `smile`, `grin`, `stern`, `formal`, `smirk`, `worried`, `excited`, `joy` and `focused`.
- `NAMED_PORTRAITS`

Scenes can make expression variants with `bustImage(NAMED_PORTRAITS.p_juno.opts, { ...NAMED_PORTRAITS.p_juno.traits, expression: 'worried' })`.
