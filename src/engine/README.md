# SIGNALFALL engine — API reference

Import everything from `@/engine` (the barrel `src/engine/index.ts`), never from deep paths.
The engine is self-contained. It ships a placeholder `ArtLibrary` and a silent `AudioAPI`, so it runs on its own.
The game boot swaps in the real ones with `engine.setArt(lib)` and `engine.setAudio(api)`.
The demo (`src/engine/demo/`) uses every feature described here; read `demo/plaza.ts` for a complete scene.

## Runtime model
- **Fixed 60 Hz simulation**: `update(dt = 1/60)`. Rendering runs on requestAnimationFrame, and actor and camera positions are interpolated between ticks.
- Tick order:
  1. input latch
  2. scene transition
  3. UI modals (the top modal takes input; a blocking modal hides input from the world)
  4. global scripts
  5. `scene.update`
  6. particles and animated textures
- **Determinism**: simulation code uses `engine.rng` (a seeded `RNG`) and `engine.time`. Never use `Math.random()` or `Date.now()`. Use `fxRandom()` for cosmetic jitter only.
- **Missing content never throws.** A missing texture or sprite shows a magenta placeholder and logs one `console.warn`. The same applies to a missing portrait, icon, speaker, spawn or legend character.

## Engine
```ts
const engine = createEngine({ root: document.getElementById('game')! });
engine.setArt(artLibrary); engine.setAudio(audioApi);
engine.register('nova', (e) => new NovaScene(e));
engine.goto('nova', { spawn: 'dock' }, 'iris');      // 'fade' | 'iris' | 'dissolve' | 'none' | { kind, duration, color }
engine.registerSpeaker('castell', { name: 'Dr. Castell', portrait: 'castell', voice: 'default', pitch: 1.1, color: '#6fe6ff' });
engine.setTextVars(() => ({ player: s.player.name, robot: s.robot.name, partner: s.partner.name }));
engine.setStateProvider(() => gameState);            // window.__game.state()
engine.registerDebug('galaxy', { jump: (i: number) => ... });   // window.__game.galaxy
```

Members:

| Member | What it is |
|---|---|
| `input` | Abstract actions: `pressed`, `down`, `repeat`, `released`, `axis()`, `consume`, `pointer`, `glyph(action)` |
| `ui` | Pixel UI (see UI below) |
| `renderer` | Renderer: `setEnv`, `particles`, `project`, `stats()`, light pool, `setXrayTargets`, `setGlowMode`, `maxPixels` |
| `rng` | Seeded `RNG`: `next`, `int`, `range`, `pick`, `shuffle`, `chance`, `fork` |
| `events` | `on`, `once`, `off`, `emit` |
| `save` | Save slots (see Save and settings) |
| `settings` | `get()`, `set(patch)`, `onChange(fn)` |
| `time` | `{ tick, sim, real }` |
| `scripts` | Global coroutines that survive scene changes; `engine.run(co)` starts one |
| `current` / `scenes.id` | The active scene and its id |
| `fast` | Instant typewriter and transitions (for tests) |
| `art` / `audio` | The libraries in use |
| `warnOnce(key, msg)` | Logs a warning only the first time for each key |

Engine events:
- `scene:enter` with `{ id, from, params }`.
- `region:enter` and `region:exit` with `{ scene, id, flags }`. The game layer uses these for `atmosphere`, to slide the helmet back.

Input actions:
```
up down left right confirm cancel interact menu dash fire ability1-4 skillA skillB assist ask map
```

Keys and buttons:

| Action | Keyboard | Gamepad |
|---|---|---|
| confirm / interact | E, Space, Z (Enter = confirm only) | A |
| cancel | Esc, X | B |
| menu | Tab, Esc | Start |
| dash | Shift | X |
| fire | J, left mouse (opt-in, see below) | RT |
| ability1–4 | 1–4 | LT = ability1, R3 = ability2 |
| skillA / skillB | Q / F | LB / RB |
| assist | R | L3 |
| ask | H | Y |
| map | M | Back |

