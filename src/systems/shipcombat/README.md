# Ship combat

Ship combat runs in real time, and you can pause it. You split reactor power between five systems, aim weapons at enemy rooms and send crew to repair damage. When the jump drive is charged, you can escape. The mechanics take FTL as a reference, but the look is our own: two big lit pixel ships in 3D space, plus a pixel "bridge" UI: hull arcs under each ship, room markers over each hull, a crew rail and a bottom-centre console.

The code is in three folders:

| Folder | What it holds |
|---|---|
| `src/systems/shipcombat/` | Data, the simulation, AI, loot and `simulate()`. It uses no DOM, three.js or engine code, so it runs in Node. |
| `src/scenes/shipcombat/` | The `'shipcombat'` scene: the 3D view, the HUD, input and the tutorial. |
| `tools/shipcombat/` | `balance.ts` (balance tests) and the dev page `dev.html` + `dev.ts`. |

## Starting a fight

```ts
import { install as installShipCombat } from '@/scenes/shipcombat';
installShipCombat(engine);                       // once, at boot (registers 'shipcombat')

engine.goto('shipcombat', {
  state,                                          // the live GameState (read and written)
  enemy: 'raider_corvette',                       // a ShipClassId
  seed: 1234,                                     // the fight is deterministic for (state, enemy, seed, orders)
  returnTo: { scene: 'galaxy', params: {...} },   // where to go afterwards
});

engine.events.on('shipcombat:end', (e: ShipCombatEnd) => {
  // e.result: 'win' | 'flee' | 'lose'
  // e.loot: { scrap, fuel, items, crew }   (already added to the state)
  // e.escaped: true when raiders got away   (result is 'win' with half scrap and nothing else)
});
```

The end sequence runs in this order:

1. The fight ends.
2. The death or warp animation plays.
3. The end panel shows the result and the loot.
4. The player presses Space or clicks.
5. The scene emits `'shipcombat:end'` once.
6. The scene calls `engine.goto(returnTo.scene, returnTo.params, 'fade')`. If `returnTo.scene` is not registered, the scene logs one warning and does not move.

The `goto` runs after the emit, so it retargets any `goto` that a listener issued. A handler that reloads the autosave after a `lose` must therefore act in the `returnTo` scene (for example through a flag in `returnTo.params`), not by calling `goto` from the listener.

### What the scene writes to the GameState

The scene writes to the state only once, when the end panel opens. The payload of `shipcombat:end` reports the loot; it does not ask you to grant it. **Do not add the loot again.**

| Result | Written to the state |
|---|---|
| `win` | `ship.hull`, the power split (`ship.systems[k].power`), `ship.systems[k].damage = 0` (the crew patch the systems after the fight), crew hp and duty stations (below), the squad cleaned of unknown ids, plus the loot: `ship.scrap`, `ship.fuel`, `inventory`, a rescued robot pushed onto `ship.crew`, and `stats.robotsRebooted`. |
| `flee` | The same as `win`, without the loot. |
| `lose` | **Nothing.** Per GDD 5.2, the game layer reloads the last autosave. |

**Stations after a fight** (`rewards.ts keepStations`): a room in a fight is not a duty station. Squad robots and off-duty
robots stand in one too, and stay in the squad / off duty. A robot on duty that was ordered to another room keeps it as its
station, unless that would put more than `STATION_CAP` (2) there: then it goes back. Older saves that hold squad robots on
duty or crowded stations are put right on the way.

**Wounds** (`healCrew(state, minutes)`): crew hp carries over from the fight and mends with the time that passes aboard, at
`TUNE.regen` per second. The travel scene calls it for the hours of every jump, so nobody starts the next jump's fight
wounded, and the ship scene for a night in the bunk.

The first fight shows a 7-card tutorial. When the tutorial finishes or the player skips it, the scene sets `state.story.flags.shipcombat_tutorial = true`. Later fights open paused, with "Space to begin".

## Controls

