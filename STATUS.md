# SIGNALFALL — Status

Living file: decisions, done, verified, next. Updated by the integrator after every wave.

## Where things are
- Design: `docs/GDD.md`, `docs/STYLE.md`, `docs/DECISIONS.md` · Rules: `docs/ARCHITECTURE.md` · Done-ness: `docs/ACCEPTANCE.md`
- Contracts: `src/contracts/{art,audio,state,gameplay}.ts`
- Engine API: `src/engine/README.md` · Art: `src/art/ART_GUIDE.md`, `src/art/CATALOG_*.md` · Audio: `src/audio` (check: `npx tsx tools/audio/check.ts`, jukebox `/tools/audio/jukebox.html`)
- Run dev: `npm run dev` (port 5173) · Build: `npm run build` → `dist/index.html` (single offline file)

## Done
- 2026-11-12 Toolchain spike: three 0.170 + Vite 6 single-file build; verified WebGL2, sprite silhouette shadows, bloom, tilt-shift, offline single file.
- 2026-11-12 Design docs, contracts, acceptance checklist, decision log.
- 2026-11-12 **Wave 1** (6 agents, ~100 min): engine (fixed-step sim, HD-2D renderer, WorldScene, UI kit, coroutines, save, debug hook; demo verified in browser), audio (17 tracks, 8 jingles, 65 SFX, 12 ambiences, 7 voices; static checks pass — not yet heard by ear), art library + characters (paper doll: 13 outfits × 10 hair × 4 skins, 22 portraits) + robots (4 role robots + partner alts, 7 NPC bots, icons, logo) + environment (Earth, Phoenix, Nova Galactica, ship, Terran textures; 40 props; sky bodies). Integrator review of contact sheets: quality is premium-indie.
- 2026-11-12 Integrator engine extensions: `WorldScene.patchTiles/restoreTiles` (runtime walkability for gates), sky-body sprite fallback. Gate solvability check: every role + partner passes all 8 gate types at robot level 1 (storm fixed via Engineer Construct windbreak).

- 2026-11-12 **Wave 2 + 3a** (10 agents, ~74 min): game layer (`src/game`, README) + playable spine (title → newgame → earth → phoenix (final quality) → nova (suit, helmet, alarm at 18:00) → stationx (sit, briefing, Juno) → ship (first sleep 70→100) → galaxy stub → Halcyon stub → ship); autoplay passes for all 4 roles (35 checks each). Galaxy: 500 worlds, 90k checks pass (unique, connected, outer population = 100,000, gate invariant). Planet generation: all 500 worlds validate (softlock-free for every role+partner), median 11 ms. Combat + abilities + gate solutions (check OK: 11 enemies, 8 gates, 4 role pairs). Ship combat (balance tests pass). Events (90) + story beats (106), comms (34), shards (42), banter, hints, credits: 63k checks pass. Art: biomes ×10 (full texture/prop scheme), mission props, 11 enemies + crew variants + Warden, 7 ships, 23 fx, ability icons. Build: 1.28 MB single file.
- 2026-11-12 Integrator review in browser: Phoenix role select looks premium; issues logged → glow washes out (Phoenix robots, Nova windows, ship lights), tall walls hide characters (Nova, ship), ship-combat HUD too close to FTL's corner layout. Wave 3b assigned fixes.
- 2026-11-13 Session interrupted during Wave 3b launch (agents had only read docs); relaunched.

- 2026-11-13/14 Wave 3b ran through two 5-hour usage-limit pauses and several API timeouts/interruptions (the workflow restarts interrupted agents with the same brief; work on disk carries over). Finished: planet missions, ship interior + upgrades, shared UI. Failed after retries: nova, finale, prologue, art3 → relaunched as Wave 3c with a continuation note (prologue and art on Sonnet to save quota).

