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

## Round 2 (Dec 14, after Case's review)
Case on the first renders: "major issues with the writsts on the sword, clipping on the bow, you
are litterly holding the axe sidewase, and idek what is happening in the 4th photo" (the grips).
- **Arms rebuilt** (`viewModel.ts`): upper arms and elbow cops; two-bone IK from each shoulder
  (`elbowFor`); the elbow swivels round the shoulder–hand line (`elbowToward`) to aim the back of
  the hand, with the wrist held to `WRIST` (bend 49°, toward the thumb 14°, toward the little
  finger 60°). The hand turns from the blade and the elbow, so blade, grip and forearm stay in
  one plane (a hammer grip: the edge faces away from the elbow).
- **Edge leads the cut:** through each strike the back of the fist turns away from the sweep, so
  the sword's edge (either one) and the axe's bit go in first. Stroke keys retuned frame by frame.
- **Axe:** edge forward at rest and in the swing (not across the view); combo 1 is now an
  overhead chop so the arms never cross; the haft clears both forearms.
- **Sword vs shield:** the shield stays tucked until late in the recovery.
- **Bow:** arrow on the rest beside the bow, not through the limb; the bow fist's back turned out
  so the string passes inside the forearm; three drawing fingers on the string (index above the
  arrow, two below); after a loose the hand stays back, drops for a new arrow and comes onto the
  string from behind it; bow held lower right, string drawn 27 cm (the camera's near plane is
  30 cm); the drawing elbow swings out left, clear of the bow arm.
- **Fists:** each finger is three plates with a raised knuckle and dark joints, a gap between
  fingers, so a fist reads as four fingers round the grip. Close-ups from outside, whole hand
  and weapon.
- **Tests** (`test/viewModel.test.ts`): every 0.1 tick of both strokes of the sword and axe,
  standing and walking, the guard, and two full draws and looses of the bow: no piece through
  another (blade, haft, bow, string, arrow, fists, fingers, forearms, elbows, upper arms, shield),
  both wrists inside `WRIST`, upper arms stretched under 8 cm, and through each strike the edge
  within 45° of the cut (sword 41° worst, axe 32°).
- `tools/weapon-preview.ts`: the sword and axe sheets are now first person (rest, guard, each
  strike) plus each stroke from outside at the wind-up and after the strike; the bow adds an
  outside view at full draw.
- Third person unchanged this round (no re-bake).

## Round 3 (Dec 14, after Case's second review)
Case: "Still needs work on the 3 and 4th sword frame. The wrist can't rotate like that. The axe is
good. The bow needs work, it's rotating too kick to the right and the right hand is getting
squished, there is also clipping in the third photo". Then: "Wait you should be holding the bow
with your left hand but pulling it back with your right. Also work on the arrow itself".
- **Axe:** approved, unchanged (its chop still turns the forearm past the new limit at the strike,
  so the axe is left out of that check on purpose).
- **Sword arm, posed like a real arm** (`swordArm`, `swordFist`): shoulder, elbow (pole per key,
  `SWORD_POLE`), the forearm's turn (`SWORD_TWIST`, kept inside `TWIST`: 80° palm down, 85° palm
  up), then the wrist bends toward the blade only as far as `WRIST` allows. Round 2's frames 3 and
  4 had the forearm turned +154° and −123°; now the whole of both strokes stays between −83° and
  +66°, and the fist never spins more than 12° about the blade in a 0.1-tick frame. Stroke keys
  retuned by search (tools were scratch, not kept): no clipping, edge within 45° of the cut, the
  fist and blade in view through the strike, nothing cut by the camera's near plane.
- **Bow, swapped:** the left fist holds the bow, the right hand draws (every bow pose mirrored:
  `BOW_AT`, `BOW_LOW`, `ANCHOR`, `DRAW_REST`, `ARROW_REST` on the bow's left, `BOW_POLE.bow/draw`).
  Kept from the round-3 fixes: the bow nearly upright (3° cant, was 13°), aimed from the anchor
  through the fist; a low-ready pose between shots with the bow turned so both fists show; the
  bow arm lower so its upper arm is no longer cut by the near plane (the "squished" hand); the
  drawing hand anchors just in front of the near plane, at the bottom right of the view.
- **Arrow rebuilt:** forked nock, round shaft (6 sides, 1 cm), three swept vanes (a red cock
  feather out to the left, away from the bow, two white), red wraps at each end of the fletching,
  an iron socket and a flat steel broadhead. `weapon-preview --only=arrow` renders it alone.
- **Third person:** `general-bow` back to the bow in the left fist (as before the rework, no carry
  aim); the quiver moved so its arrows show over his right shoulder. Re-baked;
  `frames-f3378113c3.bin` (round 2's right-hand bow carry) is gone.
- **New per-frame checks** (`test/viewModel.test.ts`): the forearm's turn inside `TWIST` (sword
  and bow arms); no piece sliced by the near plane inside 90% of the view (sword and bow); the
  sword fist's roll per 0.1 tick under 12°; at three points in each strike the fist and the
  blade's middle inside 85% of the view; the bow in the left hand, drawn with the right. With
  round 2's code the turn and near-plane checks fail on exactly what Case flagged.

### Round 3b (Dec 14, Case: "It's so close. In the first bow photo it is pointing to the left not center, and the wrist on the sword is just a little too far")
- **Sword wrist:** the sword hand now bends at most 37° toward the back or palm and 43° toward the
  little finger (`SWORD_WRIST`, was the full `WRIST` 49° / 60°), measured from the wrist point
  behind the palm, the same place the test measures. Stroke keys retuned to the new limit: still
  no clipping, edge leading, strike in view, nothing cut by the near plane.
- **Bow at rest:** `BOW_LOW_TURN` turns the low-ready bow so the nocked arrow points straight at
  the middle of the view (it pointed left), bow still upright.

## Left for the PC
- In the browser (preview build): take the general (F), try 1 2 3, swing both combos with the
  sword and the axe, block with each, draw and loose the bow. Does it read right at Neo size?
- 60 fps check with the general out (the fists add about 1,100 triangles per hand).
- Overhead: the general with each weapon in third person.
