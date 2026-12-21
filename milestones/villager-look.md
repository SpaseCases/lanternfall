# Villager look study (☁ Duet, 2026-12-21)

**Status: look only, waiting for the owner's okay.** Nothing here is rigged, baked or drawn by the game yet. Raiders and soldiers come later.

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

## Plan for the game (after his okay)
- Bake a few bodies (about 6 to 10, one draw call each) on today's 19 bones; colour comes from the existing four tint slots (cloth A, cloth B, hair, skin), so a colour variety costs nothing. Heads, hair and hats come baked per body, or as a second small mesh if he wants more mixing.
- Pick skin, hair and cloth together as `roll` does; today `castLooks.ts` picks them independently.
- Add a low version (800 triangles or fewer) for far away; that should more than pay for the closer detail. Not measured.
- To fix when rigging: sleeves pass through the short hood cape at the side; skirts need swing bones or a wide walk; hands need a grip on tools.
