# src/data/story: authored beats, comms, shards, hints, banter

Pure TypeScript data and pure helpers. No engine, DOM or three imports; nothing runs at import time. Scene agents turn beats
into `say()` / `choose()` calls with `runBeat`. Tests: `npx tsx tests/events/story.test.ts`.

```ts
import { say, choose } from '@/engine/cutscene';
import { runBeat, getBeat, roleBeat, lighthouseBeat, epilogueBeat, finaleChoiceBeat } from '@/data/story';

function* graduation(): Co {
  yield* runBeat(getBeat('earth_graduation'), {
    say: (l) => say(l.s, l.t),                         // l.s is a registered speaker id or null (narration)
    choose: (prompt, options, opts) => choose(prompt, options, opts),
    cue: (name, arg) => { /* 'music', 'sfx', 'jingle', 'pause', ... (see Cues). Return a generator to wait. */ },
    onChoice: (key, index) => { state.story.flags[key] = index; },   // optional: remember keyed choices
  });
}
```

## The beat format

```ts
type Line = { s: SpeakerId | null; t: string | string[]; mood?: Mood; name?: string };   // one say()
type ChoiceNode = { choice: string[]; branches: Beat[]; prompt?: string; speaker?: SpeakerId; key?: string };
type CueNode = { cue: string; arg?: string | number };
type Beat = (Line | ChoiceNode | CueNode)[];
```

- `s` is one of the 25 speaker ids the game registers (`SPEAKER_IDS`, cross-checked against `src/game/cast.ts` by the tests), or
  `null` for narration (no name tag). `t` may use `{player}`, `{robot}`, `{partner}`, `{c:cyan}...{/c}` and `{p}`.
- `t` as an array = several pages of the same speaker (`say(s, string[])`). Authors write natural prose: the `L()` / `N()` builders
  split anything longer than 2 lines x 52 characters into pages at sentence ends. A say never has more than 3 pages (tested).
- `name` is a display-name override for people without a registered speaker id (the five Lighthouse keepers, Halcyon colonists,
  the Warden node). Build an inline speaker: `{ name: l.name, portrait: 'p_crew_a', voice: 'default' }`. The base id (`crew`, `guard`)
  still picks the voice. Without an override, the registered name shows.
- `mood` is a hint (`happy`, `worried`, `dry`, `static`...). Scenes may ignore it or map it to a portrait expression.
- A `ChoiceNode` plays `branches[picked]` and then continues with the nodes after it, so every branch rejoins the main line.
  `key` is the flag to store the picked index under (`onChoice`). All keys are unique across the game (tested).
- Builders: `L(s, t, mood?, name?)`, `N(t)` (narration), `C(cue, arg?)`, `ask(prompt, speaker, [[option, beat], ...], key?)`.
- The player is never gendered. Juno is "they". Robots are never named in text; use `{robot}`, `{partner}`, or the `partner_robot` speaker.

