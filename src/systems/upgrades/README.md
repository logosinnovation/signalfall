# src/systems/upgrades: robot, ship, suit and crew upgrades

Pure TypeScript (no engine, DOM or three): every function takes the `GameState` and mutates it, and returns
`{ ok, reason? }` (`reason` is a short player-facing line). Nothing throws. Import from `@/systems/upgrades`.
Self-check (Node): `npx tsx src/systems/upgrades/check.ts`.

The ship scene (`src/scenes/ship`) is the only UI: Robot Healing Bay (robot), Fabricator (ship, weapons, hull, suit),
Comms, Crew Roster (duty board and the station consoles) and Cargo.

## Costs (`common.ts`)
`Cost = { scrap, items: { itemId: n } }`. `canAfford`, `missing` (what is short, as text), `pay`, `tryPay`, `costText`.
Components (`ITEMS` in `src/contracts/gameplay.ts`) decide what an upgrade needs, so "what a component does depends on
the component":

| Component | Used for |
|---|---|
| Servo | Engines, Chassis Mk II, Engineer ability tiers, Missile Pod, Plating II |
| Capacitor | Shields, Weapons, Reactor, Power Cells, lasers |
| Alloy Plate | Shields, Chassis, hull repair (+5 hull), plating, robot repair (+15 integrity), Flak |
| Optic Lens | Sensors, Scientist ability tiers, Beam Cutter, Seeder Lance |
| Coolant Cell | Engines, Weapons, Power Cell Mk II, Military ability tiers, Heavy Laser, Beam Cutter |
| Logic Core | Bay, every ability tier |
| Antenna Array | Sensors, Scout ability tiers, Ion Blast |
| Biogel | Bay, robot repair (+30 integrity) |
| Quantum Coil | top tiers (Chassis/Cell Mk III, system levels 6+, Sensors/Bay 3+, reactor milestones, Plating III, Seeder Lance) |

## Robot (`robot.ts`) — ids in `state.robot.upgrades`
- Repairs: `repairRobot(state, 'biogel' | 'alloy')` (+30 / +15 integrity per item), `repairFull(state)` (fewest items).
- `chassis_1..3`: +15 / +15 / +20 `integrityMax` (levels 1 / 3 / 6). `cell_1..3`: +15 / +15 / +20 `energyMax` (levels 1 / 4 / 7).
  Buying raises both the max and the current value. Each tier needs the previous one.
- Ability tiers, for each robot ability of the robot's role (`ABILITIES` with `owner: 'robot'`):
  - `ab_<abilityId>_1` "Tuned" (robot level max(2, unlockLevel)): cooldown x0.8, energy x0.85.
  - `ab_<abilityId>_2` "Mastered" (robot level min(10, max(5, unlockLevel + 3)), needs tier 1): cooldown x0.65, energy x0.75,
    power x1.25, duration x1.5, plus the per-ability extra in `ABILITY_MASTERY` (text).
  - Cost: Logic Core + the role component (`ROLE_COMPONENT`: Engineer Servo, Scout Antenna, Scientist Lens, Military Coolant).

### `robotStats(state): RobotStats` (pure read model for combat and HUD)
`level, xp, xpNext, xpLevel, integrity, integrityMax, energy, energyMax, chassis (0..3), cell (0..3), bonusIntegrity,
bonusEnergy, standby (integrity 0)`, and `abilities[]` with, per ability: `tier (0..2), unlocked, baseCooldown, baseEnergy,
cooldown, energy, cooldownMul, energyMul, powerMul, durationMul, mastery`.

**For the field-combat owner:** use `abilityStat(state, def)` (or `robotStats(state).abilities`) and apply
- `cooldown` (seconds) and `energy` instead of `AbilityDef.cooldown` / `.energy`;
- `powerMul` to damage, heal and shield strength;
- `durationMul` to effect durations and ranges (turret life, stasis, bubble, recon range, weather area);
- the `ABILITY_MASTERY[id]` extra when `tier === 2` (e.g. Repair also restores 10 own integrity; Construct costs 1 less scrap).
Integrity/energy maxima are already in `state.robot` (no extra work).

