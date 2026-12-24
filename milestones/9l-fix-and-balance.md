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

**Session 1b, the bugs: next.** 9k's findings 10 (raid stutter), 11 (sleeping outdoors), 12 (walking through their own workplace), 14 (mending and the wrong warlord), 16 (the general's head jumps). Details in `9k-test-report.md`.

**Checked:** all 82 test files, typecheck, build, `squad-check` (28 of 28); the companies, their panel and a crewed tower looked at in the browser (`9l-shots/mercenaries.jpg`).

**Not checked yet:** `raid-check`, `siege-check`, `headless-raid` with the new rules; a real raid watched in the browser from start to end; frame time.

**To look at while tuning:** do villagers called up to towers cost too much work (fewer people each year than before)? Do the companies march through raiders? Is a company worth its price beside the town's own men?

## Where things are
- `src/sim/towerCrew.ts`: `callUp` (who goes up), `towerPace`, `postBrain`. Its shots: `combat.ts` `stepTowers`. Drawn: `src/render/towerPeople.ts`.
- `src/sim/mercs.ts`: the companies. `src/sim/army.ts`: `recruit`, `mostMen`, `guards` (idle squads go out and back), `orderSquad` (`stay`), `soldierBrain`.
- `src/sim/config.ts`: `TOWER_CREW`, `GUARD`, `MERCS`, `MERC_REST`, `MERC_MARCH`, `SQUAD.hall`, `SQUAD.hallArms`; `SEAT.unlock`, `LEVELS.start`, `START`, `SPOILS`, `siegeForce`. `src/sim/warlords.ts` `siegeHosts`: the warlords' bands in the Great Siege.
- `src/sim/bot.ts`: `towersNext`, `nextSquad`, `muster` (hires companies too), `staffing`, `buildNext`.
- `src/ui/armyPanel.ts`: raising, hiring, orders. `src/ui/repairWords.ts` `crewSays`: who is up in a tower.
- Bugs: `src/render/villagerLife.ts` (sleepers drawn outdoors, people walking through their workplace); `src/sim/field.ts` `tileField` (raiders' paths after a wall changes); `tools/lord-check.ts` (mending).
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
