# Milestone 7r: Fire (☁🖥 Duet or PC, 📷)

Notes written on the PC, 2026-12-21. Goal and done-when: `GAME_DESIGN.md` row 7r. After 7p (burnt buildings need repairing), before 8 (its torch-bearers set fires).

Owner, 2026-12-21: "Add a milestone for dogs, either be companions or herding dogs, and fire". Read as two milestones; dogs are 9r. Then, the same day: "Make it so raiders can use fire, maybe in the catapult or arrows or something and that small wildfires can start. Also make it so lightning can start fires".

## Where things stand
- **Nothing can burn.** Raiders carry torches at night (7i), but only for light. Lamps, braziers and hearths use firewood and set nothing alight.
- Fire was spread over three plans: torch-bearers in 8, wells in 9c, rain in 9h. This milestone builds the fire itself, and the others plug into it (table below).
- Trees are sim nodes (about 10,000 a map, `nodes.ts`), so a burnt tree can really be gone and grow back (`TREE_REGROW`, the forester).
- Flames, smoke and sparks already exist as one instanced draw (`src/render/city/buildingFx.ts`, `licking` in `moving.ts`), and lights at night as a pool (`nightLights.ts`).

- **Since 7p:** condition is drawn by `wearOf` (`render/city/wearing.ts`) and a scorch tint below half hp (`townView.ts`, `CHARRED`); a charred shell can build on both. Repairs are `sim/repairs.ts`: `RUINS` lists what leaves rubble (`s.ruins`) at 0 hp. Houses and workplaces are lost today, so a shell the hut repairs needs a rule there. `ui/repairWords.ts` is where "On fire" goes in the panel. Save version is 19.

## Rules
- **A building catches, burns and spreads.** Fire is a level on each building in the sim. It eats `hp`, grows if nobody fights it, and can jump to buildings close by. Wood and thatch burn well, stone hardly at all, so gaps and stone walls stop a fire.
- **Villagers fight it.** The nearest free ones run with buckets and form a line. In a raid only those not near raiders do.
- **What's left:** a burnt building stays as a charred shell that the builder's hut (7p) repairs, or you clear it. Goods inside are partly lost.
- **Small wildfires:** dry woods and grass, and ripe crops once 9b exists, can catch and spread slowly from tile to tile, mostly in summer and early autumn, never in winter. Water, roads, bare ground and felled strips stop them. Each one burns itself out at a size limit, so it never eats a whole forest. At the town's edge it can set buildings alight, and a burning building can start one.
- **One way in for every cause:** a single "set alight here, this hot" call that works on a building, a tree or a ground tile. Later milestones only call it:

