# src/systems/battle — engagements (turn-based robot battles)

Pure TypeScript (no engine, DOM or three), runs in Node. Import from `@/systems/battle`. Design: `docs/BATTLES.md`;
shared shapes: `src/contracts/battle.ts`. Engine-only shapes (`BattleState`, `BattleAction`, `TurnEvent`, `Fighter`)
live in `types.ts`; they are candidates for promotion into the contract.

## Files
| File | What |
|---|---|
| `traits.ts` | 25 traits, `effectiveness(type, defTypes, defTraits)` (type chart and immunity), `netEffectiveness` (the same times the traits that soften a type: what damage, cards and hit texts use), `typeVs`, `weaknessesOf` (from the net value; always pass the traits) |
| `moves_companion.ts`, `moves_enemy.ts`, `movedef.ts` | 83 moves (12 per starter + 35 enemy). The first move of each kit is the 0-cost basic (slot 1: a reliable damage move that wins Halcyon's fights when mashed; Sample Probe is Thermal + 50% drain so it is not resisted by Halcyon's Kinetic robots) |
| `species_companion.ts`, `species_base.ts` | 16 species, Signal Index 1..16 (fixed): 4 companions, 6 hushed, 3 wildlife, 3 raider robots |
| `data.ts` | lookups: `species`, `allSpecies`, `speciesByIndex`, `move`, `allMoves`, `trait`, `companionSpecies(role)`, `basicMove` |
| `stats.ts` | `statsOf(unit)`, `energyMaxOf`, `xpForLevel`/`levelForXp`, `xpYieldOf` |
| `units.ts` | `createUnit`, `createCompanion`, `movesAtLevel`, save bridges (`unitFromLead`/`writeLead`, `unitFromCrew`/`writeCrew`, `crewFromUnit`) |
| `engine.ts`, `turn.ts`, `execute.ts`, `effects.ts`, `damage.ts`, `actions.ts`, `rewards.ts`, `fighter.ts` | the state machine |
| `ai.ts` | move scoring, `chooseEnemyAction` |
| `encounters.ts` | `encountersFor(world, seed)`, `guardianFor(world)`, `trainingSetup(squad, seed)`, `worldBand`, `speciesPool`, `SECTOR_TIERS`/`tierFits` |
| `mutation_chassis.ts`, `mutation_lines.ts`, `mutation_lore.ts`, `species_mutant.ts` | the mutation generator (below): 9 chassis × 12 lines × tiers 1..4 |
| `moves_mutant.ts`, `moves_mutant_b.ts` | line moves and line signatures |
| `species_boss.ts`, `moves_boss.ts`, `boss_script.ts`, `species_extra.ts` | 5 Lighthouse Guardians, 3 Warden phases, their kits and scripted patterns |
| `species_boarder.ts`, `moves_boarder.ts` | alien boarders (origin `'alien'`) and late raider rigs |
| `bosses.ts` | `lighthouseGuardianFor(world)`, `wardenSetup(seed)`, `boardingSetup(source, level, seed)`, `boarderTier` |
| `sim.ts` | `simulateEngagement(setup, squad, 'greedy' \| 'random', seed, opts)`, `greedyAction` |
| `robot_ids.ts` | `freeRobotId(state, id)` (an id no robot in the save uses), `repairRobotIds(state)` (loaded saves: separates robots that share an id; call it once after migrating and merging, before the state goes live) |
| `apply.ts` | `squadUnits(state)`, `applyEngagement(state, battle)`, `applySignalLost(state)`, `restoreUnit`. Training Sim (kind `'training'`): XP kept; integrity ratio and status restored; no items spent, no salvage/rewards/rebooted crew/Index/stats |

Missing ids never throw: unknown species fall back to the crawler, unknown moves to Lunge (one `console.warn` each).
No `Math.random`/`Date.now`: the battle RNG (mulberry32) is a number inside `BattleState.rng`.

## Units, stats, levels
- `statsOf(unit)` uses the docs formulas (`stat = ⌊(2·base+quirk)·L/100⌋+5`, `integrity = ⌊(2·base+quirk)·L/100⌋+L+10`).
  Quirks are 0..15 per stat for wild robots; companions are academy-tuned at 12 (`COMPANION_QUIRK`).
- Upgrades on `unit.upgrades` (same ids as `src/systems/upgrades`): `chassis_1..3` = +10% / +10% / +15% max integrity;
  `cell_1..3` (alias `power_1..3`) = +15 / +15 / +20 max energy; `mod_<stat>` = +10% that stat (stackable);
  `guardian_core` = Guardian gating (below).
- Energy: 100 + cells for every robot; +15% of max regenerates each turn; refilled at the start and end of each engagement.
- XP is cumulative. Levels 1..10 equal `ROBOT_XP_TABLE` (so field abilities still unlock at 1/3/6); 11..50 extend it
  (`+500 + 90·(L−10)` per level). A defeat yields `xpYield · level / 2.5` (×1.5 Guardian and tutorial, ×0.5 Training Sim),
  split among the robots that fought it; the bench gets 30%.
