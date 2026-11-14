# Field combat and abilities (`src/systems/combat`)

Real-time field combat for map scenes: the Multi-Tool, 11 enemy types, robot and partner AI, commanded robot
abilities (1-4), player skills (Q/F), Partner Assist (R), Reboot/Salvage of defeated machines, gate solutions
for every ability in `GATE_SOLUTIONS`, hazards and the combat HUD. It builds on the engine (`@/engine`) and the
contracts only. It never imports `src/game`. The caller passes the `GameState` and the actors in.

```ts
import { attachCombat, type CombatController } from '@/systems/combat';

class PlanetScene extends WorldScene {
  private combat: CombatController | null = null;
  protected override setup(): void {
    this.loadMap(map);
    const player = this.spawnPlayer({ sprite, at: 'landing' });
    const robot = this.spawnRobot({ sprite: `robot_${role}`, flying: role === 'scout' });
    const juno = this.addActor({ id: 'juno', sprite: 'npc_juno_suit', x, z, solid: false });
    const junoBot = this.addActor({ id: 'juno_robot', sprite: `robot_${partnerRole}_alt`, x, z, solid: false });
    this.combat = attachCombat(this, {
      state, player, robot, partner: juno, partnerRobot: junoBot, role, partnerRole,
      gates: world.gateSites,           // optional: the controller manages gate prompts and solving
      landingZone: { x, z },            // rebooted robots walk here and leave
    });
    for (const g of placedEnemies) this.combat.spawnGroup(g.id, g.x, g.z, g.count);
  }
  protected override tick(dt: number): void {
    this.combat?.update(dt);                               // required: WorldScene.tick is protected
    const zone = this.regionFlags().hazard as Hazard | undefined;
    if (zone) this.combat?.hazardTick(zone, dt);
  }
  protected override hud(ui: UI): void { this.combat?.drawUI(ui); }   // required
  protected override teardown(): void { this.combat?.dispose(); }
}
```

## Controller API (`CombatController`)
| Member | What it does |
|---|---|
| `update(dt)` | One fixed tick. Freezes enemies, shots and input while `scene.controlActive` is false (modal, cutscene, transition). |
| `drawUI(ui)` | Ability bar, meters, damage numbers, enemy bars, reboot ring, mouse reticle. |
| `dispose()` | Removes enemies, effects, interactables and meshes, and restores the robot follower, the actors' `controlled` flags, `speedMul` and tints. |
| `spawnEnemy(id, x, z, opts?)` / `spawnGroup(id, x, z, count?, opts?)` | `opts`: `group`, `home`, `facing`, `aggro`, `hpMul`, `dmgMul`. A group shares alerts. An unknown id warns once and spawns a crawler. |
| `clearEnemies()`, `enemies`, `aggro`, `downed`, `revive(hp?)` | State. |
| `hazardTick(zone, dt?)` | Drains health in a `heat`/`cold`/`toxic`/`radiation` zone unless `state.player.suit.mods` has `thermal`/`insulation`/`rebreather`/`radshield`. Scientists drain half. Returns the drain. |
| `tryUseAbility(id, {silent, free, ignoreCooldown})` | Checks the unlock level, cooldown and energy, then spends them. Use it before running a gate sequence yourself. |
| `cooldown(id)`, `assistCharge`, `heat`, `overheated` | For custom HUDs. |
| `solveGate(gateId, assist?)`, `solvedGates` | For managed gates only. |
| `damagePlayer(n, from?)` | Respects dash i-frames, the shield bubble and Armor Weave (`armor` mod: −20%). |
| `paused`, `hudVisible`, `snapshot()` | Misc. |

The controller also registers `window.__game.combat` with `snapshot()`, `spawn(id, x?, z?, n?)`, `killAll()`,
`clear()`, `heal()`, `solveGate(id, assist?)`, `use(abilityId | 'assist')`, `resetCooldowns()` and
`interactDisabled(uid, 'reboot' | 'salvage')`.

### What it writes to `GameState`
- **Always:** `player.health` (hits, hazards, Bloom), `robot.energy` (abilities, and regen at 3.2/s that continues in standby), `robot.integrity` (hits at half damage, Repair, Patch, Bloom), `inventory` for crafted items only (Synthesize: 2 samples into 1 medkit; Scientist robot Ration Synth), and `ship.scrap` when Construct spends 3. Construct costs 3 scrap at a gate as well; with less than 3 it still builds ("built from salvage"), so a gate never soft-locks.
- **Only with `autoApply: true`** (the dev arena sets it): XP and robot level-ups, loot into `inventory` and `ship.scrap`, rebooted crew into `ship.crew`, and `stats.enemiesDisabled/robotsRebooted/robotsSalvaged`.
- With the default `autoApply: false`, the game layer banks rewards from the events below. That keeps unbanked mission loot separate, and nothing is counted twice.

