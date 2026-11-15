# SIGNALFALL — Engagements (turn-based robot battles)

Prox's direction (2026-11-14): battles play like the monster-collecting RPGs that inspired the brief — a battle screen pops up,
turn-based sequences, different moves for every robot. Robots get stronger and stranger the farther out you go; without
building up your squad you cannot get past some planets. If your squad (or your own health) hits zero, you are carried back
to the ship and wake up in your bunk. Ship-to-ship fights stay FTL-style; boarders trigger a turn-based engagement aboard.

**Originality rule (hard):** mechanics are inspired by the genre; the presentation, layout and vocabulary are our own.
Never use the genre's own trademarked names or its signature words (the list is `BANNED_TERMS` in
`src/contracts/battle.ts`). A test (`tests/battle/originality.test.ts`) blocks them in `src/`.

## Vocabulary
| Ours | Meaning |
|---|---|
| Engagement | a battle |
| Integrity | hit points; at 0 a robot is **powered down** |
| Energy | the move resource |
| Squad | your active team: your named robot (always the lead) + up to 2 rescued robots |
| Reboot | rescue a weakened hushed robot so it joins your crew (uses 1 Logic Core) |
| Salvage | strip a defeated robot for components instead |
| Command | your role's own action in an engagement |
| Overload! / Dampened. / No effect. | type effectiveness ×2 / ×0.5 / ×0 |
| Direct hit! | critical hit |
| Withdraw | leave an engagement (not from Guardians) |
| Signal Index | the catalog of every robot species seen and rebooted |
| Routine Chip | teaches a move; pressed from salvage at the Fabricator |
| Guardian / Lighthouse Guardian / the Warden | boss robots |
| Signal lost | your squad (or you) went down: CORA brings you home; you wake in your bunk |

## Presentation (our own composition)
- **Side-on standoff**, not a diagonal front/back layout: your active robot on the left facing right, the enemy on the right
  facing left (mirrored right-facing sprite), both standing on a horizon strip of the current place (biome ground + sky, the
  ship interior for boarding). The backdrop is drawn at 3× pixel scale. Each robot gets its own whole-number scale, picked
  from its sprite so it stands about 27% of the screen height; Guardians, Lighthouse Guardians and the Warden are drawn
  larger (`src/ui/battle/scale.ts`). Reserve squad shown as small chips top-left; enemy name,
  level, types and integrity top-right.
- Bottom: a **command bar** — `Moves · Command · Items · Swap · Withdraw` — and a one-line text strip above it.
  Moves open as cards: name, type chip, power, energy cost. **Keys:** arrows move the cursor, Enter / E / Space / Z
  confirm, Esc / X (or right click) go back, **1–4** pick a move straight away (they also open Moves from the bar).
  The mouse and gamepad work the same way. A greyed entry says why it cannot be used. **Withdraw is hidden** (not just
  greyed) when the engagement does not allow it: Guardians, the Warden, boarding.
- Entry: the world freezes, a scanline sweep and signal-static wipe slide the engagement in. Exit: reverse wipe.
- Move animations by type: kinetic impact/shake, thermal burst/embers, cryo shards/frost, ion arcs, signal waves/glitch.

## Rules
- **Turn order:** priority, then Speed (ties seeded). Choosing Command, an item or Swap uses the robot's turn.
- **Damage:** `((2·L/5+2) · Power · A/D) / 50 + 2`, × type (2 / 0.5 / 0), × 1.25 same-type bonus, × 1.5 Direct hit (≈6%),
  × random 0.85–1.0 (seeded). Physical moves use Attack/Defense; tech moves use Tech/Shielding.
- **Stats:** Integrity, Attack, Defense, Tech, Shielding, Speed. `stat = ⌊(2·base+quirk)·L/100⌋+5`;
  `integrity = ⌊2·base·L/100⌋ + L + 10`. Stat stages −6…+6 (×(2+n)/2 or 2/(2−n)).
- **Energy:** each move costs energy; +15% of max regenerates each turn; every robot always has a 0-cost basic move.
  Energy refills after each engagement. **Integrity persists** between engagements (repair kits, the Robot Bay, sleep).
- **Statuses** (one at a time): Overheat (−1/12 integrity per turn, Attack −25%), Frozen (50% lose turn, 30% thaw per
  turn; thermal hits thaw), Shorted (Speed −50%, 25% lose turn), Jammed (no status moves for 3 turns), Corroded
  (Defense −1 stage each turn, to −3).
- **Types** (each strong vs 2, weak vs 2): Thermal ▶ Cryo, Kinetic · Cryo ▶ Ion, Signal · Kinetic ▶ Signal, Cryo ·
  Ion ▶ Kinetic, Thermal · Signal ▶ Ion, Thermal. Reverse direction ×0.5. Traits may grant immunity (×0).
- **Levels 1–50** for every robot. Your named robot keeps its field abilities at 1/3/6 (gates are unchanged).
- **Squad & swapping:** lead + up to 2 rescued robots; swapping uses the turn; when one powers down you choose the next.
  XP goes to robots that fought (shared), a smaller share to the bench.
