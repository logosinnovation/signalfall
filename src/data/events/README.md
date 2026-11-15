# src/data/events: travel events

94 `EventDef`s (84 random plus 10 chain-only steps) and the pure helpers a travel scene needs. No engine imports, no side effects at import.
Tests: `npx tsx tests/events/events.test.ts`.

```ts
import { pickEvent, availableChoices, resolveChoice, applyOutcome, getEvent, nextEvent } from '@/data/events';

const ev = pickEvent(() => rng.next(), sector, state);          // EventDef | null  (sector = current world's SectorId)
const menu = availableChoices(ev, state);                       // [{ index, label: '[Engineer] Re-seat the coupling.', enabled, reason, gated }]
const out = resolveChoice(ev, menu[i].index, () => rng.next(), state);   // ResolvedOutcome (neutral, choiceIndex -1, if unmet or bad index)
const applied = applyOutcome(state, out);                       // mutates state; returns { text, combat, next, delta, summary: ['+25 scrap', ...] }
if (applied.combat) startShipFight(applied.combat);             // a SHIP_CLASS_IDS id
else if (applied.next) show(nextEvent(out));                    // chains
```

- **Selection**: weight / (1 + times seen), never the same event twice in a row (`state.ext['events.last']`, `state.ext['events.seen']`). Tags:
  `chain` (only via `next`), `once`, `phase:N`, `lh:N`, `flag:x`, `noflag:x`, `role:r`; everything else is a category label
  (`distress derelict merchant anomaly patrol refugee relic raider storm nebula quiet sector hush`).
- **Choices**: a role-gated option is hidden for other roles. Item / crew / system / scrap / fuel requirements show greyed with a reason.
  Every event has at least two options with no requirement, so every role always has something to pick (tested).
- **Outcomes**: negative numbers are costs. Any outcome that spends scrap, fuel or an item sits behind a matching requirement (tested).
  `applyOutcome` floors scrap and fuel at 0, keeps hull and health at 1 or more (events never kill), sends `fuel_cell` straight to ship fuel,
  adds crew as rescued robots (`CrewMember` with an `npc_*` sprite and a unique name), sets the outcome `flag` and an `ev_seen_<id>` flag.
  Events never grant key items (no Choir Fragments, radio, keycards).
- **Combat tiers** (tested): hushed_drone and raider_corvette anywhere; hushed_picket from sector 1; raider_gunship from 2; seeder_sentinel from 3;
  warden_ark only in The Quiet.
- **Spoilers** (tested): the Choir is not named in sectors 0-2, the Warden only in The Quiet, Seeders not in the Near Reach.
- **Coverage** (tested): every sector has at least two events with a gated option for each of [Engineer], [Scout], [Scientist] and
  [Military Contractor] (sector 4, The Quiet: 14 / 15 / 17 / 6); 23 events can appear in sector 4, 8 of them Quiet-only approach events;
  17 item-gated, 6 crew-gated and 5 system-gated events; 16 events can start a ship fight; chains up to 3 steps deep.

## Chains
Distress `dist_child_radio` > `chain_child_radio_two`; `dist_false_beacon` > `chain_bait_ambush`; `mer_robot_tinker` > `chain_tinker_commission`;
`ref_lighthouse_family` > `chain_family_escort` > `chain_family_gift`; `hp_listening_post` > `chain_post_reboot`;
`rel_survey_probe` > `chain_probe_signal` > `chain_probe_vault`; `q_threshold` > `q_dead_air` > `q_listening_dark`.

## Alien boarders (defs_e.ts)
Four events where something living gets aboard: `brd_hold_scratching` (sectors 0-2), `brd_hull_mites`, `brd_warm_pod` and
`brd_vent_hum` (1-3), tag `boarders`. An outcome built with `board(text, extras)` carries `boarding: 'alien'` (EventOutcome has
no slot for it; `boardingOf(outcome)` reads it) and `applyOutcome` returns it as `AppliedOutcome.boarding`. The travel scene then runs
an engagement aboard with `boardingSetup('alien', level, seed)` at the destination sector's level: win and the jump goes on, lose and
Signal lost takes over. Every role has a non-fight way out, and choice 0 never fights (autoplay takes the first open choice).
