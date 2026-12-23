# Milestone 9p: Livestock (☁🖥 Either, 📷)

Notes written on the PC, 2026-12-23. Goal and done-when: `GAME_DESIGN.md` row 9p. After 7g (the animals) and 9d (the smokehouse). Dogs are 9r. Branch `m9p-livestock`. Big: rules with tests first, then models and drawing in a second session.

## What it has to do
1. **Coops, pastures and pens** that keep animals the sim counts, each with a keeper; what they give is ordinary goods in the stores.
2. **Winter feed:** stored feed keeps a herd through the winter; without it the herd shrinks.
3. **Meat spoils fast** unless 9d's smokehouse cures it (`meat` and `smoked` exist: `sim/larder.ts`).
4. **Horse breeding** at the stable (7h sells horses).

## Rules
- Pure and seeded; a state change bumps the save version and old saves are refused cleanly.
- The bot is taught to use the new buildings. No `year-runner` here, whatever the row says (owner, 2026-12-23): it waits for 9k.
- Wells serve animals in reach (`9c-water-happiness.md`).

## Where to start
- Animal bodies: `public/units/` (cow, bull, sheep, pigs, hens); `7g-animals.md`. `unitView.ts`: `ready`, `drawBody`. How a herd is drawn from the sim: `src/render/deerLife.ts` (9d-b).
- A hut with a stock and a bar: `sim/wildlife.ts` (`stockOf`), its panel in `src/ui/gameWords.ts` (`stockSays`).
- Rough building style to match: `src/render/city/huts.ts` and `farmstead.ts`.

## Checks
- Tests for breeding, feed and winter, same-seed and save tests, `npm test`, typecheck, build; `clip-check` once on the new models.
- 📷 a pasture, a coop and a pen, from above and at eye level.
- Owner playtest: raise a herd and bring it through a winter.

## Open questions (recommended answer first)
1. Which animals first: hens, sheep, pigs and cattle (all four), or hens and cattle only?
2. Do animals eat grain from the stores in winter, or hay cut from pastures in summer (its own store)?
3. Is a pasture dragged out like a field, or a fixed size?
4. Do you choose when to slaughter, or does the keeper keep the herd at a size you set?
