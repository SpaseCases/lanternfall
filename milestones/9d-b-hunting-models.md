# Milestone 9d-b: Hunting and fishing, the models (☁🖥 Duet or PC, 📷)

Notes written on the PC, 2026-12-23. The rules are built and tested (`9d-hunting-fishing.md`, read its "Where things are"). Same branch: `m9d-hunting-fishing`. Drawing only: no change to the state, the save version or the economy.

## The look (owner's pick, 2026-12-23): rough frontier
- **Hunting hut:** logs, antlers over the door, a hide stretched on a frame, a hanging rail.
- **Fishing hut:** planks on posts, a jetty, nets, a fish rack.
- **Smokehouse:** squat stone, a shingled roof that smokes.

## What to build
1. **The three models,** replacing the stand-ins at the end of `render/city/farmstead.ts` (`farmsteadModels`: `hunter`, `fisher`, `smokehouse`). All 2×2 tiles (4 m). Each leaves a clear spot to put a catch down (for 9n): export where it is.
   - **The jetty runs out of the model's back, -z at turn 0** (`jettyDir`), the door faces +z. The two tiles beyond the back wall are always deep water; the fisher stands at `jettyEnd` (1.7 tiles past the wall, on the middle line), so the deck goes at least 0.5 m further. The drawn shore can lie up to about a tile off the tile's edge: posts under the hut too.
   - Smoke only while it works (`buildingFx.ts` has the other chimneys).
2. **Deer** from `state.deer` (`public/units/stag.bin`, `doe.bin`; `buck` says which), in explored land only, as `bushes.ts` does. Grazing while `to` is -1, walking, running while `tick < herd.fled`, the death clip from tick `down`, then lying there until it's gone. The sim walks at 1.2 m/s and runs at 7 (`HUNT`): match the clips' measured speeds so hooves don't slide. Face the way it moves. Walk round trees when drawn, as `villagerLife.ts` and `motion.ts` do for people.
3. **Fish** you can see in the ponds: a few per pond, more when `waters[i].fish` is high, none at 0; now and then a leap. Thin the bodies first: they are 7,500 to 34,000 triangles. `7g-animals.md`, "For 9d", says how a fish sits in the water and how far its leap goes.
4. **People:** the hunter with a bow, the shot (his `work` while `prey` is alive), kneeling to dress it (`work` while it's `down`), meat on his back; the fisher drawn at the end of the jetty with a rod or net while he works (the sim keeps him on the hut's tiles); loads for `meat`, `fish` and `smoked` in `haulModels.ts`.
5. **The build ghost** shows the jetty over the water: its turn already follows it (`buildTool.ts`).

## Checks
- `asset-shot` on each model, `clip-check` once on the three, `npm test`, typecheck, build. No `year-runner`.
- Frame time only if it looks slow: about 15 herds a map, 75 to 95 deer, most in the fog.
- 📷 a pond from above and at eye level, a deer herd, both huts and the smokehouse.
- Owner playtest: hunt a herd down and watch the bar.

## Questions
None open: the look is picked. Unclear details take the sensible option.