| Who starts it | Built in |
|---|---|
| Dev hook, tests, accidents (question 1) | 7r |
| Raiders' torches and **fire arrows** | 8 |
| Raiders' **catapult and trebuchet with burning pitch** | 8a |
| **Lightning** | 9h |
| Your tower engines (question 3) | 7r |
- Fires light the ground around them at night (7i's lit tiles), so a burning house also shows up the raiders.
- **One table of numbers in `config.ts`** for later milestones: a well in reach (9c), rain (9h), difficulty (8).

## Checks
- Tests: catching, growing, burning out, spreading by distance and material, a gap that stops it, people putting it out, nobody free, goods lost, repair after, save bump, same seed same fire.
- Wildfire tests: stops at water, roads and a felled strip, keeps to its size limit, none in winter, burnt trees grow back, forest to house and house to forest.
- A tool burns one house in a bot-grown town over 20 seeds, with and without firefighters, and prints how many buildings are lost. One fire must not take a whole normal town. The same for a wildfire over 20 seeds: trees burnt, and how often it reached a building.
- `year-runner 4 5` still passes. Frame time with 10 buildings alight at night, at the default quality.
- 📷 a house just caught, fully alight and burnt out, by day and at night; the bucket line; a burning palisade; a wildfire from above and from the ground, and the burnt patch after it.
- Owner playtest: set fire to a crowded street, then to one with gaps, then to the woods beside it.

## Questions (each has a recommended answer; silence keeps it)
1. **Can fires start by accident?** Recommended: yes, but rarely: a house hearth in winter or a smithy, about one a year in a big town and none in the first year. The other choice is only raiders.
2. **Where does the water come from before wells (9c)?** Recommended: people fill buckets at the nearest creek, river or the main building's barrels, so far-off houses burn longer. Wells make it much faster later.
3. **Can you use fire too?** Recommended: yes, burning bolts and pitch for the tower engines (7n), bought once the main building is a keep. They hurt raiders' engines most.
4. **Do walls burn?** Recommended: log walls and wooden towers do, slowly; stone never does. That's a real reason to upgrade.
5. **How big is a small wildfire?** Recommended: about 10 to 40 trees, then it burns out by itself in about half a day. Villagers only fight it when it nears a building.

If the session gets long, split it: A buildings, B wildfires.

## Answers (owner, 2026-12-22: the recommended one each time)
1. **Accidents: yes, rarely.** A hearth in winter or a smithy, about one a year in a big town, none in the first year.
2. **Water** (not asked, the default kept): the nearest creek or river, or the main building's barrels. Wells in 9c.
3. **You can use fire too:** burning bolts and pitch for the tower engines, once the main building is a keep.
4. **Wood burns slowly in walls,** log walls and wooden towers; stone never.
5. **A wildfire is 10 to 40 trees,** about half a day; villagers only fight it near a building.

## Design as built
- `src/sim/fire.ts`. `setAlight(s, x, z, heat)` is the one way in (metres; heat 0 to 1): a building there, else trees or grass.
- A building's `fire` (0 to 1) grows by how well it burns, less a little that dies by itself, so stone goes out alone. It eats hp; at 0 the building goes and leaves a **burnt shell, which is a `Ruin` with `burnt`** (any kind), so homes, jobs, paths and the hut's rebuild need no special case. A shell costs half the price to put up again.
- The main building never burns down: its fire stops at a quarter of its hp (only raiders end a game).
- Bucket lines (`s.lines`): a path from the water to the fire, the men spread along it, each walking his own stretch and handing over where two meet. Fewer men or a longer way: fewer buckets.
- Wildfires (`s.wild`) go tile to tile through trees and the litter beside them; burnt ground is `s.ash`. No wildfire starts by itself: a burning building beside woods, burning pitch, the dev command, and lightning in 9h.

## Where things are
- `sim/fire.ts`: everything above. `sim/config.ts`: `FIRE`, `ENGINE.fire`. `sim/repairs.ts`: `addRuin`, `ruinPrice`, `rebuild`, `needsRepair`. `sim/economy.ts`: `slots`, `villagerBrain` (`bucket`), `pickTree`. `sim/engines.ts`: `setEngineFire`, `loose`, `flyStone`, `flyBolt`. `sim/lights.ts`: `lightSources`, `lightKey`.
- Drawing (part B): `render/fireView.ts` (all of it), `render/townView.ts` (`topAt`, `ruinOf`, `RUIN_MODELS`), `render/city/buildingFx.ts` (`big`), `render/city/builderHut.ts` (`shell`, `burntLogs`), `render/nightLights.ts`, `render/unitView.ts` (`buckets`), `render/engineView.ts`, `ui/repairWords.ts`, `ui/buildingPanel.ts`, `ui/enginePanel.ts`.

## Part A, the rules: done (2026-12-22, PC, branch `m7r-fire`)
- `test/fire.test.ts` (17 tests), the full `npm test` and typecheck pass. Save version 20.
- `fire-check 20` (80 fires in bot towns of 34 to 61 buildings, 80 wildfires): fought, 0.5 buildings lost on average, 66% lost none, worst 8% of the town. Nobody fighting: 16 on average, worst 71%. Wildfires: 13.7 trees on average, never over 40, 19% die under 5; 8 set a building alight, 12 buildings lost in all.
- `year-runner`, seeds 1 to 4, 5 years: 4/4 lost nobody and reached a keep.
- **Tuned:** fire grows faster the bigger it is (`ember`), or four men and a house stood level for minutes. Three quarters of a village may turn out.

## Part B, drawing and panels: done (2026-12-22, PC)
- **Drawn:** flames on the roof as drawn, growing with the fire; dark smoke and sparks; firelight at night; charred buildings; burnt shells (2 and 3 tiles a side, log wall); bucket lines with buckets; wildfires, black ground and dead trunks; burning bolts and pitch. Panels: "On fire!" with how many pass buckets, the burnt shell, burning shots on the engine tower. Red messages for fires.
- **Checks:** `npm test`, typecheck and build pass. `fire-check 20` passes with the numbers above. `year-runner`, seeds 1 to 4, 5 years: 4/4 pass (74, 104, 112, 92 villagers on average). `clip-check` passes on the three shell models.
- **Frame time** (production build, Chrome at 4x slowdown, 1280x800 at pixel ratio 2, night, 10 buildings alight): 127 fps, p95 13 ms, against 132 fps and p95 13 ms before the fire. One 45 ms frame somewhere in the 12 seconds after lighting all ten; not looked into.
- **Fixed after the owner looked:** burnt trees stood on sawn stumps; `charredTrees` (`sim/fire.ts`) now tells the forest which trees burnt, so it draws no stump under them.
- **Fixed from the look:** flames hidden inside roofs, thin smoke, yard props standing in shells, grass fires that looked like rows of cones, boards that flickered on the shells.
- Pictures: `7r-shots/`.
- **Assumed:** water comes from the nearest creek or river, or the main building's barrels (question 2 kept its recommended answer).
- **Not checked:** burning bolts (the ballista) in the game, only the catapult's pitch; the fire seen from the general's own eyes (the ground picture is the normal camera held low); nobody but Claude has played with it. Fire has no sound.
- **Seen, not changed:** messages at the bottom cover part of the build buttons at 1280x800.
- **Owner playtest:** set fire to a crowded street, then one with gaps, then the woods beside it (dev console: `__lanternfall.cmd({t:'alight',x,z,heat:1})`, metres). Report: does a fire feel scary but fair, do people come fast enough, is the smoke in the way?
