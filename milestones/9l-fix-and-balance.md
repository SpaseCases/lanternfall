# Milestone 9l: Fix and balance the whole game (☁🖥 Either, branch `m9l-fix-and-balance`)

Goal and done-when: `GAME_DESIGN.md` row 9l. Opus 5.6 high. Works from `9k-test-report.md`: read its first two sections and the findings the owner picked. In several sessions, each ending in a commit and up-to-date notes.

## Goal number one: soldiers worth having
Owner, 2026-12-23: "Encourage actually having troops instead of just spamming Archer towers"; "Should I make it so the archer towers need to be manned?"; "Encourage soldiers in your note". **Build this before tuning any number,** because it changes every win rate.

**9v comes first** and gives squads their tactics (shield wall, volley, charge, brace, hold). Its *hold* is the order for a squad that should stay put; a squad with no order defends the town. 9s, 9u and 9v were built after 9k's measurements, so play 8 seeds of Normal again before changing anything.

## Decided
**Archer towers need people** (owner, 2026-12-23: "Have manner towers be the main option", meaning manned). An empty tower doesn't shoot. Start from villagers at half speed and archers at full speed and further, then tune: at full speed for everyone a crew changed nothing.

**Owner's answers** (2026-12-23, question round):
1. **First soldiers:** the hall trains one squad of 6. The barracks stays at the manor.
2. **Idle squads defend the town:** they go for raiders near them or near a building under attack, then walk back. Hold keeps a squad still.
3. **Win rates for the bot: 90% Easy, 65% Normal, 35% Hard** (the gentler choice; replaces 80/50/20).
4. **Fix list:** all the bugs (10, 11, 12, 14; 13 waits for milestone 10); the keep, gold, ale and ores (6, 7); the general's head jump (16). Not 15 and 17 (small overlaps).

## Sessions
1. **Soldiers and bugs.** The five changes at the top of the report, then the bugs. Teach the bot to crew towers and train the hall's squad.
2. **Economy.** Hard's stone (finding 1), the keep's price, gold, ale and ores (5 to 7).
3. **Raids and sieges.** The Great Siege's size (8), the first winter with crewed towers.
4. **All three difficulties,** 48 seeds each, before and after charts.

## Progress
**Session 1a, soldiers: done** (2026-12-23/24). Crewed towers, the hall's squad, squads on guard, mercenaries with their own crests (owner's words and the reasons: `DECISIONS.md`, 9l), the army panel, the bot. Save version 44; older saves are refused.

8 whole bot games on Normal (seeds 1 to 8):

| | Won | Soldiers at the end of years 1 / 2 / 3 | People at the end of years 1 to 4 |
|---|---|---|---|
| Before (main at 298de8a) | 8 of 8 | 0 / 0 / 2 | 12 / 23 / 38 / 47 |
| After, first guesses | 7 of 8 | 2 / 10 / 19 | 11 / 19 / 31 / 39 |

Before, on the same seeds: Easy 8 of 8 won, Hard 0 of 8 (no Hard town ever built a hall). Not yet played with the new rules: Easy and Hard. Every number in `TOWER_CREW`, `GUARD` and `MERCS` is a first guess.

**Session 1b, the bugs: done** (2026-12-24). No save change. The three raids replayed for the timings end in the same state hash as before.

| 9k's finding | What it was | Now |
|---|---|---|
| 10, raids stutter | Every path search (raiders' and villagers') used a slow queue, looked at each tile twice, cleared the whole map first and reached as far as it ever had to; a fleeing band's way out was searched again whenever a wall was scratched | `buildFlow` with buckets: the whole map in 7.4 ms (was 33 to 41). In three real bot-town raids, ticks over 16 ms: 230 before, 20 now; over 4 ms: 620 before, 183 now |
| 11, sleeping outdoors | A barrel or woodpile at the spot by the wall where they go in: they asked for the same spot all night. Also a walk to a door that was no longer theirs, and never "arriving" in a tight gap | Nobody stands outdoors at 3:00 on seeds 1 to 4. One or two a town with far to go are still walking home then |
| 12, through their workplace | Mostly the check: the fisher's deck and the weaver's bay are open, people work there. But the weaver was pushed 1.26 m out through the wall when she stopped | 0 steps through buildings, 0 jumps. Left: one man brushes a trunk for 0.2 s (seed 4) |
| 14, the wrong warlord | The check's towns: 40 extra pikemen in the mended open town spared it from everybody, and since 1a the towers stood empty | Equal men before and after, archers in some towers: 4 of 4 pass on 8 seeds |
| 16, the general's head | On landing his head whipped back, the helmet went 10 cm under and his whole body hopped up for it (every man on foot did) | His neck gives instead. All 11 kinds pass; army baked again |

**What's left of the stutter:** when a wall falls, 20 to 30 people find new ways in one tick (up to about 20 ms on the PC). If it shows on a real MacBook, spread those over a few ticks (11a or 13).

**Session 2, the economy: next.** Hard's stone (finding 1), the keep's price, gold, ale and ores (5 to 7).

**For session 3:** in `lord-check`, four towers with six archers each beat 46 of the Hammer's men almost unhurt (0.2 harm). Archers in towers may be too strong.

