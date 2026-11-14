# SIGNALFALL — Full-game flow (scene ids, params, flags)

The contract between scene owners. Scene ids are registered by the folder of the same name in `src/scenes/<id>/`.
Every gameplay scene extends `GameScene` from `@/game` (see `src/game/README.md`).

## Scene graph
```
title ─ New Game ─▶ newgame ─▶ earth ─▶ phoenix ─▶ nova ─(alarm 18:00, enter Station X)─▶ stationx ─(service lift)─▶ nova (departure: Hangar Nine, Cruiser reveal) ─▶ ship { boarding: true }
title ─ Continue ─▶ <state.location.scene> { resume: true }

ship (always "in orbit over state.galaxy.current"; the first boarding is docked at Nova Galactica's hangar)
  ├─ Bridge helm ───────────────▶ galaxy
  ├─ Shuttle bay (descend) ─────▶ world 0   → nova { hub: true }            (Phase 2+ hub: shop, Gizmo, Wren; the pad shuttle returns to ship { spawn: 'shuttle' })
  │                               world 499 → finale                        (Phase 3, after the Warden Ark fight)
  │                               otherwise → planet { world: index }
  ├─ Quarters bunk ─────────────▶ sleep (heal 100, next morning, save slots)
  └─ Robot Bay / Fabricator / Comms / Cargo (UI panels in the ship scene)

galaxy ─(select reachable world, Jump)─▶ travel { from, to, relay?: boolean }
travel: warp ▶ maybe an event (src/data/events) ▶ maybe shipcombat ▶ arrival ▶ ship { arrived: true }
  shipcombat { state, enemy, seed, returnTo: { scene: 'travel', params: { resume: <travel state> } } }
  Jumping to world 499 forces the 'warden_ark' fight first (flag warden_ark_defeated).

planet { world } ─(relay restored, leave at the landing beacon)─▶ ship { returned: world }
planet ─(health 0: the robot drags you back)─▶ ship { evac: world }
finale ─(choice)─▶ ending { ending: 'silence' | 'share' } ─▶ credits (inside ending) ─▶ title
```

## Phases (state.story.phase)
- 0 prologue (earth). 1 Under Orders: from The Phoenix until Halcyon's relay is restored (galaxy.navLocked = true, assigned = 1).
- 2 Free Navigation: set by the planet scene when Halcyon's relay is restored (navLocked = false, assigned = null).
- 3 The Source: set by the planet scene when the 3rd lighthouse relay is restored (story.lighthousesRestored.length >= 3): flag `triangulated`, the triangulation reveal beat plays, the galaxy map charts The Quiet (`quietOpen`).

## Who writes what (state)
| Change | Owner |
|---|---|
| role, robot, partner role, suit issue, alarm, briefing, partner assigned | prologue / nova / stationx scenes |
| galaxy.current, visited, jumps, fuel spend, event outcomes, ship-fight results | travel (galaxy folder) |
| scanned worlds | galaxy (sensors) |
| restored worlds, stats.relaysRestored, lighthousesRestored, choirFragments, roleObjective.progress, phase 2/3, crew from reboots, loot banking, evacuations | planet |
| robot repairs/upgrades, ship systems/weapons, suit mods/paint, crew stations, sleep | ship |
| ending, flags `finale_reached`, `game_complete` | finale / ending |

Role objectives (progress counted by the planet scene): Engineer — restore 6 relays; Scout — inspect the 4 Pathfinder-1 clue sites (`pathfinderClues()`); Scientist — analyze 5 Choir Fragments or Hush samples; Military — clear the hushed nests threatening 5 populated colonies. `roleObjective.done` when progress ≥ goal; toast + jingle 'discovery'.

## Shared UI (src/ui)
- `openShop(engine, { title, stock: [{ id, price, qty? }], sellRate? }): Co` — used by Nova hub (Okafor), restored colonies (planet), merchant events (travel).
- The pause menu is global (src/ui installs it): Tab/Esc in any gameplay scene with no modal open.

## Flags (state.story.flags) — reserved names
Spine: `earth_grad earth_family earth_plan phoenix_done nova_banner suit_issued alarm seated briefed cora_met first_sleep halcyon_landed relay_halcyon`.
Wave 3b: `triangulated warden_ark_defeated finale_reached game_complete shipcombat_tutorial ev_seen_<eventId> world_<index>_<what>`.
Extension data lives in `state.ext['<owner>.<key>']`.

## Debug and tests
Each owner registers helpers with `engine.registerDebug('<owner>', {...})` so tests can drive every role from New Game to the credits without real-time play:
- `__game.autoplay.runAll()` — the spine for all four roles (45 checks each).
- `__game.autoplay.full(role, { ending: 'silence' | 'share' })` — the whole game: prologue → Halcyon → jumps with events and ship fights → 3 Choir Fragments (share) → 3 lighthouses → triangulation → Warden Ark → Cantor's Deep → ending → credits → title. Result in `__game.autoplay.last`.
- Owners: `__game.mission` (planet), `__game.space` and `__game.shipcombat` (space layer), `__game.ship`, `__game.nova`, `__game.finale` / `__game.ending`, `__game.ui`, `__game.gfx` (engine: xray, glow, stats, perf, capture), `__game.cheat`.

## Events worth knowing
- `combat:salvaged` carries `fled: true` when raiders or wildlife run off; only real salvages count toward `stats.robotsSalvaged`.
- The galaxy map keeps its own menu open; Tab or its PAUSE button opens the shared pause menu.
- Comm fragments and data shards are logged for the ship's Comms console with `recordComm(id)` / `recordShard(id)` (`src/game/ext/ship.ts`).
- Dev warps: `?scene=<id>&role=<role>`; spine chapters get `applyChapter`, other scenes (finale, ending) build their own dev state.
