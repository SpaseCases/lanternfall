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
- [ ] Roofs (shared) · [ ] 12 rebuilds · [ ] walls crumble in steps · [ ] flags sharp and moved by the weather, squad banners too · [ ] doors on the main building and work huts · [ ] 30 cm skips in a raid · [ ] last look at engines · [ ] merge `main` (9l), checks, pictures

## Where things are
- `tools/model-sheet.ts`: many models on one labelled sheet (new; `--mark`, `--cols`).
- `src/render/city/masonry.ts` `courseRoof`: every striped roof; `houses.ts` `thatch`; `wearing.ts` `wornRoof`: what shows as it wears; `huts.ts` `shakes`, `shakeRoof`: 9d-b's shingles.
- The model `tower` (`buildings.ts`) isn't drawn in the game: a tower is `towerWall`, `towerTimber` or `towerLookout` (`towerLook` in `wallRuns.ts`). Leave it for 12a.

## Split (owner, 2026-12-24: "Split into separate sessions if you need to, this is a lot of work")
Each part commits to its own branch off `m11-art-pass` with its own notes file; they come together here.
- **A, this branch:** roofs and the 12 rebuilds (`masonry.ts`, `wearing.ts` `wornRoof`/`wornHip`, `buildings.ts`, `worksites.ts`, `houses.ts`, `homes.ts`, `gatehouse.ts`, `builderHut.ts`, `horseYard.ts`, `civic.ts`).
- **B, flags:** `milestones/11b-flags.md`.
- **C, walls crumbling and the engines' last look:** `milestones/11c-walls.md`.
- **D, doors and the 30 cm skips:** after A, because it needs the rebuilt fronts.
