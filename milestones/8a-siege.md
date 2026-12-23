# 8a · The siege

Branch `m8a-siege`. Row: `GAME_DESIGN.md`, 8a. Opus 5.6, high. Merge 8 first.

## Answers (owner, 2026-12-22, all as recommended)
1. **Great Siege in year 5.** A siege every winter, each bigger; the fifth is the Great Siege: survive it and you win. (The design said year 8 to 10.)
2. **A siege lasts 2 to 3 days:** they camp out of range, build their engines, then assault, so you can ride out at them.
3. **Ladders:** raiders climb onto the wall walk and fight there; your men can push a ladder down while nobody is on it.
4. **The trebuchet** stands beyond every engine you own: only riding out stops it.

## From 8
- Bands, roles and phases: `src/sim/raiderTactics.ts`; the year's plan: `raidPlan` in `config.ts` (winter is left empty for this).
- The bot mayor builds no towers or squads and loses every level to the first raid on day 6 (`raid-check --live=14`). The row wants it to win some games, so it has to learn to defend first.
- `siege-check`'s lone-ram runs all say NOT AS EXPECTED, and did on `main` before 8. Look at that before building on the ram.
- Every fire goes through `setAlight` (`fire.ts`): burning pitch too. Things in flight: `src/render/missiles.ts`.

## Seam
Part A: rules, tests, set pieces in `siege-check`, the bot mayor. Part B: models, drawing, screen (win screen, siege line), pictures.

## Design (part A)
- **Schedule:** `raidPlan` gives one siege each winter (`siege: true`), year 5's is `great`. It arrives on winter's first afternoon, camps the night, assaults the next morning, and gives up a day and a half later. The last autumn raid moves to the small hours so the two don't run together.
- **Who comes:** `siegeForce(year)` in `config.ts`: men and engines by year. Year 1 ladders only; ram from 2; siege tower and catapult from 3; trebuchet from 4; two of most in year 5.
- **Engines are units of kind `ram`** with `Unit.engine` saying which, so towers, engines, soldiers and the general already fight them. `timer` > 0: still being built in camp.
- **Camp:** `SIEGE.clear` m from every wall and tower, beyond every engine's range. The trebuchet never leaves it.
- **Ladders** (`SimState.ladders`): a wall tile and the ground tile outside it. A siege tower that has docked is an entry too, one that can't be pushed.
- **Winning:** the Great Siege over and the keep standing gives `outcome: 'won'`; the command `playOn` carries on.
- **Lone-ram runs in `siege-check`:** not a ram bug. Since 7p buildings wear with time and the check counted wear as ram damage.

## Where things are
- `src/sim/siege.ts` (new): camp plan, engine brains, ladders, climbers, enemy stones' marks.
- `src/sim/raids.ts`: `stepSchedule`, `spawnFrontierRaid`, `newRaid`, `stepRaids`, `endRaid`. `src/sim/raiderTactics.ts`: `planBand`, `stepBand`, `bandBrain`, `attack`.
- `src/sim/engines.ts`: `flyStone`, `loose`, `stepShots`. `src/sim/fire.ts`: `stepPools`.
- `src/sim/army.ts`: `raiderFoe`, `soldierBrain`, `nearestFoe` (fights up top). `src/sim/walks.ts`: `stepWalks`, `heightOf`, `climbTicks`, `walkTop`.
- `src/sim/sim.ts`: `step` (order of business), `applyCommands`. `src/sim/units.ts`: `ramBrain`, `applyInput`.
- `src/sim/bot.ts`: `buildNext`. `tools/siege-check.ts`: `ramRuns`.
