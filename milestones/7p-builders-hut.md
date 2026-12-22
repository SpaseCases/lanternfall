# Milestone 7p: The builder's hut and upkeep (☁🖥 Duet or PC)

Notes written on the PC, 2026-12-21. Goal and done-when: `GAME_DESIGN.md` row 7p. **Before 8 and 8a:** the design says walls are repaired between fights, but no milestone ever built that. Without it a town can't recover from one yearly siege to the next.

Owner, 2026-12-21: "you need to build a builders hut to keep stuff maintained".

## Where things stand
- Buildings have `hp` and lose it in raids. **Nothing gives it back:** the only fix is to demolish and rebuild.
- Any free villager builds (`toSite`, `build` in `economy.ts`, at most `BUILDERS_PER_SITE` a site). There is no builder's job or building.

- **Since 7n:** engine towers (2×2, 1400 hp) can carry an engine. A crew is a job in `economy.ts` that only works during a raid (`crew`); the hut's workers can follow the same pattern the other way round. Three kinds of tower now stand on 2×2 or 1 tile (`tower`, `stairtower`, `enginetower`), and all count as "towers" in the repair order. An engine has no condition of its own: keep it that way.
- `headless-raid --stone --engines=1b1c --rams=1` damages a stone wall by about 500 hp a raid: a ready-made town for the "two raids in a row" check.

## Rules
- **A builder's hut** has its own workers. They repair what's damaged with wood or stone, and nobody repairs without one.
- **Things wear:** each finished building slowly loses condition over the year, and the builders keep it up. Run-down buildings look it (missing shingles, patched planks) and work slower.
- **Repair order:** gates and walls first, then towers, then the rest, nearest first. No repairs within reach of raiders.
- Wear is a share of `hp` in the sim, so a neglected wall is also a weaker wall.

## Checks
- Tests: wear over a year, repair by material, the order, no hut, no materials, raiders near, the hut itself worn or destroyed, save bump, same seed same town.
- `year-runner 4 5` (the full 20 seeds wait for 9k, `DECISIONS.md` 2026-12-22) passes with the bot mayor building huts; it prints wood and stone spent on upkeep. `headless-raid` twice in a row on one town, with and without a hut.
- 📷 one house, one wall and one tower: new, worn and badly worn; a builder repairing a wall.
- Owner playtest: let a raid break a wall, then watch it get repaired.