## Ship (`ship.ts`) — Fabricator
- Systems (`state.ship.systems[id].level`): `upgradeSystem(state, id)`. Max: Shields/Engines/Weapons 8, Sensors/Bay 4.
  Cost `systemCost(id, level)`: 20 + 15 x level scrap, the system's main component (ceil(level/2)), its second component
  from level 3, Quantum Coil at 6+ (Sensors/Bay at 3+). A free reactor bar is put into the system straight away, and the
  system's damage is cleared. Components: Shields Capacitor+Alloy, Engines Servo+Coolant, Weapons Coolant+Capacitor,
  Sensors Lens+Antenna, Bay Biogel+Logic.
- Effects (`systemEffect`) match `src/systems/shipcombat`: 2 shield bars = 1 layer, 6% evasion per engine bar, weapon bars,
  sensors cut enemy evasion 3% per bar and show interiors at 2+, bay heals crew and runs repair drones at 2+.
- Reactor: `upgradeReactor` (+1 bar, max 20; `reactorCost`).
- Hull: `repairHullScrap(state, points)` (2 scrap per point), `repairHullAlloy` (+5 hull per Alloy Plate),
  plating `plating_1..3` in `state.ship.mods` (+5 / +5 / +8 `hullMax`, `buyPlating`).
- Weapons (`state.ship.weapons`, max 4 hardpoints, power in slot order): `buyWeapon` (scrap = `WeaponDef.cost` plus
  `WEAPON_COMPONENTS`), `sellWeapon(slot)` (50% scrap back; the last weapon cannot be sold), `promoteWeapon(slot)`.
  Blueprints unlock by story stage (`WEAPON_STAGE`): start Pulse/Heavy/Ion, Free Navigation Burst/Missile, 1 Lighthouse
  Beam/Flak, triangulated Seeder Lance.

## Suit (`suit.ts`)
- Mods (`SUIT_MODS`, ids in `state.player.suit.mods`): `buySuitMod`. `suitDamageMul(state)` = 0.8 with Armor Weave.
- Paint (`SUIT_PAINTS`, 12 colours, `state.player.suit.color`): `applyPaint`. Free for your role colour, else 5 scrap.
  Cosmetic: `playerLook()` reads the colour, so the suit changes in play (the scene calls `refreshLook` + `emitChange`).

## Crew (`crew.ts`)
`state.ship.crew[].station` (null = off duty). `assignStation`, `cycleStation` (shields, engines, weapons, sensors, bay,
off duty), at most `STATION_CAP` (2) rescued crew per station. Ship combat starts each crew member in their station room
and treats them as manning it (`STATION_BONUS` text: shields recharge, +5% evasion, weapons charge, sensors, bay healing).

## Squad (`squad.ts`) — wave 4
`state.squad` holds up to 2 crew ids beside the lead (`state.robot`, always first). `normalizeSquad` drops unknown ids and
duplicates and caps at 2. `addToSquad`, `setSquadSlot(state, slot, id)` (a member moved to the other slot swaps),
`clearSquadSlot`, `removeFromSquad`, `swapSquad`, `inSquad`, `renameRobot(state, uid, name)` (uid `'lead'` or a crew id;
1..12 chars). A robot joining the squad leaves its duty station; `dutyCost(state, id)` says what the ship loses.
`assignStation` with a station removes that robot from the squad (the reverse rule).

## Robot Bay repairs for every robot (`bayrepair.ts`) — wave 4
Engagement-scale integrity for any robot: `unitOf(state, uid)` / `writeUnit(state, unit)` go through the battle save
bridges (the lead's field integrity is mapped by ratio). Planet goods: Biogel +40%, Alloy Plate +20%, Sample +10% of the
robot's max (`BAY_REPAIRS`); each repair also clears the status. `repairUnit(state, uid, item)`, `repairPlanFor`
(fewest items from storage), `repairUnitFull`, `integrityOf`, `robotUids`. The older lead-only `repairRobot` /
`repairFull` stay for compatibility. Tests: `npx tsx tests/ship/squad.test.ts`.
