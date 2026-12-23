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

## Open questions (recommended answer first)
1. Do young animals show? Recommended: yes, the newest few drawn smaller (render only). Or all full size.
2. Do the sheep and cows go into the byre at night? Recommended: no, they lie down on the pasture. Or they walk in at dusk.
3. Look of the byre: a timber barn with a hay loft (recommended), or a low stone longhouse with a turf roof.
