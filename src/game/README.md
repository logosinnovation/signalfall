# src/game: the SIGNALFALL game layer

Import everything from `@/game`. `src/main.ts` calls `installGame(engine)` once, then each scene's `install(engine)`.

## Boot and URLs
- Normal boot: title, then New Game / Continue / Load Game.
- `?scene=<id>&role=<role>`: builds the canonical entry state for that scene (`applyChapter`) and warps there. Dev warps never autosave.
- `?demo`: the engine demo, on its own.

## State (`game.ts`)
- `gs()` returns the single live `GameState` (contract in `src/contracts/state.ts`). The object never changes identity: `newGame()`, `load()` and `applyChapter()` replace its contents.
- Flags: `flag(k)`, `isFlag(k)`, `setFlag(k, v = true)`. Story flags live in `state.story.flags`.
- Items (`ITEMS`): `addItem(id, n, { silent })`, `removeItem(id, n)`, `hasItem(id, n)`, `count(id)`. A `fuel_cell` goes straight to `ship.fuel`. Unless silent, adding shows a toast and plays a sound.
- Objective: `setObjective(text | null, target?)` stores it in state and shows it. The engine clears the tracker on every scene change; `showObjective()` runs on `scene:enter` and in `spawnParty`.
- `log(kind, text)` writes to the story log.
- Health is 0..100: `setHealth`, `heal`, `damage`. It starts at 70; the first sleep aboard ship sets it to 100.
- Robot: `addRobotXp(n)` handles level-ups (uses `ROBOT_XP_TABLE`, shows a toast, plays the `level_up` jingle, refills integrity and energy). Also `xpForNext()`.
- Ship: `addScrap`, `spendScrap`, `addFuel`, `spendFuel`.
- Clock: `clockText()`, `advanceMinutes(n)`, `setClock(day, min)`, `nextMorning()` (07:00 the next day).
- Saves (`saves.ts`, bound to the live state in `game.ts`):
  - `save(slot)` returns false, and tells the player, if nothing was written.
  - `load(slot)` returns false, changing nothing, if the slot is empty, damaged or from a newer version. It migrates the save, deep-merges it onto `newGameState()`, so old saves pick up new fields, and mends what earlier versions got wrong (`ext/mend.ts`): withdrawn upgrades are refunded, skipped moves offered, robots that share an id told apart.
  - `slotInfo(slot)` says what a slot holds: `empty`, `ok`, `newer` or `unreadable` (damaged). Menus use it, not `engine.save.read()`, which takes a damaged slot for an empty one.
  - `autosave()` only saves in gameplay scenes. Gameplay scenes also autosave on `scene:enter`; pass `{ noAutosave: true }` or `{ dev: true }` in the goto params to skip it.
  - All games share the one autosave. An autosave that the live game does not continue is copied to a kept slot before it is replaced. Five kept games stay (`keptSaves()`); a sixth takes the place of the one worth least.
  - Before another game takes over: `planSwitch(to)` gives the question (what is kept, which kept games make room), then `keepBeforeSwitch(to)`, or `setAside(to)` if a game is running, then `resumeSave(to)`. Pass the `slotInfo()` the question was about: a second tab may have used the slot since. `to` is null for a new game. `isOwnAutosave(info)`: the running game's own last autosave; loading that one gives up what came after.
  - `latestSave()`, `hasSave()`, and `continueGame()`, which loads the newest save and goes to `state.location.scene` with `{ resume: true }`. It refuses if a newer version wrote that save (`newerSave()`).
- Text vars: `{player}`, `{robot}`, `{partner}`. These are the only keys the engine substitutes; build other values (role label, partner robot) with template strings.
- `onStateChange(fn)` / `emitChange()`: call `emitChange()` after changing the look, name or role. Speakers re-register on it.

## Chapters (`chapters.ts`)
- `CHAPTERS`: `title newgame earth phoenix nova stationx ship galaxy planet`.
- `applyChapter(id, role)` resets the state and applies every story step up to `id`. Use it for test setups and dev warps.
- `setRole(role, robotName?)` sets the player role, the robot (default name Rivet/Swift/Petri/Bastion), the partner role (`PARTNER_ROLE`), the partner robot name (Patch/Zip/Beaker/Brick), the suit paint and the role-objective goal.

### Story flags used by the spine
`earth_grad`, `earth_family`, `earth_plan`, `phoenix_done`, `nova_banner`, `suit_issued`, `alarm`, `seated`, `briefed`, `cora_met`, `first_sleep`, `halcyon_landed`, `relay_halcyon`.

