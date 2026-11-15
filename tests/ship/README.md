# tests/ship

Pure tests for the ship's robot systems (run each with `npx tsx`):
- `squad.test.ts`: squad slots (set / clear / reorder / normalize), the station rule, rename, Robot Bay repairs.
- `chips.test.ts`: Routine Chip catalog (no signatures or basics, every type covered, costs) and teaching rules.
- `threat.test.ts`: galaxy threat tags, every world's band and Guardian level, squad level.
`fixture.ts` builds a small v2 save (Engineer lead + three crew robots); `harness.ts` is the tiny assertion helper.
