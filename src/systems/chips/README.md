# src/systems/chips — Routine Chips

Pure TypeScript (no engine/DOM). A Routine Chip teaches one move; it is pressed at the Fabricator (ship) from salvage
components and scrap. Import from `@/systems/chips`. Tests: `npx tsx tests/ship/chips.test.ts`.

## Catalog (`catalog.ts`)
- A curated set of shared moves per type (6-7 each: light, mid and heavy hits plus utility). Never signature moves,
  never 0-cost basics. `allChips()` (sorted by type, tier, power), `chip(idOrMove)`. Chip id = `chip_<moveId>`.
- Tier from power: < 55 = 1, 55..69 = 2, 70+ = 3 (status moves are tier 1).
- Cost: scrap 20 / 35 / 60 + the type's component (`CHIP_COMPONENT`: kinetic Servo, thermal Coolant Cell, cryo Optic
  Lens, ion Capacitor, signal Antenna Array) x1 / x2 / x2, and a Logic Core at tier 3.
- Robot level needed: 5 / 12 / 22 (`TIER_LEVEL`).

## Rules (`rules.ts`)
- A robot can run a chip when the move's type is one of its species' types, or the chip is a universal utility
  routine (Reinforce, Smoke Screen, Weak Point).
- `chipStatus(state, uid, chipId)`: `ok | known | type | level | parts | unknown`; `chipStatusText` is the player line.
- `teachChip(state, uid, chipId, forget = -1)`: pays and teaches. With 4 moves known, `forget` names the slot to
  overwrite; a robot always keeps at least one 0-cost move (`forgettable(moves)`). uid = `'lead'` or a crew id; writes
  through the battle save bridges (`unitOf`/`writeUnit` in `src/systems/upgrades/bayrepair.ts`).
