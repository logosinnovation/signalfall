# tests/battle

Node tests for the engagement engine (`src/systems/battle`). Run each with `npx tsx tests/battle/<name>.test.ts`.
- `data.test.ts`: moves, traits, type chart, kits (fast).
- `engine.test.ts`: determinism, legal actions per phase, reboot odds, withdraw rules, damage and statuses (fast).
- `species.test.ts`: the species table (indexes pinned, every hushed and wildlife species placed on a real world) (fast).
- `originality.test.ts`: no banned vocabulary (`BANNED_TERMS`) in `src/` (fast). Docs are not scanned; keep them clean anyway.
- `apply.test.ts`: `applyEngagement` (win/lose/withdraw, items, salvage, rewards, rebooted crew, Index, stats),
  `applySignalLost` (50% floor, scrap −10%, nothing else lost) and the Training Sim rules (fast).
- `rules.test.ts`: charged moves paid once, "No effect." does nothing, Scan names only real weaknesses, first strikes respect immunity (fast).
- `mapscan.test.ts`: on the planet map, scanned nameplates name only real weaknesses and the first strike toast says what the
  engagement really starts with, for every species (fast).
- `stalemate.test.ts`: every engagement ends (Sentinel kit, last-resort move, wear), and ordinary fights never see wear (fast).
- `robotids.test.ts`: every robot has its own id; `repairRobotIds` on saves that hold twins (fast).
- `menu.test.ts`: the command bar driven through the real input latch: number keys never trap the cursor (fast).
- `balance.test.ts`: seeded greedy simulations; each L1 starter mashing move 1 beats every Halcyon species at L2 and the
  tutorial ≥90%; Halcyon winnable by every starter at level 1 (slow, minutes).
- `bosses.test.ts`: Lighthouse Guardians, the Warden and boarding win rates (slow, minutes).
`harness.ts` is the assertion helper; `halcyon.fixture.json` pins Halcyon's encounters (regenerate only on purpose with
`tools/battle/halcyon_snapshot.ts`).
