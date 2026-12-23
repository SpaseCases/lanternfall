# Milestone 9p-b: Livestock, the models (☁🖥 Either, 📷)

Notes written on the PC, 2026-12-23, after 9p's rules (`9p-livestock.md`: read its "Where things are" first). Branch `m9p-livestock`. Opus 5.6, medium effort.

## What it has to do
1. **Three buildings** in place of the stand-ins (`MODELS` in `src/render/city/buildings.ts`: `coop`, `pigpen`, `byre`): a small raised coop with a ramp and a run (2x2 tiles), a wattle pigpen with a low sty and a trough (3x3), a timber byre with a hay loft (3x3). Rough frontier look like `huts.ts` and `farmstead.ts`, with detail: the owner asked for no big flat roofs, blank gables or bare walls (`FEEDBACK.md`, 2026-12-23).
2. **The animals, drawn from the count:** `herdings(s)` gives each herd's `f.n`. Hens in the run, pigs in the pen, sheep and cows grazing about their pasture, kept inside the fence and off the gaps. Render only: the sim has no places for them. In winter they stand by the byre or trough. Deer are the pattern (`src/render/deerLife.ts`, `drawBody` in `unitView.ts`); bodies are in `public/units/`.
3. **The pasture:** its own fence if the field's looks wrong, a trough, hay standing longer as `p.hay` grows, haystacks by the byre as `s.hay` fills.
4. **The keepers:** `villagerLife.ts` uses `interact` for every chore now. Mowing could use `reap`. Loads of eggs, milk, hay and wool all look like a food sack (`goodsOf` in `haulModels.ts`).

## Watch for
- Triangles: a chicken file is 1.6 MB and hens are the heaviest farm animal for their size (`7g-animals.md`); 12 a coop. Thin them or draw them simply from afar.
- 9n puts a catch down at some huts; nothing needed here.

## Checks
- `clip-check` once on the three models; `npm test`, typecheck, build. `test:animals` only if an animal's bake changes.
- 📷 a pasture, a coop and a pen, from above and at eye level, in the real game, saved in `milestones/9p-shots/`.
- Owner playtest: raise a herd and bring it through a winter.

## Owner's answers (2026-12-23)
1. Young animals: **yes, the newest few smaller**. 2. Night: **they lie down on the pasture**. 3. Byre: **timber barn, hay loft**.

## Where things are
- `src/render/city/pens.ts` (new): `coop`, `pigpen`, `byre`, the pasture's trough, rick and grass; wired in `buildings.ts` `MODELS`.
- `src/render/flockLife.ts` (new, pure): where each animal of a herd is and what it does; drawn in `unitView.ts` beside the deer (`drawBody`, `lodOf`).
- `tools/bake/thin.ts` (new) and `tools/bake-animals.ts`: light `-far` bodies of the farm animals, thinned with `tools/people/farther.ts` from the baked files.
- `src/render/townView.ts` `layCrops` (`fence`): pastures' fences. `villagerLife.ts` `spotFor`: the keepers' clips. `haulModels.ts`: `goodsOf`, `crateGoods`, `cartGoods`.

## Result (2026-12-23)
- Built: everything in "What it has to do". Pictures: `milestones/9p-shots/` (production build, 1280x800 at pixel ratio 2, including night, winter and first person).
- Full models up close in first person (owner's question): already so; seen by the sheep and the coop.
- Checks: `npm test`, typecheck, build and `clip-check` on the six models pass; no page errors. About 155 fps unthrottled on the PC with four herds, not a reading for the MacBook.
- Changed after the first look: the pasture grass (it read as little fir trees) and the hayricks.

## Not checked
- The keepers' mowing and their loads of eggs, milk, hay and wool were not looked at in the game: the pictures' herds had no keepers.
- Frame time at 4x CPU slowdown, and many herds at once (11a and 13).
- Herds overlap a little at times (small overlaps are fine).
- Owner playtest: raise a herd and bring it through a winter.
