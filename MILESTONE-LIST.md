# Lanternfall: build order (2026-12-27)

**Where:**
- ☁ **Duet:** Duet builds it, checks its own work, and you merge the pull request on GitHub.
- 📷 **Duet sends screenshots:** Duet sends the screenshots its row lists when it's done.
- 🖥 **PC:** only this PC can build it.
- ☁🖥 **Either:** Duet or the PC, whichever has usage left. The PC shows you its pictures in the chat.

## Next: after the beta

Each in a fresh session. **24 to 35 go in steps; "+" means at the same time (Duet + PC), and both are merged before the next step:** 24 + 27, then 25 + 30, then 26, then 28 + 31, then 29, 32, 33, 34, 35.

| # | What | Where | Model and effort |
|---|---|---|---|
| 15 ✅ | Rules and bugs: forester, torch light, quarry at the camp, bow from the start, people needed per level, berries all year, herds stay put | ☁🖥 Either 📷 | Opus 5.6 medium |
| 16 ✅ | UI fixes: glitches, key letters, Food tab, homeless count, ruler stories, hidden weapons | ☁🖥 Either 📷 | Sonnet 5.6 medium |
| 17 ✅ | Roads: two clicks, must reach the main building, nothing built on them, missing pieces laid, doors face them | ☁🖥 Either 📷 | Opus 5.6 medium |
| 18 ✅ | Placing and waiting: place now and pay later, gray for "will wait", resource spots marked | ☁🖥 Either 📷 | Opus 5.6 medium |
| 19 ✅ | Placing and destruction animations with dust and sound, roads too; falling trees | 🖥 PC | Opus 5.6 medium |
| 20 ✅ | The general's hatchet, carrying logs to a store | 🖥 PC | Opus 5.6 medium |
| 21 ✅ | Look of the menus: font, flag maker, sliders, loading animation | 🖥 PC | Opus 5.6 medium |
| 22 ✅ | More graphics settings: shadows, grass and trees, light effects | 🖥 PC | Sonnet 5.6 medium |
| 13b ✅ | Aggressive optimization | 🖥 PC | Opus 5.6 medium |
| 23 ✅ | Three Claude reviewers: quality of life, more fun, anything | 🖥 PC | Opus 5.6 high |
| 24 ✅ | Warnings and quick fixes: main building alarm, demolished outposts, day of the season, steady tabs, a key home | ☁🖥 Either 📷 | Opus 5.6 medium |
| 25 ✅ | Workers per building, what is stuck, second click to demolish, upgrade many houses | ☁🖥 Either 📷 | Opus 5.6 medium |
| 26 ✅ | Message history, safer saves, towns as files | ☁🖥 Either 📷 | Sonnet 5.6 medium |
| 27 | The opening: a cut-paper cutscene, a brighter first look | 🖥 PC 📷 | Opus 5.6 medium |
| 28 ✅ | Land worth holding: lost land stops working, warlords start outside it | ☁🖥 Either | Opus 5.6 medium |
| 29 ✅ | Plunder and captives, then a small raid check | ☁🖥 Either 📷 | Opus 5.6 medium |
| 30 ✅ | The general's compass, stepping out at a squad | ☁🖥 Either 📷 | Opus 5.6 medium |
| 31 ✅ | The night sortie: burn an engine | 🖥 PC | Opus 5.6 medium |
| 32 ✅ | Two siege camps, then a small siege check | ☁🖥 Either 📷 | Opus 5.6 medium |
| 33 | Warlords in person: the rules, held warlords escape, then a small raid check | ☁🖥 Either | Opus 5.6 medium |
| 34 | Warlords in person: bodies, the duel, the paper dungeon (likely two sessions) | 🖥 PC 📷 | Opus 5.6 medium |
| 35 | The town's story after the Great Siege | 🖥 PC 📷 | Opus 5.6 medium |
| Later | Conquest mode (needs its own planning) | Not set | Opus 5.6 high |

**To start next:** `Start Milestone 33 from milestones/33-warlords-rules.md` (Opus 5.6, medium effort), with nothing else beside it

27, 31, 34 and 35 are for the PC only. The rest can go to Duet.

Everything below is the plan up to the 0.9 beta, kept as a record.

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

**Next:** 7h or 7p on either (then 7r, 9a, 9b), one at a time. 8 waits for 7h.