## Events (`engine.events`, every payload is an object)
| Event | Payload |
|---|---|
| `combat:aggro` | `{ aggro: boolean }`. Fires on transitions only (music intensity). |
| `combat:disabled` | `{ uid, enemy, name, rebootable, x, z }` |
| `combat:xp` | `{ amount, source }` |
| `combat:rebooted` | `{ uid, enemy, crew: CrewMember, x, z }`. The game adds `crew` to `state.ship.crew`. |
| `combat:salvaged` | `{ uid, enemy, loot: Record<itemId, n>, scrap, x, z, fled? }`. Fires on Salvage, and also when a raider or wildlife flees (it drops what it carried; then `fled: true`, and it is not a salvage for `stats.robotsSalvaged`). |
| `combat:downed` | `{ x, z }`. Fires once when health reaches 0. The game runs the drag-back, then calls `revive()`. |
| `combat:gate` | `{ id, type, ability, assist }`. A managed gate finished. |
| `combat:scan` | `{ x, z, radius, kind: 'pulse_scan' \| 'recon' \| 'analyze' }`. Lets scenes reveal secrets. |
| `gate:opened` | `{ id, type, ability, doer }`. Emitted by `performGateSolution` when the tiles are patched. |

## Player
- **Multi-Tool** (J or left mouse): aiming is twin-stick. The mouse aims once it moves or clicks, raycast to the ground, and WASD keeps moving freely; the gamepad or the J/RT button switch back to aiming along the move direction. Each shot adds heat. At full heat the tool overheats and stays locked until heat drops to 30%. Hits show sparks, a white flash, damage numbers and knockback scaled by enemy heft. Military does +25%. Enemies marked by Analyze take +25%.
- **Dash** is the engine `PlayerController` dash. Its i-frames dodge everything (a "DODGE" pop shows).
- **Skills** (Q/F) per role, from `ABILITIES` with `owner: 'player'`:

| Role | Q | F |
|---|---|---|
| Engineer | Patch: +15 robot integrity and repairs barricades. At a power gate it solves the gate. | Barricade: 60 hp cover for 14 s. Blocks bolts and has collision. |
| Scout | Pulse Scan: reveals enemies within 8 for 6 s. | Cloak: unseen for 3 s, and enemies drop you as a target. |
| Scientist | Analyze: marks enemies within 7 as weak (+25%) for 12 s. | Synthesize: turns 2 Samples into a Medkit. |
| Military | Overcharge: piercing heavy blast, +30% heat. | Breach Charge: thrown, 1.1 s fuse, 32 damage in r 2.2. At a door or rubble gate it solves the gate. |

- **Passives:** Engineers reboot instantly (other roles hold interact for 1.5 s). Scouts move 15% faster through `speedMul`. Scientists take half hazard drain. Military hits harder. Hack, Track, Dismantle, Vent Route and Scanner Light are used at gates.

## Robots
- **Your robot** follows through the engine follower outside fights. While any hostile is aggroed, plus 1.5 s after, the controller parks the follower and drives the robot by role:
  - Engineer: weak wrench, and patches Juno's robot when it drops below 70%.
  - Scout: darts in and out.
  - Scientist: stun pulses.
  - Military: cannon shells with splash.
