# Milestone 3c: finer pixels, torches in hand, a more natural world

The owner's requests after M3b's shots (2026-12-13), handed to Duet: "can you make it slightly less pixilated? Also fix the torches in hand thing. i don't understand the whole tourch glow thing, it seems fine. I also want to enviroment to be more realistic like manner lords." Also: "The silloweets at night is fine." Leave the torch glow sprites and the dark night silhouettes as they are.

**Flag: ☁ build, 🖥 check.** Duet builds it on branch `m3c-polish` as a PR. The PC session then looks at it in the browser, benches it and merges. The look is visual, so the owner judges it.

## Read first
- `CLAUDE.md` (stack, hard limits, code map), `milestones/3b-cast.md` (Result and Working notes), `DECISIONS.md` (the M3b entry).
- The sim is untouched: everything here is render-only, so `node tools/headless-raid.ts 6` must still print `ac0477c8 cd7dd76b 27f2bef8 d05e02ea 9287f0ba 3375d3fa`.

## 1. Slightly less pixelated
- `src/render/look.ts`: `LOOKS['pixel-fine'].pixel` 2.5 → **2** (CSS pixels per game pixel).
- The pixel pass quantises colour to 14 steps per channel for both pixel looks. Give each look its own step count (a `steps` field on `LookDef`, passed as a uniform): **pixel-fine 20**, chunky `pixel` stays 14.
- Owner check: is the new size the right amount, or should it go to 1.75?

## 2. Torches in the hand
The problem: a torch is a separate brown box, put 0.38 m beside a raider at 1.35 m (`src/render/unitView.ts`, the `torchesOn && u.id % 3 === 0` branch). The GPU skins the hands, so the CPU doesn't know where the hand is, and the box floats beside the body.

The planned fix, worked out on the PC: **a baked torch-bearer variant whose left arm is pinned in a raised "carrying a torch" pose**, so the torch rides the hand and its tip is at a known spot.
- `tools/bake/quaternius.ts`:
  - Add `pinArm?: 'torch'` to `QuaterniusBake`.
  - In `poseAt`, after the clip's channels are applied, override `upperarm_l`, `lowerarm_l` and `hand_l`, one at a time, recomputing world matrices after each.
    - Desired world rotation = `chestDelta · Q · bindWorldRot(bone)`.
    - `chestDelta` = `spine_03`'s animated world rotation × the inverse of its bind world rotation.
    - `Q` = `setFromUnitVectors` from the bone's bind direction (joint → child joint, from `skelBind`) to the target direction.
    - The hand uses the forearm's `Q`.
    - The new local rotation = the inverse of the parent's world rotation × the desired rotation.
  - Target directions, from the body frame:
    - outward `side` = normalize(J(upperarm_l) − J(upperarm_r));
    - upper arm ≈ 0.75 down + 0.45 forward + 0.3 side;
    - forearm ≈ 0.55 forward + 0.75 up + 0.15 side.
  - Tune by eye.
- `tools/bake/gear.ts`:
  - Add a `torch` kind on `hand_l` at the grip origin.
  - It points along `inverse(Q_forearm) · up`, so it stands upright once posed. Compute this in the bake and pass it in through an optional `BodyFrame` field.
  - Build: a ~0.55 m wooden handle from 0.15 m below the grip, a dark cloth-wrapped head and a small orange-yellow flame cone.
- `tools/bake-characters.ts`:
  - Add a `raider-torch` entry: the raider's parts, `gear: [axe on hand_r, torch on hand_l]`, `pinArm: 'torch'`.
  - Print the torch tip's position in the output model space (after `fix`), averaged over the run and chop frames.
- `src/render/unitView.ts`:
  - Add `raider-torch` to `CHARS`.
  - At night, torch-bearers (`u.id % 3 === 0`) are drawn with `raider-torch` instead of `raider`. By day they stay plain raiders.
  - The glow point = that printed tip, rotated by the unit's yaw quaternion `q`, plus `pos`.
  - Remove the floating torch box.
- **Blocker for a cloud build:** the bake reads `reference/packs/quaternius/` (gitignored, about 390 MB of CC0 zips from itch.io: `quaternius.itch.io/universal-animation-library`, `/universal-base-characters`, `/modular-character-outfits-fantasy`, the Standard downloads). If Duet can't fetch them, it writes the code and leaves the bake (`node tools/bake-characters.ts --only=raider-torch`) for the PC session.
- Check: run line-ups at night in the dev server, using `__lanternfall.extras` with raiders in the run and chop clips. The torch must sit in the fist and stand roughly upright, and the glow must sit at its tip.