## Cast (`cast.ts`)
- Speaker ids registered for dialogue: `castell kade moreno okafor wren strand juno dana teo pip lin sato gizmo brandt tamsin cora warden comms guard crew officer player robot partner partner_robot`.
- `comms` uses the `p_unknown` portrait and the radio voice.
- `player` uses `art.characterPortrait(player look)`.
- `robot` uses `p_robot_<role>`.
- `partner` is Juno.
- `partner_robot` uses `p_robot_<partnerRole>_alt`.
- The dynamic speakers refresh on `emitChange()` and on every `scene:enter`.

## Looks and actors (`look.ts`, `actors.ts`)
- `playerLook(helmet?)` builds the paper doll from appearance and outfit. A suit with the helmet on is `suit_helmet`; with it off, `suit`. The suit paint is the role color.
- `robotLook(role, alt?)` gives the sprite and hover height:
  - Scout: `flying: true` at hover 1.05.
  - Scientist: hover 0.45.
  - Engineer and Military: walk on the ground.
- `partnerLook()` dresses Juno in a suit once the player has one, and matches the helmet to the player's.
- `spawnPlayer(scene, at, facing)`. The Scout's player speed is ×1.15.
- `spawnRobot(scene)` puts the robot beside the player, driven by a `PartyFollower` (a `FollowerController` subclass).
- `spawnPartner(scene)` spawns Juno and their robot, each with its own `PartyFollower`. Juno takes the side opposite the robot; Juno's robot walks on Juno's far side (`GameScene.update` keeps it there when that slot is free).
- Formation (`PartyFollower`, and any ally through `slotBeside` in `formation.ts`): followers never stand in front of (occlude) the player. The side distance widens to clear both sprites (the Military Bastion is 2 units wide); walking north the slot moves abreast and never south of the leader; slots lead the leader's motion so the follow lag doesn't leave them trailing toward the camera; walking east/west the robot takes the north side; the robot keeps its physical side when the player turns around; a blocked slot tries nearby spots further out / north before the engine's "straight behind" fallback. Check: `__game.autoplay.formation(role, scene)`.
- Helmet: `installHelmet` listens to `region:enter` / `region:exit` with `flags.atmosphere` and tracks a set of active atmosphere regions per scene.
  - The helmet only matters when the outfit is `suit`. With no atmosphere around, the helmet goes on: sfx `helmet_on`, light muffle. Inside an atmosphere it slides back: sfx `helmet_off`, `setMuffle(0)`, and a visor flourish.
  - On scene entry the change is silent.
  - `syncHelmet(engine)` recomputes from scratch (after the suit is issued, after a load, after a warp).

## GameScene (`scene.ts`)
Extend `GameScene` (a `WorldScene`) for every walkable scene:
- `loadGameMap(def, { pressurized })`: `pressurized` adds a full-map atmosphere region (interiors: ship, Station X, The Phoenix).
- `spawnParty(at, { robot, partner, facing })` spawns the player, the robot beside them, and Juno with their robot once assigned. It also records `state.location` and re-shows the objective.
- `hudOpts`: `{ clock, alarm, resources }`. `showHud` toggles the vitals panel. `refreshLook(flourish)`, `snapParty()`, `partnerPaused`.
- `drawHud(ui, opts)` (`hud.ts`):
  - Bottom-left: health, robot name, level, integrity and energy.
  - Top-center: base clock (turns red during the alarm).
  - Bottom-right: scrap and fuel, on the ship and from Phase 2.
  - The engine draws the objective (top-left) and toasts (top-right).
- `maputil.ts`: `grid(w, h, fill)`, `paint(g, x0, z0, x1, z1, ch)` and `rows(g)` for authoring tile maps.

## Scenes and stable interactable ids (autoplay depends on these)
| Scene | Interactables / modals |
|---|---|
| title | modal `title_menu` (0 New Game, 1 Continue, 2 Load Game, 3 Settings, 4 Credits); `confirm` (0 yes) when New Game or a load would take over another game's autosave |
| newgame | modal `newgame` (0 Name → `name_entry`, 1 Skin, 2 Hair, 3 Hair color, 4 Begin) |
| earth | `talk:kade`, `talk:pip` / `talk:dana` / `talk:teo` (family), `talk:officer`, `shuttle` |
| phoenix | modals `role_select` (choose 0..3 = engineer, scout, scientist, military), `role_confirm` (0 Lock in, 1 Back), `robot_name`, `robot_brief`; `talk:castell` |
| nova | `talk:okafor` (suit), `talk:wren`, `talk:lin`, `talk:sato`, `talk:gizmo`, `talk:guard`, `hall_screen`, `stationx_door`. Atmosphere regions: `hall`, `mess`, `hydro`. Alarm at 18:00 (`ALARM_MINUTES`) |
| stationx | `chair` (sit → briefing → partner), `hangar` |
| ship | `helm` (galaxy after the first sleep), `bunk` (sleep), `robot_bay`, `fabricator`, `comms` |
| galaxy | modal `galaxy_menu`: `choose(i)` activates world index i (lock line, descend confirm, jump), `choose(-1)` back to the ship. Tab / the PAUSE button opens the pause menu over the map |
| planet | `relay` (climax), `shuttle` (the landing beacon → ship), `gate:<id>`, `poi:<id>` (caches, wrecks, fragments, clues), `talk:tamsin`; `__game.mission` drives the mission |

