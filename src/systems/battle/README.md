# src/systems/battle — engagements (turn-based robot battles)

Pure TypeScript (no engine, DOM or three), runs in Node. Import from `@/systems/battle`. Design: `docs/BATTLES.md`;
shared shapes: `src/contracts/battle.ts`. Engine-only shapes (`BattleState`, `BattleAction`, `TurnEvent`, `Fighter`)
live in `types.ts`; they are candidates for promotion into the contract.

## Files
| File | What |
|---|---|
| `traits.ts` | 19 traits, `effectiveness(type, defTypes, defTraits)`, `typeVs`, `weaknessesOf` |
| `moves_companion.ts`, `moves_enemy.ts`, `movedef.ts` | 83 moves (12 per starter + 35 enemy). The first move of each kit is the 0-cost basic |
| `species_companion.ts`, `species_base.ts` | 16 species, Signal Index 1..16 (fixed): 4 companions, 6 hushed, 3 wildlife, 3 raider robots |
| `data.ts` | lookups: `species`, `allSpecies`, `speciesByIndex`, `move`, `allMoves`, `trait`, `companionSpecies(role)`, `basicMove` |
| `stats.ts` | `statsOf(unit)`, `energyMaxOf`, `xpForLevel`/`levelForXp`, `xpYieldOf` |
| `units.ts` | `createUnit`, `createCompanion`, `movesAtLevel`, save bridges (`unitFromLead`/`writeLead`, `unitFromCrew`/`writeCrew`, `crewFromUnit`) |
| `engine.ts`, `turn.ts`, `execute.ts`, `effects.ts`, `damage.ts`, `actions.ts`, `rewards.ts`, `fighter.ts` | the state machine |
| `ai.ts` | move scoring, `chooseEnemyAction` |
| `encounters.ts` | `encountersFor(world, seed)`, `guardianFor(world)`, `trainingSetup(squad, seed)`, `worldBand` |
| `sim.ts` | `simulateEngagement(setup, squad, 'greedy' \| 'random', seed, opts)`, `greedyAction` |
| `apply.ts` | `squadUnits(state)`, `applyEngagement(state, battle)`, `applySignalLost(state)`, `restoreUnit` |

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
- Enemies (1..3) are fought one at a time; the next steps in after a defeat (a `swap` event with side `'enemy'`).
