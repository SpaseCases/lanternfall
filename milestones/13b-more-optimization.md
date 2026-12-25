# 13b: more optimization (later)

Asked for by the owner on 2026-12-24, at the end of 13: "make note of what you tried and what still could be done in a new milestone to optimize further later on". Not scheduled: best after 14, once there are numbers from a real MacBook Neo. Results and causes of 13 are in `13-optimization.md`.

## Where a frame's time goes now
Great Siege (`town45.json`), 4x slower CPU, from a profile taken in 13. Shares of the game's own time in a frame:
- Drawing (three.js handing work to the graphics card): about 63%. 360 draw calls from above, 440 to 480 in the general's view; a third or more of them only for shadows.
- Placing and moving people (`unitView.ts` `update`, `motion.ts` `place`): about 21%.
- The sim: about 11%. Everything else on the town: about 5%.

So the average only drops much further with fewer draw calls. The sim is not the place to look.

## Tried in 13
Worked, and kept:
- Sim: path layers, shorter searches, villager paths kept where the ground didn't change (hashes the same).
- Drawing only what is needed: empty meshes skipped, only changed buffers sent, body materials shared, land and woods in squares, things out of view culled, the general's hands in a scene of their own.
- Patching instead of redoing: trees, banks, the ground under buildings and roads.
- Doing work early: the next season's ground, siege engine models, the shaders for the general's view.
- Spreading what follows a change over frames, **with quiet frames between**. Heavy frames side by side still showed as one long one.

Made no difference that could be measured:
- Less garbage each frame (villagers' looks kept, no functions made in `near`). It is about 0.5 MB a frame, spread over dozens of places. Memory clean-ups in the wall trace were 2 to 3 ms each, so they are not what makes the long frames.

## Could still be done
No look change (do these first):
1. **Fewer draw calls:** put models that share a material into one batch (three.js `BatchedMesh`), starting with buildings, yard props and their shadows. Biggest likely gain, biggest job. Measure one kind first.
2. **Placing a house (94 to 106 ms):** `layoutValley` in `forest.ts` lays every tree out again when a plot is cleared, and `banksGeometry` is built in the same frame. Clear only that plot's trees, as `patchTrees` does for felled ones.
3. **The season turn (459 ms):** what is left is mostly not traced. Known parts are the woods laid out again, all the grass round the camera and the hills' edge (`matchEdge`). Do each in its own frame.
4. **Changing graphics level (145 to 357 ms):** not traced. Probably shaders and the shadow map set up again; get the next level ready before switching.
5. **The first second of a pan (50 to 70 ms):** work out grass cells ahead in the direction of travel. The battle music's unpacking (about 30 ms) lands there too.
6. **People far away:** work out their footing and way round trees every other frame. Check it can't be seen.

Changes the look, so **ask the owner first** (their rule in 13: far things may be simpler, ask before anything nearer or before cutting effects, shadows or grass):
7. Shadows drawn every other frame, or only near things casting them. This would save the most for the least work.
8. Simpler far buildings and props.

## Before starting
- Get real numbers from a MacBook Neo: the graphics chip's share has only ever been estimated. If the Neo holds 60 already, most of this isn't worth doing.
- Measure with `tools/frame-bench.js` and nothing else running the game: another open page added about a third to every number in 13.
- `town45.json` and `town36.json` were in a temporary folder. If they are gone, grow them again with `tick-times --grow`, and take new before numbers.

## Done when
A siege and the general's view hold 60 fps on a real Neo, no single frame is over 50 ms when a house is placed, a pan starts or the season turns, and the same-seed hashes are unchanged.
