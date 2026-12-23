# Milestone 9b: Fields, bread and berries (☁🖥 Duet or PC)

**Updated 2026-12-21:** comes after 9a (villagers sleep at night, so take the work rates from there), and food spoilage is added.

Notes written by Duet with 7i (2026-12-20), from `GAME_DESIGN.md` row 9b. Goal and done-when: the row. 7j is built; M8 waits for 7h (horses from 7g), so 9b waits only for 9a.

## Status (2026-12-23, branch `m9b-fields`)
**Built, both halves.** Owner playtest pending. Not pushed or merged.

### Where things are
- `src/sim/fields.ts`: `fieldPlan`, `dragField`, `fieldPrice` (9 tiles free, then dearer), `starterField`, `setCrop`, `removeField`, `tend`, `furrow`, `gapAt` (fence gaps), `fenceCuts`.
- `src/sim/berries.ts`: `placeBushes`, `ripenBushes`, `bushesNear`, `pickBerries`. `src/sim/larder.ts`: `foodOf`, `eat`, `enoughBread`, `spoilFood`, `inGranary`.
- `src/sim/economy.ts`: `workField`, `pantryKind`, `made`, `loadOf`, `JOB_ORDER`. `src/sim/build.ts`: `layField`. `src/sim/bot.ts`: `tillage`, `larderWorth`, `tilesWanted`. Numbers in `config.ts`: `CROP`, `FIELD`, `BERRY`, `SPOIL`, `PERISHABLE`, `RECIPES`.
- `src/render/city/farmstead.ts`: `farmhouse` (model `farm`), `windmill`, `bakery`, `granary`, `gatherer`, `scarecrow`, `berryBush`, `berryFruit` (two halves). `src/render/bushes.ts`: `bushesOf`, `bushCircles`, `bushTiles`.
- `src/render/townView.ts`: `layCrops` (fields, scarecrows), `layBushes`, `turnSails`. `src/render/city/crops.ts`: `fieldSoil`, `fieldFence`, `cropVeg`, `patchesOf`, `cropLook`, `standsOf`, `earthOf` (snow), `scarecrowAt`.
- Turning parts: `spinning` (`moving.ts`), `Motion.spin` and `spinAttributes` (`props.ts`), the shader in `townMaterial.ts` (`life.z`: the angle).
- `src/ui/foodWords.ts`: `foodSays`, `spoiledSays`, `fieldSays`, `cropFixed`; the field panel is in `buildingPanel.ts`.
- `src/game/buildTool.ts`: tools `field` and `wheat`. `src/ui/hud.ts`: `toolCost`, goods names. `src/render/villagerLife.ts`: work at fields and bushes.

### Result of the drawing half (2026-12-23)
- Five models of their own (1,500 to 2,240 triangles each). The mill's sails turn only while the miller works and stop where they are; the oven smokes only while someone bakes.
- Berry bushes in explored land: green, russet, then bare; full, half picked or picked clean. People walk round them, and the drawn woods leave their tiles clear.
- Winter: snow over the furrows, a wheat field's stubble standing out of it all winter, a vegetable plot bare. A scarecrow on every field of 9 tiles or more.
- HUD: one food cell ("Food 239 · 9 days: bread 71, vegetables 143, berries 25") and "Spoiled today 14". Click a field: its growth, its crop (vegetables or wheat), take it up.
- Checked in the browser: the town in summer and winter, the sails, the panel by clicking. The mill, bakery, granary and a second gatherer's hut were put in with the dev hook for that look, and so were the bushes beside the hut.
- Known and left: vegetables brush the fence and the scarecrow's pole by up to 15 cm in bot towns (`clip-check --town`); a mill's shadow keeps still while its sails turn.
- Not checked: frame time, first person beside the new buildings.

### Checks so far
- Bot towns, 3 years, seeds 1 to 4: nobody left, hungry mornings 1/0/0/0, 22/35/46/30 villagers at the end (9a had about 45 on average then, so growth is slower: for 9k and 9l). Every new building was built and used. The earlier 5-year run failed (seeds 2, 3 and 4 lost 32, 4 and 8 people) before retuning, and **wasn't repeated**: the owner moved bot-town runs to 9k.
- Not run: `headless-raid`, `siege-check` (9k), any browser look.
- Owner playtest, pending: feed a town through a winter on two crops, and see what spoiled.