The D-pad and left stick move. Remap with `input.bindKey(code, actions)` or `input.bindPad(button, actions)`.

Left mouse = `fire`: set `engine.input.pointerFire = true` in a scene's setup/enter. A held or tapped left button then
counts as `fire` while the pointer is not over UI (an open modal, a HUD panel registered with the UI). The engine
resets `pointerFire` to false on every scene change. `input.firedByPointer` tells whether this tick's `fire` came only
from the mouse.

## Scenes
```ts
interface Scene { id; enter(params?); exit(); update(dt); drawUI?(ui); preRender?(alpha); focus?(); camera?; debug? }
```
- UI-only scenes (title, galaxy map, ship combat) implement `Scene` directly. They may still use `renderer.world`, `renderer.setEnv` and `renderer.camera` for backdrops.
- A scene must dispose whatever it adds. `disposeTree(obj)` frees everything except shared, cached textures.
- On every scene change, the engine closes all modals, clears the objective, and resets env, lights and particles.

## WorldScene (map-based scenes)
Subclass it and override `setup(params)`. Optional hooks are `tick(dt)`, `hud(ui)` and `teardown()`.

```ts
import { WorldScene, say, choose, walkTo, banner, type Co, type Engine, type MapDef } from '@/engine';

const MAP: MapDef = {
  tiles: ['rrrrrr', 'r....r', 'r.==.r', 'r....r'],      // row 0 = north (far). '.'/'=' need legend entries
  legend: {
    '.': { tex: 'regolith', mat: 'soft' },
    '=': { tex: 'metal_path', mat: 'metal' },
    r:   { tex: 'rock_top', side: 'rock_side', h: 1 },  // h >= 1 => wall
  },
  spawns: { start: { x: 3, z: 2.5, facing: 'down' } },
  props: [{ type: 'lamp', x: 2, z: 2, color: '#6fe6ff' }],
  regions: [{ id: 'mess', rect: [1, 1, 3, 3], flags: { atmosphere: true } }],
  env: { sky: { stars: 200, bodies: [{ kind: 'earth', x: 0.75, y: 0.15, size: 0.3 }] }, particles: ['dust'] },
  music: 'nova', ambience: 'base_hum',
};

export class DockScene extends WorldScene {
  constructor(e: Engine) { super(e, 'dock'); }
  protected override setup(params: unknown): void {
    this.loadMap(MAP);
    this.spawnPlayer({ sprite: { character: playerOpts }, at: 'start' });
    this.spawnRobot({ sprite: 'robot_engineer', hover: 0, flying: false, name: 'Rivet' });
    this.addNpc({ id: 'okafor', sprite: 'okafor', x: 4, z: 2, name: 'Okafor', behavior: { type: 'idle', facing: 'down' },
                  talk: () => this.talkOkafor() });
    this.addInteractable({ id: 'locker', x: 1.5, z: 1.5, label: 'Open locker', handler: () => this.locker() });
    this.addTrigger({ rect: [3, 0, 5, 1], once: true, onEnter: () => banner('The Dock', 'Nova Galactica') });
    this.cutscene(this.intro());
  }
  private *talkOkafor(): Co {
    yield* say('okafor', ['Suit up, {player}.', 'Your {c:cyan}{robot}{/c} can wait outside.']);
    const i = yield* choose(null, ['Ready.', 'One sec.']);
    if (i === 0) yield* say('okafor', 'Good.');
  }
  private *locker(): Co { /* ... */ }
  private *intro(): Co { yield 0.5; yield* walkTo(this.player!, 3, 3); }
}
```

### Building a scene

