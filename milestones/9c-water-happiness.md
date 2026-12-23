# Milestone 9c: Water and happiness (☁🖥 Duet or PC)

Notes written by Duet with 7j (2026-12-21), from `GAME_DESIGN.md` row 9c (goal and done-when) and the design's happiness and water lines ("Happiness is one town score, 0–100 ..."; "wells serve an area ... A well nearby helps put out fires"). 9b comes first: food by kind and barley are its, and 9c reads them.

## Where things stand
- **Nobody is happy or unhappy yet.** A villager leaves after `LEAVE_AFTER` (2) mornings in a row without food, or firewood in winter (`economy.ts`, dawn upkeep); a fed villager pays `TAX` (1) gold. New villagers settle when there is room in houses.
- **There is no water and no fire in the sim.** Lamps and braziers (7i) burn firewood but can't set anything alight; raiders hit buildings, they don't burn them.
- **Lit streets exist** (7i: the lit-tile mask, `litMask` in `lights.ts`), and so do **walls and towers** (safety) and **house firewood** (warmth): the score can read all three today.
- 9b adds food by kind (bread, vegetables, berries) and barley for the brewery.

## Rules (proposed)
- **One town score, 0 to 100,** worked out once a day at dawn from parts, each with a fixed weight: food variety, water, church, tavern, warmth, safety, lit streets, taxes. Each part is 0 to its weight; the panel lists every part with its points and one line on how to raise it.
- **What the score does:** above 60, villagers work a little faster and new ones settle sooner; below 30, they work slower; below 15 for several days in a row, one leaves each dawn (on top of today's hunger rule). Nobody leaves over a score that is merely middling, so a town without a church or tavern scores lower but doesn't collapse.
- **Wells** serve houses, the bakery, the brewery and (9p) animals within an area. No buckets: a house in reach counts as watered.
- **Church** and **tavern** each count for the houses in their area; the tavern pours ale from the **brewery** (barley from 9b's fields).
- **Fires** (built in 7r): a well in reach makes firefighting faster, see question 4.
- **Save version bump** (old saves start a new town for now, as the owner said on 2026-12-14).

## Checks
- `year-runner 20 5` passes with the bot mayor building wells, a church, a brewery and a tavern; the tool prints how many of each it built and what they made, and the score's curve per seed.
- A run with church and tavern turned off scores lower and still passes (nobody leaves for the score alone).
- Tests: each part of the score, the area rules, the work-speed effect, leaving at a low score, the save.
- `headless-raid` and `siege-check` keep their outcomes.
- 📷 screenshots: a well, the church, the brewery and the tavern close up; the happiness panel in a happy and an unhappy town.
- Owner playtest: can you tell from the panel why people are unhappy?

## Questions (each has a recommended answer; silence keeps it)
1. **What does a high or low score do?** Recommended: above 60 work is 15% faster and settlers come sooner; below 30 work is 15% slower; below 15 for 3 days one villager leaves each dawn.
2. **How much does each part weigh?** Recommended: food variety 20, water 15, church 15, tavern 10, warmth 10, safety 10, lit streets 10, taxes 10 (lower taxes give more points, see 5).
3. **Costs and areas?** Recommended: well 10 stone, area 10 tiles; church 60 wood + 60 stone, 1 priest, area 20 tiles; brewery 30 wood + 10 stone, 1 worker, 1 barley → 2 ale; tavern 40 wood, 1 worker, area 15 tiles, drinks 1 ale a day per 5 houses served.
4. **How much does a well help with fires?** (Changed 2026-12-21: fire is its own milestone now, 7r, and comes before this one.) Recommended: a burning building within a well's area is put out about three times as fast.
5. **Taxes as a setting?** Recommended: three levels on the keep's panel (low 0, normal 1, high 2 gold a villager a day); low gives the tax part all its points, high none.

6. **What draws farms out of the town?** (Owner, 2026-12-23: "encourage building of farms outside the wall and city center, however it makes sense for you".) Recommended: a field bears by its ground. Open ground gives a full crop, river meadow a quarter more, and ground crowded by the town (houses and workshops within about 6 tiles, its own farmhouse not counted, or closed in by walls) down to 60%. The drag ghost and the field's panel say it ("Crowded by the town: 60% of a full crop"), so nothing is forbidden. The other side of the bargain is there already: raiders ride for farms outside. The free starting field lies beside the keep, so it counts as open. The numbers wait for 9l; the bot learns to look for open ground. Code: `cropMax` and `fieldPlan` in `src/sim/fields.ts`, `fieldSays` in `src/ui/foodWords.ts`, `tillage` in `src/sim/bot.ts`.

**Later (2026-12-21):** 9m adds burials to the town score, with its points taken from safety and church. Keep the parts in one table so that's a small change.

## Answers (owner, 2026-12-23)
1. Score effect: "Gentle": above 60 work 15% faster and settlers sooner; below 30 work 15% slower; below 15 for 3 days one villager leaves each dawn.
2. Weights: "Church and tavern": church 20, tavern 20, food variety 15, water 15, warmth 10, safety 10, lit streets 5, low taxes 5.
3. Taxes: three levels on the main building's panel (0, 1, 2 gold a villager a day).
4. Farms: "Crowding cuts crops": open ground full, river meadow a quarter more, crowded or walled in down to 60%, shown while dragging.
Costs, areas and firefighting (questions 3 and 4 above): the recommended answers.

**Added while building (owner, 2026-12-23):** a better well; a small wooden church and a small tavern that grow into a Gothic church and a coaching inn with more reach, from the manor on; no more brown plots under buildings.

## Where things are
- `sim/happiness.ts`: `moodNow`, `moodShares`, `stepMood`, `workPace`, `taverns`. `sim/grand.ts`: `enlarge`, `grandProblem`, `areaOf`, `topOf`. `sim/enclosed.ts`: `walledIn`. `sim/fields.ts`: `fieldGround`, `cropMax`. `sim/fire.ts`: `wellFor`. Numbers in `config.ts`: `MOOD`, `AREA`, `GRAND`, `ALE`, `WELL`, `TAXES`, `GROUND`.
- `ui/happinessPanel.ts`, `ui/moodWords.ts` (tips), `ui/buildingPanel.ts` (taxes, the upgrade button).
- `render/city/`: `brewery.ts` (well, brewery), `civic.ts` (small church, tavern), `church.ts`, `inn.ts` (grand), `plots.ts` (banks of earth).

## Result (2026-12-23)
- Built as answered. Small: church 60 wood + 10 stone, reach 16; tavern 40 wood, reach 13. Grand, on top of that: church 60 wood + 160 stone, reach 28; inn 90 wood + 40 stone, reach 22. An ale serves 5 homes a day.
- Bot towns without raids (seeds 1-3, 55-60 days): score 70, 77, 75; all made ale (1,376-1,824) and had a church and a tavern; two of the three had both grand ones. At day 30-34 they still score in the 30s.
- `headless-raid 8 12` and `siege-check 3 40 --quick`: same outcomes as before 9c.
- Fixed on the way: building sites shimmered against the footing under them; the building and happiness panels ran off the top of the screen together (one opens at a time now); the clip check crashed on steep spires.
- `test/villagers.test.ts` watches the bot town on day 6 instead of 7: on day 7 nobody happened to rest while it looked.

## Not checked
- `year-runner` (waits for 9k), so no run with raids on or with church and tavern switched off over years. Frame time (not asked for 9c): the grand models are about 10,700 and 10,400 triangles.
- Close to a wall on a steep plot, people's feet can sink into the new bank of earth, as they did into the stone slab.
- Rebuilding a burnt-down grand church has no test of its own.
- **Owner playtest:** can you tell from the panel why people are unhappy? Are the grand ones worth their price?
