# Enemies, rebooted crew and the Warden: catalog

Owned by the enemies art agent. Source: `src/art/enemies/`. Everything registers in
`enemies/index.ts` `install()`. Frame sizes are in px (16 px = 1 unit). The anchor is bottom-centre
(`anchorX = frameW / 2`, `anchorY = frameH`); feet or roots sit on the last row before the outline.
Every sheet has an emissive mask.

## Animation conventions

| Anim | Who | Frames | Notes |
|---|---|---|---|
| `idle_down` / `idle_up` / `idle_right` | all | 2–8, loop | Hushed machines carry one **static-glitch** frame (scanline slip, magenta streak, snow) in every idle direction. Left is mirrored from right by the engine. |
| `move_down` / `move_up` / `move_right` | all | 4, loop | Stationary enemies (sentinel, warden node) still have them: the sentinel shuffles its tripod; the node keeps pulsing. |
| `attack` | enemies | 4, once | Facing down. Frames 1–2 are the **wind-up** and read as a warning (optics go white-hot, a glint star flares, the pose cocks back); frame 3 is the strike; frame 4 recovers. Time hit frames to frame 3. |
| `attack_up`, `attack_right` | most enemies | 4, once | Directional versions where they exist (the back views flare a rear lamp or quills as the warning); `resolveAnim` prefers them and falls back to `attack` otherwise. `attack` doubles as the down-facing version. |
| `hurt` | enemies | 4, once | White flash knocked back, red recoil, settle (shared kit transform). |
| `die` | enemies | 3–4, once | Machines: flash + spark burst, sag, slump + smoke, slump with optics dead. It ends on the same slumped pose as `disabled`, so `die` then `disabled` plays without a jump. Wildlife and the raider collapse to a body. |
| `disabled` | machines | 4 @ 2 fps, loop | Powered-down slump: the optics breathe as a faint ember (the reboot target) and go dark for one beat. |

Flying sheets (`enemy_drone`, `enemy_glider`, `enemy_seeder`, `crew_drone`, `crew_seeder`) set
`hover`. Their `die` / `disabled` frames are drawn sinking to the bottom of the frame; gameplay
should set the actor's hover to 0 when it plays them so the wreck rests on the ground.

## Hushed machines (rebootable: crawler, drone, sentinel, brute, swarmling, seeder)

Palette rule: the shell drains to dark grey-violet (`HUSH_SHELL`), the trim keeps a whisper of its
working hue, joints go near-black violet, optics glow magenta (`PAL.magenta`). The Seeder line
drains to pale ash instead (old bone), which also sets them apart from the colony machines.

| Id | Frame | Hover | Look | Attack (wind-up → strike) |
|---|---|---|---|---|
| `enemy_crawler` | 16×16 | – | Low beetle dome on four jointed legs, stripe across the crown, two optics in a face plate, service mandibles, bent sensor whip with a lit tip. | Rears up with mandibles spread, glint → lunges and snaps (spark). |
| `enemy_drone` | 20×16 | 0.5 | Small pod (~8 px) on struts between two ducted fan pods (rotor blur; 18 px across), slit lens, mast with beacon, dangling sensor plumb. Wide and flat, never round like the Scientist. | Lens gathers a charge (small then big glint) → bolt flash from the lens. |
| `enemy_sentinel` | 24×24 | – | Domed sensor head on a short column, twin barrels under the visor, splayed tripod, livery stripes on the cheeks. Idle is the sweep: the head pans and a scan dot runs along the visor slit. | Barrels charge, visor flares → twin muzzle flash → recoil + smoke. |
| `enemy_brute` | 32×32 | – | Hunched loader mech: sunken cab between two hazard-striped shoulder rams, long forearms with fork clamps, twin exhaust stacks. | Both clamps raised overhead (glint on both optics) → slam, glowing ground arcs + dust both sides. |
| `enemy_swarmling` | 12×12 | – | Round tick-bot (body ~9 px), one big optic, two whip antennae, hooked needle legs. Meant to appear in groups. | Squats flat, optic flares → springs up and bites. |
| `enemy_seeder` | 32×32 | 0.3 | Ancient Seeder survey machine: slender fluted ovoid floating point-down, three swept crown fins, two long folded vanes, gold collar, one ringed eye, and a dashed **shield halo** orbiting its waist with a bright node (back half passes behind the body). | Fins and vanes open, the halo flares solid, eye glares → a lance of light (down or forward). Halo breaks on death. |

