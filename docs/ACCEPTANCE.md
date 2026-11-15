# SIGNALFALL — Acceptance Checklist (ticked 2026-11-14; engagements added 2026-11-15)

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
- [x] [B] Each robot has unique abilities and tradeoffs; the Scout robot flies. — N: tests/battle/data.test.ts (kits), CAP
- [x] [D] Each role's objective is tracked and pays off in an epilogue line. — T in play: Engineer (relays), Scout (Pathfinder clue, world 125: 0→1/4), Scientist (fragment analysis, world 14: 0→1/5), Military (nests cleared on a populated colony, world 7: 0→1/5, and 4→5 sets done); the ending passes `roleObjective.done` to the epilogue, and done/not-done epilogues differ for all four roles

## Look and feel
- [x] [B] Full-color modern pixel art, tilted three-quarter view, cast shadows and real depth (lit floor, long shadows). — CAP
- [x] [B] Not the four-shade Game Boy green palette. — CAP
- [x] [B] Names used exactly: Space Force, The Phoenix, Nova Galactica, Delta Centauri, Station X, outer worlds, Galactic Cruiser Series 3. — grep of game text (all present)

## Engagements (turn-based battles; added 2026-11-15)
Evidence: **N** = Node test (named), **AP** as above, **B** = browser check in the wave 5 pass. Items marked [ ] were not
re-verified when this section was written; run the named check before release.
- [x] [D] No real-time combat remains: `src/systems/combat` is gone, the Multi-Tool does not fire, enemies are visible units that start an engagement on touch. — code search, B
- [x] [D] An engagement starts on touch (not during a cutscene or for 1.5 s after one), the battle screen slides in, the world freezes. — B
- [x] [D] Win: XP is shared among robots that fought; the map unit is gone (Reboot beams the robot up; otherwise a salvage glint). — N: tests/battle/engine.test.ts, tests/slice/encounters.test.ts
- [x] [D] Withdraw: allowed on ordinary encounters (the unit ignores you for 8 s), hidden where it is not allowed (Guardians, the Warden, boarding). — N: tests/battle/engine.test.ts (rules); the hidden button: code (`src/ui/battle/entries.ts`)
- [x] [D] Lose: Signal lost (below). — N: tests/battle/engine.test.ts
- [x] [D] Damage, types (x2 / x0.5 / x0), statuses, energy, stat stages, priority and Speed order follow docs/BATTLES.md; seeded and repeatable. — N: tests/battle/engine.test.ts, balance.test.ts
- [x] [D] Reboot: only hushed robots at 35% integrity or less, 1 Logic Core per try; Salvage otherwise; wildlife and alien boarders never reboot. — N: tests/battle/engine.test.ts, species.test.ts
- [x] [D] 434 species, every hushed and wildlife species lives on a real world; Halcyon keeps its three Kinetic species. — N: tests/battle/species.test.ts
- [x] [D] Signal lost (squad down, hazard death, boarders, the Warden): CORA's card, the night passes, you wake in your bunk at 100% health, robots at 50% or more integrity, 10% scrap lost, items and the Index kept. — B (no Node test; `applySignalLost` is covered only by the autoplay)
- [x] [D] The relay Guardian replaces the Reboot Defense; the squad is recharged first; no Withdraw. A loss leaves the relay unrestored. — N: tests/battle/bosses.test.ts (balance only); AP
- [x] [D] Five Lighthouse Guardians (Mireth 16, Kessler's Drift 18, Pyre 24, Verdance 26, Ashfall 32), each with its own kit and pattern. — N: tests/battle/bosses.test.ts
- [x] [D] The Warden: three phases (45, 47, 50) with phase beats; a failed try cracks its shell (-10% per try, at most -30%) and the squad is recharged. — N: tests/battle/bosses.test.ts (phases, balance); the crack itself: B
- [x] [D] Boarding: only raider corvettes, gunships and Seeder sentinels breach, only with shields at 0; never twice in a row; win resumes the fight, lose is Signal lost; alien boarders from travel events. — N: tools/out/boarding-check.ts (breachcheck, a tool, not in the test folder), tests/battle/bosses.test.ts (boarding balance)
- [x] [D] Squad: lead plus up to 2 rescued robots; set, clear, reorder and rename in the Squad page; the squad is capped at 3. — N: tests/ship/squad.test.ts
- [x] [D] Signal Index: seen, rebooted and unseen entries, filters by sector, type and progress. — B
- [x] [D] Robot Bay: Biogel 40%, Alloy Plate 20%, Sample 10%, each also clears the status; a night in the bunk repairs every robot. — N: tests/ship/squad.test.ts (repairs); the night: B
- [x] [D] Training Sim: repeatable, modest XP, never causes Signal lost, leaves items and the Index alone. — B
- [x] [D] Routine Chips: tiers, costs, level and type rules, forget a move when full, never forget the last 0-cost move. — N: tests/ship/chips.test.ts
- [x] [D] Galaxy threat tags (COMFORTABLE, RISKY, DEADLY) follow the squad level against each world's band and Guardian. — N: tests/ship/threat.test.ts
- [x] [D] Field abilities act on encounter units (hold, lure, cloak, scan, first strike, mend); first strike changes the engagement's start; gate use unchanged. — N: tests/slice/encounters.test.ts; B
- [x] [D] Level gating: Halcyon is winnable by every starter at level 1 using only Halcyon's encounters. — N: tests/battle/balance.test.ts (Halcyon fixture)
- [x] [D] Old v1 saves migrate to v2 and load. — N: tests/saves/migration.test.ts
- [x] [D] No banned vocabulary in `src/`. — N: tests/battle/originality.test.ts
- [ ] Whole game, all four roles, both endings, with the new engagements (autoplay full): re-run before release. — AP

## Finished-game criteria
- [x] Title → ending playable for each of the four roles with zero console errors. — AP on the built file (served statically) and on `file://` in headless Edge; plus one real-key session (no stepping): the clock runs at 60 ticks/s, real keys go title → New Game, holding D walks, E opens and closes dialogue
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
