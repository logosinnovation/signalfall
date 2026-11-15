# tests/saves

`migration.test.ts`: every v1 save in `tests/fixtures/saves/` migrates to the v2 shape with nothing lost (pure
`migrate` and the full `load()` path); a v2 save passes through unchanged. Run with `npx tsx tests/saves/migration.test.ts`.
