# 13b: more optimization

Branch `m13b-optimization`, from `main` at f5b8aeb. **Status: built 2026-12-27 (both parts), PR open, playtest to come. Two hitches are still over 50 ms: "Part 2" below.**

## The owner's answers (2026-12-27)
- **No MacBook Neo yet:** measure on this PC with the CPU slowed 4x; the real Neo stays on the playtest list.
- **Moving shadows every other frame:** "Do it in things that won't show, so maybe not slow runners, and only on low". Built as: Low only, never for runners or anything else where it could be seen. Medium and High redraw moving shadows every frame. Later the same day: "Not never for runners, just I don't like the flickering". **Not built: it saved next to nothing** ("Part 2").
- **Far people:** yes, those far from the camera may update their steps every other frame. Near ones, and everyone close to the general, stay as they are.
- **At the end:** push the branch and open a PR with before and after numbers. The owner merges. No deploy.

Asked for by the owner on 2026-12-24, at the end of 13: "make note of what you tried and what still could be done in a new milestone to optimize further later on". Scheduled 2026-12-27: after 22, with numbers from a real MacBook Neo if there is one by then, else the slowed-down PC. Results and causes of 13 are in `13-optimization.md`.

## Part 1: built (2026-12-27)
Town: `town45.json` grown anew (day 45, 90 raiders, 40 buildings). 4x slower CPU, 1280x800 at pixel ratio 2, Medium, same tool on both builds.

| | Before | Now |
|---|---|---|
| Drawing one still frame: from above / general's view | 4.96 / 5.92 ms | 4.70 / 5.52 ms |
| Draw calls: from above / general's view | 289 / 398 | 233 / 342 |
| Triangles in the siege | 2.93M | 2.48M |
| Laying a road, worst frame | 78 to 87 | 46 to 56 |
| Placing a house, worst frame | 104 to 112 | 78 to 81 |
| Average frame in play: siege / pan / general's view | 11.6 / 14.0 / 14.8 | 11.9 / 14.6 / 15.1: **no change** (within noise, and frames snap to the screen's 6 ms steps) |

- **Draw calls are cheaper than 13 thought:** 56 fewer saved about 0.3 ms of a 12 to 15 ms frame. So batching people or buildings (item 1 below) would save only about as much again: **not worth it for the CPU.** All drawing together is about 5 ms; the rest is people, the sim and everything else.
- **Kept shadows** (`src/render/stillShadows.ts`): still things are drawn into a map of their own, copied each frame, and only what moves is drawn on top. About 1 frame in 18 draws the kept map anew. The sun moves in steps of 0.005 rad, the shadow box in steps of 4 m. Flags' and hung signs' shadows move about five times a second instead of every frame.
- **Shaders set up while loading, not in play:** banner bearers' (`warmCrowds` in `crowd.ts`) and damaged buildings' (the first empty mesh of each material, `visit` and `unwarm` in `lean.ts`). Each was a frame of 50 to 230 ms the first time.
- **Placing and clearing:** only the plants on the new plot go (`clearTiles` in `forest.ts`); the ground, roads, town and banks each follow in a frame of their own (`setTown` in `scene.ts`, `held` and `bank` in `townView.ts`). `nearestWater` (`ears.ts`) and `roadField` (`pathView.ts`) do less work.
- **Tried and taken out:** working out only the changed tiles in `walkBase` (`field.ts`): 13 ms before and after.

### Tools
- `node tools/bench.mjs [siege,pan,eyes,wall,edits,season,raze,quality]` against `npm run preview` (`town45.json` in `dist/`); `--profile` lists the longest frames and what each did (build with `npx vite build --minify false --outDir <dir>` for names, serve with `npx vite preview --outDir <dir> --port 4182`), `--draw` times one still frame (steady: use it for drawing changes), `--calls` counts draw calls by mesh.
- An untouched build of `main` (f5b8aeb) and the grown towns: `C:/Users/Casec/AppData/Local/Temp/claude/s/100767222463/scratchpad/` (`base/`, `town45.json`, `town36.json`). If gone, grow them with `tick-times --grow=<file> --day=45`.

