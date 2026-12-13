# Milestone 3b: a darker, less cartoon cast (🖥 PC only, Opus 5.5 high)

## Goal
Replace the KayKit chibi characters (raiders, knights, villagers) with realistic-proportion CC0 characters from Quaternius, dressed dark for raiders, and keep everything M3 built: the bake into `public/units/*.bin`, GPU-skinned crowds, the pixel-fine look, the 500-unit budget.

## The owner asked for
- "pixilated fine, but i would prefer differnt raider models. Darker, less cartoon" (2026-12-13, after M3's screenshots).

## Decisions (the owner's answers, 2026-12-13)
1. **Source:** Quaternius, realistic proportions, plus the Universal Animation Library. The owner downloads the zips (no direct download).
2. **Whole cast matches:** raiders, knights and villagers all move to the same style.
3. **When:** now, as 3b in a fresh session, before M4.

## Session start (2026-12-13): the owner's new instructions and answers
- Prompt: "Download the necissary stuff yourself. Build the city itself in 3js and don't rule out doing that for other peices". So Claude downloads the packs (overrides decision 1's "owner downloads"), and the city is code-built, no downloaded building models.
- Question round answers:
  1. **City scope: every building** rebuilt from detailed code parts (keep, house, woodcutter, quarry, wall, gate, tower): stone courses, timber framing, doors, windows, tiled or thatched roofs, battlements with walkways. Same footprints, sim untouched.
  2. **Also code-built in 3b:** weapons and shields (fixed to hand bones in the bake), trees and forest (fuller pines, oaks, stumps), town props (carts, barrels, crates, fences, wood and stone piles, lantern posts), ground (worn dirt paths, grass tufts, rocks).
  3. **Raiders: hooded reavers.** Dark hooded cloaks and fur mantles over black-brown leather, faces in shadow, axes.
  4. **City palette: cozy inside, grim walls.** Warm plaster, timber, red or thatch roofs for houses; cold grey weathered stone and dark slate for walls, towers and keep.
- **Downloaded (Claude, via itch.io's free "No thanks" flow in Playwright):** `reference/packs/quaternius/zips/` UAL1 Standard (15 MB), Universal Base Characters Standard (122 MB), Modular Character Outfits Fantasy Standard (256 MB). All three license files say CC0 1.0. Extracted (no FBX) to `ual1/`, `base/`, `outfits/`. The free outfit pack has only **Peasant** and **Ranger** (male and female); knight armour is not in it, so the knight's steel is code-built plate on bones over the Ranger outfit.

## Before this session: the owner's download (superseded: Claude downloaded them)
Put the zips, unopened, in `reference/packs/quaternius/` (gitignored). Look for these on quaternius.com or itch.io (names as remembered; check the pages):
- **Universal Base Characters** (rigged humanoid bodies, realistic proportions).
- **Universal Animation Library** (UAL 1; UAL 2 optional): clips on the same rig.
- **Modular Character Outfits, Fantasy**, or a similar medieval outfit pack for the same base characters, if it exists.

The session confirms each pack's license is CC0 (read the license file in the zip) before using it, and adds `CREDITS.md` rows.

## Read first
- `milestones/3-look-and-crowd.md` (Result and Working notes).
- `tools/bake-characters.ts`: what it assumes (one GLB holding mesh plus clips, a palette texture for colour, rigid parts on bones).
- `src/render/crowd.ts`, `src/render/unitView.ts` (the clip table `CLIP`, the per-character list `CHARS`).

## Scope
- Unzip into `reference/packs/quaternius/<pack>/` with our own script. Never run anything from inside a download.
- Teach the bake tool:
  - to take clips from a second GLB on the same skeleton (UAL), matched by bone name;
  - to colour from material base colours when there is no texture;
  - to merge outfit parts.
  Keep the KayKit route working.
- Three characters on the realistic proportions:
  - **raider:** dark hood or furs, dark leather, an axe;
  - **knight:** steel armour, sword and shield;
  - **villager:** plain clothes.
  Same 6 clip slots (idle, walk, run, chop, death, interact), mapped to UAL clip names.
- A voxel copy still bakes (the voxel look stays selectable), but pixel-fine is what's judged.
- Triangle budget: about 5,000 per character or less. If a base character is heavier, note it and propose a distance version.

## Out of scope
- Soldiers in the sim (M7), first person (M4), final art (M11).

## Done when
- `npm test`, `npm run typecheck`, `npm run build` pass. `node tools/headless-raid.ts 6` hashes unchanged: `ac0477c8 cd7dd76b 27f2bef8 d05e02ea 9287f0ba 3375d3fa`.
- Characters checked against three's own SkinnedMesh at one clip time (limbs and weapons where they should be).
- `tools/crowd-bench.js` rerun for pixel-fine at 500 / 1,000 / 2,000: GPU ms no worse than M3's 0.58 / 1.06 / 2.03, or the difference explained.
- The 4 pixel-fine shots retaken with the new cast (same `__shot` setup as M3, state hash `409951ac`), screenshot-only QA by a Sonnet subagent, and `picker.html` rebuilt (see M3 notes).
- **Owner playtest:** look at the new shots; play `npm run dev` through a night raid. Report whether raiders now look dark and menacing enough, and whether knights and raiders are easy to tell apart from overhead.

## Open questions
(none; answered above)

## Result
Done 2026-12-13, not committed until the end of this session (no push).
- **Cast:** raider (hooded reaver: near-black cloak and hood, oxblood tunic, fur mantle, axe), knight (great helm with red crest, blue tabard, mail, heater shield with a gold cross, sword), villager (hair, beard, plain clothes, hatchet), all on the Universal Animation Library. About 3,900 triangles each; voxel copies 1,300–1,700.
- **City, all code-built** (`src/render/city/`): keep, wall posts and arms (corners and runs join), gate turned to its run with open doors and a raised portcullis, towers with timber hoardings, three house variants (thatch or tile, jetty, gardens, woodpile), woodcutter shed, quarry; lantern posts, barrels, crates, fences, carts; pines, oaks (gold in autumn, bare in winter) and stumps; rocks and grass tufts; worn dirt paths from every home, work site and gate to the keep's door, and a road out of each gate.
- **Checks:** `npm test`, `npm run typecheck`, `npm run build` pass. `node tools/headless-raid.ts 6` hashes unchanged (`ac0477c8 cd7dd76b 27f2bef8 d05e02ea 9287f0ba 3375d3fa`). Skinning, two checks: (1) in the bake, each baked vertex (2 bone influences) against full 4-influence linear-blend skinning of the same retargeted pose, at 3 frames per clip: median 0.00 cm, worst 5.1 cm (raider, Sword_Attack). This measures only the loss from cutting to two influences, not the retargeting. (2) The retargeting (limbs, hands, weapons) was checked by eye in the dev server, in idle, walk, run and chop line-ups. No comparison against three's own SkinnedMesh was run.
- **Bench after the city** (same setup as the cast bench in the working notes), GPU ms:
  | Look | 0 | 500 | 1,000 | 2,000 |
  |---|---|---|---|---|
  | Pixel-fine | 0.12 | 0.45 | 0.78 | 1.47 |
  | Low-poly | 0.19 | 0.66 | 1.11 | 2.06 |
  This is no worse than M3's pixel-fine (0.58 / 1.06 / 2.03). The city adds about 0.05 ms. Draw calls are 36–38 (M3: 23–25), triangles 367K with no units (both passes counted), JS 1.6–2.8 ms.
- **Shots:** `milestones/3b-shots/` has the 4 pixel-fine shots at 2408×1506 with M3's setup (state hash `409951ac`, 14 knight extras, camera and hours the same) and `index.html` (after, and before/after with M3). `node tools/make-picker.ts milestones/3b-shots` writes a self-contained `picker.html` (gitignored); the M3 picker was rebuilt with the same tool.
- **Screenshot QA (Sonnet subagent, pictures only).** It called the result "clearly better". It found:
  - **Fixed, shots retaken:**
    - At night, walls, the keep and the raiders went fully black. Night ambient light is now 1.05, cooler, was 0.85.
    - Grass tufts read as dark speckle from above. They now have up-facing normals and no depth writes, so the pixel outline skips them.
    - Raider torches floated 0.6 m out at head height. They are now 0.38 m out at 1.35 m.
  - **Left:**
    - At night, raiders are still dark silhouettes; the torches are what mark them, which suits "menacing".
    - Torch glows close to the camera are large and banded (M3's glow sprite).
    - Raiders march in single file (the sim's pathing, not the render).
    - Torches are not in a hand: the CPU doesn't know where the GPU-skinned hand is. A torch baked onto a "raider-torch" variant would fix it, at the cost of one more crowd mesh.
- **Ground repaint** (after the advisor's review): a grid change used to repaint the whole ground, about 20 ms at 4× CPU on every wall breach. It now repaints only when a path's end (home, work site, gate, keep) or the season changes, in plain sRGB arithmetic. Measured on the preview build at 4×: a wall breach adds nothing over a normal frame, and a real repaint adds 1–3 ms.
- **Not checked by Claude:** how it feels in motion on a real screen; Safari; a real Neo's GPU.

**Owner playtest:** open `milestones/3b-shots/index.html` (before/after tab), then play `npm run dev` through a night raid. Report whether the raiders now look dark and menacing enough, whether knights and raiders are easy to tell apart from overhead, and anything in the city that looks wrong (floating, flicker, buildings you'd want to look different).

## Open questions for Milestone 4
- First-person weapons: reuse the code-built sword, shield and axe from `tools/bake/gear.ts`, built for first person, or new, more detailed ones?
- First-person arms: the Quaternius knight's arms (mail and bracer, baked) or simple code-built gauntlets?
- Does the general look like a knight (helm and blue tabard) or get a look of his own so he stands out in the crowd?

## Working notes
- **Bake restructured (2026-12-13):** `tools/bake-characters.ts` is now the runner and cast list; `tools/bake/gltf.ts` (glTF/GLB reading, PNG, poses), `tools/bake/crowdFile.ts` (format, voxelizer), `tools/bake/kaykit.ts` (M3's route, `--kaykit` writes to `reference/baked-kaykit/`), `tools/bake/quaternius.ts` (new route), `tools/bake/gear.ts` (code-built gear). `tools/inspect-gltf.ts` prints a file's meshes, tris, materials, joints, clips. `meshoptimizer` 1.3.0 added as a dev dependency (simplifier).
- **Skeleton:** all three packs share UE-style names (65 joints). UAL rest rotations match the characters (1−|dot| ≤ 0.011) but rest translations differ by up to 5.2 cm (thigh_l), so clips are retargeted as **rotations only, plus pelvis translation × 1.035** (character pelvis length / UAL's). Finger and leaf bones fold into hand/ball: 21–22 bones per character.
- **Clips (UAL1 Standard, no root motion):** idle Idle_Loop, walk Walk_Loop, run Jog_Fwd_Loop, chop Sword_Attack, death Death01, interact Interact; 321 frames at 30 fps.
- **Parts:** raider and knight on the Male_Ranger outfit, villager on Male_Peasant; head (and the villager's bare forearms, the Peasant sleeves are short) cut from Superhero_Male_FullBody by dominant bone; villager hair Hair_SimpleParted + Hair_Beard. Each part welded and simplified with `simplifyWithAttributes` (colour as attribute). Morph "Size" weights are all 0 (ignored).
- **Colour:** each vertex = its texel averaged with its triangles' UV centres, classified by hue (cloth = green, leather = brown, metal = pale grey) and remapped to a per-character ramp by luminance. Ramps are in `tools/bake-characters.ts` (raider: near-black cloth, oxblood tunic, black-brown leather, dull iron, fur mantle, face ×0.45 for the hood's shadow; knight: blue tabard, mail grey, plate steel).
- **Gear (code-built):** raider axe, knight sword + heater shield (blue, gold cross) + great helm with a red crest fitted to the head vertices, villager hatchet. Grip frame from hand → middle_01 (knuckles) and thumb_01 (blade side).
- **Result:** raider 3,950 tris, knight 3,790, villager 3,908 (budget ~5,000); voxel copies 1,300–1,700 tris; files 403–436 KB each. Skin check (2 baked influences vs up to 4): median 0.00 cm, max 5.1 cm (raider, Sword_Attack).
- `barbarian` renamed `raider` in `unitView.ts`, `main.ts`, `crowd-bench.js`.
- **Bench after the cast (before the city):** Playwright Chromium (headed) with CDP `Emulation.setCPUThrottlingRate 4`, 1280×800 at ×2, production build, test town midday overhead, crowd shadows on; chrome-devtools MCP's profile was locked by a Chrome left from an earlier session. GPU ms (RX 6800 XT, same as M3):
  | Look | 0 | 500 | 1,000 | 2,000 |
  |---|---|---|---|---|
  | Pixel-fine | 0.12 | 0.43 | 0.75 | 1.42 |
  | Low-poly | 0.16 | 0.62 | 1.07 | 2.01 |
  M3 was pixel-fine 0.58 / 1.06 / 2.03, low-poly 0.90 / 1.61 / 3.14: about 30% cheaper (3,950 tris per raider vs 5,335). JS 1.4 → 2.2 ms at 2,000, 23–25 draw calls.
- **City (2026-12-13):** `src/render/props.ts` lost the old building and tree parts and gained the `ico` blob and the cylinder taper `t`. `src/render/city/kit.ts` (palette `C`, helpers, small props), `buildings.ts` (`MODELS`, `HOUSES`), `nature.ts`, `ground.ts`. `townView.ts` places models; `scene.ts` has the new forest (pines and oaks are separate crown and trunk meshes so crowns tint by season) and the ground from `ground.ts` (`world.setTown(state)`, called each frame, repaints only on a state, grid or season change). The ground texture is 256×256 with rows flipped to match the plane's v.
- Voxel woodcutter looks tilted from far away (stepped roof), fine up close. Oak limbs are tilted cylinders; in voxels they come out as horizontal stubs under the crown (hidden).
