# Raiders, soldiers, the general and their weapons (☁ Duet, 2026-12-21)

**Status: the first set is in the game on this branch** (bodies, weapons, 14 movements each, the general's first-person view). The owner: "I like the new weapons", and on the movements: "Keep it for now, add those to a note somewhere tho". **The second set (mace, crossbow, cavalry lance) is look pictures only, waiting for his okay:** not baked, not in the game. Nothing is pushed. Fight timing, damage and reach are untouched, and nothing under `src/sim` changed.

## The ask
Owner, 2026-12-21: "Work on the other models now. Be careful, it took forever for the models to hold stuff correctly ... Focus of clipping and such. Again, varieties for all except the general"; "Make new weapon models as well"; "Give the villagers and units alike new animation for working, leisure, running, hiding, etc."; "Add a mace and crossbow weapon along with a calvery lance ... maybe have the calavery hold the lance"; "Also the horse and deer and such should now be in for the cavalry to use"; "Fix the stuff you wanted to with the unit files."

## Open: two fixes he wants written down, not done yet
Named to him on 2026-12-21. Don't make them until he says so.

**(a) The fighting stances squat too low.** Stand them taller. It comes from the source clips under the guard, the strike and the mace and bow stances (`Sword_Idle`, `Sword_Attack` in `tools/people/army/clips.ts` and `moments.ts`): the hips drop and the knees spread. Raising the hips moves the hands with them, so run the whole check again after.

**(b) A few arm guards brush a strap or tunic mid swing.** Every other movement of every body is clean. These are all of them, from `node tools/army-motion.ts check` (length of the crossing; frame of the clip):

| Body | Movement | What touches | How much |
|---|---|---|---|
| Brute (outfit 1) | `chop`, frame 17 | left arm guard × chest strap | 4.0 cm |
| Chief (outfit 2) | `chop`, frame 28 | right arm guard × sash | 4.0 cm |
| General with the bow | `chop` (the shot), frame 26 | right arm guard × chest; bow limb × tabard | 4.0 cm; 2.8 cm |
| General with the bow | `guard` (the draw), frames 3 to 12 | right arm guard × chest and × helm; bow limb × tabard | 4.8 and 3.7 cm; 2.7 cm |

Two more in the same clips are an arm turned too far, not a crossing: the archer's right forearm in `chop` (101° at frame 35, limit 83°) and the general's in the bow `guard` (88° at frame 7).

Outfits count from 0. Frames are 30 a second.

## What was made
- `tools/people/army/`, on the villager modeller (`tools/people/`). `tools/bake-army.ts` writes the game's files, near and far bodies.
- **Raiders** (dark brown, black, fur, rust red): reaver, scout, brute, chief. **Soldiers** (crest blue and gold over padding and mail): knight, spearman, archer, sergeant, captain. Three outfits each, plus random skin, hair and beard. **General:** one fixed look, crowned helm, plate, crimson and gold.
- **Weapons:** axe, great axe, knife, torch, round shields, sword, fine sword, kite shields in three patterns, spear, bow, arrow, quiver; the general's own sword, axe, bow and shield.
- **Movements** (`src/data/armyClips.ts`): idle, walk, run, chop, death, interact, then guard, advance, charge, flee, crouch, rest, cheer, stagger; torch-bearers have their own of each. The first six keep their numbers. `src/render/armyActs.ts` picks one from what the sim says a man is doing. `death` is in the files but never played: see `7k-death-animations.md`.
- Fists close round the handle: each hand is posed from the weapon (`gripFrame`) and the arm follows, limits wrist 43° and forearm −83..+66.
- Kept from the weapons rework (PR 9): bow in the left hand drawn with the right; the general's shield only with the sword; the axe two-handed in first person.

## Second set: mace, crossbow, lance (look only)
- **Mace:** flanged steel head, gold collar, red grip. One hand. **Crossbow:** walnut stock, steel bow, loaded bolt, stirrup; carried across him and aimed from the shoulder. Both also through his own eyes.
- **Lance:** 2.9 m or so, steel hand guard, crest bands and pennon. **Rider** (`rider.ts`): a knight with a split mail skirt for the saddle, three helms, on the 7g horse exactly as it is in the game (`mount.ts` reads the file and changes nothing). The lance goes upright, or lowered in the charge; the shield is on the rein arm.
- **Check:** `node tools/army-preview.ts --check=general-mace,general-crossbow,cavalry`: mace 11 poses, crossbow 10, rider 252 moments (three outfits, slim and stout, lance up and lowered, standing, walking and galloping): all clean, over 2 cm on himself and his gear or 1 cm into the horse.
- **Not made:** saddle, bridle and reins (he holds none), their moving clips (mace swing, crossbow reload, raising and lowering the lance). The owner paused the horse itself and its armour.
- **Open questions, for 8b and 7h:** prices, damage and reach, the crossbow's reload time against the bow, whether the mace allows the shield (shown without), and whether the general can carry the lance on foot.

## Checks
- The breastplate showed through the general's tunic when he twisted to swing. The checks don't compare a man's clothes with his own trunk, so look at a picture for that. The tunic's rows now sit level with the plate's and it is gone.
- `node tools/army-preview.ts --check`: what crosses what over the look poses. `node tools/army-motion.ts check`: every frame of every movement. `test/army-models.test.ts` and `test/viewModel.test.ts`: the baked files and every frame of the first-person view.
- Not measured: frame rate, and how any of it looks in a real browser. Unit files went from about 5 to 9 MB, the script from 284 to 353 KB zipped.

## Combining with the other branches
- The villager branch (`claude/villager-models-397zc8`) owns the shared skeleton and animation code. This branch holds a copy of its rigging commits and edits only one of its shared game files, `src/render/unitView.ts`. Take its version of `tools/people/*.ts` when they differ, then run both checks again.
- Shared tools changed here: `src/dev/{catalog,viewer,socketTab,holdChecks}.ts`, `tools/vite/socketSink.ts`, `tools/{asset-shot,bake-characters,baseline-check}.ts`, `test/{catalog,viewModel}.test.ts`.
- Line endings are mixed (`viewModel.ts` is CRLF): keep each file as it is.

## For the PC
Frame rate with a big raid, how they read in the running game, and how the new weapons feel in first person.
