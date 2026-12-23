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

## Where things are
- `src/render/city/huts.ts`: `hunter`, `fisher`, `smokehouse`; `shakes`/`shakeRoof` (rows of split shakes), `gableBoards`, `billets`, `lantern`. **For 9n:** `CATCH_SPOT` (where a catch goes down, model metres). `DECK` (the jetty's floors) and `DECK_WAY` (the fisher's way to its end).
- `src/render/jetty.ts`: `outOf` (model metres to the world), `deckAt` (how high somebody on the deck stands). The fisher hut has no bank of earth (`townView.ts`) and villagers may walk inside it (`motion.ts`, `setBuildings`).
- `src/render/deerLife.ts`: `createDeerLife` (pure; clip, facing, round trunks; a shot deer stands till the arrow is there and lies till it's dressed). Drawn in `unitView.ts` within `DEER_FAR`.
- `src/render/pondFish.ts`: `showing`, `fishAt` (pure, by the clock). `src/render/fishView.ts`: `fishGeometry` (under 150 triangles each), the shader swim, rings at a leap.
- `src/render/villagerLife.ts`: stops `shoot` and `dress`, `aims`/`needs`/`shots`, `ARROW_SPEED`; `packs` in `unitView.ts` puts the bow or the meat on a hunter's back.
- `src/render/haulModels.ts`: goods `meat`, `fish`, `smoked`; `packParts`, `bowParts`. Clips `shoot`, `dress`, `angle`: `tools/people/acts.ts`, `kit.ts`; `LOOSE_AT` in `src/data/villagerClips.ts`.
- `test/wildLook.test.ts`: the hunt, the jetty, explored land only, the pond fish, the catch spots.

## Result (2026-12-23)
- Built as planned. The owner asked part way: "Make them all look better", "All of the buildings". Read as these three: shake roofs, boarded gables, porches and lean-tos, chimneys, lanterns, a fish sign, oars, eel traps, a round hide, stacked wood, a fire hole. 5,000 to 7,600 triangles each (they were 1,600 to 4,200).
- **Found and fixed:** animals asked for while the main cast was still loading were thrown away and never asked for again (`loadCast` in `unitView.ts`), so no deer showed.
- Checks: `clip-check` clean on the three; `villager-check` passes the three new clips on all 12 villagers; `npm test`, typecheck and build pass. In the browser (dev build, the PC): about 150 fps, a crowd of 75,000 triangles with two herds near.
- Pictures: `milestones/9d-shots/`.

## Not checked
- Frame time on the 4x slowed production build (11a).
- A smokehouse's worker kneels at the wood by the door; bakers, millers and others still swing a pick at their work (older, not touched).
- Owner playtest: hunt a herd down and watch the bar.