- `createUnit(speciesId, level, seed, { uid?, nickname?, upgrades?, quirks?: boolean | number, integrityPct? })`: full
  integrity and energy, starting moves from `movesAtLevel` (the basic move, the strongest damaging move of up to 2 types,
  the latest status move; max 4).
- `createCompanion(role, level = 1, name?)`: the named robot (uid `'lead'`). Call it when the role is chosen and
  `writeLead(state, unit)` to store species/moves/quirks.

### Save bridges (v2 fields)
- `unitFromLead(state)` → uid `'lead'`. Species = `state.robot.species` or `companion_<role>`. **Integrity and energy
  are mapped by ratio**: the field game keeps its ~100-point `integrity/integrityMax`; the battle max comes from
  `statsOf`. `writeLead(state, unit)` writes level, xp, species, moves, status, quirks and the ratio back, and adds the
  field game's +5 `integrityMax`/`energyMax` per level gained (same as `addRobotXp`).
- `unitFromCrew(crew)` lazily fills missing v2 fields **on the crew entry** (legacy crew: species from sprite
  `crew_<base>`, else crawler; level = 3 × skill). `writeCrew(crew, unit)` writes them back. `crew.hp` (ship-combat
  body health) is not touched.
- `crewFromUnit(unit, name?)` makes the CrewMember for a rebooted robot (sprite `crew_<base>`, off duty).

## The engagement state machine
```ts
const squad = squadUnits(state);                       // lead + state.squad crew
const b = startEngagement(setup, squad, { role, partnerRole, items: state.inventory, seed });
showIntro(introText(b));
// each player input:
const acts = legalActions(b);                          // grey out everything else
const events = resolveTurn(b, action);                 // animate in order; b is mutated in place
if (b.phase === 'over') { const result = applyEngagement(state, b, { worldIndex }); if (result.outcome === 'lose') applySignalLost(state); }
```
- `BattleState` is plain JSON (save mid-battle if you like). Units are copied in; the state owns them until applied.
- Phases: `'choose'` (normal turn), `'swap'` (your active robot powered down: only swap actions), `'learn'` (a level-up
  offered a 5th move: answer `{ kind: 'learn', forget: i }` or `forget: -1`; the only 0-cost move cannot be forgotten),
  `'over'` (`state.outcome` is `'win' | 'lose' | 'withdrew'`). A learn choice can be pending after the end event.
- Actions: `move`, `command` (role Command, cooldown 3), `assist` (Juno's robot, once), `item` (`biogel`, `coolant`,
  `reset_chip`, `capacitor`; `target` = squad index, Biogel may target the bench), `swap`, `reboot` (1 Logic Core;
  active enemy ≤35%, hushed, `setup.canReboot`), `withdraw` (`setup.canWithdraw`; chance from Speed). Non-move actions
  go first and use the turn; moves are ordered by priority then Speed (ties seeded).
- A charged move (effect `charge`) is paid for when the charge starts; the turn it fires is free.
- "No effect." means nothing at all happens: no damage, no status, no stat change on either side, and Overcharge is kept.
  It covers every move aimed at an immune robot, status moves included (Lockdown against a Grounded robot).
- **Every engagement ends.** (1) Every species knows, at every level, an attack that works on its own kind. (2) A robot
  whose every attack is without effect on its opponent may also use `LAST_RESORT` (Lunge: Kinetic, free, no species is
  immune); `usableMoves(f, foe)` and `legalActions` offer it, the AI scores it like any move. (3) After `STALL_TURNS` (60)
  turns in which no robot left the fight, both active robots wear down by 5%, 10%, 15%... of their integrity each turn
  until one goes down (`wearDown` in `turn.ts`), which outruns any repair.
- Enemies (1..3) are fought one at a time; the next steps in after a defeat (a `swap` event with side `'enemy'`).

## Species: base forms and mutations
- Signal Index 1..16 are the base forms (fixed). Mutants follow from `MUTANT_INDEX_START` (17) in the generator's fixed
  order **tier → line → chassis**, so their numbers never move unless a line or chassis is added/reordered (the
  species test pins a few). Bosses and boarders come after the mutants. ~434 species in all.
- `species_mutant.ts` builds `MUTANT_SPECIES` from `CHASSIS` (crawler, drone, sentinel, brute, swarmling, seeder —
  hushed, rebootable; grazer, stalker, glider — wildlife, never rebootable) × `MUTATION_LINES` (Thermal vents, Cryo
  shell, Ion coils, Kinetic plating, Signal crystal, Corrosive, Aquatic, Aerial, Burrowing, Swarm, Solar, Choir-touched)
  × tiers 1..4. Seeders mutate from tier 2; Choir-touched only at tiers 3..4 and only in The Quiet.
