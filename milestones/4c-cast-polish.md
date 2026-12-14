# 4c: cast polish (branch `4c-cast-polish` from `cast-model-fixes`, PR into `cast-model-fixes`)

Built by Duet, 2026-12-14. Render and bake only: the sim isn't touched.

## Status
All four changes are in, re-baked and checked. Browser-only checks are left for the PC (list below).
The `game-design` and `working-efficiently` skills aren't in the repo or loadable from this session, so the work followed `CLAUDE.md`, `milestones/4b-cast-fixes.md` and the owner's spec.

## The owner's decisions (4b open questions 2–5)
1. Voxel look "too voxeled": draw the low-poly people in it; keep only the world as voxels; stop writing and loading `-voxel.bin`.
2. Carry angle: 45° reads as dangling. 30° for raiders and knights, 40° for villagers; the general as he is.
3. Smaller files: write each unique frames block once (`frames-<hash>.bin`), named in the header; the loader fetches each once. Float16 optional if the skin check holds.
4. Torch-bearers: only reavers and scouts (the bodies baked with a torch). A brute or chief keeps his body and carries no torch.

## What changed
1. **Voxel look, low-poly people.**
   - `src/render/unitView.ts`: `setKit` loads `units/<name>.bin` for every look, once (a promise memo), so switching looks keeps the crowds as they are.
   - `tools/bake-characters.ts`: no `voxelize()` call (also not for `--kaykit`); `voxelize()` stays in `crowdFile.ts` with a note.
   - The 16 `-voxel.bin` files are deleted (6,482,888 bytes).
   - `src/dev/castView.ts` and `cast.html`: the `vox=1` option is gone (no files to load).
   - Unchanged: `look.ts` still gives the voxel look `kit: 'voxel'`, which the world (`scene.ts`, `townView.ts`, forest, ground, props) still uses.