- At 0 integrity the robot goes to standby: it follows and its abilities are offline. Gate solutions still work, so the run cannot soft-lock.
- **Keys 1-4:** robot abilities in unlock order. They cost energy and have cooldowns from `ABILITIES`, and they unlock by `state.robot.level`.
  - Robot upgrades apply in play: energy and cooldown come from `abilityStat(state, def)` (src/systems/upgrades; Tuned
    x0.85 energy / x0.8 cooldown, Mastered x0.75 / x0.65). Your own robot's effects scale damage, heals and wall/turret
    strength by `powerMul` and effect time / reach / area by `durationMul`; Partner Assist and the partner's robot use
    base numbers. Mastery extras (`ABILITY_MASTERY`, tier 2): Construct costs 2 scrap (also at gates: `constructScrap`),
    Repair restores 10 more own integrity, Dart chains once, Experiment gives the robot 10 energy, Cannon splashes
    wider, Demolish staggers nearby enemies, Barrage drops 10 shells. `controller.abilityStat(id)` feeds the HUD
    (cooldown pies, cost, Tuned + / Mastered ★ marks). Chassis/cell maxima are already in `state.robot`.
  - Engineer: Construct (cover wall, 3 scrap), Repair, Turret (15 s), Fortify (shield wall).
  - Scout: Tether (snare and pull), Recon (reveal r 16), Dart Strike, Decoy (6 s hologram that enemies prefer).
  - Scientist: Weather (cold snap, slows), Experiment (foam roots), Stasis Field, Bloom (healing field).
  - Military: Cannon, Demolish (telegraphed blast), Shield Bubble (6 s, blocks shots and hits on you), Barrage.
  - The Scientist robot has a fifth ability, **Ration Synth**. It is not on a key: the robot casts it on its own out of combat when energy is at least 80% and you carry fewer than 3 Rations.
- **Near a managed gate**, any key whose ability opens that gate (within 3.2 units) runs the gate solution instead.

## Partner (Juno)
- Juno follows on your other side. In a fight she keeps 3–6.5 units from her target, strafes and shoots. At 0 hp she is knocked out for 6 s and comes back at 50%. She never dies.
- Her robot runs the same role AI as yours. Both snap back to you with a puff if they fall more than 10 units behind.
- **Partner Assist (R, 45 s):** at a gate it applies her role's solution. In a fight it fires her robot's signature move: Engineer turret, Scout dart volley, Scientist stasis, Military barrage.

## Enemies (`ENEMY_DEFS`, sprite `enemy_<id>`)
| Id | AI | Telegraph |
|---|---|---|
| crawler | chase, then lunge | red flash plus a ring |
| drone | flying, kites at range, strafes | magenta charge flash |
| sentinel | stationary; its laser sight sweeps, then a sweeping burst | the laser brightens and pulses |
| brute | slow chase, shockwave r 3.2 | an orange ground disc fills |
| swarmling | fast zig-zag packs | none (weak) |
| seeder | regenerating shield dome, 3-way orb spread. Breaking the shield staggers it. | cyan ring |
| warden_node | stationary; pulses and spawns swarmlings (max 5) | magenta ground disc |
| raider | human rifle: keeps range, 3-round burst. Not rebootable: flees and drops loot. | glint |
| grazer | passive wildlife; flees when you come close or hit it | – |
| stalker | territorial (leash 7 from home): charges in a straight line | red line plus a flash |
| glider | flying wildlife; circles, then swoops | a ground marker at the target |

- **Aggro and alerting:**
  - An enemy needs line of sight to aggro.
  - Once aggroed it tracks in a larger radius and leashes home past `leash`.
  - Aggro spreads to its group, and to other enemies within 5 units.
- **Hushed machines:** grey `tint`, magenta `glowTint`, a `glitch` particle emitter and random static flicker.
- **Defeated hushed machines** power down: the `die`/`standby` animation, sparks and smoke. An interact prompt then offers **Reboot**, **Salvage** or **Leave it**. Warden nodes offer Salvage only.
  - Reboot: Engineers reboot instantly. Other roles hold interact for 1.5 s, and a ring shows the progress. The machine sparkles, powers up and walks to the landing zone.
  - The prompt only appears when no hostile is aggroed.
- **HUD feedback:** health bars show when an enemy is damaged, revealed or analyzed. A `!` shows during a wind-up.
- **Camera shake** uses `camera.shake`, which the engine scales by the shake setting.

## Gates (moved to `src/systems/gates`: `sequences.ts`, `logic.ts`; re-exported from this module unchanged)
- The gate module works without this controller; see `src/systems/gates/README.md`. `hazardTick` here delegates to `src/systems/gates/tick.ts` and adds the downed state.
- `canSolve(gate | type, role, partnerRole, robotLevel) → { own?, assist? }`. Robot abilities need `unlockLevel <= robotLevel`. Military only owns storm from level 3 (Shield Bubble).
- `performGateSolution(scene, gate, abilityId, doer): Co`. Run it with `scene.cutscene(...)`. Every pair in `GATE_SOLUTIONS`, plus the other `solves` entries, has its own sequence:

