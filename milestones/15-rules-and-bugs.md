# 15: rules and bugs

Row in `GAME_DESIGN.md`. Branch `m15-rules-and-bugs`. Opus 5.6, medium effort. Either Duet or the PC. Planned 2026-12-27; no code yet.

## The owner asked for
- "The forester isn't working because it can't find any forest biome" · "fix the forest biomes" (only this problem, asked)
- "Fix touch lighting over uneven ground" (torch)
- "put quary under something you can get as a camp"
- "have it so you start with the bow" (added to sword, shield and torch)
- "make it so you also need a certain population to upgrade to the next town level" (hall 8, manor 16, keep 30)
- "make berries year round as long as they are not depleted"
- "make it so here's stay in one place unless over hunted" (herds)

## Where things are
Read with `tools/outline.ts`; line numbers are from 2026-12-27.
- `src/sim/forester.ts`: `forestGround` refuses any region that isn't kind `forest`; `plantProblem`, `pickPlantTile`, `forestInReach` use it. `src/sim/build.ts`: `PROBLEM_SAY.noForest`. Measured on seeds 1 to 20: the first region is never forest, and 6 seeds have no forest region beside it.
- `src/render/nightLights.ts`: each light's glow on the ground is one flat disc at `groundAt(middle) + 0.06`. Likely cause, not seen on screen yet: look first, at a torch and at the general's own.
- `src/sim/config.ts`: `SEAT.unlock.quarry` (1, make it 0), `SEAT.raise`, `BERRY` (`from`, `to`), `HUNT` (`graze`, `roam`, `bolt`), `STOCK`, `GEAR`.
- `src/sim/seat.ts`: `raiseProblem` (add people). Shown by `src/ui/hud.ts`; words in `hintWords.ts` and `helpWords.ts`. `src/sim/bot.ts`: `KEEP_AT` and `raiseNow` raise at 6, 8 and 24 people today.
- `src/sim/berries.ts`: `berrySeason`, `ripenBushes` (fills every bush when the season opens, empties them when it ends).
- `src/sim/wildlife.ts`: `moveHerd`, `stepWildlife`, `spook`.
- `src/sim/gear.ts`: `owns`, `buyGear`; the starting kit in `src/sim/state.ts`, `freshGeneral` (`owned`). The smithy's buttons: `src/ui/buildingPanel.ts`.

## Open questions (ask at the start; the first answer is the default)
1. **When does a picked bush grow back?** Each spring · a few days after it was emptied, but not in winter · slowly all year.
2. **What does an over-hunted herd do?** Below half its size it moves to other woods nearby · it leaves for good.
3. **When the general shoots at a herd?** It bolts, then comes back to its place · it stays calm unless a deer is hit.

## Notes
- **Trees outside forest regions:** the forester keeps his rules on spacing, deposits, camps and roads.
- **Saves:** a town from before this has no bow and could no longer buy one. Raise `SIM_VERSION` and `OLDEST` together, and change the test in `test/saves.test.ts` that holds `OLDEST` at 44 (allowed until 1.0, `CLAUDE.md`).
- Food in winter gets easier with berries all year. No bot-town run here: it comes at the end of 18.

## Out of scope
UI fixes (16), roads (17), the hatchet (20).

## Done when
- A test for each rule. On seeds 1 to 20 a forester's hut at a new camp can be placed and plants a tree.
- `npm test`, typecheck and build, once at the end.
- 📷 Torches on a slope before and after, from above and in the general's view.
- 16's notes file written, with its questions.
- **Owner playtest:** a first year with a forester from day one. Do the people numbers hold you back too much?

## Result
(filled in at the end)
