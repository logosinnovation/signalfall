# Gates and hazards on foot (`src/systems/gates`)

Gate solutions (who opens which gate, the visual sequence for every ability × gate type, blocker props) and hazard
zones. **No real-time combat needed:** a planet calls these with its scene, its party actors and the `GameState`.
`src/systems/combat` re-exports the original names unchanged, so existing scenes keep compiling.

Import from `src/systems/gates` (the barrel). Node tools and tests import the pure files directly
(`logic.ts`, `hazards.ts`, `labels.ts`, `choose.ts`): the barrel pulls in three.js and the engine.

## Files
| File | What | Node-safe |
| --- | --- | --- |
| `logic.ts` | `canSolve`, `solversFor`, `sequenceFor`, `GATE_SEQUENCES`, `abilityOwner`, `hazardDrain`, `constructScrap` | yes |
| `hazards.ts` | `HAZARD_MOD` (suit mod per hazard), `HAZARD_DRAIN` (health/s), `SCIENTIST_HAZARD_MUL` (0.5), `HAZARD_COLOR` | yes |
| `labels.ts` | `GATE_VERB` (prompt per sequence), `gateVerb(abilityId, gate)` | yes |
| `choose.ts` | `pickGateSolution`, `gateDoer`, `payGateScrap`, types `GateParty`, `GateChoice` | yes |
| `sequences.ts` | `performGateSolution`, `applySolvedGate`, `addGateBlockers`, `setGateBlockers`, `tilePatch` | no (three) |
| `solve.ts` | `runGateSolution(scene, site, ability, doer, { hold, onDone })` | no |
| `tick.ts` | `hazardTick(scene, player, state, zone, dt?, { float, onDepleted })` | no |

## Solving a gate from a planet (no combat controller)
```ts
const party: GateParty = { player, robot, partner: juno, partnerRobot };
const pick = pickGateSolution(site, role, partnerRole, gs().robot.level, { assist });   // null = nobody can yet
if (pick) {
  if (pick.ability === 'construct') ui.toast(payGateScrap(gs(), pick.byPartner ? 3 : constructScrap(gs())).text, 'i_scrap');
  runGateSolution(scene, site, pick.ability, gateDoer(party, pick.ability, pick.byPartner), { onDone: () => save(site) });
}
```
- `pickGateSolution` rules: an explicit `ability` wins; else the player's own solution unless `assist`; else the
  partner's (`byPartner: true`); else the player's own. Robot abilities need `unlockLevel <= robotLevel`; Military
  owns storm only from level 3 (Shield Bubble).
- `gateDoer`: robot abilities are done by a robot, skills by a person; partner actors fall back to yours.
- `payGateScrap` never blocks: with too little scrap it builds "from salvage" and spends nothing.
- `runGateSolution` plays the sequence as cutscene `gate:<id>`, saves/restores `controlled` on the `hold` actors, and
  calls `onDone` even if the cutscene is cut short. Re-entering a solved map: `applySolvedGate` (instant end state).
- Call `addGateBlockers(scene, site)` after `loadMap` for each unsolved gate. Sequence details (props read, events,
  `gate:opened`, `actor.data.gateBusy`) are documented in `src/systems/combat/README.md` "Gates" and in the header of
  `sequences.ts`.

## Hazards
`hazardTick(scene, player, state, zone, dt)` drains `state.player.health` in a `heat`/`cold`/`toxic`/`radiation`
zone unless the suit has `thermal`/`insulation`/`rebreather`/`radshield`; Scientists drain half. It does nothing
while `scene.controlActive` is false, flashes the player and bursts particles once per point of health lost, and
returns the drain. `onDepleted` fires once on the tick that takes health from above 0 to 0 (a planet's
"Signal lost → wake in your bunk"). `float` adds a floating number (the combat controller passes its Fx floater).

## Checks
`npx tsx tools/gates/check.ts`: every `GATE_SOLUTIONS` pair has an ability, a sequence and a prompt verb; every role +
partner passes every gate at level 1; `pickGateSolution` agrees with `canSolve`; hazard drain, suit mods, Construct
scrap and `gateDoer`. Exits non-zero on failure.
