# 11 part B: flags (2026-12-24)

Rendering only. Nothing under `src/sim/` changed. Branch `claude/m11b-flags-f9624d`, from `6e0c6f7`.

## What was wrong
- **Blurry:** the graphics card's own half-size copies of the crest averaged it into mid-tones. A town flag is only about 24 to 36 pixels wide in the pixel look, so it always drew from those copies.
- **Stretched:** flags were 1.5 to 1.7 times as wide as tall, and looking down squashes the height further. The wave slid the cloth sideways without shortening it.
- **Squad banners:** the baked cloth was a plain cross on four stiff strips, not the crest, and the far-off bearer had no cloth at all, only a pole.

## What changed
- The crest is drawn afresh for each size: clean dyes, and a bolder symbol with no thread when small.
- Flags are 1.25 times as wide as tall. All sizing is inside `flag()` and `hung()`; no calling model changed.
- One wind for everything: gentle ripple in calm, deep fast snapping in a storm, easing over about 1.6 s with gusts. The cloth's length is kept, so it no longer stretches.
- Bearers near and far carry a waving crest flag and streamer, built when the body loads. The baked files are untouched.
- Warlords' flags wave the same way; their painted-on folds are gone.

## Where things are
- `src/render/crestArt.ts`: `crestSizes`, `drawCrest`, `stamp`, `BOLDER`, `SMALL`, `ASPECT`. `src/render/crest.ts`: `texture()` hands those sizes over as mipmaps.
- `src/render/bearerFlag.ts`: `flyBanner`, `FLY_GLSL`, `BANNER_AT`. `src/render/crowd.ts`: calls it, `CROWD_FLY`.
- `src/render/city/moving.ts`: `flagAt`/`FLAG_GLSL`, `clothSwing`/`CLOTH_GLSL` (change both of a pair), `flag`, `hung`. `townMaterial.ts`: their vertex shader.
- `src/render/city/wind.ts`: `uCloth`, `windOf`, `setBreeze`, `tickWind`; `scene.ts` `setWeather` sets the breeze.
- `src/render/lordBanners.ts` (`PIECE`), `bannerView.ts`: warlords' flags.
- `test/flags.test.ts`; `tools/town-clip.ts --wind=0..1`.

## Checks
- Typecheck and build pass. `node tools/clip-check.ts --quiet`, all three parts: PASS. It now skips `tower` with `brazierTop`, because the old `tower` model is never drawn.
- `npm test` (run in four parts): one test still fails, and it fails the same way on `6e0c6f7`: `catalog: everything the army carries is listed` (the bearers' `banner` has no entry). `m9l-fix-and-balance` adds it; left alone here.
- `src/data/generalGear.ts` was out of date since `298de8a` and is rebaked. Only the fishing rod's line differed: the same 650 triangles, a few at one tip stored with their corners in another order. The builder gives the same file every time, and it matches 9l's. Why `298de8a` stored the other order isn't known.
- `test/crest.test.ts` failed on `298de8a` because the far bearers had no cloth; `flyBanner` gives them the crest, so it passes.
- Looked at in the production build: fish, crown and oak crests; all four warlords; calm and storm; near and overhead.

## Not checked
- Motion was judged from stills and by test, not watched. No frame-time comparison: one reading after was 154 fps on the owner's PC, not slowed down to a MacBook's speed.
- `clip-check --town` already failed on `6e0c6f7` (629, 409 and 370 problems for seeds 1 to 3) and was not run again on the final version.
- At very small sizes a crest is a clear shape in clean colours, not always a readable fish.
- The rider's flag is edge-on in the saved pictures; it was seen face-on only during the work.

## Merging with `m9l-fix-and-balance`
Tried in a throwaway copy. `crest.ts` and `crowd.ts` conflict; so does `tools/whole-game.ts`, with or without this branch. The resolved copy typechecks and builds, and each squad (a hired company too) shows its own crest. In that branch's crest test, `!/archer|bearer/` must become a check for `archer` only, because bearers now show the crest.

## Pictures (`11-shots/`)
`flags-before.png`, `flags-after.png`, `flags-compare.png` (top before, bottom after), `flags-crown-oak-storm.png`, `flags-warlords.png`, `flags-crest-sizes.png`.
