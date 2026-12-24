# Milestone 7b: The viewers, and the shield (🖥 PC only)

Planned 2026-12-16. Opus 5.5 high. Goal and done-when: `GAME_DESIGN.md` row 7b. 6e is merged. Runs beside Duet's 7c (placing and walls), so don't touch `src/sim/`, `src/game/buildTool.ts`, `src/render/scene.ts`, `src/render/townView.ts` or `src/render/city/`, beyond the one export in `townProps.ts`.

Fleshed out 2026-12-19 from a read of the code (nothing built or run yet). **Three sessions: A, B, C below.** Each ends green and committed, so stopping between them is safe.

## Goal
One dev page, apart from the game, where any model can be looked at and any held thing can be tuned by hand. Then use it to fix how the general holds his shield.

## The owner asked for (2026-12-16)
- "Make an isolated asset viewer separate from the main game loop when building 3d models to save tokens, also add to the game skill."
- "Make a socket viewer that I can tune by hand for weapon holding, hat placement, etc. also add to skill"
- "Fix how the general holds the shield"
- In the question round they picked, for the socket viewer: the general's first-person hands, soldiers and raiders, riders and tools. Hats weren't picked: leave them out of the first version, but let the file format hold any bone.

## Read first
- `~/.claude/skills/game-design/holds.md` (all of it) and `models.md` sections 3 and 8.
- `cast.html`, `src/dev/castView.ts` (70 lines): the start of the viewer. Extend it.
- `tools/weapon-preview.ts`: `Canvas` and the software renderer to reuse for picture sheets.
- `tools/bake/gear.ts`: `grip()`, `torchFrame()`, `buildGear()`. `tools/bake/cast.ts`: `CAST`, `carryAim`.
- `src/render/general/viewModel.ts`, by range: `SHIELD_REST`, `SHIELD_TUCK`, `SHIELD_BLOCK` (about line 204), `SHIELD_AT` and the shield build (about 615), the pose mixing (about 780–855), `elbowFor`, `WRIST`, `TWIST`.
- `test/viewModel.test.ts`, `tools/cast-check.ts`: the checks the socket viewer runs live.
- `src/render/city/buildings.ts` `MODELS`, `src/render/props.ts` `buildGeometry`, `src/render/look.ts` `createPixelPass`.
- Park Laps `tools/vite/wavSink.js`: the dev-server plugin to copy for saving a file from the page.

## Research (2026-12-16)
- A separate check scene is standard practice, with scale, pivot and turn checked there. It should use the game's own models and materials, and it never replaces a look in the real game (Charles Boury, "Scene setup for art direction"; the Jam Starter Package's "prefab zoo").
- Unreal's socket editor works this way: a socket is an offset from a bone, you move it in a viewport with the real prop attached as a preview, and it saves to the asset. One known trap is a hold that looks right in the editor and shifts in the game. So the viewer must run the game's own code paths, and show the saved result next to the preview.
- three.js `TransformControls` has local and world space and attaches to any object in the scene. Check the current API in Context7 before using it (three 0.186).

## What the code shows (2026-12-19)
**Why the shield looks wrong.** The shield is drawn with two straps across its back and an upright bar, but the arm never goes through the straps. `SHIELD_REST`, `SHIELD_TUCK` and `SHIELD_BLOCK` are typed hand angles, and the forearm then runs from the fist to wherever the elbow lands:

| Pose | Forearm away from the shield's back (a strapped arm is near 0°) | Way the face points |
|---|---|---|
| Rest | about 43° | 40° to one side |
| Tuck | about 41° | 52° to one side |
| Block | about 42° | 5° to one side |

Estimated with a copy of `elbowFor` and its default elbow direction. The game also runs `elbowToward` and the wrist clamp in `placeArm`, so **session C measures the real meshes first**.

**Why no test caught it.** `PAIRS.sword` in `test/viewModel.test.ts` has no `['arm-l', 'shield']`, `['elbow-l', 'shield']` or `['upper-l', 'shield']`. The left arm can pass through the shield and everything stays green.

**A strapped hold changes where the fist goes.** The forearm has to lie along the shield, so the fist must come in toward the middle. With today's block fist at (-0.15, -0.31, -0.58) the best a strapped shield can do is face about 46° off forward. With the fist near (0.05, -0.28, -0.40) it is about 12°, and near (0, -0.35, -0.35) about 8°. Use these as starting points, not final poses.

**The catch:** that puts the elbow near z = -0.3, which is the near plane (`NEAR`, 0.3 m). `cutByNear` may fail. Try in this order: lower the fist so the elbow is out of view, let the shield cover the elbow, then accept 15–20° of turn. Don't change the near plane: the other weapons depend on it.

**The overhead view is a separate hold.** The baked general and knights carry the shield on the `lowerarm_l` bone, lying along the forearm (`gear.ts`, about line 277), which is already the strapped idea. The fault is in first person only, unless the owner says otherwise in question 1.

