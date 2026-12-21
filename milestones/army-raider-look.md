# Raider, soldier, general and weapon look study (☁ Duet, 2026-12-21)

**Status: look and holds only, waiting for the owner's okay.** Nothing here is rigged, baked or drawn by the game yet. Fight timing, damage and reach are untouched.

## The ask
Owner, 2026-12-21: "Work on the other models now. Be careful, it took forever for the models to hold stuff correctly ... Focus of clipping and such. Again, varieties for all except the general"; "Make new weapon models as well"; "Give the villagers and units alike new animation for working, leisure, running, hiding, etc."; then a mace, a crossbow and a cavalry lance, and the 7g horse for the cavalry (second set, below).

## What was made
- `tools/people/army/`: built on the villager modeller (`tools/people/`). `node tools/army-preview.ts <outDir>` draws every picture without a browser or packages; `--check[=role,...]` is the clipping and wrist check.
- **Raiders** (dark brown, black, fur, rust red): reaver, scout, brute, chief. **Soldiers** (crest blue and gold over padding and mail): knight, spearman, archer, sergeant, captain. Three outfits each, plus random build, skin, hair and beard; the chief, the captain and the general have one outfit. **General:** one fixed look, crowned helm, plate, crimson and gold.
- **Weapons:** axe, great axe, knife, torch, round shields, sword, fine sword, kite shields in three patterns, spear, bow, arrow, quiver; the general's own sword, axe, bow and shield.
- Fists close round the handle: each hand is posed from the weapon (`gripFrame`), the arm follows, limits wrist 43° and forearm −83..+66.
- Kept from the weapons rework (PR 9): bow in the left hand drawn with the right; the general's shield only with the sword; the axe two-handed in first person.

## Checks (`--check`, about 580 poses, three outfits, narrow to wide bodies)
- No weapon or hand passes through anything. Nothing else crosses by over 2 cm except: the brute's shoulder fur into itself (3.3 and 4.4 cm, fur on fur) and the general's bow string brushing his cloak on the run (4.4 cm).
- Wrists and forearms inside the limits, except the general's left wrist walking with the axe (43 to 44°).
- These are sampled poses of each clip drawn by the study's own renderer, not the running game. The repo's tests, type check and build have not been run on this branch.

## Numbers
- Triangles with gear, new (today about 2,400 to 3,000): reaver 4,303 to 4,773; scout 3,805 to 4,329; brute 4,879 to 5,028; chief 6,077; knight 4,900 to 5,767; spearman 4,970 to 5,076; archer 5,020 to 5,079; sergeant 5,218 to 5,364; captain 6,669; general 5,886 to 6,183. About twice today's, against 3,350 for the new villagers.
- File sizes are unknown until baked; today's files here are 240 to 380 KB each.

## Still weak
- The three brutes look alike. Skirts split in a deep run stride. Faces under kettle hats are dark. Twice the triangles.

## Rigging steps (after his okay)
1. Install the game's own packages, run the tests before and after.
2. Bake each role on the shared skeleton plus one new bone, `cloak` (`cloakBone` in `skin.ts` gives it per frame).
3. A simpler pass and a light far version (as the villagers got) before counting frame time.
4. First person: the new weapons and hands in `viewModel.ts`, same checks as `test/viewModel.test.ts`.
5. The new motions below. New clips go after index 5, so the first six keep their numbers; `createCrowd({ smooth: true })` from the villager branch blends them.

## Motions planned
- **Soldiers:** march in step with the weapon carried; run with it held low; charge with it levelled; stand guard (shift weight, look about); off duty (sit, talk, lean, warm hands); spear thrust, sword cut, shield block, bow draw and loose; take cover (crouch behind the shield or the wall); hit and stagger; rout (run without order, looking back).
- **Raiders:** loping walk, sprint, war-cry charge, axe chop at a wall, brute's overhead swing, torch throw or thrust, crouch behind the round shield, sit round the camp fire, sharpen an axe, flee.
- **General:** calm idle, walk and run per weapon, raise the sword to rally.
- **Second set:** mace swing; crossbow aim, shot and reload; lance carried upright and lowered for the charge.

Timings of hits stay the sim's; only what is drawn changes.

## Overlap with the villager branch (`claude/villager-models-397zc8`)
Both branches touch `CLAUDE.md`, `FEEDBACK.md`, `tools/people-preview.ts` and `tools/people/{mesh,soft,body,head,villager}.ts`. This branch only copied those `tools/people` files and did not edit them, so take the villager branch's when combining, then run `--check` again.

## For the PC
Frame rate with a big raid, how they read in the running game, and how the new weapons feel in first person.
