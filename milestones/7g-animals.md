# Milestone 7g: Spike: animals and riders

🖥 PC only · Opus 5.5 high. Notes started at the end of 7d (2026-12-20); the question round happens when 7g starts.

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
- Round one = the code horse beside the CC0 horse, idle, walk, gallop, in the viewer and `asset-shot`; owner picks. **The rider and the 100 + 100 budget run come after the pick** (the rider's pose depends on the back it sits on). No sim change, no save bump: animals enter the sim in 7h, 8b and 9d.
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
- **Owner approves the stag and the doe** (baked, see "Deer"; their walks changed with "Cow and bull"). Pig, sheep, chicken and fish aren't in what was found: ask before any other download, or build in code.
- Open: the pack has no trot and no rear (rear = the hind kick); trot could be the walk played fast or a lock-fed blend.

## Read first
- `reference/quaternius/` and `tools/bake/` (how the human cast is baked), `src/render/crowd.ts` (GPU skinning from a bone texture), `src/dev/catalog.ts` (the viewer's list), `game-design` `models.md` section 5.

## Pushed for 7h (2026-12-21, owner: "Push the horse and the cow and all that so the cavalry can use it")
- Branch `m7g-animals`. The five source GLBs (`reference/packs/quaternius-animals/`, CC0, 5 MB) are committed too, so Duet can bake new riders: add a row to `RIDER_BAKES` in `tools/bake/animals.ts` (any cast member on the horse's `Torso` bone), run `node tools/bake-animals.ts --only=<name>`, then add the name to `ANIMALS` (`src/dev/catalog.ts`), `CHARS` and `LAZY` (`src/render/unitView.ts`).
- **7g isn't finished:** the owner has paused the horse clipping and the war-horse armour. In the fall clip the rider goes down with the horse and his armour sinks 24 cm into it (a dismount is needed); the tabard's back flap dips 11-14 cm into the rump, out of sight.