- **Reboot:** target ≤ 35% integrity; 1 Logic Core per try; chance from species reboot rate × missing integrity ×
  status bonus (Frozen/Shorted ×1.5) × Engineer bonus. Success: the robot joins your crew restored (its colors return).
- **Command (once every 3 turns, uses the turn):** Engineer *Field Repair* (heal 35%); Scout *Scan* (reveal moves and
  weakness, squad accuracy +1); Scientist *Expose* (enemy Shielding −2, reveals weakness); Military *Overcharge* (next
  attack ×1.6 and ignores shields).
- **Partner Assist:** once per engagement Juno's robot fires its signature move for free.
- **Items:** Biogel = repair kit (40%), Coolant (cure Overheat), Reset Chip (cure Shorted/Jammed), Capacitor (50% energy),
  Logic Core (reboot attempt). Using one takes the turn.
- **Signal lost:** the whole squad powered down, your own health reaches 0 from planet hazards, boarders overran the ship,
  or the Warden's shell held → a "SIGNAL LOST" static card, CORA's line, the night passes, and you **wake in your bunk**
  (health 100%). Robots return at the free floor (at least 50% integrity, status cleared, energy full) and you lose 10% of
  your scrap. The relay stays unrestored (retry on a later landing). Items, XP and the Signal Index are kept.
  The Robot Bay repairs the rest with goods (Decided: healing bay uses planet goods). The code is `src/game/signal.ts`.

## Robots
- **Companions (the 4 starters)** keep their designs and identities; tradeoffs become stats and kits:
  Engineer (Kinetic/Ion: tough, slow; Wrench Strike, Weld Arc, Build Barrier, Overclock, Rivet Barrage…),
  Scout (Ion/Kinetic: fastest, fragile; Dive Strike, Recon Mark, Afterburn, Chaff Cloud, Ion Lance…),
  Scientist (Cryo/Thermal: weak raw damage, best status/support; Freeze Ray, Heat Wave, Repair Spores, Stasis Field,
  Acid Mist…), Military (Kinetic/Thermal: hardest hitting, slow, energy-hungry; Cannon Blast, Shield Wall, Barrage,
  Lock-On, Demolition Charge…). About 12 moves each, learned 1–50; keep 4.
- **Base forms (sector 0):** crawler, drone, sentinel, brute, swarmling (hushed, rebootable); grazer, stalker, glider
  (wildlife, not rebootable); seeder (late, rebootable); raider robots (crews of human scavengers, not rebootable).
- **Mutations — hundreds of species.** The farther from home, the longer robots have adapted alone. A seeded generator
  combines a base chassis with mutation lines (Thermal vents, Cryo shell, Ion coils, Kinetic plating, Signal crystal,
  Corrosive, Aquatic, Aerial…) and tiers 1–4 by sector (sector 0: base forms only; The Quiet: Choir-touched tier 4).
  Each mutation shifts types and stats, adds a trait and a signature move, and changes the look (palette + part overlays).
  Every species has an Index number, a unique name and a lore line. Target: 250+ species, all placed on some world.
