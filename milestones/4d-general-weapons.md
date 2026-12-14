# General weapons rework (between 4c and 5)

Owner's ask: "Rework the weapons a bit, have the general hold the bow in his right hand, have him
only carry the shield with the sword not the axe (and make sure the sword striking doesn't go
through the shield, and work on his grip of all three".

Render and bake only. The sim is unchanged (the axe still blocks; first person shows the haft
across the body). Built by Duet on branch `general-weapons`, PR into `cast-model-fixes`.

## What changed
- **First person** (`src/render/general/viewModel.ts`)
  - Bow in the right fist; the left hand draws the string, and drops low between shots so the bow
    fist shows. The arrow rides on top of the fist. Bow-only elbows: the right arm reaches out,
    the left draws back past the left edge.
  - Shield only with the sword. The axe takes both hands (left hand 17 cm below the right, haft
    lengthened to 0.86 m with an iron butt cap); its guard is the haft across the body.
  - The forehand now finishes low and out in front, and the shield draws in to the chest during a
    sword swing (`SHIELD_TUCK`), back out over the recovery. Old: the blade went through the
    shield for 33 of 130 sampled frames of the forehand (about 0.11 s). New: 0, standing and
    walking (`test/viewModel.test.ts`).
  - Fists: four fingers curled round each grip (sized per handle: sword 1.6 cm, axe 1.8, bow 2.2),
    thumb over the index finger, leather palm, gold knuckle plate, wrist cocked down 40° so the
    forearm comes in from below. None passes into its handle; each wraps at least 13 of 16
    directions (tested). Forearms now start at the wrist, not the hand's centre.
- **Third person** (`tools/bake/cast.ts`, `generalBody.ts`, `bodyKit.ts`)
  - `general-bow`: bow on `hand_r`, carried 70° down (it hit his head 7 cm in the jog); quiver
    fletchings at the left shoulder. `general-axe`: no shield, axe 10° down (hit his helm 2.8 cm
    in the jog).
  - Gauntlets (general only, `hand(..., { clearPalm })`): palm, knuckle plate and fingers kept out
    of the handle. Points inside the handle: sword 0, axe 4 → 0, bow 8 → 0.
  - New frames files for `general-axe` and `general-bow` (their carry angles differ):
    `public/units` 5.30 → 5.37 MB. Other characters' files are byte-identical.
- `tools/cast-check.ts`: new `cross` line, held gear through other gear per clip (general sword ×
  shield: 0 in every clip).
- `tools/weapon-preview.ts`: software renders (no browser or GPU) of the first-person arms at rest,
  guard and through both strokes, close-ups of every fist, and the three baked bodies.
  `node tools/weapon-preview.ts <outDir> [public/units] [--only=sword|axe|bow|grips|third]`.

## Checks (cloud, Dec 14)
- `npm test` all pass (3 new view-model tests), `npm run typecheck`, `npm run build` clean.
- `node tools/headless-raid.ts 6`: f63aea5a 76230863 d8ffc09e 985b18c8 49cd51da 57fc1ff6 (same).
- cast-check: sword grip nearest 1.6 cm (r 1.6), wraps 7/8; axe 1.7 (r 1.8), 6/8; bow 2.1 (r 2.2),
  6/8. Clearance unchanged from 4c except the bow general's Sword_Attack (bow through his torso,
  401 vertex-frames); he never plays that clip with the bow.

## Left for the PC
- In the browser (preview build): take the general (F), try 1 2 3, swing both combos with the
  sword and the axe, block with each, draw and loose the bow. Does it read right at Neo size?
- 60 fps check with the general out (the fists add about 1,100 triangles per hand).
- Overhead: the general with each weapon in third person.
