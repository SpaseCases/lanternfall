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

**Session 2, the economy: done** (2026-12-24). No save change. Why each number: `DECISIONS.md`, 9l: the economy.

8 whole bot games a level, before (8d43900) and after:

| | Easy | Normal | Hard |
|---|---|---|---|
| Won (target 90 / 65 / 35%) | 8 of 8, now 7 | 7 of 8, now 5 | 0, still 0 |
| Manor on day, average | 32, now 14 | 34, now 15 | never |
| Towns that raised a keep | 1, now 4 | 0, now 2 | 0 |
| Towns with a mine / smithy / barracks | 3 / 3 / 1, now 5 / 6 / 4 | 2 / 2 / 1, now 4 / 4 / 5 | none |
| Stone in store, end of years 1 / 2 / 3 | 57 / 68 / 176, now 140 / 424 / 558 | 38 / 57 / 91, now 139 / 330 / 372 | |
| Gold, end of years 3 / 4 | 276 / 400, now 199 / 278 | 143 / 203, now 121 / 176 | |
| Ale, end of years 3 / 4 | 245 / 422, now 64 / 51 | 147 / 339, now 59 / 58 | |
| People, end of years 1 to 4 | 13 / 25 / 43 / 53, now 16 / 23 / 32 / 41 | 11 / 19 / 30 / 42, now 13 / 19 / 23 / 38 | |

8 games are good to about 30 points either way: the same rules with one small change to the bot won 6 of 8 on Normal.

- **The bot learned** to hunt from the first day and pick berries when they're ripe, to put a storehouse by the quarry, to free more builders when wood is plentiful, to save for the keep from 24 people on (at 14 it had stopped building houses), and to build no more towers than the town can crew.
- **Part of the change is the bot's and part the game's.** They weren't measured apart at the end.

