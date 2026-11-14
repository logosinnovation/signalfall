# SIGNALFALL — Engagements (turn-based robot battles)

Prox's direction (2026-11-14): battles play like the monster-RPG games that inspired the brief — a battle screen pops up,
turn-based sequences, different moves for every robot. Robots get stronger and stranger the farther out you go; without
building up your squad you cannot get past some planets. If your squad (or your own health) hits zero, you are carried back
to the ship and wake up in your bunk. Ship-to-ship fights stay FTL-style; boarders trigger a turn-based engagement aboard.

**Originality rule (hard):** mechanics are inspired by the genre; the presentation, layout and vocabulary are our own.
Never use: "Pokémon", "Pokédex", "trainer", "gym", "badge", "wild … appeared", "fainted", "super effective",
"not very effective", "TM"/"HM", "catch", "Poké". A test blocks these strings in `src/`.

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
  ship interior for boarding). Robots drawn at 3× pixel scale. Reserve squad shown as small chips top-left; enemy name,
  level, types and integrity top-right.
- Bottom: a **command bar** — `Moves · Command · Items · Swap · Withdraw` — and a one-line text strip above it.
  Moves open as cards: name, type chip, power, energy cost.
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
- **Signal lost:** the whole squad powered down, or your own health reaches 0 from planet hazards → CORA recovers you,
  the night passes, you **wake in your bunk** (health 100%), robots return at the free floor (50% integrity), lose 10% scrap.
  The Robot Bay repairs the rest with goods (Decided: healing bay uses planet goods).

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
- **Guardians:** every relay is guarded (level = top of the world's band + 2). Five unique **Lighthouse Guardians**;
  **the Warden** is a multi-phase final engagement before the choice.

## Gating (and the floor)
- Level bands by sector: Near Reach 2–9 (Halcyon 2–5, Guardian 6) · Lantern Belt 8–17 · Driftlands 15–26 ·
  Far Shoals 24–36 · The Quiet 34–48 · the Warden 50. Lighthouses: Mireth 16, Kessler's Drift 18, Pyre 24,
  Verdance 26, Ashfall 32.
- The galaxy map shows each world's threat band against your squad's level.
- **Never a dead state:** you can Withdraw from non-Guardian engagements; losing sends you to your bunk; the ship has a
  repeatable **Training Sim** (Robot Bay) against simulated robots near your level for modest XP; Halcyon is winnable by
  every starter at level 1 using only Halcyon's encounters (Phase 1 locks navigation).

## Boarding
- In FTL-style ship combat, boarding-capable enemies (raider gunships/corvettes, Seeder sentinels) can breach when your
  shields are down: the ship fight pauses and an engagement starts aboard (ship interior backdrop) against 1–3 boarders
  (raider robots, hushed swarms, or alien boarders such as hull mites). Win → the fight resumes. Lose → Signal lost
  (the boarders loot and leave; you wake in your bunk). Travel events can also bring alien boarders.

## Save model (v2)
- `state.robot` stays your named robot (the lead) and gains battle fields. Rescued robots are `state.ship.crew` entries
  that are full robot units (species, level, moves…) and can be put in the squad (`state.squad`, up to 2 crew uids).
- `state.index` records seen / rebooted species. Old v1 saves migrate (old crew become units of their base species).
