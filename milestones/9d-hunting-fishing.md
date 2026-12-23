# Milestone 9d: Hunting and fishing (☁🖥 Duet or PC, 📷)

Notes written on the PC, 2026-12-23. Goal and done-when: `GAME_DESIGN.md` row 9d. Livestock is 9p, dogs 9r, the general's own hunting and fishing 9n.

## Where things stand
- **Animals are drawn already (7g):** stag, doe, trout, salmon, pike and perch with their movements. Nothing in the sim knows them. Fish are far too heavy to put in the water as they are (7,500 to 34,000 triangles, `7g-animals.md`): thin them first. Its "For 9d" lines say how a fish sits in the water and how far its leap goes.
- **Food is kept by kind and spoils at its own rate (9b).** Meat and fish are two more kinds, spoiling fast; the smokehouse slows it. A granary slows it too.
- Rivers are `shores.ts`; there is no still water yet.
- 9b's berry pickers and 7n's foresters are the pattern for a hut whose worker goes out and comes back.

## Rules (from the row)
- Each deer has a place in the sim and comes out of the stock the hut uses. Each hut's model leaves a spot to put a catch down (for 9n).
- Two to four ponds a map, placed last with their own seeded random, so the rest of the land stays the same.
- A stock left half full recovers; an emptied one takes about a year. The hut's panel shows the stock as a bar.

## Checks
- Tests: stock, recovery, emptied herd, spoiling with and without a smokehouse, ponds on every seed, same-seed hash, save bump.
- `map-render --land` with a pond in reach on every seed. `clip-check` on the new models. No `year-runner` (waits for 9k), though the row names it; the bot is taught to use the huts.
- 📷 a pond from above and at eye level, a deer herd, both huts.
- Owner playtest: hunt a herd down and watch the bar.

## Owner's answers (2026-12-23)
All four as recommended (rough frontier look). Then: "Do the logic in one session, then give me a prompt to do the models in another session as under milestone 9d part b". The models are `9d-b-hunting-models.md`.

## Questions (each has a recommended answer; silence keeps it)
1. **What do deer do when hunted?** Recommended: the herd bolts and grazes elsewhere in the same woods. The other choice: they hardly react.
2. **Who thins the stock too far?** Recommended: the hut has a switch, "leave half" (on at first) or "take all". The other choice: he always stops at half.
3. **Do rivers have fish too?** Recommended: yes, a fishing hut works at a river or a pond; ponds hold more but run out sooner.
4. **Cost and look?** Recommended: hunting hut 25 wood, fishing hut 25 wood with a jetty, smokehouse 20 wood + 15 stone, one worker each, from the start. Looks offered as pictures or sketches when the milestone starts.

## Where things are
- `sim/ponds.ts`: `placePonds`, `pondOff`. `sim/landgen.ts`: flag `POND`, `Land.ponds`. `sim/shores.ts` `makeStreams`: a pond as a `still` stream; `render/city/water.ts` draws it without a current.
- `sim/wildlife.ts`: `placeHerds`, `placeFish`, `watersOf`, `stepWildlife` (from `stepEconomy`), `killDeer`, `dressDeer`, `pickPrey`, `jettyTurn`, `jettyEnd`, `waterOf`, `catchFish`, `stockOf`, `setTakeAll`.
- `sim/economy.ts`: `planJob` (hunter, fisher, smokehouse), `stalk` (the hunter's walk), `doWork`. `sim/larder.ts`: `recipeOf` (meat or fish), `emptyLarder`.
- `sim/types.ts`: `Herd`, `Deer`, `Water`, `Unit.prey`, `Building.takeAll`, command `takeAll`. Numbers: `config.ts` `POND_SHAPE`, `STOCK`, `HUNT`, `FISHING`, `SPOIL`, `RECIPES`.
- UI: `ui/gameWords.ts`, `ui/buildingPanel.ts` (bar and switch), `game/buildTool.ts`. Bot: `buildNext` in `sim/bot.ts`.

## Result (2026-12-23): the rules
- Ponds: 2 to 4 a map, 23 to 54 tiles each; the first within 58 tiles of the keep on seeds 1 to 30. Stone and ore lie where they did.
- Deer: herds of 6 to 9; a hut reaches 26 tiles; 12 meat a deer. Fish: a pond 100, 6 a catch; a stretch of river 40, 4 a catch, three times as quick to fill.
- An emptied stock is full in about a year, a half one in about half a year.
- Lost each dawn: meat 20%, fish 25%, smoked 2%. The smokehouse turns 10 meat or fish and a wood into 10 smoked.
- The panel shows the stock as a bar with "Leave half" and "Take all". Save version 33: older saves are refused.
- `npm test`, typecheck, build and `map-render 1-20 --land` pass. One browser look: a pond from above, the hut's panel and its switch.
- Wildlife costs about 0.03 ms a tick.

## Not done or not checked
- Deer, shot deer and fish aren't drawn, and the three buildings use stand-in models: 9d-b.
- Bot towns on seeds 1, 5 and 9, 18 days without raids: each built a hunting and a fishing hut and nobody went hungry, but none reached the 12 villagers a smokehouse needs with wood to spare. They brought in little (24 to 84 meat, 0 to 24 fish), partly for want of hands. For 9k and 9l.
