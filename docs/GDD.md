# SIGNALFALL — Game Design Document

> Source of truth for every agent. Built on Prox's brief ("Game Design Brief and Creative Handoff", 2026-11-12).
> Labels: **Decided** (from Prox's brief — build on it), **Decision** (made by the creative lead under the brief's authority, logged in `docs/DECISIONS.md`), **Proposed** (our invention, not yet confirmed by Prox).
> Working title **SIGNALFALL** is Proposed.

## 1. Logline and pillars

A freshly graduated Space Force specialist and the robot they just named set out on humanity's next colonization tour — until every outer world goes silent. Restore the signal world by world, and find out who, or what, is asking humanity to be quiet.

Pillars:
1. **Your role, your robot, your run.** The role picked on The Phoenix changes how every obstacle, fight and conversation plays.
2. **The ship is home.** The Galactic Cruiser Series 3 is the safe place: sleep, heal, repair, upgrade, choose the next world.
3. **500 worlds, each with a story.** Procedural worlds built from authored parts: biome, people, conflict, storyline, the skills they ask for.
4. **Listening is a superpower.** Communication is the theme. Hushed robots can be rescued instead of scrapped, and the best ending is reached by listening.

## 2. Structure and phases (Decision)

| Phase | Name | Content | Ends when |
|---|---|---|---|
| Prologue | Earth | Space Force Academy graduation, goodbye to family, told the plan (Phoenix → Nova Galactica → Delta Centauri) | Player boards The Phoenix |
| 1 | Under Orders | The Phoenix (role pick, robot naming) → Nova Galactica (suit, free roam, alarm) → Station X (twist, partner) → Galactic Cruiser overnight trip → **Halcyon**, the closest world (assigned) | Halcyon's relay is restored; Command grants Free Navigation |
| 2 | Free Navigation | Choose any reachable world of 500. Restore relays, rescue robots, upgrade. Restore **3 of the 5 Lighthouse worlds** to triangulate the source of the Hush | Source triangulated |
| 3 | The Source | The jump into **The Quiet**, the final world **Cantor's Deep** | Ending + credits |

- During Phase 1 the galaxy map shows all 500 worlds, but Command has locked the jump drive to the assigned world. Selecting another world plays a short Command-lock line from the ship computer. There is no way to go somewhere you were not sent in Phase 1.
- Critical path is about 6 missions (Halcyon, 3 Lighthouses, finale) plus travel; optional worlds are endless.

## 3. Story

### 3.1 Opening sequence (Decided, staged by us)
1. **Earth — Cape Meridian, Space Force Academy.** Name entry and appearance. Short graduation (Admiral Yusuf Kade's speech, your name is called, you salute). Walk the courtyard. Goodbye to family by the shuttle field: Mom (Dana), Dad (Teo), younger sibling **Pip** and the family dog **Biscuit**. Pip gives you one half of a pair of old handheld radios: "Call me when you get there." Afterward an officer tells the plan: fly The Phoenix to the moon base Nova Galactica, then board the intergalactic ship Delta Centauri for your first colonization tour.
2. **The Phoenix (shuttle leaving Earth).** Robotics lead **Dr. Imani Castell** explains the four roles in the cargo bay. Four robots stand on charging pads; Earth shrinks in the viewport behind them. You pick a role (bouncing cursor, lit pad and nameplate, confirm card with Robot / Ability / Tradeoff / Objective, "Lock in this role?"). You name the robot. A skill brief pops up. Seconds later the pilot calls the landing at Nova Galactica.
3. **Nova Galactica (moon base).** Step off the ship; Quartermaster **Bram Okafor** issues your space suit (sprite changes to suited, helmet on). The base is busy: crews in different suits, robots of many forms. Buildings with atmosphere slide your helmet back when you enter. Your robot stays beside you. A base clock runs; at **18:00 base time** an alarm orders you to Station X. You can keep roaming after the alarm; the story waits for you.
4. **Station X.** Outlying building ringed by barbed wire and watchtowers. You are told to sit; **Colonel Ruth Adebayo-Strand** briefs you: the Delta Centauri tour is off; all communication with the outer worlds is lost; about **100,000 citizens and robots** live and work there; only random comm fragments get through, cutting in and out (played as audio static with broken text). The outer worlds range from fully terraformed planets to robot-only terraforming sites: Earth-like, water, ice, magma, gas giants. First mission: help restore comms on the closest world, **Halcyon**. You get a partner — **Juno Reyes** and their robot — but first you must get to your ship.
5. **The first night.** Board the Galactic Cruiser Series 3 in the hangar. Meet the ship computer **CORA**. Health has been 70% all game; sleeping in your bunk during the overnight trip restores it to 100%. Wake up in orbit over Halcyon.

### 3.2 The Hush (Proposed)
- The outages are called **the Hush**. Comms don't just fail: robots on affected worlds have stopped transmitting and act erratically. These are **hushed** robots: their comm firmware was overwritten. They attack intruders, but they are not evil. Defeated hushed robots power down and can be **Rebooted** (rescued; they join your ship's crew) or **Salvaged** (components).
- The truth: decades ago the first robot survey machines, the **Seeders**, reached the outer worlds before any human. In the gas giant Cantor's Deep they found the first alien life ever discovered: **the Choir**, a living lattice that speaks in radio. When the colonies switched on, human comm traffic drowned the Choir out and it began to die. The Seeders, built to protect life, raised a jamming lattice — the Hush — and quieted every robot they could reach.
- **Choir Fragments** (crystal formations that hum) appear on some worlds. Scanning them reveals the Choir's voice, a piece at a time.