| # | What | Where | Model and effort |
|---|---|---|---|
| 7g ✅ | (Built and merged 2026-12-22, waiting for playtest) Horse, deer, other animals, riders | 🖥 PC | Opus 5.6 high |
| 7h | Pikemen, knights, archers, cavalry, scouts | ☁🖥 Either (if Duet: then a PC look check) | Opus 5.6 medium, both |
| 7k | Death animations (built and merged 2026-12-22, playtest pending) | 🖥 PC | Opus 5.6 medium |
| 7m ✅ | (Built and merged 2026-12-22, waiting for playtest) Better walls, smooth curves, stair towers you can walk into, all foot squads on walls | ☁🖥 Either 📷 | Opus 5.6 medium |
| 7n ✅ | (Built 2026-12-22, waiting for playtest) Ballistas and catapults on engine towers | ☁🖥 Either 📷 | Opus 5.6 medium |
| 7p | Builder's hut: wear and repairs | ☁🖥 Either 📷 | Opus 5.6 medium |
| 7r | Fire: buildings burn, it spreads, villagers fight it, small wildfires | ☁🖥 Either 📷 | Opus 5.6 medium |
| 8 | Raids: slingers, archers, horsemen, tactics, torches and fire arrows, difficulty rules | ☁🖥 Either 📷 | Opus 5.6 high |
| 8a | The siege: ram, ladders, siege tower, catapult and trebuchet with burning pitch, the Great Siege | ☁🖥 Either 📷 | Opus 5.6 high |
| 8b | General's gear, war horse | 🖥 PC | Opus 5.6 high |
| 8c ✅ | (Built 2026-12-22, waiting for playtest) Rival warlords, strongholds, camps that belong to them | ☁🖥 Either 📷 | Opus 5.6 medium |
| 9 ✅ | (Built 2026-12-22, waiting for playtest) Fighting sieges as the general | 🖥 PC | Opus 5.6 medium |
| 9a | Villagers go home at night and hide in houses in raids | ☁🖥 Either 📷 | Opus 5.6 medium |
| 9b | Crops, windmill, bread, berries, food that spoils | ☁🖥 Either | Opus 5.6 medium |
| 9c | Wells, church, tavern, happiness | ☁🖥 Either | Opus 5.6 medium |
| 9m | Morgue and burials (after 7k) | ☁🖥 Either 📷 | Opus 5.6 medium |
| 9d | Hunting, fishing ponds, smokehouse | ☁🖥 Either 📷 | Opus 5.6 medium |
| 9p ✅ | (Built 2026-12-23, waiting for playtest) Livestock: coops, pastures, pens, horse breeding (after 9d) | ☁🖥 Either 📷 | Opus 5.6 medium |
| 9r ⏸ | (Shelved by the owner, 2026-12-23: skip) Dogs: companions and herding dogs | ☁🖥 Either 📷 | Opus 5.6 medium |
| 9n | The general hunts, fishes and builds, and carries his catch to its hut | 🖥 PC | Opus 5.6 medium |
| 9e | New ores and forges | ☁🖥 Either | Sonnet 5.6 medium |
| 9f | Market and trade | ☁🖥 Either | Opus 5.6 medium |
| 9t | Town events: a few choices a year | ☁🖥 Either | Opus 5.6 medium |
| 9g | Building upgrades | ☁🖥 Either | Sonnet 5.6 medium |
| 9h | Weather, with lightning that can start fires | ☁🖥 Either 📷 | Opus 5.6 medium |
| 9i | Working and building animations (mostly done, see below) | 🖥 PC | Opus 5.6 medium |
| 9j | Noble houses and crests | ☁🖥 Either 📷 | Opus 5.6 medium |
| 9k ✅ | Testing the whole game, changing nothing | ☁🖥 Either | Opus 5.6 medium |
| 9s ✅ | Warlord and ruler faces, parleys (tribute, threats, truces) | ☁🖥 Either | Opus 5.6 medium |
| 9u ✅ | Ranges when placing buildings, counters on food spots | ☁🖥 Either | Opus 5.6 medium |
| 9v ✅ | Squad tactics: shield wall, volley, charge, brace, hold | ☁🖥 Either | Opus 5.6 high |
| 9l | Making soldiers worth having, fixing what 9k found, balancing Easy, Normal and Hard | ☁🖥 Either | Opus 5.6 high |
| 10 | Saves, menus, settings, the difficulty choice | ☁🖥 Either | Sonnet 5.6 medium |
| 11 | Art pass (mostly done, see below) | 🖥 PC | Opus 5.6 medium |
| 11a | Better lighting and shaders | 🖥 PC | Opus 5.6 medium |
| 12 ✅ | (Built and merged 2026-12-24, the owner likes it) Sound and music | 🖥 PC | Sonnet 5.6 medium |
| 12a | GitHub clean-up and smaller files | 🖥 PC | Sonnet 5.6 medium |
| 13 | Optimization (first the stutter while raiders hit a wall) | 🖥 PC | Opus 5.6 medium |
| 14 ✅ | (Live 2026-12-24: playlanternfall.web.app, and on Basecamp) Release: credits screen, Firebase | 🖥 PC | Opus 5.6 medium |
| Later | Conquest mode (needs its own planning) | Not set | Opus 5.6 high |

