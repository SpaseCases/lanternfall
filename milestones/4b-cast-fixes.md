# 4b: cast model fixes (branch `cast-model-fixes`)

Owner (2026-12-13): "review the models of the people and such as they are holding their weapons wrong and have various issues with their models where there is transparent space and clipping. Also fix the latern holding issue with the raiders."
Then: build the whole cast in three.js like the general ("this is good because it matches style to the general"), "plus I want variants that would be better than downloaded", in a new session.

## Status
- **Part 1 (this session, committed on `cast-model-fixes`, not pushed):** shared bake fixes below, on the downloaded (Quaternius) bodies.
- **Part 2 (done, committed on `cast-model-fixes`, not pushed):** a code-built cast in the general's style: 11 bodies, 16 baked characters with voxel copies, per-person tints, the knights take the crest. Waiting on the owner's playtest (list at the end) and an OK to push.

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
- **Bodies (gate 4):** `castBodies.ts` builds 11 bodies on the kit: reaver (hooded cowl, ragged mantle), brute (bare arms, fur mantle, long hair, beard, greataxe), scout (leather cap, quilted jack, scarf, seax), chief (mail, horned helm, braids, cloak, round shield painted in his cloth colour; rarer, ×1.1), knight (plate, surcoat, great helm), sergeant (mail coif, nasal helm, face showing), captain (plate, plumed helm, crest cloak), man (tunic, straw hat), woman (long dress, apron, bun), old (robe, hood worn down, stoop 14°), girl (kirtle, rolled sleeves, headscarf). Weights per role in `castLooks.ts`; a unit's body is a salted hash of its id (render-only). Torch-bearers: reaver → `raider-torch`, scout → `raider-scout-torch` (the others use the reaver's torch body); both tips print [0.211, 1.553, 0.234] = `TORCH_TIP`.
- **Raider hood** (owner, mid-session: "work on the hood of the raider, its pretty bad right now"): rebuilt as a lofted cowl (12 profile rows crown → collar, face opening, rolled rim, double-sided); the tail fin is gone.
- **Weapons forward in idle/walk/run:** `carryAim` turns the wrist each frame so the weapon points 45° below level (villagers 50°), forward and a little out from the chest heading. Checked: −44° to −49° in idle, walk and jog for every carrier.
- **Long dresses:** hem follows the thigh 0.9 down to the knee, easing to 0.5 at the hem (no kick-up in run); under a long dress the thigh is slim and there is no knee ball (`legs({from})`): a full thigh poked through the girl's kirtle in idle.
- **Voxel copies:** cubes sampled from blended cloth (dresses, skirts, robes) now share corners whose influences blend the cloth cubes round them (`crowdFile.ts` `voxelize`), so the cloth can't split into see-through gaps when the legs move (before: every cube rode one bone, and the woman's dress split apart in run). Every other cube rides one bone as before, so helms, armour and weapons stay crisp; **the general's voxel files are byte-identical to before** (checked with `git diff`). A first version blended every cube's corners: the QA pass saw the general's cloak streak and the chief's horns float, so it was narrowed to cloth.

