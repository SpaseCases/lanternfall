# Milestone 5: Economy v1 (☁ cloud)

Goal and done-when: `GAME_DESIGN.md` milestone row 5 (`grep -n "Economy v1" GAME_DESIGN.md`). This file holds the open questions for M5's question round, which happens on the PC when its cloud prompt is written. The cloud build ships on these answers or on the recommended ones, and records which.

## Open questions (from M4, recommended answer first)
1. **Trees as sim nodes.** Woodcutters fell nearby trees, so trees move into the sim. (a) Only trees inside a radius of the town's buildable area become sim nodes, and the far woods stay render-only *(recommended: keeps the state small and the far forest free)*; (b) every tree becomes a node.
2. **Carts on roads.** (a) Carts are render-only and follow a villager carrying goods, while the sim only moves the villager *(recommended: no new unit kind, no save change for carts)*; (b) carts are sim units that raiders can attack.
3. **The general during the economy.** (a) He stays out of the economy (no jobs, no carrying) *(recommended)*; (b) he can haul or build when you drive him.
4. **Save version.** M5 changes the state shape (resources, nodes, stores): v4 → v5 with a migration and its test, as the rules require. Confirm that old v4 test-town saves only need to load, not keep their exact economy.

## Answers used (2026-12-14, Duet)
Case said "Start milestone 5" and gave no new answers, so the build uses the recommended ones: (1a) only the valley's trees (520 per town, the same spots the M3c forest draws) are sim nodes, the far woods stay drawn only; (2a) carts are render-only; (3a) the general stays out of the economy; (4) save v4 → v5 with a migration and test. The keep start stays (keep, 4 villagers, 200 wood, 50 stone, plus 120 food).

## What was built
- **Goods:** wood, stone, food, ore, iron, weapons, gold (`src/sim/config.ts` `RESOURCES`). The keep stores 300 of each, every storehouse adds 200; gold has no cap. Goods past the cap are lost and work that makes them waits.
- **Builders:** a placed building is a site (`work` > 0) that does nothing until free villagers walk out and build it (up to 3 at a time). The town keeps 2 villagers free of jobs for building and hauling (the HUD's "Free hands −/+", command `reserve`); `staff` sets workers per building. Demolishing a site gives back its whole cost.
- **Nodes (`src/sim/nodes.ts`):** trees from the land's groves, stone in the rocky patches, two ore seams per town, all placed from the seed (pure, `hash2`). Woodcutters fell trees within 12 tiles; a felled tree leaves a stump that grows back in a year. A building or road over trees clears them for good and the wood goes to the stores. Quarries and mines must sit on or beside their deposit, dig the tiles under and around them, and stop (workers freed) when it runs out. Walls and gates may cross deposits.
- **Farms:** tended in spring and summer, harvested in autumn, fallow in winter.
- **Chains:** mine → ore; smelter: 4 ore + 2 wood → 2 iron; smithy: 2 iron + 1 wood → weapons.
- **Upkeep (dawn):** each villager eats 2 food a day; houses burn 1 firewood a day in autumn and winter. Haulers fill house pantries with food (and firewood from autumn). A villager who goes hungry 2 mornings running leaves. Fed house folk pay 1 gold each. Idle villagers cut firewood near a store in autumn and winter when wood runs low.
- **Hauling:** workers carry to the nearest store; haulers carry pantry loads to houses; a load of 8 or more is drawn as a handcart (render-only, `src/render/carts.ts`); haulers' paths already prefer roads.
- **Bot mayor (`src/sim/bot.ts`) and year runner (`tools/year-runner.ts`).**
- **Renderer and HUD:** models for farm (crop grows and turns gold by season), storehouse, mine, smelter, smithy, three site stages, stone and ore rocks (shrink as dug); valley trees drawn from the sim (tree, stump or gone); goods bar with caps, villagers and free count; the build bar's new keys; a line saying why a spot won't take a building.

## Results
- `node tools/year-runner.ts 20 5`: **20/20 towns lost nobody to hunger over 5 years, 0 hungry mornings**; average 118.5 villagers, 1329 food, 258 weapons, 1763 gold after 5 years (raids off). Curves: `milestones/5-economy/curves.svg`.
- `npm test`: 58 pass (13 new in `test/economy.test.ts`). Typecheck and build clean.
- Raids: `headless-raid.ts 20 12` day and night and `siege-check.ts 8 40 --quick` give the same outcomes per seed as before (walls hit, damage, kills, keep hp, time); only the state hash changes, because the state now holds goods and nodes. The test and siege towns clear deposits inside their rings and finish every building at once, so their layouts are as before.
- Top-down maps of a bot town (seed 3, day 1 to year 2): `/mnt/project-files/lanternfall/m5-screens/`. No 3D shots: the cloud computer had no browser this time.

## Left for the PC
- Playtest a town by hand from the keep start; the dev hook `__lanternfall.botTown(seed, days)` grows one with the bot (raids off) to look at.
- 60 fps check on the preview build with a grown town (`botTown(3, 40)`): the crop, rocks, site and cart meshes are new.
- Look at the new building models, the sites, stumps, rocks and carts in all four seasons, and the HUD at 1280×800 (the build bar is 13 buttons and wraps if narrow).
- Per-building worker counts have a command (`staff`) but no click-on-a-building panel yet.

## Keys (changed)
1 house · 2 farm · 3 woodcutter · 4 quarry · 5 mine · 6 storehouse · 7 smelter · 8 smithy · 9 wall · 0 gate · T tower · R road · X demolish.

## Status check (2026-12-14, PC)
- PR 5 merged. On `main`: tests, typecheck, build pass; year runner 20/20; raid and siege checks as expected.
- Smoke check of the deployed build: a `botTown(3, 40)` town and first person load with no console errors. Not a look or fps check.
- Fixed: the controls help overlapped the goods bar; `botTown` showed a nonsense raid countdown (now "Raids off").
- Still open: everything under "Left for the PC" except the dev-hook town loading.
