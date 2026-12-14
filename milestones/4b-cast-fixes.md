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