- A line sets the primary type (keeps one chassis type), shifts base stats (about zero-sum) and adds `TIER_BONUS`
  points by tier (10/20/28/36), adds its trait, teaches its line move at 5, its tier 1-2 signature at 14 and (tier 3+)
  its tier 3-4 signature at 30. Names = line root + chassis root per tier (≤14 letters). Lore from `mutation_lore.ts`.
- Look: `sprite.base` stays the chassis sheet; hue/sat/bright come from the line (seeded jitter by `MUTATION_SEED`);
  1..3 parts from the line's preference list (fewer on tiny chassis), all in `PART_IDS` (`src/art/battle`).
- Hushed reboot rate falls by tier (`TIER_REBOOT`: ×0.8/0.62/0.46/0.32, floor 8).
- Placement: `SECTOR_TIERS` = sector 0 base forms only, 1 → tier 1, 2 → 1-2, 3 → 2-3, The Quiet → 3-4. `speciesPool`
  filters by tier, sector, biome and origin; Halcyon keeps exactly its three Kinetic species (fixture-tested). Every
  hushed/wildlife species lives on at least one real world (tested against `getGalaxy()`).

## Guardians, Lighthouse Guardians, the Warden
- Relay Guardians (`guardianFor`): top of the world's band + 2, `GUARDIAN_UPGRADES` incl. `guardian_core` (hits ×(1+0.06·gap)
  and takes ×(1−0.04·gap) against robots more than 2 levels under it; `damage.ts guardianCoreMul`).
- Lighthouse Guardians (`lighthouseGuardianFor(world)`, kind `'lighthouse'`): a hushed escort (level −2) then the boss —
  Morrowlamp (Mireth 16), Stillbell (Kessler's Drift 18), Cinderwake (Pyre 24), Briarlight (Verdance 26), Ashglass
  (Ashfall 32). Each has its own kit and a `BOSS_SCRIPTS` pattern: an optional opener, a charged signature started
  every 3rd action (the charge turn is the telegraph) and a one-time guard move when low. Balance (tested, greedy,
  3 Biogel, lead + two base crew): at the Guardian's level +2 every role wins ≥60% at every Lighthouse; at −8 every
  role loses ≥70%. Cinderwake's Ash Swipe is Kinetic so Ion crew cannot wall it.
- The Warden (`wardenSetup(seed)`, kind `'warden'`, level 50): three enemies = three phases fought in order — Lattice 45
  (Signal/Kinetic, a slow armoured shell), Unfolded 47 (Signal), Heart 50 (Signal, `choir_link`); integrity escalates
  across phases. Moves are Choir/Signal (Signal hits every starter ×1); Heart Flare (Thermal) is the one coverage move.
  Kinetic and Cryo crew resist it (the "type-smart" build). `warden_core` (`damage.ts guardianCoreMul`) is keyed to
  `WARDEN_CORE_LEVEL` (= `WARDEN_LEVEL`) for every phase: robots at 48+ feel nothing; below that each level gap g
  (48 − level) makes the Warden hit ×(1+0.2g+0.05·max(0,g−2)²) and take ×max(0.35, 1−0.08g−0.03·max(0,g−2)²).
  Balance (tested, greedy, starting items 3 Biogel + 2 Capacitors): lead 50 + any rebootable pair at 45–50 wins ≥50% on
  average for every role (every base-form pair ≥25%); lead 50 + a type-smart pair ≥85%; squads at 44 ≤35%, at 40 ≤10%.
  Tools: `tools/battle/wardencheck.ts` (sweep), `wardentrace.ts` (one fight). On each phase change the engine emits
  `{ t: 'text', text: WARDEN_PHASE_LINES[i] }` then a `swap` event with `phase: 2 | 3` (stage it big).

## Boarding
`boardingSetup(source, level, seed)` (kind `'boarding'`, backdrop `'ship'`, no withdraw): 1 boarder under level 8, 2 to
19, 3 from 20; the vanguard runs 2 levels under the one behind it.
- `'raider'`: raider robots + raider rigs by `minLevel`, the last one the toughest; a `commander` (captain name,
  sprite `enemy_raider`) and a scrap reward.
- `'seeder'`: hushed swarms, one crawler/drone/swarmling line each, tier `boarderTier(level)` mixed with the tier below
  (no Choir-touched), 2 levels under the band; rebootable.
- `'alien'`: `ALIEN_BOARDERS` by `minLevel` (hull mites, void lampreys, …): origin `'alien'`, never rebootable.

## Tests and tools
`npx tsx tests/battle/<name>.test.ts`: `apply`, `data`, `engine`, `mapscan`, `menu`, `originality`, `robotids`, `rules`, `species`, `stalemate` (fast); `balance` and `bosses` (slow,
seeded sims). Tools: `tools/battle/check.ts` (species sweep), `mashcheck.ts` (L1 starters mashing key 1 vs Halcyon species and the tutorial), `bosscheck.ts` (boss/boarding rates), `quick.ts`,
`halcyon_snapshot.ts` (regenerates the Halcyon fixture — only on purpose).