**Checked:** all 82 test files, typecheck, build, `squad-check` (28 of 28); the companies, their panel and a crewed tower looked at in the browser (`9l-shots/mercenaries.jpg`).

**Checked in 1b:** every test file, typecheck, build, `siege-check` (all as expected), `headless-raid 8 12`, `collision-check` 1 to 4 by day and `--night`, `lord-check 8`, `army-motion` on the falls. The built game in Playwright's browser on the PC, a 20-day bot town just after `spawnRaid` (40 men): no errors but a missing `favicon.ico`, 154 fps, 2.7 ms of script a frame. The app's built-in browser pane shows 5 fps on the same town: don't measure there.

**Not checked yet:** `raid-check` with the new rules; a real raid watched in the browser from start to end; frame time at 4× CPU slowdown.

**To look at while tuning:** do villagers called up to towers cost too much work (fewer people each year than before)? Do the companies march through raiders? Is a company worth its price beside the town's own men?

## Where things are
- `src/sim/towerCrew.ts`: `callUp` (who goes up), `towerPace`, `postBrain`. Its shots: `combat.ts` `stepTowers`. Drawn: `src/render/towerPeople.ts`.
- `src/sim/mercs.ts`: the companies. `src/sim/army.ts`: `recruit`, `mostMen`, `guards` (idle squads go out and back), `orderSquad` (`stay`), `soldierBrain`.
- `src/sim/config.ts`: `TOWER_CREW`, `GUARD`, `MERCS`, `MERC_REST`, `MERC_MARCH`, `SQUAD.hall`, `SQUAD.hallArms`; `SEAT.unlock`, `LEVELS.start`, `START`, `SPOILS`, `siegeForce`. `src/sim/warlords.ts` `siegeHosts`: the warlords' bands in the Great Siege.
- `src/sim/bot.ts`: `towersNext`, `nextSquad`, `muster` (hires companies too), `staffing`, `buildNext`.
- `src/ui/armyPanel.ts`: raising, hiring, orders. `src/ui/repairWords.ts` `crewSays`: who is up in a tower.
- `src/sim/field.ts`: `buildFlow`, `Buckets`, `leaveField`, `atLeastFor`. Time real raids with `tools/tick-times.ts` (alone, nothing beside it).
- `src/render/villagerLife.ts`: `homeward`, `near`, `speedOf` (bedtime); `src/render/motion.ts` `createObstacles` (yards open to those who work there).
- The preview tool in a worktree may serve the main folder: check that `/src/ui/armyPanel.ts` is the new one, or run `npx vite --port 5191 --strictPort` here.

## What 9k's what-ifs say (8 Normal games each)
- A crew at full speed changes nothing (8 of 8 won). At half speed 2 of 8, and three fell in the first winter to 10 men, so half speed needs the early squad beside it.
- Four towers and a barracks: every town that raised soldiers won (5), every one that didn't lost (3).

## Measuring
- `tools/whole-game.ts`, one process a game, 8 at once: 148 games took about 45 minutes. Try a change on 8 seeds first; run 48 a level only at the end.
- Run again: `collision-check` 1 to 4, `lord-check --town=open`, `siege-check`, `squad-check`, `raid-check`, and `tack-check` only if the armour is touched.

## Balance 9v's tactics here (owner, 2026-12-23)
9v was first planned to end with its own balance check, because it was to come after 9l. It now comes before, so 9v builds the tactics with first-guess numbers and 9l tunes them, in the raids and sieges session:
- 9v's first guesses are `SHIELDS`, `BRACE`, `VOLLEY` and `CHARGE` in `config.ts`; what each does now is in `squad-check --only=N,O,P,Q` (numbers in `milestones/9v-squad-tactics.md`). Look first at the charge (it has no cost but the run-up, and halves a knight squad's losses or better) and the volley (twice the kills of aimed arrows at a crowd).
- `squad-check` and a short `headless-raid` per tactic: is one useless, or does one win on its own?
- Whole bot games with the bot using them: do squads with tactics beat squads without, and beat towers alone?
- Tune them together with the manned towers, since both change what soldiers are worth.

## Check 9s first: 9k didn't test it (owner, 2026-12-23)
9k ran on a game without parleys, so its results say nothing about them. Check:
- Whole bot games with parleys on, each difficulty: how many come a year, which answers the bot takes, and whether raids skipped by paying or a truce make the game too easy (`stats.town` counts them as `demand 0`, `truce 1` and so on).
- Prices (`PARLEY.each`) against what a town has in years 1, 3 and 5; the odds in `bluffs` and `breaks`; `smaller` and `bigger`.
- Paying for demands and truces one after another: can a rich town go a year with no raid?
- Parleys and town events together: too many cards?
- On screen in a real raid: his note when the band is seen, after a win and a loss, when a truce is kept or broken, when he falls. `B` in first person. Frame time at 4x CPU slowdown with a card and a note up.
- Tribute is no longer a town event: it is a parley (`src/sim/parley.ts`, numbers in `PARLEY`, notes in `milestones/9s-warlord-faces.md`).
