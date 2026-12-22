# src/ui/battle — the engagement screen

The side-on standoff screen that runs an engagement turn by turn. Design: `docs/BATTLES.md`; rules and state machine:
`src/systems/battle`. Import `openEngagement` from `@/ui/battle` (not re-exported by `@/ui`).

```ts
const res = yield* openEngagement(engine, setup, { worldIndex });   // res.outcome: 'win' | 'lose' | 'withdrew'
if (res.outcome === 'lose') yield* signalLost(engine, 'squad');      // the caller runs Signal lost (src/game/signal.ts)
```
`openEngagement` writes the result into the live `GameState` (integrity, XP, levels, moves, items, salvage, rebooted
crew, Signal Index) before it returns. With `opts.auto` or `engine.fast` it skips the screen and resolves the engagement
with the greedy policy (autoplay, tests).

## Files
| File | What |
|---|---|
| `index.ts` | `openEngagement`, `activeEngagement`, `EngagementOpts` |
| `modal.ts` | the modal: owns the `BattleState`, a display copy, the command bar and the beat runner |
| `flow.ts`, `intros.ts`, `captain.ts` | the script: entry sweep and static wipe, enemy arrival by kind, raider captain plate, turn loop, exit |
| `beats.ts`, `beats2.ts`, `banner.ts`, `fxplay.ts` | one animation beat per `TurnEvent`, boss and Warden banners, move effects |
| `stage.ts`, `scale.ts`, `layout.ts`, `sprite.ts` | the standoff: backdrop at 3x, robots on the horizon, a per-sprite whole-number robot scale (about 27% of the screen height; Guardians, Lighthouse Guardians and the Warden larger) |
| `hud.ts`, `cards.ts`, `entries.ts`, `menu.ts` | panels, reserve chips, the command bar (`Moves · Command · Items · Swap · Withdraw`), greyed entries with reasons, keyboard / gamepad / mouse. Withdraw is hidden when the engagement does not allow it |
| `results.ts`, `xpanim.ts` | results card: XP bars, level ups, salvage, rebooted robot, new Index entries |
| `freeze.ts`, `audio.ts`, `co.ts`, `view.ts`, `model.ts` | freeze the scene while open, safe audio wrappers and battle music, a tiny coroutine runner, shared view state |
| `debug.ts`, `debug2.ts` | `window.__game.battle`: open sample engagements anywhere and drive the real screen |

Keys: arrows move the cursor, confirm / cancel as everywhere, 1-4 pick a move (they also open Moves from the bar), right
click goes back. A forced page (swap after a power-down, learn a move) cannot be backed out of; every other page can,
however it was opened (a number key opens Moves even when its slot is empty or too expensive).
Art comes from `src/art/battle` (backdrops, part overlays, move effects, icons); audio ids from `src/contracts/audio.ts`
(`engagement`, `guardian`, `warden`).