- 2026-11-14 Wave 3b finished: engine polish (see-through xray, crisp glow, gfx debug), space layer (500-world galaxy map, travel + events, original ship-combat HUD), plus planet/ship/UI. Wave 3c: finale + endings (three-act Cantor's Deep, Warden through the robot, both endings, network montage, Pip, credits) and final art done; nova and prologue kept dying on stream stalls (very long single responses) → relaunched as Wave 3d with a small-writes rule.
- 2026-11-14 **Integration pass A**: robot upgrades and crew stations live in combat; fled loot flag; beacon placement + ambient zones (all 500 worlds still validate); comms logging; PartyFollower formation (no occluding the player); playtime pauses; first-run 'medium' quality on integrated GPUs; galaxy Pause + jump-cost line; **`__game.autoplay.full(role, {ending})` plays New Game → credits → title for all 4 roles × both endings with zero errors** (22–28 jumps, Warden Ark included). All suites green.
- 2026-11-14 Integrator: finale ignores fled loot, save labels (Cantor's Deep, travel), Mastered Ration Synth +25% ration heal, dev warps for non-chapter scenes, FLOW.md + engine README updated.

- 2026-11-14 Wave 3d done: Nova/Station X (8 cutaway buildings, ~30 crew + 10 robots, alarm with searchlights, briefing with projector, Juno's entrance, Hangar Nine boarding, hub mode) and prologue (already complete from the earlier attempt).
- 2026-11-14 **Verified on the built single file** (`dist/index.html`, 2.23 MB, one inline script, zero external requests, served statically on :4173): `autoplay.full` passes for all 4 roles × both endings (22 jumps silence / 28 share; 4 relays; 3 lighthouses; 3 fragments for share; game_complete; zero errors/warnings). Save → reload → Continue restores scene, state and exact position (integrator fix). Visual review sheets of title, Earth ceremony, Phoenix, Nova (+alarm), briefing, ship, galaxy map, Halcyon, tuning, ship combat, finale core, Share ending, pause menu: all premium; glow crisp; no hidden player. All suites green.

- 2026-11-14 **Final verification (advisor's blocking list)**: real audio in a live AudioContext (all 114 ids, zero errors) and full runs with audio live; `runAll` + `full` ×8 rerun on the final build (zero errors; 0 fuel top-ups after the 2-cell relay change); Continue verified on a mid-mission generated planet (world 23), the finale core, Station X, Nova hub, ship; the real deliverable opened via `file://` in headless Edge (boot, full run, save/reload/Continue, zero console errors); authored maps pathfind to every interactable at each story stage (only optional Hangar Nine NPCs gated by design; finale gates unlock in order); helmet toggles in all 8 Nova buildings; settings verified (quality tiers, persistence; shake/text speed honored in code); Nova on the integrated GPU at 1280×720 (GPU-timed): Low 12–19 ms, Medium 31–41 ms; shadow-map size made no measurable difference, so 'medium' stays at its original preset.
- 2026-11-14 Docs: GDD + DECISIONS aligned with what shipped; ACCEPTANCE ticked with evidence; README written; **updated brief** `Game Design Brief and Creative Handoff (Updated).docx` (13 open questions answered with Status, Build status section, 31 decisions newest first, inventions marked Proposed; rendered and checked in Word).

- 2026-11-14 **Advisor's final five checks passed**: (1) medium vs high captures look the same; GPU-timed 1024 vs 2048 shadows showed no gain, so the medium preset was reverted to the original; (2) Continue after crossing an opened gate on world 23 keeps the gate open and the relay + shuttle reachable; (3) real-time, real-key session in headless Edge (no stepping) — clock, title → New Game, walking, dialogue; (4) Scout, Scientist and Military objectives count in play and `done` selects the done epilogue; (5) partner-timing interpretation and the Scout tracking split logged in DECISIONS and the updated brief.

## State
- **Done.** Play: open `dist/index.html`. Original brief on the Desktop untouched; the updated copy is in the project folder.

## Not verified (honest)
- Music and sound were never judged by ear (they run; balance them by listening: `npm run dev` → `/tools/audio/jukebox.html`).
- Gamepad with real hardware; 60 fps on a discrete GPU (expected, not measured).

## Next
- Final verification on the built single file: autoplay.full for all roles and endings, screenshots of every major scene, performance check, then publish and write the updated brief.

## Known observations
- Fuel economy is tight: the full autoplay had to top up fuel 2–3 times per run over 22–28 jumps. Balance pass needed (more fuel from relays/caches/shops).
- Performance: integrated GPU ~30 fps in Nova at 1080p 'high'; 'medium' is the first-run default there.
- Wave 3b original plan (9 agents): engine polish (see-through occlusion, glow retune, requests, perf), planet missions (Halcyon tutorial, lighthouses, tuning mini-game, reboot defense), space layer (galaxy map, travel + events, ship-combat HUD redesign), ship interior + upgrades, prologue (Earth ceremony, family, takeoff), Nova/Station X full + hub mode, finale + endings + credits, shared UI (pause menu, shop), final art (Biscuit, Delta Centauri, Choir lattice, ceremony/Station X props).

## Next
- Wave 3b: full scenes on the spine (prologue, Nova Galactica + Station X, ship + upgrades, galaxy map, planet missions + Halcyon + lighthouses, finale + endings, menus/HUD).
- Wave 4: integration + scripted playthroughs for all four roles on the built file. Wave 5: bug bash + polish. Final: build, 500-world test, updated brief.

## Known risks
- Audio unheard by a human: needs a listening pass (MUSIC_TRIM in `src/audio/graph.ts`).
- Integration across many agents → contracts + disjoint folders + debug hook + scripted playthroughs.
