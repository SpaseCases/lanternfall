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

## Owner's answers (2026-12-23)
1. Animals: **all four** (hens, sheep, pigs, cattle). 2. Winter feed: **hay from the pastures**; hens and pigs eat grain or vegetables. 3. Pastures: **dragged like a field**. 4. Slaughter: **the keeper decides alone**, no controls (not the recommended answer).

## Where things are
- `sim/livestock.ts`: `herdings` (every herd with its building, pasture and room), `stepHerds` (dawn: feed, starve, breed, give, grass, `foal`), `surplus`, `choreAt`, `pickHerd`, `doChore`, `winterHay`, `flockFor`.
- `sim/pastures.ts`: `pastureAt`, `pasturePlan`, `dragPasture`, `removePasture`, `pastureTile`. `sim/fields.ts` `tileTaken`, `fenceCuts`; `sim/yards.ts` `isLaid`.
- `sim/economy.ts`: `planJob` (coop, pigpen, byre), `keep`. `sim/types.ts`: `Flock`, `Pasture`, `Building.flock`, `SimState.pastures`, `foal`, command `pasture`. Numbers: `config.ts` `LIVESTOCK`, `KEEPER`, `PASTURE`, `HORSE.foals`.
- UI: `ui/herdWords.ts`, `ui/buildingPanel.ts`, tools `sheep` and `cow` in `game/buildTool.ts`. Bot: `herding` and `buildNext` in `sim/bot.ts`.

## Result (2026-12-23): the rules
- **Coop** (20 wood, up to 12 hens, eggs all year), **pigpen** (30 wood, up to 8 pigs), both from the camp, one keeper each. **Byre** (40 wood, 10 stone, from the hall): two keepers, up to 96 tiles of pasture within 12 tiles; 3 tiles a sheep, 6 a cow; the fence costs a wood each 2 tiles.
- New goods: eggs and milk (food; milk loses 35% a day), hay, and wool (no use until 9f). A new herd comes with its first 3 or 4 animals.
- Hay grows on the pasture in spring and summer, less the more animals graze; keepers cut it in summer and autumn. A full pasture, cut in time, grows enough for its own winter.
- Unfed, a herd loses about a third a day: 8 cows with no hay end the winter at 3 or fewer. A herd that died out starts again in spring.
- The keeper slaughters what's over the room and, on autumn's last day, what the fodder won't feed (never the last two). Herds breed only with a keeper, a quarter faster with a well near the building.
- **Horses** breed from two up, spring to autumn, with room in the stable and 8 hay a foal.
- Save version 34: older saves are refused.
- Checks: 11 new tests, `npm test`, typecheck and build pass. One browser look: two pastures, their fences and the panel.

## Not done or not checked
- The animals aren't drawn and the three buildings are stand-ins (the stable, the gatherer's hut): **9p-b** (`9p-b-livestock-models.md`), with the pictures and the owner's playtest.
- No bot town was run (waits for 9k), so how much the herds add to a town is untested; the bot's pastures are tested, its coop, pigpen and byre only by the plan's rules.