| Action | Mouse | Keys |
|---|---|---|
| Pause / resume (orders still work while paused) | PAUSE button | Space (`confirm`), while no room is highlighted |
| Add / remove power | Click / right-click a system dial on the console | A/D pick a dial, W/S raise or lower it |
| Select a weapon | Click its card | 1-4 |
| Aim at an enemy room | Click its room marker on the enemy hull | ←/→ cycle rooms, E / Space / Enter (`confirm`) or J (`fire`) aims |
| Toggle auto-fire (keep firing at the same room) | AUTO-FIRE button | Q |
| Move crew | Click a portrait in the crew rail, then a room marker on your hull | F cycles crew, arrows pick a room, E / Space / Enter or J sends them |
| Jump away (needs a charged drive) | JUMP button | Shift |
| Cancel a selection | Right-click on empty space | Esc / X |

While a room is highlighted, a strip over the console names the keys and the order (`hud.ts drawOrderHint`). A weapon or crew
member picked with the mouse highlights no room until an arrow key is used, so Space still pauses for mouse players.

## Mechanics (sim.ts)

**Power**
- The reactor's bars are split between `shields`, `engines`, `weapons`, `sensors` and `bay`.
- A system's capacity is its level minus its damage.
- Ion locks bars for 5 s.
- When your crew finish a repair, they restore the power you had set.

**Shields**
- Every 2 bars give 1 layer. A layer recharges in 2 s, or faster when the room is manned.
- Each laser or ion shot takes off one layer.
- Missiles go through shields.
- Shields blunt beams by one point of damage per layer.
- An ion shot that hits a shield removes a layer and ionizes the shield room.

**Engines**
- Each bar adds 6% evasion; a manned engine room adds 5% more. The attacker's sensor bars subtract 3% each. Evasion is capped at 50%.
- Powered engines charge the jump drive.
- The Warden **jams** the drive (`FACTION.warden.jamsFlee`), so you cannot flee the finale.

**Weapons**
- A weapon charges while it is powered. The weapons system feeds weapons in slot order.
- Without auto-fire, the target clears after each volley.
- Flak scatters its shots. Beams never miss and sweep 2 rooms.

**Hits**
- Each point of damage costs 1 hull and 1 room bar, and does 15 damage to each crew member in the room.
- A crew member at 0 hp is **down**: they walk to the Bay and come back at 60% hp.

**Crew**
- Crew standing in a damaged room repair it at 0.22 bars/s × skill. Engineers repair ×1.4 and robots ×1.15.
- A manned room gets a bonus (the crew-station bonuses of `state.ship.crew[].station`, `STATION_BONUS` in
  src/systems/upgrades/crew.ts): weapons charge faster (x1.1, +0.05 per skill above 1), shields recharge faster
  (x1.15, +0.1 per skill), engines give more evasion (+5%, +2% per skill), a manned powered sensor room cuts the
  enemy's evasion by another 3% (`TUNE.aimManned`), and a manned Bay heals x1.3 (`TUNE.bayManned`) and starts its
  repair drones at 1 bar. `stationBonus(ship, sys)` returns the live numbers.

**Bay**
- Heals crew inside it: 6 hp/s per bar (x1.3 while manned).
- At 2 or more bars (1 while manned), repair drones also fix systems slowly.

**Crewless ships**
- Hushed, Seeder and Warden hulls have no crew; they repair themselves.

**Raiders**
- Below 25% hull, raiders spool their drive (about 40 s with 2 engine bars). If they get away, the result is `win` with `escaped: true` and half the scrap.

### Your crew

Your crew are you, your robot, your partner and their robot (when `partner.assigned`), and every `state.ship.crew` member. Each starts at their home station:

| Crew member | Home station |
|---|---|
| You | Weapons |
| Your robot | Shields |
| Partner | Engines |
| Partner's robot | Sensors |
| Rescued crew (all of them) | Their `station`; squad and off-duty robots spread over the rooms for this fight |

### Enemy AI (ai.ts)

The enemy AI re-plans every 0.6–1.2 s. Its faction sets the order it fills power in, its target weights and how it uses crew. Each faction targets differently:

| Faction | Targets |
|---|---|
| Hushed | Weapons and shields |
| Raiders | Weapons and engines, then they run |
| Seeders | Shields first |
| Warden | Shields and weapons |

