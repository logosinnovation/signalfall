# tests/shipcombat

Run each with `npx tsx` (Node, no browser):
- `crew.test.ts`: what a fight leaves behind. Squad, duty stations and hp stay valid after a win or an escape (400 random
  rosters and orders), older damaged saves are put right, and every robot aboard takes part.
- `controls.test.ts`: the real `shipcombat` scene driven by key codes, a gamepad and clicks. The confirm key gives the
  order the screen names, and the crew rail reaches everyone at several window sizes and crew sizes.
- `travel.test.ts`: whole jumps through the real `travel` and `shipcombat` scenes. Beating the Ark opens the way wherever it
  happens, and wounds mend on the way.
- `night.test.ts`: a night in the bunk of the real `ship` scene. The wounded wake healed, and the slot list names what each
  slot holds, refuses a save from a newer version and asks before it replaces a damaged one.
`rig.ts` runs the fight and travel scenes with stand-ins for the renderer, art and canvas; the ship scene runs on
`tests/progress/headless.ts`. `harness.ts` is the tiny assertion helper.
Balance numbers are checked by `tools/shipcombat/balance.ts`.
