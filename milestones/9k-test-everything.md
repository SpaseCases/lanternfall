# Milestone 9k: Test the whole game, change nothing (☁🖥 Either, branch `m9k-test-report`)

Goal and done-when: `GAME_DESIGN.md` row 9k. Opus 5.6 medium. Started 2026-12-23 on the PC. The findings go in `9k-test-report.md`.

## The owner's answers (2026-12-23)
1. **Bot runs:** 20 seeds on each difficulty, 8 seeds a noble house, 20 only for a house that looks off.
2. **A house is too strong or too weak** past 20% above or below the plain town, in people or raids survived.
3. **Pending playtests:** one list in the report.
4. **The bot may be fixed** where it plays badly: only the bot and the check tools change, never the game's rules or numbers.
5. "It should be 4 years now until the big siege": every game runs to the end of year 4 (48 days), not five years.

## Where things are
- `src/sim/bot.ts`: `staffing` (who works where), `towersNext`, `enginesNext`, `ringNext`, `spending`, `nextSquad`, `muster`, `buildNext` (the plan, in order).
- `tools/whole-game.ts`: one whole game a process with raids on, `--sum=<dir>` adds them up and draws the curves.
- `tools/raid-check.ts`, `year-runner.ts`: still speak of year 3 or five years in their help.

## What the bot had wrong (fixed here)
- Nobody ever reached the quarry: the game fills farms and woodcutters first and the bot asked for full staff everywhere, so stone stayed at 0 for years.
- It spent its 50 stone on the hall and met the first band without a tower (3 of 6 towns fell on day 7).
- Its woodcutters worked 41 to 59 tiles from a store (under 5 wood a man a day; 25 to 38 with a storehouse beside them).
- It never used: walls, engine towers, knights, cavalry, steel arms, horse armour, taxes.

## Result (2026-12-23)
**Done:** `9k-test-report.md` (17 findings, charts in `9k-shots/`, the playtests in six sittings). No rule or number of the game changed; `src/sim/bot.ts` did.
- **Failed:** `tack-check` (4 clips in armour, gallop without), `lord-check --town=open`, `clip-check --town` seeds 1 to 3, `collision-check` seeds 1 to 4. All in the report.
- **Assumed:** the what-if games count a tower's crew but not their walk or lost work; bot win rates stand in for a player's.
- **Not checked:** the on-screen looks, a big town's frame rate, real MacBook, Safari, trackpad, school computer.

## Findings while testing
- **Owner, 2026-12-23, while the games ran:** "Encourage actually having troops instead of just spamming Archer towers", then "Should I make it so the archer towers need to be manned?" Claude's advice: yes. An empty tower doesn't shoot; two villagers man it and shoot slowly; archers in it shoot at full speed and further; and the hall trains one small squad, because the barracks waits for the manor (day 24 to 30 for the bot) and the first raid comes around day 7. For 9l; not decided yet.
- **Tower against archer:** 12 damage every 1.2 s (10 a second) against 7 every 1.6 s (4.4 a second): 2.3 archers, for 30 wood and no stone (`WALK.woodTower`; beside a stone wall 20 wood and 10 stone), with no weapons, food or people. Engine towers already send up a crew of two (`engines.ts`: `crewBrain`, `crewUp`), which archer towers could reuse.
- **What-if games (scratch copies, not in the repo):** Normal, seeds 1 to 8 each: towers crewed at full speed, crewed at half speed (at most half the villagers, two a tower, their walk and lost work not counted), and a bot held to 4 towers with an early barracks.
- **Unit tests:** all six parts and the animal tests pass.
- **`clip-check --town`, seeds 1 to 3: FAIL** (487, 337, 372 lines). Nearly all is crops, soil, fences and scarecrows in the fields, 2 to 17 cm. Outside the fields: hay rick in the byre 8 cm, crib in the pasture grass 6 cm.
- **`collision-check`, seeds 1 to 4 and one raid: FAIL.** Fishermen walk through their own hut (up to 1.2 m in, seeds 1, 2, 3), a weaver through the weaver's (seed 4, which also has 9 steps through trees or props and 5 jumps). Nobody stuck.
- **`fire-check`, seeds 1 to 8:** 32 fires fought cost 2 buildings in all; left alone a fire takes 0 to 26. Works as designed.
- The playtests are grouped in `9k-playtests.part.md`, to go into the report.
- **One raid on the test town, 12 seeds each, no other defences (keep fell / damage), day, year-2 band:**

| Defence | 15 raiders | 30 raiders |
|---|---|---|
| nothing | 12 of 12 / 1697 | 12 of 12 / 1629 |
| 4 towers | 0 / 326 | 0 / 975 |
| 8 towers | 0 / 96 | 0 / 455 |
| 10 archers | 0 / 543 | 0 / 887 |
| 10 pikes, no orders | 10 of 12 / 1710 | 11 of 12 / 1720 |
| 10 pikes, told to charge | 0 / 668 | 12 of 12 / 1900 |
| 10 knights, no orders | 9 of 12 / 1678 | 11 of 12 / 1699 |
| 10 knights, told to charge | 0 / 580 | 3 of 12 / 1472 |
| 10 pikes + 10 archers, no orders | 0 / 376 | 0 / 714 |
| 10 pikes + 10 archers, pikes charge | 0 / 190 | 0 / 681 |

- **Idle melee squads don't defend the town.** With no orders a soldier only fights a raider within 3.5 m and strays 2.5 m from his place (`SQUAD.engage`, `SQUAD.leash`; `army.ts` `soldierBrain`), so ten knights stand by while the keep falls. Proposed for 9l: a squad left in town goes for raiders near it or near a building under attack, then walks back.
