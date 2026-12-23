# Milestone 7g: Spike: animals and riders

🖥 PC only · Opus 5.6 high. Notes started at the end of 7d (2026-12-20); the question round happens when 7g starts.

## Goal (from `GAME_DESIGN.md`)
**We make the horse and the deer ourselves** (owner, 2026-12-16: "Maybe make the deer and horse"), in code like the rest of the cast: one four-legged skeleton with adjustable proportions, and walk, trot, gallop, graze, rear and fall motions made in code. **Horse first, shown to the owner before the rest**; then the deer (stag and doe) from the same skeleton, and a rider on the horse. Cow, pig and sheep try the same skeleton; fish and chickens are small and simple.

**Done when:** every animal in the asset viewer with its clips; 100 riders and 100 animals measured against the crowd budget; feet don't slide at any speed. **Owner approves the horse, then the deer**, in the viewer. If the horse isn't good enough after two rounds, fall back to a free CC0 horse (asks before downloading; licence row).

## Start with the short look (`GAME_DESIGN.md`, "Who builds")
At what Duet merged since 7d: **7e** (hills, creeks, bigger trees, ore, the ring of mountains) and **7f** (camp → hall → manor → keep). Loads, no errors, frame time only (owner, 2026-12-16: no full PC review of Duet's work). 7d's numbers to compare against: JS work 2–7 ms, GPU 2–4 ms a frame at 4× CPU slowdown on this PC; the DevTools Chrome window here throttles its frame rate when off screen, so read `stats().workMs`/`gpuMs`, not fps.

## Open questions (for the question round)
1. **How the horse should read** from overhead and close up: a sketch or two of proportions (heavy war horse vs lighter riding horse) before any code.
2. **Rider:** reuse a knight body from the 4b cast on the horse, or a dedicated rider body?
3. **Gaits shown first:** walk and gallop only for the first look, or all six motions?
4. **Fallback threshold:** "two rounds" as planned, or a different limit before trying a CC0 horse?

## Question round (2026-12-21, owner's answers)
1. Horse build: **sturdy courser** (about 1.55 m at the shoulder, deep chest, solid legs, arched neck). Other builds later from the same skeleton's proportions.
2. Rider: **the 4b knight body**, seated astride (from UAL `Sitting_Idle_Loop`, legs spread in code).
3. First look: **idle, walk, gallop**; trot, graze, rear, fall in round two after the shape is OK'd.
4. Fallback: **"Look for CC0 now too"**: search CC0 horses alongside, so the owner compares both in the first look (ask before any download, licence row in `CREDITS.md`).

## Short look at 7e and 7f (2026-12-21, production build, 4× CPU, 1280×800×2)
- Start town (seed 1): work 3.6 ms, GPU 0.43 ms, 74 draws. Bot town after 60 days (193 villagers, 178 buildings, the seat raised to a keep, grade 3): work 5.3 ms, GPU 1.69 ms, 130 draws.
- Console: only a favicon 404. Tests all pass. Inside 7d's range (work 2–7, GPU 2–4): **passes**.

## CC0 comparison horse
- Owner OK'd the Quaternius "Ultimate Animated Animal Pack" (CC0). The pack itself sits in a Google Drive folder, so only its **Horse** was taken, from poly.pizza (same author, CC0 1.0, 1.1 MB GLB): `reference/packs/quaternius-animals/Horse.glb` (gitignored). 50 joints, clips Idle, Idle_2, Idle_Headlow, Walk, Gallop, Gallop_Jump, Eating, Death, attacks, hit reacts. `gltf-transform` isn't installed, so it wasn't validated with it; our own parser reads it cleanly.

## Plan for this session (after the advisor)
- Round one = the code horse beside the CC0 horse, idle, walk, gallop, in the viewer and `asset-shot`; owner picks. **The rider and the 100 + 100 budget run come after the pick** (the rider's pose depends on the back it sits on). No sim change, no save bump: animals enter the sim in 7h, 8b, 9d and 9p.
- Six clip slots per animal (`CLIP` in `crowd.ts`): idle, walk, run = gallop, chop = graze, death = fall, interact = rear; unmade ones are idle for now.
- Each animal clip stores its native ground speed (`clips[].speed`); a foot-slide check measures hoof drift in stance.

## Round one result (2026-12-21)
- Owner: **"the co0 is much better, use that"**. The CC0 horse is the game's `horse` (`ANIMAL_BAKES` in `tools/bake/animals.ts`); the code-built quadruped (`quadruped.ts`, `horseBody.ts`, `loft.ts`) stays only as a fallback, baked with `node tools/bake-animals.ts --code` into `reference/baked-animals/` (gitignored). The goal line "we make the horse and the deer ourselves" is overridden for the horse; the deer follow the same route (the pack's Deer and Stag), see DECISIONS.md.
- Screenshot QA (Sonnet, no code): CC0 reads much better, clean joints; notes: thin legs, stiff tail in the gallop, flat dark mane. Code horse: leg pieces read detached.
- CC0 horse bake: 4400 verts, 2182 tris, 45 bones, 785 frames at 60 fps (147 KB + 828 KB frames). Native speeds: walk 1.06 m/s, gallop 4.61 m/s. The pack has **no trot and no rear** (rear plays the hind kick for now).

## Foot slide (2026-12-21)
- The pack's walk doesn't match itself: in stance the hind hooves travel back 94 cm a cycle (1.41 m/s), the front ones 49 cm (0.92 m/s), so at any one ground speed a pair slides (20 cm drift in the walk, 9 cm in the gallop, hooves 2 cm into the ground).
- The hooves aren't skinned to the leg bones: they hang on the rig's IK control bones (`FF.*` front, `FFB.*` hind, at the root); the leg bones carry Blender's baked IK. Fix (`lockFeet` in `tools/bake/animals.ts`, walk and gallop): each down toe rides a line moving back at the clip's one speed (mean of the legs' stance speeds), centred on where it was, lifted out of the ground; the correction eases over the swing; the control bone moves by it and the leg's last two bones are re-aimed (two-bone IK) so the leg's end follows.
- After: walk 1.09 m/s, worst drift **1.5 cm**, lowest −0.3 cm; gallop 4.56 m/s, drift **1.3 cm**, lowest −0.2 cm. (Since the deer: the lock moves the IK root and stretches a leg that can't reach, at most 10%: both 0.00 cm, leg ends on their hooves; the horse and rider files are rebaked, see "Deer".) `test/animals.test.ts` holds it under 2 cm and above −1 cm (when the source GLB is here). Strips: `milestones/7g-shots/horse-walk.png`, `horse-gallop.png` (ground scrolls at the clip speed).

## Rider (2026-12-21)
- `horse-knight`: the 4b knight seated on the horse, one crowd file (`tools/bake/rider.ts`): the knight's bones ride the horse's `Torso` bone every frame, so a rider is one instance playing the horse's clips. The knight loops UAL `Sitting_Idle_Loop` with the legs turned astride in the bake (`astride` in `QuaterniusBake`: thighs 45° down and 15° out, knees opened 30°); seat 0.3 m forward of the Torso's middle. 4732 tris (horse 2182 + knight 2550), 64 bones, 405 KB + 1.18 MB frames.
- The rider's arms stay in the chair pose (hands low, the sword across the lap) and he doesn't move with the gait beyond the horse's back; reins, a couched lance or a sword raised are for when riders get orders (7h/9d).
- **Round two (owner: "the knight is sitting inside the horse instead of on top of it"):** the seat height was taken from the `Torso` bone's own vertices, which lie ~15 cm under the hide, and the 45° thighs pointed forward into the shoulders; measured, rider parts sat up to 19 cm inside the horse in every gait. Fixed: the seat stands on the measured top of the back where the knight sits (1.47 m, 0.22 m behind the Torso's middle, lifted 6 cm), and the legs hang astride the barrel (thighs 70° down and 32° out, knees opened 30°, lower legs turned 25° back in: `hug`). Now nothing of him is inside but the tabard's back flap (crest cloth) draping over the rump, 11–14 cm in where it's hidden. `test/animals.test.ts` fails if any other rider part goes over 3 cm inside the horse in idle, walk or gallop. In the **fall** his armour goes 24 cm in (he stays seated while the horse rolls): a dismount for that clip comes with riders in the sim. Views: `milestones/7g-shots/rider-*.png`, `horse-knight-*.png`.
- Known: the viewer's size line reads the knight's rest in bind space (8 m tall); only the viewer's cell spacing uses it.

## Crowd budget (2026-12-21, production build, 4× CPU, 1280×800×2, this PC's GPU)
| Shown | JS work ms | GPU ms | Draws |
|---|---|---|---|
| Start town, no extras | 3.32 | 0.54 | 74 |
| + 100 raiders (reference) | 3.59 | 0.67 | 76 |
| + 100 horses | 3.65 | 0.63 | 76 |
| + 100 riders | 3.47 | 0.71 | 76 |
| + 100 horses and 100 riders, in view | 3.67 | 0.76 | 78 |
- 200 mounts add ~0.4 ms JS and ~0.2 ms GPU (1.4 M more triangles with shadows): well inside 7d's range. Horses load only when asked for (`wantBody`, `crowdTest(n, { kind: 'horse' | 'horse-knight' })`) until 7h puts them in the sim. GPU time is this PC's, not the MacBook's. Shot: `milestones/7g-shots/crowd-100-100.jpeg`.

## Deer (2026-12-21)
- Sources: the pack's **Stag** (https://poly.pizza/m/tQdzbZ1Cmw) and **Deer** (https://poly.pizza/m/T6Cs7tmMHJ), Quaternius, CC0 1.0, GLBs from static.poly.pizza into `reference/packs/quaternius-animals/` (gitignored), rows in `CREDITS.md`. Same rig as the horse (`FF.*`/`FFB.*` IK controls under `IKFrontLeg.*`/`IKBackLeg.*`), same clips: **no trot and no rear** here either.
- `ANIMAL_BAKES`: `stag` (withers 1.2 m) and `doe` (1.0 m, the pack's Deer); idle, walk, gallop, graze = Eating, fall = Death, **rear = Attack_Headbutt** (the stag lowers his antlers: a better threat than the kick; `milestones/7g-shots/stag-rear.png`). Top bones as the horse.
- The stag's antlers are a separate unskinned mesh (`Stag_Horns`) parented to `Head`: `GlbAnimal.rigid` bakes such meshes onto their joint (vertices into bind space by IBM⁻¹ · local, full weight); they don't count for facing, centre, withers or hooves. The stag's materials are unnamed (`Material.001` is the hooves) and darker than the doe's: that's the source.
- Two fixes in the shared bake (the horse rebaked too):
  - The deer's nose shares the hoof material; only hoof-material vertices in the bottom quarter of the body count as hooves.
  - The deer's hooves lean on the IK root (`IKBackLeg`, up to a fifth of the weight), which the lock didn't move, so a fifth of each correction was lost (stag walk 4.4 cm drift). The lock now moves the IK root (the control bone rides it). The horse's own drift fell from 1.5/1.3 cm to 0.
  - With the hoof riding its control exactly, the drift reads 0 by construction, so the lock now also measures the leg's end against its goal (`reach`): on 3–12 frames a clip the planted hoof sat past the leg's length and the leg ended up to 2.75 cm short of it (a gap above the hoof; the old lock had the same limit, hidden as drift). Out of reach, the lower leg now aims at the goal and stretches, at most 10% (`STRETCH`); every leg end is within 0.32 cm (the doe's walk hits the cap). `test/animals.test.ts` holds it under 0.5 cm.
- Bake: stag 7435 verts, 3667 tris (antlers 3232 verts), 33 bones, 1141 frames, 247 KB + 882 KB frames; doe 4276 verts, 2096 tris, 41 bones, 761 frames, 143 KB + 731 KB frames. Speeds: stag walk 1.18 m/s, gallop 5.37 m/s (33 frames); doe walk 0.82, gallop 3.94 (33 frames) (gallops after the flicker fix below).
- Slide (`test/animals.test.ts`): walk and gallop, all four animals and the rider: worst drift **0.00 cm**, lowest −0.00 cm, lift while down under 0.8 cm, leg end off its hoof at most **0.32 cm**. Strips: `stag-walk.png`, `stag-gallop.png`, `doe-walk.png`, `doe-gallop.png` (and the horse and rider strips rerendered); four sides: `animal-stag.png`, `animal-doe.png`; viewer: `viewer-stag.jpeg`.
- Both load in the viewer with no console errors (`viewer.html?m=animal:stag&clips=idle,walk,gallop&play=1`, and `animal:doe`). The viewer's size line in gallery mode spans all the rows (7.96 m for three stags): not the animal's size. `crowdTest(n, { kind: 'stag' | 'doe' })` draws them too (`isAnimal` in `unitView.ts`; `milestones/7g-shots/crowd-stags.jpeg`).
- **For the owner:** approve the stag and the doe in the viewer.

## Gallop flicker (2026-12-21, owner: "weird flickering on the run animation for both")
- Two causes, both measured as one-frame jumps (second difference of every vertex):
  1. **Open loops.** The pack's gallops (horse too) don't close: the last key is the pose *before* the first, so wrapping last key → key 0 skipped a whole 1/24 s key in one frame (a hind hoof jumped 34–45 cm, twice a second). The walks and idles close cleanly. `openStep` measures each looping clip's seam both ways and, when open, plays it one key longer, easing the last key into the first. Gallops now: horse 37 frames, stag and doe 33.
  2. **Knee flip in the foot lock.** At the gallop's landing the front leg is nearly straight (knee 0.2 cm off the hip–hoof line); the lock lifts the hoof 2 cm, and the IK took the bend side from that tiny offset, so the knee swung 19 cm the wrong way for a frame. The IK now bends each knee in its rig pole target's plane (`PoleTarget.*`, `PoleTargetBack.*`; fore knees toward it, hind away, side read from the clip).
- After: the worst one-frame jump in each gallop is the same as the untouched source's (a hoof lifting off, mid-clip: 12–16 cm); walk and gallop drift 0.00 cm, leg ends within 0.32 cm. Gallop speeds re-measured: horse 4.18 m/s, stag 5.37, doe 3.94 (the old ones counted the wrap jump). The horse and rider rebaked again.
- Strips rerendered (`*-walk.png`, `*-gallop.png` for horse, stag, doe, horse-knight); both deer's gallops load in the viewer with no console errors. `npm test`, typecheck and `baseline-check` pass.

## Cow and bull (2026-12-21)
- Sources: the pack's **Cow** (https://poly.pizza/m/26zM1outCr) and **Bull** (https://poly.pizza/m/a8PIIYwF7r), Quaternius, CC0 1.0, GLBs from static.poly.pizza into `reference/packs/quaternius-animals/` (gitignored), rows in `CREDITS.md`. Poly.pizza has a second Quaternius cow (5XSc2Fka3F, 796 tris, not animated): not this one.
- Rig: matches `QUATERNIUS_LEGS` exactly. The horns are part of the skinned body (no `rigid` needed); hooves are the named `Hooves` material (296 verts). Same clips as the horse; no trot, no rear.
- `ANIMAL_BAKES`: `cow` (withers 1.2 m) and `bull` (1.4 m), graze = Eating, fall = Death, rear = Attack_Headbutt. Cow 4970 verts, 2450 tris, 37 bones, 787 frames, 166 KB + 682 KB frames; bull 4906 verts, 2418 tris, 36 bones, 787 frames, 163 KB + 664 KB.
- **Three fixes in the shared bake**, found because the lock popped the cattle's fore knees at push-off (walk's worst one-frame jump: cow 6.1 cm against 2.3 in the source, bull 7.3 against 2.7):
  1. **Hovering fore hooves.** The cattle stand with their fore hooves 0.98 cm (cow) and 1.15 cm (bull) above their hind ones, idle and walking. The lock counts a hoof as down under 1 cm and the slide check under 0.8, so both skipped most of the fore stance and "0.00 cm drift" said nothing about it. The bake now tips the whole animal (about half a degree) until both pairs stand on the ground, when they differ by over 0.5 cm (`LEVEL`; the horse, 0.21 cm, and the deer, 0, aren't tipped).
  2. **Sudden lift.** The walks' toes dip 1–2 cm in one frame at push-off; the lock lifted them back just as suddenly. In the walk the lift now eases in over 2 frames (`LIFT_EASE`) and the correction's corners are rounded by one averaging pass; the gallops never popped and get neither.
  3. **Hard stop at full reach.** A straight leg hit the IK's limit and snapped off it; it now straightens softly over the last 1.5% (`SOFT`).
- **The horse, stag, doe and horse-knight files all changed** (fixes 2 and 3; their walks had the same pop). Speeds, triangles and sizes are the same.

| | Walk speed | Walk drift | Walk lowest | Walk jump: source / before / now | Gallop speed | Gallop drift | Gallop jump: source / now |
|---|---|---|---|---|---|---|---|
| cow | 0.60 m/s | 0.50 cm | −0.30 cm | 2.3 / 6.1 / 2.3 cm | 2.61 m/s | 0.00 cm | 7.7 / 7.7 cm |
| bull | 0.71 | 0.82 | −0.35 | 2.7 / 7.3 / 2.7 | 3.07 | 0.00 | 9.0 / 9.0 |
| horse | 1.09 | 1.24 | −0.26 | 3.4 / 5.4 / 3.4 | 4.18 | 0.00 | 12.4 / 12.4 |
| stag | 1.18 | 1.25 | −0.37 | 2.7 / 6.5 / 3.1 | 5.37 | 0.00 | 15.6 / 15.6 |
| doe | 0.82 | 0.49 | −0.17 | 2.3 / 3.4 / 2.3 | 3.94 | 0.00 | 11.7 / 11.7 |

- Leg ends are within 0.04 cm of their hooves everywhere. The walks' drift was 0.00 before; the rounding spends about 1 cm of it at touchdown and push-off to lose the pop (this replaces the walk drift figures in "Foot slide", "Deer" and "Gallop flicker").
- `slide` drops frames where a hoof is over 0.8 cm up, so drift was also measured over each whole stance (`wholeStance`, stances taken from the unlocked clip): walks at worst 1.69 cm (horse; cow 0.99, bull 1.16), gallops 0. The easing lifts a hoof early in the last frames before push-off: cow 0.9 cm, bull 1.1, horse 0.8, stag 1.4, doe 0.7.
- New tests: every animal stands on all four hooves (within 0.5 cm); the lock adds under 0.5 cm to the walk's and gallop's worst one-frame jump (`worstJump`); whole-stance drift under 2 cm and hover under 1.5 cm.
- Pictures in `milestones/7g-shots/`: `cow-`/`bull-` `walk`, `gallop`, `rear`; `animal-cow.png`, `animal-bull.png`; `viewer-cow.jpeg`, `viewer-bull.jpeg`; the other animals' walk and gallop strips rerendered. No gaps at the hooves, horns in place. Both load in the viewer with no console errors.
- The bull's coat is nearly black in the source and reads dark against the viewer's background; lightening it is one colour in the bake if the owner wants it.

## Still to do in 7g
- **Owner approves the cow and the bull** in the viewer (`viewer.html?m=animal:cow&clips=idle,walk,gallop&play=1`, and `animal:bull`).
- **Owner looks at the horse and the rider** in the viewer (`viewer.html?m=animal:horse-knight&clips=idle,walk,gallop&play=1`).
- **Owner approves the stag and the doe** (baked, see "Deer"; their walks changed with "Cow and bull"). Pig, sheep, chicken and fish: built in code (see the handoff below).
- Trot and rear: made in code (see "Trot and rear").

## Read first
- `reference/quaternius/` and `tools/bake/` (how the human cast is baked), `src/render/crowd.ts` (GPU skinning from a bone texture), `src/dev/catalog.ts` (the viewer's list), `game-design` `models.md` section 5.

## Pushed for 7h (2026-12-21, owner: "Push the horse and the cow and all that so the cavalry can use it")
- Branch `m7g-animals`. The five source GLBs (`reference/packs/quaternius-animals/`, CC0, 5 MB) are committed too, so Duet can bake new riders: add a row to `RIDER_BAKES` in `tools/bake/animals.ts` (any cast member on the horse's `Torso` bone), run `node tools/bake-animals.ts --only=<name>`, then add the name to `ANIMALS` (`src/dev/catalog.ts`), `CHARS` and `LAZY` (`src/render/unitView.ts`).
- **7g isn't finished:** the owner has paused the horse clipping and the war-horse armour. In the fall clip the rider goes down with the horse and his armour sinks 24 cm into it (a dismount is needed); the tabard's back flap dips 11-14 cm into the rump, out of sight.

# Finishing 7g (branch `m7g-finish-2`, not merged; the older `m7g-finish` is)

## Handoff: where 7g stands (2026-12-22): built and merged on the owner's word
**In the game's files:** horse (with trot and rear) in 12 coats, stag, doe, cow, bull, pig, sheep and chicken in four colours each, four fish, the lance rider plain and in armour (three outfits each), and the old rider `horse-knight` (7h removes it).
**Passed (2026-12-22):** all 302 tests, typecheck, production build. **Not done, on the owner's word:** the full clipping check of the armoured rider and the pass through the asset viewer ("Lance rider moving" says what was and wasn't checked).

**The owner's answers so far**
- "Also make your own new models, those aren't any good" (2026-12-21), said right after being asked about downloading a pig, sheep and chicken from poly.pizza. So: **no downloads, those three are built in code**, like the fish. Not clear whether it also covers the horse, deer, cow and bull (CC0 pack models): ask before redoing any.
- "Don't worry to much about optimization right now, we have a pass for that at the end."
- 2026-12-21, asked again (redo the horse, deer, cow and bull too? which coats?): **"Keep all"** and **"No second option for those they are fine"**. Read as: all 12 coats go in as they are, and the horse, deer, cow and bull stay; only the pig, sheep and chicken are new.
- 2026-12-21, asked whether to animate the pig, sheep and chicken: **"Animate them as they look yes"**.
- **In the game's files since 2026-12-22:** pig, sheep and chicken, four colours each, with their movements.
- 2026-12-22, asked about the rider and saddle, war armour, trot and rear, and fish: **"They are all ok to animate"**. Nothing is waiting for an answer.

**Left to do:** nothing before the merge. After it, 7h draws the riders ("What 7h does to draw one"); the optimising pass thins the models.

**Crowd on the production build** (Chrome, 4x CPU slowdown, 1280x800x2, this PC's RX 6800 XT, start town from overhead, one run, `crowdTest`; each rider with a horse, coats mixed; the 42 bandits of the camps were there too):

| | Frames a second | Work a frame | GPU | Draws | Crowd triangles |
|---|---|---|---|---|---|
| No riders | 154 | 5.2 ms | 0.46 ms | 87 | 7 K |
| 40 riders | 154 | 6.4 ms | 0.73 ms | 113 | 763 K |
| 40 in armour | 154 | 6.4 ms | 0.76 ms | 113 | 849 K |
| 100 riders | 111 (95% of frames under 13.1 ms, worst 19.5) | 11.6 ms | 0.93 ms | 113 | 1.9 M |

A rider with his horse is about 19,000 triangles and has no light far body yet: first in line for the optimising pass, as a MacBook's graphics chip is far weaker than this one. Picture: `7g-shots/finish/rider-crowd-in-game.jpg`.

Don't touch the two army fixes in `milestones/army-raider-look.md` (low stances, arm guards brushing) until the owner says so.

Every look goes to the owner as pictures on this branch. The owner asked for: pictures of the horse, deer, cow and bull to approve; the horse clipping and war-horse armour **un-paused**; the new lance rider (`tools/people/army/rider.ts`) on a horse with a **saddle and reins**; then a trot and a proper rear; then pig, sheep, chickens and fish. Ask before any download. "Not clipping is a primary priority." Looks before animation.

## Short check of the art redo (PR 19)
Production builds of `6d05c54` (before) and `ca0582f` (after), same Chrome, 4× CPU, 1280×800×2, seed 1, this PC's GPU:

| | JS work ms, before → after | GPU ms, before → after | Draws |
|---|---|---|---|
| Start town | 3.8 → **4.6** | 0.42 → 0.52 | 74 → 87 |
| Bot town, 60 days (192 villagers, 178 buildings) | 6.7–7.3 → **12.6–13.1** | 0.97–1.13 → 0.95–1.06 | 130 → 172 |
| 40 v 40 fight | 5.6 → **10.5** | 1.45 → 2.04 | 119 → 170 |
| Load to the first frames | 14.3 s → **20.3 s** | | files 29 → 96, 7.4 → 19.9 MB |

- Bot town right by the keep at street level: 13.7 ms. All of it is still under 16.7 ms (60 fps), but busy scenes take about twice the JS time. **Owner, same day: "Don't worry to much about optimization right now, we have a pass for that at the end"**: these are the numbers for Milestone 13.
- One run each; the load is from a local server, so it is CPU time, not download time. The fight is counted over its first 241 frames after contact.
- Console: only the favicon 404. Tests and typecheck pass. Nothing looks broken. Shots: `7g-shots/finish/check-*.jpeg`. (`check-fight` taken again up close, panels hidden, from this branch's build at `89d7920`; all 247 tests and the typecheck passed on a clean copy of it.)

## The five animals (approved 2026-12-21: "they are fine")
`node tools/animal-shots.ts look|strip|herd` draws them in the game's light without a browser. In `7g-shots/finish/`: `<animal>-look.png` (three views), `-walk.png` and `-gallop.png` (8 frames each) for horse, stag, doe, cow and bull; `herd-game-look.png` in the pixel look from overhead. Nothing about the five animals was changed.

## Pig, sheep and chicken as stills (2026-12-21, branch `m7g-finish-2`, approved: "Animate them as they look yes")
- Pictures in `7g-shots/finish/`: `farm-pig.png`, `farm-sheep.png`, `farm-ram.png`, `farm-chicken.png`, `farm-cock.png` (three-quarter, side, face, from behind), `farm-<animal>-colours.png` (four each), `farm-game-look.png` (all of them by a cow in the pixel look). `node tools/animal-shots.ts farm pig|sheep|chicken|game`.
- Built in code, no download. `tools/bake/sculpt.ts`: soft volumes blended into one skin, meshed on one half, thinned to flat facets (more kept at the face) and mirrored. `tools/bake/farm.ts`: the three animals; eyes, ears, feet, horns, comb and feathers are closed pieces rooted in the skin; markings cut with the coats' `lay`.
- Colours: pig pink, rusty, saddleback, spotted; sheep white, black-faced, brown, and a horned ram; hens brown, white, speckled, and a cock with a sickle tail and spurs.
- Pig and sheep stand on `quadruped.ts`'s 33 bones, so its gaits can drive them. Tried privately at idle, four moments of a walk and head to the ground: skins and wool hold, no leg out of reach. The chicken has 14 bones of its own (`FOWL_BONES`).
- `node tools/farm-check.ts [pig|sheep|chicken] [colour]`: PASS for all 12: every piece closed and rooted, no piece through another, none dipping back into the skin past its root, no leg through the wool, eyes showing, feet on the ground. At rest only. `test/farm.test.ts` runs one of each shape.
- Triangles: pig 9,400 to 12,700, sheep 14,400 to 15,700, chicken 18,300 to 19,600: for the optimising pass, or before 9 puts a flock in the game.

## Pig and sheep moving (2026-12-21, in the game's files, all eight colours)
- Strips in `7g-shots/finish/`: `farm-pig-idle|walk|trot|run|root|fall.png`, `farm-sheep-idle|walk|trot|run|graze|fall.png`, `farm-ram-graze.png`. Draw one: `node tools/farm-motion.ts strip pig pink walk out.png --n=6`.
- `tools/bake/farmMoves.ts`: hooves first, legs solved onto them, starting from the approved still. Pig: walk 0.8 m/s, trot 1.8, run 3.5; it roots with short shoves of the snout. Sheep: 0.75, 1.8, 3.6; it grazes with its neck stretched and one fore hoof back. Both fall onto their right side and lie still. No rear (that slot shows the idle).
- `node tools/farm-motion.ts check pig|sheep [colour] [--clips=] [--every=]` holds each frame against the still: new crossings, parts coming out of or sinking into their skin, parts poking through again, sliding or floating feet, jumps at the loop. **PASS on every frame** for the pig and the ram (the ram has the most to hit; the others share its shape less the horns, checked every 8th frame on the white one). Broken on purpose to test it: a displaced head, a turned ear and a drifting hoof are all caught. About 0.4 s a frame: run clips side by side.
- What had to change in the bodies: each foot's own bone carries the skin in its claws; ears, claws, tail and bristles take the skin's weights at their roots; bare skin inside the fleece goes with the wool; finer facets along the pig's nape.
- Bake: `node tools/bake-animals.ts --only=pig` (or `sheep`). Pig files 644 to 776 KB, sheep 1.1 to 1.3 MB, plus three frames files of about 545 KB: for the optimising pass.

## Chicken moving (2026-12-22, in the game's files, all four colours)
- Strips in `7g-shots/finish/`: `farm-hen-idle|walk|run|peck|flap|fall.png`, `farm-cock-walk|flap.png`.
- `tools/bake/fowlMoves.ts`: walk 0.38 m/s, the head held still over the ground and then thrust forward once a step; run 1.4 m/s; pecking, with the beak's tip on the ground; a flap (in the rear's slot): wings opened down and out, three beats, folded again; the fall, onto its side. The trot's slot shows the idle. The cock is a shape of his own with his own frames file; the white and speckled hens use the brown hen's.
- `node tools/farm-motion.ts check chicken`: **PASS on every frame** of every movement for the brown hen and the cock; the white and speckled hens (the same shape) on every 24th. New in the check for wings: an opened wing must stay joined to the body and may not sink further into it than when folded. Broken on purpose: a wing pushed in, a wing pulled off and a shifted head are all caught.
- **What the check lets by on purpose:** feathers lie on each other, so neck feathers, wing feathers and the ear lobes may shuffle up to 10 mm along each other and their own skin; the shank may go 16 mm deeper into the thigh where the leg folds; and an opened wing's root may cross the body's skin.
- What had to change in the body: the wing's share of the skin fades into the neck over a longer stretch; each neck feather goes with the skin right under it; the lowest two rows of neck feathers arch a little more. The game's crowd shader uses two bones a corner, so body, neck and thigh are shared out between neighbours only.
- Bake: `node tools/bake-animals.ts --only=chicken`: 1.6 to 1.7 MB a body and two frames files of 235 KB. The heaviest farm animal by far for its size: first in line for the optimising pass.

## Lance rider moving, plain and in armour (2026-12-22, in the game's files)
- Six bodies: `lancer`, `lancer-b`, `lancer-c` and, with the horse armoured, `lancer-war`, `-war-b`, `-war-c`. Each holds the man, lance, shield, saddle, bridle, reins and armour, **not the horse**. `src/data/riders.ts` has the names and clip numbers.
- **What 7h does to draw one:** draw a horse body of any coat (`horseBody(coatFor(r))`) and the rider's body at the same place, facing and size 1, playing the same movement **from the same start at the same rate**. The rider's clip is `riderClip(slot, low)`: slots 0 to 6 are the horse's own (idle, walk, gallop, graze, fall, rear, trot) with the lance up, 7 to 13 the same with it lowered. Load both with `wantBody`. A ridden horse doesn't graze (that slot is his idle). `crowdTest(n, { kind: 'lancer' })` in `src/main.ts` shows it done.
- **The fall:** both play it once and hold the last frame. He is thrown clear to the horse's left, the lance topples to its right, reins and stirrups drop. His runs 100 frames, the horse's 60.
- The old `horse-knight` stays until 7h draws the new riders; 7h should then delete it (`RIDER_BAKES`, `CHARS`, `ANIMALS`, its test).
- `ridden.ts` poses him in every frame (back, arms, pennon, reins as ropes solved frame after frame), `thrown.ts` is the fall. Pictures, `tack-check` and `tools/bake-riders.ts` all read the same frames. One set of frames is solved for the first outfit and shared by the three.
- Bake: `node tools/bake-riders.ts --only=plain` and `--only=war` side by side (about a minute); again after any change to `horse.bin`. Strips: `node tools/rider-strips.ts [--war]`; `7g-shots/finish/rider-<movement>[-low].png` and `war-…`.
- **Changed from the approved still:** lance and shield are held about 4 cm further out. In the still the lance's shaft crossed his skirt and leg by 58 mm.
- Owner, 2026-12-22: "Don't worry about it if there are a few very small overlaps or clipping, this game is majority played from above".
- **Clipping, plain:** idle, walk, trot and rear pass on every frame, both carries; at a gallop the hide touches the cheek straps by 2 mm. The fall passed on every frame but 3 or 4 around frame 14 (reins under the chest); after that fix frames 10 to 19 were checked again and pass, the rest of the fall was not checked again.
- **The fall with the lance lowered** was smoothed last (its tip jerked 0.6 m a frame; now 0.17 m at most) and frames 0 to 39 checked again without armour: the lance's butt passes through his right upper arm and bracer for one frame (5). Left as it is.
- **Clipping, in armour: sampled only** (every 13th frame of walk, trot, rear and fall, lance up). Walk passes. Left as they are: trot and rear, mail lining against trapper 8 mm; rear, face plate against brow band 11 mm; in the fall the lying horse's neck mail tucks up to 21 mm under the chest cloth. In that sample the reins also crossed the chest at frame 13; the fix above covers it but wasn't checked in armour. The full check was stopped, so idle, gallop, the lowered lance and the other two outfits weren't checked.
- The owner, 2026-12-22: "Don't worry about it if there are a few very small overlaps or clipping, this game is majority played from above", then "Don't worry about the clipping check or the viewer check as I'm away from my pc rn".
- **Not looked at in the asset viewer** (same message): the riders are listed there with a horse under them (`rider:lancer`), but nobody has opened them.
- Lying on its side the horse itself sinks 21 to 58 mm into the ground (its own clip), and its bridle and saddle up to 35 mm with it.

## Lance rider, saddle and reins (look approved 2026-12-22)
- Pictures: `7g-shots/finish/rider-whole.png`, `rider-close.png`, `rider-kits.png` (`node tools/rider-shots.ts`).
- `tack.ts` builds what the horse wears on the baked horse at rest: cloth and frame in the crest's two colours, two girths, breast strap, crupper with a padded loop under the tail, hip straps, bridle, curb bit, stirrups fitted to his boots. About 6,200 triangles with the bosses (the optimising pass can thin it). The horse's file isn't touched.
- Soft tack hangs on the two bones that keep it closest to where the hide goes, over the idle, walk, gallop, fall and rear (`follow`), then lifts itself until it clears the moving hide (`clear`). The saddle, cantle, stirrups and rider are rigid on `Torso`; the bit on `Head`.
- `rein.ts`: each rein is a rope of one length per movement (just enough for the furthest the head goes), solved every frame so it lies on neck and mane. In the game it will need a few bones per rein.
- The head is modelled 13 mm to the horse's left: the bridle is built about x = 0.013.
- `SEAT` in `rider.ts` was solved again on the solid saddle: up 0.161, ahead -0.012, thigh (0.75, -0.37, 0.8), calf (-0.105, -1, -0.294).
- `node tools/tack-check.ts`: PASS on every frame of walk and gallop (both lance carries), every 8th of idle, and every 5th of walk and gallop for the other two outfits. **The fall isn't solved:** the reins cross the neck and shield, so the rider should come off or drop them.

## War horse armour (look approved 2026-12-22)
- Pictures: `7g-shots/finish/war-whole.png`, `war-close.png`, `war-kits.png` (`node tools/rider-shots.ts --only=war`).
- `barding.ts`: a steel face plate with a ridge, brass rim and the crest's boss; mail on the neck over the mane; a cloth trapper in two halves in the crest's colours, ending above elbow and stifle so the legs swing free. It goes over the saddle and bridle (`mounted(..., war = true)`); the hip straps are left out. About 8,400 triangles with the tack.
- Cloth hung point by point creased where the hide under it changes bones. Now each rear half hangs on one pair of bones (`drape`), and the chest cloth and mail follow a smoothed movement (`soft`); the breast strap rides on the same skin as the cloth under it. Medals, studs and buckles are rigid.
- The plain saddle cloth uses `drape` behind the saddle too and is 4 cm shorter, so its diamonds no longer bend in the walk. The rider pictures were drawn again.
- `node tools/tack-check.ts`, with `--war` and without: PASS on every frame of walk and gallop, lance up and low, and every 8th of idle; the other two outfits in armour on every 6th of walk and gallop. The check now also tests mail and trapper against saddle and cloth, and the plate against the bridle. **The fall and the rear are not checked in armour.**

## Trot and rear (2026-12-21, on the bare horse, baked; approved 2026-12-22)
- Strips: `7g-shots/finish/horse-trot.png` (8 frames), `horse-rear.png` (12). Made in code in `tools/bake/horseMoves.ts` on the pack's rig; the rear replaces the hind kick. The trot is a seventh clip at the end of the list; the other animals' point at idle.
- **Trot:** 39 frames, 2.19 m/s (between the walk's 1.09 and the gallop's 4.18). Diagonal pairs, 36% of the stride each, off the ground between them, two bobs a stride. Planted hooves drift 0.16 cm, nothing under the ground, worst one-frame jump 5.2 cm (walk 3.4, gallop 12.4). The front leg's settings came from a search for the least knee snap and stretch.
- **Rear:** 156 frames (2.6 s): gathers on its haunches, up to 49 degrees, strikes with each fore hoof in turn, lands and takes it; starts and ends standing. Hind hooves don't move at all, nothing under the ground, worst jump 5.6 cm. A fore hoof leaves the ground when the leg can no longer reach it.
- Saddle, reins, rider and armour in these two (`tack-check`, 2026-12-21, stills not approved yet): **trot passes** on every frame; in armour the mail's lining crosses the trapper's right front by up to 10 mm. **The rear fails**: the head comes back and the reins go through neck, mail, trapper and breast strap; mail and hide also touch by 5 to 9 mm, and the face plate's edge the brow band by 14 mm. To fix when the rider is baked.
- Tests: pairs never overlap, air time, jumps, hind hooves fixed in the rear, nothing under the ground.

## Horse coats (owner, 2026-12-21: "Is it too much to do horse variations? Not necissarly in size but in color and pattern?")
- **All twelve are in the game's files since 2026-12-21** ("Keep all"): `horse.bin` is the bay, the others `horse-<coat>.bin`, all on the horse's one frames file, loaded only when asked for. `src/data/horseCoats.ts`: the list, `horseBody(coat)` and `coatFor(r)`, which picks a coat from a horse's own steady random number (plain ones common). 7h draws them. `node tools/bake-animals.ts --only=horse` bakes them; 2.8 MB for the eleven.
- Answer: no. Twelve to pick from: `7g-shots/finish/coats-left.png`, `coats-right.png`, `coats-faces.png` (`node tools/animal-shots.ts coats`). In order, left to right, top to bottom: `bay` (today's), `dark-bay`, `chestnut`, `palomino` / `dun`, `black`, `grey` (dappled), `white` / `blue-roan`, `bay-pinto`, `black-pinto`, `spotted`.
- `tools/bake/coats.ts`: a coat is colours for the source's parts plus markings, each a field over the standing horse. The mesh is cut along a marking's edge, so outlines are clean. Bones, frames and movements are the horse's own.
- Every part is cut, not only the marked one, or the seams open. A new corner that would lean on three or four bones takes the pair that keeps it closest over all the movements (`twoBones`); before that the grey's belly rippled at a gallop (area 2% up, now 0.6%).
- Triangles: plain coats 2,200 to 4,400, pintos and spotted 8,600 to 9,900, grey 12,900 (bay 2,182). For the optimising pass: a far body can use the plain coat's mesh.
- Test: every coat, standing and at one gallop frame, has no open edges and the horse's area within 1%.

## Fish moving (2026-12-22, in the game's files, all four)
- Strips in `7g-shots/finish/`: `fish-<trout|salmon|pike|perch>-hold|swim|dart|leap|flop.png` (`node tools/animal-shots.ts swim [fish]`).
- **Which slot holds what:** `idle` = holding in the current, `walk` = swimming, `gallop` = darting, `rear` = the leap, `fall` = the flop when caught; `graze` and `trot` show the hold. Bodies: `fish-trout`, `fish-salmon`, `fish-pike`, `fish-perch` (`src/data/fish.ts`).
- `tools/bake/fishMoves.ts`: a wave runs down the spine and grows towards the tail; the speeds come from that wave (swim and dart, m/s: trout 0.62 and 1.30, salmon 0.84 and 1.87, pike 0.82 and 2.35, perch 0.53 and 1.12).
- **For 9d:** in the water a fish's middle is at the origin, so place it at its depth. The leap goes 0.55 m up (trout), 1.05 (salmon), 0.5 (pike), 0.32 (perch) over where it swam, after dipping a little; it stays in place, so move it forward at 2.1, 2.8, 2.0 and 1.6 m/s for its nose to follow its path. The flop lies on the ground at y = 0 and starts and ends lying still, so it can be held or looped.
- The belly fins got bones of their own (ten in all), the paired fins' roots reach a little deeper into the body, and the inside of the mouth is a paler red, because it now opens.
- `node tools/farm-motion.ts check fish [trout]`: **PASS on every frame** of every movement, all four. A fin's blade may lift off the flank it lies against; its root may not leave the body. Broken on purpose: a fin pulled out, a fin pushed in and a shifted jaw are all caught. `test/fish.test.ts` also holds the skin closed (no slit over 0.3 mm) and its area within 3%.
- 0.4 to 1.2 MB a body, plus a frames file of 130 to 200 KB each. `node tools/bake-animals.ts --only=fish`.

## Fish (look approved 2026-12-22)
- Pictures: `7g-shots/finish/fish-look.png` (each from the side, from ahead, the head) and `fish-game-look.png` (four of each from overhead in the pixel look, over a plain river bed, no water drawn): `node tools/animal-shots.ts fish`. Built in code, no download.
- `tools/bake/fish.ts`: brown trout 0.42 m, salmon 0.72, pike 0.86, perch 0.30 (snout to the root of the tail). One body plan from tables of height and width; gill cover, a jaw of its own rooted in the throat, rayed fins as thin wedges, eyes; markings cut with the coats' `lay`.
- Checked: no fin crosses another, every fin, the eyes and the jaw are joined to the body.
- Triangles: trout 26,000, pike 34,000, salmon 12,000, perch 7,500, nearly all from the cut spots. Far too many for the game: the optimising pass (or 9d, before fish go in the river) must thin them.
