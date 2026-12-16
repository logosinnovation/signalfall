# SIGNALFALL development record

## Phase 0 · 2026-12-16

**Current work** — Establish the creative vision with the director. No gameplay, art or narrative changes approved. The original [design](../GDD.md), [flow](../FLOW.md), [battle design](../BATTLES.md) and [status](../../STATUS.md) describe the inherited project. Preserve them as historical references. Record explicit revisions here.

### Production reference

- [Successful Pages run](https://github.com/logosinnovation/signalfall/actions/runs/43759917287) at commit `fd65df24240f016753315ada22346381910eef24`, tree `da38dd6dd823f964cf575c82b5cd8f78b2453783`, 538 tracked files. Archive branch `archive/production-2026-12-16` marks the source. The SHA is the reference if a branch moves. This is a same-repository snapshot. Browser saves and hosted artifacts are separate.
- To reproduce in isolation, use `git worktree add --detach ../signalfall-baseline fd65df24240f016753315ada22346381910eef24`. In that directory run `npm ci` and `npm run build` with Node 22 as in Pages. Open dist/index.html in a fresh browser profile. Never test migrations against a player's only save.
- For rollback on redevelopment, revert the offending commit on a new branch, run verification and submit a PR. Production recovery requires separate authorization. Do not reset main.

### Decisions and ownership

| ID | Status | Decision and rationale |
| --- | --- | --- |
| 001 | Director mandate | Keep production intact. Director decides significant creative changes. Favor originality, craft, agency and emotional investment over speed and volume. |
| 002 | Lead decision | Use redevelopment as integration base. Keep existing Three.js, TypeScript, code-generated assets and single-file build while evaluating direction. No technical case for a rewrite yet. |
| 003 | Open | Which experience must survive redevelopment, and what would the player do that demonstrates it? |

For each decision append date, owner, alternatives, reason, player consequence and what would prompt reconsideration. Link implementation and evidence. Follow [assignment rules](../../AGENTS.md).

### Verification

Use Node 24 for development. Run `npm ci` then `bash tools/verify-redevelopment.sh`. This builds with type checking, checks the offline output exists, runs each two-level test suite including full galaxy generation, then checks art and audio. Inspect any warnings. A passing build cannot assess how a scene feels.

For future playable changes, record browser, controls, role, seed, save version and observed outcome. Check new game, first encounter, squad recovery, save/reload and offline startup. For story or progression changes exercise both endings using [the existing harness](../FLOW.md) and manually play the affected choice. Attach before/after captures for visual changes. Distinguish automated results from hands-on play.

### Creative session · open questions

The inherited pitch gives the player a named robot, a home ship and 500 worlds gone quiet. The first design risk is whether players care about returning to even one of those worlds. Scale alone cannot answer that.

1. Ask the director for one moment a player would tell a friend about. Identify the feeling, the player's action and the consequence.
2. Identify what existing players must recognize and what can change. Discuss the tension between discovering the silence, protecting a companion and rebuilding a community.
3. Agree on a short player promise, creative boundaries and a small playable test. Before implementation, describe what an unprompted playtester might do or remember that would support or challenge the idea.

Next owner — lead records the director's response and presents a proposed direction with tradeoffs. No prototype commissioned.
