# New villagers (☁ Duet, 2026-12-21)

**Status: in the game on branch `claude/villager-models-397zc8`, not pushed.** Look okayed ("Fix the faces first", then "Start rigging"). Raiders and soldiers have their own thread.

## The ask
Owner: "The villager models could be way better ... Make varieties of villagers, with hair, color and skin color being random with kind of making sense ... Mostly white people because it is medevil Europe ... show me what it will look like before all of the rigging".

## What was made
- `tools/people/`: a small modeller, heads, bodies, clothes, a software renderer. `node tools/people-preview.ts` draws every picture (no browser, no packages).
- Ten outfits (farmer, labourer, smith, trader, hooded, elder, kirtle, maid, goodwife, widow), 9 hair styles, 6 beards, 9 hats, 14 faded dye pairs each for men and women.
- `roll(seed)`: skin first (about 80% fair to ruddy, the rest tanned, olive or dark), then a hair colour that fits the skin, then grey by age.
- Faces stay plain: small dark oval eyes with no whites or pupils, one soft mouth shape. The owner had detailed faces removed from an earlier game as uncanny.

## Faces round (2026-12-21, "Fix the faces first")
- Cause: the eyes were flat almonds in dark-tinted sockets under a fold; the mouth was only a faint tint; the chin's underside took the baked corner shade.
- Now: shallow sockets with no tint, an oval eye lying on the face, a thin lash line on women, rose lips on women and a darker line on men, the jaw's underside running back into the neck, brows less angry, a smooth crown.
- Still weak: in the pixel look mouths are only a pixel or two at talking distance and fade on clean-shaven men; everyone wears the same neutral look; a straw hat's shade hides the eyes at midday.

## Numbers
- 3,112 to 3,703 triangles each over 40 rolls, middle 3,347, props included. Today's four: 2,368 to 3,012, hatchet included.
- At the overhead camera's starting distance (70 m) a person is about 10 to 15 pixels tall in the pixel look: only colour reads there. The new shapes show when zoomed in and in first person.

## Rigged (2026-12-21, "Start rigging")
- 12 bodies (5 men, 6 women, an elder), each near (3,655 to 4,430 triangles) and far (about 900, past 24 to 28 m). Three groups share a frames file each: men, women, elder. Old: four bodies, 2,368 to 3,012 triangles at every distance.
- Who a villager is comes from their id (`villagerLooks.ts`), so it never changes; colours use the four tint slots, so they cost no draw calls.
- 12 clips: idle, walk, run, chop, death, interact, carry, carryrun, hold, pull, pullrun, pullstand. A crate is carried in both hands, a cart is pulled by its shafts. (They ran on roads; changed in the next round.)
- `public/units`: 6.5 to 9.8 MB. Raider, soldier and general files are byte for byte the same; nothing under `src/sim/` changed.
- The cart's load hung 19 cm over its bed; it stands on it now.
- Checked by numbers (`villager-check.ts`, all pass): a planted walking foot slides 2 mm at most, a running one 13 mm; legs, hands, baskets and staffs stay out of the cloth but for up to 23 mm at a run.

## Work, leisure and fright (2026-12-21)
Owner: "Give the villagers and units alike new animation for working, leisure, running, hiding, etc.", then "Work on the second working animation animation because they just look like they are bent over doing nothing. Also fix the box and cart models ... Also the villagers are just running everywher, make them walk mostly".
- **24 clips.** New: hoe, dig, reap, hammer, pick, smith; sit, chat, warm, stretch; flee, cower. Redone: `interact` is kneeling planting with a trowel, a seedling and a bucket; `chop` is two-handed with a felling axe. Each job holds its own tool, on its own bone, hidden otherwise.
- **They walk** (1.55 m/s, at most 1.85 when behind) and run only from a raid. Drawing only: the sim still moves them at 2.2 m/s and more, so the drawn villager follows the sim one's trail and skips round trips they can't keep up with. **So fewer trips are seen than the town counts.** Output, raids and the state hash are the same.
- With nothing to do they sit, warm their hands, talk or stretch at a hearth by the main building; in a raid they drop what they hold and run for shelter, and some cower by the keep until raiders are near.
- **Crate and cart** rebuilt, with the goods they carry (food, wood, stone, metal).
- Owner on the clips: "Keep it, fix that, make it so the wheels turn on the cart when moving". That fix: everyone fled with their hands up; now about one in three does (`panics` in `villagerActs.ts`), the rest just run. The wheels turn by the ground the axle covers (`rollOn` in `haulModels.ts`), so they never slip.
- The smith stands where his hammer meets the smithy's anvil (`SMITH` in `villagerLife.ts`, tested against the model: move it with the anvil).
- In a farm they hoe and plant between two rows and reap from the bare strip behind the front fence; in a farm's, smithy's or smelter's yard their feet are on its floor (`yardAt`), which on a slope is above the grass.
- Building sites: the footing is dug along its edge by whoever stands at the end of the row (the spade used to go 14 cm through the footing), the heap on the outside; the others hammer.
- **Found on the way:** the grid that pushes people out of trees, props and each other was still sized for M1's 64 tiles, so it did nothing on today's land (`motion.ts`). It works now, raiders and soldiers included.
- Checked: `villager-check.ts`, 24 clips on 12 bodies, all pass (the smith never cowers in the game, so his cower is left out); no jumps in a town or a raid; same hash with and without the drawing; siege 12/12 and squads 11/11 as before; .15 to .24 ms a tick for 58 to 84 people.
- `public/units`: 16.2 to about 21 MB.
- Weak: at a pine the low branches hide the woodcutter's upper body.
- This covers the villagers' motions of milestone 9i. Left there: buildings that rise in stages, any job added by 9b to 9f.

## For the PC (nothing here has run in a real browser)
- `npm test` and `npm run typecheck` with the packages in: 8 test files need `three` and can't load on Duet.
- Frame rate: up to 24 villager draw calls (was 4), far bodies are a third of the old triangles. `botTown(3,40)`, then `crowdTest(400)`.
- The fade between clips and the near/far swap at 24 to 28 m (both in shader code never run yet).
- Slopes: feet follow the land's height, not its tilt.
- Building sites: the footing is dug along its edge by whoever stands at the end of the row (the spade used to go 14 cm through the footing), the heap on the outside; the others hammer.