All AI ships:
- fire ion at shields;
- hold a charged gun for up to 2 s so their shots land together;
- send idle crew to damaged rooms.

## Data (data.ts)

**`WEAPONS`** (contract `WeaponDef`, with shop `cost`)

| Weapon | Kind | Power | Charge | Shots | Damage | Cost |
|---|---|---|---|---|---|---|
| `pulse_laser` | laser | 1 | 8 s | 2 | 1 | 30 |
| `burst_laser` | laser | 2 | 11 s | 3 | 1 | 65 |
| `heavy_laser` | laser | 1 | 9 s | 1 | 2 | 55 |
| `ion_blast` | ion | 1 | 8 s | 1 | ion 1 | 40 |
| `missile_pod` | missile | 1 | 11 s | 1 | 2, pierces shields | 60 |
| `beam_cutter` | beam | 2 | 13 s | 1 | 2, sweeps 2 rooms | 70 |
| `flak_burst` | laser, scatter | 2 | 15 s | 5 | 1 | 70 |
| `seeder_lance` | beam | 3 | 16 s | 1 | 3 + ion 1 | 140 |

`WEAPON_EXTRA` holds what `WeaponDef` has no field for: projectile color, flight time, scatter, beam sweep and sound pitch.

**`SHIP_CLASSES`** (contract `ShipClassDef`). There is one entry for every id in `SHIP_CLASS_IDS`. Each entry's sprite id is `ship_<id>`.

| Class | Hull | Reactor | Weapons | Rewards |
|---|---|---|---|---|
| `hushed_drone` | 15 | 5 | pulse | 12–20 scrap, 35% chance of a rescued robot |
| `hushed_picket` | 16 | 7 | ion + pulse | 35% chance of a rescued robot |
| `raider_corvette` | 12 | 7 | heavy + missile | 3 crew; 22–34 scrap |
| `raider_gunship` | 20 | 10 | burst + missile | 2 shield layers |
| `seeder_sentinel` | 18 | 12 | lance + ion + pulse | — |
| `warden_ark` | 45 | 19 | lance + burst + missile + ion | 4 shield layers; jams the drive; the climactic fight before Cantor's Deep |

**Other data**
- `FACTION` holds per-faction battle traits: charge multiplier, self-repair, flee threshold, drive jamming and color.
- `RESCUE_NAMES` and `RESCUE_SPRITES` supply rescued robots. The names are original; the sprites are existing `npc_bot_*` ids.
- Lookups never throw. `weaponDef(id)`, `shipClass(id)` and `isShipClassId(id)` fall back with one warning.

## Headless use and balance

```ts
import { simulate } from '@/systems/shipcombat';
const r = simulate('raider_corvette', state, seed, { maxTime: 300 });
// r: { result: 'win' | 'flee' | 'lose' | 'timeout', escaped, time, playerHull, enemyHull, ... }
```

`simulate()` deep-clones the state, so it never changes it. The player's ship runs on the autopilot (`runAi` for the player side): shields first, then weapons, and crew repair. The result is deterministic per seed.

Run the balance tests with `npx tsx tools/shipcombat/balance.ts [--n 200] [--verbose]`. They check:
- data integrity;
- determinism, and that `simulate()` does not change the state;
- that unknown ids fall back without throwing;
- that a fresh `newGameState()` ship beats the drone (at least 80% of fights) and the corvette (at least 60% counting escapes, and destroys it in at least 50%);
- that the fresh ship loses to the ark (at most 5% wins) without stalemates;
- that a late-game ship beats the ark (at least 40%);
- that fights against the drone and the corvette last 1–3 minutes (median between 55 s and 180 s).

Current numbers over 120 seeds (win rate, median length):

