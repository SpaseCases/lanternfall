# 8b · The general's gear (🖥 PC only)

Branch `m8b-general-gear`, in its own worktree, from `main` at `4997cbb`. Row: `GAME_DESIGN.md`, 8b. Opus 5.6, high. Built beside 8a (`m8a-siege`), which isn't merged.

## The ask
- Owner, 2026-12-16: "Give upgrades to the general like a war horse ... ax in both separate ... torch, the sword and the shield to start".
- Owner, 2026-12-21: "Add a mace and crossbow weapon along with a calvery lance. Same deal with the upgrade process for general".
- Helping to build is 9n, not here. Capture and ransom are 9.

## Where things stand
- He has sword, axe and bow from the start (`WEAPON_ORDER`); no torch, mace, crossbow, lance or horse.
- Mace and crossbow: modelled and posed for look pictures, in his own eyes too (`firstPerson.ts`). Not baked, no swing or reload.
- The cavalry's horse, saddle, lance and riders are baked and in the game (7g, 7h). In first person his body isn't drawn, and the saddle and reins are part of the rider's body, so his own horse needs its tack baked without a man.
- The smithy and stable stand from the manor on. Tax is 1 gold a villager a day; a cavalry horse costs 15 gold.

## Answers (owner, 2026-12-22: the recommended one each time)
1. **Steering:** the horse turns toward where you look; W and S for pace, Shift to gallop. Works on a trackpad.
2. **In the saddle:** lance, sword, mace and bow. The axe and crossbow need both hands and his feet on the ground.
3. **Horse killed:** it has its own health; he's thrown, gets up on foot, and buys another at full price.
4. **Prices:** middling, the table below.

## The gear
Numbers are first guesses for the balance pass (9k).

| Thing | Bought at | Price (middling) | What it's for |
|---|---|---|---|
| Sword, shield, torch | start | free | the torch goes in the shield hand (T swaps them): it lights the ground round him and shows raiders to towers; no blocking with it |
| Mace | smithy | 40 gold, 4 iron | one hand, with the shield; slower than the sword, staggers longest |
| Axe | smithy | 40 gold, 4 iron | both hands, widest and hardest swing (as now) |
| Bow | smithy | 50 gold, 2 iron | fast, arcs, stronger the longer it's drawn (as now) |
| Crossbow | smithy | 90 gold, 6 iron | one flat, heavy bolt, then about 3 s to reload at a slow walk; stays loaded |
| Lance | smithy | 60 gold, 4 iron | saddle only; the blow grows with the horse's speed |
| War horse | stable | 120 gold | his own, not one of the cavalry's |

- Buying: click the smithy or the stable, buttons in the building's panel. The building must be finished. What he owns he keeps, also when he falls or the smithy is lost.
- Keys 1 to 6 for the weapons, unowned ones greyed out; Q the last one; E gets on and off the horse (9n's one interact key starts here).
- Mounted: no ladders, stair towers or doors; pikes don't brace against him, since raiders have none.
- Leaving first person: he rides home and the horse goes back to the stable.

## Seam
Part A: rules and tests (owning, buying, mace, crossbow, torch, horse, lance). Part B: first-person weapons and riding, his mounted body, panels, HUD, the hold checks, one browser look.

## Part A: done
- `src/sim/gear.ts`: `gearProblem`, `buyGear`, `giveGear`, `canHold`, `torchLit`. `src/sim/ride.ts`: `bringHorse`, `useHorse`, `rideAct`, `nextStep` (for the renderer), `trample`, `lanceAct`, `horseTakes`, `stableHorse`. Numbers: `GEAR`, `CROSSBOW`, `HORSEBACK`, `LANCE`, `MELEE.mace` in `config.ts`. Commands `gear` and (tests, dev) `giveGear`. Tests: `test/gear.test.ts`.
- The horse waits beside the main building's door when he comes out, and is stabled when he goes in or falls. Left standing in the field it can't be hurt.
- Extra, small: raiders in the way of a galloping horse are run down (16 damage), and each costs it some pace, so a charge goes about four men deep.

## Beside 8a
- 8a also edits `general.ts` (`strike`, `stepBolts`, `raiderVsGeneral`), `types.ts`, `config.ts`, `migrate.ts` and `sim.ts`. Keep new rules in new files and edits to shared functions small.
- Both bump the save version from 22. Whichever merges second merges `main` in first and takes the next number.
- The row asks for a short look at 7i, 7m, 7n, 7p, 7r, 8 and 8a. 8a isn't merged, so its look waits for the next PC milestone.

## Where things are
- `src/sim/general.ts`: `commandGeneral` (spawns him), `generalAct` (input, swings, draw, moving), `strike`, `loose`, `stepBolts`, `raiderVsGeneral`, `hitGeneral`, `shotAtGeneral`, `generalGone`.
- `src/sim/config.ts`: `GENERAL`, `WEAPON_ORDER`, `MELEE`, `BOW`, `HORSE`, `CAVALRY`. `src/sim/types.ts`: `General`, `GeneralInput`, `Bolt`, `Command`. `src/sim/lights.ts`: lit ground. `src/sim/stable.ts`: `buyHorses`.
- `src/game/firstPerson.ts`: `onKey`, `command`, `updateCamera` (eye height). `src/main.ts`: the general's block, `viewModel.update`, `nightLights.update`.
- `src/render/general/viewModel.ts`: `SWINGS`, `createViewModel`; pieces from `tools/people/army/ownEyes.ts` through `tools/bake-general-gear.ts`; holds checked by `src/dev/holdChecks.ts` (`PAIRS`, `frameProblems`) and `test/viewModel.test.ts`.
- `tools/people/army/`: `firstPerson.ts` (mace and crossbow through his eyes), `moments.ts` (their body poses), `rider.ts` (`tackFor`, `seated`), `ridden.ts` (`figure`, `take`). `tools/bake-riders.ts`, `tools/bake-army.ts`.
- `src/render/unitView.ts`: `GENERAL_CHAR`, the cavalry's branch in `update`, `torchPoints`. `src/render/riderActs.ts`: `rideGait`.
- `src/ui/generalHud.ts`, `src/ui/buildingPanel.ts`.
