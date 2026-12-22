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

## Questions (each has a recommended answer; silence keeps it)
1. **Is the hut needed to build new things too?** Recommended: no, free villagers still build, and builders from the hut are twice as fast. Otherwise a new camp can't start.
2. **How fast do things wear, and can they fall down?** Recommended: a building left alone drops to half condition in 2 years and stops there. Only raiders destroy things.
3. **Cost and reach?** Recommended: 30 wood, 2 workers, one hut looks after about 25 buildings within 40 tiles. Repairs cost a quarter of the building's price for a full repair.
4. **Can you set what gets repaired first?** Recommended: one button on a damaged building, "repair this first".