| Ship | vs drone | vs picket | vs corvette | vs gunship | vs sentinel | vs ark |
|---|---|---|---|---|---|---|
| Fresh (`newGameState()`) | 100%, 58 s | 100%, 65 s | 69% (62% destroyed), 127 s | 0% | 0% | 0% |
| Crewed (role + partner) | 100% | 100% | 97% | 0% | 0% | 0% |
| Mid-game (2 shield layers, burst laser) | — | — | — | 98% | 100% | 0% |
| Late game (3 layers, 4 guns, 2 extra crew) | — | — | — | 100% | 100% | 99% |

The autopilot is a fair but simple player. When the corvette tries to escape, it aims at the corvette's engines.

## Building blocks for other code

These come from `@/systems/shipcombat`:

| Export | What it does |
|---|---|
| `createBattle(state, enemy, seed)` | Builds a `Battle` from the state. |
| `step(b, dt, runAi)` | Advances the fight. |
| Orders: `setPower`, `addPower`, `rememberPower`, `setTarget`, `setAuto`, `assignCrew`, `flee` | Change power, aim, auto-fire, crew and jumping. |
| Queries: `effPower`, `capacity`, `maxLayers`, `evasion`, `manning`, `reactorFree`, `canFlee`, `weaponReady` | Read the fight's current numbers. |
| `b.events` | A queue the scene drains every tick: `fire`, `launch`, `shield`, `miss`, `hit`, `ion`, `system_down`, `repaired`, `crew_down`, `flee_ready`, `enemy_escaping`, `end`. |
| `rollLoot(enemy, seed, escaped, takenNames)` | Rolls the loot for a fight. |
| `applyBattle(state, b, enemy, seed)` | Writes the result into the state. The scene calls it; other code does not need to. |
| `healCrew(state, minutes)` | Mends the crew for time spent aboard. |

## Presentation (src/scenes/shipcombat)

**3D view (`view3d.ts`)**
- The backdrop has a nebula, about 420 stars and a far planet. The Warden fight shows a ringed giant instead of the planet.
- Your ship sits on the left and the enemy on the right, as large lit sprites at 16 px per unit. The enemy is mirrored.
- Ship sprite ids are `ship_player` and `ship_<class>`. Until they exist, `placeholder.ts` draws stand-in hulls and logs one warning per id.
- Each ship has a shield bubble (a rim shader) that flashes on hits.
- Projectiles are glowing additive quads. Missiles arc and leave smoke; beams are drawn as stretched strips.
- Impacts produce sparks, smoke, embers and a short point-light flash. Ships that lose their engines start smoking.
- A destroyed ship goes through a chain of explosions. A ship that escapes warps out.
- Hits shake the screen, scaled by the `shake` setting.

**HUD (`hud.ts`)** — laid out against `ui.w` / `ui.h`; the same layout drives pointer hit-testing.
- Each ship: its name above, a segmented hull arc cradled under it (recent damage flashes white and drains), shield pips, evasion, and the raiders' escape bar.
- Room markers (system icon + bar pips) float over each hull: enemy markers are the target picker (reticles, weapon numbers), own markers take crew orders and show crew pips. The enemy's interior (power, crew) is greyed while your sensors are unpowered.
- Crew rail (left): portrait, station icon, hp, DOWN state. A crew too big for one column gets small tiles in 2 or 4 columns
  (`RAIL_TIERS`): station color on top, hp below.
- Bridge console (bottom centre): five system dials (ring gauges), the reactor ring (free bars), weapon cards (charge bar, target, auto), JUMP (drive ring) and AUTO buttons. Narrow windows move the weapon cards to a row above the console.
- Pause button + fight clock top centre; floating combat text, banners, tooltips, the tutorial and the end panel.

**Pixel scale (`view3d.ts`)** — the camera is fitted so one art pixel is one UI virtual pixel (ship_player 160 px, warden_ark 200 px on a 640 x 360 virtual canvas); positions, bob and shake snap to that grid. Ship idle animations play; the player hull swaps to `ship_player_damaged` at 40% hull. Projectiles, beams, muzzle flashes, impacts, ion, smoke, explosions and warp-outs use the `fx_*` sprites (particles only as a fallback). `__game.shipcombat.view()` reports the on-screen sizes.

