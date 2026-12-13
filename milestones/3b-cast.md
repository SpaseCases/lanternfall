# Milestone 3b: a darker, less cartoon cast (🖥 PC only, Opus 5.5 high)

## Goal
Replace the KayKit chibi characters (raiders, knights, villagers) with realistic-proportion CC0 characters from Quaternius, dressed dark for raiders, and keep everything M3 built: the bake into `public/units/*.bin`, GPU-skinned crowds, the pixel-fine look, the 500-unit budget.

## The owner asked for
- "pixilated fine, but i would prefer differnt raider models. Darker, less cartoon" (2026-12-13, after M3's screenshots).

## Decisions (the owner's answers, 2026-12-13)
1. **Source:** Quaternius, realistic proportions, plus the Universal Animation Library. The owner downloads the zips (no direct download).
2. **Whole cast matches:** raiders, knights and villagers all move to the same style.
3. **When:** now, as 3b in a fresh session, before M4.

## Before this session: the owner's download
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
