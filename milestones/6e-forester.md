# Milestone 6e: The forester (☁ Duet)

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

## Status: built (Duet, 2026-12-19)
Built on branch `claude/project-thread-nlq478` (the cloud session's branch; the plan named `m6e-forester`). Both open questions took their defaults: planting goes on all year, and the sim plants on worn paths while the renderer draws planted trees there too (7c removes the painted paths anyway).

### What was built
- **The forester** (`forester`, key G, after the woodcutter on the build bar): 2×2, 15 wood, 2 workers, 120 hp. Its ghost refuses a spot whose circle (12 tiles, `WOOD_REACH`) holds no forest ground of yours: "A forester plants only in forest regions of yours".
- **Planting** (`src/sim/forester.ts`, `FORESTER` in `config.ts`): a worker picks the nearest free tile in the circle, walks there, kneels for 4 s and plants. A tile qualifies only on buildable ground (no water, ford, core or steep tile) of a forest region you hold, off camp ground, buildings, roads and deposits, not touching the hut, and with no tree or stump on it or the 8 tiles round it, nor another worker's chosen tile. Seeded through `hash2` only.
- **Saplings** are tree nodes with placement index -1 and `sap: true`; they can't be felled (they hold no wood) and turn into an ordinary tree after one season (`DAYS_PER_SEASON * DAY_TICKS`). Felled, a planted tree regrows from its stump in a year like any other. A building or road over one clears it, and planting there again reuses the same node.
- **Cap:** 36 standing trees and saplings in the circle (`FORESTER.cap`), so a forester keeps one wood of about 36 trees (about 400 wood a season for a woodcutter beside it). Full, its workers say "The wood round it is full grown" and wait.
- **Position:** `treePos(node)` in `nodes.ts` (the land's trees keep `treeSpot(i)`; planted ones hash a spot inside their tile, `plantSpot(t)`), used in `nodes.ts`, `economy.ts` and `unitView.ts`.
- **Save v9:** the new node field and the villager's `plant`. A v8 save is refused cleanly (`OldSaveError`, test in `sim.test.ts`), as the owner's rule allows for now.
- **Drawing:** the lodge model (a log cabin with a nursery bed of saplings, a spade, a watering can and a lantern), saplings (a staked young conifer that grows from half to full size over its season, resized once a day), grown planted trees as pines and spruces in the camera's near/far split with their trunks in the walk-round obstacles, and their stumps; 2,048 instances kept spare for them. A planting worker plays the "interact" clip (already in every baked body) facing the spot.
- `ARROW_STOP_HEIGHT.forester` 3; the bot mayor ignores the forester.

### Checks (2026-12-19)
- `npm test`: 100 pass (6 new in `test/forester.test.ts`, 1 in `test/forestView.test.ts`: the forest draws saplings, planted trees, their trunks as obstacles and stumps, without a browser). Typecheck and build clean.
- `headless-raid` day and night, 20 seeds: the same outcomes as before on every seed (walls hit, damage, kills, keep hp); only the state hashes changed, from the new save fields.
- `year-runner 20 5`: the same as before on every seed (20/20 PASS; avg villagers 108.7, hungry mornings 1.3); the bot mayor doesn't build foresters yet.
- `node tools/forester-preview.ts`: software renders (flat shading, flat ground, not the game's look) in `milestones/6e-shots/`: `forester-lodge.png` (the lodge from two sides) and `forester-town.png` (seed 1, a wood felled bare: 20 saplings in the first 0.6 day, all 36 by day 2, a grown wood after the season, then half felled: 18 stumps and 16 new saplings).

### Not checked
- No browser here (the cloud computer can't download one), so the forester was not seen in the real game: the lodge's look in each look and season, saplings and planted trees on the real terrain, the planting animation, and frame time. 7d's short look at the start covers it.

### Owner playtest
Claim a forest region next to your land, fell part of it (or build over it and demolish), put a forester on the edge with a woodcutter beside it, and watch the wood come back over a season.
