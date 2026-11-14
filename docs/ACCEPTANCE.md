# SIGNALFALL — Acceptance Checklist (ticked 2026-11-14)

Every line was verified on the built single file (`dist/index.html`) unless noted. Sources: [B] Prox's brief, [D] our decision (docs/DECISIONS.md). Evidence key: **AP** = `__game.autoplay.full(role, { ending })` (all 4 roles × both endings, zero console errors), **SP** = spine autoplay (`runAll`, 45 checks per role), **CAP** = full-resolution capture reviewed by the creative lead, **T** = targeted browser test, **N** = Node test suite.

## Opening sequence
- [x] [B] Earth: short graduation ceremony (Admiral Kade's speech, name called, salute, applause, cap toss), then goodbye to family (Dana, Teo, Pip, Biscuit). — SP, CAP
- [x] [B] The plan is told afterward: The Phoenix → Nova Galactica → Delta Centauri colonization tour. — SP (flag earth_plan)
- [x] [B] On The Phoenix, Dr. Castell explains the four roles; the player picks one believing the tour is on. — SP, CAP
- [x] [B] Role choice happens on The Phoenix leaving Earth, with Earth in the viewport. — CAP
- [x] [B] Four robots on charging pads; Scout and Scientist hover, the Scout higher; bouncing cursor, lit pad and nameplate. — CAP
- [x] [B] Confirm card shows Robot, Ability, Tradeoff, Objective and asks to lock in the role. — SP, CAP
- [x] [B] Role colors: orange Engineer, violet Scout, white+cyan Scientist, olive Military Contractor. — CAP
- [x] [B] Robot designs: orange boxy treads bot with wrench arm; violet winged jet with twin thrusters; white hovering drone with big scanner lens; olive armored mech with shoulder cannon. — CAP (art lineup)
- [x] [B] The player names the robot right after choosing; a robot-skills brief pops up. — SP (robot named)
- [x] [B] Seconds later the ship lands at Nova Galactica. — SP (descent cutscene → nova)

## Nova Galactica and Station X
- [x] [B] The player is issued a space suit at Nova Galactica, which changes the look (suit + helmet). — T, CAP
- [x] [B] The base is busy: about 30 crew in varied suits and outfits plus 10 robots of 7 forms. — CAP
- [x] [B] Buildings hold different people and functions (Comms Tower, Mess Hall, Hydroponics, Observatory, Arrival Hall, Robotics Workshop, Quarters, Hangar Nine); entering one slides the helmet back, leaving puts it on. — T: all 8 buildings, helmet on → off → on
- [x] [B] The robot follows beside the player the entire time. — formation test (0 occlusions in Nova and Station X), CAP of every walkable scene
- [x] [B][D] Roam freely; the in-game clock (14:00, alarm 18:00) orders the player to Station X; roaming continues. — T (alarm flag at 18:01, PA, red strobes), CAP
- [x] [B] Station X: outlying building surrounded by barbed wire and watch towers (searchlights). — CAP
- [x] [B] Told to sit, then briefed: tour off; 100,000 citizens and robots lost; broken comms; kinds of outer worlds; first mission at the closest world (Halcyon). — T (seated → briefed; fragment sx_0a logged)
- [x] [B] A partner with their own robot (Juno Reyes) is assigned before the first mission; then get to the ship (Hangar Nine boarding). — T (partner assigned, complementary role), SP

## Ship, health, worlds
- [x] [B] The trip to the first world is overnight aboard the Galactic Cruiser Series 3. — SP
- [x] [B] Health is 70% until then; the night aboard restores 100%. — SP, AP
- [x] [B] The ship is the safe place and one of the only places to recover health (sleep = full heal; rations/medkits heal a little). — SP
- [x] [B] Robot Healing Bay stores planet goods and uses them to restore or upgrade the robot's components. — ship tests, CAP
- [x] [B] Ship modification with the robot's help (Fabricator); what a component does depends on the component. — ship tests
- [x] [B] The galaxy map on the ship shows all the worlds. — CAP (500 worlds, sectors, lanes)
- [x] [B] 500 worlds, each unique, differing in skills needed, environment, conflicts and storylines. — N: galaxy test (90,205 checks, pairwise-distinct signatures); planet generation validates all 500
- [x] [B] First phase: sent to certain planets (jump drive locked by Command); once on your own, choose your planets. — CAP ("Jump drive locked by Command"), AP (phase 2 free navigation)
- [x] [B] The space suit can be modified later (suit mods + paint at the Fabricator). — ship tests
- [x] [B] The partner has their own robot and assists with missions (Partner Assist gates on Halcyon, lighthouses, finale). — T, AP

## Roles
- [x] [B] Four roles — Engineer, Scout, Scientist, Military Contractor — set mainly the player's own skills, plus the objective and the robot. — AP for every role
- [x] [B] Each robot has unique abilities and tradeoffs; the Scout robot flies. — combat check (16 robot abilities), CAP
- [x] [D] Each role's objective is tracked and pays off in an epilogue line. — T in play: Engineer (relays), Scout (Pathfinder clue, world 125: 0→1/4), Scientist (fragment analysis, world 14: 0→1/5), Military (nests cleared on a populated colony, world 7: 0→1/5, and 4→5 sets done); the ending passes `roleObjective.done` to the epilogue, and done/not-done epilogues differ for all four roles

## Look and feel
- [x] [B] Full-color modern pixel art, tilted three-quarter view, cast shadows and real depth (lit floor, long shadows). — CAP
- [x] [B] Not the four-shade Game Boy green palette. — CAP
- [x] [B] Names used exactly: Space Force, The Phoenix, Nova Galactica, Delta Centauri, Station X, outer worlds, Galactic Cruiser Series 3. — grep of game text (all present)

## Finished-game criteria
- [x] Title → ending playable for each of the four roles with zero console errors. — AP on the built file (served statically) and on `file://` in headless Edge; plus one real-time, real-key session (no stepping): the clock runs at 60 ticks/s, real keys go title → New Game, holding D walks, E opens and closes dialogue
- [x] Both endings reachable (Silence the Lattice; Share the Sky with 3 Choir Fragments). — AP
- [x] All 500 worlds generate, are pairwise distinct, and none can softlock any role with its partner. — N (galaxy + planetgen `--galaxy`; gate invariant at robot level 1)
- [x] Authored maps have no dead ends (Earth, Phoenix, Nova arrival/suited/alarm/hub, Station X, ship, finale gates in order; only optional Hangar Nine NPCs are locked until the departure). — T (pathfinding to every interactable)
- [x] Save, reload, Continue → same place and state (ship, mid-mission planet, finale core, Station X, Nova hub, and from `file://`). — T
- [x] Runs offline from the single `dist/index.html` (zero external requests). — T
- [x] Settings work: volumes (persisted), text speed and screen shake (honored by the engine), quality tiers (low: no bloom, 1024 shadows). — T + code
- [x] Audio runs in a real browser: every music, jingle, sfx, ambience and voice id played in a live AudioContext with zero errors. — T (not judged by ear)
- [x] Updated brief (copy in the project folder) answers all 13 open questions and logs every decision. — `Game Design Brief and Creative Handoff (Updated).docx`

## Known limits (honest notes)
- Audio was verified to run, not judged by ear; balance by ear is the next human task (jukebox at `/tools/audio/jukebox.html` in dev).
- Frame rate on this integrated GPU, Nova Galactica at 1280×720: Medium about 25–32 fps, Low about 50–85 fps (GPU-timed). Use Settings → Quality → Low for smooth play on integrated graphics. Discrete GPUs were not measured.
- Gamepad input is mapped but was not tested with real hardware.
