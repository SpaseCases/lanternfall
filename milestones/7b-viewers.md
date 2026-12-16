# Milestone 7b: The viewers, and the shield (🖥 PC only)

Planned 2026-12-16. Opus 5.5 high. Goal and done-when: `GAME_DESIGN.md` row 7b. Runs beside Duet's 6e, so don't touch `src/sim/` or `src/render/city/forest.ts`.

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

## Scope
**1. Asset viewer** (`viewer.html`, `src/dev/viewer.ts`, replacing `cast.html`)
- A list on the left: buildings, nature, gear, people, the general. Click to show; type to search.
- Turn, zoom, spin. A 1.8 m person and the 2 m tile grid for scale. Switches for look, season, night, wireframe. Triangles, size and parts shown as numbers.
- Everything in the address (`?m=tower&yaw=45&night=1`), so one link shows one exact view.
- Dev only: `npm run build` must not ship it.

**2. Picture sheets without a browser** (`tools/asset-shot.ts <name> [--angles=4]`)
- Numbers first: triangles, size, parts that touch nothing, faces in the same plane. Then one PNG with the model from 4 sides.
- This is where the tokens are saved: one command and one image per model, instead of starting the game, finding the building and taking several screenshots.

**3. Socket viewer** (a tab in the same page)
- Pick who, what he holds and which animation. Play, pause, or step through it.
- Move and turn the held thing with handles or number boxes. Undo, reset, mirror to the other hand.
- **The owner moves the object; the arm and hand are solved to it.** Never save a typed hand angle (`holds.md` rule 2).
- The checks run live and show green or red: nothing passes through anything, wrist and forearm within limits, fist on the handle, in view. A red check can still be saved, but says what is wrong.
- **Save** writes `src/data/sockets.json` through a dev-server plugin (`tools/vite/socketSink.ts`). It accepts only known names and finite numbers in a sane range, and writes only that one file. For crowd characters it then re-bakes that one (`--only=<name>`) and shows the baked result beside the preview.
- `grip()` and `viewModel.ts` read the file. An empty entry means today's hold.
- The rider's seat and villagers' tools get their entries when they exist (7g, 9i).

**4. The shield**
- Give the shield a grip spec: the fist on its bar and the forearm through a strap. Pose the shield, solve the arm.
- Bring 2–3 holds for the owner to start from, then let them adjust and save.

**5. The skill** (`~/.claude/skills/game-design`)
- `models.md`: the asset viewer rule, with the tokens measured here (a model check through the viewer against one through the game).
- `holds.md`: the socket viewer as the owner's tuning step. Two rows in `reuse-catalog.md`, a line in `changes.md`.
- Commit and push the skills repo (Duet reads it).

**Out of scope:** hats, new models, animals, changing any other hold, anything in `src/sim/`.

## Open questions (ask at the start)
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
- The skill is updated and pushed.
- **Owner playtest:** open the socket viewer, move the shield, press Save, then block a raider in the game. Report whether it looks the same in both, and whether the tool is easy to use.

## If it gets too big
Stop after parts 1 and 2, write the handoff here, and do 3–5 in a fresh session.

## Result
(fill in)