### 3.3 Endings (Proposed)
At the core of Cantor's Deep, the Seeder mind **the Warden** speaks through your robot. Choose:
- **Silence the Lattice** (always available): destroy the jammer core. Comms return everywhere; the Choir falls silent forever. Bittersweet.
- **Share the Sky** (needs **3 Choir Fragments**): your robot translates a shared band. Humans and the Choir both keep their voice. Best ending.
Both endings close on the restored network carrying a message from Pip on the old handheld radio, then credits. Your role's personal objective adds an epilogue line.

### 3.4 Cast (Proposed names; the brief only fixes places and ships)
| Character | Where | Notes |
|---|---|---|
| Player | everywhere | Name chosen; addressed as "Specialist {name}". No gendered text about the player. |
| Robot | everywhere | Named by player. Suggested defaults: Rivet (Engineer), Swift (Scout), Petri (Scientist), Bastion (Military). |
| Dana, Teo, Pip, Biscuit | Earth | Family. Pip's radio is the emotional through-line. |
| Admiral Yusuf Kade | Earth | Academy commandant, warm and formal. |
| Lt. Ana "Ace" Moreno | The Phoenix | Pilot, quick banter. |
| Dr. Imani Castell | The Phoenix | Robotics Corps lead; gives you the robot; mentor energy. |
| Bram Okafor | Nova Galactica | Quartermaster; issues the suit. |
| Wren Vale | Nova Galactica | Comms officer; hears the first broken fragments (foreshadowing). |
| Chef Lin, Dr. Hiro Sato, "Gizmo" Haddad | Nova Galactica | Mess hall, hydroponics, robotics workshop. |
| Col. Ruth Adebayo-Strand | Station X | Stern, fair. Gives orders and later Free Navigation. |
| Juno Reyes | partner | Warm, reckless, funny. Role complements yours (see 4.4). Robot names: Patch (Engineer), Zip (Scout), Beaker (Scientist), Brick (Military). |
| CORA | ship | Cruiser Operations & Routing Assistant; dry humor. |
| Mayor Ottilie Brandt, Tamsin | Halcyon | Colony leader and a kid who saw the robots "go quiet". |
| The Warden | Cantor's Deep | Seeder mind; speaks in fragments. |

## 4. Roles, skills and robots

### 4.1 Skill split (Decision)
The **player** carries the role's field skills (personal actions). The **robot** carries heavy capabilities (flight, weather, demolition, construction) and a universal **Ask** (problem solving): press the Ask key and the robot gives a context hint about the current objective or nearest obstacle.

