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
- Part B: `src/render/unitView.ts` (bodies at line 160 and 440 to 650, arrows at 684, cheering at 401), `src/render/castLooks.ts`, `src/ui/hud.ts` (the raid line), `src/game/raidBands.ts`, `tools/people/army/` (bodies and movements).