| Method | What it does |
|---|---|
| `loadMap(def)` | Builds tiles, props, lights, regions, env, camera framing and music. Call it once, first. |
| `spawnPlayer({ sprite, at?, facing?, tuning?, radius?, name? })` | Spawns the player. `at` is a spawn name or `{ x, z }`; the default is `'start'`. |
| `spawnRobot({ sprite, hover?, flying?, name?, follow? })` | Spawns the companion. It stays beside the player, follows breadcrumbs around obstacles, and snaps back with a puff if stuck for more than 1.5 s. `flying` ignores gaps and liquids. |
| `addNpc({ id, sprite, x, z, behavior?, talk?, talkLabel?, talkRadius?, name?, ... })` | Adds an NPC. `behavior` is `{type:'idle', facing}`, `{type:'wander', radius, pause}` or `{type:'patrol', points, pause, loop}`. A `talk` handler makes it interactable; the NPC pauses and faces the player while talking. |
| `addActor(opts)` | Adds an actor with no talk point. Returns the `Actor`. |
| `addInteractable({ id, x, z, radius?, label, handler, enabled?, actor?, y?, lock? })` | `handler` returns a coroutine (or void). By default it runs as a cutscene (`lock: true`). The prompt goes to the nearest enabled interactable in front of the player. `enabled` is settable later on the returned `Interactable` (`it.enabled = false`); a disabled one shows no prompt and refuses `interact`. |
| `addTrigger({ id?, rect? \| circle?, once?, flags?, onEnter?, onExit?, cutscene? })` | Region trigger. Query with `regionFlags()` or `inRegion('atmosphere')`. |
| `addProp(def)` | Adds an unmerged prop after load (its collision and lamp light are registered too). Returns its group, positioned at the prop's `(x, 0, z)`. |
| `prop(id)` / `props.get(id)` | The group of a map prop with an `id` (or `dynamic: true`) or of an `addProp` with an id |
| `setPropVisible(idOrObj, on)` | Hides/shows an unmerged prop; hiding also removes its collision and darkens its lamp, showing restores both |
| `removeProp(idOrObj)` | Frees an unmerged prop: GPU resources, collision boxes/segments, lamp light |
| `patchTiles(cells, patch)` / `restoreTiles(cells)` | Runtime walkability change for gates (bridge, ice, cooled lava, cleared rubble). Changes gameplay data only (`kind`, `walk`, `top`, `mat`) and refreshes pathfinding; add a prop for the visual. For example, a finished bridge is `patchTiles(cells, { kind: 'floor', walk: true, top: 0, mat: 'metal' })`. |
| `run(co)` | Scene-scoped script; the player keeps control. |
| `cutscene(co)` | Locks control and hides prompts until the coroutine ends. |

Scripts are cancelled when the scene exits.

### Helpers and state

| Member | What it does |
|---|---|
| `player`, `robot`, `playerCtl`, `follower`, `actors` | The spawned actors and their controllers |
| `actor(id)` | Finds an actor by id |
| `camera` | `CameraRig`: `follow`, `lookAt`, `shake`, `zoomTo`, `bounds`, `margin`, `clamp`, `distance`, `pitch` |
| fixed camera | WorldScene attaches the camera to the player after `setup()` only if setup did not place it. Setting `camera.follow = null`, calling `camera.lookAt(...)`, or `camera.fixed = true` (also skips bounds clamping) in setup keeps your framing. `camFollow` still works later |
| `map` | `tileAt(x,z)`, `heightAt`, `bounds` |
| `collision` | `findPath`, `los`, `blockedAt`, `clearLine` |
| `teleportPlayer(x,z,facing?)` | Moves the player |
| `toUI(x,y,z)` | World position to UI coordinates |
| `interactBlocker(it)` | Why a real key press could not use `it` right now (`null` = it could) |
| `controlEnabled`, `inCutscene`, `controlActive` | Control state |
| `showNameplates`, `hudVisible` | Display toggles |

