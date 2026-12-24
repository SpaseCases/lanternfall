# Milestone 9g: Upgrades (☁🖥 Duet or PC, branch `m9g-upgrades`)

Goal and done-when: `GAME_DESIGN.md` row 9g. Sonnet 5.6 medium. No `year-runner` here (`CLAUDE.md`: bot-town runs wait for 9k), but the bot mayor is taught to upgrade.

## What's already there (after 9t)
- **Upgrading in place** exists for the church and tavern: `src/sim/grand.ts` (`grandProblem`, `toGrand`, `enlarge`), numbers in `GRAND` (`config.ts`), the button in `src/ui/buildingPanel.ts`, `Building.grade`. It's the pattern to follow.
- A house holds `VILLAGERS_PER_HOUSE`; `housingCap` and `homeFor` (`economy.ts`) read it, and `bedOf` (`home.ts`). A storehouse adds `STORE_ADD` (`stores.ts` `capacity`).
- 9t: refugees with no bed sleep in the main building, so more room in houses matters more.

## Checks
- Tests: an upgrade never loses goods, workers or people; it can't be paid for twice; it waits for its main-building level; save bump.
- One picture sheet of the new models. `clip-check` on those only.

## The owner's answers (2026-12-23)
1. **A better house gives** "Room, happiness, and taxes": room 2, 3, 4; people stay in while the builders work. A cottage needs a hall, a stone house a manor.
2. **House looks:** new huts to start, the four houses of before are the cottages, new stone houses with slate roofs on top.
3. **Work buildings:** workshops 25% faster with the same workers, a storehouse holds 500 instead of 250, barracks keep 3 squads instead of 2. New storehouse and barracks models; workshops get stone footings and a better roof. One step each, at a manor.
4. **Towers:** range 20 to 25 m, 500 to 900 hp, the same damage, at a manor.

(The old question 2 was wrong about the church: it closes while it is enlarged. These buildings don't.)

## Where things are
- `src/sim/upgrades.ts`: every rule (`stepProblem`, `buildUp`, `builtUp`, `roomIn`, `storeRoom`, `squadsAt`, `towerRange`, `shopPace`). Numbers: `UPGRADES`, `BETTER`, `HOUSE` in `config.ts`. An upgrade under way is `Building.up`, never `work` (that means unfinished, and shuts the building).
- `src/ui/upgradeWords.ts`: what a step gives; `buildingPanel.ts`: the button.
- `src/render/city/homes.ts`: huts and stone houses. `bettered.ts`: `stoneShop`, `greatTower`, warehouse, great barracks, `upScaffold`. `buildings.ts`: `modelOf(b)`, `houseOf(id, grade)`.
- `src/sim/bot.ts` `toBuildUp`: the bot mayor builds up too.

## Result (2026-12-23, on the PC)
Built: all of the above. Save version 39 (older saves are refused).

**Checks:** 71 test files, typecheck and build pass. Clip check: the new models are clean, and the great towers in all six clan styles. In the game (production build, Chrome): a town of all three house grades with two upgrades under way, no errors but a missing `favicon.ico`; the panel's button, clicked, took its price and started the work.

**Failed on the way, fixed:** scaffold poles through one hut and the forge; the banners of the bastion clan's timber tower through its floor log.

**Known, not from here:** `clip-check --town` prints 62 small overlaps in a bot town (crop leaves in field fences, berry bushes in carts); the code before 9g prints the same.

**Assumed:**
- An upgraded tower shows a slate roof, a stone skirt and banners. The question said "a roofed fighting top", but every tower already had a roof.
- Better homes are worth up to 5 happiness, taken from warmth (10 to 5), so the total stays 100.
- "Workshops" are the windmill, bakery, smokehouse, brewery, smelter, smithy, forge, coppersmith, mint and weaver.
- An upgrade under way pays back in full if the building is taken down.

**Not checked:** prices and balance (9k tests, 9l tunes; no `year-runner` run, so the bot building up in a long town is only covered by a unit test); frame time on a slowed CPU; the fight feel of longer tower range.

**Owner playtest:** does the town look richer as it grows? Say which house or workshop looks wrong, and whether an upgrade feels worth its price.

Pictures: `milestones/9g-shots/`.