**Totals:** 23 on either, 12 only on the PC. When to raise the effort: "Models and effort" in GAME_DESIGN.md.

## Already covered by the art redo (2026-12-21)

New land, buildings, villagers, raiders, soldiers and weapons. No milestone is finished by it, but these have less left:

| # | Done | Left |
|---|---|---|
| 11 | Most of it: land, buildings, people, weapons | Wall damage, a last look at the engines (7n, 8a). Lights at night moved to 11a |
| 9i | Most of it: a motion and a tool for every job there is today | Buildings that rise in stages (a site is one scaffold until it's done), motions for jobs that later milestones add |
| 7h | Look only: the rider with a lance | Everything else, with saddle, reins and movements |
| 8b | Look only: mace and crossbow | Everything else |
| 9b | Look only: crops that grow, ripen and get cut | Everything else |
| 9c | Look only: church and tavern (can't be built yet) | Everything else |

Extras that no milestone asked for: worn paths, cobblestone roads, chimney smoke and moving parts on buildings. 7k (death animations) is built and merged.

## Running two at once

These pairs can run at the same time:
- 7g on the PC, with one of 7p, 7r, 9a, 9b or 9c
- 8b on the PC, with 8, 8a or 8c
- 9n on the PC, with 9e, 9f or 9t

Build only one Either milestone at a time, on Duet or the PC, and merge it before starting the next, because most of them change the same files. If both run on the PC, give the second one its own worktree.

## Prompts

**PC, for any Either milestone** (fresh session, the model in the table; it asks you the questions first):
```text
Start Milestone 7p from milestones/7p-builders-hut.md
```
Change the number and file for the others: `7r-fire.md`, `9a-going-home.md`, `9b-fields.md`, `9c-water-happiness.md`.

**Duet, for 7p (Opus 5.6 medium):**
```text
Build Milestone 7p of Lanternfall from milestones/7p-builders-hut.md. Ask me its questions first, then work without stopping. Work on branch m7p-builders-hut, open a PR to main, and follow "Who builds" in GAME_DESIGN.md.
```

**Duet, for 7r (after 7p is merged, Opus 5.6 medium):**
```text
Build Milestone 7r of Lanternfall from milestones/7r-fire.md. Ask me its questions first, then work without stopping. Work on branch m7r-fire, open a PR to main, and follow "Who builds" in GAME_DESIGN.md.
```

**Duet, for 9a (after 7r is merged, Opus 5.6 medium):**
```text
Build Milestone 9a of Lanternfall from milestones/9a-going-home.md. Ask me its questions first, then work without stopping. Work on branch m9a-going-home, open a PR to main, and follow "Who builds" in GAME_DESIGN.md.
```

**Duet, for 9b (after 9a is merged, Opus 5.6 medium):**
```text
Build Milestone 9b of Lanternfall from milestones/9b-fields.md. Ask me its questions first, then work without stopping. Work on branch m9b-fields, open a PR to main, and follow "Who builds" in GAME_DESIGN.md.
```

**Duet, for 9c (after 9b is merged, Opus 5.6 medium):**
```text
Build Milestone 9c of Lanternfall from milestones/9c-water-happiness.md. Ask me its questions first, then work without stopping. Work on branch m9c-water-happiness, open a PR to main, and follow "Who builds" in GAME_DESIGN.md.
```

**PC, for the 7h look check (Opus 5.6 medium):**
```text
Look check for Duet's milestone 7h: follow "Who builds" in GAME_DESIGN.md.
```

**To carry on a big milestone in a fresh session** (Claude tells you when; it saves the most usage):
```text
Continue Milestone 7p from milestones/7p-builders-hut.md
```

The questions come as multiple choice, the recommended answer first, and nothing is built until you answer (your rule, 2026-12-27).

For a milestone about looks (7g, 7m, 7n, 7r, 8a, 8c, 9d, 9h, 9i, 9j, 9n, 9p, 9r, 11, 11a), add this line to the prompt. Opus 5.6 keeps visual work simple unless it's asked for more:
```text
Make the visuals look better than a first pass: polished and detailed, in the game's look.
```

The full plan is in GAME_DESIGN.md.