## Other enemies (not rebootable)

| Id | Frame | Hover | Look | Attack | Extra |
|---|---|---|---|---|---|
| `enemy_warden_node` | 24×36 | – | Seeder jammer spire (~33 px): three root claws, a drum with the swarmling cradle hatch, gold-collared segments with a jamming pulse running up, tuning-fork emitter holding a magenta prism that throws interference arcs. | Spawn pulse: prism flares, hatch glows → hatch blazes open (release flash) → settles. | Has `die` + `disabled` (spire leans, prism dark). No `attack_up/right`. |
| `enemy_raider` | 16×24 | – | Human scavenger at character scale: rust cowl, amber goggles, filter mask, scrap shoulder plate with a red slash, olive jacket, rifle at port arms (slung on the back from behind). | Shoulders the rifle with a red aiming glint → muzzle flash → recoil + smoke. `attack_right` aims level. | `die`: stagger, kneel, lying with the rifle dropped. No `disabled`. |
| `enemy_grazer` | 24×24 | – | Passive hexapod browser: domed sage hide, crest of peach sail-fronds, drooping prehensile snout, glowing aqua flank spots. Idle chews. | Rears, fronds and spots flare → shoves forward. | Wildlife. |
| `enemy_stalker` | 32×24 | – | Long, low predator on four back-jointed bladed legs, wine-dark hide with bone plates, split hooked jaw, amber eye slits, neck quills. | Crouches, quills stand up and glow red, eyes blaze → lunge with jaw open. | Wildlife, territorial. |
| `enemy_glider` | 24×20 | 0.8 | Ray-like flyer: broad violet membrane wings with a pale leading edge and pink light-spots, two eyes, whip tail with a glowing bead. Idle and move flap. | Climbs with wings folded high, spots blazing → dives with wings swept. | Wildlife. |

## Rebooted crew (`crew_<id>`, idle + move only)

The same designs restored to working colours with friendly optics. No glitch frames.

| Id | Frame | Hover | Working colours |
|---|---|---|---|
| `crew_crawler` | 16×16 | – | Teal shell, safety-orange stripe, green optics. |
| `crew_drone` | 20×16 | 0.5 | Light steel pod, orange survey stripe, cyan lens. |
| `crew_sentinel` | 24×24 | – | Slate-blue armour, amber livery, cyan visor (the tripod walks). |
| `crew_brute` | 32×32 | – | Industrial yellow, black-and-yellow hazard stripes, green optics. |
| `crew_swarmling` | 12×12 | – | Copper shell, teal belly band, cyan optic. |
| `crew_seeder` | 32×32 | 0.3 | Ivory shell, gold filigree, cyan eye and shield halo. |

## The Warden

| Id | Frame | Anims | Look |
|---|---|---|---|
| `npc_warden` | 64×64 | `idle_down` (8 f, one static flicker) · `speak` (4 f: iris breathes, lids narrow, beads flare) · `calm` (4 f) | The Seeder mind: one vast machine eye (gold bezel, dark lens, striated magenta iris, slit pupil, armoured lid plates) held in a hexagonal lattice of pale struts with six corner nodes, an inner ring of eight relay beads pulsing in sequence, root-cables trailing below. `calm` is the same mind after it has been heard: the iris and beads turn Choir cyan. |

## Building more

`enemies/ekit.ts` holds the shared pieces: the hush palettes (`HUSH_SHELL`, `HUSH_MECH`,
`HUSH_OPTIC`), `hushOf(pal)` (drain a working palette), `glitch(frame, seed)`, `dieFrames`,
`disabledFrames`, `ember` / `dead`, and `buildMachine(id, spec, pal, 'hushed' | 'crew')` /
`buildCreature(id, spec, pal)`, which turn one pose-driven `render(dir, pose, inks)` into a full sheet.
Machines are authored with ramp-slot letters (`0-4` shell, `p-s` trim, `a-d` mech, `E F X` optics), so
the hushed and crew sheets come from the same drawing code.
