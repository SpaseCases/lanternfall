# Milestone 3: spike, the look and the crowd (🖥 PC only, Opus 5.5 high)

## Goal
Render the same town scene in three looks (pixelated 3D, voxel, clean low-poly) with animated CC0 soldiers and raiders drawn as instanced crowds. Measure frame time against unit count for each look on the stand-in, take screenshots at Neo size, write the crowd budget into `GAME_DESIGN.md`. **The owner picks the look.**

## The owner asked for
- Art style: "i think pixilated but im really not sure" (DECISIONS 2026-12-13). Pick from screenshots.

## Read first
- `GAME_DESIGN.md` lines 60–100 (look, hard limits, risk 2) and the M3 row.
- `src/render/scene.ts`, `townView.ts`, `unitView.ts` (all under 160 lines), `src/main.ts`.
- `~/.claude/skills/game-design/models.md` section 5 (animated characters), `performance.md`.

## Decisions (the owner's answers, 2026-12-13 question round)
1. **Looks:** all three. Pixelated at two pixel sizes (chunky and fine), voxel, clean low-poly.
2. **Characters:** KayKit Adventurers 1.0 (CC0, Kay Lousberg), cloned into `reference/packs/kaykit-adventurers/` (gitignored, 142 MB). Only baked output ships.
3. **Browser:** not known yet. Measure in Chrome on the stand-in; "test in Safari" goes in the real-Neo playtest.
4. **Shots:** each look at summer midday and at night during a raid with torches, from overhead and from street level.

## Approach (session choices)
- **Crowd:** bake each character offline (`tools/bake-characters.ts`) into one merged geometry with vertex colours (sampled from the pack's small palette texture), bone indices/weights, and a **bone-matrix texture** (every clip frame, every bone). Draw with one `InstancedMesh` per character type; a vertex-shader patch skins on the GPU from the texture, per-instance attributes pick the clip and phase. No `AnimationMixer`, no per-unit CPU skinning.
- **Voxel characters:** voxelize the bind pose in the bake tool, each voxel rides its dominant bone, faces merged per colour and bone. Same bone texture.
- **Props:** buildings and trees built from parts-as-data; low-poly merges them flat-shaded, voxel fills the same parts into voxels.
- **Pixelated:** draw into a low-resolution target and upscale with sharp pixels (plus palette steps and an edge line, TBD by screenshot).

## Scope
- Bake tool, baked files for the characters used, the crowd renderer, the three looks behind `?look=`, a crowd-test hook, measurements, screenshots, notes.

## Out of scope
- Final art (M11). Soldier units in the sim (M7). Real lights per torch.

## Done when
- `npm test`, `npm run typecheck`, `npm run build` pass; sim untouched (`node tools/headless-raid.ts` hashes unchanged).
- A table of frame time against unit count per look on the stand-in (production build, 4× CPU, 1280×800 at ×2).
- Screenshots at Neo size for each look, day and night, overhead and street level.
- Crowd budget in `GAME_DESIGN.md`. Owner picks the look.

## Baseline
`node tools/headless-raid.ts 6` before any change (must match after; rendering never writes the sim):
`ac0477c8 cd7dd76b 27f2bef8 d05e02ea 9287f0ba 3375d3fa`; avg wall damage 406.0, killed 12.0/12, keep hp 844.7.

## Advisor points to keep
- Order: low-poly crowd + measurement first, pixelated second (a post pass), voxel last.
- Bake one loadout per character (the Knight GLB holds 5 shields and 3 swords); rigid props weight 1 to their parent bone; skin = boneWorld(frame) × inverseBind, ignore the mesh node transform. ~5 clips. Check against three's own SkinnedMesh.
- Crowd shadows need a `customDepthMaterial` with the same patch, or they show the T-pose.
- The stand-in slows the CPU, not the GPU: record draw calls, triangles and pixels drawn next to ms. GPU cost is unmeasured until a real Neo.
- Screenshots: same seed, state, camera and hour per look (render-only `setLook`, `viewClock`, camera presets).

## Working notes
- **Built (2026-12-13):** `tools/bake-characters.ts` → `public/units/{knight,barbarian,villager}[-voxel].bin` (~2.2 MB total). Knight 5,296 tris, barbarian 5,335, villager 4,005; voxel copies (0.09 m) ~3,000–3,300. 20–22 bones, 183 frames at 30 fps over 6 clips (Idle, Walking_A, Running_A, 1H_Melee_Attack_Chop, Death_A, Interact). Two influences per vertex.
- `src/render/crowd.ts` (GPU skinning from a float bone texture via `onBeforeCompile` on Lambert + depth material), `props.ts` (parts → low-poly or 0.25 m voxels), `look.ts` (pixel pass, glow), townView/unitView/scene changed, hooks in `main.ts`: `setLook`, `viewClock`, `camPose('overhead'|'street'|pose)`, `loadTown('test'|layout)`, `crowdTest(n, {kind,x,z,spacing})` (render-only).
- Checked in the browser (dev): all clips play, weapons sit in the hands, characters face their walking direction; voxel figures ride the same bones. Baked colours are sRGB bytes, converted to linear on load (they looked washed out before).
- Night: glow sprites at lanterns and every third raider's torch; first try was too big (2.6 m), then 1.5 m, final 0.7 m at 0.7 strength (after QA). Night ambient raised (hemi 0.6 → 0.85 minimum) so raiders aren't pure silhouettes.
- Voxel faces lose their eyes at 0.09 m; fine for the spike.

## Result (2026-12-13, PC: Ryzen 5 7600X, Radeon RX 6800 XT, 170 Hz screen)

**Built:** the bake tool, GPU-skinned instanced crowds (3 characters, low-poly and voxel), buildings and trees from parts in both kits, the pixel pass (chunky 4 CSS px and fine 2.5 CSS px per pixel, 14 colour steps, depth outlines), night glow sprites, and the look/clock/camera/crowd hooks. Rendering only: `headless-raid 6` hashes are identical to the baseline and all 23 tests pass.

**How measured:** `tools/crowd-bench.js` on `npm run preview`, chrome-devtools at 4× CPU slowdown and 1280×800 at ×2 (drawing buffer 2560×1600). Test town at midday, overhead camera, n render-only barbarians in a block (run, idle and chop mixed). Frame time is pinned at 5.88 ms by the 170 Hz screen in every case, so **GPU time comes from a timer query** (`EXT_disjoint_timer_query_webgl2`, new `gpuMs` in `stats()`).

| Look | Pixels shaded | 0 units | 250 | 500 | 1,000 | 2,000 |
|---|---|---|---|---|---|---|
| Low-poly | 4,096,000 | 0.16 | 0.52 | 0.90 | 1.61 | 3.14 |
| Pixel (chunky) | 64,000 | 0.11 | 0.33 | 0.57 | 1.03 | 1.95 |
| Pixel (fine) | 163,840 | 0.10 | 0.34 | 0.58 | 1.06 | 2.03 |
| Voxel | 4,096,000 | 0.28 | 0.54 | 0.80 | 1.28 | 2.34 |

PC GPU ms per frame, crowd shadows on. Crowd shadows off (500 / 1,000 / 2,000): low-poly 0.66 / 1.14 / 2.20, pixel 0.33 / 0.55 / 1.00, voxel 0.63 / 0.96 / 1.71, so shadows are about half the crowd's GPU cost.
- **CPU (JS per frame, 4× slowdown):** 1.4 ms empty → 1.6 at 500 → 1.8 at 1,000 → 2.3 at 2,000, the same in every look. 22–25 draw calls throughout.
- **Triangles:** 5,300 per armed character (low-poly), drawn twice with shadows: 21.5 million a frame at 2,000. Voxel characters 3,000–3,300.
- **End to end, real sim:** 400 raiders in a real raid (4 edges × 100): JS 1.8–1.9 ms a frame, GPU 0.43–0.53 ms, sim 0.15 ms a frame. M2's sim cost: 0.27 ms a tick at 400 raiders.

**Neo estimate (a guess until real Neos):** the Neo's 5-core GPU is roughly 1.9 TFLOPS (A18 Pro about 2.3 at 6 cores) against the RX 6800 XT's roughly 20, so about **6–10× the PC's GPU ms** (spec sites disagree: the A18 Pro is listed at 2.3 and at 3.6 TFLOPS, and the 6800 XT figure wasn't checked against a source). The table uses ×10, the cautious end. Keeping the GPU under about 10 ms (room for the art pass and the UI):