### Actor
| Member | Notes |
|---|---|
| `x z y hover bob facing vx vz speed` | Position (feet), ground height, hover height, facing (`Dir4`) |
| `setSprite(ref)` | `SpriteRef = string \| { character: CharacterOpts }`. Use it to swap the suit, helmet or hushed form |
| `play(name \| null, { restart?, then? })` | `'walk'` plus facing resolves to `walk_left`. A missing `_left` mirrors `_right`, and `walk` falls back to `move` and back again. `null` returns to automatic idle/walk. `then:'auto'` ends a one-shot animation |
| `face(dir \| point \| actor)` | Turns the actor |
| `flash(color, sec)` | Hit flash |
| `tint(color, amount)` | Hushed grey |
| `glowTint(color, amount)` | Recolors the glow mask, e.g. magenta eyes |
| `show()` `hide()` `remove()` | Visibility and removal |
| `nameplate`, `nameColor` | Optional label drawn above the head |
| `glow` | Emissive (glow-mask) intensity multiplier, default 1; 0 = off, 0.5 = dimmer lenses/thrusters. Also `ActorOpts.glow`. Survives `setSprite` |
| `xray` | Keep this actor visible through walls (default true for the player and robot; `ActorOpts.xray`) |
| `walkTo(x, z, cb?)` | A* path with a callback. Also see `stopWalking()` and `walking` |
| `move(dx, dz)` | Collision-aware move |
| `place(x, z)` | Teleport |
| `behavior`, `busy`, `controlled`, `data` | `data` is a free bag for game code |

Sprites stand upright and lean back by `SPRITE_LEAN`, about 11°. They cast silhouette shadows through an alpha-tested depth material. A readability floor (`env.spriteFloor`, default 0.32 of albedo) keeps them legible in the dark. `SpriteSheet.emissive` masks glow and bloom.

### MapDef
Tile `(col, row)` covers x ∈ [col, col+1], z ∈ [row, row+1], offset by `origin`. Row 0 is north (−Z), and +X is screen right.

| Field | Meaning |
|---|---|
| `tiles`, `legend` | Rows of characters mapped to `TileSpec` |
| `TileSpec.tex` / `side` | Top texture and side texture: a texture id or a `'#rrggbb'` / `'#rgb'` solid colour. A 16×N side texture repeats every N/16 units and is aligned to the top edge |
| `TileSpec.h` | Block height in units. 0 is floor level, and h ≥ 1 defaults to `kind:'wall'` |
| `TileSpec.kind` | `floor` `wall` `water` `lava` `acid` `gap` `hazard`. Liquids sit slightly sunken and animate if the texture has `frames`. `gap` shows a void |
| `TileSpec.walk` | Defaults to true for floor and hazard, false for everything else |
| `TileSpec.mat` | Footstep sound `step_<mat>`: `hard` `soft` `metal` `snow` `sand` `water` |
| `TileSpec.glow` | Emissive strength. Lava defaults to 1.3 and acid to 0.7 |
| `' '` (space) | A gap, unless the legend defines it. An unknown character gives a placeholder floor and one warning |
| `props` | See Props |
| `spawns` | `{ name: {x, z, facing?} }` |
| `lights` | Up to 8 point lights in total, including lamps |
| `regions` | Flagged rectangles (atmosphere) |
| `bounds` | Camera clamp. Make it larger than the tiles to show more sky past an edge |
| `edge` | `'void'` (default, the map is a floating diorama block) or `'none'` |
| `voidColor` | Colour of gap voids (wins over `env.voidColor`); e.g. a pale cloud tone for a gas giant, with the `clouds` particles |
| `env`, `music`, `ambience`, `seed` | Environment, audio, and the seed that picks texture variants per tile |

Tiles are merged into one mesh per texture, split only by whether they cast shadows. UVs are world-space at 16 px per unit. Texture variants are picked per tile by hash. Movement can step up or down at most `STEP_HEIGHT` (0.55), so use h = 0.5 steps for stairs.

### Props
Props without an id are static and merged by material, unless repeated, in which case they are instanced. Optional on every prop:
- `id`: the prop is built **unmerged** in its own group, positioned at its `(x, 0, z)` (fences: first point). Find it
  with `scene.prop(id)`; toggle it with `setPropVisible(id, on)` (collision and lamp follow); delete it with
  `removeProp(id)`. Moving the group moves the visual only.
