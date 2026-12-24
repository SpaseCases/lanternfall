# 11d: twelve buildings rebuilt

The second half of part A of `11-art-pass.md`: the owner's 12 weak models, rebuilt to stand beside `hunter`, `well`, `smokehouse` and `forge`. Drawing only; nothing under `src/sim/` changed. Sheets: `11-shots/buildings-before.png` and `11-shots/buildings-after.png` (the last row is the standard).

## Where things are (`src/render/city/`)
- `gatehouse.ts`: `gatehouseParts` (`gate`), `GATE_LAMPS`; `gatehouseDoorParts` unchanged.
- `timberGate.ts`: `gateTimber`. No roof, as the owner asked in 7c round 4.
- `digs.ts`: `quarry`, `mine`. `stores.ts`: `storehouse`, `granary`. `lookouts.ts`: `outpost`, `scoutPost`.
- `farmstead.ts`: `gatherer`. `homes.ts`: `hutB`. `worksites.ts`: `woodcutter`. `builderHut.ts`: `builderHut`.
- `dressing.ts`: shared bits: `leanTo`, `gablet`, `hipCaps`, `ridgeLog`, `ridgeCap`, `mound` (a hill of broken rock as one mesh), `chunks`, `trodden`, `deck`, `boarding`, `billets`, `tuft`, `stakeAt`, `gableBoards` (moved from `huts.ts`).
- `clanWalls.ts`: `wearClan` now recolours a gate's `worn` parts too, so what breaks off matches the house's walls.
- `buildings.ts`: the old models removed; the shut timber leaves' bar brackets now reach the leaves (the bar used to rest on the old, thicker posts).

## What changed, triangles, doors
Door: centre x, z and the foot's y in the model's own metres (front is +z), then width × height. Each is one upright box with `door: true`.

| Model | Before | After | What it is now | Door x, y, z (w × h) |
|---|---|---|---|---|
| `gate` | 1240 | 4172 | four corner turrets with slate points, a small roof between, laid stone, lamps | passage |
| `gateTimber` | 564 | 3538 | four pointed posts, log cribs, two lintels with stakes, open to the sky | passage |
| `quarry` | 1013 | 2755 | cut cliff, tread-wheel crane, mason's shelter, dressed blocks | none |
| `mine` | 1144 | 3310 | rock hill, timbered way in with a porch, rails and tub, winding wheel over a shaft | none |
| `storehouse` | 2810 | 5203 | stone below, timber frame above, hoist gable, roof vent | 0, 0, 1.31 (1.3 × 1.35) |
| `granary` | 1597 | 3812 | on staddle stones, two-tier roof, hatch gables, cock | 0, 0.78, 1.03 (0.8 × 1.28) |
| `gatherer` | 1501 | 3893 | round wattle hut, turf roof in flower, herb rack, trays, skeps | -0.62, 0.1, 0.57 (0.68 × 1.22) |
| `hutB` | 904 | 1909 | round thatched hut with a porch | 0, 0.22, 1.38 (0.78 × 1.4) |
| `woodcutter` | 2620 | 4229 | steep board cabin, saw blade on the gable, trunk shed, sawing trestles | -0.86, 0.08, -0.07 (0.66 × 1.42) |
| `builder` | 1863 | 2420 | half shingled, half bare rafters, hoist | -0.82, 0.08, 0.105 (0.64 × 1.46) |
| `outpost` | 1199 | 5332 | stone room, timber stage, jettied lookout, ring of stakes | 0, 0.3, 1.03 (0.76 × 1.24) |
| `scoutpost` | 1732 | 2969 | raking pole lookout, half roofed, signal mast, hide tent, map table | none (ladder) |

`storehouse` and `outpost` are a little over the 5,000 aimed for.

## Checked
- `clip-check` passes: all 12, `storehouseGreat` (the only one of them with a Great version), `storehouse` and `hutB` in the scaffold, both gates with doors open and shut, both gates in a wall run.
- Typecheck and build pass. `npm test` has three failures, none from this work: `crest`, `viewModel` (known) and `catalog` ("gear banner on knight-bearer"), which fails the same on the commit this branch starts from.
- Production build in Chromium: a town with all twelve (mine and gatherer's hut put in by hand, no deposit or bushes there), both gates in a wall, open and shut, a quarryman at work.
- Worn at 0.33 and 0.48: gates lose stones, turrets and stakes, with rubble at the foot. Only `gate`, `gateTimber`, `storehouse`, `woodcutter`, `builder` and `outpost` were looked at.

## Not checked
- Workers at the woodcutter, mine, gatherer's hut and builder's hut: they had nothing to do in that town. Their places come from the plot, which didn't change.
- The gates in all six houses' colours: `river` was looked at (limewash and brick), and the tests cover the rest, without pictures.
- First person, a raid on the gates, and frame time under a 4× CPU slowdown. The town ran at 154 fps on the PC.