## Where things stand (before 9b)
- **A farm is one 3×3 building** (`BUILDINGS.farm`: 20 wood, 2 workers). Its crop is `held` on the building: tended by its workers up to `CROP.max` (240 since 9a) from spring to summer, harvested into `food` in autumn, nothing in winter (`economy.ts`, the villager brain). The town view draws crop rows that turn gold in autumn and vanish in winter.
- **Food is one number** (`s.food`), eaten at dawn upkeep (`FOOD_PER_DAY` a villager); `GAME_DESIGN.md` says it should be "made of kinds" (bread, vegetables, meat, fish, berries, eggs), more kinds making people happier (that part is 9c's happiness).
- **The bot mayor** builds a farm first, then one per six villagers (`bot.ts`); the year runner passes on that.
- **No wild food.** No berry bushes, deer or fish (deer and fish are 9d).
- 7i put lamp posts beside houses and roads (villagers place them); a field drag must not run over them, and they keep off fields.

## Rules (proposed)
- **Fields are dragged** like walls or roads: a rectangle of field tiles worked from a **farmhouse** within reach. A crop per field, picked in a small panel. Field tiles are walkable (like creeks and roads: people cross them), not buildable.
- **Crops in 9b:** wheat (→ windmill → bakery → bread) and vegetables (straight to food). Barley comes with the brewery (9c), flax with the weaver (9f).
- **Food by kind:** the stock keeps bread, vegetables and berries apart (meat and fish join in 9d); upkeep eats from all of them; the HUD shows the split.
- **Berry bushes:** wild bushes from the seed in meadows and forest edges; a gatherer's hut picks those in reach from summer to autumn; bushes bear again next year.
- **Food spoils** (owner, 2026-12-21: "Make food spoilage a thing"). Each kind loses a share at dawn, in the stores and in house pantries (`home.held`). Grain and flour hardly spoil, so the bakery bakes only as much bread as the town will soon eat. A **granary** slows spoilage for what it holds. The HUD says how much spoiled today.
  - A year is 12 days since 9a (3 a season, 4 minutes each) and the big harvest comes once a year, so a small daily rate is a big loss: 10% a day is 57% gone in a year. Set the rates with the year runner, not by feel.
  - The rate is multiplied by the town's difficulty (table in 8). If 8 isn't built yet, leave one named number in `config.ts` for it.
  - Meat, fish and the smokehouse come with 9d.
- **Winter rest:** fields show stubble after harvest and snow in winter, so a resting field reads at a glance.
- **Save version bump** (old saves start a new town for now, as the owner said on 2026-12-14).

## Checks
- `year-runner 4 5` passes with the bot mayor using fields, the windmill, the bakery and the gatherer; the tool prints how many of each it built and what they made.
- Tests: a field drag (sizes, over roads and lamps, outside your land, on water), growth by season, the wheat chain, berries regrowing, food by kind and upkeep, spoilage by kind in stores and pantries, the granary, the save.
- The year runner prints what spoiled per kind and year; no town starves from spoilage alone on the bot's play.
- `headless-raid` and `siege-check` keep their outcomes.
- Owner playtest: feed a town through a winter on two crops.

## Questions (each has a recommended answer; silence keeps it)
1. **How do fields and farms fit together?** Recommended: a farmhouse (20 wood, 2 workers) tends fields you drag within 10 tiles of it, up to 48 field tiles each; today's 3×3 farm becomes a farmhouse with a 3×3 field already dragged.
2. **Which crops now?** Recommended: wheat and vegetables. Vegetables give food at harvest straight away; wheat gives more food per tile once milled and baked.
3. **What do the mill and bakery cost and make?** Recommended: windmill 40 wood + 20 stone, 1 worker; bakery 30 wood + 10 stone, 2 workers, and it burns firewood; 1 wheat → 1 flour → 2 bread.
4. **Berries:** Recommended: a gatherer's hut (10 wood, 1 worker) picks wild bushes within 12 tiles from mid-summer to autumn; picked bushes bear again the next summer.
5. **Food by kind:** Recommended: kept apart and shown in the HUD, eaten evenly; nothing needs a kind yet (variety pays off in 9c's happiness).
6. **How fast does food spoil, and what stops it?** Recommended: a day costs grain and flour 1%, vegetables 6%, bread 12%, berries 15%; a granary (40 wood + 20 stone, holds 200 food) halves it, and winter cold halves it again.

## Answers (owner, 2026-12-23)
1. "Farmhouse plus drag, make bigger farms cost more": fields are dragged round a farmhouse; every field tile past the free 3×3 costs wood.
2. Bread feeds more: vegetables are food at once, 1 wheat → 1 flour → 2 bread; windmill and bakery at the proposed prices.
3. Medium spoilage (the rates in question 6).
4. Fields get a low woven fence with gaps people walk through.
Berries and food by kind: the recommended answers.
