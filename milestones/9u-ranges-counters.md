# Milestone 9u: ranges and stock counters

Row: `GAME_DESIGN.md`, 9u. Branch `m9u-ranges-counters`. Opus 5.6, medium effort. Starts after 9s is merged.

## Owner's answers (2026-12-23)
1. **Range look:** a soft fill with a clear edge, one colour per kind.
2. **When ranges show:** while placing and when picked; while placing, others of the same kind show faintly. No show-all key.
3. **Counters:** a paper tag, a picture and a number. Changed after the pictures: a circle with the picture and a bar round it that runs down, no number; the fill fainter; marks placed on the thing itself.
4. **When counters show:** zoomed in, hidden from far away; placing or picking a food hut shows the ones it reaches at any zoom.

## What it must do
- Every building that affects an area draws the same reach the rules use, read from `config.ts`, never a second number.
- Every food source out on the land (berry bushes, herds, fishing spots) shows how much is left, over the spot.
- A test that the drawn reach equals the rules' reach for each building, and that the counts match the sim. 📷 a range and each counter.

## Where things are
- `src/sim/reach.ts` (new): `reachesOf` (every circle or square a building has, from `config.ts`), `covers`, `NO_REACH`. `test/reach.test.ts` probes the rules themselves just inside and outside each edge.
- `src/render/reachView.ts` (new): the draped fill and edge. `src/ui/reachKey.ts` (new): the line that says what each colour is.
- `src/ui/foodSpots.ts` (new, pure): patches, herds and waters with what's left. `src/ui/stockTags.ts` (new): the round marks.
- `src/game/buildTool.ts`: `placing` (what is being placed, and which kinds show faintly). `src/main.ts`: `clickGround` (picking), the frame loop.
- Rules read: `happiness.ts` `inArea`, `grand.ts` `areaOf`, `upgrades.ts` `towerRange`, `lights.ts` `litMask`, `economy.ts` `pickTree`, `engines.ts` `pickTarget`, `burials.ts` `inReach`, `repairs.ts` `hutInReach`, `fields.ts` `fieldPlan`, `pastures.ts` `pasturePlan`, `forester.ts` `plantCircle`, `berries.ts` `bushesNear`, `wildlife.ts` `herdsNear`.

## Result (2026-12-23)
Everything in the row is in. No change to the saved state.

**During the build the owner said:** "There are way too many overlapping lines on the field image". Ranges of one kind that overlap are now one shape with one outline, for every kind of building.

**Checked:** `npm test` (648 pass), typecheck and build. After the full run only `src/render/reachView.ts` changed (the merged outline); typecheck, build, the pictures and the frame time were done again. Headless Chrome, production build: placing a well, tower and field, picking a gatherer's and a hunting hut, a pond, and Close taking the ring away. Pictures in `milestones/9u-shots/`.

**After the owner saw the pictures (same day):** fainter fill, round torn-paper marks with a bar in place of the number, marks placed on real things, near ones merged. Full `npm test`, typecheck and build run again on this version. Merged into `main` 2026-12-23.

**Frame time** (this PC, 4x CPU slowdown, 1280x800 at pixel ratio 2, an 18-day town): moving a builder's hut ghost (the widest range at hall level) 19.5 ms median, 32.5 ms at the 95th percentile; a house ghost 19.5 and 19.6. Standing still 13 ms, the same as with no tool.

**Known and left:**
- One shape is made of 128 ranges at most: past that many lamps and lit walls, the newest don't show faintly.
- A mark that would lie under a panel is left out.
- Not looked at in the browser: engines' rings with their inner edge, pastures, lamps, night, storms (the tests cover their sizes). Not measured on a MacBook Neo.

**Owner playtest:** can you place a building and know what it reaches? Do the marks help, or are there too many in summer?
