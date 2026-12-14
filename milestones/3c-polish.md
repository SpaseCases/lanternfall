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
(Duet fills this in.)
