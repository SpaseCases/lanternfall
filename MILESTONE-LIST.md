# Lanternfall: build order (2026-12-21)

**Where:**
- ☁ **Duet:** Duet builds it, checks its own work, and you merge the pull request on GitHub.
- 📷 **Duet sends screenshots:** Duet sends the screenshots its row lists when it's done.
- 🖥 **PC:** built on this PC.

## Done

| # | Milestone | Where |
|---|---|---|
| 1 | First playable version | 🖥 PC |
| 2 | Raiders finding their way through walls | ☁ Duet |
| 3 | Choosing the look, crowd speed test | 🖥 PC |
| 3b | Darker characters | 🖥 PC |
| 3c | Look polish, seasons, graphics settings | ☁ Duet, then PC |
| 4 | First-person general (plus follow-ups 4b, 4c, 4d) | 🖥 PC |
| 5 | Economy | ☁ Duet, then PC |
| 6 | Regions and territory | 🖥 PC |
| 6b | Land generator | 🖥 PC |
| 6c | Rules on the new land | 🖥 PC |
| 6d | Look of the land | 🖥 PC |
| 6e | Forester | ☁ Duet |
| 7 | Army and squads (still needs a play test: raise a squad, clear a bandit camp, claim the region) | ☁ Duet |
| 7b | Asset and socket viewers, shield fix | 🖥 PC |
| 7c | Placing grid, walls, gates, roads | ☁ Duet |
| 7d | Trackpad and troop controls | 🖥 PC |
| 7e | Hills, creeks, bigger trees, clearer ore | ☁ Duet |
| 7f | Camp start, slower claiming, battle spoils | ☁ Duet |
| 7i | Lights and night defence | ☁ Duet |
| 7j | Standing on towers and stone walls | ☁ Duet |

## To do

**Next:** 9b on Duet (then 9c), 7g on the PC. 7h and 8 wait for 7g's horses.

| # | What | Where | Model and effort |
|---|---|---|---|
| 7g | Horse, deer, other animals, riders | 🖥 PC | Opus 5.6 high |
| 7h | Pikemen, knights, archers, cavalry, scouts | ☁ Duet, then a PC look check | Opus 5.6 medium, both |
| 7k | Death animations (not started, waits for your word: `milestones/7k-death-animations.md`) | Not set | Not set |
| 8 | Raids and the siege | ☁ Duet | Opus 5.6 high |
| 8b | General's gear, war horse, helping to build | 🖥 PC | Opus 5.6 high |
| 9 | Fighting sieges as the general | 🖥 PC | Opus 5.6 medium |
| 9b | Crops, windmill, bread, berries | ☁ Duet | Opus 5.6 medium |
| 9c | Wells, church, tavern, happiness | ☁ Duet | Opus 5.6 medium |
| 9d | Hunting, fishing, livestock | ☁ Duet | Opus 5.6 medium |
| 9e | New ores and forges | ☁ Duet | Sonnet 5.6 medium |
| 9f | Market and trade | ☁ Duet | Opus 5.6 medium |
| 9g | Building upgrades | ☁ Duet | Sonnet 5.6 medium |
| 9h | Weather | ☁ Duet 📷 | Opus 5.6 medium |
| 9i | Working and building animations (mostly done, see below) | 🖥 PC | Opus 5.6 medium |
| 9j | Noble houses and crests | ☁ Duet 📷 | Opus 5.6 medium |
| 9k | Balancing the whole game | ☁ Duet | Opus 5.6 high |
| 10 | Saves, menus, settings | ☁ Duet | Sonnet 5.6 medium |
| 11 | Art pass (mostly done, see below) | 🖥 PC | Opus 5.6 medium |
| 12 | Sound | 🖥 PC | Sonnet 5.6 medium |
| 13 | Optimization and release | 🖥 PC | Opus 5.6 medium |
| Later | Conquest mode (needs its own planning) | Not set | Opus 5.6 high |

**Totals:** 12 on Duet, 7 on the PC, 7k not set. When to raise the effort: "Models and effort" in GAME_DESIGN.md.

## Already covered by the art redo (2026-12-21)

New land, buildings, villagers, raiders, soldiers and weapons. No milestone is finished by it, but these have less left:

| # | Done | Left |
|---|---|---|
| 11 | Most of it: land, buildings, people, weapons | Wall damage, siege engines, lights at night |
| 9i | Most of it: a motion and a tool for every job there is today | Buildings that rise in stages (a site is one scaffold until it's done), motions for jobs that later milestones add |
| 7h | Look only: the rider with a lance | Everything else, with saddle, reins and movements |
| 8b | Look only: mace and crossbow | Everything else |
| 9b | Look only: crops that grow, ripen and get cut | Everything else |
| 9c | Look only: church and tavern (can't be built yet) | Everything else |

Extras that no milestone asked for: worn paths, cobblestone roads, chimney smoke and moving parts on buildings. 7k (death animations) is not started.

## Running two at once

These pairs can run at the same time:
- 9b or 9c on Duet, and 7g on the PC
- 8 and 8b

Give Duet one milestone at a time, and merge each one before starting the next, because most of them change the same files.

## Prompts

**Duet, for 9b (Opus 5.6 medium):**
```text
Build Milestone 9b of Lanternfall from milestones/9b-fields.md. Use the recommended answers to its questions. Work on branch m9b-fields, open a PR to main, and follow "Who builds" in GAME_DESIGN.md.
```

**Duet, for 9c (after 9b is merged, Opus 5.6 medium):**
```text
Build Milestone 9c of Lanternfall from milestones/9c-water-happiness.md. Use the recommended answers to its questions. Work on branch m9c-water-happiness, open a PR to main, and follow "Who builds" in GAME_DESIGN.md.
```

**PC, for 7g (fresh session, Opus 5.6 high):**
```text
Start Milestone 7g from milestones/7g-animals.md
```

**PC, for the 7h look check (Opus 5.6 medium):**
```text
Look check for Duet's milestone 7h: follow "Who builds" in GAME_DESIGN.md.
```

To answer a question differently, put your answer in the prompt in place of "Use the recommended answers".

For a milestone about looks (7g, 9h, 9i, 9j, 11), add this line to the prompt. Opus 5.6 keeps visual work simple unless it's asked for more:
```text
Make the visuals look better than a first pass: polished and detailed, in the game's look.
```

The full plan is in GAME_DESIGN.md.