## 3. A more natural world (the feel of Manor Lords, an original look)
Aim: soft natural light, muted earthy colours, haze in the distance, rolling wooded hills around a flat valley. Everything stays code-built and render-only, with hash-placed render randomness (never the sim's).
- **Light and colour:**
  - ACES filmic tone mapping on the renderer. In the pixel pass, include `<tonemapping_fragment>` before the colour steps. It renders into a linear HalfFloat target, so tone map in the blit, not in the materials.
  - Retune the sun, hemisphere light and exposure: warm low sun, blue-grey sky light, brown-green bounce.
  - Desaturate the season grass palette (`SEASON_GRASS` in `src/render/city/ground.ts`) toward olive and straw.
- **Sky and haze:**
  - A gradient sky dome (zenith → a paler horizon) driven by `setClock`.
  - Fog colour = the horizon colour.
  - Exponential haze, so distant hills fade blue-grey.
- **Terrain:**
  - Replace the flat `wild` plane in `src/render/scene.ts` with a displaced ring mesh: flat (y 0, just below the valley floor) up to about 6 m past the valley edge, then gentle hills.
  - The hills rise with distance and use value noise from `hash2`, up to about 40–60 m at the far edge, so ridges show on the horizon.
  - Vertex colours: meadow, darker under forest, dry patches.
- **Forest:**
  - Place trees by a low-frequency forest-density noise (woods and clearings, not an even scatter), set on the terrain height.
  - About 1,500–2,000 trees, varied sizes, more pines.
  - Add bushes at forest edges.
  - Keep one InstancedMesh per part (crowns tinted by season, as now).
- **Valley ground:**
  - Large-scale meadow colour variation in the ground texture (patches, not per-tile noise only).
  - More grass tufts, with per-instance colour variation (`setColorAt`). Keep the up-facing normals and no depth writes (from M3b's QA).
- **Budget:** the pixel-fine GPU ms at 500 units must stay under M3's 0.58 (M3b: 0.45). Draw calls may grow by a few. The ground repaint must stay keyed on path ends (M3b fix).

## Done when
- `npm test`, `npm run typecheck`, `npm run build` pass; the headless-raid hashes are unchanged.
- The PC session:
  - reruns `tools/crowd-bench.js` (pixel-fine at 500 / 1,000 / 2,000) on the preview build at 4× CPU;
  - retakes the 4 pixel-fine shots in `milestones/3b-shots/` (same `__shot` setup, state hash `409951ac`; the setup is in `3b-cast.md`'s Result) into a new `milestones/3c-shots/`;
  - runs screenshot-only QA;
  - runs `node tools/make-picker.ts milestones/3c-shots`.
- **Owner playtest:** look at the new shots, then play a night raid. Report:
  - whether the pixel size is right;
  - whether torches look held;
  - whether the world feels natural enough, and what still looks "gamey".

## Open questions
- None blocking: build on the numbers above. If the tone mapping makes the night too dark, lift the night ambient light again rather than changing the silhouettes (the owner likes them).

## Result
Built by Duet on 2026-12-14, branch `m3c-polish`, as a PR (not merged). Not seen in a browser: the cloud computer has no browser with WebGL, so nothing here has been looked at in the game. The 🖥 checks below are all still to do.

- **1. Finer pixels:** `pixel-fine` is 2 CSS px per game pixel (was 2.5) with 20 colour steps per channel; chunky `pixel` keeps 14. `LookDef.steps` goes to the blit as a uniform.
- **2. Torches in the hand: code done, bake not run.** `reference/packs/quaternius/` can't be fetched from the cloud (itch.io is blocked), so `public/units/raider-torch.bin` doesn't exist yet.
  - `tools/bake/quaternius.ts`: `pinArm: 'torch'` pins `upperarm_l`, `lowerarm_l`, `hand_l` in `poseAt` as planned (chest delta · Q · rest world rotation, one bone at a time, world matrices recomputed after each). Q is worked out in the rest pose's world frame; the body-frame targets are converted into it from bind space. The bake prints the torch tip in model space, averaged over the run and chop frames.
  - `tools/bake/gear.ts`: a `torch` kind on `hand_l` at the left grip, along `BodyFrame.torchDir` (= inverse(Q_forearm) · up, back in bind space): a 0.57 m handle from 0.15 m below the grip, a cloth head and a two-cone flame.
  - `tools/bake-characters.ts`: `raider-torch`, the raider's parts, axe on `hand_r`, torch on `hand_l`.
  - `src/render/unitView.ts`: `raider-torch` in `CHARS`; at night every third raider draws as it, and the glow sits at `TORCH_TIP` turned by the unit's yaw. `TORCH_TIP` is an **estimate** (−0.32, 2.0, 0.33) until the bake prints the real one. **If `raider-torch.bin` is missing, torch-bearers fall back to the plain raider and M3b's loose torch box**, so the game runs either way. Extras take `kind: 'raider-torch'` for the line-up check, and glow at night.
  - **PC:** `node tools/bake-characters.ts --only=raider-torch`, copy the printed tip into `TORCH_TIP`, then the line-up check. The arm targets are untested numbers: tune them by eye.
- **3. A more natural world** (render-only; the sim and its hashes are untouched):
  - **Light and colour** (`src/render/scene.ts`, `look.ts`): ACES filmic tone mapping at exposure 0.9 (fitted so mid-tones stay about where M3b had them; highlights roll off). The pixel looks tone map in the blit, before the colour steps. Warm sun well to the south and lower (longer shadows), blue-grey sky light, brown-green bounce. Night: hemisphere 1.05 → 1.55 and moon 0.95 → 1.25, because the filmic curve darkens the deepest tones; silhouettes are otherwise as they were.
  - **Sky and haze:** a gradient sky dome around the camera (zenith → paler horizon, soft glow toward the sun) set by `setClock`; FogExp2 haze (0.0021) in the horizon colour. Camera far 1,200 → 1,300.
  - **Terrain** (`src/render/city/terrain.ts`): one displaced grid (15.6K vertices, 28.7K triangles, one draw) replacing the flat wild plane. Flat at y −0.03 for 6–12 m past the valley edge (the foot line wanders), then a slow climb with weathered hills on it (derivative-damped "eroded" fractal noise, domain-warped), whose relief grows from ~7 m near the town to ~50 m far out. Measured around the valley: average 4 m at 40 m out, 9 m at 80, 16 m at 150, 27 m at 250, 44–49 m at 400–600 (peaks 56–63 m). Vertex colours by season: meadow, dry patches, forest floor under the woods, rock on steep faces. The overhead camera now stays 2.5 m above the hills.
  - **Forest** (`src/render/city/forest.ts`): 2,000 trees by a low-frequency woodland density (woods and clearings, felled near the town, thinner on high ridges), seated on the terrain, bigger deep in the woods, leaning a touch. Near (to 55 m out): 700 full trees with shadows (about 64% pines), plus stumps by the edge. Far (55–220 m): 1,300 simple one-mesh trees without shadows. 700 bushes along the woods' edges. Season tints as before, desaturated a little.
  - **Valley ground** (`ground.ts`): olive and straw grass (`SEASON_GRASS`, now in `terrain.ts`), large dry and lush patches from the same noise as the hills (no seam at the valley edge), a soft ~10 m brightness swell; tufts 1,000 → 2,200 with per-instance colour from their patch (still up-facing normals, no depth writes). Outside rocks sit on the terrain. The repaint is still keyed on path ends.
  - **Budget, unmeasured:** draw calls +4 (terrain, sky dome, far pines, far oaks, bushes; minus the wild plane). Forest triangles about 225K (M3b: about 120K), of which near trees in the shadow pass about 110K (M3b: all 760 trees cast). The pixel-fine target is 1.56× the pixels of M3b (2 px instead of 2.5), which costs GPU time too. **If the bench goes over 0.58 ms at 500 units**, the first things to cut are `FAR_TREES` and the pixel size (back to 2.25).
- **Checks run in the cloud:** `npm test` (27 tests: the 23 sim tests and 4 new terrain tests: flat valley and band, far heights, purity, no woods at the edge), `npm run typecheck`, `npm run build` pass. `node tools/headless-raid.ts 6` still prints `ac0477c8 cd7dd76b 27f2bef8 d05e02ea 9287f0ba 3375d3fa`.
- **Terrain preview:** `node tools/terrain-preview.ts` (and `--before`) draws the land with a software height-field ray caster into `milestones/3c-terrain-preview/`: views north and east from the valley, before and after, and a top-down map. It is **not** the game's renderer (no pixel pass, no buildings, woods drawn as a canopy layer, M3b's trees as blocks); it shows the shape of the land and the haze only.

**Left for the PC session:** the raider-torch bake and `TORCH_TIP`; the arm tuning and line-up check; `tools/crowd-bench.js` (pixel-fine at 500 / 1,000 / 2,000, 4× CPU, preview build); the 4 shots into `milestones/3c-shots/`; screenshot QA; `make-picker`; a look at night brightness under the filmic curve; the owner's playtest.


## Round 2 (owner's feedback on the shots, 2026-12-14)
Owner, after the first shots: "don't just have the build plate look there should be able to be stuff around where you build as you expand buildings will get rid of trees. You should also be able to build the roads and there should be hills and valleys, Groves of trees and planes and rock areas and such. Resource nodes should be a thing. There should be multiple types of trees. You should have to have free workers to actually build stuff". Then: "Make it so when traveling places the villagers default to traveling in the road", and "Make it to their store, houses, and villagers have to transport goods in between places using carts".

Answers sent with defaults (no reply, so the defaults stand): build anywhere, stone footings on slopes; cleared trees give no wood until M5; roads free, dragged, removed with Demolish, block nobody, villagers faster on them, no raider bonus; rocky patches are scenery now, quarry nodes in M5.

**Built here (branch `m3c-polish`, PR 2):**
- **Roads in the sim** (save v3, migration v2 → v3 with a test): `SimState.roads` (sorted tile indices) and `roadRev`; a `road` command dragged like a wall (`roadPlan` skips buildings and existing road); free; Demolish on a bare road tile takes it up; a building placed over road replaces it. Villagers walk 1.4× faster on road (`ROAD.villagerSpeed`) and their flow field costs a road step 3 against 10 for open ground (`ROAD.stepCost`), so they go out of their way to join a road and leave it near where they're going. Raider and ram fields ignore roads. Road tool is key 7 on the build bar (Demolish is 8); its ghost is a flat slab on the ground.
- **The valley is no longer a plate** (`terrain.ts`, render-only; the sim grid stays flat): `valleyRelief` adds weathered knolls and dips and a slow tilt, calmer round the keep. Valley heights −2.2 to 3.7 m, max slope 0.32 per m (average 0.065); the worst 2×2 site spans 1.26 m. The hills sit on top of the relief past the edge band. `groundAt` is a 1 m height table for units.
- **Buildings sit on the land:** each one stands at the highest ground under it, on a stone footing down to the lowest (`footingSpan` in `townView.ts`). Walls and gates take the same rule tile by tile, so drag-walls follow slopes. The build ghosts, wall ghosts and road ghosts sit on the ground; the mouse picks the ground under it (a few plane steps against `groundAt`).
- **Groves, meadows and rocky areas in the valley:** woodland density now reaches into the valley as groves (none within 16 m of the keep), about 48% of the valley wooded; `rockiness` gives stony patches with boulders (about 13%); open meadow between. Ground colour adds forest litter and stony tints. 520 trees, 260 bushes, 180 boulders inside the valley.
- **Five tree kinds** (`nature.ts`, `forest.ts`): pine, spruce (taller, on higher ground), oak (in low stands), birch (white trunks in their own stands), and dead snags (2%). Oak and birch lose their leaves in winter.
- **Clearing:** a building, wall or road removes the valley trees, bushes and boulders on its tiles, and worn paths clear them too. This is render-only and per session (it resets on reload, and a demolished building doesn't grow trees back), because trees aren't sim objects yet. When M5 makes trees resource nodes, clearing moves into the sim.
- **Units on the land:** villagers, raiders, rams, arrows, torches and line-up extras stand on `groundAt`.

**Moved to later milestones (owner's wishes written into their rows in `GAME_DESIGN.md`):**
- M5: construction needs free workers (builders); resource nodes (trees for woodcutters, stone and ore deposits for quarries and mines, nodes run out); felled trees give wood once trees are sim nodes; storehouses, and villagers haul goods between work sites, stores and houses in carts that use the roads.
- M6: groves, rock areas and resource nodes placed per region by the valley generator.

**Checks run in the cloud:** `npm test` (all pass, including the new road tests and the reworked terrain tests: gentle valley, edge band, groves clear of the keep), `npm run typecheck`, `npm run build`. Raid stats are identical to before roads per seed; the hashes changed only because the state has two new keys (`roads`, `roadRev`): stripping them reproduces the old hashes exactly. New `node tools/headless-raid.ts 6` hashes: `9837464d 37bf344e 4fbc76ff bb7d996b b23236f3 9c397e2b`. Night run and `node tools/siege-check.ts 4 40 --quick` unchanged apart from timings ("All runs as expected").

**Screenshots** (software WebGL in the cloud, about 12 fps there, which says nothing about real speed): `/mnt/project-files/lanternfall/m3c-screens/round2/` (outside the repo).

**Left for the PC:** everything in the Result above, plus the bench with the valley forest (about 960 more instances inside the valley; if over budget, cut `VALLEY_TREES` first), and a feel check of the road tool and picking on slopes.


## Round 3 (owner's asks, 2026-12-14)
Owner: "Make the houses and walls look better", "Also make sure the trees have variants based on the seasons", and "Make the trees and grass and allat more detailed, again think manner lords" (Manor Lords as a mood reference only; nothing copied). All render-only: the sim, saves, footprints and pathing are untouched.

**Built here (branch `m3c-polish`, PR 2):**
- **Houses** (`buildings.ts`): stone plinths; timber framing with sole and wall plates, corner posts, mid rails, studs, curved-look braces and a St Andrew's cross on the gable ends; jettied upper floors with joist ends; planked doors with frames and steps; glazed windows with mullions, shutters and flower boxes; coursed thatch (3 layers) and tile (6 layers) roofs with ridges, plastered gables with king posts; stone chimneys with caps and pots. Extras per variant: a lean-to at the back, a little roof over the door, or a dormer. Four variants now (cream thatch, white tile with dormer, ochre thatch with lean-to, pink tile with lean-to).
- **Walls** (`buildings.ts`, `kit.ts`, `townView.ts`): stepped plinths with a moss band, staggered ashlar courses in three tones, a wall walk and string course, parapets on both faces with capstones, merlons with arrow slits and corbels, arrow loops with weather stains. A taller pier stands at every corner, T and end of a wall run (`wallPier`). Stone is a lighter, warmer grey.
- **Seasons** (`forest.ts`, `nature.ts`, `ground.ts`): every crown, bush and fern takes its own colour from a per-season palette: fresh light green and some white and pink blossom on bushes in spring; full greens in summer; oaks orange, red, gold and brown, birches gold, and about 12% of broadleaves already bare in autumn, with orange-brown leaf litter on the ground; oaks and birches bare in winter, snow on the tiers of pines and spruces, snowy far woods, brown bracken and bushes. Snags stay as they are. `viewSeason(season|null)` in the dev hook shows a season without changing the sim.
- **Nature detail:** oak crowns as ten layered lumps (dark inner masses, lighter outer lumps), birches airy with small hanging lumps, pines in six jittered tiers; grass as eight-blade clumps (5,000, up from 2,200 three-blade tufts); about 1,400 wildflower heads in drifts, coloured by season (few in autumn, none in winter); about 1,200 ferns in drifts under the woods' edges; a light wind sway on crowns, bushes, ferns, grass and flowers in the vertex shader (`wind.ts`, no CPU cost).

**Budget, unmeasured:** triangles in the test town view went from about 680K to about 1.16M; draw calls 58 to 63 (ferns, flowers, wall piers, the fourth house, snow on pines and spruces only in winter). Roughly 240K of the new triangles are grass, 115K ferns, 110K flowers, the rest houses, walls and crowns. My guess is 1 to 3 ms more GPU time per frame on the Neo, mostly from the grass and flowers drawn without depth writes. **If the bench goes over budget, cut in this order:** grass `TUFTS` (5,000 to 3,000), flowers (`FLOWERS` 1,400 to 700), ferns (`FERNS` 900 to 450), oak crown lumps (10 to 6), then the house extras.

**Checks run in the cloud:** `npm test`, `npm run typecheck`, `npm run build` pass. `node tools/headless-raid.ts 6` hashes unchanged: `9837464d 37bf344e 4fbc76ff bb7d996b b23236f3 9c397e2b`; night run and `node tools/siege-check.ts 4 40 --quick` unchanged apart from timings ("All runs as expected").

**Screenshots:** `/mnt/project-files/lanternfall/m3c-screens/round3/` (outside the repo): before and after for houses and walls, a south wall close-up, one per season, autumn and winter close, and a close and a mid nature shot.

**Left for the PC:** the bench on the preview build (4× CPU, 1280×800, pixel ratio 2) with the cut list above if it's over; a look at the houses and walls in first person; whether the wind sway reads as wind or as wobble in the pixel look.


## PC to-do after the merge (PR 2 merged to main 2026-12-14)
Rounds 1 to 3 were built and checked in the cloud only. On the PC, after `git pull` on main:
1. **Torch bake:** `node tools/bake-characters.ts --only=raider` with the Quaternius packs to make `raider-torch.bin`, then set `TORCH_TIP` and check the arm and line-up.
2. **Speed test with the new detail:** `npm run build`, `npm run preview`, Chrome at 4× CPU, 1280×800, pixel ratio 2; `tools/crowd-bench.js` (pixel-fine at 500 / 1,000 / 2,000) and `stats()` over the test town with the valley forest. Over budget: cut in Round 3's order (grass, flowers, ferns, oak lumps, house extras), then `VALLEY_TREES`, `FAR_TREES`, pixel size.
3. **First-person look** at the new houses and walls (street camera and the general).
4. **Breeze check:** does the sway read as wind or as wobble in the pixel look? If wobble, lower the `sway` amounts in `forest.ts` and `ground.ts`.
5. **Night brightness** under the filmic curve; the 4 shots into `milestones/3c-shots/`, screenshot QA, `make-picker`.
6. **Owner playtests** for rounds 1 to 3: pixel size and torches; the valley, roads (key 7) and picking on slopes; houses, walls, seasons and nature.
7. **Round 4 quality levels:** the same speed test at Low, Medium and High (`?quality=` or the ⚙ menu). If High holds 60 fps, set `DEFAULT_QUALITY = 'high'` in `src/render/quality.ts`; if Medium doesn't, cut it toward Low (grass first, then the forest floor counts in `forest.ts`). Look at the yards and forest floor in first person.


## Round 4 (owner's asks, 2026-12-14, branch `m3c-quality-details`)
Owner: "Add quality setting. Also add a few more details in the town area itself and stuff like dead logs in the forest".
- **Graphics quality** (`src/render/quality.ts`): Low, Medium, High in a settings menu (the ⚙ button beside the speed buttons), saved in local settings. `?quality=low|medium|high` overrides it for a run; dev hook `__lanternfall.setQuality(name)`.
  - **High:** everything (the round 3 look).
  - **Medium (default):** about half the grass and flowers, everything else on. Default until the Neo bench shows High holds 60 fps.
  - **Low:** no grass, flowers, ferns or forest floor; no breeze; simpler oak and birch crowns; a third of the far trees; half the yard props; 1024 shadow map.
- **Town detail** (`src/render/city/townProps.ts`, render only): yards around buildings, placed by a stable hash on free tiles near each one (not on roads, buildings or worn paths), so they move aside when you build or lay a road. Houses get woodpiles, vegetable gardens, laundry lines, barrels and crates, and one house in four a well; the woodcutter gets log piles and a cart; the quarry stone blocks; the keep a small market (stalls, goods, hay, a well). Lantern posts stand beside about a quarter of the road tiles and glow at night. Dev hook `propCount()`.
- **Forest floor** (`forest.ts`, `nature.ts`): fallen logs (tilted to the slope, with moss and fungus), branch litter, mushroom clusters (hidden in winter) and mossy rocks, in the woods outside and in the valley groves; cleared under buildings and roads like bushes.
- **Triangles in the test view** (summer, nature view, `stats()`): High 1.92M / 88 draws, Medium 1.75M / 88, Low 0.96M / 79. Cloud fps (software WebGL) is not a measure.
- **Checks:** `npm test`, typecheck and build pass; `headless-raid 6` hashes unchanged (9837464d 37bf344e 4fbc76ff bb7d996b b23236f3 9c397e2b), night run fine, `siege-check 4 40 --quick` all as expected. Shots in the project folder `lanternfall/m3c-screens/round4/`.

**Left for the PC:** the Neo bench at each level (preview build, 4× CPU, 1280×800, pixel ratio 2); if High holds 60 fps make it the default in `quality.ts`, and if Medium doesn't, cut it toward Low (grass first, then the forest floor counts in `forest.ts`). A look at the menu and the yards in first person.

## Round 5 (owner's asks, 2026-12-14, branch `m3c-light-motion`)

Owner: "Make it so the lanterns and torches throw real light and do the troops, villagers, and raiders don't intersect with stuff. Also tune, the animations and speed of the Raiders because it's all messed up right now." Then: "Running animation is too slow and exaggerated, Maybe more like walking if that makes sense. Make sure that raiders and armies alike use tactics." and "Jitter alot".

Everything here is render-only: raid hashes match main exactly (`headless-raid 6` and `3 12 --night`), 45 tests pass, `siege-check 4 40 --quick` 12/12 as expected.

- **Why the run looked wrong:** raiders move at 1.7 m/s but played the jog clip (its feet travel ~3.55 m/s) at full speed: big strides, little ground covered, sliding feet. Measured from the baked clips: Walk_Loop ~0.97 m/s, Jog ~3.55 m/s.
- **Fix:** `src/render/motion.ts` picks the clip and playback rate from the drawn ground speed (`gait`), so feet match the ground. Raiders now always walk (a brisk walk, rate ~1.75); villagers walk, and jog only above 2.6 m/s on roads. `crowd.ts`'s per-instance `anim.w` is now a playback rate.
- **Why they jittered** (`tools/jitter-probe.ts`): per tick, 4% of raider moves reversed direction and 4.7% turned over 30°; raiders at a wall drift from the crowd push, so the old code saw them as "moving" and played the run clip in place instead of swinging; facing came from each tick's step, so it snapped about once a second.
- **Fix:** drawn position eased toward the sim's, velocity from a smoothed average, facing eased (and toward the building or the general while attacking), the wall swing phase-locked to the sim's hit ticks (the axe lands on the hit), and a raider pushed back out of reach waits instead of swinging at air.
- **No clipping:** each drawn unit carries a small render-only offset that keeps it out of trees, bushes, logs, rocks, yard props, buildings (gates open for villagers and the general) and other units, easing back onto the sim's path. Dev hook `clipCheck()`: in the shots, units at the sim's own spot sat inside something 3–10 times per scene (up to 0.73 m deep); as drawn, 0. The first-person camera uses the same offset.
- **Light:** `src/render/nightLights.ts`: a fixed pool of real point lights (Low 0, Medium 6, High 12, `QUALITY.lights`) follows the lanterns, lantern posts and raider torches nearest the camera, fading as they hand over; torches flicker. Every other source gets a warm additive pool on the ground, so Low still reads as lit. Lights stay in the scene at zero by day so nothing recompiles at dusk.
- **Tactics:** owned by M7 (squads) and M8 (raids and siege director); the owner's ask is written into both rows of `GAME_DESIGN.md`. The clump at the gate is the sim, not the drawing: every band's flow field picks the gate as the cheapest way in (siege-check: all layouts lose the gate first). Suggested first steps for M8: gather out of tower range, then split between the gate and the weakest wall stretch; spread along a wall by more than `BREACH_SPREAD`; torch-bearers and archers hang back; the band falls back when it loses half. These change raid outcomes and hashes, so they wait for M8.
- Shots and strips: `/mnt/project-files/lanternfall/m3c-screens/round5/` (walk and attack before/after as PNG strips and GIFs, night High/Medium/Low, raid torches, gate crowd).

### PC to-do (round 5)
- Frame time with the lights at night on each quality level (`__lanternfall.nightLights()` shows lights and pools in use); if Medium misses 60, drop it to 4.
- Does the brisk walk feel right, and is the axe swing on the hit?
- First person: walk past trees and props and check the camera doesn't snag or jump.
- A new raider model is being made (owner, 2026-12-14). When it lands, redo the gait numbers for it: measure its walk clip's foot speed (`CLIP_SPEED` in `src/render/motion.ts`) and its attack impact frame (`ATTACK`), then retake the walk and attack strips.
- Raiders read very dark even in torchlight (dark clothes and the colour steps); say if they should catch more light.

## Status check (2026-12-14, PC)
- Torch bake: done in 4b (`raider-torch.bin`, `scout-torch` too). PC to-do 1 is closed.
- Still open: PC to-do 4 and 5 (breeze, night brightness, shots, screenshot QA), the night-light frame time per quality level, the first-person camera near trees and props.
- Still open: `CLIP_SPEED` and `ATTACK` in `src/render/motion.ts` date from before the code-built cast; round 5 asks for them to be re-measured on the new raider.
