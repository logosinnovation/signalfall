# Graphics brief

Written 2026-12-22 from the director's graphics document. It replaces the visual targets in [the style guide](../STYLE.md) once approved. Until then the inherited rules still govern the game code.

**Status.** The brief below is the director's direction. Stylized 3D is under consideration by the director and is being tested outside the repository. Items marked *lead* are proposals.

## What is wrong today

- Quality is far below the director's reference games.
- Characters look alike. Robots lack originality and meaningful visual evolution.
- Planets lack identity, stories and components of their own.
- The ship interior looks like an apartment.
- Environments feel boring and not interactive enough.

## Aim

1. Every important character is recognizable before their name appears.
2. Every major robot family is desirable to discover.
3. Every significant planet is worth exploring.
4. The ship is a working spacecraft and a home.
5. Progress is visible.
6. Places tell their history and their mysteries.
7. The game has an identity of its own.
8. Players want to spend time looking, exploring and interacting.

Artistic direction decides what the player sees. Procedural generation supports it.

## References and what we take from each

Qualities only. No characters, layouts, names or assets.

| Reference | Quality |
| --- | --- |
| Pokémon HeartGold and SoulSilver | Readable characters, proportions, silhouettes |
| Pokémon Black 2 and White 2 | Environmental detail, architecture, settlements |
| Octopath Traveler | Light, shadow, atmospheric depth |
| Sea of Stars | Environmental personality, color, handcrafted detail |
| Eastward | Personality through movement, environmental storytelling |
| Mega Man Battle Network | Mechanical design, distinct robot identities |
| FTL | Functional ship layout, connected systems |
| Starbound | Science-fiction atmosphere, varied planets, ship interiors |

## Characters

Tell people apart by silhouette, proportions, posture, clothing, equipment, hair, walk and personality. Recoloring one body is not enough.

| Role | Look |
| --- | --- |
| Engineer | Utility harness, reinforced clothing, tools, heavy boots |
| Scientist | Instruments, scanner, light technical clothing |
| Scout | Light kit, compact pack, agile posture |
| Military contractor | Armor, heavy silhouette, disciplined movement |
| Pilot | Flight suit, communications gear, distinctive helmet |
| Mechanic | Work clothes, exposed tools, goggles, worn kit |

Characters need their own walk, idle, work, turn and reaction movement, and they interact with robots and places. A mechanic at a machine should look like they are working.

## Robots

The most important part of this brief. Before drawing a robot, answer: why was it made, for what job, for which environment, what happened to it since, how has its environment shaped it, how has it been changed, and what could it become?

**Families by job.** Mining, agriculture, construction, environmental management, transportation, medical, scientific research, exploration, communication, colony protection, waste management and terraforming. The original job stays readable even after great change.

**Adaptation by environment**

| Environment | Physical change |
| --- | --- |
| Desert | Solar wings, moisture collection, heat shedding |
| Ice | Thermal generators, insulation, reinforced limbs |
| Ocean | Amphibious propulsion, streamlining, pressure structure |
| Volcanic | Ceramic armor, heat shielding |
| Jungle | Climbing limbs, jointed appendages |
| Crystal | Resonance growths, specialized senses |
| The Quiet | Unfamiliar architecture |

A player should be able to look at a robot and guess where it came from and what it does.

**Seven stages of change.** Standard, disconnected, adapted, distorted, resonant, transformed, awakened. Names are working terms. More change is not more evil. Some are dangerous. Others are curious, territorial, protective or cooperative.

**The player's own robot** changes visibly, so the player can look back and see how far it has come. Mechanics undecided.

**Quality over quantity.** The director's working number is about 200 robots in all, updated 2026-12-22. The source document suggested around 80 families, against 434 species today that look alike. Each family has a silhouette, a job, characteristic movement, a personality, adaptations, visible progress and its own battle presentation.

## Planets

A new palette with scattered objects is not a new world. A significant planet has a history, architecture, conditions, robots, a purpose, a culture, mysteries, things to do and lasting consequences. Buildings show their function and how people survive there.

- **Halcyon.** Populated and working. The consequences of lost contact are starting to show.
- **Vesper.** An abandoned farming colony. Fields are perfect, irrigation runs, robots keep working, homes are empty, and robots wait outside the homes of the people they served. Why are the fields kept, where did everyone go, and why do the robots wait?
- **Outer frontier.** Unfamiliar machinery and increasingly unusual robots.

## Ship

| Deck | Name | Purpose |
| --- | --- | --- |
| 1 | Command | Bridge, navigation, communications |
| 2 | Operations | Mission planning, science, ship management |
| 3 | Habitation | Crew quarters, dining, recreation |
| 4 | Robotics | Storage, repair, upgrades, development |
| 5 | Engineering | Power, propulsion, life support |
| 6 | Hangar | Landing craft, cargo, deployment |

Show hull structure, bulkheads, mechanical doors, airlocks, working stations, moving machinery and crew at work. Each deck has its own mood. An observation deck looks out on the planet below and changes with every world. Upgrades, damage, repairs, robots and discoveries appear aboard over time.

## Light

Keep and build on today's directional light, shadows, glow, depth and color mood. Light identifies a place and never hides what the player needs to read.

## Battles

Battles have their own presentation with more detail, distinct poses, individual attacks, visible adaptations and stronger bosses.

## Lead notes on moving this to 3D

- **Replaced.** The sprite sizes and sprite sheets in the source document become models, rigs and animation. The reasons behind them (readable silhouettes, room for detail, expressive movement) still apply.
- **Easier in 3D.** Visible change by stage, environment parts, turning a robot around, battles inside the world, a ship you can see through, and a planet outside the window.
- **Harder in 3D.** Expressive people, a distinctive look, and performance in a browser.
- **Pipeline.** Models can be sculpted by script in Blender and exported for the game. A trial install ran here and exported a model. This would replace the rule that all art is drawn by TypeScript. The offline single file remains possible and its size limit needs testing.
- **Scale.** 12 jobs, 7 environments and 7 stages make 588 combinations. *Lead:* sculpt each family by hand, then build environments and stages from designed parts and growth, with hand-finished versions of the important ones. See session 14 in [the record](README.md) for how 200 could break down.
- **Gap.** The current Crawler is a maintenance robot and maintenance is not on the job list. *Lead:* add it. Maintenance is what the outer worlds lost.
- **Fit with the story.** Stage says how far a robot has changed. The story also needs how it happened: taken over, merged, or merged by choice. *Lead:* show these separately, so two robots at the same stage can look and behave differently.
- **Worlds.** The director's working number is 50 fuller planets in place of 500 generated ones, updated 2026-12-22.
