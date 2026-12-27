# 20: The general's hatchet

Row in `GAME_DESIGN.md`. Branch `m20-generals-hatchet`. Opus 5.6, medium effort. **PC only.** Planned 2026-12-27 while building 19; no code yet.

## The owner asked for
- "Make it so you don't need the axe to help with the tree chopping, you get a small hatchet you can only use for that" (2026-12-25). He can't chop at all today, so it is new work for him.
- He carries the logs to a store himself, as with deer and fish (owner, 2026-12-27).

## Where things are
Read with `tools/outline.ts`.
- **His hands (9n):** `src/sim/handwork.ts`: `reachOf` (what E would do, for the sim and the prompt), `useHands`, `handsAct` (hammer, rod), `carryLoad`, `dropLoad`, `stowTool`. Numbers: `HANDWORK` in `config.ts`. `src/sim/general.ts`: `generalAct`.
- **Trees:** `fell`, `treesOn`, `treePos`, `treeWood` in `src/sim/nodes.ts`. A woodcutter takes 8 wood a load (`JOBS.woodcutter`); a tree holds several loads.
- **Its fall (19):** `src/render/falling.ts` starts it by itself when a tree's `left` reaches 0 and picks the side away from the nearest man within 4 m, the general too. Nothing to add for that.
- **Drawn hands:** `src/render/general/viewModel.ts` (`poseHands`), the pieces in `tools/people/army/handTools.ts`; `src/render/catchView.ts` for loads lying about.
- **Prompt:** `src/ui/handWords.ts`. **Sounds:** `axe` in `src/audio/shots.ts`; his hammer's blows in `ears.ts`.

## Open questions (ask at the start, multiple choice; the first answer is the recommended one)
1. **How many blows fell a tree?** About 6, some 5 seconds · 3 quick ones · as long as a woodcutter takes.
2. **How much wood does he shoulder from one tree?** One load of 16, twice a woodcutter's; the rest of the tree stays as logs on the ground for his next trips · all of the tree at once · one woodcutter's load of 8.
3. **Whose trees may he cut?** Any tree, on any land he can walk to · only on land you own.
4. **What if he sets the logs down away from a store?** They lie there until he comes back, and never spoil · a woodcutter fetches them · they are gone after a day, like a deer.

## Notes
- Wood is counted once: it leaves the tree when he lifts it and joins the stores only when he puts it down there. Full stores: the prompt says so and he keeps the load.
- The state's shape changes, so the save version goes up (no migration before 1.0).
- A weapon key drops the load and draws, as with a deer.

## Done when
- Tests for felling, carrying, dropping, and wood counted once; the state hash test; the hatchet and logs pass the hold checks.
- `npm test`, typecheck and build once at the end; one look in the browser.
- **Owner playtest:** fill a store by hand.

## Result
(filled in at the end)