- `dynamic: true`: unmerged and removable even without an id (find it by keeping the object from `addProp`).
- `merge: true`: force an id'd prop into the static batch (cheaper; then it is not toggleable).
- `collide`, `cast`

Billboard and extruded props whose sprite has a multi-frame `idle_down` animation play it (looping, at the sheet's fps).
Instances of one sprite share the frame.

Each texture field takes a texture id or a `#hex` color.

| Prop | Fields |
|---|---|
| `box` | x, z, w, d, h, y?, tex / top / sides / front / color, glow? |
| `building` | x, z, w, d, h, wall, roof?, base?, roofDetail? |
| | `door?`: side, at, w, h, tex, light |
| | `windows?`: tex or color, glow, strip, spacing, width, y, h, sides |
| `dome` | x, z, r, hScale?, tex?, ring? (glowing window ring color) |
| `cylinder` | x, z, r, h, y?, tex?, top?, cap: flat / cone / none, beacon? |
| `billboard` | x, z, sprite, frame?, radius? (instanced when repeated) |
| `extrude` | x, z, sprite / texture / image, depth (px), rot?, radius? |
| `fence` | points, h?, post?, wire?, strands?, razor?, spacing?, closed? (segment collision) |
| `lamp` | x, z, h?, color, intensity?, range?, light? (uses one of the 8 point lights) |
| `sign` | x, z, tex / color, w?, h?, glow? |

Extruded sprites are voxel-column meshes that cast real shadows. Their geometry is cached for each image.

### Env
| Field | Meaning |
|---|---|
| `sky` | `{ top, mid, bottom, stars, bodies:[{kind:'earth'\|'planet'\|'ringed'\|'moon'\|'sun', x, y, size, color?, color2?, tex?}], nebula? }` |
| `sun` | `{ azimuth (−40 = from front-left, so shadows fall back-right), elevation (30), color, intensity, shadows }` |
| `ambient` | `{ sky, ground, intensity }` |
| `fog` | `{ color, near, far }` |
| `bloom` | `{ strength, radius, threshold (1.05) }`. Only emissives should exceed the threshold. See Glow below |
| `tiltShift` | 0..1 |
| `tiltFocus` | Focus line for the tilt-shift |
| `grade` | `{ exposure, contrast, saturation, tint, lift, vignette, grain }` |
| `particles` | `['dust', {preset:'snow', density:2}]` |
| `camera` | `{ distance 16, pitch 50, fov 32, lead 0.25 }` |
| `spriteFloor` | Readability floor for sprites |
| `exposure` | Tone-mapping exposure |
| `voidColor` | Colour of gap voids (default `#040509`; `MapDef.voidColor` wins) |
| `xray` | See-through occlusion, default on. `false` turns it off for the scene; `{ radius 1.0, aspect 1.45, minHeight 0.6, strength 1 }` tunes it |

#### See-through occlusion (xray)
World geometry between the camera and the party (player, robot, Juno `'juno'`, their robot `'partner_robot'`, any
actor with `xray: true`, up to 4) dissolves with an ordered-dither screen door inside a soft ellipse around each
character. Only geometry **on the camera side** of the character (world z greater than theirs) and **higher than their
feet + `minHeight`** dissolves, so floors, steps, low partitions (h ≤ 0.6) and walls behind the character never do.
Shadows are unaffected. It applies automatically to tiles, buildings, boxes, extruded props and any mesh a scene adds
under its root with a standard three.js material (Basic, Lambert, Phong, Standard, Physical, Toon, Matcap). Never
affected: sprites, additive or non-depth-writing transparent FX, points, lines, ShaderMaterials.
- Opt out an object (and its children) with `obj.userData.noXray = true`, or a material with `mat.userData.noXray = true`.
- Change who is revealed with `scene.xrayIds` (a Set of actor ids) or `actor.xray`.
- Global switch: the player setting `settings.xray` (default true). Non-world scenes can call
  `renderer.setXrayTargets([{ x, y, z, h }])` every frame.

#### Glow
Bloom is shaped for crisp pixel-art glow: only the brightness **above** `threshold` blooms (soft knee), measured on the
brightest channel, soft-capped (`renderer.bloomCap`, 1.1) so big lit areas (window strips, hull lights) never wash
out, and weighted toward the tight mips so small emissive pixels get a close halo. `bloom.radius` (0..1) now blends
from tight (0) to a moderate haze (1); existing values (0.45–0.55) stay tight. `bloom.strength` works as before.
Per-actor emissive: `actor.glow = 0.6`. `renderer.setGlowMode('legacy')` restores the old wide bloom (comparisons only).

Particle presets are `dust` `puff` `sparks` `smoke` `snow` `embers` `rain` `sparkles` `glitch` `sand` `spores` `ash` `clouds` (`clouds` drifts big soft puffs below the platform: pair it with `voidColor` for gas giants). Use them three ways:
- `particles.burst(preset, x, y, z, n, {radius, color, speed})` for a one-off burst.
- `particles.emitter(preset, { rate, at: point | () => point, radius, duration })` for an emitter. It returns a handle with `.stop()`.
- The `particles` list in the env for ambient effects.

## Coroutines and cutscene helpers
```ts
type Co<T = void> = Generator<CoYield, T, unknown>;
```

What a coroutine can yield:

| Yield | Effect |
|---|---|
| a number | Waits that many sim-seconds |
| `null` | Waits one tick |
| `{ until: () => bool }` | Polls the predicate each tick |
| a generator | Runs it to completion |

Use `yield*` to get a return value, as in `const i = yield* choose(...)`.

General helpers:
- `wait(s)`, `nextTick()`, `waitUntil(pred)`
- `all(...cos)` returns all results; `race(...cos)` returns the index of the first to finish
- `tween(sec, t => ..., ease.inOut)`

Cutscene helpers (they use the engine created by `createEngine`):

| Helper | What it does |
|---|---|
| `say(speaker, text \| text[])` | Speaker is a registered id, an inline `{ name, portrait?, character?, voice?, pitch?, color? }`, or `null` for narration |
| `choose(prompt \| null, options, { speaker?, cancel? })` | Returns the chosen index. `null` keeps the last line on screen |
| `menu(MenuOpts)` | Returns the selected index, or −1 if cancelled |
| `confirm(text, {yes, no, defaultNo})` | Returns `boolean` |
| `grid({cells, cols, title})` | Returns the chosen index |
| `textInput({prompt, initial, max, cancelable})` | Returns `string \| null` |
| `walkTo(actor, x, z, {timeout, run})` | Returns `boolean` |
| `face(actor, target)` | Turns an actor |
| `fadeOut/fadeIn(sec, color)`, `irisOut/irisIn(sec, at?)`, `dissolveOut/dissolveIn` | Screen covers. The iris centers on the player unless you pass `at` |
| `flash(color, sec)` | Screen flash |
| `shake(amount, sec)` | Camera shake |
| `camPan(x, z, sec)`, `camFollow(actor, sec)`, `camZoom(z, sec)` | Camera moves |
| `banner(title, sub, {wait})` | Area banner |
| `toast(text, icon?)` | Toast message |
| `sfx`, `music(id \| null)`, `jingle`, `ambience` | Audio passthroughs |
| `gotoScene(id, params, transition)` | Scene change |

A cutscene example:
```ts
private *arrival(): Co {
  yield* fadeIn(0.8);
  yield* camPan(12, 6, 1.2);
  yield* say('moreno', 'Touchdown, Nova Galactica.{p} Everybody still has all their teeth?');
  yield* all(walkTo(this.player!, 12, 7), walkTo(this.robot!, 13, 7));
  this.robot!.play('ability', { then: 'auto' });
  yield* shake(0.1, 0.3);
  const ok = yield* confirm('Step outside?');
  if (ok) yield* camFollow(this.player!);
  yield* banner('Nova Galactica', 'Moon base');
}
```

## UI (`engine.ui`)
- The virtual canvas is at least 360 px tall and integer-scaled. It is exactly 360 at 720p, 1080p and 1440p; windows in between get a taller canvas. The width follows the aspect ratio, so lay out against `ui.w` and `ui.h` and anchor to the edges or the center.
- Drawing:
  - `panel(x,y,w,h,{accent,title,solid})` draws the glass style.
  - `text(str, x, y, {font:'small'|'body'|'big', color, align, shadow, maxWidth, alpha, markup})`.
  - Also `measure`, `layout`, `rect`, `frame`, `bar(x,y,w,h,v,max,color,{segments,ghost})`, `image(pixelImage,x,y,{scale,flipX,sx,sy,sw,sh})`, `icon(id,x,y)`, `cursor`, `prompt`, `tooltip`.
- HUD:
  - `ui.toast(text, icon?)` and `ui.banner(title, sub)`.
  - `ui.objective` and `ui.objectiveDetail` drive the objective tracker.
  - `ui.flash(color, sec)` and `ui.hudVisible`.
- Markup:
  - `{c:cyan}…{/c}` takes named colors (including role names `engineer`, `scout`, `scientist`, `military`) or `#hex`.
  - `{wave}…{/wave}`, `{shake}…{/shake}`, and `{p}` or `{p:0.6}` for pauses.
  - `{br}` breaks a line. `{key}` is substituted for **any** key the `engine.setTextVars` provider returns
    (`{player}` `{robot}` `{partner}` `{role}` `{partnerRobot}`...). Unknown `{...}` stays untouched.
- Fonts cover ASCII and `• ▶ ▼ ◀ ▲ ♥ ★ ✓ ✗ … — ° ⚙`.
- Modals:
  - Manage the stack with `ui.push(modal)`, `ui.pop(id?)`, `ui.top()` and `ui.has(id)`.
  - Modals implement `{ id, closed, update(dt, ui), draw(ui), choose?, advance?, options? }`.
  - Built in: `Menu` (buttons, toggle, slider, choice, tabs, disabled items, descriptions, keyboard, gamepad, mouse hover, click and wheel), `Confirm`, `Grid`, `TextInput` (typing plus an on-screen grid) and `Dialogue` (`engine.dialogue`).
- Text speed comes from settings (`slow` `normal` `fast` `instant`).

## Save and settings
- Saves:
  - `engine.save.write(slot, state, { label, scene, playtimeSec, version })`, where slot is `autosave | slot1 | slot2 | slot3`.
  - Also `read(slot)`, `latest()`, `list()`, `remove(slot)` and `exists(slot)`.
  - Every storage access is wrapped in try/catch, with a memory fallback.
- Settings:
  - `engine.settings.get()` and `set({ master, music, sfx, textSpeed, shake, quality, fullscreen, xray })`.
  - Changes apply live: volumes, render quality (`low`/`medium`/`high`), fullscreen and see-through walls (`xray`).
  - First run: `settings.firstRun` is true when nothing is saved. Then the default quality comes from `defaultQualityFor(detectRenderer())`: `'medium'` on integrated or software GPUs (`isIntegratedGpu`: Intel/UHD/Iris, SwiftShader, llvmpipe, Mali, Adreno…), otherwise `'high'`. It is not persisted until the player changes a setting, and a saved setting is never overridden.

## Debug hook (`window.__game`)
- Methods: `state()`, `scene()`, `step(n)`, `render()`, `warp(id, params)`, `press(a)`, `hold(a, n)`, `axis(x, y, n)`, `typeText(s)`, `dialogue()`, `advance()`, `choose(i)`, `modal()`, `player()`, `teleport(x, z)`, `interactables()`, `interact(id, { strict? })`, `fast(on)`.
- `interact(id)` uses an enabled interactable from anywhere. `interact(id, { strict: true })` behaves like a real key
  press: it refuses (warns, returns false) when the player is out of reach, the interactable is disabled, or a
  cutscene, modal, transition or control lock is active.
- Arrays: `errors[]` (console.error, window errors, unhandled rejections) and `warnings[]`.
- `step(n)` runs ticks synchronously, so it works in hidden tabs.
- Injected input is applied at the next tick, so use `press('confirm'); step(1)`.
- With `fast(true)`, dialogue pages are fully revealed as soon as they open, and transitions are instant.
- `window.__game.gfx` (rendering): `xray(on?)`, `glow('crisp' | 'legacy')`, `stats()`, `perf(n)` (GPU-synced ms per
  frame + buffer size), `profile(n)` (frame time with bloom / tilt / shadows / xray / idle lights / sky / world off one
  at a time), `capture(q)` (JPEG data URL of WebGL + UI canvases), `time(fn, n)`, `renderer()`.

## Budgets and performance
- One shadow-casting sun. Its shadow frustum follows the camera target and is snapped to texels. Map sizes: 1024 on low, 2048 on medium and high (4096 cost a few ms on an integrated GPU and was indistinguishable from 2048 in a zoomed side-by-side: 2048 is already ~4 shadow texels per art pixel).
- Eight pooled point lights.
- Static geometry is merged and repeated props are instanced.
- Scene exit frees scene geometry and materials. Shared, id-keyed textures stay cached for the engine's lifetime, so `renderer.stats()` memory stays flat across scene switches.
- `renderer.stats().calls` counts draw calls **before post-processing** (sky + shadow maps + world); `postCalls` and
  `frameCalls` give the rest.
- Post chain: sky -> world -> bloom -> tilt-shift H/V (pixels inside the focus band are a plain copy) -> one fused
  tone-map + sRGB + grade pass.
- **High-DPI pixel budget**: the 3D buffer is `min(dpr, preset ratio)` but trimmed so it stays within 2560×1440
  pixels on `high` (1920×1080 on low/medium). It only trims DPR excess (never below 1 buffer px per CSS px), so dpr-1
  windows are unchanged. Override with `renderer.maxPixels = n` (then `engine.resize()`). The UI canvas is unaffected.
  Example: a 1915×925 CSS window at dpr 2 was 3830×1850 (7.1M px, GPU ~88 ms on the UHD 620 below); now 2752×1329
  (~46 ms).
- Xray per-target data are `mat4` uniforms, which three.js caches per program. Vec4 arrays were re-sent on every
  material switch, which cost about 6 ms of CPU per frame on ANGLE/D3D11 on a 72×72 planet.
- Measured on 2026-11-13 at 1920×1080, dpr 1, `high`, on an Intel UHD 620 (ANGLE D3D11) shared with eight other
  agents' browsers and builds. Absolute times are inflated: a bare clear plus readPixels cost about 12 ms. Use them for
  relative comparison only.
  - Draw calls before post (`stats().calls`):
    - nova: 94 calls, 15k tris
    - 72×72 planet (world 450, 23 enemies, 27 actors): 88 calls, 42k tris
    - demo plaza: 66 calls
    - Post adds 16 calls.
  - GPU frame by timer query (`EXT_disjoint_timer_query_webgl2`):
    - nova: 38–40 ms
    - planet 72×72: 28 ms
  - Per-pass split for nova:
    - world + shadows: ~15–30 ms (varies most under contention)
    - bloom: ~4.5 ms
    - tilt-shift H+V: ~4 ms
    - output/grade: ~2.8 ms
    - sky: ~1 ms
  - CPU: the planet render submits about 300 GL calls per frame. The tick itself is under 1 ms; render submission was
    10–20 ms under contention, mostly driver time.
  - **Not met:** 60 fps at 1080p on `high` on this integrated GPU. It needs a discrete GPU, or `medium`/`low` (low
    drops bloom, tilt-shift and the shadow map to 1024).