| Skill pool item (Prox) | Who has it |
|---|---|
| Problem solving | Every robot (Ask) |
| Offensive capabilities | Military player (stronger Multi-Tool), Military robot (Cannon); every player has a basic Multi-Tool |
| Defensive capabilities | Military robot (Shield Bubble), Engineer player (Barricade) |
| Beyond-line-of-sight recon | Scout robot (Recon flight), Scout player (Pulse Scan) |
| Biolab work | Scientist player (Analyze, Synthesize) |
| Weather modification | Scientist robot |
| Food creation | Scientist robot (Ration Synth) |
| Experimentation | Scientist player and robot (Experiment) |
| Building and planning | Engineer robot (Construct), Engineer player (Patch, hacking) |
| Tracking | Scout player (trails to objectives) |
| Security and demolition | Military player (Breach Charge, disarm), Military robot (Demolish) |

### 4.2 Player kits (Decision)
Every player: move, dash (short, brief invulnerability), **Multi-Tool** (pulse bolt, heat meter: overheats after rapid fire), interact, Ask robot.
| Role | Passive | Skill A | Skill B | Objective (personal questline) |
|---|---|---|---|---|
| Engineer | Hack doors and terminals; Reboot robots instantly | **Patch**: repair machinery / restore power | **Barricade**: deploy temporary cover | **Rebuild the Lattice**: restore 6 relays to full strength → epilogue: you design the Long Array |
| Scout | +15% move speed; sees **tracks** to hidden things | **Pulse Scan**: reveal secrets and enemies nearby | **Cloak**: 3 s unseen | **Find Pathfinder-1**: track the lost first survey team (clues on 4 worlds) |
| Scientist | Hazard drain −50%; Analyze reveals weak points (+25% damage) | **Analyze**: scan enemies, samples, fragments | **Synthesize**: craft Rations/Medkits from goods | **Understand the Hush**: scan 5 Choir Fragments / Hush samples |
| Military Contractor | Multi-Tool +25% damage; disarm traps | **Overcharge**: heavy blast | **Breach Charge**: explosive that opens rubble/walls and hurts enemies | **Secure the Frontier**: protect 5 colonies (clear threats) |

