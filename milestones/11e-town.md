# Milestone 11, part E: upgraded workshops, cones, market, stable

Branch `claude/m11e-town-b44128`, from `m11-art-pass` (e86df74). Rendering only: nothing under `src/sim/` changed. Built 2026-12-24.

## What changed
1. **Upgraded workshops.** Each trade has its own roof and one bigger feature. Stone walls, gilt points and a paved yard stay; the yard is now separate flagstones, and the bakery's and brewery's walls, which had stayed plaster, are stone.

| Shop | Roof | Bigger feature |
|---|---|---|
| windmill | blue slate, pale bands | railed gallery round the tower, fantail behind the cap |
| bakery | amber tile, dark bands | larger oven, tall banded chimney |
| smokehouse | red-brown shakes | tall louvred smoke tower, gilt fish vane |
| brewery | hop-green, pale bands | taller banded kiln, one great tun |
| smelter | pale stone | two stacks, one tall |
| smithy | crimson, dark bands | broad two-flue stack, smoke vent on the ridge |
| forge | black slate, ember edge | taller kiln, and a small second kiln where the coal bay was |
| coppersmith | green copper, bright copper edge | big bright copper cupola |
| mint | pale lead, gilt edge and hips | round strongroom tower |
| weaver | heather purple, paler edge | long loft window in the roof |

2. **Cones, slate by slate:** the turrets of the manor, keep, `stoneHouseB` and `barracksGreat`; the wooden church's spire; the grand church's two spires and its apse; the brewery's kiln; the windmill's cap.
3. **Market:** uneven flagstones, worn paler along the ways in, a kerb, a roofed cross on six stone piers with a weighing beam inside, bunting front and back, goods at the kerb between the pitches. `PITCHES` untouched.
4. **Stable yard:** trodden ground, hoofprints, straw, a stone trough with a pump, saddles, blankets and bridles on the rails, hay with a fork. `STALLS` and the way in untouched.

## Where things are
- `greatShops.ts` (new): `greatShops` (the ten finishes: roof, accent, pattern), `stoneShop` (moved from `bettered.ts`).
- The bigger feature of each trade is in its own function, behind `great`: `windmill`, `bakery` (`farmstead.ts`), `smokehouse` (`huts.ts`), `brewery` (`brewery.ts`), `smelter`, `smithy` (`worksites.ts`), `forge`, `coppersmith`, `mint` (`forges.ts`), `weaver` (`trading.ts`).
- `paving.ts` (new): `flagstones`, `straw`, `flat`: worn ground as one mesh, two triangles a stone.
- `trading.ts` `market`; `horseYard.ts` `yard` (called by `stable`).
- `market+stalls` is a new id in `src/dev/catalog.ts` (the picture tools) and `tools/clip-check.ts`.

## Triangles, before and after
| Model | Before | After | | Model | Before | After | |
|---|---|---|---|---|---|---|---|
| windmillGreat | 1,934 | 2,983 | +54% | seatManor | 6,666 | 7,216 | +8% |
| bakeryGreat | 2,919 | 3,038 | +4% | keep | 8,478 | 11,166 | +32% |
| smokehouseGreat | 5,055 | 5,595 | +11% | stoneHouseB | 2,876 | 3,250 | +13% |
| breweryGreat | 2,598 | 3,129 | +20% | church | 5,329 | 6,141 | +15% |
| smelterGreat | 1,833 | 2,133 | +16% | barracksGreat | 5,194 | 5,758 | +11% |
| smithyGreat | 2,729 | 3,215 | +18% | churchGrand | 13,095 | 15,962 | +22% |
| forgeGreat | 3,257 | 3,870 | +19% | brewery | 2,518 | 2,800 | +11% |
| coppersmithGreat | 3,085 | 3,282 | +6% | windmill | 1,924 | 2,430 | +26% |
| mintGreat | 3,284 | 4,111 | +25% | market (no stalls) | 1,596 | 3,280 | +106% |
| weaverGreat | 2,198 | 2,920 | +33% | stable | 2,642 | 4,204 | +59% |

Over the one-third aim: `windmillGreat`, `market` and `stable`.

## Checks
- `clip-check --quiet` with the changed ids, `market+stalls` and the scaffold pairings of `windmill`, `brewery`, `weaver`: pass. The whole-town pass (`--town`) was not run.
- Typecheck and build pass. `npm test` (in three parts): all pass but three. `test/crest.test.ts` and `test/viewModel.test.ts` are the two known ones. `test/catalog.test.ts` ("gear banner" on the knight bearers) also fails with the branch's original `src/dev/catalog.ts`: the bearer's banner isn't in the catalog's list.
- One browser look at the production build (port 4187): the ten upgraded shops, the market with all eight stalls and people about it, the stable with five horses. No console errors.

## Not checked
- Frame time (waits for 11a and 13), the first-person view, night lights, snow, and the new models as they wear down.
- The browser look was a staged town (buildings, goods and people put in through the dev hook), not a played one.

## Found on the way, not changed
- The upgraded windmill's sails look like they never turn: `turnSails` in `townView.ts` only handles the model `windmill`. Read in the code, not watched.
- The great barracks' yard is still one flat slab; `flagstones` would do it.

## Sheets
`milestones/11-shots/`: `town-before-workshops.jpg`, `town-before-rest.jpg`, `town-after-workshops.jpg`, `town-after-rest.jpg`.
