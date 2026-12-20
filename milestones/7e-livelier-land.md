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
