# Milestone 9l: Fix and balance the whole game (☁🖥 Either, branch `m9l-fix-and-balance`)

Goal and done-when: `GAME_DESIGN.md` row 9l. Opus 5.6 high. Works from `9k-test-report.md`: read its first two sections and the findings the owner picked. In several sessions, each ending in a commit and up-to-date notes.

## Goal number one: soldiers worth having
Owner, 2026-12-23: "Encourage actually having troops instead of just spamming Archer towers"; "Should I make it so the archer towers need to be manned?"; "Encourage soldiers in your note". **Build this before tuning any number,** because it changes every win rate.

**9v comes first** and gives squads their tactics (shield wall, volley, charge, brace, hold). Its *hold* is the order for a squad that should stay put; a squad with no order defends the town. 9s, 9u and 9v were built after 9k's measurements, so play 8 seeds of Normal again before changing anything.

## Decided
**Archer towers need people** (owner, 2026-12-23: "Have manner towers be the main option", meaning manned). An empty tower doesn't shoot. Start from villagers at half speed and archers at full speed and further, then tune: at full speed for everyone a crew changed nothing.

## Questions for the owner (recommended answer first)
1. **How do you get soldiers early?** The hall trains one squad of 6 (recommended). Or the barracks unlocks at the hall.
2. **What do idle squads do?** Go for raiders near them or near a building under attack, then walk back (recommended), with an order to stand still for players who want it. Or only fight what comes close, as now.
3. **Win rates for the bot:** still 80% Easy, 50% Normal, 20% Hard?

Also ask which of findings 5 to 17 to fix. Recommended: all the bugs (10 to 12 and 14; 13 waits for milestone 10), and of the looks only 16.

## Sessions
1. **Soldiers and bugs.** The five changes at the top of the report, then the bugs. Teach the bot to crew towers and train the hall's squad.
2. **Economy.** Hard's stone (finding 1), the keep's price, gold, ale and ores (5 to 7).
3. **Raids and sieges.** The Great Siege's size (8), the first winter with crewed towers.
4. **All three difficulties,** 48 seeds each, before and after charts.

## Where things are
- `src/sim/combat.ts` `stepTowers`: an archer tower's shot; nobody is needed today. `TOWER` in `config.ts`.
- `src/sim/engines.ts` `crewBrain`, `crewUp`, `crewSpot`, `roomFor`: how two villagers man an engine tower. Reuse for archer towers.
- `src/sim/army.ts` `soldierBrain`: what an idle soldier fights; `SQUAD.engage` 3.5 m, `SQUAD.leash` 2.5 m, `SQUAD.size` 6 to 20.
- `src/sim/config.ts`: `SEAT.unlock` (barracks at the manor), `LEVELS.start`, `START`, `SPOILS`, `siegeForce`. `src/sim/warlords.ts` `siegeHosts`: the warlords' bands in the Great Siege.
- `src/sim/bot.ts`: `towersNext`, `nextSquad`, `muster`, `staffing`, `buildNext`.
- `src/render/villagerLife.ts`: sleepers drawn outdoors, people walking through their workplace.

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