## Answers (owner, 2026-12-22: the recommended one each time)
1. **The hut only repairs;** free villagers still build. Hut builders build at twice the speed when nothing needs fixing.
2. **Half condition in 2 years, then it stops.** Only raiders destroy things.
3. **A wall, gate or tower knocked down leaves rubble** raiders can walk through; after the raid hut builders rebuild it at full price, or the player clears it. Houses and workplaces are lost. (New: a building at 0 hp is removed today, so repairs alone couldn't close a breach.)
4. **Looks: an open carpenter's shed,** half closed hut, half open work bay with a bench, planks, a ladder, a sawhorse and a stone pile.

Kept from the plan: 30 wood, 2 workers, 40 tiles, about 25 buildings a hut (comes out of the builders' pace, not a cap), a full repair costs a quarter of the price, one "Repair this first" button.

## Rules as built
- New `src/sim/repairs.ts`. Wear once a day at dawn, 1/32 of full hp, never below half and never on lamp posts or sites. Work slows below 80% condition, to 70% speed at half.
- Defences are repaired from 90% down, the rest from 80% (so a long wall doesn't take every hour), always to full. Order: "first", fallen walls and gates, damaged ones, towers, the rest; nearest first. Nothing within 30 m of a raider, nor during a raid.
- Rubble is its own list (`s.ruins`), not a building: the grid is free, so paths, walks and lights need no special case. An engine on a fallen tower is lost; torches and braziers are paid for and put back.
- Repairs are paid from the stores as they go, with parts of a wood or stone kept in `s.owed`.

## Where things are
- `sim/repairs.ts`: `wearDown`, `workSpeed`, `planRepair`, `repairTick`, `rebuild`, `addRuin`, `clearRuins`, `setFirst`.
- `sim/economy.ts`: `JOB_ORDER`, `planJob`, `villagerBrain` (`toRepair`, `repair`, double speed in `build`), `goToWork` timers, `release`, `stepEconomy` (wear).
- `sim/state.ts`: `addBuilding`, `removeBuilding`; `sim/combat.ts`: `damageBuilding`; `sim/build.ts`: `demolish`; `sim/roads.ts`: `buildRoad`; `sim/lights.ts`: `lampSpot`; `sim/migrate.ts`: step 18; `sim/bot.ts`: `buildNext`.
- Drawing and UI: `render/townView.ts` (`layout`, the hp tint near `CHARRED`), `render/city/buildings.ts` (models; `forester` is the pattern), `render/city/worksites.ts`, `render/villagerLife.ts` (`Stop` kind `build`), `game/buildTool.ts` (`TOOLS`, keys), `ui/hud.ts`, `ui/gatePanel.ts`.

## Part A, the rules: done (2026-12-22, PC, branch `m7p-builders-hut`)
- `test/repairs.test.ts` (16 tests), the full `npm test`, typecheck and build pass. Save version 19, with a migration step.
- **Hands:** jobs go to farms, engine crews, the oldest woodcutter, then the hut, then the other woodcutters. With the hut ahead of every woodcutter, two of four bot towns starved.
- **Bot:** a hut at 14 villagers, one builder in each until there are 30; another where 8 buildings have none in reach, or per 30 buildings.
- **`year-runner 4 5`:** 4/4 lost nobody, 4/4 reached a keep. Upkeep over 5 years: 188 to 255 wood, 31 to 55 stone a town; mean condition 89 to 90%. Under 75% are outposts, mines and far woodcutters with no hut in reach. Against `main` (same seeds) the keep stands 3 to 5 days later; villagers at the end 74, 106, 120, 108 (were 94, 98, 116, 114). Tuning waits for 9k.
- **`headless-raid 3 14 --twice`** (timber ring): one piece down in each raid. With a hut it stood again within a day, both times; without, the gap was still open for the second raid. `3 25 --stone --engines=1b1c --rams=2 --twice`: nothing fell; the hut's town ended about 1% stronger. (A raid's light damage stays until a wall is under 90%.)
- `test/sim.test.ts` `siege`: gives back the morning's wear, because those tests count what attackers did.
- Stopgaps to replace: the hut is drawn as a woodcutter (`townView.ts` `layout`), and the scorch tint starts below half condition.
- **To know:** repairing the main building costs a quarter of its last raise (100 wood, 100 stone for a whole keep). An engine on a fallen tower is lost.

## Part B, drawing and UI: to do
1. The hut's model (open carpenter's shed, answer 4), with work spots; `villagerLife.ts` shows a builder at `repair` (a `Stop` like `build`, but `b.work` is 0; see `follow`, `spotFor`, `live`).
2. Worn looks by condition band, on houses and workplaces, walls and towers: missing shingles and patched planks. `layout` runs only when `gridRev` changes, so it also has to run when a building changes band.
3. Rubble for `s.ruins` (wall, gate, towers; timber and stone), and the demolish ghost over it (`ruinAt`).
4. UI: condition and "Repair this first" on a damaged building (`repairFirst`, `hutInReach`, `ruinPrice` are ready); `gatePanel.ts` shows gates only today. The hut's `note`. Undo the stopgaps.
5. 📷 one house, wall and tower: new, worn, badly worn; a builder repairing a wall. Clip check on the new models, the notes for the next milestone, the status in `GAME_DESIGN.md`.

Also in part A: a target with no way to it is skipped, and the hut says so (`canReach`). The outer corner of a closed ring can only be reached from outside, so its builder walks round through the gate; that can take a minute. Browser: the hut builds and repairs a house in the dev build; a wall repair and the rubble were checked headless only, and nothing was measured for frame time.
