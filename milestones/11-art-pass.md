# Milestone 11: Art pass (🖥 PC only, branch `m11-art-pass`)

Goal and done-when: `GAME_DESIGN.md` row 11. Started 2026-12-24, beside 9l (its own worktree): merge `main` in before finishing.

## Owner's answers (2026-12-24)
1. **Weak buildings:** "Show me the list first": pictures of every building with the picks marked, and wait for an OK before rebuilding.
2. **Stone walls breaking:** crumble in steps: cracks and chips, then the top stones fall and bites open in the face, then a ragged, half-broken wall with rubble at its foot.
3. **Flags:** sharp, crest in proportion; they follow the weather: a gentle ripple on calm days, hard snapping in wind and storms; squad banners too.
4. **Doors** of the main building and work huts: open as people pass, then close, like house doors.
5. **Buildings to rebuild** (picked from pictures, "Yes, all 12"): gate, gateTimber, quarry, mine, storehouse, granary, gatherer, hutB, woodcutter, builder, outpost, scoutpost. Same size and place on the ground.
6. **Roofs** ("Yes, all of them"): every flat striped roof gets separate, slightly uneven tiles, slates, shingles or thatch, each keeping its colour. One frame-time reading after.

## Order of work
- [x] All done, merged with `main` (9l included). See Result.

## Where things are
- `tools/model-sheet.ts`: many models on one labelled sheet (new; `--mark`, `--cols`).
- `src/render/city/roofing.ts` (new): `courseRoof` (`masonry.ts`) and `thatch` (`houses.ts`) go through its `gableCover`; `pointCover(y, r, h, n, c, seed)` covers a pyramid (n 4) or a round hut (n 8 to 12); the holes and boards of a worn roof come with them. `wornRoof` is gone. `huts.ts` `shakes`, `shakeRoof`: 9d-b's shingles (boxes, 3 times the triangles).
- The model `tower` (`buildings.ts`) isn't drawn in the game: a tower is `towerWall`, `towerTimber` or `towerLookout` (`towerLook` in `wallRuns.ts`). Leave it for 12a.

## Split (owner, 2026-12-24: "Split into separate sessions if you need to, this is a lot of work")
Each part commits to its own branch off `m11-art-pass` with its own notes file; they come together here.
- **A:** roofs (done on `m11-art-pass`) and the 12 rebuilds (own session, `milestones/11d-buildings.md`) (`masonry.ts`, `wearing.ts` `wornRoof`/`wornHip`, `buildings.ts`, `worksites.ts`, `houses.ts`, `homes.ts`, `gatehouse.ts`, `builderHut.ts`, `horseYard.ts`, `civic.ts`).
- **B, flags:** `milestones/11b-flags.md`.
- **C, walls crumbling and the engines' last look:** `milestones/11c-walls.md`.
- **D, doors and the 30 cm skips:** after A, because it needs the rebuilt fronts.

## Done so far
- **Roofs:** all gable roofs and the mint's. Triangles up 20 to 45% a building (houseB 2,372 to 3,469; tavernGrand 10,417 to 14,412). Clip check clean. Left plain: cones on round towers and spires, the brewery's kiln.
- `Part.skin` (pieces: the clip check skips them) and `Part.laid` (the core under them), in `props.ts`.
- `test/crest.test.ts` and `test/viewModel.test.ts` each have one failure that `main` has too; the flags part fixes them.

## Added (owner, 2026-12-24: "Do all of that, split into new sessions if you need to")
1. Upgraded workshops told apart from above: each trade its own roof colour and one bigger feature (now all the same blue slate).
2. The last plain roofs: cones on round towers and spires, the brewery's kiln (part E), the archer towers (part C, `wallLooks.ts`).
3. The market: worn paving, a better centrepiece, crates and awnings.
4. The stable yard: straw, a trough, tack on the rails, hoof-worn ground.
- **E, workshops, cones, market, stable:** own session, `milestones/11e-town.md`.
- **Merging (owner, same day):** "You can merge when it's done as long as it doesn't mess with 9l": the parts' branches into `m11-art-pass` only, after a trial merge against `m9l-fix-and-balance`; a clash that can't be settled cleanly goes to the owner.

## Result (2026-12-24)
- All four parts are merged here, then `main` with 9l in it. Four files clashed (`crest.ts`, `crowd.ts`, `villagerLife.ts`, one import in `buildings.ts`) and keep both sides. Hired bearers now fly their own company's crest (`crest.ts` `crestedCrowd`). Nothing under `src/sim/` differs from `main`.
- **Doors** (`doors.ts`): `wayIn(model, half)` finds a clear way from a building's front edge to its `door` part, with one bend; `doorOf` works for every finished building with a door (not the byre and stable: the animals'). Wide doors are a pair of leaves. `villagerLife.ts` `callAt` opens them for somebody fetching, bringing or going in to work; people going in for the night or a raid walk through. Moved out of doorways: the coppersmith's cauldron, the forester's nursery bed, the builder's planks.
- The built-up windmill's sails turn (`townView.ts` `turnSails`). The scout post's cross-tree is lower, clear of its flag.
- **30 cm skips in a raid:** none on seeds 1 to 3 (`collision-check --days=9 --minutes=2 --raid`). They were already gone before the doors work; nothing was changed for it here.
- **Frame time,** production build, 4x CPU, 1280x800x2, High, the same 30-day bot town of 62 buildings, build PC (RX 6800 XT): `main` 70 fps, p95 19.5 ms, 3.81M triangles, 260 draws; here 67 fps, p95 19.6 ms, 4.01M triangles, 263 draws. Says little about the MacBook's GPU.
- **Checks:** `npm test`, typecheck, build and the clip check (all four parts) pass.
- **Still failing:** `collision-check` seed 2 counts 19 steps through one trunk or prop; `main` gives the same 19.
- **Not checked:** the hired bearers' flags in the browser, doors on work huts in the browser (tests only), a siege on the new walls and gates after the merge, first person, night and snow on the new models, the MacBook.
- **Owner playtest:** a year from spring to the winter siege. Report anything that looks odd: doors, flags in a storm, walls as they break, telling the workshops apart from above.