| Sequence | Ability on gate | What happens |
|---|---|---|
| bridge | construct on chasm | metal planks and orange rails |
| pontoon | construct on water | orange floats and a deck |
| platform | construct on hazard | plates and rails |
| windbreak | construct on storm | wall panels rise |
| fortify | fortify on storm | cyan shield walls |
| zip | tether on chasm or water | the robot flies across trailing the line, posts go up, you zip over, a violet walkway stays |
| freeze / cool / calm | weather | ice slabs; rock with steam and rain; rain, then sparkles |
| foam / catalyst / battery | experiment | foam bridge; a vial dissolves the rubble; a bio-battery with arcing beams |
| blast | demolish on rubble | shell, explosion, debris |
| topple | demolish on chasm | a pylon is shot at its base and falls across |
| dismantle | dismantle on rubble | 4 s progress bar with sparks; the pieces drop away one by one |
| vent | vent_route on rubble | you crawl through the vent and clear the rubble from behind |
| hack | hack on door | progress bar with glitches and blips; the door slides |
| track | track on door | footprints lead to the keycard, you fetch it, the door opens |
| breach | breach on door or rubble | charge, beeps, explosion |
| recon | recon on dark | the robot flies ahead with pings and the dark lifts |
| light | scanner_light on dark | a cyan beam fan and a moving light |
| patch | patch on power | sparks, then power on |
| bubble | shield_bubble on storm | a dome over the crossing |

  - Each sequence ends with `scene.patchTiles(gate.cells, gate.patch)`. An unknown pair warns once, plays a generic effect and still patches.
  - Bridges, ice and platforms are added with `collide: false`, so they never block the path they open.
- `addGateBlockers(scene, gate)`: builds default blocker visuals from the gate's type and planetgen prop kinds as dynamic props, and registers them. Door gates get `prop_door_sealed` billboards at `door` props, or metal door boxes when there are none. Rubble gets `prop_rubble` extrudes plus rubble chunks. Dark gets a darkness volume. Storm gets debris plus rain and smoke emitters, which stop when the gate opens. Chasm gets a `prop_pylon` billboard to topple. Call it after `loadMap` for each unsolved gate, and leave these on-gate visuals out of the merged map props.
- `setGateBlockers(scene, gateId, objects, cleanup?)`: register your own blocker visuals instead. Add them with `scene.addProp`, because merged map props cannot move. The sequence animates them away, frees them and runs `cleanup`.
- Prop kinds the sequences read from `GateSite.props` (planetgen names): `pylon` (topple), `vent` and `vent_exit` (crawl in, come out), `terminal` (hack, patch), `junction` (patch, bio-battery), `keycard` and `tracks` (the footprint trail; a keycard more than 7 units away is fetched with a fade), and `door` (blocker).
- While a sequence runs, the doer and the player carry `actor.data.gateBusy` and the scene follower is paused, so combat AI and the follower never fight the cutscene.
- `applySolvedGate(scene, gate, abilityId)`: builds the solved end state instantly (visuals plus patch, no `gate:opened` event, nobody moves), for re-entering a solved map.
- `tilePatch(gate)` narrows `GateSite.patch.mat` to an engine `FootMat`.

## Files
| File | Contents |
|---|---|
| `defs.ts` | Enemy defs, Multi-Tool tuning, slot layouts, hazard and suit tables (data only) |
| `gatelogic.ts` | `canSolve`, sequence table, hazard drain (pure) |
| `enemies.ts` | Enemy runtime and the 11 AIs |
| `allies.ts` | Robot and partner AI |
| `controller.ts` | `attachCombat`: input, shots, damage, abilities, rewards, gates |
| `gates.ts` | Gate sequences |
| `hud.ts` | HUD and world overlays |
| `fx.ts` | Bolts, rings, beams, domes, damage numbers |
| `steer.ts` | Steering and A* following |

## Dev tools
- `tools/combat/arena.html`, served at `http://localhost:5173/tools/combat/arena.html?role=scout&level=6`. It boots its own engine with the real art and audio, a map with one gate of each type (north pockets) and groups of every enemy, and runs with `autoApply`.
  - Backquote toggles the debug panel: role, robot level, spawn buttons, wave, kill, heal, cooldowns, god mode, shake, hazard type, suit mods and gate teleports.
  - `window.__game.arena` has `scene()`, `state()`, `combat()`, `setLevel(n)` and `wave()`.
- `npx tsx tools/combat/check.ts` checks that every enemy id has a def, every gate pair has a sequence, every role plus partner passes every gate at level 1, and the slot ids are valid.
- `npx tsc --noEmit -p tools/combat/tsconfig.check.json` type-checks this folder in isolation.
