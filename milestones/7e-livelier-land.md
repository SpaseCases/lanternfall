# Milestone 7e: Livelier land (☁ Duet, 📷)

Notes written by Duet with 7c (2026-12-20), from `GAME_DESIGN.md` row 7e, `DECISIONS.md` (2026-12-16) and `FEEDBACK.md`. Goal and done-when: the row. Screenshots to send when done: the row's list.

## Owner's words (2026-12-16)
- "terrain more varied with small hills, bigger trees, small little creeks, shifting levels".
- "Make ore nodes more obvious".
- "can't see the other side of the border mountains" (read as: he can see past them, and wants them to close the view).
- Already settled in the re-plan: **creeks are shallow and walkable**, no fords or bridges, roads cross them, buildings can't stand in them; **small hills go into the sim's heights**, the one source of height since 6d.

## Where things stand
- **Heights:** `src/sim/landgen.ts` makes the tile heights: mountains, river beds, foothills. The keep's yard is dead level (`LAND.yard` 10 tiles) and the vale round it settles gently (`LAND.vale` 28 tiles), on purpose. Ground steeper than `LAND.steep` (0.6 m per m) is `STEEP` and can't be built on. The renderer reads these heights (`landSurface` in `src/sim/land.ts`), so footings, units and the floor agree.
- **Water:** one river and sometimes a tributary (`WATER`, `FORD` flags), drawn by `src/render/city/water.ts`. There are no creeks.
- **Trees:** 10,000 valley trees placed from the land (`keptTree` in `nodes.ts`, drawn by `forest.ts`), five kinds, sized by `pose` in `forest.ts`; near trees full, far ones cheap (`treeNear` by quality).
- **Ore:** two deposit kinds, stone and iron ore. Both use one rock shape (`depositRocks` in `buildings.ts`): grey for stone, brown with small rust specks for ore. From above they read as specks.
- **Border mountains:** the valley's rim, then past the grid's edge `edgeMountain` (`land.ts`) lets each edge mountain fall away within about 20–120 m into open hills, so from the valley you can see over and past the rim.