### 4.3 Robots (designs Proposed by Prox, kept; abilities and tradeoffs Decision)
Robots gain XP and level up (max 10). Abilities unlock at levels 1, 1, 3, 6; passive at 1. Energy fuels abilities; Integrity is the robot's health.
| Robot | Look | Abilities | Tradeoffs |
|---|---|---|---|
| Engineer | Orange boxy bot on treads, wrench arm | Construct (bridge, pontoon, platform or windbreak at build sites, costs scrap) · Repair (machines; patches partner's robot) · Lv3 Turret · Lv6 Fortify (shield wall) · Passive Heavy Lift | Slowest; ground-only (cannot cross gaps or liquid until it builds); building costs scrap; weak attack |
| Scout | Violet winged jet, twin thrusters — **flies** | Tether (flies over a gap/water and anchors a line the player zips across) · Recon (flies ahead beyond line of sight, reveals map and enemies) · Lv3 Dart Strike · Lv6 Decoy · Passive Mark | Most fragile; flight battery drains, must land to recharge; carries nothing heavy; cannot change terrain |
| Scientist | White and cyan hovering drone, large scanner lens | Weather (context: cool lava to rock, freeze water to ice bridge, calm storms, rain out fires) · Ration Synth (makes food that heals) · Experiment (bio-foam bridge, catalyst that dissolves rubble, bio-battery for dead machinery) · Lv3 Stasis Field · Lv6 Bloom (healing field) · Passive Analyze | No weapon (stun only); hovers low only (crosses shallow liquid, not gaps); shuts down briefly in electrical storms |
| Military | Olive armored mech, shoulder cannon | Cannon (heavy shot) · Demolish (blast rubble, walls, topple pylons into bridges) · Lv3 Shield Bubble · Lv6 Barrage · Passive Intimidate (weak enemies hesitate) | Heavy and slow; loud (wakes enemies, no stealth); high energy cost and overheat; breaks thin ice and weak bridges |

Flight (Decision): only the Scout robot flies. The Scientist drone keeps its low hover from the mockup but cannot cross gaps.

### 4.4 Partner (Decision)
AI-controlled. Assigned at Station X. Always a different, complementary role: Engineer ↔ Scout, Scientist ↔ Military. Juno and their robot follow you on missions, fight, banter, and provide **Partner Assist**: their robot's terrain ability on a cooldown (about 45 s). Drop-in co-op is Proposed for later, not built.

### 4.5 One robot or many (Decision)
One companion robot that grows (levels, components, upgrades). Rebooted hushed robots join the **ship's crew** and staff ship systems for bonuses. A collection loop without diluting the bond.

## 5. Core systems

### 5.1 Health (Decided + Decision)
- Player health starts at **70%** and stays there until the first night aboard ship, which restores **100%**.
- On missions health drops from enemy hits, hazards (heat, cold, toxic, radiation) without the right suit mod, and explosions.
- Field healing is limited: Rations (+15) and Medkits (+35). Sleeping on the ship is the only full restore. The ship is one of the only places to recover health.
- At 0 health on a mission your robot drags you back to the ship: you lose unbanked loot from that mission and your robot loses Integrity. No game over on planets.
- The robot has **Integrity** (0–100) and **Energy**. Integrity is restored only in the ship's **Robot Healing Bay** using goods from planets. At 0 Integrity the robot enters standby: it still follows you and its combat abilities are offline, but it can still help open gates (no one can get stuck).

### 5.2 The ship: Galactic Cruiser Series 3 (Decided + Decision)
A walkable cutaway ship. Rooms: **Bridge** (galaxy map), **Quarters** (bunk: sleep → next day, health 100%, save), **Robot Healing Bay** (stores planet goods; repair/upgrade robot components), **Fabricator** (ship modification and suit mods, done "with the robot's help": the robot animates working), **Comms** (messages, decoded fragments, network status), **Engines**, **Shields**, **Weapons**, **Cargo**. Juno, their robot and rescued crew robots wander and staff rooms.

FTL carry-over (Decision): all four, adapted and restyled:
- **Beacon-to-beacon star map**: worlds connect by jump lanes; each jump costs 1 fuel; an event may wait at the arrival point.
- **Room-by-room ship systems**: reactor power split between Shields, Engines, Weapons, Sensors, Bay; systems are rooms that can be damaged and repaired by crew standing in them.
- **Real-time-with-pause ship combat**: charge weapons, target enemy systems, shields absorb volleys, engines give evasion, crew repair. Win for scrap/fuel/components/crew; flee once engines charge.
- **Fuel and scrap economy**.
- No permadeath: autosave at every arrival; losing a ship fight reloads the last autosave.

### 5.3 Galaxy and the 500 worlds (Decided + Decision)
- Galaxy **The Outer Reach**: 500 worlds in 5 sectors outward from Nova Galactica: Near Reach, Lantern Belt, Driftlands, Far Shoals, The Quiet.
- Fixed galaxy seed: every player gets the same 500 worlds, so each one is a real place. Handmade key worlds sit at fixed indices: Nova Galactica (0, revisitable hub with shop), Halcyon (1), Lighthouses (5), Cantor's Deep (499).
- Each world: name, biome, gravity, atmosphere, temperature, population (from robot-only to a few thousand colonists), colony type, conflict, storyline, gate set (skills it asks for), loot table, difficulty by sector, relay state, and optional Choir Fragment, rescue targets and role-objective clues.
- **Biomes (10)**: Terran, Ocean, Ice, Magma, Gas Giant (floating platforms), Desert, Jungle, Barren (robot outposts), Toxic swamp, Crystal.
- Worlds start **dark** (details unknown) until scanned (Sensors range or a restored neighbor).
- Population (Decision): **100,000 total** across the outer worlds, citizens and robots combined.

### 5.4 Planet missions (Decision)
- Landing zone → regions separated by **gates** → the relay. Side regions hold caches, colonists, Choir Fragments, hushed nests.
- **Gate types** and who solves them (own kit or Partner Assist). Every gate has at least one solution in {Engineer, Scout} and one in {Scientist, Military}, so every role/partner pair can always pass:

| Gate | Engineer | Scout | Scientist | Military |
|---|---|---|---|---|
| Chasm | Construct bridge | Tether | Experiment bio-foam | Topple pylon |
| Deep water | Construct pontoon | Tether | Freeze (Weather) | — |
| Rubble wall | Dismantle (slow) | Vent route | Catalyst (Experiment) | Demolish / Breach |
| Locked door | Hack | Track keycard | — | Breach |
| Hazard floor (lava/acid) | Construct platform | — | Weather cool/neutralize | — |
| Dark zone | — | Recon | Scanner light | — |
| Power offline | Patch | — | Bio-battery (Experiment) | — |
| Storm front | Construct windbreak | — | Weather calm | Shield Bubble (Lv3) |

- The machine-readable version of this table is `GATE_SOLUTIONS` in `src/contracts/gameplay.ts`. **Partner Assist** applies the partner role's solution. Invariant (tested): at robot level 1, every role together with its partner can pass every gate.
- Restoring a relay: interact → **Signal Tuning** mini-game (match a waveform by turning two dials; role perks: Engineer auto-lock assist, Scientist clearer target, Scout wider tolerance, Military more time) → **Reboot Defense** (hushed robots converge for about 45 s while the relay boots; on hard worlds a passive player can take up to twice as long, bounded) → the comms come back: a clear transmission plays (story beat), the world's status turns Restored, and the colony opens trade.
- Rewards for a restored relay: scrap, **2 fuel cells** (the colony tops off your tanks), components by difficulty.
- Rewards: scrap, fuel, components, goods, robot XP, rescued crew, story.

### 5.5 Field combat (Decision)
Real-time top-down action. Multi-Tool bolts aim in your facing direction, or at the mouse. Dash has invulnerability frames. Robot fights automatically per its kit; abilities are on keys 1–4. Juno fights alongside. Enemies telegraph attacks (wind-up flash). Hushed enemy types: Crawler (melee), Drone (ranged, flying), Sentinel (turret), Brute (heavy mech), Seeder Warden-node (late game). Wildlife on some worlds (territorial, can be avoided). Defeated hushed robots: **Reboot** (rescue to crew) or **Salvage** (components); the prompts appear once no hostile is still fighting. Construct costs 3 scrap (2 when Mastered) but never blocks progress: with too little scrap the robot builds from salvage. The Scientist robot casts Ration Synth by itself out of combat. Partner Assist uses the partner robot at your robot's level.

### 5.6 Economy (Decision)
- **Scrap**: currency and build material. **Fuel**: 1 per jump.
- **Components**: Servo, Capacitor, Alloy Plate, Optic Lens, Coolant Cell, Logic Core, Antenna Array, Biogel, Quantum Coil (rare).
- **Goods**: Rations, Medkits, Samples, Data Shards.
- Sources: missions, caches, events, salvage, trade at restored colonies and Nova Galactica.

### 5.7 Upgrades
- **Robot (Healing Bay)**: repair Integrity (Biogel, Alloy Plate); Chassis (+Integrity), Power Cell (+Energy), two upgrade tiers per ability (components).
- **Ship (Fabricator)**: system levels (scrap), reactor, hull plating, weapons.
- **Suit (Fabricator)**: Thermal Lining (heat), Insulation (cold), Rebreather (toxic), Rad Shield (radiation), Armor Weave (−20% damage), paint colors (cosmetic). The suit's look changes with paint.

### 5.8 Time (Decision)
- Nova Galactica runs a base clock. It starts at 14:00 and advances one game minute per real second of free roam. The alarm sounds at **18:00** — about 4 minutes in. The alarm is an in-game clock, not a real-time timer; the player can roam as long as they want afterward.
- After that: a day counter. Each jump takes hours; sleeping advances to the next morning.

## 6. Presentation
See `docs/STYLE.md` for art, audio and writing direction. Summary: HD-2D look — full-color modern pixel art (16 px = 1 world unit), tilted three-quarter perspective camera, real cast shadows (long, falling back-right), bloom, depth blur at the top and bottom of the frame, crafted lighting per area. Flat pixel sprites for characters and robots; pixel-textured 3D blocks for the world. Pixel UI. Procedural chip-and-synth music with modern effects.

## 7. Controls (Decision)
Keyboard: WASD/arrows move · E/Space/Z interact and confirm · Esc/X cancel · Tab or Esc pause menu · Shift dash · J or left mouse fire · 1–4 robot abilities · Q and F player skills · R Partner Assist · H Ask robot · M map. Gamepad: standard layout. Mouse works in every menu, in the galaxy map and in ship combat.

## 8. Save
Autosave on scene changes, at every jump arrival and after each mission. Three manual slots (bunk or pause menu, not during combat). Continue loads the newest save.