- **Guardians:** every relay is guarded (level = top of the world's band + 2; no Withdraw). Before a relay Guardian the
  relay's carrier wave recharges the whole squad (integrity and energy). A Guardian's core hits harder and takes less
  against robots more than 2 levels under it.
- **Five Lighthouse Guardians** (a hushed escort at level −2, then the boss; each has its own kit and a scripted pattern:
  a charged move every 3rd action, where the charge turn is the warning, and a one-time guard move when low):
  Morrowlamp (Mireth, 16), Stillbell (Kessler's Drift, 18), Cinderwake (Pyre, 24), Briarlight (Verdance, 26),
  Ashglass (Ashfall, 32).
- **The Warden** (level 50, Cantor's Deep): three phases fought in order — Lattice (45), Unfolded (47), Heart (50). Each
  phase change gets a line and a big stage beat. Squads about 10 levels short are crushed. **Retry crack:** the squad is
  fully recharged before every try, and each failed try cracks the Warden's shell: −10% integrity per failed try, at most
  −30%. A loss is a Signal lost; descend again after training.
- **434 species**, numbered in the Signal Index: 16 base forms (4 companions, 6 hushed, 3 wildlife, 3 raider robots),
  the generated mutants (9 chassis × 12 mutation lines × tiers 1–4), the Guardians and the Warden, and alien boarders.
  Tier by sector: sector 0 base forms only, Lantern Belt tier 1, Driftlands 1–2, Far Shoals 2–3, The Quiet 3–4
  (Choir-touched only there). Hushed reboot rates fall by tier. Wildlife and alien boarders can never be rebooted.

## Gating (and the floor)
- Level bands by sector: Near Reach 2–9 (Halcyon 2–5, Guardian 6) · Lantern Belt 8–17 · Driftlands 15–26 ·
  Far Shoals 24–36 · The Quiet 34–48 · the Warden 50. Lighthouses: Mireth 16, Kessler's Drift 18, Pyre 24,
  Verdance 26, Ashfall 32.
- **Threat tags** (galaxy map, `src/scenes/galaxy/threat.ts`): each world shows its band, its Guardian's level and its
  Lighthouse level next to your squad's level (the average of the lead and your squad). **COMFORTABLE** = at or above the
  top of the band; **RISKY** = within 2 levels under the bottom; **DEADLY** = further under. A Guardian is judged on its
  own: comfortable at its level or above, risky up to 3 under, deadly 4 or more under.
- **Never a dead state:** you can Withdraw from non-Guardian engagements; losing sends you to your bunk; the ship has a
  repeatable **Training Sim** (Robot Bay) against simulated robots near your level for modest XP; Halcyon is winnable by
  every starter at level 1 using only Halcyon's encounters (Phase 1 locks navigation).

## On the map (field abilities and first strikes)
Enemy robots stand on planets as visible **units** (the robot you see is the robot you fight; packs of one spawn group are
one engagement of 1–3). Touching a unit starts the engagement; after a Withdraw it ignores you for 8 s. Your ability
keys act on units instead of firing (`src/game/field.ts`, run by `src/scenes/planet/field.ts`); beside a gate the same key
still opens the gate:
- **Hold** (frozen in place for a few seconds, cannot start an engagement): Tether, Barricade, Demolish, Breach; area:
  Fortify, Stasis.
- **Lure** (walks off to a decoy for 8 s): Construct, Decoy.
- **Cloak** (unseen for 6 s, touching starts nothing): Cloak, Fog, Ward.
- **Scan** (species, level, types and weak points on the nameplate): Recon, Pulse Scan, Analyze.
- **First strike** (the engagement starts with the enemy lead dented 15%, or Shorted by Experiment, or Overheated by
  Overcharge): Turret, Dart, Cannon; Barrage hits every unit in 7 m.
- **Mend** (squad integrity between engagements, +12% to +25%): Repair, Patch, Bloom, Synthesize.
The pause menu and the HUD strip show each key's one-line text. The Multi-Tool no longer fires; Dash stays.

## The Robot Bay and the Training Sim
- **Repairs** (Robot Bay on the ship, for every robot, paid in planet goods): Biogel restores 40% of the robot's max
  integrity, Alloy Plate 20%, a Sample 10%; every repair also clears the status. The bay picks the fewest items for a
  full repair. **A night in the bunk repairs every robot** and refills energy.
- **Training Sim:** a repeatable engagement against one simulated robot a level or two under your squad (a hushed
  or wildlife base form that cannot hit your lead for extra damage). Withdraw is allowed, Reboot is not. XP is halved;
  it never causes Signal lost, and your items and the Signal Index are exactly as before.
- **Squad screen** (pause menu → Squad, also at the Robot Bay): the lead and 2 crew slots, everyone aboard, a full robot
  card; set, clear or reorder slots, rename, inspect moves and traits.
- **Signal Index screen** (pause menu → Index): every species by number. Seen entries show sprite, name, types and lore;
  rebooted ones are marked; unseen ones are "???" silhouettes. Filters: sector, type, progress.

## Routine Chips (Fabricator)
A chip teaches one move. Pressed from salvage and scrap (`src/systems/chips`):
| Tier | Move power | Robot level needed | Cost |
|---|---|---|---|
| 1 | under 55 (and status moves) | 5 | 20 scrap + 1 type component |
| 2 | 55–69 | 12 | 35 scrap + 2 type components |
| 3 | 70 and up | 22 | 60 scrap + 2 type components + 1 Logic Core |
Type components: Kinetic Servo, Thermal Coolant Cell, Cryo Optic Lens, Ion Capacitor, Signal Antenna Array.
A robot can learn a chip when the move's type is one of its species' types, or when the chip is a universal utility
routine (Reinforce, Smoke Screen, Weak Point). With 4 moves known you choose one to overwrite; a robot always keeps one
0-cost move. Chips are never signature moves or basics.

## Boarding
- Only boarding-capable enemies breach: raider corvettes and gunships (raider crews) and Seeder sentinels (hushed
  machines). Drones, pickets and the Warden Ark never board.
- **Window:** shields at 0 layers for 2.5 s (after the first 10 s of a fight) opens a window; each window rolls 22%.
  A siren and a red "pods inbound" strip give a 3 s warning; if your shields come back in time the pods glance off
  (25 s cooldown).
- **Aboard:** the ship fight pauses and an engagement starts against 1 boarder (under level 8), 2 (to 19) or 3 (20+); the
  one in front runs 2 levels under the one behind. No Withdraw. Seeder boarders can be rebooted; raiders and alien
  boarders (hull mites, void lampreys…) cannot. Win → the fight resumes, plus salvage scrap. Lose → Signal lost.
- **Never twice in a row:** after a breach the shields must be up and 60 s must pass; at most 1 breach per fight in
  Near Reach and Lantern Belt, 2 later. Travel events can also bring alien boarders.

## Save model (v2)
- `state.robot` stays your named robot (the lead) and gains battle fields. Rescued robots are `state.ship.crew` entries
  that are full robot units (species, level, moves…) and can be put in the squad (`state.squad`, up to 2 crew uids).
- `state.index` records seen / rebooted species. Old v1 saves migrate (old crew become units of their base species).
