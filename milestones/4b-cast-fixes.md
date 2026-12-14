# 4b: cast model fixes (branch `cast-model-fixes`)

Owner (2026-12-13): "review the models of the people and such as they are holding their weapons wrong and have various issues with their models where there is transparent space and clipping. Also fix the latern holding issue with the raiders."
Then: build the whole cast in three.js like the general ("this is good because it matches style to the general"), "plus I want variants that would be better than downloaded", in a new session.

## Status
- **Part 1 (this session, committed on `cast-model-fixes`, not pushed):** shared bake fixes below, on the downloaded (Quaternius) bodies.
- **Part 2 (new session):** a code-built cast (raiders, torch-bearer, knights, villagers) in the general's style, with variants. Builds on part 1's tools.

## What was wrong (found with the new tools)
| Problem | Cause | Status |
|---|---|---|
| Raider "lantern" (torch) floating beside the body | `raider-torch.bin` was never baked (M3c's cloud build couldn't fetch the packs), so the game drew M3b's loose torch box | Baked. Torch pin redone (below). `TORCH_TIP` updated to (0.204, 1.555, 0.244) |
| Torch not upright: 24° off at idle, 50–60° running, 42–56° in the chop | The pin followed the chest's full lean | Arm now takes `Idle_Torch_Loop`'s pose (the animator's torch carry) relative to the chest; the wrist keeps the fist's axis straight up, turned with the chest's heading. 0° in idle, walk, run, chop and interact; falls with the body in death |
| Every hand flat and open; handles held by a flat palm | The bake folds the finger bones into the hand bone in the bind (T) pose, so the UAL clips' finger poses were lost | Each hand now keeps one finger pose from a UAL clip, baked into its vertices: `Sword_Idle`'s right fist for a held weapon, `Idle_Torch_Loop`'s left fist for a held torch/bow/shield, `Idle_Loop`'s relaxed hand otherwise (`QuaterniusBake.hands` overrides) |
| Handles not in the fist (fingers through the handle: nearest hand point 0.3–1.1 cm from a 1.6–2.2 cm handle's axis) | Grip frame guessed from the open hand's joints | Grip frame now from the curled fist: the ring the middle finger makes, axis little finger → index, centre moved to the widest empty spot of the fist. Now 0 hand points inside any handle; fist wraps 5–6 of 8 sides |
| Weapons stick straight forward at hip height in idle/walk/run | A relaxed hanging hand has its thumb forward | **Open.** Idea: a fixed wrist tilt in the carry clips so blades hang down-forward. `Sword_Idle` as the idle was tried: a wide combat stance with the blade trailing, not right for town |
| See-through holes: villager V-neck and armholes show the background | One-sided clothes with no body under them (`MeshLambertMaterial` culls back faces) | **Open.** Plan: draw back faces in `src/render/crowd.ts`, darkened like the inside of cloth; measure the cost |
| General: box gauntlets, nothing round the handle (grip check wraps 0/8) | `generalBody.ts` "curled fingers" is one box | **Open**, part 2 (the shared body kit) |
| Open edges per piece | Outfit pieces open at neck, wrists, waist; the knight's helm cylinder; the general's pauldrons and helm | Listed by `tools/cast-check.ts`; only some are visible |

## Tools (new)
- `cast.html` + `src/dev/castView.ts` (dev only, not in the build): one baked character, every clip in a row, each row from four angles, frozen at one phase. `?c=raider-torch&bright=3&clips=idle,run,chop&phase=0.35&ang=0,0.79,1.57,3.14&pitch=0.12&zoom=5&cx=0.3&cy=1.05&vox=1`. Dev server: `http://localhost:<port>/cast.html?...`.
- `tools/cast-check.ts [--only=name] [--verbose]`: bakes in memory (writes nothing, ~1 s a character) and prints open edges per piece, the torch's tilt per clip, and for every held handle: the fist's clearance, hand points inside the handle, how many of 8 sides the fist wraps, and the handle's elevation per clip.
- `tools/bake-characters.ts --only=<name> --clips=idle:Sword_Idle,... --as=_preview`: bake a preview with other UAL clips into `public/units/_preview.bin` (delete after).
- `tools/bake/cast.ts`: the cast list (moved out of `bake-characters.ts` so tools can import it).
- UAL1 clips available: `Idle_Torch_Loop`, `Sword_Idle`, `Sword_Attack`, `Walk_Formal_Loop`, `Sprint_Loop`, `Crouch_*`, `Punch_*`, `Hit_Chest`, `Hit_Head`, `Spell_Simple_*`, `PickUp_Table`, `Fixing_Kneeling`, `Push_Loop`, `Roll`, and the six used now. `QuaterniusBake.clips` picks one per slot.

## Numbers
- Triangles, before → after part 1: raider 3950 → 3951, knight 3790 → 3754, villager 3908 → 3908, general 2146, general-axe 2134, general-bow 2202 (unchanged); raider-torch new at 4017. Voxel: raider 1412 → 1436, knight 1728 → 1768, villager 1332 → 1348, general 1832 → 1776, general-axe 1812 → 1776, general-bow 1760 → 1608, raider-torch 1628.
- Skin check median 0.00 cm for all; max 3–5 cm in `Sword_Attack` on the downloaded bodies (was already so before; 0.00 on the general).
- `npm test` passes, `npm run typecheck` clean, `node tools/headless-raid.ts 6` hashes unchanged: f63aea5a 76230863 d8ffc09e 985b18c8 49cd51da 57fc1ff6.

## Owner playtest (part 1)
- At night, every third raider carries a torch: is it in his left fist and upright while he runs and swings? Report any frame where it floats or tilts.
- Do the axes, swords and hatchets look held (fingers round the handle) up close in first person?

# Part 2: the cast built in code (session 2026-12-13)

## Owner's answers (question round)
- Variants: **"Add leaders too"**: raiders reaver (hooded), brute (fur cloak), scout (leather cap), chieftain (rarer, bigger, horned helm); knights great-helm plate, open-helm mail sergeant, captain (plume, cloak); villagers man, woman, old man, young woman in a headscarf.
- Variety: **both**, distinct baked bodies plus per-person cloth, hair and skin colours picked in the shader.
- Faces: **simple faces** (eyes, brows, nose, ears as small blocks; hair, beards, hats).
- Knight colours: **"lets make it so you can customize your crest, so it takes from that. Ill do the crest elsewhere but have that in the code"**: knights' tabards, cloaks and shields take the player's crest colours at runtime (no rebake); the crest picker UI is the owner's, later.

## Plan / decisions
- Body kit `tools/bake/bodyKit.ts` (from `generalBody.ts`); roles in `tools/bake/castBodies.ts`. Every piece rides one bone rigidly except skirts and long coats, which blend pelvis → thigh (2 influences) so legs don't poke through.
- Tint slots: each vertex carries a slot byte (0 fixed colour, 1 cloth A, 2 cloth B, 3 hair, 4 skin: per instance; 5 crest field, 6 crest charge: uniforms). Slotted vertices bake a grey shade; the shader multiplies it by the slot's colour. New optional `slots` array in the crowd file; the voxelizer carries it.

## Clearance check (new, `tools/cast-check.ts` `clearance()`; capsules `CORE` in `tools/bake/bodyKit.ts`)
Every vertex, skinned every other frame of every baked clip, against an elliptic core capsule per bone (`CORE`: torso 13–14 × 9–9.5 cm half-widths, upper arm 4.2, forearm 3.5, thigh 6.2, calf 4.5 cm). Pairs two or fewer skeleton steps apart (a bone, its parent, grandparent, siblings) are skipped: they overlap at the joints by design. Counts vertex-frames more than 0.5 cm inside.
Baseline on the part-1 cast (before part 2): raider idle/walk 0, jog 15 (axe → head 1.0 cm), death 24 (arm → thigh 4.3); knight death 25 (4.9 cm); villager idle 114, walk 131 (body → spine_02 1.5 cm); **general: cloak (rides spine_03) into the pelvis core in every clip, 1.2–5.2 cm** (jog and the swing lean the chest forward and the rigid cloak swings into the hips), left gauntlet → thigh 3.2 cm. Death-clip hits are the body lying on its own limbs: expected.

## Progress (part 2)
- **Found and fixed (part-1 bug):** for code-built bodies the fist was computed before the body's height existed (height from zero vertices = −∞), so `fist.centre` was NaN and **the general's held sword, axe and bow had NaN vertices** (not drawn). The height now comes from the skeleton first (`tools/bake/quaternius.ts`, after `const frame`).
- **General's gauntlets (gate 2):** `generalBody.ts` now builds on `Body` (bodyKit); gauntlets are `Body.hand(side, …, { plate })`: plated palm plus three plated segments per finger through the kept finger pose (`BodyFrame.curled`), pushed out to the held handle's surface (`BodyFrame.grip`, radii `HANDLE_R` in gear.ts). Grip check: sword wraps **7/8** (was 0/8), bow 6/8, 0 points inside. General 2146 → 2506 tris (fingers).
- **Tint pipeline (gate 3):** `Tint`/`T()`/`SLOT` in gear.ts, `slot` per vertex through `Builder` → `quaternius.ts` → `Baked.slots` → crowd file `slots` (optional) → voxelizer → `readCrowdFile` (`tintSlot`, zeros when absent) → `crowd.ts` `TINT_PARS` (`vColor.rgb *= crowdTint()`), instanced `tints` vec4 (packed 0xRRGGBB sRGB), crest uniforms. `src/render/crest.ts` (`Crest`, `DEFAULT_CREST` blue/gold, `setCrest`), `src/render/castLooks.ts` (bodies per role with weights, `TORCH_BODY`, `BODY_SCALE`, palettes, `bodyFor`, `tintFor`). `crowd.ts finish()` hides empty crowds. `cast.html` takes `tint=N` and `crest=rrggbb,rrggbb`.