2. **Carry angle.** `tools/bake/cast.ts`: `carryAim` 30 by default (raiders, knights), 40 for the four villagers. The general's three rows don't set it and weren't touched.
   - Raising the weapon turned the fist so its knuckles sat 1.2 cm (raiders) to 1.5 cm (knights) inside the thigh's core in **idle** (cast-check clearance 88–105 vertex-frames). Fix in `tools/bake/quaternius.ts`: in idle only, a carrier's right upper arm turns 4° (about the body's right axis), which moves the fist ~1.3 cm out from the thigh. Tried and dropped: a different out-lean of the aim (worse or not enough), bending the elbow ±15° (not enough), the other way 8° (4 cm into the thigh).
3. **Shared frames files.**
   - `tools/bake/crowdFile.ts`: `framesBytes` (Float16 bits or Float32), `halfRoundTrip`, `FramesRef`; `writeCrowdFile(file, baked, frames?)` leaves the frames out and writes `frames: { file, type }` in the header.
   - `tools/bake-characters.ts`: sha1 of each character's frames bytes → `frames-<10 hex>.bin`, written once; a full bake removes frames files no crowd file uses any more (an `--only` bake leaves them). Prints the Float16 check per character and the folder total. `--float` stores Float32.
   - `src/render/crowd.ts`: `loadCrowd` reads the header, fetches the named frames file once per URL (`framesCache`, a promise per file) and shares one `DataTexture` (RGBA `HalfFloatType` for Float16) between every crowd that uses it. Old files with frames inside still load.
   - Result: **5 frames files for 16 characters** (raiders + knights; raider-torch + scout-torch; villager, woman, girl; the old villager (stoop); the general's three).
   - **Float16:** worst vertex movement against Float32 over every frame of every character is **0.155 cm** (general), 0.134–0.151 cm for the crowd. The skin check (2 vs 4 influences) is unchanged: median 0.00 cm, max 0.03–0.13 cm. The texture lookup (`texelFetch`) is the same for RGBA16F, so the shader didn't change.
   - Checked by script: every crowd file's geometry (positions, normals, index, colours, bones, weights, slots, clips) is byte-identical to before; the general's frames are exactly his old frames as Float16.
4. **Torch-bearers.** `src/render/unitView.ts`: a raider bears a torch only when `id % 3 === 0` at night **and** his body has a torch version (`TORCH_BODY`: reaver, scout) that loaded. The glow uses that body's `TORCH_TIP` (no reaver fallback). Brutes and chiefs keep their bodies and get no glow. Share of raiders with a torch (ids 0–299,999 through `bodyFor`): **33.3% → 23.1%** (reaver 12.8%, scout 10.2%). The loose torch box fallback (no torch files at all) is kept and also only for reavers and scouts.
   - The bake prints the torch tip **[0.211, 1.553, 0.234]** for both torch bodies, which matches `TORCH_TIP` in `unitView.ts`.

## Sizes of `public/units`
| | Before | After |
|---|---|---|
| Total | **15,778,398 bytes (15.0 MiB), 32 files** | **5,343,614 bytes (5.1 MiB), 21 files** |
| Voxel files | 6,482,888 (16 files) | 0 |
| Low-poly crowd files | 9,295,510 (16 files, frames inside) | 4,611,734 (16 files, geometry only) |
| Frames files | – | 731,880 (5 × 146,376, Float16) |

Saved 10.4 MB (−66%). The production build copies them to `dist/units` (5.2 MB).

## cast-check (`node tools/cast-check.ts`, after the bake)
- **Weapon angle in idle, walk and jog:** raiders and knights (9 characters) **−29°**, villagers (4) **−39°**, every clip constant (was −44° / −49°). The general unchanged (sword 29°/35°/48°, bow 20°/34°/33°).
- **Clearance in idle, walk, jog and the swing: 0 for all 13 crowd characters** (before 4c: knight and captain idle 16 at 0.6 cm; after the carry change but before the 4° arm turn: 20–105 at up to 1.5 cm). Death-clip hits unchanged (hand → thigh up to 5.7 cm: the body lying on its limbs).
- **Grips:** unchanged: axe, greataxe, seax, hatchet wrap 5/8; knight and captain swords 7/8, sergeant 5/8; torches 4/8; 0 hand points inside a crowd handle.
- **Torches:** tilt 0° in every clip but death (avg 58°), lowest tip 1.35 m (swing).
- **Open edges:** as 4b (only covered rims).
- **The general's whole output is identical to before 4c** (diffed).

## Gates
- `npm test`: pass (45 tests). `npm run typecheck`: clean. `npm run build`: ok (index 706.5 kB).
- `node tools/headless-raid.ts 6`: `f63aea5a 76230863 d8ffc09e 985b18c8 49cd51da 57fc1ff6` (unchanged).
- Run with Node 22.23 in the cloud; the tests and the raid hashes also pass under Node 24.
- Not done here: no browser in this cloud session (no Chrome, and installing one was blocked), so no screenshots and no fps.

## Merging with the general weapons PR
The `general-weapons` branch (also from `cast-model-fixes`) re-bakes `general`, `general-axe` and `general-bow`. **Whichever of the two PRs merges second needs a re-bake of the general's files** (`node tools/bake-characters.ts --only=general`, `--only=general-axe`, `--only=general-bow`, or a full bake): its `.bin` files will be in the other branch's format. A full bake afterwards also removes any frames file left unused.

## PC checks (browser only, production build: `npm run build && npm run preview`)
1. `?look=voxel`: the town, trees and ground are voxels; villagers, raiders, knights and the general are the low-poly people, tinted, with weapons. Switching looks in game keeps the crowd (no reload pause, no missing units).
2. Network tab on first load: 16 crowd files and 5 `frames-*.bin` files, each fetched once; no 404s; no `-voxel.bin` requests.
3. Animation looks the same as before with Float16 frames (no jitter or swimming at `camPose('street')`, any clip).
4. Night (`viewClock(22)`, `spawnRaid({size: 30})`): glows sit on the torch flames of reavers and scouts only; brutes and chiefs keep their own bodies (fur cloak; horns and shield) and have no glow; about a quarter of the raiders carry torches.
5. Weapons in idle, walk and run point about 30° down (raiders, knights) and 40° (villagers), not touching the thigh.
6. Fps: `crowdTest(400)` on the production build, chrome-devtools `emulate` with `cpuThrottlingRate: 4`, `viewport: "1280x800x2"`, reload, `stats()`. Compare with 4b's 170 fps / avg 5.9 ms / 69 draw calls; also once with `?look=voxel` (now low-poly people: more crowd triangles than the voxel people were).
7. `cast.html?c=raider` still loads (the `vox=1` option is gone).

## Owner playtest
1. The voxel look with the low-poly people: does the mix look right, or should the voxel look go away entirely?
2. Weapon carry at 30° (40° for villagers): still dangling, or right? It's one number per character in `tools/bake/cast.ts`.
3. A night raid: about a quarter of raiders with torches, only reavers and scouts. Enough light, or should brutes and chiefs get torch bodies of their own?
4. First load on the school network: the game should start faster (5.1 MB of characters instead of 15.8 MB).

## Combined with main (Dec 14)
On the owner's "Combine them", `cast-model-fixes` (4b + 4c) was merged into a branch from `main` (round 5, M5, Pages) and opened as a PR into `main`.
- `src/render/unitView.ts`: main's version kept whole (round 5 motion, gaits and push-out, M5 carts and haulers); 4b/4c added on top (16 bodies, `bodyFor`/`tintFor`/`BODY_SCALE`, the reaver-and-scout torch rule, one load for every look, role extras). The cart and load are placed before the body's size goes into the matrix.
- `src/render/crowd.ts`: `set(i, m, clip, start, loop, rate, tints)`: round 5's playback rate, then 4b's tints. `src/dev/castView.ts` passes rate 1.
- `src/main.ts`, `CLAUDE.md`, `DECISIONS.md`: both sides kept.
- No re-bake needed (main didn't touch the bake); a re-bake reproduced every file. 58 tests pass; `headless-raid 6` gives main's hashes: 1c33aab2 fad9ba9d c1b82968 73d01b07 9f9a0078 0a0214cb.
- The `general-weapons` branch (off `cast-model-fixes`) needs main merged in after this lands, then a re-bake of the general's three files.