## Session A: the asset viewer and picture sheets
**A1. A model list** (`src/dev/catalog.ts`, no DOM, so Node can use it too)
- One entry per thing: `{ id, group, build() }`. Both the page and `asset-shot` read it.
- Buildings from `MODELS` (every key; 6e added to it). Yard props from `townProps.ts` (its `MODELS` isn't exported: export it). Nature from the part functions in `nature.ts`, with crown and trunk put together as whole trees. Gear from `buildGear()`. People from `CAST` (18 files). The general's three weapon sets from `createViewModel()`.
- `buildGear()` lives in `tools/` and needs a skeleton frame. If it won't load in the browser, show gear on a baked person there and alone in `asset-shot` only. Don't copy the gear code.
- A test: every key of `MODELS`, every gear kind and every `CAST` name is in the list, so new models can't be forgotten.

**A2. The page** (`viewer.html`, `src/dev/viewer.ts`, replacing `cast.html` and `castView.ts`)
- A list on the left with search. Click to show.
- Turn, zoom, spin. A 1.8 m person and the 2 m tile grid for scale. Switches for look, season, night, wireframe. Triangles, size and parts as numbers.
- The game's own materials and `createPixelPass`, never lookalikes.
- The address holds everything (`?m=tower&yaw=45&night=1`). Keep what `cast.html` could do: several clips × angles frozen at one phase, tint and crest. Then delete it and fix what mentions it (`grep -rn "cast.html"`).
- Set `window.viewerReady = true` after the first full frame, for screenshots.
- Free the old model's geometry, textures and targets on every switch.

**A3. Picture sheets without a browser** (`tools/asset-shot.ts <id> [--angles=4] [--out=dir]`)
- Numbers first: triangles, size, parts that touch nothing, faces in the same plane. Then one PNG from 4 sides.
- Reuse `Canvas`, `drawObject`, `toBytes`, `sheet` and `writePng` from `weapon-preview.ts`, and `readCrowd` and `skinnedMesh` for people.
- An unknown id prints the closest names and exits 1.
- This is where the tokens are saved: one command and one image per model. Measure it against checking the same model in the game, for the skill.

**A is done when** the list test passes, every entry opens with no console errors, `asset-shot` works on a building, a plant, a weapon and a person, and `npm run build` output has no viewer code. Commit.

## Session B: the socket viewer
**B1. The file** (`src/data/sockets.json`, read through `src/data/sockets.ts`)
```json
{ "version": 1,
  "fp": { "shield": { "rest": { "p": [0, 0, 0], "q": [0, 0, 0, 1] } } },
  "crowd": { "knight": { "sword": { "bone": "hand_r", "p": [0, 0, 0], "q": [0, 0, 0, 1] } } } }
```
- `fp` is the held thing's place in camera space, per pose (the shield: rest, tuck, block). `crowd` is a change from today's built hold, per character and item, in the bone's space. Metres and quaternions; the page shows degrees.
- It starts as `{ "version": 1, "fp": {}, "crowd": {} }`. **A missing entry means today's code path, skipped entirely**, not an offset of zero: a zero offset can still change the last digit and break the checksum.
- `bone` can be any bone, so hats, the rider's seat (7g) and tools (9i) fit later.
- Both Vite and plain Node must load it. Node needs `with { type: 'json' }` on the import; check that Vite and `tsc` accept it before building on it.

**B2. Saving** (`tools/vite/socketSink.ts`, dev server only: `apply: 'serve'`)
- One address, POST, same origin only, with a small size limit. Known names only, finite numbers, offsets within 0.5 m (`fp` places within 1.2 m), and quaternions of length 1. Anything else gets a 400 with the reason, and the file isn't touched.
- Write to a temporary file, then rename, so a crash can't leave half a file.
- The path is fixed in the plugin and never comes from the request.
- **Vite reloads the page when a source file changes**, which would wipe undo and the camera. Handle that file's hot update so the page stays as it is.
- For crowd entries, run the bake with `--only=<name>` and show the result beside the preview. One bake at a time. Show its error in the page if it fails.
- `vite.config.ts` is type-checked without Node types, so check that the plugin passes `npm run typecheck`.

**B3. Shared checks** (`src/dev/holdChecks.ts`)
- Move `crosses`, `wrist`, `forearmTurn`, `cutByNear` and `PAIRS` out of `test/viewModel.test.ts`, and have the test import them. The page and the test must run the same code, or green in one can be red in the other.
- Move them with no change first and see the tests still pass. Then use them in the page.

**B4. The tab**
- Pick who, what he holds and which animation. Play, pause, step, and a slider through the clip.
- `TransformControls`, or number boxes. Move and turn, in the object's or the world's directions. Undo, redo, reset, mirror to the other hand.
- **The owner moves the object; the arm and hand are solved to it.** Never save a typed hand angle (`holds.md` rule 2). On the crowd the arm follows the animation, so there only the object moves in the fist.
- For the general: his eyes' view and an outside view side by side, since a hold can look right in one and wrong in the other.
- Checks run live on the shown frame. A "check all" button runs the whole clip and jumps to the first bad frame. Red can still be saved, but says what is wrong.
- A mark for unsaved changes, and a warning before leaving with them.

**B is done when** an empty file gives the baseline checksums and identical weapon sheets, a saved change reads back the same in `viewModel` and in the bake, and the tests cover each kind of refused save. Commit.

## Session C: the shield, and the skill
1. **Measure.** Add the three missing pairs to `PAIRS.sword` and record which poses fail and the real forearm angles. This is the proof of the bug.
2. **Give the shield a grip spec:** where the bar is, which way it runs, and the line of the straps, all in the shield's own space. The straps drawn now run across at two heights; move them onto the forearm's line. The bar is 6 mm thick (`GRIP.shut`), thin for a fist: try about 12 mm and change the fist's grip to match.
3. **Solve the arm from the shield:** fist on the bar, forearm along the straps, elbow where that line ends, then the upper arm to the shoulder. The elbow must be 0.44 m from the shoulder, so not every shield place can be reached. When one can't, turn the shield about the bar as little as possible and show it as red in the viewer. Don't stretch the arm.
4. **Blend the shield's place, not the hand's:** rest → tuck → block, solving the arm every frame. Turn with quaternions, not mixed angles. Keep today's timing: 0.12 s guard, and the tuck in step with the swing.
5. **Check the swing again.** The fist moves toward the middle, where the sword crosses. If the blade hits, change the tuck, not the sword: the sword's strokes are tuned already.
6. **Bring 2–3 holds** as picture sheets, from his eyes and from in front, at rest, block and mid-swing. The owner picks one, adjusts it in the viewer and saves.
7. **The skill** (`~/.claude/skills/game-design`): `models.md` gets the asset viewer rule with the tokens measured in A3; `holds.md` gets the socket viewer as the owner's tuning step, and "test the arm against what it holds", the gap found here. Two rows in `reuse-catalog.md`, a line in `changes.md`. Commit, then ask before pushing the skills repo (Duet reads it).
8. Update `CLAUDE.md` (commands, code map), `FEEDBACK.md` and the status in `GAME_DESIGN.md`.

**C is done when** the shield passes every hold check, new pairs included, at every 0.1 tick of rest, block and both swings, standing and walking, and the owner playtest below is done.

**Out of scope:** hats, new models, animals, changing any other hold, anything in `src/sim/`.

## Risks
| Risk | What to do |
|---|---|
| No strapped hold passes every check | Fall back to a fist-only grip, shield square to the forearm's end, with the straps removed. Show the owner both |
| Right in the viewer, different in the game | The page calls the real `createViewModel().update()` and the real crowd renderer. Compare one frame of each |
| Re-baking one character changes or orphans a shared `frames-*.bin` | A moved item should change only that character's file. Check `git status public/units` after one save |
| The page grows into a project of its own | Plain controls. Anything not listed here goes to `FEEDBACK.md` |

## Open questions (ask 3 at the start of A, 1 and 2 at the start of C)
1. **What looks wrong with the shield?** At rest · when blocking · while swinging · in the overhead view too. (Pick any.)
2. **How should it be held at rest?** Low at the left side, edge showing (recommended) · up in front of the chest · as now but turned to face forward. Show a picture of each from in front and from his eyes.
3. **How should the viewer look?** A dark plain tool with big handles (recommended) · styled like the game's menus.

## Baseline
Before any change: `npm test`, `npm run typecheck`, `node tools/cast-check.ts`, `node tools/weapon-preview.ts` sheets, and a checksum of every file in `public/units/`.

## Done when
- With an empty `sockets.json`, a full bake gives the same checksums as the baseline, and the weapon sheets are identical.
- A test saves a change, reads it back, and finds the same offset in `viewModel` and in the bake. Bad input to the save address is refused.
- Every entry in `MODELS`, every gear kind and every character opens in the viewer with no console errors.
- `asset-shot` works on a building, a plant, a weapon and a person.
- The shield passes the hold checks at every step of rest, block and swing (`test/viewModel.test.ts`).
- `npm run build` output holds no viewer code.
- The skill is updated, and pushed once the owner says so.
- **Owner playtest:** open the socket viewer, move the shield, press Save, then block a raider in the game. Report whether it looks the same in both, and whether the tool is easy to use.

## If it gets too big
Stop at the end of a session (A, B or C), write what's left here, and start the next one fresh. If the owner wants the shield sooner, C can go before B: the solver and tests don't need the page, only the last hand-tuning does.

## Result
### Session A (2026-12-20, PC, Opus): done
- **Owner's answer to question 3:** "Dark plain tool (Recommended)".
- **Baseline** (`milestones/7b-baseline/`, before any 7b change): `npm test` and `npm run typecheck` green, `cast-check.txt`, `weapon-preview.sha256` (8 sheets; the PNGs are gitignored, regenerate with `node tools/weapon-preview.ts milestones/7b-baseline/weapon-preview`), `units.sha256` (26 files in `public/units/`). Session B compares against these.
- **A1** `src/dev/catalog.ts`: 93 entries: 28 buildings, 11 yard props (`townProps.ts` `MODELS` now exported, the one allowed edit), 21 nature (crown + trunk + winter snow as whole trees), 12 gear kinds, 18 people, 3 general weapon sets. `tools/bake/gear.ts` got `GEAR_KINDS` (the type now comes from it, no behaviour change). `test/catalog.test.ts` fails if a `MODELS` key, gear kind or `CAST` name is missing.
- **A2** `viewer.html` + `src/dev/viewer.ts` (`cast.html`, `castView.ts` deleted; only old milestone notes and a FEEDBACK row still name `cast.html`, as history). Every entry opened twice in one scripted pass: **0 console errors, 93/93 drawn** (the browser's own console read after all 93 plus 11 switch sets in frames; the only warning, `THREE.Clock` deprecated, was the viewer's and is gone), geometries back to 6 after the round (the old model is freed); textures 3 → 11 are the 8 shared `frames-*.bin` bone textures, loaded once and kept. Switches checked: pixel, pixel-fine, voxel, night, winter (oak bare, pine snow), wire, spin, a 6 × 4 knight gallery with crest and tint, the general at block in his own view, bow at full draw, sword swing, gear on a person. `npm run build` output holds no viewer or catalog code (`dist/` has only `index.html`).
- **A3** `tools/asset-shot.ts` + `test/assetShot.test.ts`: works on `tower`, `tree:oak`, `fp:sword`, `gear:sword`, `gear:shield`, `unit:knight` (80–190 ms each). An unknown id prints the closest and exits 1.
- **Tokens (for the skill, session C):** one `asset-shot` run is ~100 tokens of text plus one 732 × 732 sheet (~700 tokens): **~0.8K tokens, 2 calls** (run, look). The same check in the game, from this session's measured pieces: starting the dev server prints the HUD (~1.5K), placing and framing the model takes 2–4 hook calls, and 4 full screenshots are ~3.8K: **an estimated ~6K tokens, 6+ calls, and no numbers** (not run). The viewer page sits between: ~1K per navigate (the list) and ~250 per half-scale screenshot.
- **Copied values** (the files are 7c's, so not exported; keep in step if they change): the forest season palettes (`forest.ts` `PAL`, heaviest colour per season) in `catalog.ts`; the renderer exposure and the day/night light values (`scene.ts`) in `viewer.ts`. The viewer has no point lights at night, only the glow sprites.
- **Known gap:** `asset-shot` draws people's tinted parts (cloth, crest, hair, skin) near-white: `readCrowd` (`weapon-preview.ts`) doesn't read the tint slots. Shape checks are fine; for colours use the viewer, which uses the real crowd renderer. Left alone so session B's weapon-sheet comparison stays exact.
- **Checked by numbers, not by eye:** the 93 entries were checked for errors, frees and sizes, not looked at one by one (2 viewer screenshots, 6 sheets seen).
- **Gallery:** each clip a row, stacked downward as `cast.html` did, seen from the front with no ground.
- **Gear in the page** shows on a baked person who carries it (`GEAR_ON`); alone it is `asset-shot` only, since `buildGear` needs the glTF skeleton.

### Found by asset-shot (not fixed: other files' owners, out of scope)
- **Coursed roofs lie in one plane** (`houseA`–`D`, `buildings.ts:334-337`): every course has the same slope and the same ridge, so the courses overlap in one plane in different shades (houseA: up to 15 m²). Likely flicker on roofs, worst far away. Fix: lift each course a few cm along the slope's normal. For 7c's owner or a later look pass; check in game first.
- `prop:well`: the windlass ends lie in the posts' outer faces (2 × 68 cm²).
- `gear:helm` can't be built: it is fitted to head vertices, and the code-built bodies have none. No one in `CAST` wears it (dead gear kind; the general's helm is part of his body).

### Left for sessions B and C
Unchanged from the plan above. Shield not touched.


### Owner's model notes after looking in the viewer (2026-12-20): session B2
The owner asked for these fixes in one new session, **with session B (the socket viewer) folded in**: fixes first, then B as planned above. Their words, sorted:
- `fp:bow`: "The arrow should be on the right side of the bow."
- `fp:sword` (and check `gear:sword`): "the sword is paper thin."
- `storehouse`: "has the rope in the wrong spot and the other sides of it are remarkably bare."
- Houses (`houseA`–`D`): "the roof of some of the houses have clipping issues" (asset-shot's same-plane roof courses, above).
- `barracks`: "some clipping and weird stuff on the targets ... along with an issue with the flag pole placement."
- `prop:woodpile`: "issues with the woodpile prop roof and wood spacing."
- `prop:cart`: "issues with the placement of the cart hands" (the handles).
- `prop:logPile`: "issues with the end of the logs."

Start: merge `origin/main` (7c, merged as PR #12: it changed `buildings.ts`, `townProps.ts`, `ground.ts`) into `plan-7b` first, since the building models moved on. 7c is done, so `buildings.ts` and `townProps.ts` are free; check `GAME_DESIGN.md` and GitHub for what Duet builds now (7e moves trees and land, not buildings) before touching `src/render/city/`. Each fix: `asset-shot <id>` before and after (its checks at zero for that model, or each one left explained), one look in the viewer. The bow and sword live in `viewModel.ts`: rerun `test/viewModel.test.ts` and the weapon sheets, and note the sheet change, since B's "identical sheets" baseline is from before these fixes (re-take it after them).

### Session B2 log
- **Order changed (owner, mid-session):** "maybe make the asset viewer first so I can help with the small tuning": the socket viewer (B1–B4) goes first, the model fixes after. Session A's baseline (`milestones/7b-baseline/`) stays B's reference, since nothing was fixed yet.
- **`fp:bow` tried, parked (not committed):** `ARROW_REST.x` −0.026 → +0.026 plus the cock feather turned right (vanes at 0, ±120°). `aimBow` then yaws the bow ~8° so the arrow still meets the crosshair, and `test/viewModel.test.ts` fails: `shot 0 draw 27–28: arm-r cut by the near plane` at −89.x% up (the limit is 90%; the old code had no cut even at 75%). The drawing fist moves 5 cm right (bow-probe 0.06 → 0.11). Moving `BOW_AT`/`BOW_LOW` left (down to 0.03/0.0) and four `BOW_POLE.draw` values didn't clear it, so it's the drawing arm's turn (`handTurn` with `DRAW_SIDE − arrowDir`, `elbowBehind`), not where the hand is. Next: print the drawing elbow and arm-r's crossing at draw 28, old vs new.

### Session B (built in session B2, 2026-12-20, PC, Opus): the socket viewer done; B2's model fixes not started
- **Baseline still holds after the 7c merge:** a full bake 26/26 and the weapon sheets 8/8 match session A's sums (`node tools/baseline-check.ts`: PASS, before B and again after B4).
- **B1** `src/data/sockets.json` (empty), `sockets.ts` (a live store: `sockets()`, `setSockets`, `fpPlace`, `crowdPlace`), `socketCheck.ts` (shape and checks). The view model's shield keys come from `shieldKey`: an entry becomes the fist's Euler pose (the shield rides the fist unturned, `SHIELD_AT` out), no entry returns the built constant, untouched. The bake moves an item with `moveGear` (`tools/bake/gear.ts`) in its bone's bind frame, scaled by the bake's own metres (`(maxU − minU) / HEIGHT`; baked positions stay in file units, `fix` scales the bones). Node and `tsc` take `with { type: 'json' }`.
- **B2** `tools/vite/socketSink.ts`: POST `/__sockets`, same origin, `application/json`, at most 64 KB, known names (characters = the baked `.bin` files, tested equal to `CAST`), finite numbers, `fp` within 1.2 m, `crowd` within 0.5 m, unit quaternions; temp file + rename (retried on Windows locks); then each changed person is baked and `cast-check`ed, one at a time (~2.5 s). **Found:** Vite restarts the whole server when a file its config imports changes, so the plugin must not reach `sockets.json`: the checks live in `socketCheck.ts`, and the names come from `public/units/`, not `cast.ts` (whose `quaternius.ts` imports the store). `handleHotUpdate` drops `sockets.json` and `public/units/*`: a save doesn't reload the page (checked). `vite.config.ts` moved to `tsconfig.node.json`.
- **B3** `src/dev/holdChecks.ts`: moved unchanged first (commit B3a), then `frameProblems` (same messages), which `checkFrame` in the test now asserts empty.
- **B4** `viewer.html?tab=sockets` (`src/dev/socketTab.ts`; Assets and Sockets tabs at the top of the side bar):
  - The general (eye): key rest, tuck or block; animation rest, block, swing0 or swing1 (60 fps, stepped as the game does); play, pause, step, a slider. The gizmo (W move, E turn, Q its axes or the view's) moves the shield; the fist and arm are solved to it. His eyes on the left (16:10, fov 72, near 0.3), outside on the right. Checks run on the shown frame (green or red with the reason); "Check all frames" jumps to the first bad one. Mirror (to the right side), reset key, undo, redo, a ● for unsaved changes, a warning before leaving.
  - A crowd person: item, clip, move (cm) and turn (°) boxes in the item's own bone's axes (the bone is shown, not editable: `buildGear` builds an item at its first grip, so on another bone it would hang off at that grip; the file allows any bone for later). Save bakes and shows the new bake (right) beside the one from before (left), with `cast-check`'s grip, cross and clearance lines.
  - Checked by script in the browser: shield moved 5 cm → dirty mark, saved file; moved into his face → red ("sword through fist-shield", "arm-r through arm-l"); undo → green; reset + save → empty file. Knight shield +3 cm → baked and shown beside the old; reset + save → `knight.bin` byte-identical. The asset tab still loads (`viewerReady`), and `npm run build` holds no viewer code.
- **Tests:** `test/sockets.test.ts` (empty file valid; an fp entry places the shield; a crowd entry moves the item 5 cm in metres; 14 kinds of bad file refused), `test/socketSink.test.ts` (refused method, origin, type and size; bad bodies leave the file as it was; a good one written with no temp file left; **a saved change reads back the same in the view model and in the bake**; the sink's names equal `CAST`), `catalog.test.ts` (`HOLDS` equals `CAST`'s gear). `npm test` and `npm run typecheck` green.
- **Also checked:** the gizmo sits on the shield at each key (0 m apart: rest frame 0, tuck frame 10, block frame 59); a save survives a reload of the page and shows in the game page (`fpPlace('shield', 'rest')`), then reset and saved back to empty.
- **Not built:** crowd mirroring to the other hand (see the bone note above). `asset-shot gear:*` doesn't apply crowd entries yet (it builds gear alone), so after a crowd save it shows the built hold, not the bake.
- **Not checked:** a real mouse drag of the gizmo (scripted moves call the same handler); the tab draws the plain low-poly look only, not the pixel looks. The game reads `sockets.json` when it loads: reload the game page after a save. Port 5180 was held by another server without the save address during this session; the dev server here ran on 5181.

### Left after B (next session: the owner's model fixes, part 1 of B2's brief)
- All eight fixes are still to do: `fp:bow` (see the bow note in the B2 log above), `fp:sword` + `gear:sword` (paper thin), `storehouse` (rope, bare sides), `houseA`–`D` (roof courses in one plane, `buildings.ts` ~334; asset-shot also finds the footing stones overlapping in the wall faces), `barracks` (targets, flag pole), `prop:woodpile` (roof, spacing), `prop:cart` (handles), `prop:logPile` (log ends). asset-shot's "before" numbers are in this session's log (houses: same-plane stones at the footing and the 77,500 cm² roof/frame overlap; barracks: targets floating and same-plane; woodpile: 11+ logs touching nothing).
- After the fixes, re-take `milestones/7b-baseline/` (`units.sha256`, `weapon-preview.sha256`): the bow and sword fixes change the sheets.
- Session C (the shield and the skill) is after that, unchanged.

### The owner's model fixes (part 1 of B2's brief, 2026-12-20, PC, Opus): done
- **Change from the owner (mid-session):** "the shield, not the sword": the paper-thin piece is the shield. The sword was left as it was; the shield got thicker (the one shield change in this session; session C's shield work is unchanged).
- **asset-shot, before → after** (each check at zero after):
  - `prop:woodpile`: 14 logs and the roof touching nothing → 0. Logs nest 6-5-6-5-6 in the grooves below, the outer ones against the stakes; the roof lies on a beam across the stake tops. 436 → 608 tris.
  - `prop:cart`: 0 → 0 (the fault was by eye: the shafts started on top of the bed and ended in the air, because a part tipped past 0.1 rad sits at y + w/2). The shafts now run under the bed as its rails, slope to the ground ahead, with a crossbar. 340 → 376 tris.
  - `prop:logPile`: 0 → 0 (by eye: the end discs lay flat on the ground beside the logs). The cut ends now stand on both ends of each log, the rows nest (0.36 → 0.335 m step, they floated 1.7 cm), stakes at both ends hold the bottom row, and the chopping block moved clear of the log ends. 440 → 680 tris.
  - `storehouse`: 7 same-plane → 0. Stones, frame and windows on all four faces (a loft window on the back and each end, barred slits in cut surrounds in the stone floor, braces on the ends); the hoist beam is over the loft door and the rope hangs from its tip with a sack (it ran down the wall in front of the loft door). 596 → 1,276 tris.
  - `houseA`–`D`: houseA 29 same-plane (roof courses 155,285 cm², infill/frame 77,500 cm², footing stones) → 0; B, C, D → 0 (B also had 4 garden bushes floating, now on the ground). Every course's slope worked out to the same plane (the step only widened it): each course now sits 3.5 cm (thatch) or 1.5 cm (tile) above the one below and 3 cm wider, the ridge rises with them. The infill box starts 2 cm up and stops 2 cm short so the frame's ends don't share its faces; door, eave board, king post, outshot and dormer moved off shared faces too.
  - `kit.ts` `stones()` (all buildings): each stone in a run is 6 mm deeper and 3 mm higher than the last (mod 7), so overlapping random stones no longer share a face. Keep, smelter and barracks use it; the keep's 7 same-plane are its own (floor, door, banner), not stones, and were left (out of scope).
  - `barracks`: 1 touching nothing, 2 floating groups, 8 same-plane → 0. The butts stand on edge on two posts, facing the yard, with the white face and red mark each proud of the one behind (they lay flat with the faces floating over them). The banner pole stands in the yard (-1.2, 1.0), 4 m with a gold finial (it stood under the eaves and ran up through the roof). Also: the dummy's head sits on its body, the middle post stops over the door (it ran through it), the windows sit between the posts, the shields hang upright from the rack, the chimney is seated in the wall.
  - `gear:shield` / the first-person shield: 3 → 5.5 cm thick, thickened outward (away from the fist and forearm), so grips and the straps stay put. `cast-check` is identical to the baseline; the knights and the general were re-baked (`general.bin`, `knight*.bin`).
  - `fp:bow`: the arrow is on the bow's right (`ARROW_REST.x` −0.026 → +0.026), the cock feather points right. **Why it failed before:** `elbowBehind` takes the pole only as its starting point; the drawing hand's turn (weight 0.75 on its back) decides. With the arrow on the right the drawing elbow moved from (0.477, −0.338, −0.249) to (0.514, −0.372, −0.239) at draw 28 and the forearm met the near plane at −90% (the limit). `DRAW_SIDE` x 0.6 → 0.7 (the hand's back turned further right) clears every frame; (0.6, −0.7, −0.1) also did; more down (−0.8, −0.9) or toward us (+0.15) did not. The check was not loosened. `bow-probe`: the arrow still meets the crosshair (rest 0.01, half and full 0.00 NDC).
- **Viewer:** all 12 changed models drawn in `viewer.html` (dev server on 5182), no console errors, the tri counts match asset-shot; one look at the bow at full draw from his eyes (arrow and red feather right of the stave).
- **Baseline re-taken** (`milestones/7b-baseline/`, from an empty `sockets.json`): before it, only the five shield-bearers and five sheets differed (fp-arrow, fp-bow, fp-grips, fp-sword, tp-general), as expected. Now `baseline-check` PASS (26/26, 8/8); `cast-check.txt` unchanged.
- `npm test` and `npm run typecheck` green after each commit.
- **Not checked:** the models in the game itself (only the viewer and asset-shot), the pixel looks, and the bow at speed (only the full-draw still). The sword is unchanged.

### Session C (2026-12-20, PC, Opus): log
- **Question round.** Q1 (what looks wrong): "At rest, When blocking" (not swinging, not the overhead view: the baked `lowerarm_l` hold stays). Q2 (rest hold): "A low at the side (Recommended)". Pictures: `milestones/7b-shield/rest-options.jpg` (`node tools/shield-preview.ts`).
- **Baseline:** `npm test`, `npm run typecheck` green; `baseline-check` PASS (26/26 units, 8/8 sheets) at fe18f23.
- **Step 1, measured** (`node tools/shield-measure.ts`, the real meshes): with `['arm-l','shield']`, `['elbow-l','shield']`, `['upper-l','shield']` added to `PAIRS.sword`, **no frame fails**: the arm never passes through the board, it points away from it. The forearm is 50° off the shield's back at rest and at block (57° mid-swing), the face 40° off forward (52° tucked). Why: the shield sits in front of the knuckles (`SHIELD_AT` z −0.07, unturned), a centre-grip punch hold, so the forearm runs out of the back of the board, not along it. The new pairs stay (they guard the strapped hold).
- **Strapped-hold check** (advisor's point: the new pairs passed on the broken hold, so "passes every check" proved nothing): `strapProblems` in `src/dev/holdChecks.ts`, run by `frameProblems` for the sword: the forearm within 12° of the board's plane (`STRAP_OFF`) and of the strap line, its axis 5–11 cm above the board's back at the wrist and the elbow end (`STRAP_RISE`). Not run on the old code (it was written with the solver); that the old hold fails it is inferred from step 1's 50° measure. The hand now rides the shield rigidly, so it passes by construction: it guards against regressions.
- **Step 2, the grip spec** (`SHIELD_GRIP` in `viewModel.ts`, shield space): the bar at (0.07, 0, 0.094), 25 mm across (`GRIP.shut` 0.006 → 0.0125: it was a radius, 12 mm across), 15 cm long on two posts; the strap line (−0.8, −0.6) from the fist toward the elbow; a leather pad under the forearm and a strap loop over it 28 cm down the line. The hand rides the shield rigidly (`GRIP_Q`): its back to the board, its +Z down the strap, so the wrist is straight in every pose. The old two cross straps and the centre-grip bar are gone.
- **Step 3, the arm from the shield** (`strapArm`): fist on the bar, forearm down the strap line, elbow at its end, upper arm to the shoulder. If the elbow is more than 1 cm off 0.44 m from the shoulder, the shield turns about the bar by the least angle that reaches (1° steps out from 0, then bisected); out of reach it takes the nearest and `vm.shield.reached` is false (`vm.shield.turn` is the angle, for the socket viewer to show red).
- **Step 4, blending the place:** the keys are shield places (camera space, as `sockets.json` stores them); position lerped, quaternion slerped and normalized (rest → tuck by the swing's tuck, → block by the 0.12 s guard ease), bob and weapon dip added, then the arm solved. Keys typed to 4 places are made unit length (`unitPlace`): a non-unit quaternion moved the shield 1e-5 m and failed the socket tests.
- **Keys** (found arm-first with a scratch search: elbow on the 0.44 m sphere, board facing, strap angle; then every check): rest (−0.436, −0.519, −0.45) facing out to the left (owner's A); tuck (−0.506, −0.46, −0.418), same turn; block (−0.124, −0.24, −0.458), face 14° off ahead.
- **Step 5, the swing:** `shield-measure`: 0 failing frames in rest, block (up and down), both swings, standing and walking; at most 2° of turn about the bar mid-guard; never out of reach. The blade never meets the shield or the left arm; the sword is unchanged.
- **Tests:** a new test runs rest, guard up, held, down (180 frames, standing and walking) through every check and asserts block faces within 20° of ahead and rest out to the left. The socket tests now move the shield by swinging it round the shoulder (`swungRound`), which keeps it in reach so it lands exactly on the entry; a new one checks an unreachable entry turns about the bar.
- **Baseline:** units 26/26 (nothing re-baked; the overhead hold is untouched); weapon sheets: only `fp-sword` and `fp-grips` differ, as expected (both show the shield).
- **Socket viewer:** the selected key is judged on its own (`keyReach`, the reach search moved out as the pure `strapTurn`): if the arm can't reach it as placed and the shield turns more than 0.5° about its bar, the box goes red: "not where you put it: the arm can't reach; turned N° about the bar" (not a per-frame check: blending between keys may turn it 2°). Out of reach on any frame is a failing check from `strapProblems`. Checked in the page (dev server 5182): built rest green; a 4 cm nudge red (3°), a 30 cm one red (26°). The draft was undone; `sockets.json` untouched.
- **Step 6:** the owner said "let me tune it by hand" / "do your test stuff and ill tune from there", so no alternative holds were drawn: the built hold is `milestones/7b-shield/hold-built.jpg` (rest, block, both strikes; his eyes and from in front) and the owner tunes from it in the socket viewer.
- **Baseline re-taken** for the two shield sheets only (`fp-sword`, `fp-grips` in `weapon-preview.sha256`); `baseline-check` PASS (26/26 units, 8/8 sheets).
- **Step 7, the skill** (`~/.claude/skills`, committed, not pushed): models.md (check models in an isolated viewer, tokens from A3; asset-shot check row), holds.md (the strapped shield grip and solve; "the arm against what it holds" check; the socket viewer as the owner's tuning step), two reuse-catalog rows, changes.md.
- **Step 8:** CLAUDE.md (shield-preview, shield-measure, code map), FEEDBACK.md (the question round), GAME_DESIGN.md status.
- **Not checked:** the shield in the running game (only Node renders and the socket viewer), the pixel looks, the walk at real speed.

### Result (session C)
Done except the owner's part. The shield is strapped on: fist on a 25 mm bar, forearm down the strap line through a loop, arm solved from the shield's place, which is now the key (the same thing `sockets.json` stores). Rest is the owner's pick A (low at the left side, edge showing); block faces 14° off ahead. Every hold check, the new strapped check included, passes at every 0.1 tick of rest, block, both swings, standing and walking. `npm test`, `npm run typecheck` green; `baseline-check` PASS.

**Owner playtest:** open `viewer.html?tab=sockets`, move the shield at rest, tuck and block (watch the checks box: red means the arm can't reach), press Save, then take the general (F) and block a raider in the game. Report whether it looks the same in both, and whether the tool is easy to use. Then: push `plan-7b` and the skills repo (ask first).

**After the owner saves:** `npm test` will go red on purpose: `sockets: the committed file is empty and valid`, and maybe the shield test's `turn === 0` and block-within-20° asserts on a hand-placed key. Next step, with the owner's OK only: copy the saved keys into `SHIELD_KEYS`, return `sockets.json` to empty, re-run the tests and re-take the `fp-sword`/`fp-grips` sums.

- **2026-12-20, the owner tuned the block key** in the socket viewer. The saved place was 34.7° beyond what the arm reaches, so the solver turned it about the bar. `SHIELD_KEYS.block` is now the place as reached (what the owner saw), `sockets.json` empty again; the block-face test limit is 30° (the tuned block faces 28° off ahead). `fp-sword` sum re-taken; tests, typecheck, shield-measure (0 failing frames) and baseline-check pass.

### Sword pass (2026-12-20, PC, Opus; side session of C): done except the owner's look
The owner said the sword strokes "need some work". The question round (with the old strip, `milestones/7b-sword/before/strokes.png`) asked what looks wrong: **the elbow, the strike itself, rest and the combo**; how: **no weight, too stiff; edge or angle; wrist or arm**. The shield: **leave it as it is** (untouched: `SHIELD_GRIP`, `SHIELD_KEYS`, `strapArm`, `sockets.json`).

**Before, measured** (`tools/sword-strip.ts --numbers`): the arm locked straight through every strike (elbow bent 4–15°, the fist up to 0.93 m from the shoulder), the wrist pinned at its limit (36/43°) for most of each stroke, the blade up to 23° off its key, the wind-up moving the fist only 11 cm, even timing (no speed-up into the hit), and the combo going back to rest between strokes.

**What changed** (`src/render/general/viewModel.ts`):
- Keys are found arm-first by `tools/sword-keys.ts` (holds.md: pose the arm, the blade follows): per key the fist place, forearm turn, elbow pole and wrist bend; elbow bent ≥ 40°, wrist within 85%, nothing cut by the near plane. `--write` puts them into `SWORD_REST`, `SWINGS.sword`, `SWORD_TWIST`, `SWORD_POLE`, `SWORD_BEND`.
- Between keys the joints blend, not the blade (slerping the blade passed through places the hand can't reach), so every frame stays reachable.
- Timing on the sim's hit tick (`SWORD_TIME`): ease up into a bigger load (the fist rises 22 cm, blade back over the shoulder), speed up (u²) into the strike, which lands at the hit tick, then slow through a follow-through and ease back.
- Rest sits a little forward with the wrist relaxed (43% of its limit).
- A queued stroke flows: the follow-through carries the arm to the next stroke's load instead of rest (`chainSword`).

**After:** elbow bent 52–77° (forehand) and 61–80° (backhand) at every 0.1 tick; the wrist at most 86% of its limit, nothing pinned; the blade on its key (miss 0).

**Checks added** (`src/dev/holdChecks.ts`, used by the test and the tools): `swordProblems` in `frameProblems` (elbow bent ≥ 28°, no wrist number pinned at its limit); `strokeProblems` (edge leads the cut, no fist roll or elbow jump > 5 cm between 0.1 ticks, fist and blade in view at the strike); a new test runs forehand, backhand, forehand chained with the next one queued. All pass at every 0.1 tick; `shield-measure` 0 failing frames; `npm test`, `npm run typecheck` green; `baseline-check` PASS with the `fp-sword` and `fp-grips` sums re-taken (rest pose changed on purpose).

**A limit of the grip:** with the hammer grip the blade sits at ≥ ~47° to the forearm, so with the fist in front of the chest it can't point ahead. The forehand therefore reads as a sweep across the view (back over the right shoulder, across and up to the left) rather than a cut down; ending it blade-down hits with the flat (edge 80–88° off). The backhand rises on the left and cuts right and down. A downward forehand would need a different grip on the model.

**Not checked:** the feel at real speed in the game, and how it reads against a raider. **Owner look:** `milestones/7b-sword/after/strokes.png` (rows: forehand from his eyes and from outside, backhand from his eyes and from outside); then in game, F, swing at a raider, hold the button for the combo. Report: weight, whether the forehand sweep is OK, the rest pose.

### 7b closed (2026-12-21)
The owner, 2026-12-21: "honestly, just revert to the original swing animation for now, but keep the new one somewhere else, then push and mark as done". The sword pass (commit 9f58000: the joint-space strokes, `swordProblems`/`strokeProblems`, the chained test, `tools/sword-strip.ts`, `tools/sword-keys.ts`, the picture strips) is reverted on `main` and kept in the history as commit `9f58000` (its branch `sword-pass` was deleted 2026-12-21); the swing is back to session C's. Tests, typecheck and `baseline-check` (26/26 units, 8/8 sheets, session C's sums) pass. The owner's playtest of the shield in game was not reported; 7b is marked done on the owner's word.