**Audio**
- Music: `shipcombat`. The scene calls `setIntensity` according to how damaged your hull is.
- Ambience: `space`.
- Sound effects: `ship_laser` (pitched per weapon; beams and flak reuse it), `ship_missile`, `ship_ion`, `ship_hit`, `ship_shield_hit`, `hull_breach`, `system_down`, `system_repaired`, `jump_charge`, `jump_warp`, `explosion_small`, `explosion_big`, `alarm_siren`, `static_burst` and the `ui_*` sounds.
- Jingles: `mission_complete` and `game_over`.

## Testing hooks: `window.__game.shipcombat`

These hooks exist while the scene is active:

| Hook | What it does |
|---|---|
| `snapshot()` | Returns a small JSON picture of the fight. |
| `rects()` | Returns UI rects for pointer tests. |
| `skipTutorial()` | Skips the tutorial. |
| `pause(on?)` | Pauses or resumes. |
| `power(sys, delta)` | Adds or removes power. |
| `target(weapon, sys \| null)` | Aims a weapon, or clears its target. |
| `auto(on?)` | Toggles auto-fire. |
| `crew(id, sys)` | Moves a crew member. |
| `flee()` | Jumps away. |
| `chargeDrive()` | Fills the jump drive. |
| `win()` / `lose()` | Forces an outcome. |
| `continue()` | Leaves the end panel. |

The dev page, `http://localhost:5173/tools/shipcombat/dev.html`, adds `window.__game.shipdev`:

| Hook | What it does |
|---|---|
| `start(enemy, 'fresh' \| 'crewed' \| 'mid' \| 'late', seed)` | Starts a fight. |
| `last()` | Returns the last result. |
| `state()` | Returns the ship state. |

## Boarding (breach.ts, src/scenes/shipcombat/boarding.ts)

Design: docs/BATTLES.md "Boarding". Boarding-capable hulls are listed in `BOARDING` (data.ts): `raider_corvette` and
`raider_gunship` send raider crews, `seeder_sentinel` sends hushed machines. Drones, pickets and the Warden Ark never board.

- **Windows**: a window opens when your shields have sat at 0 layers for `BREACH_TUNE.arm` (2.5 s, longer than one
  layer's recharge) after the first 10 s. Each window gets one roll (`chance` 22%).
- **Warning beat**: a hit plays the siren, a banner and a red "pods inbound" strip with a 3 s countdown. If your
  shields come back during it, the pods glance off (repelled, 25 s cooldown).
- **Aboard**: the sim and orders stop (`boarding` flag; the engagement modal also freezes the scene like the pause
  menu) and `openEngagement(engine, boardingSetup(source, boardingLevel(sector, seed), seed), { worldIndex })` runs.
  The level is the lower half of `SECTOR_LEVELS` for the fight's sector (`ShipCombatParams.sector`, set by travel from
  the jump's destination; otherwise the ship's current world). Reboot is possible for Seeder boarders only.
- **Win**: the fight resumes where it was, plus `boardingSalvage()` scrap. **Lose**: `yield* signalLost(engine, 'boarding')`.
- **Never twice in a row**: after a breach the shields must come back up and 60 s must pass; at most 1 breach per
  fight in sectors 0-1, 2 from sector 2. `breach.ts` has its own RNG, so `simulate()` and the balance numbers are unchanged.
- Rates over 30 seeds (autopilot): fresh ship vs corvette 23% of fights, mid-game ship vs gunship 3%, vs sentinel 20%.
- Check: `npx tsx tools/out/boarding-check.ts [n]` runs `checkBreaches()` (breachcheck.ts): only capable hulls warn
  or breach, shields at 0 on every breach, the cap and cooldown hold, no breach twice in a row, the fight itself is
  unchanged, deterministic, and breaches do happen.
- Hooks on `__game.shipcombat`: `dropShields()`, `breach()` (start the warning), `breachNow()` (land now);
  `snapshot().breach` gives `{ source, phase, count, max, warnT, boarding, sector }`.

Travel events can bring alien boarders too: `src/data/events/defs_e.ts` (outcome `boarding: 'alien'`, built with
`board()`), run by `src/scenes/travel/boarders.ts`.
