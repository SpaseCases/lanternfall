# 20: The general's hatchet

Row in `GAME_DESIGN.md`. Branch `m20-hatchet`. Opus 5.6, medium effort. **PC only.** **Built 2026-12-27**, owner playtest to come.

## The owner asked for
- "Make it so you don't need the axe to help with the tree chopping, you get a small hatchet you can only use for that" (2026-12-25). He can't chop at all today, so it is new work for him.
- He carries the logs to a store himself, as with deer and fish (owner, 2026-12-27).

## Where things are
Read with `tools/outline.ts`.
- **His hands (9n):** `src/sim/handwork.ts`: `reachOf` (what E would do, for the sim and the prompt), `useHands`, `handsAct` (hammer, rod), `carryLoad`, `dropLoad`, `stowTool`. Numbers: `HANDWORK` in `config.ts`. `src/sim/general.ts`: `generalAct`.
- **Trees:** `fell`, `treesOn`, `treePos`, `treeWood` in `src/sim/nodes.ts`. A woodcutter takes 8 wood a load (`JOBS.woodcutter`); a tree holds 9 to 16 wood by its size (`treeWood`), so one or two loads. The woodcutter needs about 5.6 s a load, some 11 s a tree.
- **Its fall (19):** `src/render/falling.ts` starts it by itself when a tree's `left` reaches 0 and picks the side away from the nearest man within 4 m, the general too. Nothing to add for that.
- **Drawn hands:** `src/render/general/viewModel.ts` (`poseHands`), the pieces in `tools/people/army/handTools.ts`; `src/render/catchView.ts` for loads lying about.
- **Prompt:** `src/ui/handWords.ts`. **Sounds:** `axe` in `src/audio/shots.ts`; his hammer's blows in `ears.ts`.

## Answers (owner, 2026-12-27)
1. **About 6 blows, some 5 seconds,** the button held.
2. **He carries the whole tree at once,** 9 to 16 wood, slowly as with a deer.
3. **Any tree he can walk to,** on unclaimed land too.
4. **Logs set down away from a store: a woodcutter fetches them** (not the recommended answer). They never spoil, and the general can lift them again himself.

## What is built where
- `src/sim/logs.ts` (new): `layLogs`, `takeLogs`, `logsBy` (his), `pickLogs` and `fetchesFrom` (the woodcutters'), `stepLogs`. State: `s.logs`, `general.logs`, `tree`, `cuts`. Numbers: `HANDWORK.logs`.
- `src/sim/handwork.ts`: `treeBy`, `woodPlace`, `chop`. `src/sim/economy.ts`: task `toLogs` (`planJob`, `goToLogs`).
- Drawing: `hatchet`, `logs`, `logRope` in `handTools.ts`; `HATCHET`, `LOGS_AT` in `viewModel.ts`; `laidLogs` in `catchView.ts`.

## Notes
- Wood is counted once: it leaves the tree when he lifts it and joins the stores only when he puts it down there. Full stores: the prompt says so and he keeps the load.
- The state's shape changes, so the save version goes up (no migration before 1.0).
- A weapon key drops the load and draws, as with a deer.

## Done when
- Tests for felling, carrying, dropping, and wood counted once; the state hash test; the hatchet and logs pass the hold checks.
- `npm test`, typecheck and build once at the end; one look in the browser.
- **Owner playtest:** fill a store by hand.

## Result
Built as answered. E at a tree takes the hatchet out, holding the button fells it in six blows (about 4.5 seconds), E shoulders the logs, E at a woodcutter's hut, a storehouse or the main building puts them in the stores. Save version 47; saves from 45 on still open.
- **Any standing tree,** unclaimed land included; he must face it. Not one in a wildfire.
- **A click is one blow,** and the cuts stay in the tree while he is at it.
- **The logs can be lifted 1.3 seconds after the last blow,** when the tree is down.
- **Woodcutters fetch logs within 45 tiles of their hut,** before they fell another tree, 8 wood a man, and never from a bandit camp's land. Farther out the logs wait for him, and the prompt says so.
- **Logs under a new building** move beside it. Only the general's trees leave logs; a woodcutter still carries his own load off.
- Under the logs he is as slow as with a deer, and can't fight, sprint or climb.

**Checked:** `npm test`, typecheck, build. New tests: felling, single clicks, carrying, dropping (key, leaving him, his fall), storing at three kinds of place, full stores, woodcutters fetching, wood counted once, a building on the logs, same state through a save. The hatchet and the logs pass every hold check. One run through the production build in a 4-day bot town (headless Chrome): felled, shouldered, set down, a woodcutter set out for them, no errors, about 155 fps on the PC. Picture: `20-shots/hatchet.jpg`.

**Not checked:** how it feels by hand; how the blows and the logs sound (19's axe and thud, reused); putting logs into a store in the browser (tests only); the Neo's frame time.

**Owner playtest:** fill a store by hand, and leave one tree's logs for a woodcutter. Report: too fast or too slow to fell, too slow under the logs, anything odd in how the hatchet swings.
