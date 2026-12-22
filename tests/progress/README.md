# tests/progress

What a player earns and buys, tested through the game's own scenes (run each with `node --import tsx <file>`):
- `upgrades.test.ts`: every upgrade on sale changes play as its text says; withdrawn ones are refunded once on load.
- `moves.test.ts`: relay and gate XP to level 50 for all four roles, no move skipped; old saves get skipped moves back.
- `landing.test.ts`: a save made on a planet keeps beaten robots beaten; powered-down cradles get no new guards.
- `shops.test.ts`: limited goods at Okafor's counter run out and return only after a jump.
- `trade.test.ts`: the same for a trader met on a jump and for a colony market; Armor Weave in travel events.
- `mend.test.ts`: one old save with every fault `mendSave` repairs, through the real `load()` from an autosave, a numbered
  slot and a kept game; the ship shows every robot; what the Robot Bay's Abilities tab says for each role.
- `routes.test.ts`: star map advice against the fewest jumps found by making every legal one.

`headless.ts` runs the real engine and scenes in Node with the WebGL renderer replaced by a stand-in: nothing is drawn, so
layout, looks and frame rate are not covered.