Checked: `npm test`, typecheck and build pass, nothing under `src/sim/` changed, and old and new pictures (8:00, 13:00, through the general's eyes) look the same. Not checked: a real Neo, a zoom or a sunset watched live, Low and High.

## Part 2: built (2026-12-27)
Same town and settings as part 1. "Before" is `main` (f5b8aeb), "now" is parts 1 and 2 together, two runs each on 2026-12-27. **Work** is the time spent in the game's own frame code: it is steadier than frame times, which snap to the screen's 6 ms steps.

| 4x slower CPU, Medium | Before | Now |
|---|---|---|
| Siege: average frame / work | 11.9, 11.8 / 11.1, 11.0 ms | 10.3, 10.4 / 9.4, 9.5 ms |
| Pan: average frame / work | 14.9, 14.4 / 13.0, 12.5 | 12.1, 12.3 / 10.6, 10.7 |
| General's view: average frame / work | 15.1, 14.9 / 14.1, 13.9 | 13.5, 13.8 / 12.6, 12.9 |
| Frames over 16.7 ms: siege / pan / general's view | 4% / 24% / 28% | 2% / 12% / 17% |
| Worst frame of a pan | 117, 137 | 33, 33 |
| Worst frame in the siege / general's view | 46, 46 / 65, 65 | 46, 46 / 58, 65: **no change** |
| Changing to High / Low for the first time, worst frame | 3480 / 2733 | 182 / 176 (137 to 143 in an earlier run) |
| Season turn, worst frame | 195 | 72 (81 to 87 in earlier runs) |
| Laying a road, worst frame | 78, 78 | 46, 46 |
| Placing a house, worst frame | 98, 91 | 65, 59 |
| Finishing / pulling one down, worst frame | 46, 39 / 39, 46 | 32, 53 / 33, 33: finishing **no clear change** |

**"Done when" is not fully met:** on average the town is under budget, but 12 to 17% of frames in a pan and in the general's view still take over 16.7 ms, and placing a house (59 to 65) and the season turn (72 to 87) are still over 50 ms in one frame.

What did it:
- **People** (`motion.ts`, `unitView.ts`): raiders in camps not found yet were worked out in full although nobody sees them (125 of 215 in this town): now skipped (`unseen`). Far people take their steps every other frame (`mayWait`, `WAIT`): 50 m or more from the camera, 30 m from the general, and only when the slip is under a pixel. Riders, engine crews, carriers and the watch never wait.
- **One walk through the scene** (`placeScene` in `lean.ts`) skips empty meshes, works out positions only for what moved, and hands three.js only what is drawn. From 10% of a frame to under 6%.
- **The start of a pan:** not the music. Chrome set up its painting of the round stock marks the first time one showed; one is now painted unseen while loading (`stockTags.ts`).
- **Graphics levels** (`readyLevel.ts`): the new level's shaders are made a few at a time while the town goes on with the old ones, then it switches. The change comes a moment after the click.
- **The season turn** (`createTurn` in `ahead.ts`, `growOn` in `ground.ts`): land, grass, edge and woods each in frames of their own.

Tried or looked at, and left out:
- **Placing a house in the sim** (about 50 ms of that frame): nothing changed. The time is spread over `walkBase`, `carryOver`, `buildFlow`, `missingPiece` and the raiders' map, none over 2 ms at full speed. Rehearsing it at load would only move the cost to loading.
- **Moving shadows every other frame on Low:** a test build that skipped all of them, runners too, saved 0.1 to 0.6 ms of about 8.4, close to the noise. Not worth a risk of flicker. The owner, 2026-12-27: "Not never for runners, just I don't like the flickering".
- **Sorting by material:** already as few switches as there are materials.
- **Simpler far buildings, more frustum culling, mesh quantization:** not built. Part 1 showed draw calls are cheap for the CPU, so they would mostly help the graphics chip, which only a real Neo can show.

Left over: about 3 shaders are still made at the first change of level (the 137 to 182 ms); the woods are 46 ms of the season's worst frame.

Checked: `npm test`, typecheck, build; old and new pictures at 8:00, 13:00 and through the general's eyes look the same; `src/sim/` is unchanged, so the hashes are too. Not checked: a real Neo, Firefox, far people or the season's turn watched live by a person.

**Owner's playtest:** look at people in the distance (any stutter?), watch a season turn, and change the graphics level in play. Report anything that jumps or flickers.

## Where a frame's time went in 13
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

Changes the look, so **ask the owner first, except what they OK'd on 2026-12-27 (see "Owner's additions")** (their rule in 13: far things may be simpler, ask before anything nearer or before cutting effects, shadows or grass):
7. Shadows drawn every other frame, or only near things casting them. This would save the most for the least work.
8. Simpler far buildings and props.

From 19 (2026-12-27): **ten buildings taken down in one frame take about 65 ms** (one alone 45 to 52), the same before 19. About half is the sim's ways for deer and villagers (`tileField`, `walkBase` in one tick, `stepDeer`), the rest `layout` and `banksGeometry` in `townView.ts`. `tools/falling-bench.js` measures it.

## Before starting
- Get real numbers from a MacBook Neo: the graphics chip's share has only ever been estimated. If the Neo holds 60 already, most of this isn't worth doing.
- Measure with `tools/frame-bench.js` and nothing else running the game: another open page added about a third to every number in 13.
- `town45.json` and `town36.json` were in a temporary folder. If they are gone, grow them again with `tick-times --grow`, and take new before numbers.

## Done when
A siege and the general's view hold 60 fps on a real Neo, no single frame is over 50 ms when a house is placed, a pan starts or the season turns, and the same-seed hashes are unchanged.

## Owner's additions
- **Be aggressive** (owner, 2026-12-25: "have the optimization pass be aggressive and optimize how ever it can"). **Look changes the owner has OK'd (2026-12-27):** shadows of still things kept and reused (they may move in tiny steps with the sun), shadows only near the camera, simpler far buildings and props. So items 7 and 8 and the light baking below need no more asking, except shadows drawn every other frame. Anything else that shows still goes to the owner first.

A list the owner found on Instagram (checked against the code on 2026-12-27, nothing measured):
- **Frustum culling** (not drawing what is out of view): partly done. three.js does it by default and 13 split land and woods into squares, but many meshes set `frustumCulled = false` (props, doors, fires, fish, crowds, grass). Check which of those draw when nothing of theirs is in view, and split them into squares with bounding spheres. Likely a modest gain.
- **Light baking** (working out light ahead of time): full lightmaps don't fit, since the sun moves, seasons and weather change and the town is built in play. The useful form is keeping the shadows of things that stand still and redrawing only what moves. Shadows are a third or more of the draw calls. The owner OK'd it on 2026-12-27.
- **Mesh quantization** (storing model points in fewer bytes): saves memory and download size, probably little frame time, since draw calls are the main cost. Do it last, and measure memory and load time before and after.
