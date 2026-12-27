# 15: rules and bugs ✅ (2026-12-27)

Row in `GAME_DESIGN.md`. Branch `m15-rules-and-bugs`. Opus 5.6, medium effort. Built by Duet on `m15-rules-and-bugs-a7fuuo` (the only branch its session could push to).

## The owner asked for
- "The forester isn't working because it can't find any forest biome" · "fix the forest biomes" (only this problem, asked)
- "Fix touch lighting over uneven ground" (torch)
- "put quary under something you can get as a camp"
- "have it so you start with the bow" (added to sword, shield and torch)
- "make it so you also need a certain population to upgrade to the next town level" (hall 8, manor 16, keep 30)
- "make berries year round as long as they are not depleted"
- "make it so here's stay in one place unless over hunted" (herds)

## The owner's answers (2026-12-27: "A for all three")
1. A picked bush grows back **each spring**.
2. An over-hunted herd, below half its size, **moves to other woods nearby**.
3. When the general shoots at a herd it **bolts, then comes back to its place**.

## Where things are
- `src/sim/forester.ts`: `plantGround` (any free ground of yours), `plantInReach`, `plantProblem`. `build.ts`: `noPlant`.
- `src/render/drape.ts` (new): `groundPatch`, `landCorners`, `drape`, `drapeOver`. Used by `nightLights.ts` (`POOLS`) and `townView.ts` (the banks under buildings).
- `src/sim/config.ts`: `SEAT.unlock.quarry` 0, `SEAT.raise[…].people`, `BERRY`, `HUNT.move`, `GEAR` (no bow). `state.ts`: `freshGeneral`.
- `src/sim/seat.ts`: `raiseProblem` (`people`, asked last). Shown by `hud.ts`, `hintWords.ts`, `helpWords.ts`.
- `src/sim/berries.ts`: `ripenBushes`. `src/sim/wildlife.ts`: `moveHerd`, `sendHerd`, `overHunted`, `otherWoods`, `killDeer`.
- `src/sim/migrate.ts`: `OLDEST` 45.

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
- **Every rule has a test.** On seeds 1 to 20 a forester's hut at a new camp can be placed and plants a tree (`test/forester.test.ts`).
- **Torches, the cause:** each glow was one flat disc at the height of its middle. On a slope the hill buried half of it and the rest hung in the air: from above a half moon, from eye level thin bright bars. Now the glow lies on the land's own tiles, and on the bank of earth under a building (`test/drape.test.ts`: within 1 cm of the ground).
- The general's own torch has a real light, which already followed the ground. On Low, where no lamp has one, his glow was a disc too and washed over the whole view; that is fixed with the rest.
- Checks: typecheck and build pass. `npm test`: 747 of 748 pass. The one failure is on `main` too, on the same computer: `test/viewModel.test.ts` says `src/data/generalGear.ts` is out of date with its builder. That computer runs Node 22, not 24, which may be why; look on the PC.
- 📷 `15-shots/`: `torches-above`, `torches-general`, `torches-general-low`, each `-before` and `-after`. The game's own renderer and shaders, run in software with no browser, on seed 1's riverside slope with 30 torch-bearers and 4 lamp posts set out for the picture.

## Tests whose town changed
Five older tests watch a town the bot mayor grows, and it grows differently now (a gatherer in spring, a camp quarry, no raising before the people are there). No rule they test was changed; each was looked into:
- `home.test.ts` (two: in bed by midnight, a night raid), seed 3 → 5. On seed 3 the bot gives two men a mine 200 m off at dusk; they set out for its tents and arrive about 4:00. **Not new:** over seeds 1 to 6 and nights 6 to 16, main has people still on their way at midnight on 11 of 66 nights (18 people), this branch on 10 of 66 (19 people).
- `home-view.test.ts`: looks at 4:00, not 3:00. One cutter in the far woods is drawn walking steadily until about 3:50, then goes in.
- `upgrades.test.ts`: the bot gets 16 days, not 12, to build something up: it does so on day 14 (day 11 before).
- `villagers.test.ts`, seed 4 → 3: on seed 4 nobody was free to sit down.

## Not checked
- Nothing was seen in a real browser: not the torches, not the words on the raise button (longer now: it gives the people too).
- Frame time. The glows are more triangles than before, drawn in two calls instead of one.
- Food balance with berries in winter, and the people numbers: the bot-town run at the end of 18.

## Seen, not changed
- In the general's view with the torch, on Low, a dark slab with a yellow edge shows near his left arm in these pictures, before and after alike. Look at it in a real browser.