**Not solved, for later sessions:**
- **Hard, first year (session 3).** 6 of 8 towns now get a hall by day 3, but 7 men on day 7 and 14 at the first siege meet 4 to 10 people. Smaller first bands (Normal's 5 and 8, two-year games) barely help: 2 of 8 got through, against 1 of 8 without. The first siege's 14 men is the number to try first.
- **Steel, coal and gold ore are still never seen:** no forge or mint in any of 24 games. The towns hold about 2 regions, and gold lies far out. Look at claiming (bot, or the price of an outpost) before the ores.
- **Stone now piles up** in years 2 and 3 (330 to 560). Perhaps too generous; the walls of session 3 may use it.
- **Fewer people in years 3 and 4 than before.** Not looked into.
- **Done 2026-12-24 (owner: "Yes, have builders camp at the site"):** builders more than 80 m from home sleep in a tent by the site and build again at dawn. Whoever is far out at dusk because the site was just finished sleeps under the nearest roof. `home.test.ts` uses the full bot town again. In six bot towns (22 nights each) the people still out at midnight fell from 43 to 4, 20 to 7 and 76 to 12 in the three worst.
- **People no longer freeze (found on the way, older than this session).** Some paced on one spot for hours or days: at a fence's corner (the way cut past it diagonally) and between two stores (the nearest changed at every step). None in six towns to day 21 now. **Session 3 needs a fresh baseline:** session 2's 24 games were played with frozen people and no camping, and weren't run again.
- A worker newly hired in town for a job over 80 m away still walks there in the evening and may arrive after midnight.

**Checked:** all 82 test files, typecheck, build. **Not checked:** the new numbers on screen or by hand in the browser; the year runner.

**Session 3, raids and sieges: done** (2026-12-24). No save change. Why each number: `DECISIONS.md`, 9l: raids and sieges.

A fresh baseline first (57da135, 8 games a level), then the final rules (12 games a level):

| | Easy | Normal | Hard |
|---|---|---|---|
| Won before (target 90 / 65 / 35%) | 8 of 8 | 6 of 8 | 0 of 8 |
| Won now | 12 of 12 | 9 of 12 | 2 of 12 |

12 games are good to about 25 points either way, so session 4's 48 a level decide.

- **Hard's first year is Normal's** (5 and 8 men, then a siege of 10; 7, 11 and 14 before). Of 16 Hard first years 5 got through before this change and 11 after it. At 0.85 of Normal's it was 15 of 16: `LEVELS.hard.first` is the number to turn if Hard is too hard.
- **The bot sat at four people for ever** in some towns, on every level: it saved for the hall, which wants six people, and wouldn't build the house for them. Fixed (`crowded` in `buildNext`). With it 16 Normal first years went from 13 to 14 survived, Hard's from 3 to 5.
- **Tried and dropped:** woodcutters nearer home. Normal's first years fell from 13 of 16 to 4: the road through the far woods fells trees, and that wood pays for the first house.
- **Soldiers are worth having** (Normal, 12 games each, final rules): with soldiers 9 won, with none at all, own or hired, 4.
- **Archers up a tower no longer count twice.** They loose their own bows and made the tower shoot at full speed too. Now three of them keep it at the pace of two villagers. In `squad-check` I they still kill 39.5 of the band (40 before; 15.5 on the ground), but the keep takes 870 damage instead of 359.
- **Tactics:** the charge hits a little less (blow 18, stun 1.5 s; 24 and 2 s before) and still costs knights half of what an attack does (98 hp against 185). Volleys come every 2.9 s (2.4 before) and still kill 11 of a crowd to aimed arrows' 6. Shield wall and brace are as they were. **In whole games tactics make no difference that shows:** 9 of 12 won with them, 8 of 12 without.
- **The Great Siege is announced** on the first morning of its year: how many men come, how many more the warlords left bring, and that beating one keeps his away. Its size stays (50 and 30 on Normal): with crewed towers and soldiers the bot beats it in most games that reach it.

**9s, parleys, checked** (games played before the last tower and tactics numbers):
- 5.7 cards a Normal game (about 1.4 a year), beside 7.8 town events: about one card of either kind every three days.
- The bot nearly always pays. Paying won 9 of 12 on Normal, always refusing 8 of 12: worth it, not a free win. Hard, 8 games refusing: 1 won.
- Buying a whole quiet year hardly happens: 1 of 25 full years on Normal had no ordinary raid. Towns have 90 to 260 gold on average at the ends of years 1 to 3 and demands ask about 20: cheap, but one can't pay for every raid, because cards come more than four days apart. Prices left alone.
- On screen: all seven of a warlord's notes, the three offers, `B` in first person, and a card that goes away when a raid starts.

**Checked:** all 82 test files, typecheck, build, `siege-check 6`, `lord-check` (four towns), `squad-check` (all scenarios), `raid-check` on 16 seeds, `headless-raid 8 12`; the game in Playwright's browser, no errors but the missing `favicon.ico`, over 110 fps on the PC.

**Not checked:** frame time at 4x CPU slowdown with a card up; a whole raid watched at normal speed (it was stepped through); `raid-check` measures the winter sieges only.

**For session 4:** Hard is still too hard and Easy a little too easy. On Hard 4 of the 10 lost towns fell on day 11 (first siege), 2 in the second winter siege, 1 in year 3 and 3 in the Great Siege: try `LEVELS.hard.first` at 0.85, then `raid` and `growth`. Teach the bot nothing more before that. Normal towns lose 16 people on average in the Great Siege, which may feel harsh. `whole-game --sum=<dir> --parleys` prints cards and raids by year.

**Session 4, all three difficulties: done** (2026-12-24). No save change. Why each number: `DECISIONS.md`, 9l: the three difficulties.

| | Easy | Normal | Hard |
|---|---|---|---|
| Won in 9k, before 9l (20 games) | 100% | 100% | 0% |
| Target | 90% | 65% | 35% |
| Won in session 4, seeds 1 to 48 | 48 of 48 | 41 of 48, then 36 of 48 with raids 7% bigger | 14 of 48 |
| Won, seeds 49 to 72 | 21 of 24 | 16 of 24 (before the 7%) | 9 of 24 |
| **Together** | **96%** | **75% with the 7%** (seeds 1 to 48) | **32%** |
| Towns lost in year 1 / 2 / 3 / 4 (seeds 1 to 48) | none | 4 / 0 / 0 / 8 | 9 / 8 / 3 / 14 |

48 games are good to about 13 points either way; seeds 49 to 72 are harder towns than 1 to 48.

- **The final Normal was never played.** After the 7% the owner asked for "slightly harder" without another round, so its later raids and sieges went up about 5% more by hand (Great Siege 60 men, 57 measured, 50 before session 4). Guess: about 65 to 70%. Easy's and Hard's raids are within a man or two of the ones measured; the warlords bring them 2 to 5 men fewer in the Great Siege.
- **The first year is smaller on every level** (bands of 4 and 7, a siege of 9; 5, 8 and 10 before). 9 of the 13 Normal towns lost on seeds 49 to 72 had fallen in the first year, 8 of them to its siege; with it smaller, 3.
- **The bot** uses what lies in its stores: shops are staffed before the seams that feed them, seams rest at 60 in store, spare stone turns the palisade to stone, and at 350 gold it hires whoever will come. It hardly changed who won.
- **Goods** (seeds 1 to 48): ore, copper and gold no longer pile up (Easy at the end of year 4: ore 47, copper 57, gold 273; before the bot's change 389, 286 and 633 on seeds 49 to 72). Stone sits at 165 to 310 in the middle town, most of it saved for the keep.
- **Not met: gold ore stays at zero.** 3 of 144 towns ever dug any and 1 had a mint. The seams can be reached (one Normal town held one from day 16); the bot never gets round to it, so nobody knows yet what a mint is worth. Steel is made in about half of Easy's towns, 4 in 10 on Normal and 1 in 10 on Hard, and used at once.
- Charts before: `9k-shots/curves-*.png`; after: `9l-shots/curves-*.png` (Normal's with the 7%).

**Checked:** with raids at the 7%: all tests but three, typecheck, build. **Not checked:** the tests after the last change (owner: "you don't need to re run tests"). Those three failed because the siege set pieces took their army sizes from the balance table: `siege-pieces.ts` now has its own (`PIECE_MEN`), and `siege-camp.test.ts` reads the size from `siegeForce`. **Merged on the owner's word without that run: the next session runs `npm test` first** (a line in `CLAUDE.md` says so). `siege-check`, `raid-check` and `lord-check --town=open` passed on session 4's first numbers, not the last ones. Nothing was looked at in the browser.

**For session 3 (done):** in `lord-check`, four towers with six archers each beat 46 of the Hammer's men almost unhurt (0.2 harm). Archers in towers may be too strong.

**Checked:** all 82 test files, typecheck, build, `squad-check` (28 of 28); the companies, their panel and a crewed tower looked at in the browser (`9l-shots/mercenaries.jpg`).

**Checked in 1b:** every test file, typecheck, build, `siege-check` (all as expected), `headless-raid 8 12`, `collision-check` 1 to 4 by day and `--night`, `lord-check 8`, `army-motion` on the falls. The built game in Playwright's browser on the PC, a 20-day bot town just after `spawnRaid` (40 men): no errors but a missing `favicon.ico`, 154 fps, 2.7 ms of script a frame. The app's built-in browser pane shows 5 fps on the same town: don't measure there.

**Not checked yet:** `raid-check` with the new rules; a real raid watched in the browser from start to end; frame time at 4× CPU slowdown.

**To look at while tuning:** do villagers called up to towers cost too much work (fewer people each year than before)? Do the companies march through raiders? Is a company worth its price beside the town's own men?

## Where things are
- Camping: `src/sim/home.ts` `campAt`, `roofNear`, `siteCamps`, `camping` (numbers in `BED`: `far`, `pitch`, `roof`); `src/render/siteTents.ts` `tentPlace`; `siteTent` in `city/worksites.ts`; drawn in `townView.ts` `layoutCamps`; walked into in `villagerLife.ts`.
- Freezing: `fields.ts` `fenceCuts` (corners), `economy.ts` `toKeep` and `doFetch` (the store).
- `src/sim/towerCrew.ts`: `callUp` (who goes up), `towerPace`, `postBrain`. Its shots: `combat.ts` `stepTowers`. Drawn: `src/render/towerPeople.ts`.
- `src/sim/mercs.ts`: the companies. `src/sim/army.ts`: `recruit`, `mostMen`, `guards` (idle squads go out and back), `orderSquad` (`stay`), `soldierBrain`.
- `src/sim/config.ts`: `TOWER_CREW`, `GUARD`, `MERCS`, `MERC_REST`, `MERC_MARCH`, `SQUAD.hall`, `SQUAD.hallArms`; `SEAT.unlock`, `LEVELS.start`, `START`, `SPOILS`, `siegeForce`. `src/sim/warlords.ts` `siegeHosts`: the warlords' bands in the Great Siege.
- Economy (session 2): `config.ts` `JOBS`, `SEAT.raise`, `SPOILS.raidStone`, `ALE`, `LEVELS.hard`; `larder.ts` `enoughAle`; `bot.ts` `buildNext`, `staffing`, `KEEP_AT`, `FORAGE_DAYS`, `FORAGE_FAR`. Compare runs with `whole-game --sum=<dir> --goods`.
- Difficulty (session 4): `config.ts` `LEVELS`, `RAID_YEAR` (`second`, `year2`, `more`), `FIRST_RAID_SIZE`, `SIEGE.men`; `bot.ts` `facing`, `ORE_READY`, `RICH`. Changing Normal's sizes moves Easy and Hard too: `LEVELS` multiplies them.
- Raids (session 3): `config.ts` `LEVELS.first`, `raidPlan`, `siegeForce`, `TOWER_CREW.archer`, `CHARGE`, `VOLLEY`; `warlords.ts` `siegeNews`; `bot.ts` `fightOrder`, `choosing` (parleys).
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
