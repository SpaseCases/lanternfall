# Milestone 6e: The forester (☁ build, 🖥 check)

Outline, planned 2026-12-14. Comes after 6d. Goal and done-when: `GAME_DESIGN.md` row 6e.

## Owner's words (2026-12-14)
- "plan it, the second kind": plants new trees on empty nearby ground (not one that only speeds up stumps).
- When: "Right after 6d".
- Growth: "one season. Make it so it can only plant in forest bioms."

## Rules
- A new building, `forester`, with workers. Default cost and staff as the woodcutter: 15 wood, 2 workers.
- Workers walk to a free tile in a circle round the hut and plant a sapling. Radius: start at `WOOD_REACH` (12 tiles), so a woodcutter beside it can fell what it grows.
- A tile qualifies only if its region's kind is `forest` (the sim's region kinds are the "biomes": home, forest, hills, ore, meadow, fields). The keep's region is `home`, so the player needs a forest region claimed. The hut's ghost should say why when its circle holds no forest ground.
- Never on water, fords, mountain cores, steep ground, camp ground, buildings, roads, or a tile that already has a tree or deposit.
- A sapling can't be felled. After one season (`DAYS_PER_SEASON * DAY_TICKS`, 5 minutes at 1×) it is an ordinary tree. Once felled, it regrows from its stump like any other (a year).
- Capped: at most N standing trees in the hut's circle (tune N), so planting can't grow without limit.
- Randomness only through `hash2` or the sim's seeded rng.

## Code to change
- **Position:** a tree stands at `treeSpot(i)`, a hash of its index, so the forester couldn't choose the tile. Planted trees need their own position (a node field, or a jitter hashed from the tile). Put one `treePos(node)` helper in `src/sim/nodes.ts` and use it wherever `treeSpot(n.i)` is called (`nodes.ts`, `economy.ts`, `unitView.ts`).
- **Save:** the state shape changes, so bump the version (older saves refused cleanly, with a test, while that rule holds).
- **Drawing:** `src/render/city/forest.ts` only draws its own precomputed trees (`layoutValley`, keyed by placement index). Planted trees need their own instances with spare capacity, and a sapling needs its own look (today an unfellable node with `grow > 0` draws as a stump).
- The forester model, build bar entry, `ARROW_STOP_HEIGHT`, and the worker's planting animation.
- The bot mayor ignores it, so `year-runner` results don't move.

## Status (re-plan 2026-12-16)
Next for Duet, beside the PC's 7b. Branch `m6e-forester`. Both questions below go with their defaults unless the owner says otherwise. 7c later removes the painted worn paths, so question 2 goes away then; 7e later changes the land, so keep the tests free of exact tile numbers.

## Open questions for this milestone's start
1. Seasons: plant all year (default), or spring and autumn only?
2. The renderer hides trees on worn paths, which the sim doesn't know about. Default: the sim plants there anyway and the renderer shows planted trees even on worn ground.