| Look | Units, crowd shadows on | Units, crowd shadows off |
|---|---|---|
| Low-poly | ~500 | ~800 |
| Pixel (either size) | ~900 | ~1,800 |
| Voxel | ~700 | ~1,000 |

A mobile tile GPU pays more than this for filling 4 million pixels, so the full-resolution looks (low-poly, voxel) are probably worse on a Neo than the ×10 says; pixel looks shade 64–164 thousand.

**Crowd budget (written into GAME_DESIGN.md):** **500 animated units on screen** (raiders, soldiers and villagers together) in any look, with crowd shadows on. Pixel looks have room to about 1,000. Levers if a real Neo comes in short: a ~1,500-triangle distance version of each character (they are 5,300 now), crowd shadows off at low quality or far away.

**Screenshot QA (Sonnet subagent, pictures only):**
- **Found:** no T-poses, floating parts or z-fighting; shadows correct. It called low-poly the most readable and voxel a close second (best walls overhead).
- **Fixed, then the affected shots retaken (all night shots and the pixel day shots):**
  - Pixel looks had speckled outlines on wall tops and distant ground. The edge test now marks only depth breaks, not slopes.
  - Torch glows were balls that swallowed the raiders: glow now 0.7 m, was 1.5 m.
  - Torches read as flat orange slabs; they are now wooden sticks under the glow.
  - Night walls went near black: moonlight 0.55 → 0.95.
- **Left for the art pass:** voxel shields are noisy clumps and voxel faces lose their eyes (0.09 m voxels); chunky pixel turns a tight knight squad into a grey blob at street level.

**Screenshots:** `milestones/3-looks/` (16 JPEGs at 2408×1506 and `index.html`, a side-by-side picker). Same seed, raid (state hash `409951ac`), camera and hour in every look. Animation poses differ a little between the low-poly/voxel day shots and the rest (taken in an earlier page load).

**Not checked by Claude:** how any look feels in motion on a real screen; Safari; a real Neo's GPU.

**Owner playtest:** open `milestones/3-looks/index.html` and pick a look (or a mix, e.g. pixel-fine with voxel buildings). Then, if you like, play it live: `npm run dev`, open `http://localhost:5180/?look=pixel` (or `pixel-fine`, `voxel`, `lowpoly`), build, wait for a raid at night. Report which look and anything that reads badly (units too small, night too dark, outlines too heavy).

## Open questions for Milestone 4
- Which look won (the owner's pick from M3)? M4 builds first person in it.
- First-person arms and weapons: KayKit's knight sword and shield (same pack, already baked) or new code-built ones?
