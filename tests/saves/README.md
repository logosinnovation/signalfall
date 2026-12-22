# tests/saves

`keep.test.ts`: no save is lost by another one. Older slots, new games, two tabs, full or blocked storage, a page that dies
between two writes, damaged saves, saves from a newer version. Game code on a fake disk.

`screens.test.ts`: the real title and pause menu on the headless engine (`tests/progress/headless.ts`): the player is asked
first, Cancel changes nothing, kept games are on both load screens, and the game that was picked is the one that loads, also
with a second tab saving meanwhile.

`autoplay.test.ts`: `__game.autoplay.runAll()`, the acceptance run, on a page that already holds saves, and with full storage.

`migration.test.ts`: every v1 save in `tests/fixtures/saves/` migrates to the v2 shape with nothing lost (pure
`migrate` and the full `load()` path); a v2 save passes through unchanged. Run with `npx tsx tests/saves/migration.test.ts`.