## Rules (proposed)
- **Small hills:** gentle rises and dips added to the sim's heights outside the vale, a few metres high, with short steps (low banks) between levels. Most hill ground stays buildable; the land checks (regions, reachability, a river you can defend) must still pass over 40 seeds, and the year runner must still pass.
- **Creeks:** a few shallow streams from mountain feet down to the river, a new tile flag (`CREEK`): walkable, roads cross them, nothing can be built on them. Drawn as thin water with the river's ripples.
- **Bigger trees:** the woods' trees grow larger, with some old giants. Same instance counts, so frame time barely moves; the tree LOD split keeps working.
- **Ore that stands out by kind:** stone as pale grey boulders with cut faces; iron ore as dark rock with rust-red streaks and a glint, larger and taller so each reads from the overhead camera. The shape tells them apart, not only the colour.
- **Border mountains close the view:** past the edge the rim keeps rising into a ring of high peaks instead of falling away, so no spot in the valley sees open land beyond. A check casts sight lines from 20 spots per seed (eye level and overhead) and fails if any clears the rim.
- **Save version bump** if a tile flag or node field changes (older saves start a new town while the owner's rule holds). The land comes from the seed, so towns on the same seed move.

## Checks
- `map-render 1-40 --land`: slope, regions, reachability and the river checks pass; new checks for creeks (they reach the river, never cross the yard) and the rim sight lines.
- `year-runner 20 5` and 6e's tests pass; `headless-raid` and `siege-check` unchanged (test towns ignore the land).
- Frame time: tree and terrain triangles reported before and after (no browser in the cloud: counted in software, like 6d's tree counts).
- Screenshots (row 7e's list), in `milestones/7e-shots/`, from the real game if the cloud computer has a browser, else software-rendered sheets said plainly.

## Questions (each has a recommended answer; silence keeps it)
1. **Hills near the keep.** Should the home vale get hills too? Recommended: no. The keep's yard stays flat and the vale stays gentle, so the first town and its walls go down easily; hills and steps start past the vale (about 60 m from the keep) and grow toward the mountains.
2. **How many creeks, and do they slow anyone?** Recommended: two to four per valley, each from a mountain foot to the river, never through the keep's vale. Nobody slows down crossing one, so raids don't change; only buildings are kept off them.
3. **How big are bigger trees?** Recommended: every tree about a quarter taller than now, and about one in fifteen an old giant at roughly twice today's size, more of them deep in forest regions. The woodcutter's wood per tree stays the same.
4. **How do the border mountains close the view?** Recommended: past the edge, the rim rises into a second, higher ring of snowy peaks (about as tall as today's highest, 80–110 m) that wraps the whole valley, with haze behind it. The other way would be a thick haze wall at the edge with no new mountains, cheaper but flatter.

## Owner's answers (2026-12-20)
1. "Some slight change in elevation near the keep just for appearance, don't really change how placement works. Bigger hills further out."
2. "I like the creek idea, just have it so you can build walls over them but nothing else."
3. No answer: the recommendation stands (a quarter taller, about one in fifteen a giant at twice the size, more deep in forest, same wood).
4. He asked what the border looks like now (`border-1-now.jpg`, `border-3-now.jpg`: partial ridges, flat land for kilometres past them), then: "I don't like how it's flat for miles, contain it, do whatever you want with the mountains and the haze".

## What was built
- **Hills** (`landgen.ts` step 3, `LAND.hill*`, `nearAmp`): rolling ground up to 14 m, terraced into ledges 1.6 m apart with short banks, starting 34 tiles (68 m) from the keep and full strength from 100 tiles. In the vale, soft rises up to 1.6 m that never make a tile steep, so placement near the keep is as before (100% of tiles within 60 m of the keep stay buildable on seeds 2, 3 and 6; 99.4% on seed 1).
- **Creeks** (`CREEK = 64`, `makeCreeks` in `landgen.ts`): 2 to 4 per valley, from springs at least 70 tiles apart down to the river or another creek, at least 30 tiles long, never inside the vale plus 14 tiles or across a region's heart. Each bed only runs downhill and is cut at most 1.6 m in; the banks are eased. Walkable; roads cross them; **only walls** can be built on them (`groundProblem(v, t, kind)` says 'creek' for anything else, "Only walls can be built across a creek."). A road drag across a wall on a creek leaves wall, not a gate (a gate is a building). No trees, stone or ore on creeks. Drawn as thin water with the river's ripples and some foam (`water.ts`), the ground sunk 0.3 m under them (`land.ts`).
- **Bigger trees** (`forest.ts`: `TREE_GROW = 1.25`, `GIANT = 2`): every valley and near tree a quarter taller; a giant at twice today's size with odds 3.5% at the forest's edge rising to about 25% deep in it (about 1 in 14 overall on seeds 1 to 3). Render only: the sim's trees, their wood and the woodcutters are unchanged. Planted trees grow to the new size.
- **Ore by kind** (`depositRocks` in `buildings.ts`): stone is pale cut blocks with flat tops; iron ore is a dark base with jagged spires, rust veins and bright glints, taller, so the outline differs from above.
- **Border mountains all the way round** (`ringHeight` in `land.ts`): past the valley's edge a ring of ridges 90 to 140 m high with peaks up to 80 m more, crest about 230 m out (±40 m of noise), falling to a high plateau behind; the river leaves through a gorge that closes again 240 to 340 m out, so even down the river there's no view out. Snow only near the tops (`ringSnowLine` = ridge + 20 m), rock and woods below. The old edge mountains stay in front of the ring.
- **Rim check** (`rimSightLines` in `land.ts`, `tools/rim-check.ts`, a test in `test/terrain.test.ts`): from the keep and 19 more walkable spots per seed, sight lines all round at eye level, 60 m and 150 m; a line is open if it sees low ground (under 45 m) more than 300 m past the edge (220 m since round 2), or the terrain's very end. 20 seeds × 120 rays: 0 open at eye level, 60 m and 150 m.
- **Save version 11**: the new tile flag moves every town's land, so older saves start a new town (owner's rule).
- **The bot mayor keeps winter firewood**: the new land moved two year-runner towns into a winter with no wood; from autumn the bot now builds no house or storehouse while the wood in hand won't last the winter, and adds a woodcutter instead.

## Checks (2026-12-20)
- `npm test`: 120 pass (new: creeks and walls, the rim). `npm run typecheck` and `npm run build` clean.
- `map-render 1-40 --land`: all land checks pass, new creek checks included (count, length, flags, outside the vale, 4-connected, only downhill, reach the river, no stray tiles). Regions 15 to 17, fords 5 to 5.
- `headless-raid` day: wall damage 257.6, keep 810.8; night 271.2, 715.4 (same as 7c). `siege-check 8 40 --quick`: 12/12 as expected.
- `year-runner 20 5`: PASS, 20/20 towns lose nobody and have no hungry mornings at all (with the bot keeping winter firewood; before that fix the new land gave 18/20, and main itself had hungry mornings on several seeds).
- Triangles: trees unchanged (same meshes and counts, only scaled); terrain mesh unchanged (same grid, the ring is in its heights); creek water about 1,000 to 1,150 more (seeds 1 to 3); a stone deposit 320 → 464, an ore deposit 420 → 378.
- Shots (`milestones/7e-shots/`): software renders, not the game's renderer (`border-preview.ts`: a ray-cast height field with the game's terrain colours and haze, no trees or buildings; `tree-preview.ts`, `ore-preview.ts`: the game's models with flat shading). `border-1.jpg`, `border-3.jpg` (from the keep at eye level and 60 m up, and the map), `border-1-winter.jpg`, `border-1-hills.jpg`, `border-1-creek.jpg`, `trees-before-after.jpg`, `ore.jpg` (before: `ore-before.jpg`); before: `border-1-now.jpg`, `border-3-now.jpg`.

## Round 2: the ring pulled in, passes (2026-12-20)
He asked why the map was so huge with mountains and nothing behind them. The playable land was always 768 m; what made it look huge was the land drawn past the edge (640 m each way, so about 2 km across) and the ring's crest 230 m out. Of the three options I gave, he picked pulling it in: "So the map is smaller because the mountains cut it out? I like the mountain pass ideas but make it so you can't go out that direction. Pull".
- **Ring pulled in** (`RING_CREST` 230 → 120 m, ±40 m of noise): steeper, closer mountains; the river's gorge now closes 150 to 250 m out (was 240 to 340). The playable valley is unchanged.
- **Less land drawn** (`TERRAIN_REACH` 640 → 480 m past each edge): terrain mesh 46 → 41 lines past each side, about 158,000 → 139,000 triangles (12% fewer).
- **Zoom capped** (`src/game/cameraLimits.ts`): `MAX_DIST` 850 → 720 m. Zooming out, the camera tilts up (`minPitchFor`: free to 150 m, then 0.66 rad at 220 m up to 1.15 at 720) and drifts toward the middle (`panInsetFor`: the look-at point may go 20 m past the edge up to 300 m zoom, then must stay up to 280 m inside by 720), so all of the valley fits and the view's edges never run past the drawn land.
- **Passes** (`ringPasses`, `passAt` in `land.ts`): 2 or 3 per valley, on the lowest stretches of the valley's rim, at least 170 m from a river gorge and 300 m from each other. Each is a broad saddle cut three quarters of the way down at the crest, choked by a rockfall heap up to 20 m high just behind the crest (painted rock), and the mountains close again 30 to 150 m past the crest, so the view up a pass ends on far snowy mountainsides, never on open land. Render only: the sim's ground ends at the valley's edge, so no villager, soldier or the general can go out there (same as everywhere past the edge). **Raids through the passes are left for M8**: the raids still arrive as they do now.

### Checks (round 2)
- `rim-check 1-20 120`: 0 open lines at eye level and 60 m, and 0 through the passes (from each pass's mouth and 30 m to each side, at eye level and 60 m, all round). At 150 m up, 0 to 13 of 2,400 lines see over (the camera rule keeps the camera below about 135 m until it tilts up); at 250 m about 300 to 430, which is why the camera tilts up when it rises.
- `rim-check 1-20 --camera` (new): the overhead camera at every zoom from 150 to 720 m, at its lowest tilt, panned to each edge and corner, turned all round on a 16:10 screen: the farthest it meets the ground is 462 m past the edge, inside the 480 m drawn. Both checks are in `test/terrain.test.ts`.
- `npm test`: 121 pass (first reported as 122 by mistake). typecheck and build clean. `map-render 1-40 --land`: all land checks pass. The sim didn't change (all of this is render and camera), and `headless-raid` day and night are the same as above.
- Shots: `border-1-pulled.jpg`, `border-3-pulled.jpg` (same views as `border-1.jpg`, `border-3.jpg`, the before; the map dims what isn't drawn), `border-1-passes.jpg`, `border-3-passes.jpg` (each pass from 130 m inside at 14 m up, and from 220 m inside at 50 m up).

## Round 3: softer mountains, the zoom stops at the ridge (2026-12-20)
His words: "The New border mountains are just a little too tall and dramatic. Make them a little more believable than they are now." and "Make it so you can't zoom out to see outside the mountain border if you haven't already."
- **Lower, rounder ring** (`land.ts`): the ridge 90–140 m → 55–85 m, peaks on top up to 80 → 30 m with round tops (`1 - t²` noise, not the knife-edged ridged noise), forest up to 72 m (was 55), so the near shoulders read green rather than grey rock. Crest 140 m out (±25 m; was 120 ±40).
- **A far range behind**: a lower ring alone let you see over it from 60 m up, so past the crest the ground dips a little and rises again to about 1.17 × the ridge near the end of the drawn land, hazed by distance. Every view ends on a ridge line. Its snow starts at ridge × 1.35 + 45 m, so only the highest bits are white (a first try with a taller far range read as a white wall).
- **Passes** kept as they were: 2 or 3, blocked by a rockfall, closing again past the crest.
- **Zoom cap** (`cameraLimits.ts`): `MAX_DIST` 720 → 500 m. Up to about 110 m zoom the camera goes anywhere at any tilt; from 115 m it must look at least 1.0 rad (57°) down and is drawn toward the middle as it rises; from 380 m it stays over the middle and tilts further, to 1.4 rad at 500 m. At 500 m it shows most of the valley, not quite all. Tables found by a search over six seeds with 12 m to spare.
- **The camera check now tests against the ridge**, not the drawn edge: `cameraCheck` marches each ray of the frame and fails if it lands past the crest (`crestAt`). It counts views from above the mountain tops (90 m up); lower views are the sight-line check's job.

### Checks (round 3)
- `rim-check 1-20 120`: 0 open lines at eye level, 60 m, 150 m and 250 m, and 0 through the passes.
- `rim-check 1-20 --camera` and `21-30`: PASS, the view stops at least 15 m short of the ridge everywhere (worst seed 30, zoom 220 m).
- `npm test`: 121 pass; typecheck and build clean. The sim didn't change (land.ts and the camera are render only), so raids, siege and the economy are as before.
- Shots: `border-1-softer.jpg`, `border-3-softer.jpg` (same views as `*-pulled.png`, the before), `border-1-softer-passes.jpg`, `border-3-softer-passes.jpg`. The tall snowy peaks inside the valley in some views are the valley's own mountains (6d), not the ring.