## Field abilities and bosses (`field.ts`, `bosses.ts`)
- `FIELD_USES[abilityId]`: what keys 1-4 (robot) and Q/F (role skills) do to encounter units on planets: `hold` (frozen,
  not engageable), `lure` (walks off to a decoy spot), `cloak` (unseen; touching starts nothing), `scan` (species, level,
  types and weak points on the nameplate), `strike` (first strike: the engagement starts with the enemy lead dented
  and/or with a status) and `mend` (squad integrity between engagements). Each has a label, a one-line `text` for HUD
  tooltips and the pause menu, a range, a length and a cooldown. Gate uses are unchanged (`src/systems/gates`).
- `relayGuardianBase(world)`: the relay's boss: `lighthouseGuardianFor` on Lighthouse worlds, else `guardianFor`.

## Debug (`debug.ts`)
- `__game.cheat.setRole(role, name?)`.
- `chapter(id, role?)` sets the state and warps.
- `give(item, n)`, `flag(k, v)`, `health(n)`, `phase(n)`, `save(slot)`, `load(slot)`, `time('17:58')`.
- `__game.autoplay.run(role)` returns `{ ok, role, steps, failures, errors, warnings, ticks }`.
  - It plays title → Halcyon → back on the ship in fast mode through the public hook (teleport + strict interact +
    advance + choose). Strict interact (`__game.interact(id, { strict: true })`) checks reach, enabled and locks; the
    driver stands beside the interactable (the helm from the ship's `P.helmStand`).
  - Halcyon runs the real planet flow: each gate by strict interact, the relay through SIGNAL TUNING (`mission.tune()`)
    and the relay Guardian engagement, then the landing beacon.
  - It asserts the key state after every beat (phase 0/1/2 and the nav lock, health 70 → 100 at the first sleep,
    the partner assigned before Halcyon, the robot beside the player in every walkable scene).
- `__game.autoplay.runAll()` runs all four roles.
- `await __game.autoplay.full(role, { ending: 'silence' | 'share' })` plays the WHOLE game: the spine above, then galaxy
  jumps hop by hop from the helm (`__game.space.jump(i, { legal: true, event: true })`, events auto-resolved, ship fights
  won through `__game.space.winCombat`), three real Choir Fragment POIs for 'share', the three cheapest Lighthouses
  (`__game.mission.complete()`), triangulation (phase 3, `triangulated`, The Quiet charted), the hop into world 499
  through the Warden Ark fight, the drop pod into the finale, `__game.finale.toCore()` and the real choice, the ending,
  the credits and the title (`game_complete`). It stops engine rAF while it runs (time moves only by ticks), tops the
  fuel up through the cheat when below 2 (logged as a step), stops at the first failing stage (`stoppedAt`; a missing
  finale reports "finale not installed") and resolves to a small summary; the full result stays in
  `__game.autoplay.last`.
- Boss readiness (`autoready.ts`, used by `full`): before each Lighthouse Guardian and the finale's Warden (levels
  45/47/50) the autoplay puts its strongest crew in the squad (`bestSquad()`), earns levels in the Training Sim
  (`__game.squad.train`) and checks `readiness(setup)` (4 seeded greedy `simulateEngagement` runs, fully repaired) until
  it wins 3 of 4 (goal capped at level 50). A Signal lost at the Warden wakes in the bunk, rests, trains harder and
  descends again (up to 3 retries; the finale resumes at the Warden checkpoint).
- `__game.autoplay.formation(role, scene = 'nova')`: walks the party north from open spots and counts samples where a
  follower occludes the player (`{ samples, occluded, worst }`).
- Autoplay writes the autosave, the same as a real playthrough. If one is there, it answers the title's question with yes; the game before it is kept.
- Playtime (`state.playtimeSec`) counts sim time in gameplay scenes, never while the pause menu is open.
- Comms log: the Halcyon distress fragment `sx_0a` (Nova's alarm PA, the Station X briefing) is recorded through
  `recordComm` once `alarm` / `briefed` is set (until those scenes call it themselves).

## Tests
`npx tsx tests/spine/state.test.ts`: chapters for every role, items, health, XP, clock, save/load round trip (Node, no DOM).
`npx tsx tests/spine/quality.test.ts`: first-run graphics quality (src/engine/core/settings.ts `defaultQualityFor`):
integrated / software GPUs (Intel UHD/Iris/HD, SwiftShader, llvmpipe, Mali, Adreno, Apple's low-power GPUs) start on
'medium' on the first run only; a saved setting is never overridden, and the detected default is not persisted.
