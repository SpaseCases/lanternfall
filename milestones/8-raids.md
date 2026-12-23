# 8 · Raids and raiders

Branch `m8-raids`. Row: `GAME_DESIGN.md`, 8 (read it whole: it lists what each raider does). Opus 5.6, high. The siege is 8a, not here. Merge 7h first.

## Answers (owner, 2026-12-22)
1. **Warning:** a horn and a message a day ahead; the side it comes from only if a scout post stands.
2. **Raider horsemen:** from year 3.
3. **Fire arrows:** from year 3, a few archers per band.
4. **What horsemen go after:** "Mostly men in the open, but they can pillage sometimes". So most bands charge archers and loose squads outside the walls; now and then one rides for farms, workers and outlying buildings.
5. **Difficulty** was already settled (2026-12-21, `DECISIONS.md`): raid size, raid growth, starting goods and food spoilage. Spoilage waits for 9b; the table holds its number now.

## Seam
Part A: rules and tests (types, tactics, schedule, difficulty table). Part B: bodies, UI, pictures.

## Design (part A)
- **Roles** (`Unit.role`): axe, sling, bow, firebow, torch, rider; '' for everyone else, bandits are axes. Numbers in `RAIDERS` (`config.ts`).
- **Schedule** (`raidPlan(i, level)`): year 1 has two autumn raids (5 by day, then a night raid); later years summer, autumn day, autumn night, from year 4 spring too. Winter is left to 8a's siege. Size grows by year, not by raid.
- **Warning:** the side is picked a day ahead (`SimState.coming`); a finished scout post names it. Without one the side is told when the band comes in sight of the town (`Raid.seen`).
- **A band** (`Raid.phase`): march, gather out of tower range, assault, then home. Axes split between the best way in, the gate and a weak stretch (`Raid.goals`); shooters and torch-bearers hang back from a closed wall; riders charge men in the open, one band in four pillages. It breaks at about a third of its men.
- **Test towns** (territory off) keep the old march with axes only unless the raid command asks for `mix` or `tactics`, so M2's checks compare.
- **Cover:** a shot at a man up top hits less often than one at a man in the open; men on the ground behind a wall can't be shot at.
- **The M2 ram stall:** when a band's men are all gone its rams are left behind and the raid ends.

## Where things are
- `src/sim/raids.ts`: `stepSchedule`, `spawnRaid`, `spawnFrontierRaid`, `approach`, `stepRaids`; new `endRaid`, `pickSide`.
- `src/sim/raiderTactics.ts` (new): `planBand`, `stepBand`, `bandBrain` and the shooter, torch and rider brains.
- `src/sim/units.ts`: `raiderBrain` (takes a goal building), `applyInput` (speeds). `src/sim/sim.ts`: `step` (raider order of business, the fallen).
- `src/sim/army.ts`: `raiderFoe`, `raiderVsSoldier`, `blow` (pikes against riders). `src/sim/combat.ts`: `stepArrows` (raiders' shots, fire arrows, thrown torches).
- `src/sim/fire.ts`: `setAlight`, the one call every fire goes through (`DECISIONS.md`, 7r). `src/sim/lights.ts`: `raiderBody`, `carriesTorch`.
- `src/sim/config.ts`: `RAIDER`, `RAIDER_MELEE`, `RAIDER_VS_SOLDIER`, `VS`; new `RAIDERS`, `BAND`, `LEVELS`, `raidPlan`, `bandMix`.

## Part A: done (`fcb7080`), checked 2026-12-22
- Typecheck clean; `test/raids.test.ts` 13 of 13; the existing suite all passed (run in 4 parts, no existing test changed).
- `node tools/raid-check.ts --seeds=1-20 --years=1,2,4` (run split into processes, `--sum=files` adds them up): PASS. Mean cost easy 229, normal 470, hard 826; no raid failed to end; the keep fell once (hard, year 4).
- `raid-check --live=14`, seeds 1 and 2: every level is lost on day 6 to the first raid, because the bot mayor builds no towers or squads. For 8a, whose row needs the bot to win some games.
- **Not run yet:** `npm run build`, `headless-raid`, `squad-check`, `siege-check`, `army-motion check`, any browser look.

## Part B: done (2026-12-22)
- **Bodies:** `raider-archer`, `raider-slinger` (three outfits each, near and far), `raider-rider` (two). Kinds `hunter` and `slinger` in `clips.ts` (`slingShot`, `things`), `raiderRider` in `rider.ts`.
- **Drawing** (`unitView.ts`): shooters loose on the sim's shots and face their mark; a broken band runs; riders use the cavalry's branch and fall when killed, not when they ride home. Stones, torches and flames: `missiles.ts`.
- **Screen:** the raid line (`hud.ts`), red toasts for the horn and for villagers cut down, N skips unseen bands, `?level=easy|normal|hard`.

### Checks
- `npm test` all passed (two halves), typecheck and build clean. `squad-check` 15 of 15. `headless-raid` 20 of 20 survived.
- `siege-check`: the layouts are as expected. All 12 lone-ram runs say NOT AS EXPECTED; `main` before 8 (890179a) gives exactly the same output (2 seeds), so 8 didn't cause it. Not looked into.
- `army-motion check`: `hunter` 12 of 13 (the shot: right forearm turned 101°, limit 86). `slinger`: the shot (a wrist at 79° for a moment overhead), guard and idle (2.6 and 3.0 cm of hand or cord in the skirt) are listed; left, too small to see. Its `rest` has 3.6 cm of cord in the skirt, left too.
- `tack-check --raider`: idle, walk, trot, rear and fall pass; gallop has the horse's cheek 1 to 2 mm through the bridle. Sampled frames (every 3rd to 8th), not all.
- Browser, production build: no errors after one fix (the flame's shape failed to build and stopped the drawing; no test covers it). 150 fps on the PC, unthrottled.
- **Not checked:** the frame time at 4× CPU slowdown, riders pillaging and raiders fleeing on screen, sound (raids have none yet).

### Pictures
`milestones/8-shots/`: the new raiders, a band shooting at a manned wall, fire arrows, horsemen riding down archers, thrown torches.

### Owner playtest
1. An early raid: a new town to its first autumn. Is the horn a day ahead enough warning? Does the band look like it has a plan?
2. A year-4 raid (or in the console `__lanternfall.spawnRaid({size: 30, tactics: true, mix: ['rider','rider','rider','sling','sling','bow','bow','firebow','torch']})`). Are archers on the wall losing too many men? Are the horsemen frightening or unfair?
