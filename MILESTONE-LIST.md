# Lanternfall: build order (2026-12-17)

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
| 7 | Army and squads (still needs a play test: raise a squad, clear a bandit camp, claim the region) | ☁ Duet |

## To do

| Order | # | What | Where | Model |
|---|---|---|---|---|
| 1 | 6e | Forester | ☁ Duet | Duet's own |
| 2 | 7b | Asset and socket viewers, shield fix | 🖥 PC | Opus 5.5 high |
| 3 | 7c | Placing grid, walls, gates, roads | ☁ Duet 📷 | Duet's own |
| 4 | 7d | Trackpad and troop controls | 🖥 PC | Opus 5.5 medium |
| 5 | 7e | Hills, creeks, bigger trees, clearer ore | ☁ Duet 📷 | Duet's own |
| 6 | 7f | Camp start, slower claiming, battle spoils | ☁ Duet | Duet's own |
| 7 | 7g | Horse, deer, other animals, riders | 🖥 PC | Opus 5.5 high |
| 8 | 7h | Pikemen, knights, archers, cavalry, scouts | ☁ Duet, then a PC look check (Opus 5.5 medium) | Duet's own |
| 9 | 7i | Lights and night defence | ☁ Duet 📷 | Duet's own |
| 10 | 8 | Raids and the siege | ☁ Duet | Duet's own |
| 11 | 8b | General's gear, war horse, helping to build | 🖥 PC | Opus 5.5 high |
| 12 | 9 | Fighting sieges as the general | 🖥 PC | Opus 5.5 high |
| 13 | 9b | Crops, windmill, bread, berries | ☁ Duet | Duet's own |
| 14 | 9c | Wells, church, tavern, happiness | ☁ Duet | Duet's own |
| 15 | 9d | Hunting, fishing, livestock | ☁ Duet | Duet's own |
| 16 | 9e | New ores and forges | ☁ Duet | Duet's own |
| 17 | 9f | Market and trade | ☁ Duet | Duet's own |
| 18 | 9g | Building upgrades | ☁ Duet | Duet's own |
| 19 | 9h | Weather | ☁ Duet 📷 | Duet's own |
| 20 | 9i | Working and building animations | 🖥 PC | Opus 5.5 high |
| 21 | 9j | Noble houses and crests | ☁ Duet 📷 | Duet's own |
| 22 | 9k | Balancing the whole game | ☁ Duet | Duet's own |
| 23 | 10 | Saves, menus, settings | ☁ Duet | Duet's own |
| 24 | 11 | Art pass | 🖥 PC | Opus 5.5 high |
| 25 | 12 | Sound | 🖥 PC | Opus 5.5 medium |
| 26 | 13 | Optimization and release | 🖥 PC | Opus 5.5 medium |
| Later | – | Conquest mode (needs its own planning) | Not set | Opus 5.5 high |

**Totals:** 17 on Duet, 9 on the PC.

## Running two at once

These pairs can run at the same time:
- 6e and 7b
- 7e and 7d
- 7f and 7g
- 8 and 8b

Give Duet one milestone at a time, and merge each one before starting the next, because most of them change the same files.

## Prompts

**Duet, for 6e:**
```text
Build Milestone 6e of Lanternfall from milestones/6e-forester.md. Load the game-design and working-efficiently skills. Work on branch m6e-forester, open a PR to main, and follow game-design workflow.md section 3.
```

**PC, for 7b (fresh session, Opus 5.5 high):**
```text
Start Milestone 7b from milestones/7b-viewers.md
```

**Duet, for 7c (after 6e is merged):**
```text
Build Milestone 7c of Lanternfall from its row in GAME_DESIGN.md. Write its notes file first, using DECISIONS.md (2026-12-16) and the recommended answers. Load the game-design and working-efficiently skills. Work on branch m7c-walls-and-placing, open a PR to main, and follow "Who builds" in GAME_DESIGN.md.
```

**PC, for the 7h look check (Opus 5.5 medium):**
```text
Look check for Duet's milestone 7h: follow "Who builds" in GAME_DESIGN.md.
```

The full plan is in GAME_DESIGN.md.