### Cues (all optional; unknown cues are ignored)
| cue | arg | meaning |
|---|---|---|
| `music` | `MusicId` | switch the music track |
| `sfx` | `SfxId` | play a sound |
| `jingle` | `JingleId` | play a jingle (`role_locked`, `relay_restored`) |
| `pause` | seconds | wait (a beat of silence) |
| `fade` | seconds | fade to black (the night aboard) |
| `give` | item id | give a key item (`radio_half` after Pip's goodbye) |
| `robot_possessed` | none | the robot's eyes turn Warden magenta until the beat ends |
| `ending` | `silence` / `share` / `cancel` | finale branch result: play `ending_silence`, `ending_share`, or return to the field |

## Beat ids (106)

| Where | Ids |
|---|---|
| Earth | `earth_graduation`, `earth_family_goodbye` (Pip's radio, `give radio_half`), `earth_officer_plan`; `EARTH_CROWD` one-liners |
| The Phoenix | `phoenix_intro`, `phoenix_role_<role>` (Castell explains), `phoenix_lock_<role>` (after lock-in), `phoenix_naming_<role>` (before name entry), `phoenix_named_<role>` (robot's first words, uses `{robot}`), `phoenix_banter` (Moreno), `phoenix_landing`, `phoenix_nudge`; `ROLE_CARDS`, `ROLE_OBJECTIVES` |
| Nova Galactica | `nova_suit_issue`, `nova_okafor_again`, `nova_robot_<role>`, `nova_wren_first` / `nova_wren_repeat`, `nova_lin`, `nova_sato`, `nova_gizmo`, `nova_alarm`, `nova_alarm_reminder`, `nova_clock_nudge`; `NOVA_CROWD` (22 crew/guard one-liners) |
| Station X | `stationx_gate`, `stationx_sit`, `stationx_briefing_full`, `stationx_briefing_tight`, `stationx_partner_assign`, `stationx_send_off`, `stationx_strand_nudge` |
| Juno | `juno_meet_<role>` keyed by JUNO's role (the complement of the player's): `junoMeetBeat(partnerRole)`; `juno_ship_arrival` |
| CORA and the ship | `cora_boarding`, `cora_sleep`, `cora_wake`, `cora_lock_1..4` (Command-lock lines, `commandLockBeat(n)`), `cora_free_navigation`, `cora_ship_name`, `cora_low_fuel`; `CORA_QUIPS` |
| Halcyon | `halcyon_descent`, `halcyon_brandt_intro`, `halcyon_tamsin`, `halcyon_mid`, `halcyon_restore`, `halcyon_after_restore`, `halcyon_command_grants` (Free Navigation); `HALCYON_COLONISTS` |
| Lighthouses | `lh_<mireth\|kessler\|pyre\|verdance\|ashfall>_<arrival\|mid\|restore>` (`lighthouseBeat(world, stage)`) |
| Reveal and finale | `triangulation`, `triangulation_robot_<role>`, `quiet_jump`, `cantor_arrival`, `cantor_fragments_<none\|some\|enough>` (`cantorFragmentsBeat(n)`), `finale_warden`, `finale_choice` / `finale_choice_locked` (`finaleChoiceBeat(n)`), `ending_silence`, `ending_share`, `pip_final_silence` / `pip_final_share` (`pipFinalBeat(ending)`) |
| Epilogues | `epilogue_<role>_<done\|notdone>` (`epilogueBeat(role, done)`); `done` = `state.story.roleObjective.done` |

`getBeat(id)` never throws: an unknown id returns one narration line `[missing: id]` and warns once.

## The truth, in the order the Lighthouses reveal it (any three of five work)
Mireth: the Hush has a bearing (east, 096). Kessler's Drift: hushed machines are protecting people. Pyre: something sings, the Seeders
called it the Choir. Verdance: the Choir is alive and human radio has been a shout in a quiet room. Ashfall: the Warden speaks (first
clear words, "too loud"). The triangulation beat then names Cantor's Deep. The Choir is not named before Pyre; the Warden not before
Ashfall. Early beats (Earth, Phoenix, Nova, Juno, boarding) never name the Hush, the Choir, the Warden or the Seeders (tested).
Before Station X the role objectives use neutral titles; after the briefing, switch to `ROLE_OBJECTIVES[role].late`.

## Comm fragments (`comms.ts`) and data shards (`shards.ts`)
- 34 `COMMS`: `source` = `station_x` | `console` | `planet`; `stage` 0..4 (before Halcyon, Free Navigation, 1+ Lighthouse, triangulated or in The
  Quiet, Cantor's Deep). Planet fragments carry a `worldIndex` (1 Halcyon, 2..6 the Lighthouses, 499 Cantor) or a `sector`; console fragments
  carry a `sector`. `commStage({ halcyonRestored, lighthouses, inQuiet, atCantor })` and `pickComm({ source, stage, sector?, worldIndex?, heard? }, rngNext)`.
  Pages are broken text (`...`, `--`, `*static*`); play them as `say('comms', pages)` with the static sfx.
- 42 `SHARDS`: kinds `colonist`, `seeder`, `pathfinder`, `command`; each has `stage`, `sector` and 1..3 pages. The four Pathfinder clue notes
  (`clue: 0..3`, trail order, outward) belong to the Scout's four clue worlds: `pathfinderClueShard(i)`. `pickShard(rngNext, sector, stage, ownedIds)`
  never hands out clue notes and returns null when everything is owned.

## Hints and banter
- `HINTS[robotRole][context]` (26 contexts: the 8 gate types, engage, field (ability keys on units), low health/integrity/energy, relay, tuning, guardian, explore,
  fragment, rescue, role objective, hazard, hushed, idle, lost, ship, galaxy). `getHint(role, ctx, n)`; `gateContext(gateType)`. Gate hints follow
  `GATE_SOLUTIONS` (tested): they name the robot's own answer, or send the player to Partner Assist (`{partner}`).
- `BANTER[junoRole]`: 56 lines (Juno as `partner`, their robot as `partner_robot`), 11 contexts. `pickBanter(role, ctx, n)`.

## Credits
`CREDITS` / `creditsText()`: "A game by The SIGNALFALL team", "Created from the brief by Prox". No other real names.

## Writing rules enforced by tests
ASCII only; no unknown `{...}` tokens; no gendered address for the player (son, sir, he/she for Juno...); no franchise terms; every say page fits
2 lines x 52 characters; at most 3 pages per say; choice options at most 48 characters.