## Results (part 2)
Gates: `npm test` pass, `npm run typecheck` clean, `npm run build` ok (index 706 kB), `node tools/headless-raid.ts 6` = `f63aea5a 76230863 d8ffc09e 985b18c8 49cd51da 57fc1ff6` (unchanged; the sim isn't touched).

`cast-check` (all 16):
- Grips: axe, greataxe, seax, hatchet wrap 5/8; knights' swords 7/8; torches 4/8; general sword 7/8, bow 6/8; **0 hand points inside any handle**.
- Clearance (vertex-frames > 0.5 cm into a core 3+ steps away): idle, walk, jog and the swing are **0 for 11 of 13 crowd characters**; knight and captain idle 16 at 0.6 cm (right hand on the thigh). Death-clip hits (hand → thigh up to 5.7 cm) are the body lying on its own limbs; interact hits 1.6–2.5 cm don't matter (no unit plays interact). **General unchanged on purpose:** his rigid cloak dips into the pelvis core 1.2–5.2 cm (it was like that before; kept as the owner approved him).
- Open edges: only covered openings (the inside rims of hair, helm and hat domes, pauldrons, the round shield's back, the scout's quilting bands). Torch tilt 0° in every clip but death.

Triangles (lowpoly | voxel), before → after:

| Character | Before | After |
|---|---|---|
| raider | 3951 | 3396 \| 1424 |
| raider-torch | 4017 | 3462 \| 1572 |
| brute / scout / scout-torch / chief | – | 2696 / 2806 / 2872 / 3334 |
| knight | 3754 | 2550 \| 1636 |
| sergeant / captain | – | 3604 / 2730 |
| villager | 3908 | 2504 \| 1292 |
| woman / old / girl | – | 2416 / 2368 / 3012 |
| general (sword / axe / bow) | 2146 / 2134 / 2202 | 2506 / 2494 / 2562 (fingers) |

Performance, production build (`npm run preview`), Playwright with CDP CPU ×4 and 1280×800 at pixel ratio 2 (the chrome-devtools browser was held by another session), `pixel-fine` look, overhead: empty town **164 fps**, 61 draw calls; `crowdTest(400)` **170 fps, avg 5.9 ms, p95 6 ms, JS 4.0 ms, 69 draw calls, 1.23 M crowd triangles**, GPU 0.75 ms. One InstancedMesh per character file (16 files, each hidden when empty). **Caveat:** this PC's GPU is an RX 6800 XT, so the GPU number says nothing about the MacBook Neo.

Before/after by eye (cast.html, 4 angles, close-ups; in game with `crowdTest`, `camPose`, every look, and at night): before, the raider was the downloaded Ranger with a flat hood, open hands round the axe, the villager robe split at the legs; after, all bodies have curled fists on the handle, a rounded cowl, matching style to the general, visible variety in a crowd (body, cloth, hair and skin), knights in the crest colours. Night: the glow sprites sit at the torch heads for both torch bodies.

Screenshot-only QA (Sonnet, 13 shots, no code), what it raised and what happened:
1. **Voxel look unreadable in motion** (crowd a heap of cubes; run poses lumpy; axes lost). The streaks and floating horns came from the first corner blend and are fixed (cloth only now). The rest is the look itself: 5 cm cubes can't show 2 cm handles. Owner's call (below).
2. Night: glow discs are big (M3c's sprite size, unchanged) and "9 fps": that was the dev-server pane with the raid simulated hidden; the production measurement above is the real one.
3. Weapons "dangle" (axe head near the knee, swords hanging low): that's the 45° carry chosen to stop weapons sticking straight forward. Owner's call.
4. A hairline crease on the girl's kirtle (was a thigh poking through; fixed down to the crease).
5. The knight's shield reads as a slab from the side (part-1 shield, unchanged).

## Open questions for the owner
- Should the general take the crest too (now he keeps his crimson)?
- The voxel look: keep, drop, or rework it (bigger, fewer cubes; weapons drawn as low-poly)? It doesn't read well in a crowd in motion.
- Carry angle: 45° down reads as "resting" to a reviewer; want it higher (say 25°)? It's one number per character in `tools/bake/cast.ts` (`carryAim`).
- `public/units` is now ~16 MB (32 files; was ~6 MB): every file repeats the same bone frames. A follow-up could share one frames file per skeleton (~10 MB saved).

## Owner playtest (part 2)
1. A raid by day and at night (`viewClock(22)`): can you tell reaver, brute, scout and chief apart from the overhead camera? Do the torches' glows sit on the flames?
2. The raider's hood up close (`camPose('street')`, or `/cast.html?c=raider&zoom=1.6&cy=1.2`).
3. Knights: `__lanternfall.setCrest({ field: '#7a1020', charge: '#e0e0e0' })`: tabards, shields and the captain's cloak should change at once.
4. Villagers walking: do the dresses look right in walk and run?
5. The way weapons are carried (45° down) and the voxel look (`?look=voxel`): keep or change?
6. Fps in a big raid on the MacBook.
7. Known: at night a third of the raiders (`id % 3 === 0`) carry torches, and a torch-bearing brute or chief switches to the reaver's torch body (only the reaver and scout have torch bodies), so a chief loses his horns at dusk. Say if brutes and chiefs should get torch bodies of their own.

**Follow-up:** open questions 2 to 4 and playtest item 7 were answered and built in 4c (`milestones/4c-cast-polish.md`).
